import { net } from 'electron';
import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import { promisify } from 'node:util';
import type { LibraryGame, LibraryState } from '../shared/types.js';
import type {
  AuthManager,
  StoreAuthContext,
  XboxAuthContext
} from './auth.js';
import {
  collectProductIds,
  mapDisplayProduct,
  mergeLibraryGames,
  normalizeProductId,
  parseLibraryProductId,
  readContinuationToken,
  sortLibraryGames
} from './library-parse.js';
import { readJson, writeJsonAtomic } from './persistence.js';
import { STORE_MARKET } from './store-market.js';
import { findXodusCli } from './xodus-backend.js';

const execFileAsync = promisify(execFile);

const MARKET = STORE_MARKET;
const LANGUAGE = 'en-US';
const PAGE_SIZE = 200;
const MAX_PAGES = 30;
const ENRICH_BATCH = 20;
const REQUEST_TIMEOUT_MS = 25_000;

interface LibraryCacheFile {
  version: 1;
  xuid: string;
  updatedAt: string;
  games: LibraryGame[];
}

interface ManualLibraryFile {
  version: 1;
  accounts: Record<
    string,
    {
      updatedAt: string;
      games: LibraryGame[];
    }
  >;
}

interface ResolvedPackage {
  productId: string;
  contentId: string;
  title?: string;
  downloadBytes?: number;
  packageFormat?: string;
  supported?: boolean;
}

interface LibraryAttemptResult {
  ids: string[];
  status: number;
  ok: boolean;
}

interface JsonResponse {
  status: number;
  ok: boolean;
  json: unknown;
}

class LibraryRequestError extends Error {
  constructor(
    public readonly status: number,
    message: string
  ) {
    super(message);
    this.name = 'LibraryRequestError';
  }
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function asString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

function authHeader(auth: Pick<XboxAuthContext, 'userHash' | 'xstsToken'>): string {
  return `XBL3.0 x=${auth.userHash};${auth.xstsToken}`;
}

async function requestJson(
  url: string,
  init: RequestInit,
  service: string
): Promise<JsonResponse> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await net.fetch(url, {
      ...init,
      signal: controller.signal
    });
    const text = await response.text();
    if (text.length > 8_000_000) {
      throw new LibraryRequestError(
        0,
        'La respuesta de Microsoft Store es demasiado grande.'
      );
    }
    let json: unknown = null;
    try {
      json = JSON.parse(text) as unknown;
    } catch {
      json = null;
    }
    return { status: response.status, ok: response.ok, json };
  } catch (error) {
    if (error instanceof LibraryRequestError) {
      throw error;
    }
    const aborted =
      error instanceof Error && error.name.toLowerCase().includes('abort');
    throw new LibraryRequestError(
      0,
      aborted
        ? `${service} tardó demasiado en responder.`
        : `No se pudo conectar con ${service}. Comprueba tu conexión.`
    );
  } finally {
    clearTimeout(timer);
  }
}

async function fetchCollectionsPages(
  url: string,
  auth: XboxAuthContext
): Promise<LibraryAttemptResult> {
  let continuation: string | null = null;
  const ids = new Set<string>();
  let status = 0;

  for (let page = 0; page < MAX_PAGES; page += 1) {
    const body: Record<string, unknown> = {
      market: MARKET,
      locale: LANGUAGE,
      maxResults: PAGE_SIZE,
      validityType: 'Valid',
      entitlementFilters: ['Game', 'Durable']
    };
    if (continuation) {
      body.continuationToken = continuation;
    }

    const response = await requestJson(
      url,
      {
        method: 'POST',
        headers: {
          Authorization: authHeader(auth),
          'Content-Type': 'application/json',
          Accept: 'application/json'
        },
        body: JSON.stringify(body)
      },
      'Microsoft Store Collections'
    );
    status = response.status;
    if (!response.ok) {
      return { ids: [...ids], status, ok: false };
    }

    for (const id of collectProductIds(response.json)) {
      ids.add(id);
    }

    const next = readContinuationToken(response.json);
    if (!next || next === continuation) {
      break;
    }
    continuation = next;
  }

  return { ids: [...ids], status, ok: true };
}

async function fetchPurchaseEntitlements(
  auth: XboxAuthContext
): Promise<LibraryAttemptResult> {
  const response = await requestJson(
    'https://purchase.mp.microsoft.com/v8.0/users/me/entitlements',
    {
      headers: {
        Authorization: authHeader(auth),
        Accept: 'application/json',
        'x-xbl-contract-version': '1'
      }
    },
    'Microsoft Store'
  );
  if (!response.ok) {
    return { ids: [], status: response.status, ok: false };
  }
  return {
    ids: collectProductIds(response.json),
    status: response.status,
    ok: true
  };
}

async function fetchInventory(
  auth: XboxAuthContext
): Promise<LibraryAttemptResult> {
  let continuation: string | null = null;
  const ids = new Set<string>();
  let status = 0;

  for (let page = 0; page < MAX_PAGES; page += 1) {
    const url = continuation
      ? `https://inventory.xboxlive.com/users/me/inventory?continuationToken=${encodeURIComponent(continuation)}`
      : 'https://inventory.xboxlive.com/users/me/inventory';
    const response = await requestJson(
      url,
      {
        headers: {
          Authorization: authHeader(auth),
          Accept: 'application/json',
          'x-xbl-contract-version': '4'
        }
      },
      'Xbox Inventory'
    );
    status = response.status;
    if (!response.ok) {
      return { ids: [...ids], status, ok: false };
    }
    for (const id of collectProductIds(response.json)) {
      ids.add(id);
    }
    const next = readContinuationToken(response.json);
    if (!next || next === continuation) {
      break;
    }
    continuation = next;
  }

  return { ids: [...ids], status, ok: true };
}

function statusMessage(status: number): string {
  switch (status) {
    case 401:
      return 'Microsoft Store pidió volver a validar la sesión. Inicia sesión de nuevo si el problema continúa.';
    case 403:
      return 'Microsoft Store no permite leer la biblioteca con esta cuenta (HTTP 403). Comprueba que la cuenta tenga un perfil de Xbox activo.';
    case 429:
      return 'Microsoft Store recibió demasiadas solicitudes. Espera un momento y reinténtalo.';
    default:
      return status
        ? `Microsoft Store no pudo devolver la biblioteca (HTTP ${status}).`
        : 'No se pudo conectar con Microsoft Store. Comprueba tu conexión.';
  }
}

async function fetchB2bPages(
  bodyFor: (continuation: string | null) => Record<string, unknown>,
  authorization: string
): Promise<LibraryAttemptResult> {
  let continuation: string | null = null;
  const ids = new Set<string>();
  let status = 0;

  for (let page = 0; page < MAX_PAGES; page += 1) {
    const response = await requestJson(
      'https://collections.mp.microsoft.com/v8.0/collections/b2bLicensePreview',
      {
        method: 'POST',
        headers: {
          Authorization: authorization,
          'Content-Type': 'application/json',
          Accept: 'application/json'
        },
        body: JSON.stringify(bodyFor(continuation))
      },
      'Microsoft Store Collections'
    );
    status = response.status;
    if (!response.ok) {
      return { ids: [...ids], status, ok: false };
    }

    for (const id of collectProductIds(response.json)) {
      ids.add(id);
    }
    const next = readContinuationToken(response.json);
    if (!next || next === continuation) {
      break;
    }
    continuation = next;
  }

  return { ids: [...ids], status, ok: true };
}

function serviceB2bBody(auth: StoreAuthContext) {
  return (continuation: string | null): Record<string, unknown> => {
    const body: Record<string, unknown> = {
      market: MARKET,
      locale: LANGUAGE,
      maxResults: PAGE_SIZE,
      beneficiaries: [
        {
          identityType: 'msa',
          identityValue: auth.accessToken,
          localTicketReference: auth.msaUserId
        }
      ]
    };
    if (continuation) {
      body.continuationToken = continuation;
    }
    return body;
  };
}

function consumerB2bBody() {
  return (continuation: string | null): Record<string, unknown> => {
    const body: Record<string, unknown> = {
      maxPageSize: PAGE_SIZE,
      excludeDuplicated: true,
      expandSatisfyingItems: true,
      market: 'neutral',
      entitlementFilters: ['*:Game']
    };
    if (continuation) {
      body.continuationToken = continuation;
    }
    return body;
  };
}

async function fetchB2bOwnedProductIds(
  auth: StoreAuthContext
): Promise<string[]> {
  const attempts = [
    // The Store service accepts the Collections token as a raw bearer and as
    // the MSA beneficiary value. This is the same shape used by native Xbox
    // clients after their WS-Trust exchange.
    () => fetchB2bPages(serviceB2bBody(auth), auth.accessToken),
    () => fetchB2bPages(serviceB2bBody(auth), `Bearer ${auth.accessToken}`),
    // The delegated licensing token can also query a consumer preview without
    // beneficiaries on some accounts. It is a harmless fallback.
    () => fetchB2bPages(consumerB2bBody(), authHeader(auth))
  ];

  let lastStatus = 0;
  let sawSuccess = false;
  let lastError: unknown = null;

  for (const attempt of attempts) {
    try {
      const result = await attempt();
      lastStatus = result.status;
      if (result.ok) {
        sawSuccess = true;
        if (result.ids.length > 0) {
          return result.ids;
        }
      }
    } catch (error) {
      lastError = error;
    }
  }

  if (sawSuccess) {
    return [];
  }
  if (lastError instanceof LibraryRequestError) {
    throw lastError;
  }
  throw new LibraryRequestError(lastStatus, statusMessage(lastStatus));
}

async function fetchOwnedProductIds(auth: XboxAuthContext): Promise<string[]> {
  const attempts = [
    () =>
      fetchCollectionsPages(
        'https://collections.mp.microsoft.com/v8.0/collections/users/me/browse',
        auth
      ),
    () =>
      fetchCollectionsPages(
        'https://collections.mp.microsoft.com/v8.0/collections/browse',
        auth
      ),
    () => fetchPurchaseEntitlements(auth),
    () => fetchInventory(auth)
  ];

  let lastStatus = 0;
  let sawSuccess = false;
  let lastError: unknown = null;
  const ids = new Set<string>();

  for (const attempt of attempts) {
    try {
      const result = await attempt();
      lastStatus = result.status;
      if (result.ok) {
        sawSuccess = true;
        for (const id of result.ids) {
          ids.add(id);
        }
        if (ids.size > 0) {
          return [...ids];
        }
      }
    } catch (error) {
      lastError = error;
    }
  }

  if (ids.size > 0) {
    return [...ids];
  }
  if (sawSuccess) {
    return [];
  }
  if (lastError instanceof LibraryRequestError) {
    throw lastError;
  }
  throw new LibraryRequestError(lastStatus, statusMessage(lastStatus));
}

async function enrichProducts(productIds: string[]): Promise<LibraryGame[]> {
  const unique = [...new Set(productIds)]
    .map((id) => normalizeProductId(id))
    .filter((id): id is string => Boolean(id));
  if (unique.length === 0) {
    return [];
  }

  const chunks: string[][] = [];
  for (let index = 0; index < unique.length; index += ENRICH_BATCH) {
    chunks.push(unique.slice(index, index + ENRICH_BATCH));
  }

  const games = new Map<string, LibraryGame>();
  let cursor = 0;
  let successfulBatches = 0;
  let lastError: unknown = null;

  const worker = async (): Promise<void> => {
    while (cursor < chunks.length) {
      const chunk = chunks[cursor];
      cursor += 1;
      const url = `https://displaycatalog.mp.microsoft.com/v7.0/products?bigIds=${chunk.join(
        ','
      )}&market=${MARKET}&languages=${LANGUAGE}`;
      try {
        const response = await requestJson(
          url,
          {
            headers: {
              Accept: 'application/json',
              'MS-CV': '0.1'
            }
          },
          'Microsoft Display Catalog'
        );
        if (!response.ok) {
          lastError = new LibraryRequestError(
            response.status,
            statusMessage(response.status)
          );
          continue;
        }
        successfulBatches += 1;
        const products = asArray(
          asRecord(response.json)?.['Products'] ??
            asRecord(response.json)?.['products']
        );
        for (const product of products) {
          const game = mapDisplayProduct(product);
          if (game) {
            games.set(game.productId, game);
          }
        }
      } catch (error) {
        lastError = error;
      }
    }
  };

  await Promise.all(
    Array.from({ length: Math.min(4, chunks.length) }, () => worker())
  );

  if (games.size === 0 && successfulBatches === 0 && lastError) {
    if (lastError instanceof LibraryRequestError) {
      throw lastError;
    }
    throw new Error('No se pudo cargar la información de tus juegos.');
  }

  return sortLibraryGames([...games.values()]);
}

async function resolveStorePackage(
  productId: string
): Promise<ResolvedPackage | null> {
  const cli = await findXodusCli();
  if (!cli) {
    return null;
  }
  try {
    const { stdout } = await execFileAsync(
      cli,
      ['resolve-package', productId, '--json', '--market', MARKET],
      { timeout: 60_000, maxBuffer: 2_000_000, encoding: 'utf8' }
    );
    const payload = asRecord(JSON.parse(stdout) as unknown);
    for (const raw of asArray(payload?.choices)) {
      const choice = asRecord(raw);
      if (!choice || choice.platform !== 'Windows.Desktop') {
        continue;
      }
      if (choice.supported === false || choice.kind !== 'Game') {
        continue;
      }
      const resolvedId = normalizeProductId(choice.productId);
      const contentId = asString(choice.contentId);
      if (!resolvedId || !contentId) {
        continue;
      }
      return {
        productId: resolvedId,
        contentId,
        title: asString(choice.title),
        downloadBytes:
          typeof choice.downloadBytes === 'number' &&
          Number.isFinite(choice.downloadBytes) &&
          choice.downloadBytes > 0
            ? choice.downloadBytes
            : undefined,
        packageFormat: asString(choice.packageFormat),
        supported: choice.supported !== false
      };
    }
  } catch {
    // The Display Catalog fallback can still resolve catalog-only products.
  }
  return null;
}

async function fetchDisplayGame(productId: string): Promise<LibraryGame | null> {
  const games = await enrichProducts([productId]);
  return games.find((game) => game.productId === productId) ?? games[0] ?? null;
}

function isCachedGame(value: unknown): value is LibraryGame {
  const game = asRecord(value);
  return Boolean(
    game &&
      typeof game.id === 'string' &&
      typeof game.productId === 'string' &&
      normalizeProductId(game.productId) === game.productId &&
      typeof game.title === 'string' &&
      typeof game.developer === 'string' &&
      (game.sizeBytes === undefined || typeof game.sizeBytes === 'number') &&
      (game.contentId === undefined || typeof game.contentId === 'string') &&
      (game.packageFormat === undefined ||
        typeof game.packageFormat === 'string') &&
      (game.installable === undefined || typeof game.installable === 'boolean') &&
      (game.unsupportedReason === undefined ||
        typeof game.unsupportedReason === 'string') &&
      (game.bundle === undefined || typeof game.bundle === 'boolean') &&
      (game.bundledProductIds === undefined ||
        (Array.isArray(game.bundledProductIds) &&
          game.bundledProductIds.length <= 64 &&
          game.bundledProductIds.every(
            (id) =>
              typeof id === 'string' && normalizeProductId(id) === id
          ))) &&
      (game.manual === undefined || typeof game.manual === 'boolean') &&
      game.kind === 'owned'
  );
}

export class LibraryService {
  private state: LibraryState = { status: 'signed-out', games: [] };
  private accountXuid: string | null = null;
  private generation = 0;
  private refreshInFlight: Promise<LibraryState> | null = null;
  private manualGames: LibraryGame[] = [];
  private manualLoadedFor: string | null = null;
  private manualLoadInFlight: Promise<void> | null = null;

  constructor(
    private readonly options: {
      auth: AuthManager;
      cacheFile: string;
      manualFile: string;
      onChange: () => void;
      /** Temporary Xodus adapter fallback when the public Store token cannot
       * be used for Collections. */
      fallbackOwnedIds?: () => Promise<string[]>;
    }
  ) {}

  get current(): LibraryState {
    return this.state;
  }

  syncAccount(xuid: string): void {
    if (this.accountXuid === xuid) {
      if (this.state.status === 'signed-out') {
        this.generation += 1;
        this.state = { status: 'loading', games: [] };
        this.emit();
        void this.loadCacheAndRefresh(xuid, this.generation);
      }
      return;
    }

    this.accountXuid = xuid;
    this.generation += 1;
    this.refreshInFlight = null;
    this.manualGames = [];
    this.manualLoadedFor = null;
    this.manualLoadInFlight = null;
    this.state = { status: 'loading', games: [] };
    this.emit();
    void this.loadCacheAndRefresh(xuid, this.generation);
  }

  reset(): void {
    this.generation += 1;
    this.accountXuid = null;
    this.refreshInFlight = null;
    this.manualGames = [];
    this.manualLoadedFor = null;
    this.manualLoadInFlight = null;
    this.state = { status: 'signed-out', games: [] };
    this.emit();
    void fs.rm(this.options.cacheFile, { force: true }).catch(() => undefined);
  }

  async refresh(): Promise<LibraryState> {
    if (!this.accountXuid) {
      return this.state;
    }
    if (this.refreshInFlight) {
      return this.refreshInFlight;
    }

    const generation = this.generation;
    const xuid = this.accountXuid;
    const promise = this.doRefresh(xuid, generation);
    this.refreshInFlight = promise;
    try {
      return await promise;
    } finally {
      if (this.refreshInFlight === promise) {
        this.refreshInFlight = null;
      }
    }
  }

  /** Add a Store product that Microsoft's automatic entitlement list omitted.
   * The content license is still verified by the Xodus backend when launched. */
  async addManualGame(rawProductId: string): Promise<LibraryGame> {
    const xuid = this.accountXuid;
    if (!xuid) {
      throw new Error(
        'Inicia sesión con Microsoft antes de añadir un juego a la biblioteca.'
      );
    }
    const productId = parseLibraryProductId(rawProductId);
    if (!productId) {
      throw new Error(
        'El ID del juego no es válido. Usa un ID de 12 caracteres o un enlace de Microsoft Store.'
      );
    }

    await this.ensureManualLoaded(xuid);
    const existing =
      this.state.games.find((game) => game.productId === productId) ??
      this.manualGames.find((game) => game.productId === productId);
    if (existing) {
      return existing;
    }

    const resolved = await resolveStorePackage(productId);
    const resolvedId = resolved?.productId ?? productId;
    const resolvedExisting =
      this.state.games.find((game) => game.productId === resolvedId) ??
      this.manualGames.find((game) => game.productId === resolvedId);
    if (resolvedExisting) {
      return resolvedExisting;
    }

    const catalogId = resolved?.productId ?? productId;
    let game =
      (await fetchDisplayGame(catalogId)) ??
      (catalogId !== productId ? await fetchDisplayGame(productId) : null);

    if (!game && resolved) {
      game = {
        id: resolved.productId,
        productId: resolved.productId,
        title: resolved.title ?? resolved.productId,
        developer: 'Microsoft Store',
        contentId: resolved.contentId,
        sizeBytes: resolved.downloadBytes,
        packageFormat: resolved.packageFormat,
        installable: resolved.supported !== false,
        kind: 'owned'
      };
    }
    if (!game) {
      throw new Error(
        'Microsoft Store no devolvió información para ese juego. Comprueba el ID e inténtalo de nuevo.'
      );
    }
    if (resolved) {
      game = {
        ...game,
        id: resolved.productId,
        productId: resolved.productId,
        contentId: resolved.contentId,
        sizeBytes: resolved.downloadBytes ?? game.sizeBytes,
        packageFormat: resolved.packageFormat ?? game.packageFormat,
        installable: game.installable ?? resolved.supported !== false
      };
    }
    if (!game.contentId) {
      throw new Error(
        'Ese producto no tiene un paquete de PC instalable. Usa el ID del juego base de Microsoft Store.'
      );
    }

    const manual: LibraryGame = { ...game, manual: true };
    this.manualGames = sortLibraryGames([...this.manualGames, manual]);
    await this.persistManual(xuid);

    const updatedAt = new Date().toISOString();
    const games = mergeLibraryGames(
      this.state.games.filter((candidate) => !candidate.manual),
      this.manualGames
    );
    this.state = {
      ...this.state,
      status: 'ready',
      games,
      updatedAt,
      refreshing: false,
      error: undefined
    };
    this.emit();
    await this.writeCache(xuid, updatedAt, games);
    return manual;
  }

  private async doRefresh(
    xuid: string,
    generation: number
  ): Promise<LibraryState> {
    this.state = {
      ...this.state,
      status: this.state.games.length > 0 ? 'ready' : 'loading',
      refreshing: true,
      error: undefined,
      storeAuthRequired: false,
      sessionRequired: false
    };
    this.emit();

    try {
      await this.ensureManualLoaded(xuid);
      const xboxAuth = this.options.auth.getXboxAuth();
      if (!xboxAuth) {
        this.state = { status: 'signed-out', games: [] };
        this.emit();
        return this.state;
      }

      const storeStatus = this.options.auth.getStoreAuthorizationStatus();
      if (storeStatus === 'needs-login') {
        throw new LibraryRequestError(
          401,
          'La biblioteca nativa necesita una sesión nueva. Cierra sesión y vuelve a iniciarla para guardar el identificador de compra de Microsoft.'
        );
      }
      if (storeStatus === 'needs-auth') {
        return this.markStoreAuthRequired(
          'Microsoft Store necesita una autorización adicional para leer tus compras.'
        );
      }

      let storeAuth = await this.options.auth.getStoreAuthContext();
      if (!storeAuth) {
        return this.markStoreAuthRequired(
          'Microsoft Store necesita una autorización adicional para leer tus compras.'
        );
      }

      let ids: string[] = [];
      let nativeError: unknown = null;
      try {
        ids = await fetchB2bOwnedProductIds(storeAuth);
      } catch (error) {
        nativeError = error;
        if (error instanceof LibraryRequestError && error.status === 401) {
          await this.options.auth.refreshAccount();
          if (generation !== this.generation) {
            return this.state;
          }
          storeAuth = await this.options.auth.getStoreAuthContext();
          if (!storeAuth) {
            return this.markStoreAuthRequired(
              'La autorización de Microsoft Store caducó. Vuelve a autorizarla para leer tus compras.'
            );
          }
          try {
            ids = await fetchB2bOwnedProductIds(storeAuth);
            nativeError = null;
          } catch (retryError) {
            nativeError = retryError;
          }
        } else if (
          error instanceof LibraryRequestError &&
          (error.status === 404 ||
            error.status === 405 ||
            error.status >= 500)
        ) {
          try {
            ids = await fetchOwnedProductIds(xboxAuth);
            nativeError = null;
          } catch (fallbackError) {
            nativeError = fallbackError;
          }
        }
      }

      if (ids.length === 0 && this.options.fallbackOwnedIds) {
        try {
          ids = await this.options.fallbackOwnedIds();
          if (ids.length > 0) {
            nativeError = null;
          }
        } catch (fallbackError) {
          nativeError = nativeError ?? fallbackError;
        }
      }

      if (generation !== this.generation) {
        return this.state;
      }

      if (ids.length === 0 && nativeError) {
        throw nativeError;
      }
      if (ids.length === 0 && this.state.games.length > 0) {
        throw new LibraryRequestError(
          0,
          'Microsoft Store no devolvió compras. Se conserva la última biblioteca.'
        );
      }

      const fetched = ids.length > 0 ? await enrichProducts(ids) : [];
      const games = mergeLibraryGames(fetched, this.manualGames);
      if (generation !== this.generation) {
        return this.state;
      }
      if (ids.length > 0 && games.length === 0 && this.state.games.length > 0) {
        throw new LibraryRequestError(
          0,
          'Microsoft Store no devolvió juegos de PC. Se conserva la última biblioteca.'
        );
      }

      const updatedAt = new Date().toISOString();
      this.state = {
        status: 'ready',
        games,
        updatedAt,
        refreshing: false
      };
      this.emit();

      await this.writeCache(xuid, updatedAt, games);

      return this.state;
    } catch (error) {
      if (generation !== this.generation) {
        return this.state;
      }
      const message =
        error instanceof Error
          ? error.message
          : 'No se pudo cargar tu biblioteca de Microsoft Store.';
      const needsSession = message.includes('sesión nueva');
      this.state = {
        status: this.state.games.length > 0 ? 'ready' : 'error',
        games: this.state.games,
        updatedAt: this.state.updatedAt,
        refreshing: false,
        error: message,
        sessionRequired: needsSession ? true : undefined
      };
      this.emit();
      return this.state;
    }
  }

  private async ensureManualLoaded(xuid: string): Promise<void> {
    if (this.manualLoadedFor === xuid) {
      return;
    }
    if (this.manualLoadInFlight) {
      await this.manualLoadInFlight;
      if (this.manualLoadedFor === xuid) {
        return;
      }
    }
    const task = (async () => {
      const file = await readJson<ManualLibraryFile>(this.options.manualFile);
      if (this.accountXuid !== xuid) {
        return;
      }
      const accounts = asRecord(file?.accounts);
      const entry = asRecord(accounts?.[xuid]);
      const games = asArray(entry?.games)
        .filter(isCachedGame)
        .filter((game) => game.manual === true);
      this.manualGames = sortLibraryGames(games);
      this.manualLoadedFor = xuid;
    })();
    this.manualLoadInFlight = task;
    try {
      await task;
    } finally {
      if (this.manualLoadInFlight === task) {
        this.manualLoadInFlight = null;
      }
    }
  }

  private async persistManual(xuid: string): Promise<void> {
    const current = await readJson<ManualLibraryFile>(this.options.manualFile);
    const accounts = {
      ...((asRecord(current?.accounts) ?? {}) as ManualLibraryFile['accounts'])
    };
    accounts[xuid] = {
      updatedAt: new Date().toISOString(),
      games: this.manualGames
    };
    await writeJsonAtomic(
      this.options.manualFile,
      { version: 1, accounts } satisfies ManualLibraryFile,
      0o600
    );
  }

  private async writeCache(
    xuid: string,
    updatedAt: string,
    games: LibraryGame[]
  ): Promise<void> {
    await writeJsonAtomic(
      this.options.cacheFile,
      { version: 1, xuid, updatedAt, games } satisfies LibraryCacheFile,
      0o600
    ).catch(() => undefined);
  }

  private markStoreAuthRequired(message: string): LibraryState {
    this.state = {
      status: this.state.games.length > 0 ? 'ready' : 'error',
      games: this.state.games,
      updatedAt: this.state.updatedAt,
      refreshing: false,
      error: message,
      storeAuthRequired: true
    };
    this.emit();
    return this.state;
  }

  private async loadCacheAndRefresh(
    xuid: string,
    generation: number
  ): Promise<void> {
    await this.ensureManualLoaded(xuid);
    const cache = await readJson<LibraryCacheFile>(this.options.cacheFile);
    if (generation !== this.generation) {
      return;
    }
    if (
      cache &&
      cache.version === 1 &&
      cache.xuid === xuid &&
      Array.isArray(cache.games)
    ) {
      const games = mergeLibraryGames(
        cache.games.filter(isCachedGame),
        this.manualGames
      );
      this.state = {
        status: 'ready',
        games,
        updatedAt: cache.updatedAt
      };
      this.emit();
    }
    void this.refresh();
  }

  private emit(): void {
    this.options.onChange();
  }
}

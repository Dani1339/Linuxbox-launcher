import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import type {
  GameAddon,
  GameContentState,
  InstallJob
} from '../shared/types.js';
import {
  contentWindowsRoot,
  isManagedContentPath,
  readRelatedProductIds
} from './addon-content.js';
import { inspectContentTarget } from './install-marker.js';
import type { InstallService } from './installs.js';
import type { LibraryService } from './library.js';
import { readJson, writeJsonAtomic } from './persistence.js';
import { STORE_MARKET } from './store-market.js';
import { findXodusCli, sanitizeXodusStderr } from './xodus-backend.js';

const PRODUCT_ID = /^[A-Z0-9]{12}$/;
const CONTENT_ID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CACHE_VERSION = 1;
const CACHE_TTL_MS = 10 * 60_000;
const MAX_CANDIDATES = 32;
const MAX_CHOICES = 64;
const MAX_OUTPUT_BYTES = 512_000;
const MAX_ITEMS = 128;
const RESOLVE_TIMEOUT_MS = 30_000;
const DISCOVERY_CONCURRENCY = 4;

export interface ResolveChoice {
  productId: string;
  contentId: string;
  title: string;
  packageFormat: string;
  parentProductId: string | null;
  kind: string;
  supported: boolean;
  platform: string;
  downloadBytes?: number;
  mainPackageFamilyName?: string;
}

export interface ResolvePackageResult {
  rootProductId: string;
  market: string;
  status: 'ready' | 'choice' | 'unavailable';
  choices: ResolveChoice[];
}

interface CatalogAddon {
  productId: string;
  parentProductId: string;
  title: string;
  contentId: string;
  packageFormat: string;
  sizeBytes?: number;
  mainPackageFamilyName?: string;
}

interface CatalogEntry {
  checkedAt: string;
  items: CatalogAddon[];
}

interface CatalogFile {
  version: 1;
  games: Record<string, CatalogEntry>;
}

export interface GameContentOptions {
  userDataDir: string;
  installs: InstallService;
  library: LibraryService;
  market?: string;
  /** Injectable discovery command for tests. */
  resolve?: (productId: string) => Promise<ResolvePackageResult>;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function asString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

function asPositiveNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) && value > 0
    ? value
    : undefined;
}

function normalizeProductId(value: unknown): string | undefined {
  const id = asString(value)?.toUpperCase();
  return id && PRODUCT_ID.test(id) ? id : undefined;
}

function normalizeContentId(value: unknown): string | undefined {
  const id = asString(value);
  return id && CONTENT_ID.test(id) ? id.toLowerCase() : undefined;
}

export function parseResolvePackageOutput(output: string): ResolvePackageResult {
  if (Buffer.byteLength(output) > MAX_OUTPUT_BYTES) {
    throw new Error('La respuesta de Microsoft Store es demasiado grande.');
  }
  const data = asRecord(JSON.parse(output));
  if (!data || data.schema !== 1) {
    throw new Error('Microsoft Store devolvió un formato de paquete desconocido.');
  }
  const rootProductId = normalizeProductId(data.rootProductId);
  const market = asString(data.market)?.toUpperCase();
  const status = data.status;
  if (
    !rootProductId ||
    !market ||
    !/^[A-Z]{2}$/.test(market) ||
    (status !== 'ready' && status !== 'choice' && status !== 'unavailable') ||
    !Array.isArray(data.choices) ||
    data.choices.length > MAX_CHOICES
  ) {
    throw new Error('Microsoft Store devolvió una selección de paquete no válida.');
  }

  const choices: ResolveChoice[] = [];
  for (const raw of data.choices) {
    const choice = asRecord(raw);
    const productId = normalizeProductId(choice?.productId);
    const contentId = normalizeContentId(choice?.contentId);
    const title = asString(choice?.title)?.slice(0, 300);
    const packageFormat = asString(choice?.packageFormat);
    const parentProductId =
      choice?.parentProductId === null ||
      choice?.parentProductId === undefined
        ? null
        : (normalizeProductId(choice.parentProductId) ?? null);
    const kind = asString(choice?.kind);
    const platform = asString(choice?.platform);
    if (
      !choice ||
      !productId ||
      !contentId ||
      !title ||
      !packageFormat ||
      !kind ||
      !platform ||
      typeof choice.supported !== 'boolean' ||
      (choice.parentProductId !== null &&
        choice.parentProductId !== undefined &&
        !parentProductId)
    ) {
      throw new Error('Microsoft Store devolvió un paquete no válido.');
    }
    choices.push({
      productId,
      contentId,
      title,
      packageFormat,
      parentProductId,
      kind,
      supported: choice.supported,
      platform,
      downloadBytes: asPositiveNumber(choice.downloadBytes),
      mainPackageFamilyName: asString(choice.mainPackageFamilyName)
    });
  }

  return { rootProductId, market, status, choices };
}

interface DiscoveredPackages {
  addons: CatalogAddon[];
  conflicts: string[];
}

export function discoverAddonPackages(
  results: ResolvePackageResult[],
  baseProductId: string
): DiscoveredPackages {
  const packages = new Map<
    string,
    { choice: ResolveChoice; conflicting: boolean }
  >();
  const conflicts: string[] = [];

  for (const result of results) {
    for (const choice of result.choices) {
      if (
        choice.productId === baseProductId ||
        choice.parentProductId !== baseProductId ||
        choice.kind !== 'Durable' ||
        !choice.supported ||
        choice.platform !== 'Windows.Desktop' ||
        choice.packageFormat.toLowerCase() !== 'msixvc'
      ) {
        continue;
      }
      const current = packages.get(choice.productId);
      if (!current) {
        packages.set(choice.productId, { choice, conflicting: false });
      } else if (current.choice.contentId !== choice.contentId) {
        current.conflicting = true;
      } else if (
        (choice.downloadBytes ?? 0) > (current.choice.downloadBytes ?? 0)
      ) {
        current.choice = choice;
      }
    }
  }

  const addons: CatalogAddon[] = [];
  for (const [productId, entry] of packages) {
    if (entry.conflicting) {
      conflicts.push(productId);
      continue;
    }
    const choice = entry.choice;
    addons.push({
      productId,
      parentProductId: baseProductId,
      title: choice.title,
      contentId: choice.contentId,
      packageFormat: choice.packageFormat,
      sizeBytes: choice.downloadBytes,
      mainPackageFamilyName: choice.mainPackageFamilyName
    });
  }

  addons.sort((a, b) => a.title.localeCompare(b.title, 'es'));
  return { addons, conflicts };
}

async function resolvePackageWithCli(
  cliPath: string,
  productId: string,
  market: string
): Promise<ResolvePackageResult> {
  const child = spawn(
    cliPath,
    [
      'resolve-package',
      productId,
      '--market',
      market,
      '--include-dlc',
      '--json'
    ],
    {
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env }
    }
  );

  let stdout = '';
  let stderr = '';
  let timedOut = false;
  let tooLarge = false;
  const completion = new Promise<number | null>((resolve) => {
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', (chunk: string) => {
      stdout += chunk;
      if (stdout.length > MAX_OUTPUT_BYTES) {
        tooLarge = true;
        child.kill('SIGTERM');
      }
    });
    child.stderr.setEncoding('utf8');
    child.stderr.on('data', (chunk: string) => {
      stderr += chunk;
      if (stderr.length > 16_000) {
        stderr = stderr.slice(-16_000);
      }
    });
    child.on('error', (error) => {
      stderr += `\n${error.message}`;
    });
    child.on('close', (code) => resolve(code));
  });

  const timer = setTimeout(() => {
    timedOut = true;
    child.kill('SIGTERM');
    setTimeout(() => {
      try {
        child.kill('SIGKILL');
      } catch {
        // Already gone.
      }
    }, 1500).unref();
  }, RESOLVE_TIMEOUT_MS);
  timer.unref();

  const code = await completion.finally(() => clearTimeout(timer));
  const detail = sanitizeXodusStderr(stderr);
  if (timedOut) {
    throw new Error(
      `Microsoft Store tardó demasiado en resolver ${productId}.`
    );
  }
  if (tooLarge) {
    throw new Error(
      'Microsoft Store devolvió una respuesta demasiado grande para un complemento.'
    );
  }
  if (code !== 0) {
    throw new Error(
      `No se pudo consultar Microsoft Store para ${productId}.${
        detail ? ` ${detail.split('\n').slice(-1)[0]}` : ''
      }`
    );
  }
  const result = parseResolvePackageOutput(stdout);
  if (result.rootProductId !== productId || result.market !== market) {
    throw new Error('Microsoft Store devolvió un producto o mercado distinto.');
  }
  return result;
}

async function mapLimit<T, R>(
  items: T[],
  limit: number,
  worker: (item: T) => Promise<R>
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  const jobs = Array.from(
    { length: Math.min(limit, items.length) },
    async () => {
      while (next < items.length) {
        const index = next;
        next += 1;
        results[index] = await worker(items[index]);
      }
    }
  );
  await Promise.all(jobs);
  return results;
}

function isCatalogAddon(value: unknown): value is CatalogAddon {
  const item = asRecord(value);
  const productId = normalizeProductId(item?.productId);
  const parentProductId = normalizeProductId(item?.parentProductId);
  return Boolean(
    item &&
      productId &&
      parentProductId &&
      productId === item.productId &&
      parentProductId === item.parentProductId &&
      normalizeContentId(item.contentId) === item.contentId &&
      typeof item.title === 'string' &&
      item.title.length > 0 &&
      item.title.length <= 300 &&
      typeof item.packageFormat === 'string' &&
      (item.sizeBytes === undefined || asPositiveNumber(item.sizeBytes))
  );
}

function isCatalogFile(value: unknown): value is CatalogFile {
  const file = asRecord(value);
  if (!file || file.version !== CACHE_VERSION) {
    return false;
  }
  const games = asRecord(file.games);
  if (!games) {
    return false;
  }
  const ids = Object.keys(games);
  if (ids.length > MAX_ITEMS) {
    return false;
  }
  return ids.every((id) => {
    if (!PRODUCT_ID.test(id)) {
      return false;
    }
    const entry = asRecord(games[id]);
    return Boolean(
      entry &&
        typeof entry.checkedAt === 'string' &&
        Array.isArray(entry.items) &&
        entry.items.length <= MAX_ITEMS &&
        entry.items.every(isCatalogAddon)
    );
  });
}

function statusFromJob(job: InstallJob): GameAddon['status'] {
  if (job.status === 'downloaded') {
    return 'installing';
  }
  return job.status === 'cancelled' ? 'available' : job.status;
}

export class GameContentService {
  private catalog: CatalogFile = { version: CACHE_VERSION, games: {} };
  private catalogLoaded = false;
  private catalogLoading: Promise<void> | null = null;
  private readonly discoveries = new Map<
    string,
    Promise<CatalogAddon[]>
  >();
  private readonly market: string;

  constructor(private readonly options: GameContentOptions) {
    this.market = (options.market ?? STORE_MARKET).toUpperCase();
  }

  async init(): Promise<void> {
    if (this.catalogLoaded) {
      return;
    }
    if (this.catalogLoading) {
      return this.catalogLoading;
    }
    this.catalogLoading = (async () => {
      const saved = await readJson<CatalogFile>(this.catalogueFile());
      if (isCatalogFile(saved)) {
        this.catalog = saved;
      }
      this.catalogLoaded = true;
    })().finally(() => {
      this.catalogLoading = null;
    });
    return this.catalogLoading;
  }

  async getState(
    productId: string,
    refresh = false
  ): Promise<GameContentState> {
    if (!PRODUCT_ID.test(productId)) {
      throw new Error('El juego no es válido.');
    }
    await this.init();
    const baseJob = this.baseJob(productId);
    if (!baseJob) {
      return {
        productId,
        addons: [],
        error: 'El juego no está instalado.'
      };
    }

    let items: CatalogAddon[] = [];
    let error: string | undefined;
    try {
      items = await this.discovered(productId, refresh);
    } catch (reason) {
      items = this.catalog.games[productId]?.items ?? [];
      error =
        reason instanceof Error
          ? reason.message
          : 'No se pudieron consultar los complementos.';
    }

    const addons = await this.mergeAddons(baseJob, items);
    return {
      productId,
      checkedAt: this.catalog.games[productId]?.checkedAt,
      addons,
      error
    };
  }

  async install(
    productId: string,
    addonProductId: string
  ): Promise<InstallJob> {
    if (!PRODUCT_ID.test(productId) || !PRODUCT_ID.test(addonProductId)) {
      throw new Error('El complemento no es válido.');
    }
    const state = await this.getState(productId, true);
    const addon = state.addons.find(
      (item) => item.productId === addonProductId
    );
    if (!addon) {
      throw new Error(
        'Microsoft Store no ofreció ese complemento para este juego.'
      );
    }
    const baseJob = this.baseJob(productId);
    if (!baseJob) {
      throw new Error('Instala el juego base antes de añadir complementos.');
    }
    if (addon.status === 'installed') {
      throw new Error('Este complemento ya está instalado.');
    }

    const existing = this.latestAddonJob(productId, addonProductId);
    const targetPath = this.contentPath(baseJob, addonProductId);
    if (
      existing &&
      existing.targetPath &&
      path.resolve(existing.targetPath) !== path.resolve(targetPath)
    ) {
      throw new Error(
        'La instalación anterior del complemento está en otra carpeta. Desinstálala antes de continuar.'
      );
    }
    if (
      existing &&
      ['queued', 'resolving', 'downloading', 'paused', 'installing'].includes(
        existing.status
      )
    ) {
      return existing;
    }
    await this.ensureContentParent(baseJob, addonProductId);

    return this.options.installs.startContent({
      baseProductId: productId,
      addonProductId,
      title: addon.title,
      contentId: addon.contentId,
      packageFormat: addon.packageFormat,
      sizeBytes: addon.sizeBytes,
      targetPath,
      coverUrl: baseJob.coverUrl
    });
  }

  /**
   * Local-only launch metadata. Never performs a network lookup, so a Store
   * outage cannot prevent the base game from starting.
   */
  async launchContent(productId: string): Promise<{
    contentRoots: string[];
    relatedProductIds: string[];
  }> {
    if (!PRODUCT_ID.test(productId)) {
      return { contentRoots: [], relatedProductIds: [] };
    }
    await this.init();
    const baseJob = this.baseJob(productId);
    if (!baseJob) {
      return { contentRoots: [], relatedProductIds: [] };
    }

    const addonJobs = this.addonJobs(productId);
    const catalogItems = this.catalog.games[productId]?.items ?? [];
    const relatedProductIds = new Set<string>();
    for (const item of catalogItems) {
      relatedProductIds.add(item.productId);
    }
    for (const job of addonJobs) {
      relatedProductIds.add(job.productId);
    }
    for (const id of await readRelatedProductIds(baseJob.targetPath).catch(
      () => []
    )) {
      if (id !== productId) {
        relatedProductIds.add(id);
      }
    }

    const candidates = new Set<string>([
      ...addonJobs.map((job) => job.productId),
      ...catalogItems.map((item) => item.productId)
    ]);
    const managedRoot = path.join(
      path.dirname(path.resolve(baseJob.targetPath)),
      '.linuxbox-content',
      productId
    );
    const entries = await fs
      .readdir(managedRoot, { withFileTypes: true })
      .catch(() => []);
    for (const entry of entries) {
      if (entry.isDirectory() && PRODUCT_ID.test(entry.name)) {
        candidates.add(entry.name);
        relatedProductIds.add(entry.name);
      }
    }
    const roots: string[] = [];
    for (const addonProductId of candidates) {
      const job = addonJobs.find(
        (candidate) => candidate.productId === addonProductId
      );
      if (job && job.status !== 'installed') {
        continue;
      }
      const targetPath = job?.targetPath ?? this.contentPath(baseJob, addonProductId);
      if (
        !isManagedContentPath(targetPath, productId, addonProductId) ||
        !(await inspectContentTarget(targetPath, addonProductId, productId)
          .then((state) => state === 'verified')
          .catch(() => false))
      ) {
        continue;
      }
      roots.push(targetPath);
    }

    return {
      contentRoots: [...new Set(roots)]
        .map((root) => {
          try {
            return contentWindowsRoot(root);
          } catch {
            return undefined;
          }
        })
        .filter((root): root is string => Boolean(root)),
      relatedProductIds: [...relatedProductIds]
        .filter((id) => PRODUCT_ID.test(id) && id !== productId)
        .slice(0, 256)
    };
  }

  private catalogueFile(): string {
    return path.join(this.options.userDataDir, 'content-catalog.json');
  }

  private baseJob(productId: string): InstallJob | undefined {
    return this.options.installs.current.find(
      (job) =>
        job.productId === productId &&
        (job.kind ?? 'game') === 'game' &&
        job.status === 'installed'
    );
  }

  private addonJobs(baseProductId: string): InstallJob[] {
    return this.options.installs.current.filter(
      (job) =>
        job.kind === 'addon' &&
        job.parentProductId === baseProductId &&
        Boolean(job.productId)
    );
  }

  private latestAddonJob(
    baseProductId: string,
    addonProductId: string
  ): InstallJob | undefined {
    return this.addonJobs(baseProductId)
      .filter((job) => job.productId === addonProductId)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
  }

  private contentPath(baseJob: InstallJob, addonProductId: string): string {
    const basePath = path.resolve(baseJob.targetPath);
    return path.join(
      path.dirname(basePath),
      '.linuxbox-content',
      baseJob.productId,
      addonProductId
    );
  }

  private async ensureContentParent(
    baseJob: InstallJob,
    addonProductId: string
  ): Promise<void> {
    const basePath = path.resolve(baseJob.targetPath);
    const parent = await fs.realpath(path.dirname(basePath));
    const target = path.join(
      parent,
      '.linuxbox-content',
      baseJob.productId,
      addonProductId
    );
    if (
      target === basePath ||
      target.startsWith(`${basePath}${path.sep}`) ||
      basePath.startsWith(`${target}${path.sep}`)
    ) {
      throw new Error(
        'La carpeta del complemento no puede solaparse con el juego base.'
      );
    }
    let current = parent;
    for (const part of [
      '.linuxbox-content',
      baseJob.productId,
      addonProductId
    ]) {
      current = path.join(current, part);
      await fs.mkdir(current, { mode: 0o700 }).catch((error) => {
        if ((error as NodeJS.ErrnoException).code !== 'EEXIST') {
          throw error;
        }
      });
      const stats = await fs.lstat(current);
      if (!stats.isDirectory() || stats.isSymbolicLink()) {
        throw new Error(
          'La ruta de contenido administrado no es una carpeta normal.'
        );
      }
    }
    if (/[\0\r\n;]/.test(target)) {
      throw new Error(
        'La ruta del complemento contiene caracteres no válidos.'
      );
    }
  }

  private async discovered(
    baseProductId: string,
    refresh: boolean
  ): Promise<CatalogAddon[]> {
    const cached = this.catalog.games[baseProductId];
    if (
      !refresh &&
      cached &&
      Date.now() - Date.parse(cached.checkedAt) < CACHE_TTL_MS
    ) {
      return cached.items;
    }
    const pending = this.discoveries.get(baseProductId);
    if (pending) {
      return pending;
    }
    const discovery = this.discover(baseProductId, cached).finally(() => {
      this.discoveries.delete(baseProductId);
    });
    this.discoveries.set(baseProductId, discovery);
    return discovery;
  }

  private async discover(
    baseProductId: string,
    cached: CatalogEntry | undefined
  ): Promise<CatalogAddon[]> {
    const resolver =
      this.options.resolve ?? (await this.cliResolver());

    const candidates = new Set<string>([baseProductId]);
    for (const game of this.options.library.current.games) {
      if (
        game.productId !== baseProductId &&
        (game.installable === false || game.bundle === true)
      ) {
        candidates.add(game.productId);
      }
    }
    for (const item of cached?.items ?? []) {
      candidates.add(item.productId);
    }
    for (const job of this.addonJobs(baseProductId)) {
      candidates.add(job.productId);
    }
    const ids = [...candidates].slice(0, MAX_CANDIDATES);

    const failures: string[] = [];
    const results = await mapLimit(
      ids,
      DISCOVERY_CONCURRENCY,
      async (id): Promise<ResolvePackageResult | undefined> => {
        try {
          return await resolver(id);
        } catch (reason) {
          failures.push(
            reason instanceof Error ? reason.message : `Error con ${id}.`
          );
          return undefined;
        }
      }
    );
    const successful = results.filter(
      (result): result is ResolvePackageResult => Boolean(result)
    );
    if (successful.length === 0) {
      throw new Error(
        failures[0] ??
          'No se pudieron consultar los complementos en Microsoft Store.'
      );
    }

    const { addons, conflicts } = discoverAddonPackages(
      successful,
      baseProductId
    );
    if (conflicts.length > 0) {
      throw new Error(
        `Microsoft Store devolvió paquetes ambiguos para ${conflicts.join(
          ', '
        )}. Actualiza la biblioteca e inténtalo de nuevo.`
      );
    }

    let items = addons;
    if (failures.length > 0 && cached) {
      const merged = new Map(
        addons.map((item) => [item.productId, item])
      );
      for (const item of cached.items) {
        if (!merged.has(item.productId)) {
          merged.set(item.productId, item);
        }
      }
      items = [...merged.values()].sort((a, b) =>
        a.title.localeCompare(b.title, 'es')
      );
    }

    const entry: CatalogEntry = {
      checkedAt: new Date().toISOString(),
      items: items.slice(0, MAX_ITEMS)
    };
    this.catalog.games[baseProductId] = entry;
    await this.persistCatalog();
    return entry.items;
  }

  private async cliResolver(): Promise<
    (productId: string) => Promise<ResolvePackageResult>
  > {
    const cliPath = await findXodusCli();
    if (!cliPath) {
      throw new Error(
        'No se encontró el backend de Xodus. Define LINUXBOX_XODUS_CLI o instala el backend para gestionar complementos.'
      );
    }
    return (productId) =>
      resolvePackageWithCli(cliPath, productId, this.market);
  }

  private async mergeAddons(
    baseJob: InstallJob,
    items: CatalogAddon[]
  ): Promise<GameAddon[]> {
    const merged = new Map<string, GameAddon>();
    for (const item of items) {
      merged.set(item.productId, {
        productId: item.productId,
        parentProductId: item.parentProductId,
        title: item.title,
        contentId: item.contentId,
        packageFormat: item.packageFormat,
        sizeBytes: item.sizeBytes,
        status: 'available'
      });
    }

    for (const job of this.addonJobs(baseJob.productId)) {
      if (!merged.has(job.productId)) {
        merged.set(job.productId, {
          productId: job.productId,
          parentProductId: baseJob.productId,
          title: job.title,
          contentId: job.contentId ?? '',
          packageFormat: job.packageFormat ?? 'MSIXVC',
          sizeBytes: job.sizeBytes,
          status: 'available'
        });
      }
    }

    for (const addon of merged.values()) {
      const job = this.latestAddonJob(baseJob.productId, addon.productId);
      if (job) {
        addon.jobId = job.id;
        addon.status = statusFromJob(job);
        addon.progress = job.progress;
        addon.downloadedBytes = job.downloadedBytes;
        addon.totalBytes = job.totalBytes;
        addon.speedBytesPerSecond = job.speedBytesPerSecond;
        addon.error = job.error;
        if (job.status === 'installed') {
          const targetPath =
            job.targetPath ?? this.contentPath(baseJob, addon.productId);
          const valid = await inspectContentTarget(
            targetPath,
            addon.productId,
            baseJob.productId
          )
            .then((state) => state === 'verified')
            .catch(() => false);
          if (!valid) {
            addon.status = 'error';
            addon.error =
              'La carpeta del complemento ya no contiene una instalación válida. Vuelve a instalarlo.';
          }
        }
      } else {
        const targetPath = this.contentPath(baseJob, addon.productId);
        const installed = await inspectContentTarget(
          targetPath,
          addon.productId,
          baseJob.productId
        )
          .then((state) => state === 'verified')
          .catch(() => false);
        if (installed) {
          addon.status = 'installed';
        }
      }
    }

    return [...merged.values()].sort((a, b) =>
      a.title.localeCompare(b.title, 'es')
    );
  }

  private async persistCatalog(): Promise<void> {
    await writeJsonAtomic(
      this.catalogueFile(),
      this.catalog,
      0o600
    ).catch(() => undefined);
  }
}

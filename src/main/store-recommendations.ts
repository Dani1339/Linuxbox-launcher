import { net } from 'electron';
import type {
  StoreRecommendation,
  StoreRecommendations
} from '../shared/types.js';
import { readJson, writeJsonAtomic } from './persistence.js';

type StoreFetcher = (url: string, init: RequestInit) => Promise<Response>;
type FeedPage = Record<string, unknown>;

export interface StoreRecommendationsOptions {
  cacheFile: string;
  locale: string;
  fetcher?: StoreFetcher;
  now?: () => number;
}

interface StoreRecommendationsCacheFile {
  version: 1;
  market: string;
  language: string;
  updatedAt: string;
  products: StoreRecommendation[];
}

const FEED_URL =
  'https://apps.microsoft.com/api/Reco/GetComputedProductsList';
const PAGE_SIZE = 12;
const MAX_PAGES = 2;
const MAX_PRODUCTS = 15;
const REQUEST_TIMEOUT_MS = 15_000;
const RESPONSE_LIMIT = 2_000_000;
const CACHE_TTL_MS = 10 * 60 * 1000;
const MAX_DESCRIPTION = 8_000;
const MAX_TITLE = 200;
const MAX_TEXT = 200;
const MAX_PRICE = 40;
const MAX_CATEGORIES = 4;

const IMAGE_HOSTS = new Set([
  'store-images.s-microsoft.com',
  'store-images.microsoft.com'
]);
const STORE_HOSTS = new Set([
  'www.xbox.com',
  'xbox.com',
  'apps.microsoft.com'
]);
const LANGUAGE_MARKETS: Record<string, string> = {
  de: 'DE',
  en: 'US',
  es: 'ES',
  fr: 'FR',
  it: 'IT',
  ja: 'JP',
  ko: 'KR',
  nl: 'NL',
  pl: 'PL',
  pt: 'BR',
  ru: 'RU',
  zh: 'CN'
};

/** Resolve the public Store market and language from an Electron locale.
 * The recommendation feed is independent from the account market: it only
 * selects display metadata and never affects ownership or installation. */
export function storeLocale(raw: string): {
  market: string;
  language: string;
} {
  const normalized = raw.trim().toLowerCase().replace(/_/g, '-');
  const parts = normalized.split('-');
  const language = parts[0];
  if (!language || !/^[a-z]{2}$/.test(language)) {
    return { market: 'US', language: 'en-us' };
  }
  const region = parts.length > 1 ? parts[parts.length - 1] : '';
  const market =
    /^[a-z]{2}$/.test(region) && region
      ? region.toUpperCase()
      : (LANGUAGE_MARKETS[language] ?? 'US');
  return { market, language: `${language}-${market.toLowerCase()}` };
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function asString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

function asNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value)
    ? value
    : undefined;
}

function normalizeText(
  value: string | undefined,
  maxLength: number,
  singleLine = false
): string | undefined {
  if (!value) {
    return undefined;
  }
  let text = value.replace(/\u0000/g, '').replace(/\r\n?/g, '\n').trim();
  if (singleLine) {
    text = text.replace(/\s+/g, ' ').trim();
  }
  if (!text) {
    return undefined;
  }
  return text.length > maxLength ? text.slice(0, maxLength) : text;
}

function normalizeProductId(value: unknown): string | undefined {
  const productId = asString(value)?.toUpperCase();
  return productId && /^[A-Z0-9]{12}$/.test(productId)
    ? productId
    : undefined;
}

function safeUrl(value: unknown, hosts: Set<string>): string | undefined {
  const raw = asString(value);
  if (!raw) {
    return undefined;
  }
  const normalized = raw.startsWith('//') ? `https:${raw}` : raw;
  if (normalized.length > 2_048) {
    return undefined;
  }
  try {
    const url = new URL(normalized);
    if (
      url.protocol !== 'https:' ||
      url.username ||
      url.password ||
      url.port ||
      !hosts.has(url.hostname.toLowerCase())
    ) {
      return undefined;
    }
    return url.toString();
  } catch {
    return undefined;
  }
}

function pickImage(value: unknown, purposes: string[]): string | undefined {
  const entries = asArray(value);
  for (const purpose of purposes) {
    for (const entry of entries) {
      const record = asRecord(entry);
      const type = asString(record?.imageType)?.toLowerCase();
      if (type !== purpose.toLowerCase()) {
        continue;
      }
      const url = safeUrl(record?.url, IMAGE_HOSTS);
      if (url) {
        return url;
      }
    }
  }
  return undefined;
}

function includedWith(row: Record<string, unknown>): string | undefined {
  const direct = normalizeText(asString(row.plaintextPassName), MAX_TEXT, true);
  if (direct) {
    return direct;
  }
  for (const summary of asArray(row.skusSummary)) {
    for (const entry of asArray(asRecord(summary)?.includedWith)) {
      const name = normalizeText(
        asString(asRecord(entry)?.name),
        MAX_TEXT,
        true
      );
      if (name) {
        return name;
      }
    }
  }
  return undefined;
}

function cleanPrice(value: unknown): string | undefined {
  const text = asString(value)
    ?.replace(/[\u200b\u200c\u200d\ufeff]/g, '')
    .trim();
  return text ? normalizeText(text, MAX_PRICE, true) : undefined;
}

function defaultSale(
  summary: Record<string, unknown> | undefined
): Record<string, unknown> | undefined {
  return asArray(summary?.salePrices)
    .map((entry) => asRecord(entry))
    .find(
      (entry) =>
        entry !== undefined &&
        asString(entry.badgeId)?.toLowerCase() === 'default'
    );
}

function currentDisplayPrice(
  row: Record<string, unknown>
): string | undefined {
  const direct = cleanPrice(asRecord(row.priceInfo)?.displayPrice);
  if (direct) {
    return direct;
  }
  for (const summary of asArray(row.skusSummary)) {
    const record = asRecord(summary);
    const display =
      cleanPrice(defaultSale(record)?.displayPrice) ??
      cleanPrice(record?.displayMSRP);
    if (display) {
      return display;
    }
  }
  return undefined;
}

function originalDisplayPrice(
  row: Record<string, unknown>
): string | undefined {
  const strikethrough = cleanPrice(row.strikethroughPrice);
  if (strikethrough) {
    return strikethrough;
  }
  for (const summary of asArray(row.skusSummary)) {
    const display = cleanPrice(asRecord(summary)?.displayMSRP);
    if (display) {
      return display;
    }
  }
  return undefined;
}

function priceNumbers(row: Record<string, unknown>): {
  current?: number;
  original?: number;
} {
  const priceInfo = asRecord(row.priceInfo);
  let current = asNumber(priceInfo?.price);
  let original = asNumber(priceInfo?.msrp);
  if (current === undefined || original === undefined) {
    for (const summary of asArray(row.skusSummary)) {
      const record = asRecord(summary);
      if (original === undefined) {
        original = asNumber(record?.msrp);
      }
      if (current === undefined) {
        current = asNumber(defaultSale(record)?.price);
      }
      if (current !== undefined && original !== undefined) {
        break;
      }
    }
  }
  return { current, original };
}

function discountPercent(
  current: number | undefined,
  original: number | undefined
): number | undefined {
  if (
    current === undefined ||
    original === undefined ||
    current <= 0 ||
    original <= current
  ) {
    return undefined;
  }
  const percent = Math.round((1 - current / original) * 100);
  return percent > 0 && percent < 100 ? percent : undefined;
}

function normalizeDiscount(value: unknown): number | undefined {
  const discount = asNumber(value);
  return discount !== undefined &&
    Number.isInteger(discount) &&
    discount > 0 &&
    discount < 100
    ? discount
    : undefined;
}

function categories(value: unknown): string[] {
  const result: string[] = [];
  for (const entry of asArray(value)) {
    const category = normalizeText(asString(entry), 60, true);
    if (!category || result.includes(category)) {
      continue;
    }
    result.push(category);
    if (result.length >= MAX_CATEGORIES) {
      break;
    }
  }
  return result;
}

function validIsoDate(value: unknown): string | undefined {
  const raw = asString(value);
  if (!raw) {
    return undefined;
  }
  const date = new Date(raw);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}

function averageRating(value: unknown): number | undefined {
  const rating = asNumber(value);
  return rating !== undefined && rating > 0 && rating <= 5
    ? Math.round(rating * 10) / 10
    : undefined;
}

function parseFeedRow(value: unknown): StoreRecommendation | undefined {
  const row = asRecord(value);
  if (
    !row ||
    row.isGame === false ||
    row.isDemo === true ||
    row.isTrial === true
  ) {
    return undefined;
  }
  const productId = normalizeProductId(row.productId);
  const title = normalizeText(asString(row.title), MAX_TITLE, true);
  if (!productId || !title) {
    return undefined;
  }

  const pass = includedWith(row);
  const { current, original } = priceNumbers(row);
  // TopPaid is a paid chart, but the feed is public and can occasionally
  // contain a free-to-play title. Keep Game Pass offers without a retail
  // price, and require a positive price for everything else.
  if (!pass && (current === undefined || current <= 0)) {
    return undefined;
  }

  const description =
    normalizeText(asString(row.description), MAX_DESCRIPTION) ?? '';
  const publisher = normalizeText(asString(row.publisherName), MAX_TEXT, true);
  const coverUrl =
    safeUrl(row.boxArtUrl, IMAGE_HOSTS) ??
    safeUrl(row.posterArtUrl, IMAGE_HOSTS) ??
    pickImage(row.images, [
      'BoxArt',
      'Poster',
      'FeaturePromotionalSquareArt'
    ]);
  const posterUrl =
    safeUrl(row.posterArtUrl, IMAGE_HOSTS) ??
    pickImage(row.images, ['Poster']);
  const heroUrl =
    pickImage(row.previews, ['SuperHeroArt', 'TitledHeroArt', 'Hero']) ??
    pickImage(row.images, ['SuperHeroArt', 'TitledHeroArt', 'Hero']);
  const storeUrl =
    safeUrl(row.redirectUrl, STORE_HOSTS) ??
    `https://apps.microsoft.com/detail/${productId}`;
  const price = currentDisplayPrice(row);
  const originalDisplay = originalDisplayPrice(row);
  const hasDiscount =
    (current !== undefined &&
      original !== undefined &&
      original > current &&
      current > 0) ||
    (current !== undefined &&
      current > 0 &&
      Boolean(price && originalDisplay && originalDisplay !== price));
  const originalPrice =
    price && originalDisplay && hasDiscount && originalDisplay !== price
      ? originalDisplay
      : undefined;
  const discount = originalPrice
    ? discountPercent(current, original)
    : undefined;
  const rating = averageRating(row.averageRating);
  const releaseDate = validIsoDate(row.releaseDateUtc);

  return {
    productId,
    title,
    description,
    publisher,
    coverUrl,
    posterUrl,
    heroUrl,
    price,
    originalPrice,
    discountPercent: discount,
    includedWith: pass,
    releaseDate,
    averageRating: rating,
    categories: categories(row.categories),
    storeUrl
  };
}

function sanitizeCachedProduct(value: unknown): StoreRecommendation[] {
  const record = asRecord(value);
  const productId = normalizeProductId(record?.productId);
  const title = normalizeText(asString(record?.title), MAX_TITLE, true);
  if (!record || !productId || !title) {
    return [];
  }
  const price = cleanPrice(record.price);
  const original = cleanPrice(record.originalPrice);
  const originalPrice =
    price && original && original !== price ? original : undefined;
  return [
    {
      productId,
      title,
      description:
        normalizeText(asString(record.description), MAX_DESCRIPTION) ?? '',
      publisher: normalizeText(asString(record.publisher), MAX_TEXT, true),
      coverUrl: safeUrl(record.coverUrl, IMAGE_HOSTS),
      posterUrl: safeUrl(record.posterUrl, IMAGE_HOSTS),
      heroUrl: safeUrl(record.heroUrl, IMAGE_HOSTS),
      price,
      originalPrice,
      discountPercent: originalPrice
        ? normalizeDiscount(record.discountPercent)
        : undefined,
      includedWith: normalizeText(
        asString(record.includedWith),
        MAX_TEXT,
        true
      ),
      releaseDate: validIsoDate(record.releaseDate),
      averageRating: averageRating(record.averageRating),
      categories: categories(record.categories),
      storeUrl:
        safeUrl(record.storeUrl, STORE_HOSTS) ??
        `https://apps.microsoft.com/detail/${productId}`
    }
  ];
}

function friendlyError(error: unknown): string {
  if (error instanceof Error) {
    const message = error.message.trim();
    if (/net::|fetch failed|ENOTFOUND|ECONN|ETIMEDOUT/i.test(message)) {
      return 'No se pudo conectar con Microsoft Store. Comprueba tu conexión.';
    }
    if (message) {
      return message;
    }
  }
  return 'No se pudieron cargar los recomendados de Microsoft Store.';
}

/** Public, read-only Microsoft Store recommendations.
 *
 * The service uses the same anonymous Store collection endpoint as the web
 * Store, not the user's account. It never reads tokens, licenses or library
 * data. The result is cached in memory and on disk so the Store page can keep
 * showing a previous selection when the public feed is unavailable. */
export class StoreRecommendationsService {
  private readonly cacheFile: string;
  private readonly fetcher: StoreFetcher;
  private readonly now: () => number;
  private readonly market: string;
  private readonly language: string;
  private memory?: { value: StoreRecommendations; expiresAt: number };
  private disk?: StoreRecommendationsCacheFile;
  private pending?: Promise<StoreRecommendations>;

  constructor(options: StoreRecommendationsOptions) {
    this.cacheFile = options.cacheFile;
    this.fetcher =
      options.fetcher ?? ((url, init) => net.fetch(url, init));
    this.now = options.now ?? (() => Date.now());
    const locale = storeLocale(options.locale);
    this.market = locale.market;
    this.language = locale.language;
  }

  async init(): Promise<void> {
    const saved = await readJson<StoreRecommendationsCacheFile>(this.cacheFile);
    if (
      !saved ||
      saved.version !== 1 ||
      saved.market !== this.market ||
      saved.language !== this.language ||
      !Array.isArray(saved.products)
    ) {
      return;
    }
    const products = saved.products
      .flatMap(sanitizeCachedProduct)
      .slice(0, MAX_PRODUCTS);
    if (products.length === 0) {
      return;
    }
    const updatedAt =
      validIsoDate(saved.updatedAt) ?? new Date(this.now()).toISOString();
    const cache: StoreRecommendationsCacheFile = {
      version: 1,
      market: this.market,
      language: this.language,
      updatedAt,
      products
    };
    this.disk = cache;
    this.memory = {
      value: this.cachedResult(cache, false),
      expiresAt: Date.parse(updatedAt) + CACHE_TTL_MS
    };
  }

  async get(): Promise<StoreRecommendations> {
    if (this.memory && this.memory.expiresAt > this.now()) {
      return structuredClone(this.memory.value);
    }
    if (this.pending) {
      return structuredClone(await this.pending);
    }
    const request = this.refresh();
    this.pending = request;
    try {
      return structuredClone(await request);
    } finally {
      this.pending = undefined;
    }
  }

  private async refresh(): Promise<StoreRecommendations> {
    try {
      const products = await this.fetchRecommendations();
      const updatedAt = new Date(this.now()).toISOString();
      const cache: StoreRecommendationsCacheFile = {
        version: 1,
        market: this.market,
        language: this.language,
        updatedAt,
        products
      };
      this.disk = cache;
      const value = this.cachedResult(cache, false);
      this.memory = {
        value,
        expiresAt: this.now() + CACHE_TTL_MS
      };
      await writeJsonAtomic(this.cacheFile, cache).catch(() => undefined);
      return value;
    } catch (error) {
      const fallback =
        this.memory?.value ??
        (this.disk ? this.cachedResult(this.disk, true) : undefined);
      if (fallback) {
        return { ...fallback, stale: true, error: friendlyError(error) };
      }
      return {
        status: 'error',
        source: 'Microsoft Store',
        market: this.market,
        language: this.language,
        products: [],
        error: friendlyError(error)
      };
    }
  }

  private async fetchRecommendations(): Promise<StoreRecommendation[]> {
    const rows: unknown[] = [];
    for (let page = 1; page <= MAX_PAGES; page += 1) {
      let payload: FeedPage;
      try {
        payload = await this.fetchPage(page);
      } catch (error) {
        if (page === 1) {
          throw error;
        }
        break;
      }
      const pageRows = asArray(payload.productsList);
      rows.push(...pageRows);
      if (pageRows.length === 0 || payload.hasMorePages === false) {
        break;
      }
    }

    const products: StoreRecommendation[] = [];
    const seen = new Set<string>();
    for (const row of rows) {
      const product = parseFeedRow(row);
      if (!product || seen.has(product.productId)) {
        continue;
      }
      seen.add(product.productId);
      products.push(product);
      if (products.length >= MAX_PRODUCTS) {
        break;
      }
    }
    if (products.length === 0) {
      throw new Error('Microsoft Store no devolvió juegos recomendados.');
    }
    return products;
  }

  private async fetchPage(page: number): Promise<FeedPage> {
    const url = new URL(FEED_URL);
    url.searchParams.set('listName', 'TopPaid');
    url.searchParams.set('pgNo', String(page));
    url.searchParams.set('noItems', String(PAGE_SIZE));
    url.searchParams.set('filteredCategories', 'AllProducts');
    url.searchParams.set('mediaType', 'Games');
    url.searchParams.set('gl', this.market);
    url.searchParams.set('hl', this.language);
    url.searchParams.set('exp', '0');

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const response = await this.fetcher(url.toString(), {
        headers: { Accept: 'application/json' },
        credentials: 'omit',
        signal: controller.signal
      });
      if (!response.ok) {
        throw new Error(
          `Microsoft Store no pudo devolver los recomendados (HTTP ${response.status}).`
        );
      }
      const text = await response.text();
      if (text.length > RESPONSE_LIMIT) {
        throw new Error(
          'Microsoft Store devolvió una respuesta demasiado grande.'
        );
      }
      let payload: unknown;
      try {
        payload = JSON.parse(text);
      } catch {
        throw new Error('Microsoft Store devolvió una respuesta no válida.');
      }
      const record = asRecord(payload);
      if (!record) {
        throw new Error('Microsoft Store devolvió una respuesta no válida.');
      }
      return record;
    } catch (error) {
      if (
        error &&
        typeof error === 'object' &&
        'name' in error &&
        (error as { name?: unknown }).name === 'AbortError'
      ) {
        throw new Error('Microsoft Store tardó demasiado en responder.');
      }
      if (error instanceof TypeError) {
        throw new Error(
          'No se pudo conectar con Microsoft Store. Comprueba tu conexión.'
        );
      }
      throw error;
    } finally {
      clearTimeout(timer);
    }
  }

  private cachedResult(
    cache: StoreRecommendationsCacheFile,
    stale: boolean
  ): StoreRecommendations {
    return {
      status: 'ready',
      source: 'Microsoft Store',
      market: cache.market,
      language: cache.language,
      products: structuredClone(cache.products),
      updatedAt: cache.updatedAt,
      ...(stale ? { stale: true } : {})
    };
  }
}

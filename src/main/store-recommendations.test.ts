import { describe, expect, it, vi } from 'vitest';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

vi.mock('electron', () => ({
  net: { fetch: vi.fn() }
}));

import {
  StoreRecommendationsService,
  storeLocale
} from './store-recommendations';

type Handler = (url: URL) => Response | Promise<Response>;

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json' }
  });
}

function row(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    productId: '9nxp44l49shj',
    title: 'Minecraft: Java & Bedrock Edition for PC',
    description: 'Crea, explora y sobrevive en un mundo infinito.',
    publisherName: 'Microsoft Studios',
    boxArtUrl: 'https://store-images.s-microsoft.com/image/box',
    posterArtUrl: 'https://store-images.s-microsoft.com/image/poster',
    previews: [
      {
        imageType: 'SuperHeroArt',
        url: 'https://store-images.s-microsoft.com/image/hero'
      }
    ],
    priceInfo: {
      price: 29.99,
      msrp: 29.99,
      displayPrice: '29,99 €'
    },
    plaintextPassName: 'Xbox Game Pass',
    skusSummary: [{ includedWith: [{ name: 'Xbox Game Pass' }] }],
    categories: ['Acción y aventura'],
    releaseDateUtc: '2022-06-06T22:00:00Z',
    averageRating: 4.6,
    redirectUrl:
      'https://www.xbox.com/games/store/minecraft/9nxp44l49shj',
    isGame: true,
    ...overrides
  };
}

function serviceFor(
  cacheFile: string,
  handler: Handler,
  options: { locale?: string; now?: () => number } = {}
): StoreRecommendationsService {
  return new StoreRecommendationsService({
    cacheFile,
    locale: options.locale ?? 'es-ES',
    now: options.now,
    fetcher: (url) => Promise.resolve(handler(new URL(url)))
  });
}

async function tempDir(): Promise<string> {
  return fs.mkdtemp(path.join(os.tmpdir(), 'linuxbox-store-'));
}

describe('public Store recommendations', () => {
  it('maps the top-paid feed, deduplicates and skips free offers', async () => {
    const dir = await tempDir();
    try {
      const requests: URL[] = [];
      const service = serviceFor(
        path.join(dir, 'store.json'),
        (url) => {
          requests.push(url);
          if (url.searchParams.get('pgNo') === '1') {
            return jsonResponse({
              productsList: [
                row(),
                row({ title: 'Minecraft duplicate' }),
                row({
                  productId: '9freegame001',
                  title: 'Free game',
                  priceInfo: { price: 0, msrp: 0, displayPrice: 'Gratis' },
                  plaintextPassName: undefined,
                  skusSummary: []
                })
              ],
              hasMorePages: true
            });
          }
          return jsonResponse({
            productsList: [
              row({
                productId: '9nxfx68znkk0',
                title: 'Grand Theft Auto V Enhanced (PC)',
                plaintextPassName: undefined,
                skusSummary: []
              })
            ],
            hasMorePages: false
          });
        }
      );

      const result = await service.get();

      expect(result.status).toBe('ready');
      expect(result.market).toBe('ES');
      expect(result.language).toBe('es-es');
      expect(result.products.map((product) => product.productId)).toEqual([
        '9NXP44L49SHJ',
        '9NXFX68ZNKK0'
      ]);
      expect(result.products[0]).toMatchObject({
        title: 'Minecraft: Java & Bedrock Edition for PC',
        publisher: 'Microsoft Studios',
        includedWith: 'Xbox Game Pass',
        price: '29,99 €',
        averageRating: 4.6,
        categories: ['Acción y aventura'],
        coverUrl: 'https://store-images.s-microsoft.com/image/box',
        posterUrl: 'https://store-images.s-microsoft.com/image/poster',
        heroUrl: 'https://store-images.s-microsoft.com/image/hero'
      });
      expect(result.products[0].storeUrl).toContain(
        'www.xbox.com/games/store/minecraft/9nxp44l49shj'
      );
      expect(result.products[0].originalPrice).toBeUndefined();
      expect(result.products[0].discountPercent).toBeUndefined();
      expect(requests).toHaveLength(2);
      expect(requests[0].searchParams.get('listName')).toBe('TopPaid');
      expect(requests[0].searchParams.get('gl')).toBe('ES');
      expect(requests[0].searchParams.get('hl')).toBe('es-es');
      expect(requests[0].searchParams.get('mediaType')).toBe('Games');
    } finally {
      await fs.rm(dir, { recursive: true, force: true });
    }
  });

  it('marks discounted games with current, original and percentage', async () => {
    const dir = await tempDir();
    try {
      const service = serviceFor(
        path.join(dir, 'store.json'),
        () =>
          jsonResponse({
            productsList: [
              row({
                productId: '9SALE0000001',
                title: 'Forza Horizon 6 Standard Edition',
                priceInfo: {
                  price: 52.49,
                  msrp: 69.99,
                  displayPrice: '52,49 €'
                },
                plaintextPassName: undefined,
                skusSummary: [
                  {
                    msrp: 69.99,
                    displayMSRP: '69,99 €',
                    salePrices: [
                      {
                        price: 52.49,
                        displayPrice: '52,49 €',
                        badgeId: 'default'
                      }
                    ]
                  }
                ],
                strikethroughPrice: '69,99 €'
              }),
              row({
                productId: '9SALE0000002',
                title: 'Forza Horizon 5: Edición Estándar',
                priceInfo: {
                  price: 27.99,
                  msrp: 69.99,
                  displayPrice: '27,99 €'
                },
                plaintextPassName: 'Xbox Game Pass',
                skusSummary: [
                  {
                    msrp: 69.99,
                    displayMSRP: '69,99 €',
                    includedWith: [{ name: 'Xbox Game Pass' }],
                    salePrices: [
                      {
                        price: 27.99,
                        displayPrice: '27,99 €',
                        badgeId: 'default'
                      }
                    ]
                  }
                ],
                strikethroughPrice: '\u200b'
              })
            ],
            hasMorePages: false
          })
      );

      const result = await service.get();

      expect(result.products[0]).toMatchObject({
        price: '52,49 €',
        originalPrice: '69,99 €',
        discountPercent: 25
      });
      expect(result.products[1]).toMatchObject({
        price: '27,99 €',
        originalPrice: '69,99 €',
        discountPercent: 60,
        includedWith: 'Xbox Game Pass'
      });
    } finally {
      await fs.rm(dir, { recursive: true, force: true });
    }
  });

  it('drops foreign artwork and falls back to the official product page', async () => {
    const dir = await tempDir();
    try {
      const service = serviceFor(path.join(dir, 'store.json'), () =>
        jsonResponse({
          productsList: [
            row({
              productId: '9unsafe00001',
              boxArtUrl: 'https://evil.example/cover',
              posterArtUrl: 'http://store-images.s-microsoft.com/insecure',
              previews: [
                {
                  imageType: 'SuperHeroArt',
                  url: 'https://evil.example/hero'
                }
              ],
              redirectUrl: 'https://evil.example/game'
            })
          ],
          hasMorePages: false
        })
      );

      const product = (await service.get()).products[0];

      expect(product.coverUrl).toBeUndefined();
      expect(product.heroUrl).toBeUndefined();
      expect(product.storeUrl).toBe(
        'https://apps.microsoft.com/detail/9UNSAFE00001'
      );
    } finally {
      await fs.rm(dir, { recursive: true, force: true });
    }
  });

  it('caches a selection and serves it as stale when the refresh fails', async () => {
    const dir = await tempDir();
    try {
      let now = Date.parse('2026-12-03T12:00:00Z');
      let calls = 0;
      let fail = false;
      const service = serviceFor(
        path.join(dir, 'store.json'),
        () => {
          calls += 1;
          if (fail) {
            return jsonResponse({}, 503);
          }
          return jsonResponse({
            productsList: [row()],
            hasMorePages: false
          });
        },
        { now: () => now }
      );

      const first = await service.get();
      expect(first.status).toBe('ready');
      expect(first.products).toHaveLength(1);
      expect(calls).toBe(1);

      const cached = await service.get();
      expect(cached.products).toHaveLength(1);
      expect(calls).toBe(1);

      now += 11 * 60 * 1000;
      fail = true;
      const stale = await service.get();
      expect(stale.status).toBe('ready');
      expect(stale.stale).toBe(true);
      expect(stale.products).toHaveLength(1);
      expect(stale.error).toContain('503');
      expect(calls).toBe(2);

      const retried = await service.get();
      expect(retried.stale).toBe(true);
      expect(calls).toBe(3);
    } finally {
      await fs.rm(dir, { recursive: true, force: true });
    }
  });

  it('reuses the last selection from disk after a restart', async () => {
    const dir = await tempDir();
    try {
      let now = Date.parse('2026-12-03T12:00:00Z');
      const cacheFile = path.join(dir, 'store.json');
      const first = serviceFor(
        cacheFile,
        () =>
          jsonResponse({
            productsList: [row()],
            hasMorePages: false
          }),
        { now: () => now }
      );
      await first.init();
      const initial = await first.get();
      expect(initial.status).toBe('ready');

      const saved = JSON.parse(
        await fs.readFile(cacheFile, 'utf8')
      ) as { products: unknown[] };
      expect(saved.products).toHaveLength(1);

      now += 11 * 60 * 1000;
      const second = serviceFor(cacheFile, () => jsonResponse({}, 503), {
        now: () => now
      });
      await second.init();
      const stale = await second.get();

      expect(stale.status).toBe('ready');
      expect(stale.stale).toBe(true);
      expect(stale.products[0].productId).toBe(
        initial.products[0].productId
      );
      expect(stale.updatedAt).toBe(initial.updatedAt);
    } finally {
      await fs.rm(dir, { recursive: true, force: true });
    }
  });

  it('keeps page one when page two fails', async () => {
    const dir = await tempDir();
    try {
      const service = serviceFor(
        path.join(dir, 'store.json'),
        (url) =>
          url.searchParams.get('pgNo') === '1'
            ? jsonResponse({
                productsList: [row()],
                hasMorePages: true
              })
            : jsonResponse({}, 503)
      );

      const result = await service.get();

      expect(result.status).toBe('ready');
      expect(result.products).toHaveLength(1);
      expect(result.stale).toBeUndefined();
    } finally {
      await fs.rm(dir, { recursive: true, force: true });
    }
  });

  it('returns an actionable error when the feed is unavailable', async () => {
    const dir = await tempDir();
    try {
      const service = serviceFor(
        path.join(dir, 'store.json'),
        () => jsonResponse({}, 503)
      );

      const result = await service.get();

      expect(result.status).toBe('error');
      expect(result.products).toEqual([]);
      expect(result.error).toContain('503');
    } finally {
      await fs.rm(dir, { recursive: true, force: true });
    }
  });

  it('caps the selection at fifteen unique games', async () => {
    const dir = await tempDir();
    try {
      const rows = Array.from({ length: 20 }, (_, index) =>
        row({
          productId: `9CAP${String(index).padStart(8, '0')}`,
          title: `Game ${index}`
        })
      );
      const service = serviceFor(
        path.join(dir, 'store.json'),
        (url) =>
          jsonResponse({
            productsList:
              url.searchParams.get('pgNo') === '1'
                ? rows.slice(0, 12)
                : rows.slice(12),
            hasMorePages: url.searchParams.get('pgNo') === '1'
          })
      );

      const result = await service.get();

      expect(result.products).toHaveLength(15);
      expect(
        new Set(result.products.map((product) => product.productId)).size
      ).toBe(15);
    } finally {
      await fs.rm(dir, { recursive: true, force: true });
    }
  });
});

describe('public Store locale', () => {
  it('derives a stable public market from the system locale', () => {
    expect(storeLocale('es')).toEqual({
      market: 'ES',
      language: 'es-es'
    });
    expect(storeLocale('es-ES')).toEqual({
      market: 'ES',
      language: 'es-es'
    });
    expect(storeLocale('en_US')).toEqual({
      market: 'US',
      language: 'en-us'
    });
    expect(storeLocale('es-419')).toEqual({
      market: 'ES',
      language: 'es-es'
    });
    expect(storeLocale('en-GB')).toEqual({
      market: 'GB',
      language: 'en-gb'
    });
    expect(storeLocale('')).toEqual({
      market: 'US',
      language: 'en-us'
    });
  });
});

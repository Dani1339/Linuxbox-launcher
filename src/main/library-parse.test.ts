import { describe, expect, it } from 'vitest';
import type { LibraryGame } from '../shared/types';
import {
  collectProductIds,
  isPcGameProduct,
  mapDisplayProduct,
  mergeLibraryGames,
  normalizeCoverUrl,
  parseLibraryProductId,
  readContinuationToken,
  readPcDownloadSize,
  readPcPackage,
  sortLibraryGames
} from './library-parse';

describe('Microsoft Store entitlement parsing', () => {
  it('collects and deduplicates valid BigIDs', () => {
    const ids = collectProductIds({
      items: [
        { productId: '9PK087LNGJC5' },
        { productId: '9pk087lngjc5' },
        { productId: 'not-a-product' },
        { productId: '9NBLGGH4R315', isTrial: true },
        { productId: '9WZDNCRFJ3PZ', status: 'Expired' },
        { ProductId: '9NBLGGH4R315' }
      ]
    });
    expect(ids).toEqual(['9PK087LNGJC5', '9NBLGGH4R315']);
  });

  it('supports purchase and inventory response shapes', () => {
    expect(
      collectProductIds({ items: [{ ProductId: '9NBLGGH4R315' }] })
    ).toEqual(['9NBLGGH4R315']);
    expect(collectProductIds([{ productId: '9PK087LNGJC5' }])).toEqual([
      '9PK087LNGJC5'
    ]);
  });

  it('reads continuation tokens from either API spelling', () => {
    expect(readContinuationToken({ continuationToken: 'next-a' })).toBe(
      'next-a'
    );
    expect(readContinuationToken({ pagingToken: 'next-b' })).toBe('next-b');
    expect(readContinuationToken({ items: [] })).toBeNull();
  });
});

describe('manual library imports', () => {
  it('accepts a bare BigID or a Microsoft Store URL', () => {
    expect(parseLibraryProductId('9p2vgctbmm52')).toBe('9P2VGCTBMM52');
    expect(
      parseLibraryProductId(
        'https://apps.microsoft.com/detail/9P2VGCTBMM52?hl=es-ES'
      )
    ).toBe('9P2VGCTBMM52');
    expect(
      parseLibraryProductId(
        'https://www.xbox.com/es-ES/games/store/microsoft-flight-simulator-2024/9P38D19T7LRV'
      )
    ).toBe('9P38D19T7LRV');
    expect(
      parseLibraryProductId('https://example.com/?productId=9P2VGCTBMM52')
    ).toBe('9P2VGCTBMM52');
    expect(parseLibraryProductId('not a game')).toBeNull();
  });

  it('merges manual entries without duplicating fetched games', () => {
    const fetched = [
      {
        id: '9AAAAAAAAAAA',
        productId: '9AAAAAAAAAAA',
        title: 'Fetched',
        developer: 'Store',
        kind: 'owned' as const
      }
    ];
    const manual = [
      {
        id: '9AAAAAAAAAAA',
        productId: '9AAAAAAAAAAA',
        title: 'Manual duplicate',
        developer: 'Store',
        kind: 'owned' as const,
        manual: true
      },
      {
        id: '9BBBBBBBBBBB',
        productId: '9BBBBBBBBBBB',
        title: 'Manual only',
        developer: 'Store',
        kind: 'owned' as const,
        manual: true
      }
    ];
    expect(mergeLibraryGames(fetched, manual)).toEqual([fetched[0], manual[1]]);
  });
});

describe('Display Catalog mapping', () => {
  const product = {
    ProductId: '9PK087LNGJC5',
    ProductType: 'Game',
    ProductFamilyName: 'Games',
    AllowedPlatforms: ['PC'],
    LocalizedProperties: [
      {
        ProductTitle: 'Aether Run',
        DeveloperName: 'Vela Nova',
        PublisherName: 'Vela Nova',
        Images: [
          {
            ImagePurpose: 'Poster',
            Uri: '//store-images.s-microsoft.com/image/apps.1'
          }
        ]
      }
    ]
  };

  it('maps a PC game to a library entry', () => {
    const game = mapDisplayProduct(product);
    expect(game).toMatchObject({
      id: '9PK087LNGJC5',
      productId: '9PK087LNGJC5',
      title: 'Aether Run',
      developer: 'Vela Nova',
      publisher: 'Vela Nova',
      kind: 'owned'
    });
    expect(game?.coverUrl).toBe(
      'https://store-images.s-microsoft.com/image/apps.1'
    );
  });

  it('filters applications and console-only products', () => {
    expect(
      mapDisplayProduct({
        ...product,
        ProductType: 'Application',
        ProductFamilyName: 'Apps'
      })
    ).toBeNull();

    const consoleOnly = {
      ...product,
      AllowedPlatforms: ['XboxOne'],
      DisplaySkuAvailabilities: [
        {
          Sku: {
            Properties: {
              Packages: [
                {
                  PlatformDependencies: [{ PlatformName: 'XboxOne' }]
                }
              ]
            }
          }
        }
      ]
    };
    expect(isPcGameProduct(consoleOnly)).toBe(false);
    expect(mapDisplayProduct(consoleOnly)).toBeNull();
  });

  it('keeps games with Xbox Play Anywhere or PC packages', () => {
    const xpa = {
      ProductId: '9NBLGGH4R315',
      ProductType: 'Game',
      ProductFamilyName: 'Games',
      Properties: { XboxPlayAnywhere: true },
      LocalizedProperties: [
        { ProductTitle: 'Hollow Crown', DeveloperName: 'Mirefall' }
      ]
    };
    expect(isPcGameProduct(xpa)).toBe(true);

    const desktopPackage = {
      ProductId: '9NBLGGH4R315',
      ProductType: 'Game',
      ProductFamilyName: 'Games',
      DisplaySkuAvailabilities: [
        {
          Sku: {
            Properties: {
              Packages: [
                {
                  PlatformDependencies: [{ PlatformName: 'Desktop' }]
                }
              ]
            }
          }
        }
      ],
      LocalizedProperties: [
        { ProductTitle: 'Iron Tide', DeveloperName: 'Breakwater' }
      ]
    };
    expect(isPcGameProduct(desktopPackage)).toBe(true);
  });

  it('only allows cover images from Microsoft image hosts', () => {
    expect(
      normalizeCoverUrl('//store-images.s-microsoft.com/image/apps.1')
    ).toBe('https://store-images.s-microsoft.com/image/apps.1');
    expect(normalizeCoverUrl('https://evil.test/cover.png')).toBeUndefined();
    expect(
      normalizeCoverUrl('https://store-images.s-microsoft.com.evil.test/x')
    ).toBeUndefined();
  });

  it('reads the PC download size and skips console packages', () => {
    const productWithPackages = {
      ...product,
      DisplaySkuAvailabilities: [
        {
          Sku: {
            Properties: {
              Packages: [
                {
                  PackageFormat: 'XVC',
                  MaxDownloadSizeInBytes: 162_640_646_144,
                  Architectures: ['x64'],
                  PlatformDependencies: [{ PlatformName: 'Windows.Xbox' }]
                },
                {
                  PackageFormat: 'MSIXVC',
                  ContentId: '3d263e92-93cd-4f9b-90c7-5438150cecbf',
                  MaxDownloadSizeInBytes: 159_927_640_064,
                  Architectures: ['x64'],
                  PlatformDependencies: [{ PlatformName: 'Windows.Desktop' }]
                }
              ]
            }
          }
        }
      ]
    };
    expect(readPcDownloadSize(productWithPackages)).toBe(159_927_640_064);
    expect(readPcPackage(productWithPackages)).toMatchObject({
      sizeBytes: 159_927_640_064,
      contentId: '3d263e92-93cd-4f9b-90c7-5438150cecbf',
      packageFormat: 'MSIXVC'
    });
    expect(mapDisplayProduct(productWithPackages)).toMatchObject({
      sizeBytes: 159_927_640_064,
      contentId: '3d263e92-93cd-4f9b-90c7-5438150cecbf',
      packageFormat: 'MSIXVC'
    });
  });

  it('recognizes an edition bundle without its own PC package', () => {
    const bundle = readPcPackage({
      ProductId: '9MTLKM2DJMZ2',
      ProductType: 'Game',
      DisplaySkuAvailabilities: [
        {
          Sku: {
            Properties: {
              BundledSkus: [
                { BigId: '9NNX1VVR3KNQ' },
                { BigId: '9PNSZ7GMWCQZ' }
              ],
              Packages: []
            }
          }
        }
      ]
    });
    expect(bundle).toMatchObject({
      installable: false,
      bundle: true,
      bundledProductIds: ['9NNX1VVR3KNQ', '9PNSZ7GMWCQZ']
    });
    expect(bundle.unsupportedReason).toContain('edición');
  });

  it('prefers x64 PC packages over neutral ones', () => {
    expect(
      readPcDownloadSize({
        DisplaySkuAvailabilities: [
          {
            Sku: {
              Properties: {
                Packages: [
                  {
                    PackageFormat: 'AppxBundle',
                    MaxDownloadSizeInBytes: 91_276_834,
                    Architectures: ['neutral'],
                    PlatformDependencies: [{ PlatformName: 'Windows.Universal' }]
                  },
                  {
                    PackageFormat: 'AppxBundle',
                    MaxDownloadSizeInBytes: 95_201_005,
                    Architectures: ['x64'],
                    PlatformDependencies: [{ PlatformName: 'Windows.Universal' }]
                  }
                ]
              }
            }
          }
        ]
      })
    ).toBe(95_201_005);
  });

  it('blocks UWP/Appx packages and allows MSIXVC with VCLibs only', () => {
    const base = {
      PlatformDependencies: [{ PlatformName: 'Windows.Desktop' }],
      Architectures: ['x64'],
      MaxDownloadSizeInBytes: 1000
    };
    const uwp = readPcPackage({
      DisplaySkuAvailabilities: [
        {
          Sku: {
            Properties: {
              Packages: [
                {
                  ...base,
                  PackageFormat: 'MSIXVC',
                  ContentId: '3d263e92-93cd-4f9b-90c7-5438150cecbf',
                  FrameworkDependencies: [
                    { PackageIdentity: 'Microsoft.WindowsAppRuntime.1.8' }
                  ]
                }
              ]
            }
          }
        }
      ]
    });
    expect(uwp.installable).toBe(false);
    expect(uwp.unsupportedReason).toContain('Windows App Runtime');

    const appx = readPcPackage({
      DisplaySkuAvailabilities: [
        {
          Sku: {
            Properties: {
              Packages: [
                {
                  ...base,
                  PackageFormat: 'AppxBundle',
                  ContentId: '86fd8ab2-940b-dba1-ba34-7a3dad8b9b98'
                }
              ]
            }
          }
        }
      ]
    });
    expect(appx.installable).toBe(false);
    expect(appx.unsupportedReason).toContain('AppxBundle');

    const vclibs = readPcPackage({
      DisplaySkuAvailabilities: [
        {
          Sku: {
            Properties: {
              Packages: [
                {
                  ...base,
                  PackageFormat: 'MSIXVC',
                  ContentId: '3d263e92-93cd-4f9b-90c7-5438150cecbf',
                  FrameworkDependencies: [
                    {
                      PackageIdentity:
                        'Microsoft.VCLibs.140.00.UWPDesktop'
                    }
                  ]
                }
              ]
            }
          }
        }
      ]
    });
    expect(vclibs.installable).toBe(true);
    expect(vclibs.unsupportedReason).toBeUndefined();
  });

  it('returns no size when only console packages exist', () => {
    expect(
      readPcDownloadSize({
        DisplaySkuAvailabilities: [
          {
            Sku: {
              Properties: {
                Packages: [
                  {
                    PackageFormat: 'XVC',
                    MaxDownloadSizeInBytes: 1000,
                    PlatformDependencies: [{ PlatformName: 'Windows.Xbox' }]
                  }
                ]
              }
            }
          }
        ]
      })
    ).toBeUndefined();
  });

  it('sorts library entries by title', () => {
    const games: LibraryGame[] = [
      {
        id: 'A',
        productId: 'AAAAAAAAAAAA',
        title: 'Zeta',
        developer: 'D',
        kind: 'owned'
      },
      {
        id: 'B',
        productId: 'BBBBBBBBBBBB',
        title: 'Álpha',
        developer: 'D',
        kind: 'owned'
      }
    ];
    expect(sortLibraryGames(games).map((game) => game.title)).toEqual([
      'Álpha',
      'Zeta'
    ]);
  });
});

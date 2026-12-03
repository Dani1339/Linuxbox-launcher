import type { LibraryGame } from '../shared/types.js';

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

/** Case-insensitive field lookup for Microsoft JSON payloads. */
function field(
  record: Record<string, unknown> | null,
  names: string[]
): unknown {
  if (!record) {
    return undefined;
  }
  for (const name of names) {
    if (Object.prototype.hasOwnProperty.call(record, name)) {
      return record[name];
    }
  }
  const lower = new Map(
    Object.keys(record).map((key) => [key.toLowerCase(), key])
  );
  for (const name of names) {
    const key = lower.get(name.toLowerCase());
    if (key) {
      return record[key];
    }
  }
  return undefined;
}

export function normalizeProductId(value: unknown): string | null {
  const raw = asString(value);
  if (!raw) {
    return null;
  }
  const id = raw.toUpperCase();
  return /^[A-Z0-9]{12}$/.test(id) ? id : null;
}

/** Accept a bare BigID or a Microsoft Store/Xbox product URL. */
export function parseLibraryProductId(value: unknown): string | null {
  const raw = asString(value);
  if (!raw) {
    return null;
  }
  const direct = normalizeProductId(raw);
  if (direct) {
    return direct;
  }
  if (!/^https?:\/\//i.test(raw)) {
    return null;
  }
  const query = raw.match(
    /[?&](?:productId|storeId|bigId)=([A-Z0-9]{12})(?:&|$)/i
  );
  if (query) {
    return normalizeProductId(query[1]);
  }
  const path =
    raw.match(/\/(?:detail|store\/[^/?#]+)\/([A-Z0-9]{12})(?:[/?#]|$)/i) ??
    raw.match(/\/([A-Z0-9]{12})(?:[/?#]|$)/i);
  return path ? normalizeProductId(path[1]) : null;
}

/** Merge the automatically fetched library with local manual additions. */
export function mergeLibraryGames(
  fetched: LibraryGame[],
  manual: LibraryGame[]
): LibraryGame[] {
  const merged = new Map<string, LibraryGame>();
  for (const game of fetched) {
    merged.set(game.productId, game);
  }
  for (const game of manual) {
    if (!merged.has(game.productId)) {
      merged.set(game.productId, game);
    }
  }
  return sortLibraryGames([...merged.values()]);
}

function isDeadEntitlement(item: Record<string, unknown>): boolean {
  if (field(item, ['isTrial', 'IsTrial']) === true) {
    return true;
  }
  const status = asString(field(item, ['status', 'Status']));
  return Boolean(
    status && /^(expired|revoked|invalid|cancelled|canceled)$/i.test(status)
  );
}

/**
 * Extract BigIDs from any of the Collections/purchase/inventory responses.
 */
export function collectProductIds(value: unknown): string[] {
  const root = asRecord(value);
  const items = root
    ? asArray(field(root, ['items', 'Items']))
    : asArray(value);
  const ids = new Set<string>();

  for (const rawItem of items) {
    const item = asRecord(rawItem);
    if (!item || isDeadEntitlement(item)) {
      continue;
    }
    const id = normalizeProductId(
      field(item, [
        'productId',
        'ProductId',
        'productID',
        'bigId',
        'BigId',
        'id',
        'Id'
      ])
    );
    if (id) {
      ids.add(id);
    }
  }

  return [...ids];
}

export function readContinuationToken(value: unknown): string | null {
  const root = asRecord(value);
  return (
    asString(
      field(root, [
        'continuationToken',
        'ContinuationToken',
        'pagingToken',
        'PagingToken'
      ])
    ) ?? null
  );
}

function isPcPlatformName(name: string): boolean {
  const lower = name.toLowerCase();
  return (
    !lower.includes('xbox') &&
    !lower.includes('console') &&
    (lower.includes('desktop') ||
      lower.includes('universal') ||
      lower.includes('windows') ||
      lower.includes('win32') ||
      lower === 'pc')
  );
}

function isConsolePlatformName(name: string): boolean {
  const lower = name.toLowerCase();
  return lower.includes('xbox') || lower.includes('console');
}

export function isPcGameProduct(value: unknown): boolean {
  const product = asRecord(value);
  if (!product) {
    return false;
  }

  const type = asString(field(product, ['ProductType', 'productType']));
  const kind = asString(field(product, ['ProductKind', 'productKind']));
  const family = asString(
    field(product, ['ProductFamilyName', 'productFamilyName'])
  );
  const labels = [type, kind, family]
    .filter((label): label is string => Boolean(label))
    .map((label) => label.toLowerCase());

  if (
    labels.some(
      (label) =>
        label === 'application' ||
        label === 'apps' ||
        label === 'consumable' ||
        label.includes('add-on') ||
        label.includes('addon')
    )
  ) {
    return false;
  }

  const hasGameLabel = labels.some(
    (label) => label === 'game' || label === 'games'
  );
  if (labels.length > 0 && !hasGameLabel) {
    return false;
  }

  const properties = asRecord(field(product, ['Properties', 'properties']));
  const xpa =
    field(properties, ['XboxPlayAnywhere', 'xboxPlayAnywhere']) === true ||
    asArray(field(properties, ['Attributes', 'attributes'])).some((attr) => {
      const name = asString(field(asRecord(attr), ['Name', 'name']));
      return name?.toUpperCase() === 'XPA';
    });

  const allowedPlatforms = asArray(
    field(product, ['AllowedPlatforms', 'allowedPlatforms'])
  )
    .map((platform) => asString(platform))
    .filter((platform): platform is string => Boolean(platform));
  const allowedPc = allowedPlatforms.some(isPcPlatformName);
  const allowedConsole = allowedPlatforms.some(isConsolePlatformName);

  let hasPcPackage = false;
  let hasXboxPackage = false;
  for (const rawSku of asArray(
    field(product, ['DisplaySkuAvailabilities', 'displaySkuAvailabilities'])
  )) {
    const sku = asRecord(field(asRecord(rawSku), ['Sku', 'sku']));
    const packages = asArray(
      field(asRecord(field(sku, ['Properties', 'properties'])), [
        'Packages',
        'packages'
      ])
    );
    for (const rawPackage of packages) {
      for (const rawDependency of asArray(
        field(asRecord(rawPackage), [
          'PlatformDependencies',
          'platformDependencies'
        ])
      )) {
        const name = asString(
          field(asRecord(rawDependency), ['PlatformName', 'platformName'])
        );
        if (!name) {
          continue;
        }
        if (isPcPlatformName(name)) {
          hasPcPackage = true;
        } else if (isConsolePlatformName(name)) {
          hasXboxPackage = true;
        }
      }
    }
  }

  if (xpa || hasPcPackage || allowedPc) {
    return true;
  }
  if (hasXboxPackage || allowedConsole) {
    return false;
  }
  return true;
}

export interface PcPackageInfo {
  sizeBytes?: number;
  contentId?: string;
  packageFormat?: string;
  packageFamilyName?: string;
  installable?: boolean;
  unsupportedReason?: string;
  /** The product is an edition/bundle that groups other Store products. */
  bundle?: boolean;
  bundledProductIds?: string[];
}

export function isWindowsAppRuntimeDependency(identity: string): boolean {
  return /^Microsoft\.(WindowsAppRuntime|WindowsAppSDK|UI\.Xaml)\./i.test(
    identity
  );
}

/**
 * Pick the PC package from a Display Catalog product. Console packages
 * (Windows.Xbox) are ignored so downloads and space calculations never use the
 * wrong file.
 */
export function readPcPackage(value: unknown): PcPackageInfo {
  const product = asRecord(value);
  if (!product) {
    return {};
  }

  let best:
    | {
        score: number;
        size: number;
        contentId?: string;
        packageFormat?: string;
        packageFamilyName?: string;
        frameworkDependencies: string[];
      }
    | undefined;
  const bundledProductIds = new Set<string>();

  for (const rawSku of asArray(
    field(product, ['DisplaySkuAvailabilities', 'displaySkuAvailabilities'])
  )) {
    const sku = asRecord(field(asRecord(rawSku), ['Sku', 'sku']));
    const properties = asRecord(field(sku, ['Properties', 'properties']));
    const fulfillment = asRecord(
      field(properties, ['FulfillmentData', 'fulfillmentData'])
    );
    const packages = asArray(field(properties, ['Packages', 'packages']));

    for (const rawBundled of asArray(
      field(properties, ['BundledSkus', 'bundledSkus'])
    )) {
      const bundledId = normalizeProductId(
        field(asRecord(rawBundled), ['BigId', 'bigId'])
      );
      if (bundledId) {
        bundledProductIds.add(bundledId);
      }
    }

    for (const rawPackage of packages) {
      const pkg = asRecord(rawPackage);
      const platforms = asArray(
        field(pkg, ['PlatformDependencies', 'platformDependencies'])
      )
        .map((dependency) =>
          asString(
            field(asRecord(dependency), ['PlatformName', 'platformName'])
          )
        )
        .filter((name): name is string => Boolean(name));
      if (!platforms.some(isPcPlatformName)) {
        continue;
      }

      const rawSize = Number(
        field(pkg, ['MaxDownloadSizeInBytes', 'maxDownloadSizeInBytes'])
      );
      if (!Number.isFinite(rawSize) || rawSize <= 0) {
        continue;
      }

      const format =
        asString(field(pkg, ['PackageFormat', 'packageFormat']))?.toLowerCase() ??
        '';
      const architectures = asArray(
        field(pkg, ['Architectures', 'architectures'])
      ).map((architecture) => asString(architecture)?.toLowerCase() ?? '');
      const frameworkDependencies = asArray(
        field(pkg, ['FrameworkDependencies', 'frameworkDependencies'])
      )
        .map((dependency) =>
          asString(
            field(asRecord(dependency), [
              'PackageIdentity',
              'packageIdentity'
            ])
          )
        )
        .filter((identity): identity is string => Boolean(identity));

      let score = 1;
      if (format === 'msixvc') {
        score += 4;
      } else if (format === 'appxbundle' || format === 'appx') {
        score += 3;
      }
      if (architectures.includes('x64')) {
        score += 2;
      } else if (architectures.includes('neutral')) {
        score += 1;
      }

      if (
        !best ||
        score > best.score ||
        (score === best.score && rawSize > best.size)
      ) {
        best = {
          score,
          size: rawSize,
          contentId:
            asString(field(pkg, ['ContentId', 'contentId'])) ??
            asString(field(fulfillment, ['ContentId', 'contentId'])),
          packageFormat:
            asString(field(pkg, ['PackageFormat', 'packageFormat'])) ??
            undefined,
          packageFamilyName:
            asString(field(pkg, ['PackageFamilyName', 'packageFamilyName'])) ??
            asString(
              field(fulfillment, ['PackageFamilyName', 'packageFamilyName'])
            ),
          frameworkDependencies
        };
      }
    }
  }

  const bundled = [...bundledProductIds]
    .filter(
      (id) =>
        id !== normalizeProductId(field(product, ['ProductId', 'productId']))
    )
    .slice(0, 64);

  if (!best) {
    if (bundled.length > 0) {
      return {
        installable: false,
        bundle: true,
        bundledProductIds: bundled,
        unsupportedReason:
          'Es una edición o paquete que agrupa juegos y complementos. Instala el juego base y añade los complementos desde su ficha.'
      };
    }
    return {
      installable: false,
      unsupportedReason:
        'No se encontró un paquete de PC compatible para este juego.'
    };
  }

  const format = best.packageFormat?.toLowerCase() ?? '';
  const unsupported: string[] = [];
  if (format !== 'msixvc') {
    unsupported.push(
      format
        ? `El formato de paquete ${best.packageFormat} no es compatible con el instalador actual.`
        : 'No se pudo determinar un formato de paquete compatible.'
    );
  }
  if (best.frameworkDependencies.some(isWindowsAppRuntimeDependency)) {
    unsupported.push(
      'Requiere Windows App Runtime (UWP/MSIX), que no está disponible en Wine/Proton.'
    );
  }

  return {
    sizeBytes: best.size,
    contentId: best.contentId,
    packageFormat: best.packageFormat,
    packageFamilyName: best.packageFamilyName,
    installable: unsupported.length === 0,
    unsupportedReason: unsupported.length > 0 ? unsupported.join(' ') : undefined,
    ...(bundled.length > 0
      ? { bundle: true, bundledProductIds: bundled }
      : {})
  };
}

export function readPcDownloadSize(value: unknown): number | undefined {
  return readPcPackage(value).sizeBytes;
}

export function normalizeCoverUrl(value: unknown): string | undefined {
  const raw = asString(value);
  if (!raw) {
    return undefined;
  }
  try {
    const url = new URL(raw.startsWith('//') ? `https:${raw}` : raw);
    if (
      url.protocol !== 'https:' ||
      url.username ||
      url.password ||
      url.port ||
      ![
        'store-images.s-microsoft.com',
        'store-images.microsoft.com',
        'images-eds-ssl.xboxlive.com'
      ].includes(url.hostname)
    ) {
      return undefined;
    }
    return url.toString();
  } catch {
    return undefined;
  }
}

export function mapDisplayProduct(value: unknown): LibraryGame | null {
  const product = asRecord(value);
  if (!product || !isPcGameProduct(product)) {
    return null;
  }

  const productId = normalizeProductId(
    field(product, ['ProductId', 'productId'])
  );
  if (!productId) {
    return null;
  }

  const localized = asRecord(
    asArray(field(product, ['LocalizedProperties', 'localizedProperties']))[0]
  );
  const title =
    asString(field(localized, ['ProductTitle', 'productTitle'])) ?? productId;
  const developer =
    asString(field(localized, ['DeveloperName', 'developerName'])) ??
    asString(field(localized, ['PublisherName', 'publisherName'])) ??
    'Microsoft Store';
  const publisher = asString(
    field(localized, ['PublisherName', 'publisherName'])
  );

  const images = asArray(field(localized, ['Images', 'images']));
  const preferredPurposes = [
    'Poster',
    'BoxArt',
    'TitledHeroArt',
    'FeaturePromotionalSquareArt',
    'SuperHeroArt'
  ];
  let coverUrl: string | undefined;
  for (const purpose of preferredPurposes) {
    for (const rawImage of images) {
      const image = asRecord(rawImage);
      const imagePurpose = asString(
        field(image, ['ImagePurpose', 'imagePurpose'])
      );
      if (imagePurpose !== purpose) {
        continue;
      }
      coverUrl = normalizeCoverUrl(field(image, ['Uri', 'uri']));
      if (coverUrl) {
        break;
      }
    }
    if (coverUrl) {
      break;
    }
  }
  if (!coverUrl) {
    for (const rawImage of images) {
      coverUrl = normalizeCoverUrl(
        field(asRecord(rawImage), ['Uri', 'uri'])
      );
      if (coverUrl) {
        break;
      }
    }
  }

  const pcPackage = readPcPackage(product);
  return {
    id: productId,
    productId,
    title,
    developer,
    publisher,
    coverUrl,
    sizeBytes: pcPackage.sizeBytes,
    contentId: pcPackage.contentId,
    packageFormat: pcPackage.packageFormat,
    installable: pcPackage.installable,
    unsupportedReason: pcPackage.unsupportedReason,
    bundle: pcPackage.bundle,
    bundledProductIds: pcPackage.bundledProductIds,
    kind: 'owned'
  };
}

export function sortLibraryGames(games: LibraryGame[]): LibraryGame[] {
  return [...games].sort((a, b) =>
    a.title.localeCompare(b.title, 'es', { sensitivity: 'base' })
  );
}

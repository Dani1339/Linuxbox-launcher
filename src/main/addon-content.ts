import fs from 'node:fs/promises';
import path from 'node:path';
import { parseAppxIdentity } from './appx-package.js';
import { parseMicrosoftGameConfig } from './game-compatibility.js';

const PRODUCT_ID = /^[A-Z0-9]{12}$/;
const MAX_METADATA_BYTES = 1_048_576;

function attribute(tag: string, name: string): string | undefined {
  const match = new RegExp(
    `\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`,
    'i'
  ).exec(tag);
  const value = match?.[1] ?? match?.[2];
  return value ? value.trim() : undefined;
}

/** True when `targetPath` is exactly the managed add-on folder layout. */
export function isManagedContentPath(
  targetPath: string,
  baseProductId: string,
  addonProductId: string
): boolean {
  if (
    !PRODUCT_ID.test(baseProductId) ||
    !PRODUCT_ID.test(addonProductId) ||
    !path.isAbsolute(targetPath)
  ) {
    return false;
  }
  const normalized = path.resolve(targetPath);
  return (
    path.basename(normalized) === addonProductId &&
    path.basename(path.dirname(normalized)) === baseProductId &&
    path.basename(path.dirname(path.dirname(normalized))) ===
      '.linuxbox-content'
  );
}

/**
 * Wine maps the host root to Z:. The runtime expects semicolon-separated
 * Windows paths in XODUS_CONTENT_ROOTS.
 */
export function contentWindowsRoot(targetPath: string): string {
  if (
    !path.isAbsolute(targetPath) ||
    /[\0\r\n;]/.test(targetPath)
  ) {
    throw new Error(
      'La ruta del complemento no se puede pasar al runtime de Xodus.'
    );
  }
  return `Z:${targetPath.replaceAll('/', '\\')}`;
}

/** Extract product IDs declared by RelatedProducts in MicrosoftGame.config. */
export function parseRelatedProductIds(xml: string): string[] {
  const section = /<RelatedProducts\b[^>]*>([\s\S]*?)<\/RelatedProducts>/i.exec(
    xml
  )?.[1];
  if (!section) {
    return [];
  }
  const ids = new Set<string>();
  for (const match of section.matchAll(
    /<RelatedProduct\b[^>]*>\s*([A-Za-z0-9]{12})\s*<\/RelatedProduct>/gi
  )) {
    ids.add(match[1].toUpperCase());
    if (ids.size > 128) {
      break;
    }
  }
  return [...ids];
}

interface MetadataFile {
  path: string;
  bytes: Buffer;
  source: boolean;
}

async function matchingNames(
  directory: string,
  filename: string
): Promise<string[]> {
  const entries = await fs.readdir(directory).catch((error) => {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return [];
    }
    throw error;
  });
  return entries.filter(
    (name) => name.toLowerCase() === filename.toLowerCase()
  );
}

async function sourceDirectory(directory: string): Promise<string | undefined> {
  const matches = await matchingNames(directory, 'src');
  if (matches.length === 0) {
    return undefined;
  }
  if (matches.length > 1) {
    throw new Error('El complemento contiene varias carpetas SRC.');
  }
  const source = path.join(directory, matches[0]);
  const stats = await fs.lstat(source);
  if (!stats.isDirectory() || stats.isSymbolicLink()) {
    throw new Error('La ruta SRC del complemento no es una carpeta normal.');
  }
  return source;
}

async function findMetadataFile(
  directory: string,
  filename: string,
  allowSource = false
): Promise<MetadataFile | undefined> {
  const rootMatches = await matchingNames(directory, filename);
  if (rootMatches.length > 1) {
    throw new Error(
      `El complemento contiene varios ${filename} y no se puede validar.`
    );
  }
  let file = rootMatches[0]
    ? path.join(directory, rootMatches[0])
    : undefined;
  let source = false;
  if (!file && allowSource) {
    const sourceRoot = await sourceDirectory(directory);
    if (sourceRoot) {
      const sourceMatches = await matchingNames(sourceRoot, filename);
      if (sourceMatches.length > 1) {
        throw new Error(
          `El complemento contiene varios ${filename} y no se puede validar.`
        );
      }
      if (sourceMatches.length === 1) {
        file = path.join(sourceRoot, sourceMatches[0]);
        source = true;
      }
    }
  }
  if (!file) {
    return undefined;
  }
  const stats = await fs.lstat(file);
  if (!stats.isFile() || stats.isSymbolicLink()) {
    throw new Error(`El ${filename} del complemento no es un archivo normal.`);
  }
  if (stats.size <= 0 || stats.size > MAX_METADATA_BYTES) {
    throw new Error(`El ${filename} del complemento tiene un tamaño no válido.`);
  }
  return { path: file, bytes: await fs.readFile(file), source };
}

async function metadataFile(
  directory: string,
  filename: string,
  allowSource = false
): Promise<MetadataFile> {
  const file = await findMetadataFile(directory, filename, allowSource);
  if (!file) {
    throw new Error(
      `El complemento no contiene un ${filename} inequívoco.`
    );
  }
  return file;
}

async function optionalMetadataFile(
  directory: string,
  filename: string,
  allowSource = false
): Promise<MetadataFile | undefined> {
  return findMetadataFile(directory, filename, allowSource);
}

export interface AddonMetadata {
  storeId: string;
  name?: string;
}

/**
 * Validate the metadata extracted for a durable add-on. The backend already
 * performed the Store license check; this only prevents marking an incomplete
 * or unrelated directory as installed.
 */
export async function validateAddonContent(
  directory: string,
  productId: string,
  baseGameDirectory: string
): Promise<AddonMetadata> {
  if (!PRODUCT_ID.test(productId)) {
    throw new Error('El identificador del complemento no es válido.');
  }
  const config = await metadataFile(
    directory,
    'MicrosoftGame.config',
    true
  );
  const parsed = parseMicrosoftGameConfig(config.bytes.toString('utf8'));
  if (!parsed.storeId || parsed.storeId.toUpperCase() !== productId) {
    throw new Error(
      'El complemento descargado pertenece a otro producto de Microsoft Store.'
    );
  }

  const appx = await optionalMetadataFile(directory, 'appxmanifest.xml');
  if (!appx) {
    throw new Error('El complemento no contiene appxmanifest.xml.');
  }
  const appxXml = appx.bytes.toString('utf8');
  const identity = parseAppxIdentity(appxXml);
  if (!identity) {
    throw new Error('El complemento no contiene una identidad de paquete válida.');
  }

  const baseAppx = await optionalMetadataFile(
    baseGameDirectory,
    'appxmanifest.xml'
  );
  const baseIdentity = baseAppx
    ? parseAppxIdentity(baseAppx.bytes.toString('utf8'))
    : undefined;
  if (baseIdentity && identity.publisher !== baseIdentity.publisher) {
    throw new Error(
      'El editor del complemento no coincide con el del juego base.'
    );
  }

  // DesktopRegistration/MainPackageDependency is present in parent-bound DLC.
  // If it is declared, it must point at the base game.
  const dependencyTag =
    /<MainPackageDependency\b[^>]*>/i.exec(appxXml)?.[0];
  if (baseIdentity && dependencyTag) {
    const dependencyName = attribute(dependencyTag, 'Name');
    if (dependencyName && dependencyName !== baseIdentity.name) {
      throw new Error(
        'El complemento no depende del juego base instalado.'
      );
    }
  }

  if (config.source) {
    const target = path.join(directory, 'MicrosoftGame.config');
    await fs.writeFile(target, config.bytes, {
      flag: 'wx',
      mode: 0o600
    }).catch(async (error: NodeJS.ErrnoException) => {
      if (error.code !== 'EEXIST') {
        throw error;
      }
      const existing = await fs.readFile(target);
      if (!existing.equals(config.bytes)) {
        throw new Error(
          'El MicrosoftGame.config de SRC no coincide con el de la raíz.'
        );
      }
    });
  }

  return {
    storeId: parsed.storeId,
    name: identity.name
  };
}

/** Read package-declared related product IDs, if the base manifest has them. */
export async function readRelatedProductIds(
  baseGameDirectory: string
): Promise<string[]> {
  const config = await optionalMetadataFile(
    baseGameDirectory,
    'MicrosoftGame.config',
    true
  );
  if (!config) {
    return [];
  }
  return parseRelatedProductIds(config.bytes.toString('utf8'));
}

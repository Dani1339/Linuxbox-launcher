import { net } from 'electron';
import type { XboxAuthContext } from './auth.js';

const PACKAGE_SERVICE = 'https://packagespc.xboxlive.com';
const REQUEST_TIMEOUT_MS = 30_000;

export interface StorePackageFile {
  name: string;
  relativeUrl: string;
  sizeBytes: number;
  url: string;
  format: string;
}

export interface StorePackage {
  contentId: string;
  version: string;
  files: StorePackageFile[];
  mainFile: StorePackageFile;
}

export class StorePackageError extends Error {
  constructor(
    public readonly status: number,
    message: string
  ) {
    super(message);
    this.name = 'StorePackageError';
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

function fileExtension(name: string): string {
  const index = name.lastIndexOf('.');
  return index >= 0 ? name.slice(index).toLowerCase() : '';
}

export function isAllowedPackageUrl(raw: string): boolean {
  try {
    const url = new URL(raw);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      return false;
    }
    if (url.username || url.password) {
      return false;
    }
    const host = url.hostname.toLowerCase();
    return (
      host === 'xboxlive.com' ||
      host.endsWith('.xboxlive.com') ||
      host === 'microsoft.com' ||
      host.endsWith('.microsoft.com')
    );
  } catch {
    return false;
  }
}

export function buildPackageUrl(
  cdnRoot: string | undefined,
  relativeUrl: string
): string | null {
  if (!cdnRoot || !relativeUrl) {
    return null;
  }
  const root = cdnRoot.endsWith('/') ? cdnRoot : `${cdnRoot}/`;
  const relative = relativeUrl.replace(/^\/+/, '');
  const url = `${root}${relative}`;
  return isAllowedPackageUrl(url) ? url : null;
}

const INSTALLABLE_EXTENSIONS = [
  '.msixvc',
  '.msixbundle',
  '.msix',
  '.appxbundle',
  '.appx',
  '.xvc',
  '.xvd'
];

export function selectMainPackageFile(
  files: StorePackageFile[]
): StorePackageFile | null {
  const candidates = files.filter(
    (file) =>
      INSTALLABLE_EXTENSIONS.includes(fileExtension(file.name)) &&
      Number.isFinite(file.sizeBytes) &&
      file.sizeBytes > 0 &&
      isAllowedPackageUrl(file.url)
  );
  if (candidates.length === 0) {
    return null;
  }
  const priority = (file: StorePackageFile): number => {
    const extension = fileExtension(file.name);
    if (extension === '.msixvc') return 6;
    if (extension === '.msixbundle' || extension === '.msix') return 5;
    if (extension === '.appxbundle' || extension === '.appx') return 4;
    if (extension === '.xvc' || extension === '.xvd') return 3;
    return 1;
  };
  return candidates.sort(
    (a, b) =>
      priority(b) - priority(a) || b.sizeBytes - a.sizeBytes
  )[0];
}

function statusMessage(status: number): string {
  switch (status) {
    case 401:
      return 'Microsoft pidió volver a validar la sesión para descargar el paquete.';
    case 403:
      return 'Microsoft no permite descargar este paquete con la cuenta actual.';
    case 404:
      return 'Microsoft no encontró el paquete de PC de este juego.';
    case 429:
      return 'Microsoft recibió demasiadas solicitudes. Espera y reinténtalo.';
    default:
      return `Microsoft no pudo resolver el paquete (HTTP ${status}).`;
  }
}

export async function resolveStorePackage(
  contentId: string,
  auth: XboxAuthContext
): Promise<StorePackage> {
  if (
    typeof contentId !== 'string' ||
    !contentId.trim() ||
    contentId.length > 128
  ) {
    throw new StorePackageError(
      400,
      'El juego no tiene un identificador de paquete de PC válido. Actualiza la biblioteca.'
    );
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  let response: Response;
  try {
    response = await net.fetch(
      `${PACKAGE_SERVICE}/GetBasePackage/${encodeURIComponent(
        contentId.trim()
      )}`,
      {
        headers: {
          Authorization: `XBL3.0 x=${auth.userHash};${auth.xstsToken}`,
          'x-xbl-contract-version': '3',
          Accept: 'application/json'
        },
        signal: controller.signal
      }
    );
  } catch (error) {
    const aborted =
      error instanceof Error && error.name.toLowerCase().includes('abort');
    throw new StorePackageError(
      0,
      aborted
        ? 'Microsoft tardó demasiado en resolver el paquete.'
        : 'No se pudo conectar con el servicio de paquetes de Microsoft.'
    );
  } finally {
    clearTimeout(timer);
  }

  if (!response.ok) {
    throw new StorePackageError(response.status, statusMessage(response.status));
  }

  let payload: Record<string, unknown> | null = null;
  try {
    payload = asRecord(await response.json());
  } catch {
    payload = null;
  }
  if (!payload || payload.PackageFound !== true) {
    throw new StorePackageError(
      404,
      'Microsoft no encontró un paquete descargable para este juego.'
    );
  }

  const files: StorePackageFile[] = [];
  for (const rawFile of asArray(payload.PackageFiles)) {
    const file = asRecord(rawFile);
    const name = asString(file?.FileName);
    const relativeUrl = asString(file?.RelativeUrl);
    const sizeBytes = Number(file?.FileSize);
    const cdnRoot = asArray(file?.CdnRootPaths)
      .map((root) => asString(root))
      .find((root): root is string => Boolean(root));
    if (!name || !relativeUrl || !Number.isFinite(sizeBytes) || sizeBytes <= 0) {
      continue;
    }
    const url = buildPackageUrl(cdnRoot, relativeUrl);
    if (!url) {
      continue;
    }
    files.push({
      name,
      relativeUrl,
      sizeBytes,
      url,
      format:
        asString(file?.PackageFormat) ??
        fileExtension(name).replace(/^\./, '').toUpperCase()
    });
  }

  const mainFile = selectMainPackageFile(files);
  if (!mainFile) {
    throw new StorePackageError(
      404,
      'El paquete de PC no contiene un archivo instalable compatible.'
    );
  }

  return {
    contentId: asString(payload.ContentId) ?? contentId.trim(),
    version: asString(payload.Version) ?? '',
    files,
    mainFile
  };
}

import { net } from 'electron';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { isAllowedPackageUrl } from './store-package.js';

const DOWNLOAD_TIMEOUT_MS = 60_000;

export interface DownloadProgress {
  downloadedBytes: number;
  totalBytes: number;
}

export interface DownloadResult {
  downloadedBytes: number;
  totalBytes: number;
}

export class DownloadError extends Error {
  constructor(
    public readonly status: number,
    message: string
  ) {
    super(message);
    this.name = 'DownloadError';
  }
}

export async function downloadPackageFile(options: {
  url: string;
  destination: string;
  signal: AbortSignal;
  onProgress?: (progress: DownloadProgress) => void;
}): Promise<DownloadResult> {
  if (!isAllowedPackageUrl(options.url)) {
    throw new DownloadError(
      400,
      'La URL del paquete no pertenece a un dominio de Microsoft.'
    );
  }

  const partPath = `${options.destination}.part`;
  const existing = await fsp
    .stat(partPath)
    .then((stat) => (stat.isFile() ? stat.size : 0))
    .catch(() => 0);

  const headers: Record<string, string> = {
    Accept: '*/*',
    'User-Agent': 'LinuxboxLauncher/0.1.0'
  };
  if (existing > 0) {
    headers.Range = `bytes=${existing}-`;
  }

  const controller = new AbortController();
  let reader: ReadableStreamDefaultReader<Uint8Array> | null = null;
  let stream: fs.WriteStream | null = null;
  let abortReject: ((reason: DownloadError) => void) | null = null;
  const aborted = new Promise<never>((_, reject) => {
    abortReject = reject;
  });
  void aborted.catch(() => undefined);
  const onAbort = (): void => {
    abortReject?.(new DownloadError(0, 'Descarga pausada.'));
    controller.abort();
    if (reader) {
      void reader.cancel().catch(() => undefined);
    }
    if (stream) {
      stream.destroy();
    }
  };
  options.signal.addEventListener('abort', onAbort, { once: true });
  const timer = setTimeout(() => controller.abort(), DOWNLOAD_TIMEOUT_MS);

  let response: Response;
  try {
    response = await net.fetch(options.url, {
      headers,
      signal: controller.signal
    });
  } catch (error) {
    options.signal.removeEventListener('abort', onAbort);
    const aborted = options.signal.aborted;
    throw new DownloadError(
      0,
      aborted
        ? 'Descarga pausada.'
        : 'No se pudo conectar con el CDN de Microsoft.'
    );
  } finally {
    clearTimeout(timer);
  }

  if (response.status === 416 && existing > 0) {
    options.signal.removeEventListener('abort', onAbort);
    // The partial file is already at (or beyond) the remote size. Let the
    // caller validate and decide whether to restart.
    throw new DownloadError(
      416,
      'El archivo parcial no se puede reanudar. Vuelve a iniciar la descarga.'
    );
  }
  if (response.status !== 200 && response.status !== 206) {
    options.signal.removeEventListener('abort', onAbort);
    throw new DownloadError(
      response.status,
      response.status === 403
        ? 'El CDN de Microsoft denegó la descarga del paquete.'
        : `El CDN de Microsoft respondió HTTP ${response.status}.`
    );
  }
  if (!response.body) {
    options.signal.removeEventListener('abort', onAbort);
    throw new DownloadError(
      0,
      'El CDN de Microsoft devolvió una respuesta vacía.'
    );
  }

  const resumed = response.status === 206 && existing > 0;
  const offset = resumed ? existing : 0;
  const contentLength = Number(response.headers.get('content-length') ?? 0);
  const totalBytes =
    Number.isFinite(contentLength) && contentLength > 0
      ? offset + contentLength
      : 0;

  await fsp.mkdir(path.dirname(options.destination), { recursive: true });
  stream = fs.createWriteStream(partPath, {
    flags: resumed ? 'a' : 'w'
  });
  stream.on('error', () => undefined);
  reader = response.body.getReader();
  let downloadedBytes = offset;

  const write = (chunk: Uint8Array): Promise<void> =>
    new Promise((resolve, reject) => {
      stream!.write(chunk, (error) => {
        if (error) {
          reject(error);
        } else {
          resolve();
        }
      });
    });

  try {
    while (true) {
      const { done, value } = await Promise.race([reader.read(), aborted]);
      if (options.signal.aborted) {
        throw new DownloadError(0, 'Descarga pausada.');
      }
      if (done) {
        break;
      }
      if (!value || value.byteLength === 0) {
        continue;
      }
      await write(value);
      downloadedBytes += value.byteLength;
      options.onProgress?.({ downloadedBytes, totalBytes });
    }
    if (options.signal.aborted) {
      throw new DownloadError(0, 'Descarga pausada.');
    }
    await new Promise<void>((resolve, reject) => {
      stream!.end((error?: Error | null) => {
        if (error) {
          reject(error);
        } else {
          resolve();
        }
      });
    });
  } catch (error) {
    void reader.cancel().catch(() => undefined);
    stream.destroy();
    options.signal.removeEventListener('abort', onAbort);
    abortReject = null;
    if (options.signal.aborted || error instanceof DownloadError) {
      throw error instanceof DownloadError
        ? error
        : new DownloadError(0, 'Descarga pausada.');
    }
    throw new DownloadError(
      0,
      error instanceof Error
        ? `La descarga se interrumpió: ${error.message}`
        : 'La descarga se interrumpió.'
    );
  }
  options.signal.removeEventListener('abort', onAbort);
  abortReject = null;

  if (totalBytes > 0 && downloadedBytes < totalBytes) {
    throw new DownloadError(
      0,
      'La descarga quedó incompleta. Puedes reanudarla.'
    );
  }

  await fsp.rename(partPath, options.destination);
  return {
    downloadedBytes,
    totalBytes: totalBytes > 0 ? totalBytes : downloadedBytes
  };
}

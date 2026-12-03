import { spawn } from 'node:child_process';
import { findXodusCli } from './xodus-backend.js';
import { normalizeProductId } from './library-parse.js';

const LIBRARY_TIMEOUT_MS = 45_000;
const LIBRARY_OUTPUT_LIMIT = 4_000_000;

interface XodusLibraryPayload {
  schema?: unknown;
  entitlements?: unknown;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function asString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

function isDeadEntitlement(record: Record<string, unknown>): boolean {
  if (record.isTrial === true) {
    return true;
  }
  const status = asString(record.status);
  if (status && /^(expired|revoked|invalid|cancelled|canceled)$/i.test(status)) {
    return true;
  }
  const endDate = asString(record.endDate);
  if (endDate) {
    const timestamp = Date.parse(endDate);
    if (Number.isFinite(timestamp) && timestamp < Date.now()) {
      return true;
    }
  }
  return false;
}

/** Parse the stable JSON output of `xodus-cli library --json`.
 * The CLI is an existing temporary Xodus adapter; it returns only product IDs
 * and entitlement state, never tokens. */
export function parseXodusLibraryPayload(value: unknown): string[] {
  const payload = asRecord(value) as XodusLibraryPayload | null;
  if (!payload || payload.schema !== 1 || !Array.isArray(payload.entitlements)) {
    throw new Error('El backend local devolvió una biblioteca no válida.');
  }
  const ids = new Set<string>();
  for (const raw of payload.entitlements) {
    const entitlement = asRecord(raw);
    if (!entitlement || isDeadEntitlement(entitlement)) {
      continue;
    }
    const productId = normalizeProductId(entitlement.productId);
    if (productId) {
      ids.add(productId);
    }
  }
  return [...ids];
}

/** Read owned product IDs from the Xodus backend already used by Linuxbox for
 * downloads and launch. This is a fallback for accounts whose Store token
 * cannot be used with the public Collections API. */
export async function readXodusLibraryProductIds(): Promise<string[]> {
  const cli = await findXodusCli();
  if (!cli) {
    return [];
  }

  return new Promise<string[]>((resolve, reject) => {
    const child = spawn(cli, ['library', '--json', '--market', 'US'], {
      stdio: ['ignore', 'pipe', 'ignore'],
      env: { ...process.env }
    });
    let stdout = '';
    let finished = false;
    let timer: NodeJS.Timeout;

    const finish = (error?: Error, ids?: string[]): void => {
      if (finished) {
        return;
      }
      finished = true;
      clearTimeout(timer);
      if (error) {
        try {
          child.kill('SIGTERM');
        } catch {
          // Already gone.
        }
        reject(error);
      } else {
        resolve(ids ?? []);
      }
    };

    timer = setTimeout(() => {
      finish(new Error('El backend local tardó demasiado en leer la biblioteca.'));
    }, LIBRARY_TIMEOUT_MS);
    timer.unref?.();

    child.stdout?.setEncoding('utf8');
    child.stdout?.on('data', (chunk: string) => {
      stdout += chunk;
      if (stdout.length > LIBRARY_OUTPUT_LIMIT) {
        finish(new Error('El backend local devolvió una biblioteca demasiado grande.'));
      }
    });
    child.on('error', () => {
      finish(new Error('No se pudo ejecutar el backend local para leer la biblioteca.'));
    });
    child.on('close', (code) => {
      if (finished) {
        return;
      }
      if (code !== 0) {
        finish(new Error('El backend local no pudo leer la biblioteca.'));
        return;
      }
      try {
        const payload: unknown = JSON.parse(stdout);
        finish(undefined, parseXodusLibraryPayload(payload));
      } catch {
        finish(new Error('El backend local devolvió una biblioteca no válida.'));
      }
    });
  });
}

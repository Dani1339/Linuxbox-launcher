import { createHash } from 'node:crypto';

/**
 * Opaque, stable key for per-account runtime caches. It must never contain the
 * account name, email, XUID or a token: the runtime only needs a stable
 * directory/identity key.
 */
export function accountCacheKey(account: string): string {
  return createHash('sha256')
    .update(account.trim().toLowerCase())
    .digest('hex')
    .slice(0, 32);
}

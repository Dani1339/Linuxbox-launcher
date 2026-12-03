import { describe, expect, it } from 'vitest';
import { accountCacheKey } from './account-identity';

describe('account cache identity', () => {
  it('creates a stable, opaque 32-character key', () => {
    const first = accountCacheKey('  Player@Example.test ');
    expect(first).toMatch(/^[a-f0-9]{32}$/);
    expect(first).toBe(accountCacheKey('player@example.test'));
    expect(first).not.toContain('player');
    expect(first).not.toContain('example');
  });

  it('separates different accounts', () => {
    expect(accountCacheKey('1000000000000001')).not.toBe(
      accountCacheKey('1000000000000002')
    );
  });
});

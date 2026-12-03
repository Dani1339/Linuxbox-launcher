import { describe, expect, it } from 'vitest';
import { sanitizeXodusStderr } from './xodus-backend';

describe('Xodus backend adapter', () => {
  it('removes credential-looking lines from diagnostics', () => {
    const raw = [
      'starting streaming',
      'Authorization: Bearer eyJhbGciOiJIUzI1NiJ9.payload.signature',
      'refresh_token=abc123',
      'cookie: session=secret',
      'Selection failed',
      'exit code 1'
    ].join('\n');
    expect(sanitizeXodusStderr(raw)).toBe(
      'starting streaming\nSelection failed\nexit code 1'
    );
  });

  it('keeps only the last diagnostics and caps their size', () => {
    const lines = Array.from({ length: 20 }, (_, index) => `line-${index}`);
    const result = sanitizeXodusStderr(lines.join('\n'));
    expect(result).toBe(
      ['line-14', 'line-15', 'line-16', 'line-17', 'line-18', 'line-19'].join(
        '\n'
      )
    );
    expect(sanitizeXodusStderr('x'.repeat(5000)).length).toBe(2000);
  });
});

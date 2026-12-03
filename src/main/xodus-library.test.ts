import { describe, expect, it } from 'vitest';
import { parseXodusLibraryPayload } from './xodus-library';

describe('Xodus library fallback', () => {
  it('keeps active base entitlements and drops trials, expired entries and duplicates', () => {
    const ids = parseXodusLibraryPayload({
      schema: 1,
      entitlements: [
        {
          productId: '9NNX1VVR3KNQ',
          status: 'Active',
          isTrial: false,
          endDate: '9999-12-31T23:59:59.997Z'
        },
        {
          productId: '9NNX1VVR3KNQ',
          status: 'Active',
          isTrial: false
        },
        {
          productId: '9PCR7TSM1S96',
          status: 'Active',
          isTrial: false
        },
        {
          productId: '9TRIAL000001',
          status: 'Active',
          isTrial: true
        },
        {
          productId: '9EXPIRED0001',
          status: 'Active',
          isTrial: false,
          endDate: '2000-01-01T00:00:00.000Z'
        },
        {
          productId: '9REVOKED0001',
          status: 'Revoked',
          isTrial: false
        },
        {
          productId: 'bad',
          status: 'Active',
          isTrial: false
        }
      ]
    });

    expect(ids).toEqual(['9NNX1VVR3KNQ', '9PCR7TSM1S96']);
  });

  it('rejects an unexpected backend payload', () => {
    expect(() => parseXodusLibraryPayload({ schema: 2, entitlements: [] }))
      .toThrow('biblioteca no válida');
    expect(() => parseXodusLibraryPayload({ schema: 1, entitlements: {} }))
      .toThrow('biblioteca no válida');
  });
});

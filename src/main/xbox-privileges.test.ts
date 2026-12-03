import { describe, expect, it } from 'vitest';
import { parseXboxPrivileges } from './xbox-privileges';

describe('Xbox online privileges', () => {
  it('reads multiplayer, cross-play and age group from XSTS claims', () => {
    expect(
      parseXboxPrivileges([
        {
          xid: '2533274991020393',
          agg: 'Adult',
          prv: '185 189 203 205 252 254 255'
        }
      ])
    ).toEqual({
      ageGroup: 'Adult',
      privileges: [185, 189, 203, 205, 252, 254, 255],
      multiplayer: true,
      crossPlay: true
    });
  });

  it('detects a missing multiplayer privilege without inventing one', () => {
    expect(
      parseXboxPrivileges({ agg: 'Child', prv: '189 203 252 255' })
    ).toEqual({
      ageGroup: 'Child',
      privileges: [189, 203, 252, 255],
      multiplayer: false,
      crossPlay: false
    });
  });

  it('ignores malformed claims', () => {
    expect(parseXboxPrivileges({ prv: '254 nope 999 0 -1' })).toEqual({
      ageGroup: undefined,
      privileges: [254],
      multiplayer: true,
      crossPlay: false
    });
  });
});

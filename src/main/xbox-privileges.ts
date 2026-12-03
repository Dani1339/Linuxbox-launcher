function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function privilegeList(value: unknown): number[] {
  const raw = Array.isArray(value)
    ? value
    : typeof value === 'string'
      ? value.split(/\s+/)
      : [];
  const result: number[] = [];
  for (const entry of raw) {
    const number = Number(entry);
    if (Number.isInteger(number) && number > 0 && number <= 255) {
      result.push(number);
    }
  }
  return [...new Set(result)];
}

export interface XboxOnlinePrivileges {
  ageGroup?: string;
  privileges: number[];
  /** Xbox privilege 254: can join multiplayer sessions. */
  multiplayer: boolean;
  /** Xbox privilege 185: can play with other networks. */
  crossPlay: boolean;
}

/** Parse the first xui entry from an XSTS DisplayClaims response. */
export function parseXboxPrivileges(value: unknown): XboxOnlinePrivileges {
  const xui = Array.isArray(value) ? value[0] : value;
  const record = asRecord(xui);
  const privileges = privilegeList(record?.prv);
  const ageGroup =
    typeof record?.agg === 'string' && record.agg.trim()
      ? record.agg.trim()
      : undefined;
  return {
    ageGroup,
    privileges,
    multiplayer: privileges.includes(254),
    crossPlay: privileges.includes(185)
  };
}

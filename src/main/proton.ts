import { constants } from 'node:fs';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { ProtonVersion } from '../shared/types.js';

const MAX_TOOLS = 100;

export function parseProtonDisplayName(vdf: string): string | undefined {
  const match = /"display_name"\s+"([^"]+)"/i.exec(vdf);
  return match?.[1]?.trim() || undefined;
}

function versionNumbers(name: string): number[] {
  return (name.match(/\d+/g) ?? []).map((value) => Number(value));
}

/** Ascending comparison; numeric versions rank above "Latest". */
export function compareProtonNames(a: string, b: string): number {
  const aNumbers = versionNumbers(a);
  const bNumbers = versionNumbers(b);
  if (aNumbers.length === 0 && bNumbers.length > 0) {
    return -1;
  }
  if (bNumbers.length === 0 && aNumbers.length > 0) {
    return 1;
  }
  const length = Math.max(aNumbers.length, bNumbers.length);
  for (let index = 0; index < length; index += 1) {
    const left = aNumbers[index] ?? 0;
    const right = bNumbers[index] ?? 0;
    if (left !== right) {
      return left - right;
    }
  }
  return a.localeCompare(b, 'en', { sensitivity: 'base' });
}

export function sortProtons(versions: ProtonVersion[]): ProtonVersion[] {
  return [...versions].sort((a, b) => {
    if (a.isGE !== b.isGE) {
      return a.isGE ? -1 : 1;
    }
    return compareProtonNames(b.name, a.name);
  });
}

export function pickDefaultProton(
  versions: ProtonVersion[]
): ProtonVersion | undefined {
  const sorted = sortProtons(versions);
  return sorted.find((version) => version.isGE) ?? sorted[0];
}

export class ProtonService {
  private versions: ProtonVersion[] = [];

  constructor(
    private readonly options: {
      root?: string;
    } = {}
  ) {}

  get current(): ProtonVersion[] {
    return this.versions;
  }

  get root(): string {
    return (
      this.options.root ??
      process.env.LINUXBOX_PROTON_DIR ??
      path.join(
        os.homedir(),
        '.local',
        'share',
        'Steam',
        'compatibilitytools.d'
      )
    );
  }

  async refresh(): Promise<ProtonVersion[]> {
    const root = this.root;
    const entries = await fs
      .readdir(root, { withFileTypes: true })
      .catch(() => []);
    const found = new Map<string, ProtonVersion>();

    for (const entry of entries.slice(0, MAX_TOOLS)) {
      if (!entry.isDirectory() && !entry.isSymbolicLink()) {
        continue;
      }
      const directory = path.join(root, entry.name);
      const protonPath = path.join(directory, 'proton');
      try {
        const stat = await fs.stat(protonPath);
        if (!stat.isFile()) {
          continue;
        }
        await fs.access(protonPath, constants.X_OK);
      } catch {
        continue;
      }

      let name = entry.name;
      for (const manifestName of [
        'compatibilitytool.vdf',
        'toolmanifest.vdf'
      ]) {
        try {
          const manifest = await fs.readFile(
            path.join(directory, manifestName),
            'utf8'
          );
          const display = parseProtonDisplayName(manifest);
          if (display) {
            name = display;
            break;
          }
        } catch {
          // The directory name is a valid fallback.
        }
      }

      let realDirectory = directory;
      try {
        realDirectory = await fs.realpath(directory);
      } catch {
        // Keep the visible path.
      }
      if (found.has(realDirectory)) {
        continue;
      }

      found.set(realDirectory, {
        id: realDirectory,
        name,
        path: protonPath,
        directory: realDirectory,
        isGE: /ge-?proton|proton-?ge/i.test(name)
      });
    }

    const names = new Map<string, number>();
    for (const version of found.values()) {
      names.set(version.name, (names.get(version.name) ?? 0) + 1);
    }
    for (const version of found.values()) {
      if ((names.get(version.name) ?? 0) > 1) {
        version.name = `${version.name} (${path.relative(
          root,
          version.directory
        )})`;
      }
    }

    this.versions = sortProtons([...found.values()]);
    return this.versions;
  }

  find(protonPath: string | undefined): ProtonVersion | undefined {
    if (!protonPath) {
      return undefined;
    }
    return this.versions.find(
      (version) =>
        version.path === protonPath ||
        version.directory === protonPath ||
        version.id === protonPath
    );
  }

  default(): ProtonVersion | undefined {
    return pickDefaultProton(this.versions);
  }
}

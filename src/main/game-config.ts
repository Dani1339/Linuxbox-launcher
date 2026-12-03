import type { GameConfigEntry, ProtonVersion } from '../shared/types.js';
import { parseLaunchOptions } from './launch-options.js';
import { readJson, writeJsonAtomic } from './persistence.js';

interface GameConfigFile {
  version: 1;
  games: Record<string, GameConfigEntry>;
}

function isProductId(value: string): boolean {
  return /^[A-Z0-9]{12}$/.test(value);
}

function isEntry(value: unknown): value is GameConfigEntry {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return false;
  }
  const entry = value as Record<string, unknown>;
  return Boolean(
    (entry.protonPath === undefined ||
      typeof entry.protonPath === 'string') &&
      (entry.protonName === undefined ||
        typeof entry.protonName === 'string') &&
      (entry.lastPlayedAt === undefined ||
        typeof entry.lastPlayedAt === 'string') &&
      (entry.cloudSaveSync === undefined ||
        typeof entry.cloudSaveSync === 'boolean') &&
      (entry.launchOptions === undefined ||
        typeof entry.launchOptions === 'string')
  );
}

export class GameConfigService {
  private games: Record<string, GameConfigEntry> = {};
  private persistQueue: Promise<void> = Promise.resolve();

  constructor(
    private readonly options: {
      file: string;
      onChange: () => void;
    }
  ) {}

  get current(): Record<string, GameConfigEntry> {
    return this.games;
  }

  get(productId: string): GameConfigEntry | undefined {
    return isProductId(productId) ? this.games[productId] : undefined;
  }

  async init(): Promise<void> {
    const saved = await readJson<GameConfigFile>(this.options.file);
    if (!saved || saved.version !== 1 || !saved.games) {
      return;
    }
    const games: Record<string, GameConfigEntry> = {};
    for (const [productId, entry] of Object.entries(saved.games)) {
      if (isProductId(productId) && isEntry(entry)) {
        games[productId] = entry;
      }
    }
    this.games = games;
  }

  async setProton(
    productId: string,
    proton: ProtonVersion | null
  ): Promise<GameConfigEntry> {
    if (!isProductId(productId)) {
      throw new Error('El juego no es válido.');
    }
    const current = this.games[productId] ?? {};
    if (!proton) {
      const { protonPath: _path, protonName: _name, ...rest } = current;
      if (Object.keys(rest).length === 0) {
        delete this.games[productId];
      } else {
        this.games[productId] = rest;
      }
    } else {
      this.games[productId] = {
        ...current,
        protonPath: proton.path,
        protonName: proton.name
      };
    }
    await this.persist();
    this.options.onChange();
    return this.games[productId] ?? {};
  }

  async setCloudSaveSync(
    productId: string,
    enabled: boolean
  ): Promise<GameConfigEntry> {
    if (!isProductId(productId)) {
      throw new Error('El juego no es válido.');
    }
    this.games[productId] = {
      ...(this.games[productId] ?? {}),
      cloudSaveSync: enabled
    };
    await this.persist();
    this.options.onChange();
    return this.games[productId] ?? {};
  }

  async setLaunchOptions(
    productId: string,
    launchOptions: string
  ): Promise<GameConfigEntry> {
    if (!isProductId(productId)) {
      throw new Error('El juego no es válido.');
    }
    const value = launchOptions.trim();
    if (value.length > 2000) {
      throw new Error('Las opciones de lanzamiento son demasiado largas.');
    }
    if (/[\u0000\r\n]/.test(value)) {
      throw new Error(
        'Las opciones de lanzamiento no pueden contener saltos de línea.'
      );
    }
    parseLaunchOptions(value);
    const current: GameConfigEntry = { ...(this.games[productId] ?? {}) };
    if (value) {
      current.launchOptions = value;
    } else {
      delete current.launchOptions;
    }
    if (Object.keys(current).length === 0) {
      delete this.games[productId];
    } else {
      this.games[productId] = current;
    }
    await this.persist();
    this.options.onChange();
    return this.games[productId] ?? {};
  }

  async setLastPlayed(productId: string): Promise<void> {
    if (!isProductId(productId)) {
      return;
    }
    this.games[productId] = {
      ...(this.games[productId] ?? {}),
      lastPlayedAt: new Date().toISOString()
    };
    await this.persist();
  }

  private persist(): Promise<void> {
    this.persistQueue = this.persistQueue
      .catch(() => undefined)
      .then(() =>
        writeJsonAtomic(
          this.options.file,
          { version: 1, games: this.games } satisfies GameConfigFile,
          0o600
        )
      );
    return this.persistQueue;
  }
}

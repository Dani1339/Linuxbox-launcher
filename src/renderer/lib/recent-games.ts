import type {
  GameConfigEntry,
  InstallJob,
  LibraryState,
  RunningGame
} from '../../shared/types';

export interface RecentGame {
  productId: string;
  title: string;
  developer?: string;
  coverUrl?: string;
  lastPlayedAt: string;
  installed: boolean;
  running: boolean;
  timestamp: number;
}

export interface RecentGamesInput {
  library: LibraryState;
  installs: InstallJob[];
  gameConfigs: Record<string, GameConfigEntry>;
  runningGames: RunningGame[];
}

/** Join the launch history with the owned library and installed packages.
 * Only base-game installs count; add-ons and removed products are ignored. */
export function buildRecentGames(
  input: RecentGamesInput,
  limit = 3
): RecentGame[] {
  const libraryById = new Map(
    input.library.games.map((game) => [game.productId, game])
  );
  const installedById = new Map<string, InstallJob>();
  for (const job of input.installs) {
    if ((job.kind ?? 'game') !== 'game' || job.status !== 'installed') {
      continue;
    }
    installedById.set(job.productId, job);
  }
  const runningIds = new Set(
    input.runningGames.map((game) => game.productId)
  );

  const games: RecentGame[] = [];
  for (const [productId, config] of Object.entries(input.gameConfigs)) {
    if (!config.lastPlayedAt) {
      continue;
    }
    const timestamp = Date.parse(config.lastPlayedAt);
    if (!Number.isFinite(timestamp)) {
      continue;
    }
    const libraryGame = libraryById.get(productId);
    const install = installedById.get(productId);
    if (!libraryGame && !install) {
      continue;
    }
    games.push({
      productId,
      title: libraryGame?.title ?? install?.title ?? productId,
      developer: libraryGame?.developer,
      coverUrl: libraryGame?.coverUrl ?? install?.coverUrl,
      lastPlayedAt: config.lastPlayedAt,
      installed: Boolean(install),
      running: runningIds.has(productId),
      timestamp
    });
  }

  games.sort((a, b) => b.timestamp - a.timestamp);
  return games.slice(0, Math.max(0, limit));
}

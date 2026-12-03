import { describe, expect, it } from 'vitest';
import type {
  InstallJob,
  LibraryGame,
  RunningGame
} from '../../shared/types';
import { buildRecentGames } from './recent-games';

const NOW = '2026-12-03T12:00:00.000Z';

function libraryGame(
  productId: string,
  title: string,
  developer = 'Studio',
  coverUrl?: string
): LibraryGame {
  return {
    id: productId,
    productId,
    title,
    developer,
    coverUrl,
    kind: 'owned'
  };
}

function installJob(
  productId: string,
  title: string,
  status: InstallJob['status'] = 'installed',
  kind: InstallJob['kind'] = 'game'
): InstallJob {
  return {
    id: `job-${productId}`,
    productId,
    title,
    kind,
    targetPath: `/tmp/${productId}`,
    status,
    createdAt: NOW,
    updatedAt: NOW
  };
}

function runningGame(productId: string, title: string): RunningGame {
  return {
    productId,
    title,
    protonName: 'GE-Proton',
    startedAt: NOW
  };
}

describe('recent games', () => {
  it('joins owned and installed games sorted by last played', () => {
    const result = buildRecentGames({
      library: {
        status: 'ready',
        games: [
          libraryGame('9FH50000001', 'Forza Horizon 5', 'Playground Games'),
          libraryGame('9CP000000001', 'Cyberpunk 2077', 'CD Projekt Red')
        ]
      },
      installs: [installJob('9FH50000001', 'Forza Horizon 5')],
      gameConfigs: {
        '9FH50000001': { lastPlayedAt: '2026-12-03T10:00:00.000Z' },
        '9CP000000001': { lastPlayedAt: '2026-12-02T18:00:00.000Z' }
      },
      runningGames: [runningGame('9CP000000001', 'Cyberpunk 2077')]
    });

    expect(result.map((game) => game.title)).toEqual([
      'Forza Horizon 5',
      'Cyberpunk 2077'
    ]);
    expect(result[0]).toMatchObject({
      installed: true,
      running: false,
      developer: 'Playground Games'
    });
    expect(result[1]).toMatchObject({
      installed: false,
      running: true,
      developer: 'CD Projekt Red'
    });
  });

  it('uses installed package metadata when the library cache is empty', () => {
    const result = buildRecentGames({
      library: { status: 'signed-out', games: [] },
      installs: [
        installJob(
          '9FH50000001',
          'Forza Horizon 5',
          'installed',
          'game'
        )
      ],
      gameConfigs: {
        '9FH50000001': { lastPlayedAt: '2026-12-03T10:00:00.000Z' }
      },
      runningGames: []
    });

    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      productId: '9FH50000001',
      title: 'Forza Horizon 5',
      installed: true,
      running: false
    });
    expect(result[0].developer).toBeUndefined();
  });

  it('ignores add-ons, invalid dates and orphan entries, and limits the list', () => {
    const games = Array.from({ length: 5 }, (_, index) =>
      libraryGame(
        `9RECENT000${index}`,
        `Recent ${index}`
      )
    );
    const gameConfigs = Object.fromEntries(
      games.map((game, index) => [
        game.productId,
        {
          lastPlayedAt: new Date(
            Date.parse(NOW) - index * 60_000
          ).toISOString()
        }
      ])
    );

    const result = buildRecentGames(
      {
        library: {
          status: 'ready',
          games: [
            ...games,
            libraryGame('9BAD_DATE001', 'Bad date')
          ]
        },
        installs: [
          installJob(
            '9ADDON000001',
            'Add-on',
            'installed',
            'addon'
          )
        ],
        gameConfigs: {
          ...gameConfigs,
          '9BAD_DATE001': { lastPlayedAt: 'not-a-date' },
          '9ORPHAN00001': { lastPlayedAt: NOW },
          '9ADDON000001': { lastPlayedAt: NOW }
        },
        runningGames: []
      },
      3
    );

    expect(result.map((game) => game.title)).toEqual([
      'Recent 0',
      'Recent 1',
      'Recent 2'
    ]);
  });
});

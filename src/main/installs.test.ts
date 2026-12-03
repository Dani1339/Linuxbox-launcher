import { describe, expect, it, vi } from 'vitest';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

vi.mock('electron', () => ({
  dialog: { showOpenDialog: vi.fn() },
  shell: { openPath: vi.fn() }
}));

import { InstallService } from './installs';
import type { InstallJob } from '../shared/types';

function job(overrides: Partial<InstallJob> & Pick<InstallJob, 'id' | 'productId' | 'title' | 'status'>): InstallJob {
  return {
    targetPath: `/tmp/${overrides.productId}`,
    createdAt: '2026-12-03T12:00:00.000Z',
    updatedAt: '2026-12-03T12:00:00.000Z',
    ...overrides
  };
}

describe('InstallService completed queue', () => {
  it('hides only completed jobs and keeps them available for Library', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'linuxbox-installs-'));
    const file = path.join(dir, 'installs.json');
    try {
      await fs.writeFile(
        file,
        JSON.stringify({
          version: 1,
          jobs: [
            job({
              id: 'installed-game',
              productId: '9NNX1VVR3KNQ',
              title: 'Forza Horizon 5',
              status: 'installed'
            }),
            job({
              id: 'downloaded-game',
              productId: '9TESTGAME001',
              title: 'Downloaded',
              status: 'downloaded'
            }),
            job({
              id: 'paused-game',
              productId: '9PAUSED00001',
              title: 'Paused',
              status: 'paused'
            }),
            job({
              id: 'installed-addon',
              productId: '9PCR7TSM1S96',
              parentProductId: '9NNX1VVR3KNQ',
              kind: 'addon',
              title: 'Hot Wheels',
              status: 'installed'
            })
          ]
        })
      );
      const onChange = vi.fn();
      const service = new InstallService({
        file,
        library: {} as never,
        getParentWindow: () => null,
        onChange
      });
      await service.init();

      await service.clearCompleted();

      const installed = service.current.find((entry) => entry.id === 'installed-game');
      const downloaded = service.current.find((entry) => entry.id === 'downloaded-game');
      const paused = service.current.find((entry) => entry.id === 'paused-game');
      const addon = service.current.find((entry) => entry.id === 'installed-addon');
      expect(installed?.queueClearedAt).toBeTypeOf('string');
      expect(downloaded?.queueClearedAt).toBeTypeOf('string');
      expect(addon?.queueClearedAt).toBeTypeOf('string');
      expect(paused?.queueClearedAt).toBeUndefined();
      expect(onChange).toHaveBeenCalled();

      const saved = JSON.parse(await fs.readFile(file, 'utf8')) as {
        jobs: InstallJob[];
      };
      expect(
        saved.jobs.find((entry) => entry.id === 'installed-game')
          ?.queueClearedAt
      ).toBeTypeOf('string');

      const reloaded = new InstallService({
        file,
        library: {} as never,
        getParentWindow: () => null,
        onChange: () => {}
      });
      await reloaded.init();
      expect(
        reloaded.current.find((entry) => entry.id === 'installed-game')
          ?.queueClearedAt
      ).toBeTypeOf('string');
    } finally {
      await fs.rm(dir, { recursive: true, force: true });
    }
  });
});

import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { InstallJob, LibraryGame } from '../shared/types.js';
import { contentWindowsRoot } from './addon-content.js';
import {
  GameContentService,
  discoverAddonPackages,
  parseResolvePackageOutput,
  type ResolvePackageResult
} from './game-content.js';
import type { InstallService } from './installs.js';
import type { LibraryService } from './library.js';

const BASE = '9NNX1VVR3KNQ';
const BUNDLE = '9MTLKM2DJMZ2';
const ADDON = '9PNSZ7GMWCQZ';
const ADDON_CONTENT = '068055fe-bdb1-48dc-b574-ed33125f6c05';
const temporary: string[] = [];

afterEach(async () => {
  for (const directory of temporary.splice(0)) {
    await fs.rm(directory, { recursive: true, force: true });
  }
});

async function temporaryDirectory(): Promise<string> {
  const directory = await fs.mkdtemp(
    path.join(os.tmpdir(), 'linuxbox-content-test-')
  );
  temporary.push(directory);
  return directory;
}

function packageResult(
  rootProductId: string,
  choices: ResolvePackageResult['choices']
): ResolvePackageResult {
  return {
    rootProductId,
    market: 'US',
    status: choices.length ? 'choice' : 'ready',
    choices
  };
}

const dlcChoice: ResolvePackageResult['choices'][number] = {
  productId: ADDON,
  contentId: ADDON_CONTENT,
  title: 'Forza Horizon 5: Hot Wheels',
  packageFormat: 'MSIXVC',
  parentProductId: BASE,
  kind: 'Durable',
  supported: true,
  platform: 'Windows.Desktop',
  downloadBytes: 11_571_187_712
};

function game(productId: string, installable: boolean): LibraryGame {
  return {
    id: productId,
    productId,
    title: productId === BUNDLE ? 'Forza Horizon 5 Premium Edition' : 'Forza Horizon 5',
    developer: 'Playground Games',
    installable,
    kind: 'owned'
  };
}

function baseJob(targetPath: string): InstallJob {
  return {
    id: 'base-job',
    productId: BASE,
    title: 'Forza Horizon 5',
    targetPath,
    status: 'installed',
    createdAt: '2026-11-30T00:00:00.000Z',
    updatedAt: '2026-11-30T00:00:00.000Z'
  };
}

function addonJob(targetPath: string): InstallJob {
  return {
    id: 'addon-job',
    productId: ADDON,
    parentProductId: BASE,
    kind: 'addon',
    title: 'Forza Horizon 5: Hot Wheels',
    targetPath,
    status: 'installed',
    contentId: ADDON_CONTENT,
    packageFormat: 'MSIXVC',
    createdAt: '2026-11-30T00:00:00.000Z',
    updatedAt: '2026-11-30T00:00:00.000Z'
  };
}

describe('resolve-package parsing', () => {
  it('accepts durable parent-bound PC packages', () => {
    const result = parseResolvePackageOutput(
      JSON.stringify({
        schema: 1,
        rootProductId: BUNDLE,
        market: 'US',
        status: 'choice',
        choices: [dlcChoice]
      })
    );
    expect(result.choices).toEqual([dlcChoice]);
  });

  it('rejects malformed choices instead of installing an arbitrary package', () => {
    expect(() =>
      parseResolvePackageOutput(
        JSON.stringify({
          schema: 1,
          rootProductId: BUNDLE,
          market: 'US',
          status: 'choice',
          choices: [
            {
              ...dlcChoice,
              contentId: 'not-a-content-id'
            }
          ]
        })
      )
    ).toThrow('paquete no válido');
  });

  it('filters console, unsupported and unrelated choices', () => {
    const result = discoverAddonPackages(
      [
        packageResult(BUNDLE, [
          dlcChoice,
          { ...dlcChoice, contentId: 'c957dadf-b6b0-4896-a00c-a0239e020b56', packageFormat: 'XVC', supported: false },
          { ...dlcChoice, productId: '9PCR7TSM1S96', parentProductId: '9P38D19T7LRV' }
        ])
      ],
      BASE
    );
    expect(result.addons.map((addon) => addon.productId)).toEqual([ADDON]);
  });

  it('reports conflicting content IDs for the same add-on', () => {
    const result = discoverAddonPackages(
      [
        packageResult(BUNDLE, [dlcChoice]),
        packageResult('9PNSZ7GMWCQZ', [
          {
            ...dlcChoice,
            contentId: 'c957dadf-b6b0-4896-a00c-a0239e020b56'
          }
        ])
      ],
      BASE
    );
    expect(result.addons).toEqual([]);
    expect(result.conflicts).toEqual([ADDON]);
  });
});

describe('game content service', () => {
  it('discovers add-ons from an owned edition bundle and prepares installation', async () => {
    const root = await temporaryDirectory();
    const basePath = path.join(root, 'Forza Horizon 5');
    await fs.mkdir(basePath);
    const jobs: InstallJob[] = [baseJob(basePath)];
    const resolved: string[] = [];
    let started:
      | Parameters<InstallService['startContent']>[0]
      | undefined;
    const installs = {
      get current() {
        return jobs;
      },
      startContent: async (
        input: Parameters<InstallService['startContent']>[0]
      ) => {
        started = input;
        return {
          ...addonJob(input.targetPath),
          id: 'new-addon',
          status: 'queued'
        };
      }
    } as unknown as InstallService;
    const library = {
      current: {
        status: 'ready',
        games: [game(BASE, true), game(BUNDLE, false)]
      }
    } as unknown as LibraryService;

    const service = new GameContentService({
      userDataDir: root,
      installs,
      library,
      resolve: async (productId) => {
        resolved.push(productId);
        return packageResult(productId, [dlcChoice]);
      }
    });
    await service.init();

    const state = await service.getState(BASE, true);
    expect(resolved).toContain(BUNDLE);
    expect(state.addons).toHaveLength(1);
    expect(state.addons[0]).toMatchObject({
      productId: ADDON,
      contentId: ADDON_CONTENT,
      status: 'available'
    });

    const job = await service.install(BASE, ADDON);
    expect(job.status).toBe('queued');
    expect(started).toMatchObject({
      baseProductId: BASE,
      addonProductId: ADDON,
      contentId: ADDON_CONTENT,
      packageFormat: 'MSIXVC'
    });
    expect(started?.targetPath).toBe(
      path.join(root, '.linuxbox-content', BASE, ADDON)
    );
    await expect(
      fs.stat(path.join(root, 'content-catalog.json'))
    ).resolves.toBeTruthy();
  });

  it('mounts only verified installed add-on roots at launch', async () => {
    const root = await temporaryDirectory();
    const basePath = path.join(root, 'Forza Horizon 5');
    const addonPath = path.join(
      root,
      '.linuxbox-content',
      BASE,
      ADDON
    );
    await fs.mkdir(basePath);
    await fs.mkdir(addonPath, { recursive: true });
    await fs.writeFile(
      path.join(addonPath, '.linuxbox-content.json'),
      JSON.stringify({
        version: 1,
        app: 'linuxbox-launcher',
        kind: 'addon',
        productId: ADDON,
        parentProductId: BASE,
        title: 'Forza Horizon 5: Hot Wheels',
        contentId: ADDON_CONTENT,
        createdAt: '2026-11-30T00:00:00.000Z',
        installedAt: '2026-11-30T00:00:00.000Z',
        backend: 'xodus'
      })
    );
    const jobs: InstallJob[] = [baseJob(basePath), addonJob(addonPath)];
    const installs = {
      get current() {
        return jobs;
      }
    } as unknown as InstallService;
    const library = {
      current: { status: 'ready', games: [game(BASE, true)] }
    } as unknown as LibraryService;
    const service = new GameContentService({
      userDataDir: root,
      installs,
      library,
      resolve: async (productId) => packageResult(productId, [dlcChoice])
    });

    const content = await service.launchContent(BASE);
    expect(content.contentRoots).toEqual([contentWindowsRoot(addonPath)]);
    expect(content.relatedProductIds).toContain(ADDON);
    expect(content.relatedProductIds).not.toContain(BASE);
  });

  it('does not mount an add-on without a verified marker', async () => {
    const root = await temporaryDirectory();
    const basePath = path.join(root, 'Forza Horizon 5');
    const addonPath = path.join(
      root,
      '.linuxbox-content',
      BASE,
      ADDON
    );
    await fs.mkdir(basePath);
    await fs.mkdir(addonPath, { recursive: true });
    const jobs: InstallJob[] = [baseJob(basePath), addonJob(addonPath)];
    const service = new GameContentService({
      userDataDir: root,
      installs: {
        get current() {
          return jobs;
        }
      } as unknown as InstallService,
      library: {
        current: { status: 'ready', games: [game(BASE, true)] }
      } as unknown as LibraryService
    });

    const content = await service.launchContent(BASE);
    expect(content.contentRoots).toEqual([]);
    expect(content.relatedProductIds).toContain(ADDON);
  });
});

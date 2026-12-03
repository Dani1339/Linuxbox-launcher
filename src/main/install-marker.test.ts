import { describe, expect, it } from 'vitest';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  CONTENT_MARKER_FILE,
  INSTALL_MARKER_FILE,
  inspectContentTarget,
  inspectInstallTarget,
  type ContentMarker,
  type InstallMarker
} from './install-marker';

const productId = '9NBLGGH2JHXJ';

function marker(overrides: Partial<InstallMarker> = {}): InstallMarker {
  return {
    version: 1,
    app: 'linuxbox-launcher',
    productId,
    title: 'Minecraft for Windows',
    createdAt: '2026-01-01T00:00:00.000Z',
    installedAt: '2026-01-01T00:01:00.000Z',
    backend: 'xodus',
    ...overrides
  };
}

async function fixture(): Promise<string> {
  return fs.mkdtemp(path.join(os.tmpdir(), 'linuxbox-marker-'));
}

describe('install marker safety', () => {
  it('accepts a matching Linuxbox marker', async () => {
    const root = await fixture();
    try {
      await fs.writeFile(
        path.join(root, INSTALL_MARKER_FILE),
        JSON.stringify(marker())
      );
      await expect(inspectInstallTarget(root, productId)).resolves.toBe(
        'verified'
      );
    } finally {
      await fs.rm(root, { recursive: true, force: true });
    }
  });

  it('accepts a content marker only for its parent game', async () => {
    const root = await fixture();
    const addonProductId = '9PNSZ7GMWCQZ';
    const parentProductId = '9NNX1VVR3KNQ';
    const contentMarker: ContentMarker = {
      version: 1,
      app: 'linuxbox-launcher',
      kind: 'addon',
      productId: addonProductId,
      parentProductId,
      title: 'Forza Horizon 5: Hot Wheels',
      contentId: '068055fe-bdb1-48dc-b574-ed33125f6c05',
      createdAt: '2026-01-01T00:00:00.000Z',
      installedAt: '2026-01-01T00:01:00.000Z',
      backend: 'xodus'
    };
    try {
      await fs.writeFile(
        path.join(root, CONTENT_MARKER_FILE),
        JSON.stringify(contentMarker)
      );
      await expect(
        inspectContentTarget(root, addonProductId, parentProductId)
      ).resolves.toBe('verified');
      await expect(
        inspectContentTarget(root, addonProductId, '9PCR7TSM1S96')
      ).rejects.toThrow('complemento verificable');
    } finally {
      await fs.rm(root, { recursive: true, force: true });
    }
  });

  it('reports a missing folder as already uninstalled', async () => {
    const root = await fixture();
    try {
      await expect(
        inspectInstallTarget(path.join(root, 'missing'), productId)
      ).resolves.toBe('missing');
    } finally {
      await fs.rm(root, { recursive: true, force: true });
    }
  });

  it('rejects folders without a marker or with another product', async () => {
    const root = await fixture();
    try {
      await expect(inspectInstallTarget(root, productId)).rejects.toThrow(
        'no contiene una instalación verificable'
      );

      await fs.writeFile(
        path.join(root, INSTALL_MARKER_FILE),
        JSON.stringify(marker({ productId: '9NNX1VVR3KNQ' }))
      );
      await expect(inspectInstallTarget(root, productId)).rejects.toThrow(
        'no contiene una instalación verificable'
      );
    } finally {
      await fs.rm(root, { recursive: true, force: true });
    }
  });

  it('rejects symlinks and non-directories', async () => {
    const root = await fixture();
    try {
      const real = path.join(root, 'real');
      const link = path.join(root, 'link');
      await fs.mkdir(real);
      await fs.writeFile(
        path.join(real, INSTALL_MARKER_FILE),
        JSON.stringify(marker())
      );
      await fs.symlink(real, link, 'dir');
      await expect(inspectInstallTarget(link, productId)).rejects.toThrow(
        'no es una carpeta normal'
      );

      const file = path.join(root, 'file');
      await fs.writeFile(file, 'game');
      await expect(inspectInstallTarget(file, productId)).rejects.toThrow(
        'no es una carpeta normal'
      );
    } finally {
      await fs.rm(root, { recursive: true, force: true });
    }
  });
});

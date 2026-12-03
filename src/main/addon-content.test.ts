import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  contentWindowsRoot,
  isManagedContentPath,
  parseRelatedProductIds,
  readRelatedProductIds,
  validateAddonContent
} from './addon-content.js';

const BASE = '9NNX1VVR3KNQ';
const ADDON = '9PNSZ7GMWCQZ';
const PUBLISHER =
  'CN=Microsoft Corporation, O=Microsoft Corporation, L=Redmond, S=Washington, C=US';
const temporary: string[] = [];

afterEach(async () => {
  for (const directory of temporary.splice(0)) {
    await fs.rm(directory, { recursive: true, force: true });
  }
});

async function temporaryDirectory(): Promise<string> {
  const directory = await fs.mkdtemp(
    path.join(os.tmpdir(), 'linuxbox-addon-test-')
  );
  temporary.push(directory);
  return directory;
}

async function packageFiles(
  directory: string,
  storeId: string,
  name: string,
  dependency?: string
): Promise<void> {
  await fs.mkdir(directory, { recursive: true });
  await fs.writeFile(
    path.join(directory, 'MicrosoftGame.config'),
    `<?xml version="1.0"?>
<Game>
  <Identity Name="${name}" Publisher="${PUBLISHER}" Version="1.0.0.0" />
  <StoreId>${storeId}</StoreId>
  <RelatedProducts>
    <RelatedProduct>9PNSZ7GMWCQZ</RelatedProduct>
    <RelatedProduct>9PCR7TSM1S96</RelatedProduct>
  </RelatedProducts>
</Game>`
  );
  await fs.writeFile(
    path.join(directory, 'appxmanifest.xml'),
    `<?xml version="1.0"?>
<Package>
  <Identity Name="${name}" Publisher="${PUBLISHER}" Version="1.0.0.0" />
  <Dependencies>
    ${
      dependency
        ? `<MainPackageDependency Name="${dependency}" Publisher="${PUBLISHER}" />`
        : ''
    }
  </Dependencies>
</Package>`
  );
}

describe('managed add-on paths', () => {
  it('accepts only the managed content layout', () => {
    expect(
      isManagedContentPath(
        `/games/.linuxbox-content/${BASE}/${ADDON}`,
        BASE,
        ADDON
      )
    ).toBe(true);
    expect(
      isManagedContentPath(`/games/Forza/${ADDON}`, BASE, ADDON)
    ).toBe(false);
    expect(
      isManagedContentPath(
        `/games/.linuxbox-content/${BASE}/../${ADDON}`,
        BASE,
        ADDON
      )
    ).toBe(false);
  });

  it('converts host paths to Wine Z: roots', () => {
    expect(contentWindowsRoot('/games/Forza Horizon 5')).toBe(
      'Z:\\games\\Forza Horizon 5'
    );
    expect(() => contentWindowsRoot('/games/Forza;5')).toThrow();
  });
});

describe('add-on metadata', () => {
  it('validates store identity, publisher and parent dependency', async () => {
    const base = await temporaryDirectory();
    const addon = await temporaryDirectory();
    await packageFiles(base, BASE, 'Microsoft.624F8B84B80');
    await packageFiles(
      addon,
      ADDON,
      'Microsoft.624F8B84B80.DLC',
      'Microsoft.624F8B84B80'
    );

    await expect(
      validateAddonContent(addon, ADDON, base)
    ).resolves.toMatchObject({ storeId: ADDON });
  });

  it('materializes MicrosoftGame.config extracted under SRC', async () => {
    const base = await temporaryDirectory();
    const addon = await temporaryDirectory();
    await packageFiles(base, BASE, 'Microsoft.624F8B84B80');
    await packageFiles(
      addon,
      ADDON,
      'Microsoft.624F8B84B80.DLC',
      'Microsoft.624F8B84B80'
    );
    const configPath = path.join(addon, 'MicrosoftGame.config');
    const config = await fs.readFile(configPath);
    await fs.rm(configPath);
    await fs.mkdir(path.join(addon, 'src'));
    await fs.writeFile(
      path.join(addon, 'src', 'MicrosoftGame.config'),
      config
    );

    await expect(
      validateAddonContent(addon, ADDON, base)
    ).resolves.toMatchObject({ storeId: ADDON });
    await expect(fs.readFile(configPath)).resolves.toEqual(config);
  });

  it('rejects a package with the wrong Store ID', async () => {
    const base = await temporaryDirectory();
    const addon = await temporaryDirectory();
    await packageFiles(base, BASE, 'Microsoft.624F8B84B80');
    await packageFiles(addon, BASE, 'Microsoft.624F8B84B80.DLC');

    await expect(
      validateAddonContent(addon, ADDON, base)
    ).rejects.toThrow('otro producto');
  });

  it('rejects a package that depends on another base', async () => {
    const base = await temporaryDirectory();
    const addon = await temporaryDirectory();
    await packageFiles(base, BASE, 'Microsoft.624F8B84B80');
    await packageFiles(
      addon,
      ADDON,
      'Microsoft.624F8B84B80.DLC',
      'Microsoft.Other'
    );

    await expect(
      validateAddonContent(addon, ADDON, base)
    ).rejects.toThrow('no depende');
  });

  it('reads package-declared related products', async () => {
    const base = await temporaryDirectory();
    await packageFiles(base, BASE, 'Microsoft.624F8B84B80');
    await expect(readRelatedProductIds(base)).resolves.toEqual([
      ADDON,
      '9PCR7TSM1S96'
    ]);
    expect(
      parseRelatedProductIds(
        '<Game><RelatedProducts><RelatedProduct>9ABCDEFGHJKM</RelatedProduct></RelatedProducts></Game>'
      )
    ).toEqual(['9ABCDEFGHJKM']);
  });
});

import { describe, expect, it, vi } from 'vitest';

vi.mock('electron', () => ({
  net: { fetch: vi.fn() }
}));

import {
  buildPackageUrl,
  isAllowedPackageUrl,
  selectMainPackageFile,
  type StorePackageFile
} from './store-package';

function file(
  name: string,
  sizeBytes: number,
  url: string
): StorePackageFile {
  return { name, sizeBytes, url, relativeUrl: name, format: '' };
}

describe('Microsoft Store package helpers', () => {
  it('only allows Microsoft CDN URLs', () => {
    expect(
      isAllowedPackageUrl(
        'http://assets1.xboxlive.com/8/abc/file.msixvc'
      )
    ).toBe(true);
    expect(
      isAllowedPackageUrl(
        'https://assets1.xboxlive.com/8/abc/file.msixvc'
      )
    ).toBe(true);
    expect(
      isAllowedPackageUrl('https://store-images.microsoft.com/image.png')
    ).toBe(true);
    expect(isAllowedPackageUrl('https://evil.test/file.msixvc')).toBe(false);
    expect(
      isAllowedPackageUrl('https://assets1.xboxlive.com.evil.test/file')
    ).toBe(false);
    expect(
      isAllowedPackageUrl('ftp://assets1.xboxlive.com/file.msixvc')
    ).toBe(false);
    expect(
      isAllowedPackageUrl('https://user:pass@assets1.xboxlive.com/file')
    ).toBe(false);
  });

  it('joins CDN roots and relative URLs', () => {
    expect(
      buildPackageUrl(
        'http://assets1.xboxlive.com/8/abc/',
        'content/version/file.msixvc'
      )
    ).toBe(
      'http://assets1.xboxlive.com/8/abc/content/version/file.msixvc'
    );
    expect(
      buildPackageUrl(
        'http://assets1.xboxlive.com/8/abc',
        '/content/version/file.msixvc'
      )
    ).toBe(
      'http://assets1.xboxlive.com/8/abc/content/version/file.msixvc'
    );
    expect(buildPackageUrl('https://evil.test/', 'file.msixvc')).toBeNull();
  });

  it('selects the main MSIXVC file and ignores update metadata', () => {
    const main = selectMainPackageFile([
      file(
        'update-1.xsp',
        35_920,
        'http://assets1.xboxlive.com/1/update.xsp'
      ),
      file(
        'Game_1.0_x64.msixvc',
        2_087_256_064,
        'http://assets1.xboxlive.com/2/game.msixvc'
      ),
      file(
        'Game_1.0_x64.appx',
        100,
        'http://assets1.xboxlive.com/3/game.appx'
      )
    ]);
    expect(main?.name).toBe('Game_1.0_x64.msixvc');
  });

  it('returns null when there is no installable package', () => {
    expect(
      selectMainPackageFile([
        file(
          'update-1.xsp',
          35_920,
          'http://assets1.xboxlive.com/1/update.xsp'
        ),
        file('game.msixvc', 100, 'https://evil.test/game.msixvc')
      ])
    ).toBeNull();
  });
});

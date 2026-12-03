import { describe, expect, it } from 'vitest';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  buildPackageRegistrationReg,
  installXodusRuntimeDlls,
  prepareXodusBuiltinOverlay,
  sanitizeXodusServiceLogLine,
  type XodusRuntime
} from './xodus-runtime';

describe('Xodus package registration', () => {
  it('writes the container and root as Windows paths', () => {
    const reg = buildPackageRegistrationReg({
      packageFullName:
        'Microsoft.624F8B84B80_3.688.109.0_x64__8wekyb3d8bbwe',
      containerPath:
        '/home/daniel/Games/Linuxbox/Forza Horizon 5/.xodus-streaming.msixvc',
      gamePath: '/home/daniel/Games/Linuxbox/Forza Horizon 5'
    });
    expect(reg).toContain(
      '[HKEY_CURRENT_USER\\Software\\Wine\\Appx\\RegisteredPackages\\Microsoft.624F8B84B80_3.688.109.0_x64__8wekyb3d8bbwe]'
    );
    expect(reg).toContain(
      '"Container"="Z:\\\\home\\\\daniel\\\\Games\\\\Linuxbox\\\\Forza Horizon 5\\\\.xodus-streaming.msixvc"'
    );
    expect(reg).toContain(
      '"Root"="Z:\\\\home\\\\daniel\\\\Games\\\\Linuxbox\\\\Forza Horizon 5"'
    );
    expect(reg).toContain('"Provider"="WineVerifiedXvd-v1"');
  });

  it('copies the runtime xgameruntime.dll into the prefix', async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'linuxbox-runtime-'));
    try {
      const libWine = path.join(root, 'files', 'lib', 'wine');
      const sourceDir = path.join(libWine, 'x86_64-windows');
      const prefix = path.join(root, 'prefix');
      await fs.mkdir(sourceDir, { recursive: true });
      await fs.writeFile(
        path.join(sourceDir, 'xgameruntime.dll'),
        'runtime-dll'
      );
      await fs.writeFile(
        path.join(sourceDir, 'libnghttp2.dll'),
        'nghttp2-dll'
      );
      const runtime: XodusRuntime = {
        root,
        wine: path.join(root, 'files', 'bin', 'wine'),
        wineserver: path.join(root, 'files', 'bin', 'wineserver'),
        libWine,
        libVkd3d: path.join(root, 'files', 'lib', 'vkd3d'),
        libDir: path.join(root, 'files', 'lib', 'x86_64-linux-gnu')
      };
      await installXodusRuntimeDlls(runtime, prefix);
      await expect(
        fs.readFile(
          path.join(
            prefix,
            'drive_c',
            'windows',
            'system32',
            'xgameruntime.dll'
          ),
          'utf8'
        )
      ).resolves.toBe('runtime-dll');
      await expect(
        fs.readFile(
          path.join(
            prefix,
            'drive_c',
            'windows',
            'system32',
            'libnghttp2.dll'
          ),
          'utf8'
        )
      ).resolves.toBe('nghttp2-dll');
    } finally {
      await fs.rm(root, { recursive: true, force: true });
    }
  });

  it('prefers the Standard GDK runtime when both runtimes are present', async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'linuxbox-mixed-'));
    try {
      const engineLibWine = path.join(root, 'engine', 'files', 'lib', 'wine');
      const gdkLibWine = path.join(root, 'gdk', 'files', 'lib', 'wine');
      const prefix = path.join(root, 'prefix');
      await fs.mkdir(path.join(engineLibWine, 'x86_64-windows'), {
        recursive: true
      });
      await fs.mkdir(path.join(gdkLibWine, 'x86_64-windows'), {
        recursive: true
      });
      await fs.writeFile(
        path.join(engineLibWine, 'x86_64-windows', 'xgameruntime.dll'),
        'engine-dll'
      );
      await fs.writeFile(
        path.join(gdkLibWine, 'x86_64-windows', 'xgameruntime.dll'),
        'standard-dll'
      );
      await fs.writeFile(
        path.join(gdkLibWine, 'x86_64-windows', 'libnghttp2.dll'),
        'standard-nghttp2'
      );
      const runtime: XodusRuntime = {
        root,
        wine: path.join(root, 'engine', 'files', 'bin', 'wine'),
        wineserver: path.join(root, 'engine', 'files', 'bin', 'wineserver'),
        libWine: engineLibWine,
        gdkLibWine,
        libVkd3d: path.join(root, 'engine', 'files', 'lib', 'vkd3d'),
        libDir: path.join(root, 'engine', 'files', 'lib', 'x86_64-linux-gnu')
      };
      await installXodusRuntimeDlls(runtime, prefix);
      await expect(
        fs.readFile(
          path.join(
            prefix,
            'drive_c',
            'windows',
            'system32',
            'xgameruntime.dll'
          ),
          'utf8'
        )
      ).resolves.toBe('standard-dll');
      await expect(
        fs.readFile(
          path.join(
            prefix,
            'drive_c',
            'windows',
            'system32',
            'libnghttp2.dll'
          ),
          'utf8'
        )
      ).resolves.toBe('standard-nghttp2');
    } finally {
      await fs.rm(root, { recursive: true, force: true });
    }
  });

  it('builds the Standard xgameruntime builtin overlay', async () => {
    const root = await fs.mkdtemp(
      path.join(os.tmpdir(), 'linuxbox-overlay-')
    );
    try {
      const gdkLibWine = path.join(root, 'gdk', 'files', 'lib', 'wine');
      const overlay = path.join(root, 'overlay');
      await fs.mkdir(path.join(gdkLibWine, 'x86_64-windows'), {
        recursive: true
      });
      await fs.writeFile(
        path.join(gdkLibWine, 'x86_64-windows', 'xgameruntime.dll'),
        'standard-dll'
      );
      await fs.writeFile(
        path.join(gdkLibWine, 'x86_64-windows', 'libnghttp2.dll'),
        'standard-nghttp2'
      );
      const runtime: XodusRuntime = {
        root,
        wine: path.join(root, 'files', 'bin', 'wine'),
        wineserver: path.join(root, 'files', 'bin', 'wineserver'),
        libWine: path.join(root, 'files', 'lib', 'wine'),
        gdkLibWine,
        libVkd3d: path.join(root, 'files', 'lib', 'vkd3d'),
        libDir: path.join(root, 'files', 'lib', 'x86_64-linux-gnu')
      };
      await expect(
        prepareXodusBuiltinOverlay(runtime, overlay)
      ).resolves.toBe(overlay);
      await expect(
        fs.readFile(
          path.join(overlay, 'x86_64-windows', 'xgameruntime.dll'),
          'utf8'
        )
      ).resolves.toBe('standard-dll');
      await expect(
        fs.readFile(
          path.join(overlay, 'x86_64-windows', 'libnghttp2.dll'),
          'utf8'
        )
      ).resolves.toBe('standard-nghttp2');
    } finally {
      await fs.rm(root, { recursive: true, force: true });
    }
  });
});

describe('Xodus service diagnostics', () => {
  it('keeps fixed auth failures but removes credential material', () => {
    expect(
      sanitizeXodusServiceLogLine(
        '\u001b[2m2026-11-30T00:00:00Z\u001b[0m DEBUG xsts authorization failed, status 400'
      )
    ).toBe('2026-11-30T00:00:00Z DEBUG xsts authorization failed, status 400');
    for (const line of [
      'Authorization: Bearer eyJhbGciOiJSUzI1NiJ9.payload.signature',
      'refresh_token=abc123',
      'cookie: session=secret',
      'access_token: private',
      'XODUS_XSTS_PLAYFAB=private',
      'password=private'
    ]) {
      expect(sanitizeXodusServiceLogLine(line)).toBeNull();
    }
  });
});

import { describe, expect, it } from 'vitest';
import {
  buildProtonWrapperScript,
  buildXodusWrapperScript,
  sanitizeGameLog,
  xodusCompatDataPath
} from './game-launch';
import type { XodusRuntime } from './xodus-runtime';

describe('game launch logs', () => {
  it('removes credential-like lines but keeps useful diagnostics', () => {
    const raw = [
      'Launching Minecraft',
      'XODUS_XSTS_PLAYFAB=XBL3.0 x=1;eyJhbGciOiJSU0EtT0FFUCJ9.payload',
      'authorization: Bearer secret',
      'wine: created a temporary offline view',
      'failed to start Wine'
    ].join('\n');
    expect(sanitizeGameLog(raw)).toBe(
      'Launching Minecraft\nwine: created a temporary offline view\nfailed to start Wine'
    );
    expect(
      sanitizeGameLog('winhttp: PlayFab request failed with status 403')
    ).toBe('winhttp: PlayFab request failed with status 403');
  });

  it('caps the log tail', () => {
    expect(sanitizeGameLog('x'.repeat(40000))).toHaveLength(24000);
  });

  it('removes repetitive Wine fixme noise', () => {
    expect(
      sanitizeGameLog(
        [
          'fixme:bcrypt:BCryptCreateHash ignoring object buffer',
          'fixme:combase:RoActivateInstance (0, 0): semi-stub',
          'fixme:combase:RoGetActivationFactory (L"Windows.Foundation", x): semi-stub',
          'real error'
        ].join('\n')
      )
    ).toBe('real error');
  });
});

describe('Xodus launch wrapper', () => {
  it('points the GDK wrapper at the private Xodus socket', () => {
    const runtime: XodusRuntime = {
      root: '/runtime',
      wine: '/runtime/files/bin/wine',
      wineserver: '/runtime/files/bin/wineserver',
      libWine: '/runtime/files/lib/wine',
      libVkd3d: '/runtime/files/lib/vkd3d',
      libDir: '/runtime/files/lib/x86_64-linux-gnu'
    };
    const script = buildXodusWrapperScript({
      runtime,
      gameDirectory: '/games/Forza Horizon 5',
      compatData: '/prefix',
      service: {
        directory: '/run/user/1000/linuxbox-launcher-xodus',
        socketPath: '/run/user/1000/linuxbox-launcher-xodus/xodus.sock',
        bridgePort: 45678,
        bridgeKey: 'a'.repeat(64)
      },
      steamRoot: '/home/user/.local/share/Steam',
      audioRuntimeDir: '/run/user/1000',
      cloudSaveSync: true,
      launchOptions: '-novid -windowed',
      contentRoots: [
        'Z:\\games\\.linuxbox-content\\9NNX1VVR3KNQ\\9PNSZ7GMWCQZ'
      ],
      relatedProductIds: ['9PNSZ7GMWCQZ', '9PCR7TSM1S96'],
      accountHash: 'a'.repeat(32),
      wineDebug: '+winhttp,-fixme'
    });
    expect(script).toContain(
      "export XODUS_SOCKET='/run/user/1000/linuxbox-launcher-xodus/xodus.sock'"
    );
    expect(script).toContain("export XODUS_SAVE_SYNC='auto'");
    expect(script).toContain("export XODUS_BRIDGE_PORT='45678'");
    expect(script).toContain(
      `export XODUS_BRIDGE_KEY='${'a'.repeat(64)}'`
    );
    expect(script).toContain(
      "'/runtime/files/bin/wine' \"$@\" '-novid' '-windowed'"
    );
    expect(script).toContain("export XDG_RUNTIME_DIR='/run/user/1000'");
    expect(script).toContain(
      "export PULSE_SERVER='unix:/run/user/1000/pulse/native'"
    );
    expect(script).toContain("export PIPEWIRE_RUNTIME_DIR='/run/user/1000'");
    expect(script).not.toContain(
      "export XDG_RUNTIME_DIR='/run/user/1000/linuxbox-launcher-xodus'"
    );
    expect(script).not.toContain('xgameruntime=b');
    expect(script).toContain("export WINEPREFIX='/prefix/pfx'");
    expect(script).toContain(
      "export XODUS_CONTENT_ROOTS='Z:\\games\\.linuxbox-content\\9NNX1VVR3KNQ\\9PNSZ7GMWCQZ'"
    );
    expect(script).toContain(
      "export NEXUS_RELATED_PRODUCT_IDS='9PNSZ7GMWCQZ,9PCR7TSM1S96'"
    );
    expect(script).toContain(
      `export XODUS_ACCOUNT_HASH='${'a'.repeat(32)}'`
    );
    expect(script).toContain('Linuxbox: account identity present');
    expect(script).toContain('Linuxbox: PlayFab ticket present');
    expect(script).toContain("export WINEDEBUG='+winhttp,-fixme'");
    expect(script).toContain("'/runtime/files/bin/wine' \"$@\"");
  });

  it('clears stale content variables when no add-ons are mounted', () => {
    const runtime: XodusRuntime = {
      root: '/runtime',
      wine: '/runtime/files/bin/wine',
      wineserver: '/runtime/files/bin/wineserver',
      libWine: '/runtime/files/lib/wine',
      libVkd3d: '/runtime/files/lib/vkd3d',
      libDir: '/runtime/files/lib/x86_64-linux-gnu'
    };
    const script = buildXodusWrapperScript({
      runtime,
      gameDirectory: '/games/Forza Horizon 5',
      compatData: '/prefix',
      service: {
        directory: '/run/user/1000/linuxbox-launcher-xodus',
        socketPath: '/run/user/1000/linuxbox-launcher-xodus/xodus.sock',
        bridgePort: 45678,
        bridgeKey: 'a'.repeat(64)
      },
      steamRoot: '/home/user/.local/share/Steam'
    });
    expect(script).toContain('unset XODUS_CONTENT_ROOTS');
    expect(script).toContain('unset NEXUS_RELATED_PRODUCT_IDS');
    expect(script).toContain('unset XODUS_ACCOUNT_HASH');
    expect(script).toContain('Linuxbox: account identity missing');
  });

  it('loads the Standard xgameruntime overlay as a builtin', () => {
    const runtime: XodusRuntime = {
      root: '/runtime',
      wine: '/runtime/files/bin/wine',
      wineserver: '/runtime/files/bin/wineserver',
      libWine: '/runtime/files/lib/wine',
      libVkd3d: '/runtime/files/lib/vkd3d',
      libDir: '/runtime/files/lib/x86_64-linux-gnu'
    };
    const script = buildXodusWrapperScript({
      runtime,
      gameDirectory: '/games/Forza Horizon 5',
      compatData: '/prefix',
      service: {
        directory: '/run/user/1000/linuxbox-launcher-xodus',
        socketPath: '/run/user/1000/linuxbox-launcher-xodus/xodus.sock',
        bridgePort: 45678,
        bridgeKey: 'a'.repeat(64)
      },
      steamRoot: '/home/user/.local/share/Steam',
      overlay: '/tmp/linuxbox-overlay'
    });
    expect(script).toContain(
      "export WINEDLLPATH='/tmp/linuxbox-overlay:/runtime/files/lib/vkd3d:/runtime/files/lib/wine'"
    );
    expect(script).toContain('xgameruntime=b');
  });

  it('can disable cloud save sync for a slow first load', () => {
    const runtime: XodusRuntime = {
      root: '/runtime',
      wine: '/runtime/files/bin/wine',
      wineserver: '/runtime/files/bin/wineserver',
      libWine: '/runtime/files/lib/wine',
      libVkd3d: '/runtime/files/lib/vkd3d',
      libDir: '/runtime/files/lib/x86_64-linux-gnu'
    };
    const script = buildXodusWrapperScript({
      runtime,
      gameDirectory: '/games/Forza Horizon 5',
      compatData: '/prefix',
      service: {
        directory: '/run/user/1000/linuxbox-launcher-xodus',
        socketPath: '/run/user/1000/linuxbox-launcher-xodus/xodus.sock',
        bridgePort: 45678,
        bridgeKey: 'a'.repeat(64)
      },
      steamRoot: '/home/user/.local/share/Steam',
      cloudSaveSync: false
    });
    expect(script).toContain("export XODUS_SAVE_SYNC='0'");
  });
});

describe('Xodus prefix identity', () => {
  it('uses the durable title key by default', () => {
    expect(
      xodusCompatDataPath({
        titleId: '7900C3C7',
        productId: '9NNX1VVR3KNQ',
        home: '/home/user'
      })
    ).toBe('/home/user/.local/share/xodus/compatdata/7900c3c7-xodus');
  });

  it('accepts a fresh prefix only inside the managed compatdata root', () => {
    expect(
      xodusCompatDataPath({
        titleId: '7900C3C7',
        productId: '9NNX1VVR3KNQ',
        home: '/home/user',
        override:
          '/home/user/.local/share/xodus/compatdata/7900c3c7-xodus-online'
      })
    ).toBe(
      '/home/user/.local/share/xodus/compatdata/7900c3c7-xodus-online'
    );
    for (const override of [
      '/home/user/other',
      '/home/user/.local/share/xodus/compatdata',
      '/tmp/prefix'
    ]) {
      expect(() =>
        xodusCompatDataPath({
          titleId: '7900C3C7',
          productId: '9NNX1VVR3KNQ',
          home: '/home/user',
          override
        })
      ).toThrow('LINUXBOX_XODUS_COMPATDATA');
    }
  });
});

describe('Proton launch wrapper', () => {
  it('appends launch options after the executable', () => {
    const script = buildProtonWrapperScript({
      gameDirectory: '/games/Test',
      protonPath: '/proton',
      launchOptions: '-novid -name "Daniel Tecno"'
    });
    expect(script).toContain(
      "exec '/proton' waitforexitandrun \"$1\" '-novid' '-name' 'Daniel Tecno'"
    );
  });
});

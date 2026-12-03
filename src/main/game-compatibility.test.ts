import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  detectGameCompatibility,
  parseAppxManifest,
  parseMicrosoftGameConfig
} from './game-compatibility';

const microsoftGameConfig = `<?xml version="1.0"?>
<Game configVersion="1">
  <Identity Name="Test.Game" />
  <TitleId>35760C07</TitleId>
  <StoreId>9NBLGGH2JHXJ</StoreId>
  <ExecutableList>
    <Executable Name="Game.exe" />
  </ExecutableList>
</Game>`;

async function fixture(): Promise<string> {
  return fs.mkdtemp(path.join(os.tmpdir(), 'linuxbox-compat-'));
}

describe('game compatibility detection', () => {
  it('parses MicrosoftGame.Config and appx manifests', () => {
    expect(parseMicrosoftGameConfig(microsoftGameConfig)).toEqual({
      executable: 'Game.exe',
      titleId: '35760C07',
      storeId: '9NBLGGH2JHXJ',
      hasWindowsAppRuntime: false
    });
    expect(
      parseAppxManifest(
        '<Application Id="Game" Executable="bin\\Game.exe" />'
      ).executable
    ).toBe('bin/Game.exe');
  });

  it('detects a GDK game and its executable', async () => {
    const root = await fixture();
    try {
      await fs.writeFile(
        path.join(root, 'MicrosoftGame.Config'),
        microsoftGameConfig
      );
      await fs.writeFile(path.join(root, 'Game.exe'), 'MZ');
      const compatibility = await detectGameCompatibility(root);
      expect(compatibility.executable).toBe('Game.exe');
      expect(compatibility.hasGdk).toBe(true);
      expect(compatibility.requiresXodusRuntime).toBe(true);
      expect(compatibility.level).toBe('warning');
      expect(compatibility.labels).toContain('Microsoft Store / GDK');
      expect(compatibility.labels).toContain('Runtime Xbox (Xodus)');
    } finally {
      await fs.rm(root, { recursive: true, force: true });
    }
  });

  it('derives the MSIX package full name from the appx manifest', async () => {
    const root = await fixture();
    try {
      await fs.writeFile(
        path.join(root, 'appxmanifest.xml'),
        '<Package><Identity Name="Microsoft.624F8B84B80" Publisher="CN=Microsoft Corporation, O=Microsoft Corporation, L=Redmond, S=Washington, C=US" Version="3.688.109.0" ProcessorArchitecture="x64" /><Applications><Application Id="Game" Executable="Game.exe" /></Applications></Package>'
      );
      await fs.writeFile(path.join(root, 'Game.exe'), 'MZ');
      const compatibility = await detectGameCompatibility(root);
      expect(compatibility.packageFullName).toBe(
        'Microsoft.624F8B84B80_3.688.109.0_x64__8wekyb3d8bbwe'
      );
    } finally {
      await fs.rm(root, { recursive: true, force: true });
    }
  });

  it('blocks a UWP game that requires Windows App Runtime', async () => {
    const root = await fixture();
    try {
      await fs.writeFile(
        path.join(root, 'MicrosoftGame.Config'),
        microsoftGameConfig.replace(
          '<ExecutableList>',
          '<DependencyList><Dependency Name="Microsoft.WindowsAppRuntime.1.8" MinVersion="8000.770.947.0" /></DependencyList><ExecutableList>'
        )
      );
      await fs.writeFile(path.join(root, 'Game.exe'), 'MZ');
      const compatibility = await detectGameCompatibility(root);
      expect(compatibility.hasWindowsAppRuntime).toBe(true);
      expect(compatibility.requiresXodusRuntime).toBe(false);
      expect(compatibility.level).toBe('blocked');
      expect(compatibility.labels).toContain('UWP / Windows App Runtime');
    } finally {
      await fs.rm(root, { recursive: true, force: true });
    }
  });

  it('detects EasyAntiCheat and BattlEye', async () => {
    const root = await fixture();
    try {
      await fs.writeFile(path.join(root, 'Game.exe'), 'MZ');
      await fs.mkdir(path.join(root, 'EasyAntiCheat'));
      await fs.writeFile(
        path.join(root, 'EasyAntiCheat', 'EasyAntiCheat.sys'),
        ''
      );
      await fs.writeFile(path.join(root, 'BEService.exe'), '');
      const compatibility = await detectGameCompatibility(root);
      expect(compatibility.hasEac).toBe(true);
      expect(compatibility.hasBattlEye).toBe(true);
      expect(compatibility.labels).toEqual(
        expect.arrayContaining(['EasyAntiCheat', 'BattlEye'])
      );
      expect(compatibility.warnings.length).toBeGreaterThan(0);
    } finally {
      await fs.rm(root, { recursive: true, force: true });
    }
  });

  it('blocks a folder without any executable', async () => {
    const root = await fixture();
    try {
      const compatibility = await detectGameCompatibility(root);
      expect(compatibility.level).toBe('blocked');
      expect(compatibility.executable).toBeUndefined();
    } finally {
      await fs.rm(root, { recursive: true, force: true });
    }
  });
});

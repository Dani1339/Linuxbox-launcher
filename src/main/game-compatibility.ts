import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { GameCompatibility } from '../shared/types.js';
import {
  appxPackageFullName,
  parseAppxIdentity
} from './appx-package.js';

const SKIP_DIRECTORIES = new Set([
  'data',
  'content',
  'resources',
  'assets',
  'audio',
  'video',
  'localization'
]);

const EAC_NAMES = new Set([
  'easyanticheat',
  'easyanticheat_eos',
  'easyanticheat.sys',
  'easyanticheat_x64.dll',
  'easyanticheat_x86.dll',
  'start_protected_game.exe',
  'eaclauncher.exe'
]);

const BATTLEYE_NAMES = new Set([
  'battleye',
  'beservice.exe',
  'beclient_x64.dll',
  'beclient.dll',
  'bedaisy.sys',
  'becrashreport.exe'
]);

export interface ParsedMicrosoftGameConfig {
  executable?: string;
  titleId?: string;
  storeId?: string;
  hasWindowsAppRuntime: boolean;
}

function tagValue(xml: string, tag: string): string | undefined {
  const match = new RegExp(`<${tag}>\\s*([^<]+?)\\s*</${tag}>`, 'i').exec(
    xml
  );
  return match?.[1]?.trim() || undefined;
}

export function parseMicrosoftGameConfig(
  xml: string
): ParsedMicrosoftGameConfig {
  const executable = /<Executable\b[^>]*\bName="([^"]+)"/i.exec(xml)?.[1];
  return {
    executable: executable
      ? executable.replace(/\\/g, '/')
      : undefined,
    titleId: tagValue(xml, 'TitleId'),
    storeId: tagValue(xml, 'StoreId'),
    hasWindowsAppRuntime:
      /Name="Microsoft\.(WindowsAppRuntime|WindowsAppSDK|UI\.Xaml)\./i.test(
        xml
      )
  };
}

export function parseAppxManifest(xml: string): ParsedMicrosoftGameConfig {
  const executable = /<Application\b[^>]*\bExecutable="([^"]+)"/i.exec(xml)?.[1];
  return {
    executable: executable
      ? executable.replace(/\\/g, '/')
      : undefined,
    hasWindowsAppRuntime: false
  };
}

async function readFirst(
  targetPath: string,
  names: string[]
): Promise<string | null> {
  for (const name of names) {
    try {
      return await fs.readFile(path.join(targetPath, name), 'utf8');
    } catch {
      // Try the next casing.
    }
  }
  return null;
}

async function largestRootExe(targetPath: string): Promise<string | undefined> {
  const entries = await fs
    .readdir(targetPath, { withFileTypes: true })
    .catch(() => []);
  let best: { name: string; size: number } | undefined;
  for (const entry of entries) {
    if (
      !entry.isFile() ||
      !entry.name.toLowerCase().endsWith('.exe') ||
      /unins|vc_?redist|dxsetup|unitycrash|crashpad|setup\.exe/i.test(
        entry.name
      )
    ) {
      continue;
    }
    const stat = await fs
      .stat(path.join(targetPath, entry.name))
      .catch(() => null);
    if (stat && (!best || stat.size > best.size)) {
      best = { name: entry.name, size: stat.size };
    }
  }
  return best?.name;
}

async function scanAntiCheat(
  targetPath: string
): Promise<{ hasEac: boolean; hasBattlEye: boolean }> {
  let hasEac = false;
  let hasBattlEye = false;
  let visited = 0;

  const walk = async (directory: string, depth: number): Promise<void> => {
    if (depth > 2 || visited > 3000) {
      return;
    }
    const entries = await fs
      .readdir(directory, { withFileTypes: true })
      .catch(() => []);
    for (const entry of entries) {
      visited += 1;
      if (visited > 3000) {
        return;
      }
      const lower = entry.name.toLowerCase();
      if (EAC_NAMES.has(lower)) {
        hasEac = true;
      }
      if (BATTLEYE_NAMES.has(lower)) {
        hasBattlEye = true;
      }
      if (
        entry.isDirectory() &&
        depth < 2 &&
        !SKIP_DIRECTORIES.has(lower)
      ) {
        await walk(path.join(directory, entry.name), depth + 1);
      }
    }
  };

  await walk(targetPath, 0);
  return { hasEac, hasBattlEye };
}

async function pathExists(target: string): Promise<boolean> {
  try {
    await fs.access(target);
    return true;
  } catch {
    return false;
  }
}

export async function detectGameCompatibility(
  targetPath: string
): Promise<GameCompatibility> {
  const gameConfig = await readFirst(targetPath, [
    'MicrosoftGame.Config',
    'MicrosoftGame.config'
  ]);
  const appxManifest = await readFirst(targetPath, [
    'appxmanifest.xml',
    'AppxManifest.xml'
  ]);

  const parsed = gameConfig
    ? parseMicrosoftGameConfig(gameConfig)
    : appxManifest
      ? parseAppxManifest(appxManifest)
      : { hasWindowsAppRuntime: false };
  const executable =
    parsed.executable ?? (await largestRootExe(targetPath));

  const identity = parseAppxIdentity(appxManifest ?? gameConfig ?? '');
  const packageFullName = identity
    ? appxPackageFullName(identity)
    : undefined;

  const { hasEac, hasBattlEye } = await scanAntiCheat(targetPath);
  const hasGdk = Boolean(gameConfig || appxManifest);
  const hasWindowsAppRuntime = parsed.hasWindowsAppRuntime;
  const requiresXodusRuntime = hasGdk && !hasWindowsAppRuntime;

  const steamCommon = path.join(
    os.homedir(),
    '.local',
    'share',
    'Steam',
    'steamapps',
    'common'
  );
  const eacRuntime = await pathExists(
    path.join(steamCommon, 'Proton EasyAntiCheat Runtime', 'v2')
  );
  const battlEyeRuntime = await pathExists(
    path.join(steamCommon, 'Proton BattlEye Runtime')
  );

  const labels: string[] = [];
  const warnings: string[] = [];
  if (hasEac) {
    labels.push('EasyAntiCheat');
    warnings.push(
      eacRuntime
        ? 'Este juego usa EasyAntiCheat. El runtime de Steam está instalado, pero el servidor del juego también debe permitir Linux/Proton.'
        : 'Este juego usa EasyAntiCheat y falta Proton EasyAntiCheat Runtime en Steam. Instálalo desde Steam > Herramientas antes de probar.'
    );
  }
  if (hasBattlEye) {
    labels.push('BattlEye');
    warnings.push(
      battlEyeRuntime
        ? 'Este juego usa BattlEye. El runtime de Steam está instalado, pero el soporte depende del juego.'
        : 'Este juego usa BattlEye y falta Proton BattlEye Runtime en Steam. Instálalo desde Steam > Herramientas antes de probar.'
    );
  }
  if (hasGdk) {
    labels.push('Microsoft Store / GDK');
    warnings.push(
      requiresXodusRuntime
        ? 'Juego GDK: se lanzará con el runtime experimental de Xodus (runtime Standard de Nexus + bridge TCP de xodus-service). La sincronización de guardados en la nube está activada por defecto; la primera carga puede tardar varios minutos. Puedes desactivarla en la ficha. La versión de Proton elegida se usa para DXVK/VKD3D.'
        : 'Juego empaquetado para Microsoft Store/GDK. Algunos títulos necesitan servicios de Xbox o el runtime GDK y pueden no arrancar con Proton.'
    );
  }
  if (requiresXodusRuntime) {
    labels.push('Runtime Xbox (Xodus)');
  }
  if (hasWindowsAppRuntime) {
    labels.push('UWP / Windows App Runtime');
    warnings.push(
      'Este juego necesita Windows App Runtime (MSIX/UWP). Ese runtime no está disponible en Wine/Proton; no se puede lanzar con la configuración actual.'
    );
  }
  if (executable) {
    labels.push('PC');
  }

  let level: GameCompatibility['level'] = 'compatible';
  if (!executable || hasWindowsAppRuntime) {
    level = 'blocked';
    if (!executable) {
      warnings.push(
        'No se encontró un ejecutable de Windows en la carpeta del juego.'
      );
    }
  } else if (hasEac || hasBattlEye || hasGdk) {
    level = 'warning';
  }

  return {
    level,
    labels,
    warnings,
    executable,
    titleId: parsed.titleId,
    storeId: parsed.storeId,
    hasEac,
    hasBattlEye,
    hasGdk,
    hasWindowsAppRuntime,
    requiresXodusRuntime,
    packageFullName,
    eacRuntime,
    battlEyeRuntime
  };
}

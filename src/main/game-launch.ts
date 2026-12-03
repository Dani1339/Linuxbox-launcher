import {
  spawn,
  type ChildProcessByStdio
} from 'node:child_process';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { Readable } from 'node:stream';
import type {
  GameCompatibility,
  InstallJob,
  LaunchError,
  ProtonVersion,
  RunningGame
} from '../shared/types.js';
import type { InstallService } from './installs.js';
import type { GameConfigService } from './game-config.js';
import type { GameContentService } from './game-content.js';
import type { ProtonService } from './proton.js';
import { findXodusCli } from './xodus-backend.js';
import { detectGameCompatibility } from './game-compatibility.js';
import { parseLaunchOptions } from './launch-options.js';
import {
  XodusServiceManager,
  findXodusRuntime,
  installXodusGraphicsLibraries,
  installXodusRuntimeDlls,
  prepareXodusBuiltinOverlay,
  registerXodusPackage,
  type XodusRuntime,
  type XodusServiceEndpoint
} from './xodus-runtime.js';

interface ActiveLaunch {
  productId: string;
  title: string;
  proton: ProtonVersion;
  runtimeName: string;
  startedAt: string;
  child: ChildProcessByStdio<null, Readable, Readable>;
  logStream: fs.WriteStream;
  logPath: string;
  protonLogPath: string;
  tail: string;
  loggedBytes: number;
}

const QUICK_EXIT_MS = 12_000;
const XODUS_QUICK_EXIT_MS = 75_000;
const MAX_LAUNCH_LOG_BYTES = Math.min(
  64_000_000,
  Math.max(
    1_000_000,
    Number(process.env.LINUXBOX_MAX_LAUNCH_LOG_BYTES) || 1_000_000
  )
);

const LOG_TAIL_LIMIT = 24_000;

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function sanitizeGameLog(value: string): string {
  return value
    .split('\n')
    .filter(
      (line) =>
        !/eyJ[a-zA-Z0-9._-]{16,}|\bauthorization\s*[:=]|\brefresh.?token\s*[:=]|\bxodus_xsts(?:_playfab)?\s*[:=]|\bcookie\s*[:=]/i.test(
          line
        ) &&
        !/fixme:bcrypt:BCryptCreateHash ignoring object buffer/i.test(line) &&
        !/fixme:combase:(?:RoActivateInstance|RoGetActivationFactory)/i.test(
          line
        )
    )
    .join('\n')
    .slice(-LOG_TAIL_LIMIT);
}

function shellQuote(value: string): string {
  return `'${value.replace(/'/g, `'\\''`)}'`;
}

export function buildProtonWrapperScript(options: {
  gameDirectory: string;
  protonPath: string;
  launchOptions?: string;
}): string {
  const launchArgs = parseLaunchOptions(options.launchOptions ?? '')
    .map(shellQuote)
    .join(' ');
  return [
    '#!/bin/sh',
    `cd -- ${shellQuote(options.gameDirectory)} || exit 1`,
    `exec ${shellQuote(options.protonPath)} waitforexitandrun "$1"${
      launchArgs ? ` ${launchArgs}` : ''
    }`,
    ''
  ].join('\n');
}

export function buildXodusWrapperScript(options: {
  runtime: XodusRuntime;
  gameDirectory: string;
  compatData: string;
  service: XodusServiceEndpoint;
  steamRoot: string;
  overlay?: string;
  audioRuntimeDir?: string;
  cloudSaveSync?: boolean;
  launchOptions?: string;
  contentRoots?: string[];
  relatedProductIds?: string[];
  accountHash?: string;
  wineDebug?: string;
}): string {
  // xodus-cli overwrites XDG_RUNTIME_DIR for the game process. Keep the
  // private service socket absolute and explicit: the Standard runtime does
  // not fall back to XDG_RUNTIME_DIR and stalls on the splash with a
  // get_rps_tickets failure when the variable is missing.
  //
  // Cloud save sync is enabled by default. A game can opt out when the first
  // download would keep the title on the welcome screen; local cache is used.
  //
  // The service runs in a private XDG_RUNTIME_DIR, but PulseAudio/PipeWire and
  // the session bus live in the real user runtime. Point the game back there;
  // XODUS_SOCKET stays absolute so the service connection is unaffected.
  const audioEnv = options.audioRuntimeDir
    ? [
        `export XDG_RUNTIME_DIR=${shellQuote(options.audioRuntimeDir)}`,
        `export PULSE_SERVER=${shellQuote(
          `unix:${path.join(options.audioRuntimeDir, 'pulse', 'native')}`
        )}`,
        `export PIPEWIRE_RUNTIME_DIR=${shellQuote(options.audioRuntimeDir)}`
      ]
    : [];
  const wineDllPath = [
    options.overlay,
    options.runtime.libVkd3d,
    options.runtime.libWine
  ]
    .filter((value): value is string => Boolean(value))
    .join(path.delimiter);
  const wineDllOverrides = `dxgi=n;d3d11=n;d3d10core=n;d3d9=n;d3d12=n;d3d12core=n;winhttp=b;libnghttp2=n;d3d8=n${
    options.overlay ? ';xgameruntime=b' : ''
  }`;
  const launchArgs = parseLaunchOptions(options.launchOptions ?? '')
    .map(shellQuote)
    .join(' ');
  return [
    '#!/bin/sh',
    `export XODUS_SOCKET=${shellQuote(options.service.socketPath)}`,
    `export XODUS_BRIDGE_PORT=${shellQuote(
      String(options.service.bridgePort)
    )}`,
    `export XODUS_BRIDGE_KEY=${shellQuote(options.service.bridgeKey)}`,
    `export XODUS_SAVE_SYNC=${shellQuote(
      options.cloudSaveSync === false ? '0' : 'auto'
    )}`,
    ...(options.accountHash
      ? [
          `export XODUS_ACCOUNT_HASH=${shellQuote(options.accountHash)}`
        ]
      : ['unset XODUS_ACCOUNT_HASH']),
    `if [ -n "\${XODUS_ACCOUNT_HASH:-}" ]; then echo "Linuxbox: account identity present" >&2; else echo "Linuxbox: account identity missing" >&2; fi`,
    `if [ -n "\${XODUS_XSTS_PLAYFAB:-}" ]; then echo "Linuxbox: PlayFab ticket present" >&2; else echo "Linuxbox: PlayFab ticket missing" >&2; fi`,
    ...(options.contentRoots && options.contentRoots.length > 0
      ? [
          `export XODUS_CONTENT_ROOTS=${shellQuote(
            options.contentRoots.join(';')
          )}`
        ]
      : ['unset XODUS_CONTENT_ROOTS']),
    ...(options.relatedProductIds && options.relatedProductIds.length > 0
      ? [
          `export NEXUS_RELATED_PRODUCT_IDS=${shellQuote(
            options.relatedProductIds.join(',')
          )}`
        ]
      : ['unset NEXUS_RELATED_PRODUCT_IDS']),
    ...audioEnv,
    ...(options.wineDebug
      ? [`export WINEDEBUG=${shellQuote(options.wineDebug)}`]
      : []),
    `export WINEPREFIX=${shellQuote(
      path.join(options.compatData, 'pfx')
    )}`,
    "export WINEARCH='win64'",
    `export WINEDLLPATH=${shellQuote(wineDllPath)}`,
    `export LD_LIBRARY_PATH=${shellQuote(options.runtime.libDir)}`,
    `export PATH=${shellQuote(
      path.join(options.runtime.root, 'files', 'bin')
    )}:"$PATH"`,
    `export WINEDLLOVERRIDES=${shellQuote(wineDllOverrides)}`,
    "export WINE_LARGE_ADDRESS_AWARE='1'",
    `export STEAM_COMPAT_DATA_PATH=${shellQuote(options.compatData)}`,
    `export STEAM_COMPAT_CLIENT_INSTALL_PATH=${shellQuote(
      options.steamRoot
    )}`,
    `export STEAM_COMPAT_INSTALL_PATH=${shellQuote(
      options.gameDirectory
    )}`,
    `export VKD3D_SHADER_CACHE_PATH=${shellQuote(
      path.join(options.compatData, 'shadercache', 'vkd3d-proton')
    )}`,
    "export PYTHONDONTWRITEBYTECODE='1'",
    `cd -- ${shellQuote(options.gameDirectory)} || exit 1`,
    `${shellQuote(options.runtime.wine)} "$@"${
      launchArgs ? ` ${launchArgs}` : ''
    }`,
    'status=$?',
    `${shellQuote(options.runtime.wineserver)} -w`,
    'exit $status',
    ''
  ].join('\n');
}

function titleKey(value: string | undefined, fallback: string): string {
  const source = value ?? fallback;
  return (
    source
      .toLowerCase()
      .replace(/[^a-z0-9._-]/g, '')
      .slice(0, 80) || fallback.toLowerCase()
  );
}

/**
 * Resolve the durable Xodus compatibility-data directory. The optional
 * override is restricted to the existing compatdata root so a test cannot
 * redirect the runtime into an arbitrary directory.
 */
export function xodusCompatDataPath(options: {
  titleId?: string;
  productId: string;
  override?: string;
  home?: string;
}): string {
  const root = path.join(
    options.home ?? os.homedir(),
    '.local',
    'share',
    'xodus',
    'compatdata'
  );
  const fallback = path.join(
    root,
    `${titleKey(options.titleId, options.productId)}-xodus`
  );
  if (!options.override) {
    return fallback;
  }
  const resolved = path.resolve(options.override);
  if (resolved === root || !resolved.startsWith(`${root}${path.sep}`)) {
    throw new Error(
      'LINUXBOX_XODUS_COMPATDATA debe estar dentro de ~/.local/share/xodus/compatdata.'
    );
  }
  return resolved;
}

function steamAppId(titleId: string | undefined, productId: string): string {
  if (titleId && /^[0-9a-f]+$/i.test(titleId)) {
    try {
      return BigInt(`0x${titleId}`).toString();
    } catch {
      // Fall through to a stable hash.
    }
  }
  let hash = 2166136261;
  for (const char of productId) {
    hash ^= char.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return String(Math.abs(hash >>> 0));
}

export class GameLaunchService {
  private readonly active = new Map<string, ActiveLaunch>();
  private readonly errors = new Map<string, LaunchError>();
  private readonly stopping = new Set<string>();
  private readonly xodusService: XodusServiceManager;
  private readonly hostRuntimeDir?: string;

  constructor(
    private readonly options: {
      installs: InstallService;
      protons: ProtonService;
      gameConfig: GameConfigService;
      gameContent: GameContentService;
      userDataDir: string;
      getAccountHash?: () => string | undefined;
      onChange: () => void;
    }
  ) {
    const xdgRuntime =
      process.env.XDG_RUNTIME_DIR?.trim() ||
      (typeof process.getuid === 'function'
        ? `/run/user/${process.getuid()}`
        : '');
    this.hostRuntimeDir =
      xdgRuntime && path.isAbsolute(xdgRuntime) ? xdgRuntime : undefined;
    const debugService = process.env.LINUXBOX_XODUS_DEBUG === '1';
    this.xodusService = new XodusServiceManager(
      xdgRuntime && path.isAbsolute(xdgRuntime)
        ? path.join(xdgRuntime, 'linuxbox-launcher-xodus')
        : path.join(options.userDataDir, 'xodus-runtime'),
      {
        debug: debugService,
        logFile: debugService
          ? path.join(options.userDataDir, 'logs', 'xodus-service.log')
          : undefined
      }
    );
  }

  get running(): RunningGame[] {
    return [...this.active.values()].map((launch) => ({
      productId: launch.productId,
      title: launch.title,
      protonName: launch.runtimeName,
      startedAt: launch.startedAt
    }));
  }

  get launchErrors(): LaunchError[] {
    return [...this.errors.values()].sort((a, b) =>
      b.at.localeCompare(a.at)
    );
  }

  async launch(productId: string): Promise<RunningGame> {
    if (!/^[A-Z0-9]{12}$/.test(productId)) {
      throw new Error('El juego no es válido.');
    }
    const existing = this.active.get(productId);
    if (existing) {
      return {
        productId: existing.productId,
        title: existing.title,
        protonName: existing.runtimeName,
        startedAt: existing.startedAt
      };
    }

    const install = this.options.installs.current.find(
      (job) =>
        (job.kind ?? 'game') === 'game' &&
        job.productId === productId &&
        job.status === 'installed'
    );
    if (!install) {
      throw new Error(
        'Instala el juego antes de lanzarlo. La instalación debe estar completada.'
      );
    }

    const compatibility = await detectGameCompatibility(install.targetPath);
    if (compatibility.level === 'blocked') {
      throw new Error(
        compatibility.warnings[0] ??
          'Este juego no es compatible con la configuración actual de Proton.'
      );
    }
    if (!compatibility.executable) {
      throw new Error(
        'No se encontró el ejecutable del juego en la carpeta instalada.'
      );
    }

    const configured = this.options.gameConfig.get(productId)?.protonPath;
    const proton =
      this.options.protons.find(configured) ??
      this.options.protons.default();
    if (!proton) {
      throw new Error(
        'No hay ninguna versión de Proton en ~/.local/share/Steam/compatibilitytools.d.'
      );
    }

    const cli = await findXodusCli();
    if (!cli) {
      throw new Error(
        'No se encontró el backend de Xodus necesario para materializar el ejecutable del juego.'
      );
    }

    const useXodusRuntime = compatibility.requiresXodusRuntime;
    const runtimeName = useXodusRuntime
      ? 'Runtime Xodus (GDK)'
      : proton.name;

    let wrapper: string;
    let compatData: string;
    let xodusEndpoint: XodusServiceEndpoint | undefined;
    if (useXodusRuntime) {
      const prepared = await this.prepareXodusRuntime(
        productId,
        install,
        proton,
        compatibility
      );
      wrapper = prepared.wrapper;
      compatData = prepared.compatData;
      xodusEndpoint = prepared.service;
    } else {
      const launchOptions =
        this.options.gameConfig.get(productId)?.launchOptions;
      wrapper = await this.writeWrapper(
        productId,
        install.targetPath,
        proton.path,
        launchOptions
      );
      compatData = path.join(
        os.homedir(),
        '.local',
        'share',
        'xodus',
        'compatdata',
        titleKey(compatibility.titleId, productId)
      );
      await fsp.mkdir(compatData, { recursive: true });
    }

    const steamRoot = path.join(
      os.homedir(),
      '.local',
      'share',
      'Steam'
    );
    const steamCommon = path.join(steamRoot, 'steamapps', 'common');
    const appId = steamAppId(compatibility.titleId, productId);
    const protonLogDir = path.join(
      this.options.userDataDir,
      'logs',
      'proton'
    );
    await fsp.mkdir(protonLogDir, { recursive: true });
    const protonLogPath = path.join(protonLogDir, `steam-${appId}.log`);
    await fsp.rm(protonLogPath, { force: true }).catch(() => undefined);

    const env: NodeJS.ProcessEnv = {
      ...process.env,
      STEAM_COMPAT_CLIENT_INSTALL_PATH: steamRoot,
      STEAM_COMPAT_DATA_PATH: compatData,
      SteamAppId: appId,
      SteamGameId: appId,
      WINEDEBUG:
        process.env.LINUXBOX_WINEDEBUG?.trim() ||
        (useXodusRuntime ? 'err' : 'err+all,warn+all')
    };
    if (!useXodusRuntime) {
      env.PROTON_LOG = '1';
      env.PROTON_LOG_DIR = protonLogDir;
    }
    if (xodusEndpoint) {
      // xodus-cli resets XDG_RUNTIME_DIR for the game process, so the
      // absolute service socket must travel separately. Without it the
      // Standard runtime fails get_rps_tickets and exits after the splash.
      env.XDG_RUNTIME_DIR = xodusEndpoint.directory;
      env.XODUS_SOCKET = xodusEndpoint.socketPath;
      env.XODUS_BRIDGE_PORT = String(xodusEndpoint.bridgePort);
      env.XODUS_BRIDGE_KEY = xodusEndpoint.bridgeKey;
    }
    if (compatibility.eacRuntime) {
      env.PROTON_EAC_RUNTIME = path.join(
        steamCommon,
        'Proton EasyAntiCheat Runtime',
        'v2'
      );
    }
    if (compatibility.battlEyeRuntime) {
      env.PROTON_BATTLEYE_RUNTIME = path.join(
        steamCommon,
        'Proton BattlEye Runtime'
      );
    }

    const logDir = path.join(this.options.userDataDir, 'logs');
    await fsp.mkdir(logDir, { recursive: true });
    const logPath = path.join(logDir, `${productId}.log`);
    const logStream = fs.createWriteStream(logPath, {
      flags: 'w',
      mode: 0o600
    });
    logStream.write(
      `[${new Date().toISOString()}] ${install.title}\nRuntime: ${runtimeName}\nProton (DXVK/VKD3D): ${proton.name}\nExecutable: ${compatibility.executable}\n`
    );

    const child = spawn(
      cli,
      [
        'run',
        install.targetPath,
        wrapper,
        useXodusRuntime ? '--materialize-chain' : '--materialize-exe',
        '--exe',
        compatibility.executable
      ],
      {
        cwd: install.targetPath,
        env,
        detached: true,
        stdio: ['ignore', 'pipe', 'pipe']
      }
    );

    const launch: ActiveLaunch = {
      productId,
      title: install.title,
      proton,
      runtimeName,
      startedAt: new Date().toISOString(),
      child,
      logStream,
      logPath,
      protonLogPath,
      tail: '',
      loggedBytes: 0
    };
    const append = (chunk: Buffer): void => {
      const text = chunk.toString('utf8');
      const clean = sanitizeGameLog(text);
      if (clean) {
        launch.tail = `${launch.tail}${clean}`.slice(-LOG_TAIL_LIMIT);
        if (launch.loggedBytes < MAX_LAUNCH_LOG_BYTES) {
          launch.loggedBytes += Buffer.byteLength(clean);
          logStream.write(clean);
        }
      }
    };
    child.stdout.on('data', append);
    child.stderr.on('data', append);
    child.on('error', (error) => {
      append(Buffer.from(`\n${error.message}\n`));
    });
    child.on('close', (code, signal) => {
      void (async () => {
        const stopped = this.stopping.delete(productId);
        const diagnostic = useXodusRuntime
          ? this.readXodusDiagnostic(launch)
          : await this.readProtonDiagnostic(launch);
        if (diagnostic) {
          logStream.write(
            `\n--- Diagnóstico de ${
              useXodusRuntime ? 'Xodus' : 'Proton'
            } ---\n${diagnostic}\n`
          );
        }
        logStream.end();
        this.active.delete(productId);
        const elapsed = Date.now() - Date.parse(launch.startedAt);
        const fatalDiagnostic = Boolean(
          diagnostic &&
            /Windows App Runtime|Bootstrapper initialization failed|xgameruntime|package registration|page fault|Unhandled illegal instruction|HttpClient|xodus-service|libnghttp2/i.test(
              diagnostic
            )
        );
        const quickExit =
          elapsed < (useXodusRuntime ? XODUS_QUICK_EXIT_MS : QUICK_EXIT_MS);
        if (!stopped && (code !== 0 || signal || quickExit || fatalDiagnostic)) {
          const detail =
            diagnostic ||
            (useXodusRuntime
              ? 'El runtime GDK arrancó el juego pero se cerró antes de estabilizarse. Revisa el registro de lanzamiento.'
              : launch.tail.trim().split('\n').slice(-1)[0]) ||
            `El juego terminó con código ${code ?? signal}.`;
          this.errors.set(productId, {
            productId,
            title: install.title,
            message: detail,
            at: new Date().toISOString()
          });
        } else {
          this.errors.delete(productId);
        }
        this.options.onChange();
      })();
    });

    await delay(1500);
    if (child.exitCode !== null || child.signalCode !== null) {
      const detail = launch.tail.trim().split('\n').slice(-1)[0] ?? '';
      throw new Error(
        detail ||
          'El juego terminó inmediatamente. Revisa el registro de lanzamiento.'
      );
    }

    this.active.set(productId, launch);
    this.errors.delete(productId);
    await this.options.gameConfig.setLastPlayed(productId);
    this.options.onChange();
    return {
      productId,
      title: install.title,
      protonName: runtimeName,
      startedAt: launch.startedAt
    };
  }

  async stop(productId: string): Promise<void> {
    const launch = this.active.get(productId);
    if (!launch) {
      return;
    }
    this.stopping.add(productId);
    const pid = launch.child.pid;
    if (pid) {
      try {
        process.kill(-pid, 'SIGINT');
      } catch {
        try {
          launch.child.kill('SIGINT');
        } catch {
          // Already gone.
        }
      }
      const timer = setTimeout(() => {
        try {
          process.kill(-pid, 'SIGKILL');
        } catch {
          // Already gone.
        }
      }, 5000);
      timer.unref();
    }
  }

  async forget(productId: string): Promise<void> {
    this.errors.delete(productId);
    const wrapper = path.join(
      this.options.userDataDir,
      'wrappers',
      `${productId}.sh`
    );
    const xodusWrapper = path.join(
      this.options.userDataDir,
      'wrappers',
      `${productId}-xodus.sh`
    );
    const log = path.join(
      this.options.userDataDir,
      'logs',
      `${productId}.log`
    );
    await Promise.all([
      fsp.rm(wrapper, { force: true }),
      fsp.rm(xodusWrapper, { force: true }),
      fsp.rm(log, { force: true })
    ]).catch(() => undefined);
  }

  async getLog(productId: string): Promise<string> {
    if (!/^[A-Z0-9]{12}$/.test(productId)) {
      return '';
    }
    const file = path.join(
      this.options.userDataDir,
      'logs',
      `${productId}.log`
    );
    const content = await fsp.readFile(file, 'utf8').catch(() => '');
    return sanitizeGameLog(content);
  }

  dispose(): void {
    for (const launch of this.active.values()) {
      const pid = launch.child.pid;
      if (!pid) {
        continue;
      }
      try {
        process.kill(-pid, 'SIGTERM');
      } catch {
        try {
          launch.child.kill('SIGTERM');
        } catch {
          // Already gone.
        }
      }
    }
    this.active.clear();
    this.xodusService.dispose();
  }

  private async prepareXodusRuntime(
    productId: string,
    install: InstallJob,
    proton: ProtonVersion,
    compatibility: GameCompatibility
  ): Promise<{
    compatData: string;
    wrapper: string;
    service: XodusServiceEndpoint;
  }> {
    const runtime = await findXodusRuntime();
    if (!runtime) {
      throw new Error(
        'No se encontró el runtime de Xodus con xgameruntime.dll. Instala o actualiza el runtime de Xodus para lanzar juegos GDK.'
      );
    }
    if (!compatibility.packageFullName) {
      throw new Error(
        'No se pudo determinar la identidad del paquete MSIXVC del juego. El runtime GDK no puede registrarlo.'
      );
    }

    const container = path.join(
      install.targetPath,
      '.xodus-streaming.msixvc'
    );
    const containerStat = await fsp.stat(container).catch(() => null);
    if (!containerStat?.isFile()) {
      throw new Error(
        'Falta el contenedor MSIXVC de la instalación. Vuelve a instalar el juego para usar el runtime GDK.'
      );
    }

    const compatData = xodusCompatDataPath({
      titleId: compatibility.titleId,
      productId,
      override: process.env.LINUXBOX_XODUS_COMPATDATA
    });
    const winePrefix = path.join(compatData, 'pfx');
    await fsp.mkdir(compatData, { recursive: true });
    await fsp.mkdir(path.join(compatData, 'shadercache', 'vkd3d-proton'), {
      recursive: true
    });

    await registerXodusPackage({
      runtime,
      prefixRoot: compatData,
      winePrefix,
      packageFullName: compatibility.packageFullName,
      containerPath: container,
      gamePath: install.targetPath
    });
    await installXodusRuntimeDlls(runtime, winePrefix);
    await installXodusGraphicsLibraries(proton.directory, winePrefix);
    const overlay = await prepareXodusBuiltinOverlay(
      runtime,
      path.join(
        this.options.userDataDir,
        'xodus-runtime-overlay',
        productId
      )
    );
    const cloudSaveSync =
      this.options.gameConfig.get(productId)?.cloudSaveSync !== false;
    const launchOptions =
      this.options.gameConfig.get(productId)?.launchOptions;
    const content = await this.options.gameContent
      .launchContent(productId)
      .catch(() => ({ contentRoots: [], relatedProductIds: [] }));
    const accountHash = this.options.getAccountHash?.();
    const wineDebug = process.env.LINUXBOX_WINEDEBUG?.trim() || undefined;

    const service = await this.xodusService.ensure();
    const wrapper = await this.writeXodusWrapper({
      productId,
      gameDirectory: install.targetPath,
      runtime,
      compatData,
      service,
      overlay,
      audioRuntimeDir: this.hostRuntimeDir,
      cloudSaveSync,
      launchOptions,
      contentRoots: content.contentRoots,
      relatedProductIds: content.relatedProductIds,
      accountHash,
      wineDebug
    });

    return { compatData, wrapper, service };
  }

  private async writeXodusWrapper(options: {
    productId: string;
    gameDirectory: string;
    runtime: XodusRuntime;
    compatData: string;
    service: XodusServiceEndpoint;
    overlay?: string;
    audioRuntimeDir?: string;
    cloudSaveSync: boolean;
    launchOptions?: string;
    contentRoots?: string[];
    relatedProductIds?: string[];
    accountHash?: string;
    wineDebug?: string;
  }): Promise<string> {
    const wrapperDir = path.join(this.options.userDataDir, 'wrappers');
    await fsp.mkdir(wrapperDir, { recursive: true });
    const wrapper = path.join(
      wrapperDir,
      `${options.productId}-xodus.sh`
    );
    const content = buildXodusWrapperScript({
      runtime: options.runtime,
      gameDirectory: options.gameDirectory,
      compatData: options.compatData,
      service: options.service,
      steamRoot: path.join(os.homedir(), '.local', 'share', 'Steam'),
      overlay: options.overlay,
      audioRuntimeDir: options.audioRuntimeDir,
      cloudSaveSync: options.cloudSaveSync,
      launchOptions: options.launchOptions,
      contentRoots: options.contentRoots,
      relatedProductIds: options.relatedProductIds,
      accountHash: options.accountHash,
      wineDebug: options.wineDebug
    });
    await fsp.writeFile(wrapper, content, { mode: 0o700 });
    await fsp.chmod(wrapper, 0o700);
    return wrapper;
  }

  private readXodusDiagnostic(launch: ActiveLaunch): string | undefined {
    const tail = launch.tail;
    if (
      /xgameruntime\.dll.*not found|Failed to load module.*xgameruntime|Failed to load xgameruntime/i.test(
        tail
      )
    ) {
      return 'El runtime de Xodus no pudo cargar xgameruntime.dll. Revisa que el runtime instalado esté completo.';
    }
    if (
      /xodus-service request failed|Is xodus-service running/i.test(tail)
    ) {
      return 'xgameruntime.dll no pudo conectar con xodus-service. El servicio de Xodus no está disponible o falló al iniciar.';
    }
    if (
      /package registration failed|Nexus package registration hr=(?!0)/i.test(
        tail
      )
    ) {
      return 'El runtime de Xodus no pudo registrar el paquete MSIXVC del juego.';
    }
    if (/libnghttp2\.dll.*(?:not found|Failed to load)|Failed to load module L"libnghttp2/i.test(tail)) {
      return 'Falta libnghttp2.dll en el prefijo del runtime GDK. Linuxbox debería copiarla desde el runtime de Xodus.';
    }
    if (
      /HttpClient\.cpp::http_request_impl HTTP request failed/i.test(tail)
    ) {
      return 'El runtime GDK arrancó el juego, pero una petición de red interna falló (hr 0x8007007e). El juego se cerró antes de estabilizarse.';
    }
    return tail
      .split('\n')
      .map((line) => line.trim())
      .filter((line) =>
        /Unhandled exception|page fault|Unhandled illegal instruction/i.test(
          line
        )
      )
      .slice(-1)[0];
  }

  private async readProtonDiagnostic(
    launch: ActiveLaunch
  ): Promise<string | undefined> {
    let content = '';
    try {
      const stat = await fsp.stat(launch.protonLogPath);
      const length = Math.min(160_000, stat.size);
      const start = Math.max(0, stat.size - length);
      const handle = await fsp.open(launch.protonLogPath, 'r');
      try {
        const buffer = Buffer.alloc(length);
        await handle.read(buffer, 0, length, start);
        content = buffer.toString('utf8');
      } finally {
        await handle.close();
      }
    } catch {
      content = '';
    }
    if (!content) {
      return undefined;
    }
    const tail = content;
    const relevant = tail
      .split('\n')
      .filter((line) =>
        /Windows App Runtime|Bootstrapper initialization|err:eventlog|ERROR 0x|err:module|Unhandled exception|failed to start/i.test(
          line
        )
      )
      .slice(-8)
      .join('\n');
    const clean = sanitizeGameLog(relevant);
    if (
      /Windows App Runtime|Bootstrapper initialization failed/i.test(clean)
    ) {
      return 'Windows App Runtime 1.8 (MSIX) no está disponible en el prefijo de Proton. Este juego UWP/MSIX necesita ese runtime y no puede iniciarse con la configuración actual.';
    }
    return clean || undefined;
  }

  private async writeWrapper(
    productId: string,
    gameDirectory: string,
    protonPath: string,
    launchOptions?: string
  ): Promise<string> {
    const wrapperDir = path.join(this.options.userDataDir, 'wrappers');
    await fsp.mkdir(wrapperDir, { recursive: true });
    const wrapper = path.join(wrapperDir, `${productId}.sh`);
    const content = buildProtonWrapperScript({
      gameDirectory,
      protonPath,
      launchOptions
    });
    await fsp.writeFile(wrapper, content, { mode: 0o700 });
    await fsp.chmod(wrapper, 0o700);
    return wrapper;
  }
}

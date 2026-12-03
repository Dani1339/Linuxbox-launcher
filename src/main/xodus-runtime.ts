import { spawn, type ChildProcess } from 'node:child_process';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { constants } from 'node:fs';
import fs from 'node:fs/promises';
import net, { type Server, type Socket } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { findXodusCli } from './xodus-backend.js';

export interface XodusRuntime {
  /** Release directory containing files/. */
  root: string;
  wine: string;
  wineserver: string;
  libWine: string;
  libVkd3d: string;
  libDir: string;
  /**
   * Optional libWine source for an explicit mixed runtime. Normal selection
   * uses the Standard runtime's own xgameruntime; the TCP bridge removes the
   * AF_UNIX requirement that originally forced the CachyOS Wine mix.
   */
  gdkLibWine?: string;
}

export interface XodusServiceEndpoint {
  directory: string;
  socketPath: string;
  /** TCP loopback bridge used by the Windows runtime (avoids AF_UNIX). */
  bridgePort: number;
  bridgeKey: string;
}

export interface XodusBridge {
  port: number;
  key: string;
  stop(): Promise<void>;
}

/**
 * Service diagnostics may contain account or token material. Keep the fixed
 * failure text (for example "xsts authorization failed, status 400") while
 * dropping credential-looking lines. The sanitized log never leaves the main
 * process profile.
 */
export function sanitizeXodusServiceLogLine(
  value: string
): string | null {
  const line = value
    .replace(/\u001b\[[0-9;]*m/g, '')
    .trim();
  if (!line) {
    return null;
  }
  if (
    /eyJ[a-zA-Z0-9._-]{16,}|authorization\s*[:=]|bearer\s+[a-z0-9._-]{16,}|(?:access|refresh).?token\s*[:=]|cookie\s*[:=]|XODUS_XSTS_PLAYFAB\s*=|password\s*[:=]/i.test(
      line
    )
  ) {
    return null;
  }
  return line.slice(0, 2000);
}

interface RuntimeCurrent {
  buildId?: string;
}

const RUNTIME_VARIANTS = ['nexus', 'nexus-cachyos'];

function readRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

async function isExecutable(file: string): Promise<boolean> {
  try {
    const stat = await fs.stat(file);
    if (!stat.isFile()) {
      return false;
    }
    await fs.access(file, constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

async function inspectRuntime(root: string): Promise<XodusRuntime | null> {
  const files = path.join(root, 'files');
  const wine = path.join(files, 'bin', 'wine');
  const wineserver = path.join(files, 'bin', 'wineserver');
  const libWine = path.join(files, 'lib', 'wine');
  const libVkd3d = path.join(files, 'lib', 'vkd3d');
  const xgameruntime = path.join(
    libWine,
    'x86_64-windows',
    'xgameruntime.dll'
  );
  const libDir = [
    path.join(files, 'lib', 'x86_64-linux-gnu'),
    path.join(files, 'lib', 'i386-linux-gnu')
  ].join(path.delimiter);

  if (
    !(await isExecutable(wine)) ||
    !(await isExecutable(wineserver)) ||
    !(await fs
      .access(xgameruntime, constants.R_OK)
      .then(() => true)
      .catch(() => false))
  ) {
    return null;
  }

  return { root, wine, wineserver, libWine, libVkd3d, libDir };
}

async function latestRuntimeRelease(variantDir: string): Promise<string | null> {
  const releasesDir = path.join(variantDir, 'releases');
  const entries = await fs
    .readdir(releasesDir, { withFileTypes: true })
    .catch(() => []);
  const candidates: { path: string; mtime: number }[] = [];
  for (const entry of entries) {
    if (!entry.isDirectory()) {
      continue;
    }
    const release = path.join(releasesDir, entry.name);
    const stat = await fs.stat(release).catch(() => null);
    if (stat) {
      candidates.push({ path: release, mtime: stat.mtimeMs });
    }
  }
  candidates.sort((a, b) => b.mtime - a.mtime);
  return candidates[0]?.path ?? null;
}

async function findVariantRuntime(
  variantsRoot: string,
  variant: string
): Promise<XodusRuntime | null> {
  const variantDir = path.join(variantsRoot, variant);
  const current = await fs
    .readFile(path.join(variantDir, 'current.json'), 'utf8')
    .then((text) => readRecord(JSON.parse(text)) as RuntimeCurrent | null)
    .catch(() => null);
  const buildId =
    typeof current?.buildId === 'string' ? current.buildId : undefined;
  if (buildId) {
    const runtime = await inspectRuntime(
      path.join(variantDir, 'releases', buildId)
    );
    if (runtime) {
      return runtime;
    }
  }
  const latest = await latestRuntimeRelease(variantDir);
  if (latest) {
    return inspectRuntime(latest);
  }
  return null;
}

export async function findXodusRuntime(): Promise<XodusRuntime | null> {
  const override = process.env.LINUXBOX_XODUS_RUNTIME?.trim();
  if (override) {
    const runtime = await inspectRuntime(path.resolve(override));
    if (runtime) {
      return runtime;
    }
  }

  const variantsRoot = path.join(
    os.homedir(),
    '.local',
    'share',
    'xodus-nexus',
    'runtimes',
    'variants'
  );
  const found = new Map<string, XodusRuntime>();
  for (const variant of RUNTIME_VARIANTS) {
    const runtime = await findVariantRuntime(variantsRoot, variant);
    if (runtime) {
      found.set(variant, runtime);
    }
  }
  const standard = found.get('nexus');
  const cachyos = found.get('nexus-cachyos');
  // Standard is the Nexus default and now works through the TCP loopback
  // bridge; CachyOS remains a fallback. The bridge makes AF_UNIX optional.
  return standard ?? cachyos ?? null;
}

export async function findXodusService(): Promise<string | null> {
  const override = process.env.LINUXBOX_XODUS_SERVICE?.trim();
  if (override && (await isExecutable(override))) {
    return path.resolve(override);
  }

  const cli = await findXodusCli();
  if (cli) {
    const sibling = path.join(path.dirname(cli), 'xodus-service');
    if (await isExecutable(sibling)) {
      return sibling;
    }
  }

  for (const candidate of [
    path.join(os.homedir(), '.local', 'bin', 'xodus-service'),
    '/usr/local/bin/xodus-service',
    '/usr/bin/xodus-service'
  ]) {
    if (await isExecutable(candidate)) {
      return candidate;
    }
  }
  return null;
}

export function xodusRuntimeEnv(
  runtime: XodusRuntime,
  winePrefix: string
): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    WINEPREFIX: winePrefix,
    WINEARCH: 'win64',
    WINEDLLPATH: `${runtime.libVkd3d}${path.delimiter}${runtime.libWine}`,
    LD_LIBRARY_PATH: [
      runtime.libDir,
      process.env.LD_LIBRARY_PATH
    ]
      .filter(Boolean)
      .join(path.delimiter),
    PATH: [
      path.join(runtime.root, 'files', 'bin'),
      process.env.PATH
    ]
      .filter(Boolean)
      .join(path.delimiter),
    WINEDLLOVERRIDES:
      'dxgi=n;d3d11=n;d3d10core=n;d3d9=n;d3d12=n;d3d12core=n;winhttp=b;libnghttp2=n;d3d8=n',
    WINE_LARGE_ADDRESS_AWARE: '1'
  };
  return env;
}

function windowsPath(linuxPath: string): string {
  return `Z:${linuxPath.replace(/\//g, '\\')}`;
}

function regEscape(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

export interface PackageRegistration {
  packageFullName: string;
  containerPath: string;
  gamePath: string;
}

/** Build the .reg file Wine uses to expose an installed MSIXVC package. */
export function buildPackageRegistrationReg(
  registration: PackageRegistration
): string {
  return [
    'Windows Registry Editor Version 5.00',
    '',
    `[HKEY_CURRENT_USER\\Software\\Wine\\Appx\\RegisteredPackages\\${registration.packageFullName}]`,
    `"Container"="${regEscape(windowsPath(registration.containerPath))}"`,
    '"InstallationMode"=dword:00000000',
    '"Provider"="WineVerifiedXvd-v1"',
    '"Ready"=dword:00000001',
    `"Root"="${regEscape(windowsPath(registration.gamePath))}"`,
    ''
  ].join('\r\n');
}

function sanitizeRuntimeError(value: string): string {
  return value
    .split('\n')
    .map((line) => line.trim())
    .filter(
      (line) =>
        line.length > 0 &&
        !/eyJ[a-zA-Z0-9._-]+|authorization|refresh.?token|XODUS_XSTS|playfab/i.test(
          line
        )
    )
    .slice(-3)
    .join(' ')
    .slice(0, 800);
}

interface WineResult {
  code: number | null;
  signal: NodeJS.Signals | null;
  stderr: string;
}

function runWine(
  runtime: XodusRuntime,
  winePrefix: string,
  args: string[],
  timeoutMs = 30_000
): Promise<WineResult> {
  return new Promise((resolve) => {
    const child = spawn(runtime.wine, args, {
      env: xodusRuntimeEnv(runtime, winePrefix),
      stdio: ['ignore', 'ignore', 'pipe']
    });
    let stderr = '';
    let settled = false;
    const finish = (result: WineResult): void => {
      if (settled) {
        return;
      }
      settled = true;
      clearTimeout(timer);
      resolve(result);
    };
    child.stderr?.setEncoding('utf8');
    child.stderr?.on('data', (chunk: string) => {
      stderr = `${stderr}${chunk}`.slice(-6000);
    });
    child.on('error', (error) => {
      finish({ code: null, signal: null, stderr: error.message });
    });
    child.on('close', (code, signal) => {
      finish({ code, signal, stderr });
    });
    const timer = setTimeout(() => {
      child.kill('SIGKILL');
      finish({
        code: null,
        signal: 'SIGKILL',
        stderr: 'El registro del paquete agotó el tiempo de espera.'
      });
    }, timeoutMs);
  });
}

export async function registerXodusPackage(options: {
  runtime: XodusRuntime;
  prefixRoot: string;
  winePrefix: string;
  packageFullName: string;
  containerPath: string;
  gamePath: string;
}): Promise<void> {
  if (!/^[A-Za-z0-9._-]+$/.test(options.packageFullName)) {
    throw new Error(
      'No se pudo determinar el nombre del paquete MSIXVC del juego.'
    );
  }
  await fs.mkdir(options.prefixRoot, { recursive: true });
  await fs.mkdir(options.winePrefix, { recursive: true });
  const registry = path.join(options.winePrefix, 'system.reg');
  if (!(await fs.stat(registry).catch(() => null))?.isFile()) {
    const boot = await runWine(
      options.runtime,
      options.winePrefix,
      ['wineboot', '-u'],
      90_000
    );
    if (boot.code !== 0) {
      const detail = sanitizeRuntimeError(boot.stderr);
      throw new Error(
        `No se pudo inicializar el prefijo Standard de Xodus.${
          detail ? ` ${detail}` : ''
        }`
      );
    }
  }
  const file = path.join(
    options.prefixRoot,
    `.linuxbox-package-${process.pid}-${Date.now()}.reg`
  );
  await fs.writeFile(
    file,
    buildPackageRegistrationReg({
      packageFullName: options.packageFullName,
      containerPath: options.containerPath,
      gamePath: options.gamePath
    }),
    { mode: 0o600 }
  );
  try {
    const result = await runWine(
      options.runtime,
      options.winePrefix,
      ['reg', 'import', file]
    );
    if (result.code !== 0) {
      const detail = sanitizeRuntimeError(result.stderr);
      throw new Error(
        `No se pudo registrar el paquete del juego en el runtime de Xodus.${
          detail ? ` ${detail}` : ''
        }`
      );
    }
  } finally {
    await fs.rm(file, { force: true }).catch(() => undefined);
  }
}

async function copyDlls(source: string, target: string): Promise<number> {
  const entries = await fs
    .readdir(source, { withFileTypes: true })
    .catch(() => []);
  let copied = 0;
  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.toLowerCase().endsWith('.dll')) {
      continue;
    }
    const destination = path.join(target, entry.name);
    await fs.rm(destination, { force: true }).catch(() => undefined);
    await fs.copyFile(path.join(source, entry.name), destination);
    copied += 1;
  }
  return copied;
}

/**
 * Keep xgameruntime.dll in sync with the selected GDK runtime. Existing
 * prefixes may have been created by a different runtime release, and Wine
 * prefers the prefix copy over WINEDLLPATH for some loads.
 */
export async function installXodusRuntimeDlls(
  runtime: XodusRuntime,
  winePrefix: string
): Promise<void> {
  const sourceLibWine = runtime.gdkLibWine ?? runtime.libWine;
  const targets = [
    ['x86_64-windows', 'system32'],
    ['i386-windows', 'syswow64']
  ] as const;
  const runtimeDlls = ['xgameruntime.dll', 'libnghttp2.dll'] as const;
  for (const [arch, systemDir] of targets) {
    for (const name of runtimeDlls) {
      const source = path.join(sourceLibWine, arch, name);
      const stat = await fs.stat(source).catch(() => null);
      if (!stat?.isFile()) {
        if (name === 'xgameruntime.dll' && arch === 'x86_64-windows') {
          throw new Error(
            'El runtime GDK no contiene xgameruntime.dll para x86_64.'
          );
        }
        continue;
      }
      const target = path.join(
        winePrefix,
        'drive_c',
        'windows',
        systemDir,
        name
      );
      await fs.mkdir(path.dirname(target), { recursive: true });
      await fs.rm(target, { force: true }).catch(() => undefined);
      await fs.copyFile(source, target);
    }
  }
}

/**
 * Build a WINEDLLPATH overlay for an explicit mixed runtime. Normal launches
 * use the Standard runtime and the TCP bridge; this remains as an experimental
 * fallback for a CachyOS + Standard combination.
 */
export async function prepareXodusBuiltinOverlay(
  runtime: XodusRuntime,
  directory: string
): Promise<string | undefined> {
  if (!runtime.gdkLibWine) {
    return undefined;
  }
  const overlay = path.resolve(directory);
  await fs.rm(overlay, { recursive: true, force: true });
  const runtimeDlls = ['xgameruntime.dll', 'libnghttp2.dll'] as const;
  for (const arch of ['x86_64-windows', 'i386-windows'] as const) {
    const sourceDir = path.join(runtime.gdkLibWine, arch);
    const targetDir = path.join(overlay, arch);
    await fs.mkdir(targetDir, { recursive: true });
    for (const name of runtimeDlls) {
      const source = path.join(sourceDir, name);
      const stat = await fs.stat(source).catch(() => null);
      if (!stat?.isFile()) {
        if (arch === 'x86_64-windows' && name === 'xgameruntime.dll') {
          throw new Error(
            'El runtime Standard no contiene xgameruntime.dll para x86_64.'
          );
        }
        continue;
      }
      await fs.copyFile(source, path.join(targetDir, name));
    }
  }
  return overlay;
}

/**
 * The Xodus runtime only carries Wine's builtin D3D12. Its launch wrapper
 * forces native DXGI/D3D12, so copy the selected Proton's DXVK/VKD3D DLLs into
 * the prefix, matching what Proton does when it creates a prefix.
 */
export async function installXodusGraphicsLibraries(
  protonDirectory: string,
  winePrefix: string
): Promise<void> {
  const wineBases = [
    path.join(protonDirectory, 'files', 'lib', 'wine'),
    path.join(protonDirectory, 'files', 'lib64', 'wine')
  ];
  const system32 = path.join(winePrefix, 'drive_c', 'windows', 'system32');
  const syswow64 = path.join(winePrefix, 'drive_c', 'windows', 'syswow64');
  await fs.mkdir(system32, { recursive: true });

  let copied64 = 0;
  for (const base of wineBases) {
    for (const kind of ['dxvk', 'vkd3d-proton']) {
      copied64 += await copyDlls(
        path.join(base, kind, 'x86_64-windows'),
        system32
      );
    }
  }
  if (copied64 === 0) {
    throw new Error(
      'La versión de Proton seleccionada no incluye DXVK/VKD3D para el runtime de Xodus.'
    );
  }

  await fs.mkdir(syswow64, { recursive: true });
  for (const base of wineBases) {
    for (const kind of ['dxvk', 'vkd3d-proton']) {
      await copyDlls(path.join(base, kind, 'i386-windows'), syswow64);
    }
  }
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function canConnectSocket(
  socketPath: string,
  timeoutMs = 400
): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = net.createConnection(socketPath);
    let settled = false;
    const finish = (value: boolean): void => {
      if (settled) {
        return;
      }
      settled = true;
      clearTimeout(timer);
      socket.destroy();
      resolve(value);
    };
    socket.once('connect', () => finish(true));
    socket.once('error', () => finish(false));
    const timer = setTimeout(() => finish(false), timeoutMs);
  });
}

/**
 * Expose the private Unix service socket over an authenticated TCP loopback
 * bridge. The Windows runtime uses XODUS_BRIDGE_PORT/KEY, so it does not need
 * AF_UNIX support in its winsock implementation.
 */
export async function startXodusBridge(
  socketPath: string
): Promise<XodusBridge> {
  const key = randomBytes(32).toString('hex');
  const expected = Buffer.from(key, 'ascii');
  const clients = new Set<Socket>();
  let stopping = false;
  const server: Server = net.createServer((client) => {
    clients.add(client);
    client.once('close', () => clients.delete(client));
    client.setTimeout(10_000, () => client.destroy());
    let received = Buffer.alloc(0);
    const authenticate = (chunk: Buffer): void => {
      received = Buffer.concat([received, chunk]);
      if (received.length < expected.length) {
        return;
      }
      const supplied = received.subarray(0, expected.length);
      if (!timingSafeEqual(supplied, expected)) {
        client.destroy();
        return;
      }
      const remaining = received.subarray(expected.length);
      client.removeListener('data', authenticate);
      client.pause();
      client.setTimeout(0);
      const upstream = net.createConnection(socketPath);
      clients.add(upstream);
      upstream.once('close', () => clients.delete(upstream));
      upstream.once('error', () => client.destroy());
      client.once('error', () => upstream.destroy());
      upstream.once('connect', () => {
        if (remaining.length) {
          upstream.write(remaining);
        }
        client.pipe(upstream);
        upstream.pipe(client);
        client.resume();
      });
    };
    client.on('data', authenticate);
    client.on('error', () => client.destroy());
  });

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      server.removeListener('error', reject);
      resolve();
    });
  });
  const address = server.address();
  if (!address || typeof address === 'string') {
    server.close();
    throw new Error('No se pudo abrir el bridge TCP de Xodus.');
  }
  return {
    port: address.port,
    key,
    stop: async () => {
      if (stopping) {
        return;
      }
      stopping = true;
      for (const socket of clients) {
        socket.destroy();
      }
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  };
}

/**
 * Owns the private xodus-service process used by xgameruntime.dll. It uses a
 * Linuxbox-specific XDG_RUNTIME_DIR/socket so it never collides with Nexus.
 */
export interface XodusServiceLogOptions {
  debug?: boolean;
  logFile?: string;
}

export class XodusServiceManager {
  private child: ChildProcess | null = null;
  private bridge: XodusBridge | null = null;
  private startPromise: Promise<XodusServiceEndpoint> | null = null;
  private loggedBytes = 0;
  private serviceLogBroken = false;

  constructor(
    private readonly directory: string,
    private readonly logOptions: XodusServiceLogOptions = {}
  ) {}

  ensure(): Promise<XodusServiceEndpoint> {
    if (!this.startPromise) {
      this.startPromise = this.start().catch((error: unknown) => {
        this.startPromise = null;
        throw error;
      });
    }
    return this.startPromise;
  }

  private async endpointWithBridge(
    socketPath: string
  ): Promise<XodusServiceEndpoint> {
    const bridge = await startXodusBridge(socketPath);
    this.bridge = bridge;
    return {
      directory: this.directory,
      socketPath,
      bridgePort: bridge.port,
      bridgeKey: bridge.key
    };
  }

  private async start(): Promise<XodusServiceEndpoint> {
    await fs.mkdir(this.directory, { recursive: true, mode: 0o700 });
    await fs.chmod(this.directory, 0o700).catch(() => undefined);
    const socketPath = path.join(this.directory, 'xodus.sock');

    if (await canConnectSocket(socketPath)) {
      return this.endpointWithBridge(socketPath);
    }
    await fs.rm(socketPath, { force: true }).catch(() => undefined);

    const service = await findXodusService();
    if (!service) {
      throw new Error(
        'El runtime GDK necesita xodus-service y no se encontró junto al backend de Xodus.'
      );
    }

    const debug = this.logOptions.debug === true;
    if (debug && this.logOptions.logFile) {
      await fs.mkdir(path.dirname(this.logOptions.logFile), {
        recursive: true,
        mode: 0o700
      });
      await fs.writeFile(
        this.logOptions.logFile,
        `# Linuxbox xodus-service diagnostics\n# ${new Date().toISOString()}\n`,
        { mode: 0o600, flag: 'w' }
      );
    }

    const child = spawn(service, [], {
      env: {
        ...process.env,
        XDG_RUNTIME_DIR: this.directory,
        XODUS_LOG: debug ? 'debug' : 'warn',
        RUST_LOG: debug ? 'debug' : 'warn'
      },
      stdio: ['ignore', 'pipe', 'pipe']
    });
    this.child = child;
    for (const stream of [child.stdout, child.stderr]) {
      stream.setEncoding('utf8');
      let buffer = '';
      stream.on('data', (chunk: string) => {
        buffer += chunk;
        let newline = buffer.indexOf('\n');
        while (newline >= 0) {
          const line = buffer.slice(0, newline);
          buffer = buffer.slice(newline + 1);
          this.writeServiceLog(line);
          newline = buffer.indexOf('\n');
        }
        if (buffer.length > 8000) {
          this.writeServiceLog(buffer);
          buffer = '';
        }
      });
    }
    child.once('exit', () => {
      if (this.child === child) {
        this.child = null;
        this.startPromise = null;
        if (this.bridge) {
          const bridge = this.bridge;
          this.bridge = null;
          void bridge.stop().catch(() => undefined);
        }
      }
    });

    const deadline = Date.now() + 20_000;
    while (Date.now() < deadline) {
      if (child.exitCode !== null) {
        this.child = null;
        this.startPromise = null;
        throw new Error(
          `xodus-service terminó con código ${child.exitCode} al iniciar el runtime GDK.`
        );
      }
      if (await canConnectSocket(socketPath)) {
        return this.endpointWithBridge(socketPath);
      }
      await delay(150);
    }

    child.kill('SIGTERM');
    this.child = null;
    this.startPromise = null;
    throw new Error(
      'xodus-service no respondió. No se puede iniciar el runtime GDK.'
    );
  }

  private writeServiceLog(line: string): void {
    if (
      !this.logOptions.debug ||
      !this.logOptions.logFile ||
      this.serviceLogBroken
    ) {
      return;
    }
    const safe = sanitizeXodusServiceLogLine(line);
    if (!safe) {
      return;
    }
    const entry = `${new Date().toISOString()} ${safe}\n`;
    const bytes = Buffer.byteLength(entry);
    if (this.loggedBytes + bytes > 2_000_000) {
      this.serviceLogBroken = true;
      void fs
        .appendFile(this.logOptions.logFile, '[log truncated]\n', {
          mode: 0o600
        })
        .catch(() => undefined);
      return;
    }
    this.loggedBytes += bytes;
    void fs
      .appendFile(this.logOptions.logFile, entry, { mode: 0o600 })
      .catch(() => {
        this.serviceLogBroken = true;
      });
  }

  dispose(): void {
    if (this.bridge) {
      const bridge = this.bridge;
      this.bridge = null;
      void bridge.stop().catch(() => undefined);
    }
    if (this.child) {
      try {
        this.child.kill('SIGTERM');
      } catch {
        // Already gone.
      }
      this.child = null;
    }
    this.startPromise = null;
    void fs
      .rm(path.join(this.directory, 'xodus.sock'), { force: true })
      .catch(() => undefined);
  }
}

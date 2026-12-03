import {
  dialog,
  shell,
  type BrowserWindow,
  type OpenDialogOptions
} from 'electron';
import { constants } from 'node:fs';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import type {
  InstallJob,
  InstallOptions,
  InstallRequest,
  InstallStatus,
  InstallVolume,
  LibraryGame
} from '../shared/types.js';
import type { LibraryService } from './library.js';
import { readJson, writeJsonAtomic } from './persistence.js';
import {
  isBlockedInstallPath,
  isVirtualFilesystem,
  parseMounts,
  sanitizeFolderName,
  volumeForPath
} from './install-utils.js';
import {
  findXodusCli,
  startXodusStreaming,
  stopXodusStreaming,
  type XodusProgress,
  type XodusStreamingHandle
} from './xodus-backend.js';
import {
  CONTENT_MARKER_FILE,
  INSTALL_MARKER_FILE as MARKER_FILE,
  inspectContentTarget,
  inspectInstallTarget,
  type ContentMarker,
  type InstallMarker
} from './install-marker.js';
import {
  isManagedContentPath,
  validateAddonContent
} from './addon-content.js';
import { STORE_MARKET } from './store-market.js';

const INSTALL_STATUSES: InstallStatus[] = [
  'queued',
  'resolving',
  'downloading',
  'paused',
  'installing',
  'downloaded',
  'installed',
  'cancelled',
  'error'
];

const PROGRESS_INTERVAL_MS = 700;
const CONTENT_ID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface InstallCacheFile {
  version: 1;
  jobs: InstallJob[];
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function asString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

function isInstallJob(value: unknown): value is InstallJob {
  const job = asRecord(value);
  if (!job) {
    return false;
  }
  return Boolean(
    typeof job.id === 'string' &&
      typeof job.productId === 'string' &&
      /^[A-Z0-9]{12}$/.test(job.productId) &&
      typeof job.title === 'string' &&
      typeof job.targetPath === 'string' &&
      path.isAbsolute(job.targetPath) &&
      typeof job.status === 'string' &&
      INSTALL_STATUSES.includes(job.status as InstallStatus) &&
      (job.sizeBytes === undefined || typeof job.sizeBytes === 'number') &&
      (job.coverUrl === undefined || typeof job.coverUrl === 'string') &&
      (job.error === undefined || typeof job.error === 'string') &&
      (job.kind === undefined || job.kind === 'game' || job.kind === 'addon') &&
      (job.parentProductId === undefined ||
        (typeof job.parentProductId === 'string' &&
          /^[A-Z0-9]{12}$/.test(job.parentProductId))) &&
      (job.contentId === undefined || typeof job.contentId === 'string') &&
      (job.packageFormat === undefined ||
        typeof job.packageFormat === 'string') &&
      (job.packageFileName === undefined ||
        typeof job.packageFileName === 'string') &&
      (job.backend === undefined ||
        job.backend === 'xodus' ||
        job.backend === 'native') &&
      (job.phase === undefined || typeof job.phase === 'string') &&
      (job.totalBytes === undefined || typeof job.totalBytes === 'number') &&
      (job.downloadedBytes === undefined ||
        typeof job.downloadedBytes === 'number') &&
      (job.progress === undefined || typeof job.progress === 'number') &&
      (job.speedBytesPerSecond === undefined ||
        typeof job.speedBytesPerSecond === 'number') &&
      (job.licensePending === undefined ||
        typeof job.licensePending === 'boolean') &&
      (job.licenseError === undefined ||
        typeof job.licenseError === 'string') &&
      (job.queueClearedAt === undefined ||
        typeof job.queueClearedAt === 'string') &&
      typeof job.createdAt === 'string' &&
      typeof job.updatedAt === 'string'
  );
}

function volumeLabel(
  mountPoint: string,
  resolvedLabel: string | undefined,
  isHomeVolume: boolean
): string {
  if (isHomeVolume) {
    return 'Inicio';
  }
  if (mountPoint === '/') {
    return 'Sistema';
  }
  const base = path.basename(mountPoint) || mountPoint;
  const uuid =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (resolvedLabel && !uuid.test(resolvedLabel)) {
    return resolvedLabel;
  }
  if (uuid.test(base)) {
    return `Disco ${base.slice(0, 8)}`;
  }
  return resolvedLabel ?? base;
}

function formatBytes(value: number): string {
  if (!Number.isFinite(value) || value <= 0) {
    return '0 GB';
  }
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let size = value;
  let unit = 0;
  while (size >= 1000 && unit < units.length - 1) {
    size /= 1000;
    unit += 1;
  }
  return `${new Intl.NumberFormat('es-ES', {
    maximumFractionDigits: size >= 100 ? 0 : 1
  }).format(size)} ${units[unit]}`;
}

async function readLabels(): Promise<Map<string, string>> {
  const labels = new Map<string, string>();
  const directory = '/dev/disk/by-label';
  try {
    const names = await fs.readdir(directory);
    for (const name of names) {
      try {
        const target = await fs.readlink(path.join(directory, name));
        const resolved = path.resolve(directory, target);
        labels.set(resolved, name.replace(/\\x20/g, ' '));
      } catch {
        // Ignore unreadable label links.
      }
    }
  } catch {
    // /dev/disk/by-label is optional.
  }
  return labels;
}

async function readLabelsForDevice(
  device: string,
  labels: Map<string, string>
): Promise<string | undefined> {
  const direct = labels.get(device);
  if (direct) {
    return direct;
  }
  try {
    return labels.get(await fs.realpath(device));
  } catch {
    return undefined;
  }
}

function phaseStatus(
  phase: string,
  current: InstallStatus
): InstallStatus {
  if (phase === 'downloading') {
    return 'downloading';
  }
  if (
    phase === 'extracting' ||
    phase === 'installing' ||
    phase === 'finalizing' ||
    phase === 'verifying' ||
    phase === 'complete'
  ) {
    return 'installing';
  }
  if (phase === 'initializing' || phase === 'metadata') {
    return current === 'queued' ? 'resolving' : current;
  }
  return current;
}

export class InstallService {
  private jobs: InstallJob[] = [];
  private loaded = false;
  private persistQueue: Promise<void> = Promise.resolve();
  private readonly activeXodus = new Map<string, XodusStreamingHandle>();
  private readonly progressThrottle = new Map<string, number>();

  constructor(
    private readonly options: {
      file: string;
      library: LibraryService;
      getParentWindow: () => BrowserWindow | null;
      onChange: () => void;
    }
  ) {}

  get current(): InstallJob[] {
    return this.jobs;
  }

  async init(): Promise<void> {
    if (this.loaded) {
      return;
    }
    this.loaded = true;
    const cached = await readJson<InstallCacheFile>(this.options.file);
    if (!cached || cached.version !== 1 || !Array.isArray(cached.jobs)) {
      return;
    }
    const now = new Date().toISOString();
    let changed = false;
    this.jobs = this.sortJobs(
      cached.jobs.filter(isInstallJob).map((job) => {
        if (
          job.status === 'queued' ||
          job.status === 'resolving' ||
          job.status === 'downloading' ||
          job.status === 'installing'
        ) {
          changed = true;
          return {
            ...job,
            status: 'paused',
            speedBytesPerSecond: 0,
            updatedAt: now
          };
        }
        return job;
      })
    );
    if (changed) {
      await this.persist().catch(() => undefined);
    }
  }

  dispose(): void {
    for (const handle of this.activeXodus.values()) {
      stopXodusStreaming(handle);
    }
    this.activeXodus.clear();
  }

  async getOptions(productId?: string): Promise<InstallOptions> {
    const game = this.findGame(productId);
    const folderName = sanitizeFolderName(game?.title ?? 'Juego');
    const homePath = os.homedir();
    const defaultPath = path.join(
      homePath,
      'Games',
      'Linuxbox',
      folderName
    );
    const volumes = await this.listVolumes();
    const homeVolume = volumeForPath(volumes, homePath);
    volumes.sort((a, b) => {
      if (a.id === homeVolume?.id && b.id !== homeVolume?.id) {
        return -1;
      }
      if (b.id === homeVolume?.id && a.id !== homeVolume?.id) {
        return 1;
      }
      if (a.writable !== b.writable) {
        return a.writable ? -1 : 1;
      }
      return b.freeBytes - a.freeBytes;
    });

    return { volumes, homePath, defaultPath, folderName };
  }

  async listVolumes(): Promise<InstallVolume[]> {
    let mounts: string;
    try {
      mounts = await fs.readFile('/proc/self/mounts', 'utf8');
    } catch {
      return [];
    }

    const entries = parseMounts(mounts);
    const labels = await readLabels();
    const homePath = os.homedir();
    const homeMount = entries
      .filter(
        (entry) =>
          entry.mountPoint === homePath ||
          homePath.startsWith(
            entry.mountPoint === '/' ? '/' : `${entry.mountPoint}/`
          )
      )
      .sort((a, b) => b.mountPoint.length - a.mountPoint.length)[0];
    const volumes: InstallVolume[] = [];
    const seen = new Set<string>();

    for (const entry of entries) {
      if (!path.isAbsolute(entry.mountPoint)) {
        continue;
      }
      if (seen.has(entry.mountPoint)) {
        continue;
      }
      seen.add(entry.mountPoint);
      if (isVirtualFilesystem(entry.fsType)) {
        continue;
      }

      let stats;
      try {
        stats = await fs.statfs(entry.mountPoint);
      } catch {
        continue;
      }
      const blockSize = Number(stats.bsize);
      const totalBytes = Number(stats.blocks) * blockSize;
      const freeBytes = Number(stats.bavail) * blockSize;
      if (!Number.isFinite(totalBytes) || totalBytes <= 0) {
        continue;
      }

      const isHomeVolume = homeMount?.mountPoint === entry.mountPoint;
      let writable = false;
      try {
        // /home itself is usually owned by root even when the user's home
        // directory is writable. Probe the home directory instead.
        await fs.access(
          isHomeVolume ? homePath : entry.mountPoint,
          constants.W_OK
        );
        writable = true;
      } catch {
        // A non-writable volume is still shown, but disabled in the UI.
      }

      const label = volumeLabel(
        entry.mountPoint,
        await readLabelsForDevice(entry.device, labels),
        isHomeVolume
      );

      volumes.push({
        id: entry.mountPoint,
        label,
        mountPoint: entry.mountPoint,
        totalBytes,
        freeBytes: Math.max(0, freeBytes),
        writable
      });
    }

    return volumes;
  }

  async chooseFolder(defaultPath: string): Promise<string | null> {
    const parent = this.options.getParentWindow();
    const options: OpenDialogOptions = {
      title: 'Seleccionar carpeta de instalación',
      buttonLabel: 'Seleccionar carpeta',
      defaultPath:
        typeof defaultPath === 'string' && path.isAbsolute(defaultPath)
          ? defaultPath
          : os.homedir(),
      properties: ['openDirectory', 'createDirectory']
    };
    const result = parent
      ? await dialog.showOpenDialog(parent, options)
      : await dialog.showOpenDialog(options);
    if (result.canceled || result.filePaths.length === 0) {
      return null;
    }
    return result.filePaths[0];
  }

  async start(request: InstallRequest): Promise<InstallJob> {
    if (!request || typeof request !== 'object') {
      throw new Error('La solicitud de instalación no es válida.');
    }
    const rawProductId = asString(request.productId)?.toUpperCase();
    if (!rawProductId || !/^[A-Z0-9]{12}$/.test(rawProductId)) {
      throw new Error('El juego no es válido.');
    }
    const game = this.findGame(rawProductId);
    if (!game) {
      throw new Error(
        'Ese juego no aparece en tu biblioteca de Microsoft Store. Actualiza la biblioteca e inténtalo de nuevo.'
      );
    }
    if (game.installable === false) {
      throw new Error(
        game.unsupportedReason ??
          'Este juego no es compatible con el instalador actual.'
      );
    }
    if (!game.contentId) {
      throw new Error(
        'La biblioteca no tiene el identificador del paquete de PC. Actualiza la biblioteca e inténtalo de nuevo.'
      );
    }

    const rawPath = asString(request.targetPath);
    if (!rawPath || rawPath.length > 4096 || !path.isAbsolute(rawPath)) {
      throw new Error('La carpeta de instalación no es válida.');
    }
    const targetPath = path.resolve(rawPath);
    if (isBlockedInstallPath(targetPath, os.homedir())) {
      throw new Error(
        'Esa carpeta es una ubicación del sistema. Elige una carpeta dentro de tus discos de datos.'
      );
    }

    const existing = this.jobs.find(
      (job) =>
        job.productId === game.productId &&
        job.status !== 'cancelled' &&
        job.status !== 'error'
    );
    if (existing) {
      return existing;
    }

    const cliPath = await findXodusCli();
    if (!cliPath) {
      throw new Error(
        'No se encontró el backend de Xodus. Linuxbox usa temporalmente xodus-cli para la licencia y la extracción. Define LINUXBOX_XODUS_CLI o instala el backend.'
      );
    }

    const stats = await fs.stat(targetPath).catch(() => null);
    if (stats && !stats.isDirectory()) {
      throw new Error('La ruta elegida ya existe y no es una carpeta.');
    }
    if (stats) {
      const entries = await fs.readdir(targetPath);
      if (entries.length > 0) {
        const marker = await readJson<InstallMarker>(
          path.join(targetPath, MARKER_FILE)
        );
        if (!marker || marker.productId !== game.productId) {
          throw new Error(
            'La carpeta no está vacía. Elige una carpeta nueva o una instalación de Linuxbox de este mismo juego.'
          );
        }
      }
    }

    const volume = volumeForPath(await this.listVolumes(), targetPath);
    if (!volume) {
      throw new Error(
        'La carpeta debe estar dentro de un disco montado y disponible.'
      );
    }
    if (!volume.writable) {
      throw new Error('No tienes permisos de escritura en ese disco.');
    }
    if (game.sizeBytes && volume.freeBytes < game.sizeBytes) {
      throw new Error(
        `No hay espacio suficiente: necesitas ${formatBytes(
          game.sizeBytes
        )} y quedan ${formatBytes(volume.freeBytes)} libres.`
      );
    }

    await fs.mkdir(targetPath, { recursive: true });
    const now = new Date().toISOString();
    const markerPath = path.join(targetPath, MARKER_FILE);
    const marker = await readJson<InstallMarker>(markerPath);
    if (!marker || marker.productId !== game.productId) {
      await writeJsonAtomic(
        markerPath,
        {
          version: 1,
          app: 'linuxbox-launcher',
          productId: game.productId,
          title: game.title,
          createdAt: now,
          backend: 'xodus'
        } satisfies InstallMarker,
        0o600
      );
    }

    const job: InstallJob = {
      id: randomUUID(),
      productId: game.productId,
      kind: 'game',
      title: game.title,
      coverUrl: game.coverUrl,
      targetPath,
      sizeBytes: game.sizeBytes,
      contentId: game.contentId,
      packageFormat: game.packageFormat,
      backend: 'xodus',
      status: 'queued',
      progress: 0,
      downloadedBytes: 0,
      licensePending: false,
      createdAt: now,
      updatedAt: now
    };
    this.jobs = this.sortJobs([
      job,
      ...this.jobs.filter(
        (candidate) =>
          !(
            candidate.productId === game.productId &&
            (candidate.status === 'cancelled' ||
              candidate.status === 'error')
          )
      )
    ]);
    await this.persist();
    this.options.onChange();
    void this.begin(job.id);
    return job;
  }

  async startContent(input: {
    baseProductId: string;
    addonProductId: string;
    title: string;
    contentId: string;
    packageFormat?: string;
    sizeBytes?: number;
    targetPath: string;
    coverUrl?: string;
  }): Promise<InstallJob> {
    if (
      !/^[A-Z0-9]{12}$/.test(input.baseProductId) ||
      !/^[A-Z0-9]{12}$/.test(input.addonProductId) ||
      input.baseProductId === input.addonProductId
    ) {
      throw new Error('El complemento no es válido.');
    }
    if (!CONTENT_ID.test(input.contentId)) {
      throw new Error(
        'Microsoft Store no devolvió un paquete válido para el complemento.'
      );
    }
    if (
      typeof input.title !== 'string' ||
      !input.title.trim() ||
      input.title.length > 300
    ) {
      throw new Error('El nombre del complemento no es válido.');
    }
    const targetPath = path.resolve(input.targetPath);
    if (
      !path.isAbsolute(input.targetPath) ||
      !isManagedContentPath(
        targetPath,
        input.baseProductId,
        input.addonProductId
      )
    ) {
      throw new Error('La carpeta del complemento no es válida.');
    }
    if (isBlockedInstallPath(targetPath, os.homedir())) {
      throw new Error(
        'La carpeta del complemento está en una ubicación del sistema.'
      );
    }

    const baseGame = this.jobs.find(
      (job) =>
        job.productId === input.baseProductId &&
        (job.kind ?? 'game') === 'game' &&
        job.status === 'installed'
    );
    if (!baseGame) {
      throw new Error('Instala el juego base antes de añadir complementos.');
    }
    const basePath = path.resolve(baseGame.targetPath);
    if (
      targetPath === basePath ||
      targetPath.startsWith(`${basePath}${path.sep}`) ||
      basePath.startsWith(`${targetPath}${path.sep}`)
    ) {
      throw new Error(
        'La carpeta del complemento no puede solaparse con el juego base.'
      );
    }

    const previous = this.jobs
      .filter(
        (job) =>
          job.kind === 'addon' &&
          job.parentProductId === input.baseProductId &&
          job.productId === input.addonProductId
      )
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];

    if (
      previous &&
      (previous.status === 'queued' ||
        previous.status === 'resolving' ||
        previous.status === 'downloading' ||
        previous.status === 'paused' ||
        previous.status === 'installing')
    ) {
      return previous;
    }

    const stats = await fs.stat(targetPath).catch(() => null);
    if (stats && !stats.isDirectory()) {
      throw new Error(
        'La ruta del complemento ya existe y no es una carpeta.'
      );
    }
    if (stats) {
      const entries = await fs.readdir(targetPath);
      if (entries.length > 0 && !previous) {
        const marker = await readJson<ContentMarker>(
          path.join(targetPath, CONTENT_MARKER_FILE)
        );
        if (
          !marker ||
          marker.version !== 1 ||
          marker.app !== 'linuxbox-launcher' ||
          marker.kind !== 'addon' ||
          marker.productId !== input.addonProductId ||
          marker.parentProductId !== input.baseProductId
        ) {
          throw new Error(
            'La carpeta del complemento no está vacía y no pertenece a Linuxbox. Elige otra instalación o bórrala manualmente.'
          );
        }
      }
    }

    if (input.sizeBytes && input.sizeBytes > 0) {
      const volume = volumeForPath(
        await this.listVolumes(),
        targetPath
      );
      if (volume && volume.freeBytes < input.sizeBytes) {
        throw new Error(
          `No hay espacio suficiente: necesitas ${formatBytes(
            input.sizeBytes
          )} y quedan ${formatBytes(volume.freeBytes)} libres.`
        );
      }
    }

    await fs.mkdir(targetPath, { recursive: true, mode: 0o700 });
    const now = new Date().toISOString();
    if (previous) {
      this.updateJob(
        previous.id,
        {
          title: input.title.trim(),
          coverUrl: input.coverUrl,
          targetPath,
          sizeBytes: input.sizeBytes,
          contentId: input.contentId,
          packageFormat: input.packageFormat,
          kind: 'addon',
          parentProductId: input.baseProductId,
          backend: 'xodus',
          status: 'queued',
          error: undefined,
          phase: undefined,
          progress: 0,
          downloadedBytes: 0,
          totalBytes: undefined,
          speedBytesPerSecond: 0,
          licensePending: false,
          licenseError: undefined
        },
        false
      );
      await this.persist();
      this.options.onChange();
      void this.begin(previous.id);
      return this.findJob(previous.id)!;
    }

    const job: InstallJob = {
      id: randomUUID(),
      productId: input.addonProductId,
      parentProductId: input.baseProductId,
      kind: 'addon',
      title: input.title.trim(),
      coverUrl: input.coverUrl,
      targetPath,
      sizeBytes: input.sizeBytes,
      contentId: input.contentId,
      packageFormat: input.packageFormat,
      backend: 'xodus',
      status: 'queued',
      progress: 0,
      downloadedBytes: 0,
      licensePending: false,
      createdAt: now,
      updatedAt: now
    };
    this.jobs = this.sortJobs([
      job,
      ...this.jobs.filter(
        (candidate) =>
          !(
            candidate.kind === 'addon' &&
            candidate.parentProductId === input.baseProductId &&
            candidate.productId === input.addonProductId &&
            (candidate.status === 'cancelled' ||
              candidate.status === 'error')
          )
      )
    ]);
    await this.persist();
    this.options.onChange();
    void this.begin(job.id);
    return job;
  }

  async pause(jobId: string): Promise<InstallJob[]> {
    const job = this.findJob(jobId);
    if (!job) {
      return this.jobs;
    }
    if (
      job.status !== 'queued' &&
      job.status !== 'resolving' &&
      job.status !== 'downloading' &&
      job.status !== 'installing'
    ) {
      throw new Error('Esta instalación no se puede pausar.');
    }
    this.updateJob(
      jobId,
      { status: 'paused', speedBytesPerSecond: 0 },
      false
    );
    const handle = this.activeXodus.get(jobId);
    if (handle) {
      stopXodusStreaming(handle);
    }
    await this.persist();
    this.options.onChange();
    return this.jobs;
  }

  async resume(jobId: string): Promise<InstallJob[]> {
    const job = this.findJob(jobId);
    if (!job) {
      return this.jobs;
    }
    if (job.status !== 'paused' && job.status !== 'error') {
      throw new Error('Esta instalación no se puede reanudar.');
    }
    this.updateJob(
      jobId,
      {
        status: 'queued',
        error: undefined,
        phase: undefined,
        progress: 0,
        downloadedBytes: 0,
        speedBytesPerSecond: 0
      },
      false
    );
    await this.persist();
    this.options.onChange();
    void this.begin(jobId);
    return this.jobs;
  }

  async cancel(jobId: string): Promise<InstallJob[]> {
    if (typeof jobId !== 'string' || jobId.length > 128) {
      throw new Error('La descarga no es válida.');
    }
    const job = this.findJob(jobId);
    if (!job) {
      return this.jobs;
    }
    if (
      job.status === 'downloaded' ||
      job.status === 'installed'
    ) {
      throw new Error(
        'La instalación ya terminó. Si quieres eliminarla, borra su carpeta desde el administrador de archivos.'
      );
    }

    this.updateJob(
      jobId,
      { status: 'cancelled', speedBytesPerSecond: 0 },
      false
    );
    const handle = this.activeXodus.get(jobId);
    if (handle) {
      stopXodusStreaming(handle);
      await Promise.race([
        handle.completion,
        new Promise<void>((resolve) => setTimeout(resolve, 3000))
      ]);
    }
    if (
      job.kind === 'addon' &&
      (!job.parentProductId ||
        !isManagedContentPath(
          job.targetPath,
          job.parentProductId,
          job.productId
        ))
    ) {
      throw new Error(
        'La ruta registrada del complemento no es una carpeta administrada de Linuxbox.'
      );
    }
    await fs.rm(job.targetPath, { recursive: true, force: true }).catch(
      () => undefined
    );
    await this.persist();
    this.options.onChange();
    return this.jobs;
  }

  /** Hide completed jobs from the Downloads page without removing the install
   * record used by Library, Proton settings and uninstallation. */
  async clearCompleted(): Promise<InstallJob[]> {
    const now = new Date().toISOString();
    let changed = false;
    this.jobs = this.jobs.map((job) => {
      if (
        job.queueClearedAt ||
        (job.status !== 'installed' && job.status !== 'downloaded')
      ) {
        return job;
      }
      changed = true;
      return {
        ...job,
        queueClearedAt: now,
        updatedAt: now
      };
    });
    if (changed) {
      await this.persist();
      this.options.onChange();
    }
    return this.jobs;
  }

  async uninstall(jobId: string): Promise<InstallJob[]> {
    if (typeof jobId !== 'string' || jobId.length > 128) {
      throw new Error('La instalación no es válida.');
    }
    const job = this.findJob(jobId);
    if (!job) {
      throw new Error('La instalación ya no existe.');
    }
    if (job.status !== 'installed') {
      throw new Error('Solo se pueden desinstalar juegos que estén instalados.');
    }

    const targetPath = path.resolve(job.targetPath);
    if (isBlockedInstallPath(targetPath, os.homedir())) {
      throw new Error(
        'La ruta registrada no es una ubicación segura para desinstalar.'
      );
    }

    if (job.kind === 'addon') {
      if (
        !job.parentProductId ||
        !isManagedContentPath(
          targetPath,
          job.parentProductId,
          job.productId
        )
      ) {
        throw new Error(
          'La ruta registrada del complemento no es una carpeta administrada de Linuxbox.'
        );
      }
    }
    const state =
      job.kind === 'addon'
        ? await inspectContentTarget(
            targetPath,
            job.productId,
            job.parentProductId
          )
        : await inspectInstallTarget(targetPath, job.productId);
    if (state === 'verified') {
      await fs.rm(targetPath, {
        recursive: true,
        force: false,
        maxRetries: 2,
        retryDelay: 120
      });
      if (job.kind === 'addon') {
        await fs
          .rmdir(path.dirname(targetPath))
          .catch(() => undefined);
      }
    }

    this.jobs = this.jobs.filter((candidate) => candidate.id !== jobId);
    await this.persist();
    this.options.onChange();
    return this.jobs;
  }

  async openFolder(jobId: string): Promise<boolean> {
    if (typeof jobId !== 'string' || jobId.length > 128) {
      return false;
    }
    const job = this.findJob(jobId);
    if (!job) {
      return false;
    }
    try {
      await fs.access(job.targetPath);
    } catch {
      return false;
    }
    const error = await shell.openPath(job.targetPath);
    return error === '';
  }

  private async begin(jobId: string): Promise<void> {
    const job = this.findJob(jobId);
    if (!job || job.status !== 'queued') {
      return;
    }

    const isAddon = job.kind === 'addon';
    let sourceContentId: string;
    let baseGamePath: string | undefined;
    if (isAddon) {
      if (!job.parentProductId || !job.contentId) {
        await this.fail(
          jobId,
          'El complemento no tiene un juego base o paquete válido.'
        );
        return;
      }
      if (
        !isManagedContentPath(
          job.targetPath,
          job.parentProductId,
          job.productId
        )
      ) {
        await this.fail(
          jobId,
          'La carpeta del complemento no es una ruta administrada de Linuxbox.'
        );
        return;
      }
      const baseGame = this.jobs.find(
        (candidate) =>
          candidate.productId === job.parentProductId &&
          (candidate.kind ?? 'game') === 'game' &&
          candidate.status === 'installed'
      );
      if (!baseGame) {
        await this.fail(
          jobId,
          'El juego base ya no está instalado. Instálalo antes de descargar el complemento.'
        );
        return;
      }
      sourceContentId = job.contentId;
      baseGamePath = baseGame.targetPath;
    } else {
      const game = this.findGame(job.productId);
      if (!game || !game.contentId) {
        await this.fail(
          jobId,
          'El juego ya no está en tu biblioteca o no tiene paquete de PC.'
        );
        return;
      }
      sourceContentId = game.contentId;
    }

    const cliPath = await findXodusCli();
    if (!cliPath) {
      await this.fail(
        jobId,
        'No se encontró el backend de Xodus. Define LINUXBOX_XODUS_CLI o instala el backend.'
      );
      return;
    }

    const current = this.findJob(jobId);
    if (!current || current.status !== 'queued') {
      return;
    }

    this.updateJob(
      jobId,
      {
        status: 'resolving',
        backend: 'xodus',
        phase: 'initializing',
        error: undefined,
        licensePending: false,
        licenseError: undefined,
        progress: 0,
        downloadedBytes: 0,
        speedBytesPerSecond: 0
      },
      true
    );
    this.options.onChange();

    const handle = startXodusStreaming({
      cliPath,
      contentId: sourceContentId,
      market: isAddon ? STORE_MARKET : undefined,
      destination: job.targetPath,
      onProgress: (progress) => this.handleProgress(jobId, progress)
    });
    this.activeXodus.set(jobId, handle);
    const result = await handle.completion;
    this.activeXodus.delete(jobId);

    const latest = this.findJob(jobId);
    if (
      !latest ||
      latest.status === 'cancelled' ||
      latest.status === 'paused'
    ) {
      return;
    }

    if (result.code === 0) {
      const installedAt = new Date().toISOString();
      if (isAddon) {
        try {
          await validateAddonContent(
            job.targetPath,
            job.productId,
            baseGamePath!
          );
          await this.writeContentMarker(job, installedAt);
        } catch (reason) {
          await this.fail(
            jobId,
            `El complemento se descargó pero no se pudo validar: ${
              reason instanceof Error ? reason.message : 'error desconocido.'
            }`
          );
          return;
        }
      } else {
        await this.writeInstalledMarker(job, installedAt);
      }
      this.updateJob(
        jobId,
        {
          status: 'installed',
          phase: 'complete',
          progress: 100,
          speedBytesPerSecond: 0,
          licensePending: false,
          licenseError: undefined,
          error: undefined
        },
        false
      );
      await this.persist();
      this.options.onChange();
      return;
    }

    const detail = result.stderr
      ? ` ${result.stderr.split('\n').slice(-1)[0]}`
      : '';
    await this.fail(
      jobId,
      `El backend de Xodus terminó con ${
        result.signal ? `la señal ${result.signal}` : `código ${result.code}`
      }.${detail}`
    );
  }

  private handleProgress(jobId: string, progress: XodusProgress): void {
    const job = this.findJob(jobId);
    if (
      !job ||
      job.status === 'cancelled' ||
      job.status === 'paused' ||
      job.status === 'installed'
    ) {
      return;
    }

    const status = phaseStatus(progress.phase, job.status);
    const total =
      progress.totalBytes ?? job.totalBytes ?? job.sizeBytes ?? undefined;
    const completed = Math.max(0, progress.completedBytes);
    const percent =
      progress.phase === 'complete'
        ? 100
        : total && total > 0
          ? Math.min(100, (completed / total) * 100)
          : undefined;

    const now = Date.now();
    const last = this.progressThrottle.get(jobId) ?? 0;
    if (
      status === job.status &&
      progress.phase !== 'complete' &&
      now - last < PROGRESS_INTERVAL_MS
    ) {
      return;
    }
    this.progressThrottle.set(jobId, now);

    this.updateJob(
      jobId,
      {
        status,
        phase: progress.phase,
        downloadedBytes: completed,
        totalBytes: total,
        progress: percent,
        speedBytesPerSecond: progress.bytesPerSecond
      },
      false
    );
    this.options.onChange();
  }

  private async writeInstalledMarker(
    job: InstallJob,
    installedAt: string
  ): Promise<void> {
    await writeJsonAtomic(
      path.join(job.targetPath, MARKER_FILE),
      {
        version: 1,
        app: 'linuxbox-launcher',
        productId: job.productId,
        title: job.title,
        createdAt: job.createdAt,
        installedAt,
        backend: 'xodus'
      } satisfies InstallMarker,
      0o600
    ).catch(() => undefined);
  }

  private async writeContentMarker(
    job: InstallJob,
    installedAt: string
  ): Promise<void> {
    if (!job.parentProductId || !job.contentId) {
      throw new Error('El complemento no tiene un paquete válido.');
    }
    await writeJsonAtomic(
      path.join(job.targetPath, CONTENT_MARKER_FILE),
      {
        version: 1,
        app: 'linuxbox-launcher',
        kind: 'addon',
        productId: job.productId,
        parentProductId: job.parentProductId,
        title: job.title,
        contentId: job.contentId,
        createdAt: job.createdAt,
        installedAt,
        backend: 'xodus'
      } satisfies ContentMarker,
      0o600
    );
  }

  private async fail(jobId: string, message: string): Promise<void> {
    const current = this.findJob(jobId);
    if (!current || current.status === 'cancelled') {
      return;
    }
    this.updateJob(
      jobId,
      {
        status: 'error',
        error: message,
        speedBytesPerSecond: 0
      },
      false
    );
    await this.persist();
    this.options.onChange();
  }

  private updateJob(
    jobId: string,
    patch: Partial<InstallJob>,
    persist: boolean
  ): void {
    const current = this.jobs.find((job) => job.id === jobId);
    if (!current) {
      return;
    }
    const next: InstallJob = {
      ...current,
      ...patch,
      updatedAt: new Date().toISOString()
    };
    this.jobs = this.sortJobs(
      this.jobs.map((job) => (job.id === jobId ? next : job))
    );
    if (persist) {
      void this.persist().catch(() => undefined);
    }
  }

  private findJob(jobId: string): InstallJob | undefined {
    return this.jobs.find((job) => job.id === jobId);
  }

  private findGame(productId?: string): LibraryGame | undefined {
    if (!productId) {
      return undefined;
    }
    const normalized = productId.toUpperCase();
    return this.options.library.current.games.find(
      (game) => game.productId === normalized
    );
  }

  private sortJobs(jobs: InstallJob[]): InstallJob[] {
    return [...jobs].sort(
      (a, b) =>
        new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
    );
  }

  private persist(): Promise<void> {
    this.persistQueue = this.persistQueue
      .catch(() => undefined)
      .then(() =>
        writeJsonAtomic(
          this.options.file,
          { version: 1, jobs: this.jobs } satisfies InstallCacheFile,
          0o600
        )
      );
    return this.persistQueue;
  }
}

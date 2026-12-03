import {
  app,
  BrowserWindow,
  clipboard,
  dialog,
  ipcMain,
  session,
  shell,
  type IpcMainInvokeEvent,
  type IpcMainEvent
} from 'electron';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { AppSnapshot, AuthState, Settings } from '../shared/types.js';
import { AuthManager } from './auth.js';
import { GameConfigService } from './game-config.js';
import { GameContentService } from './game-content.js';
import { detectGameCompatibility } from './game-compatibility.js';
import { GameLaunchService } from './game-launch.js';
import { InstallService } from './installs.js';
import { LibraryService } from './library.js';
import { ProtonService } from './proton.js';
import { StoreRecommendationsService } from './store-recommendations.js';
import { readXodusLibraryProductIds } from './xodus-library.js';
import { readJson, writeJsonAtomic } from './persistence.js';
import { loadWindowState, trackWindowState } from './window-state.js';
import { setMainLanguage, t } from './i18n.js';
import {
  DEFAULT_LANGUAGE,
  normalizeLanguage,
  type Language
} from '../shared/i18n.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const RENDERER_DEV_URL = 'http://127.0.0.1:5173';
const IS_DEV = process.env.LINUXBOX_DEV === '1';

const DEFAULT_SETTINGS: Settings = {
  reduceMotion: false,
  language: DEFAULT_LANGUAGE
};

let mainWindow: BrowserWindow | null = null;
let authManager: AuthManager | null = null;
let libraryService: LibraryService | null = null;
let storeRecommendationsService: StoreRecommendationsService | null = null;
let installService: InstallService | null = null;
let protonService: ProtonService | null = null;
let gameConfigService: GameConfigService | null = null;
let gameContentService: GameContentService | null = null;
let gameLaunchService: GameLaunchService | null = null;
let settings: Settings = { ...DEFAULT_SETTINGS };
let userDataDir = '';
let quitCleanupDone = false;

app.setName('Linuxbox Launcher');
// Linuxbox is an independent project. It must never read or write the legacy
// Nexus / Xodus profile, which belongs to the existing launcher installation.
app.setPath('userData', path.join(app.getPath('appData'), 'linuxbox-launcher'));

function settingsFile(): string {
  return path.join(userDataDir, 'settings.json');
}

function accountFile(): string {
  return path.join(userDataDir, 'account.v1');
}

function currentSnapshot(): AppSnapshot {
  return {
    auth: authManager?.current ?? { status: 'signed-out' },
    settings,
    appVersion: app.getVersion(),
    platform: 'linux',
    arch: 'x86_64',
    catalogSource: 'demo',
    librarySource: 'microsoft-store',
    library: libraryService?.current ?? { status: 'signed-out', games: [] },
    installs: installService?.current ?? [],
    protons: protonService?.current ?? [],
    gameConfigs: gameConfigService?.current ?? {},
    runningGames: gameLaunchService?.running ?? [],
    launchErrors: gameLaunchService?.launchErrors ?? [],
    sessionStorage: authManager?.storageMode ?? 'memory'
  };
}

function broadcast(): void {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('snapshot', currentSnapshot());
  }
}

function handleAuthChange(): void {
  const auth = authManager?.current;
  if (libraryService) {
    if (auth?.status === 'signed-in' && auth.profile) {
      libraryService.syncAccount(auth.profile.xuid);
    } else if (auth?.status === 'signed-out') {
      libraryService.reset();
    }
  }
  broadcast();
}

function isAllowedExternalUrl(raw: string): boolean {
  try {
    const url = new URL(raw);
    if (url.protocol !== 'https:') {
      return false;
    }
    const host = url.hostname.toLowerCase();
    const domains = ['xbox.com', 'microsoft.com'];
    return domains.some(
      (domain) => host === domain || host.endsWith(`.${domain}`)
    );
  } catch {
    return false;
  }
}

async function openExternalSafe(raw: string): Promise<boolean> {
  if (!isAllowedExternalUrl(raw)) {
    return false;
  }
  try {
    await shell.openExternal(raw);
    return true;
  } catch {
    return false;
  }
}

function storeLocaleFor(language: Language): string {
  const appLocale = app.getLocale();
  const system = /[-_]/.test(appLocale)
    ? appLocale
    : Intl.DateTimeFormat().resolvedOptions().locale || appLocale;
  const parts = system.split(/[-_]/);
  const region = parts.length > 1 ? parts[parts.length - 1] : '';
  return /^[a-z]{2}$/i.test(region)
    ? `${language}-${region.toUpperCase()}`
    : `${language}-US`;
}

async function loadSettings(): Promise<Settings> {
  const saved = await readJson<Partial<Settings>>(settingsFile());
  return {
    reduceMotion:
      typeof saved?.reduceMotion === 'boolean'
        ? saved.reduceMotion
        : DEFAULT_SETTINGS.reduceMotion,
    language: normalizeLanguage(saved?.language) ?? DEFAULT_SETTINGS.language
  };
}

async function saveSettings(next: Settings): Promise<void> {
  await writeJsonAtomic(settingsFile(), next, 0o600);
}

function senderWindow(
  event: IpcMainInvokeEvent | IpcMainEvent
): BrowserWindow | null {
  return BrowserWindow.fromWebContents(event.sender);
}

function registerIpc(): void {
  ipcMain.handle('app:get-snapshot', () => currentSnapshot());

  ipcMain.handle('auth:login', () => authManager!.login());
  ipcMain.handle('auth:login-browser', () => authManager!.loginWithBrowser());
  ipcMain.handle('auth:login-device-code', () =>
    authManager!.loginWithDeviceCode()
  );
  ipcMain.handle(
    'auth:submit-browser-code',
    (_event, value: unknown): Promise<AuthState> => {
      if (typeof value !== 'string' || value.length > 20_000) {
        return Promise.resolve(authManager!.current);
      }
      return authManager!.submitBrowserCode(value);
    }
  );
  ipcMain.handle('auth:cancel', () => authManager!.cancelLogin());
  ipcMain.handle('auth:logout', () => authManager!.logout());
  ipcMain.handle('auth:refresh', () => authManager!.refreshAccount());
  ipcMain.handle('auth:authorize-store', () => authManager!.authorizeStore());
  ipcMain.handle('auth:cancel-store-authorization', () =>
    authManager!.cancelStoreAuthorization()
  );

  ipcMain.handle('library:get', () => libraryService!.current);
  ipcMain.handle('library:refresh', () => libraryService!.refresh());
  ipcMain.handle('library:add-manual', (_event, productId: unknown) =>
    libraryService!.addManualGame(
      typeof productId === 'string' ? productId : ''
    )
  );
  ipcMain.handle('store:recommendations', () =>
    storeRecommendationsService!.get()
  );

  ipcMain.handle('install:get-options', (_event, productId: unknown) =>
    installService!.getOptions(
      typeof productId === 'string' ? productId : undefined
    )
  );
  ipcMain.handle('install:choose-folder', (_event, defaultPath: unknown) =>
    installService!.chooseFolder(
      typeof defaultPath === 'string' ? defaultPath : ''
    )
  );
  ipcMain.handle('install:start', (_event, request: unknown) => {
    if (!request || typeof request !== 'object') {
      throw new Error(t('La solicitud de instalación no es válida.'));
    }
    const candidate = request as { productId?: unknown; targetPath?: unknown };
    return installService!.start({
      productId:
        typeof candidate.productId === 'string' ? candidate.productId : '',
      targetPath:
        typeof candidate.targetPath === 'string' ? candidate.targetPath : ''
    });
  });
  ipcMain.handle('install:pause', (_event, jobId: unknown) =>
    installService!.pause(typeof jobId === 'string' ? jobId : '')
  );
  ipcMain.handle('install:resume', (_event, jobId: unknown) =>
    installService!.resume(typeof jobId === 'string' ? jobId : '')
  );
  ipcMain.handle('install:cancel', (_event, jobId: unknown) =>
    installService!.cancel(typeof jobId === 'string' ? jobId : '')
  );
  ipcMain.handle('install:open-folder', (_event, jobId: unknown) =>
    installService!.openFolder(typeof jobId === 'string' ? jobId : '')
  );
  ipcMain.handle('install:clear-completed', () =>
    installService!.clearCompleted()
  );
  ipcMain.handle('install:uninstall', async (_event, jobId: unknown) => {
    const id = typeof jobId === 'string' ? jobId : '';
    const job = installService!.current.find((candidate) => candidate.id === id);
    const runningProductId =
      job?.kind === 'addon' ? job.parentProductId : job?.productId;
    if (
      runningProductId &&
      gameLaunchService!.running.some(
        (running) => running.productId === runningProductId
      )
    ) {
      throw new Error(t('Detén el juego antes de desinstalarlo.'));
    }
    const jobs = await installService!.uninstall(id);
    if (job) {
      await gameLaunchService!.forget(job.productId);
      broadcast();
    }
    return jobs;
  });

  ipcMain.handle('proton:refresh', async () => {
    const versions = await protonService!.refresh();
    broadcast();
    return versions;
  });
  ipcMain.handle(
    'game:set-proton',
    async (_event, productId: unknown, protonPath: unknown) => {
      if (typeof productId !== 'string') {
        throw new Error(t('El juego no es válido.'));
      }
      if (protonPath === null || protonPath === '') {
        return gameConfigService!.setProton(productId, null);
      }
      if (typeof protonPath !== 'string') {
        throw new Error(t('La versión de Proton no es válida.'));
      }
      const proton = protonService!.find(protonPath);
      if (!proton) {
        throw new Error(
          'La versión de Proton ya no está instalada. Actualiza la lista.'
        );
      }
      return gameConfigService!.setProton(productId, proton);
    }
  );
  ipcMain.handle(
    'game:set-cloud-save-sync',
    async (_event, productId: unknown, enabled: unknown) => {
      if (typeof productId !== 'string') {
        throw new Error(t('El juego no es válido.'));
      }
      if (typeof enabled !== 'boolean') {
        throw new Error(t('La preferencia de guardados no es válida.'));
      }
      return gameConfigService!.setCloudSaveSync(productId, enabled);
    }
  );
  ipcMain.handle(
    'game:set-launch-options',
    async (_event, productId: unknown, launchOptions: unknown) => {
      if (typeof productId !== 'string') {
        throw new Error(t('El juego no es válido.'));
      }
      if (typeof launchOptions !== 'string') {
        throw new Error(t('Las opciones de lanzamiento no son válidas.'));
      }
      return gameConfigService!.setLaunchOptions(productId, launchOptions);
    }
  );
  ipcMain.handle('game:compatibility', async (_event, productId: unknown) => {
    if (typeof productId !== 'string') {
      throw new Error(t('El juego no es válido.'));
    }
    const install = installService!.current.find(
      (job) =>
        (job.kind ?? 'game') === 'game' &&
        job.productId === productId &&
        job.status === 'installed'
    );
    if (!install) {
      throw new Error(t('El juego no está instalado.'));
    }
    return detectGameCompatibility(install.targetPath);
  });
  ipcMain.handle(
    'game:get-content',
    (_event, productId: unknown, refresh: unknown) => {
      if (typeof productId !== 'string') {
        throw new Error(t('El juego no es válido.'));
      }
      return gameContentService!.getState(productId, refresh === true);
    }
  );
  ipcMain.handle(
    'game:install-content',
    (_event, productId: unknown, addonProductId: unknown) => {
      if (
        typeof productId !== 'string' ||
        typeof addonProductId !== 'string'
      ) {
        throw new Error(t('El complemento no es válido.'));
      }
      return gameContentService!.install(productId, addonProductId);
    }
  );
  ipcMain.handle('game:launch', (_event, productId: unknown) => {
    if (typeof productId !== 'string') {
      throw new Error(t('El juego no es válido.'));
    }
    return gameLaunchService!.launch(productId);
  });
  ipcMain.handle('game:stop', (_event, productId: unknown) => {
    if (typeof productId !== 'string') {
      return Promise.resolve();
    }
    return gameLaunchService!.stop(productId);
  });
  ipcMain.handle('game:get-log', (_event, productId: unknown) =>
    typeof productId === 'string'
      ? gameLaunchService!.getLog(productId)
      : Promise.resolve('')
  );

  ipcMain.handle(
    'settings:update',
    async (_event, patch: unknown): Promise<AppSnapshot> => {
      if (patch && typeof patch === 'object') {
        const candidate = patch as Partial<Settings>;
        const nextLanguage: Language | null = normalizeLanguage(
          candidate.language
        );
        const previousLanguage = settings.language;
        if (
          typeof candidate.reduceMotion === 'boolean' ||
          nextLanguage !== null
        ) {
          settings = {
            ...settings,
            ...(typeof candidate.reduceMotion === 'boolean'
              ? { reduceMotion: candidate.reduceMotion }
              : {}),
            ...(nextLanguage ? { language: nextLanguage } : {})
          };
          setMainLanguage(settings.language);
          if (nextLanguage && nextLanguage !== previousLanguage) {
            storeRecommendationsService = new StoreRecommendationsService({
              cacheFile: path.join(userDataDir, 'store-recommendations.json'),
              locale: storeLocaleFor(nextLanguage)
            });
            await storeRecommendationsService.init();
          }
          try {
            await saveSettings(settings);
          } catch {
            // The in-memory value still applies for this session.
          }
          broadcast();
        }
      }
      return currentSnapshot();
    }
  );

  ipcMain.handle('window:is-maximized', (event) => {
    const win = senderWindow(event);
    return Boolean(win && !win.isDestroyed() && win.isMaximized());
  });
  ipcMain.handle('window:toggle-maximize', (event) => {
    const win = senderWindow(event);
    if (!win || win.isDestroyed()) {
      return false;
    }
    if (win.isMaximized()) {
      win.unmaximize();
    } else {
      win.maximize();
    }
    return win.isMaximized();
  });
  ipcMain.on('window:minimize', (event) => {
    senderWindow(event)?.minimize();
  });
  ipcMain.on('window:close', (event) => {
    senderWindow(event)?.close();
  });

  ipcMain.handle('open-external', (_event, raw: unknown) =>
    typeof raw === 'string' ? openExternalSafe(raw) : Promise.resolve(false)
  );

  ipcMain.handle('app:copy-text', (_event, value: unknown) => {
    if (typeof value !== 'string' || value.length > 512) {
      return false;
    }
    try {
      clipboard.writeText(value);
      return true;
    } catch {
      return false;
    }
  });
}

async function createMainWindow(): Promise<BrowserWindow> {
  const windowStateFile = path.join(userDataDir, 'window-state.json');
  const state = await loadWindowState(windowStateFile);

  const win = new BrowserWindow({
    width: state.width,
    height: state.height,
    x: state.x,
    y: state.y,
    minWidth: 1100,
    minHeight: 700,
    show: false,
    frame: false,
    backgroundColor: '#06100c',
    title: 'Linuxbox Launcher',
    icon: path.join(app.getAppPath(), 'assets', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      spellcheck: false,
      devTools: !app.isPackaged
    }
  });

  win.setMenuBarVisibility(false);
  mainWindow = win;

  const sendMaximized = (): void => {
    if (!win.isDestroyed()) {
      win.webContents.send('window:maximized', win.isMaximized());
    }
  };
  win.on('maximize', sendMaximized);
  win.on('unmaximize', sendMaximized);

  win.webContents.setWindowOpenHandler(({ url }) => {
    void openExternalSafe(url);
    return { action: 'deny' };
  });

  win.webContents.on('will-navigate', (event, url) => {
    if (IS_DEV && url.startsWith(RENDERER_DEV_URL)) {
      return;
    }
    event.preventDefault();
    void openExternalSafe(url);
  });

  win.webContents.on('will-attach-webview', (event) => {
    event.preventDefault();
  });

  win.webContents.session.setPermissionRequestHandler(
    (_webContents, _permission, callback) => callback(false)
  );
  win.webContents.session.setPermissionCheckHandler(() => false);

  win.once('ready-to-show', () => {
    if (win.isDestroyed()) {
      return;
    }
    if (state.maximized) {
      win.maximize();
    }
    win.show();
    win.focus();
  });

  trackWindowState(win, windowStateFile);

  win.on('closed', () => {
    if (mainWindow === win) {
      mainWindow = null;
    }
  });

  if (IS_DEV) {
    await win.loadURL(RENDERER_DEV_URL);
  } else {
    await win.loadFile(path.join(app.getAppPath(), 'dist', 'index.html'));
  }

  return win;
}

async function bootstrap(): Promise<void> {
  userDataDir = app.getPath('userData');

  session.defaultSession.setPermissionRequestHandler(
    (_webContents, _permission, callback) => callback(false)
  );
  session.defaultSession.setPermissionCheckHandler(() => false);
  session.defaultSession.on('will-download', (event) => event.preventDefault());

  settings = await loadSettings();
  setMainLanguage(settings.language);

  storeRecommendationsService = new StoreRecommendationsService({
    cacheFile: path.join(userDataDir, 'store-recommendations.json'),
    locale: storeLocaleFor(settings.language)
  });
  await storeRecommendationsService.init();

  authManager = new AuthManager({
    accountFile: accountFile(),
    getParentWindow: () => mainWindow,
    onChange: handleAuthChange,
    onStoreAuthorized: () => {
      void libraryService?.refresh();
    }
  });
  libraryService = new LibraryService({
    auth: authManager,
    cacheFile: path.join(userDataDir, 'library.json'),
    manualFile: path.join(userDataDir, 'manual-games.json'),
    onChange: broadcast,
    fallbackOwnedIds: readXodusLibraryProductIds
  });
  installService = new InstallService({
    file: path.join(userDataDir, 'installs.json'),
    library: libraryService,
    getParentWindow: () => mainWindow,
    onChange: broadcast
  });
  protonService = new ProtonService();
  gameConfigService = new GameConfigService({
    file: path.join(userDataDir, 'game-config.json'),
    onChange: broadcast
  });
  gameContentService = new GameContentService({
    userDataDir,
    installs: installService,
    library: libraryService
  });
  gameLaunchService = new GameLaunchService({
    installs: installService,
    protons: protonService,
    gameConfig: gameConfigService,
    gameContent: gameContentService,
    userDataDir,
    getAccountHash: () => authManager?.getAccountCacheKey(),
    onChange: broadcast
  });
  registerIpc();
  await installService.init();
  await gameConfigService.init();
  await gameContentService.init();
  await protonService.refresh();
  await authManager.init();
  await createMainWindow();
}

function quitAfterUnsupportedArch(): void {
  void app.whenReady().then(() => {
    dialog.showErrorBox(
      'Equipo no compatible',
      'Linuxbox Launcher solo es compatible con Linux x86_64. Esta versión no admite ARM64 ni otras arquitecturas.'
    );
    app.quit();
  });
}

if (process.platform !== 'linux' || process.arch !== 'x64') {
  quitAfterUnsupportedArch();
} else {
  const gotLock = app.requestSingleInstanceLock();
  if (!gotLock) {
    app.quit();
  } else {
    app.on('second-instance', () => {
      if (!mainWindow) {
        return;
      }
      if (mainWindow.isMinimized()) {
        mainWindow.restore();
      }
      mainWindow.show();
      mainWindow.focus();
    });

    app.on('before-quit', () => {
      if (quitCleanupDone) {
        return;
      }
      quitCleanupDone = true;
      gameLaunchService?.dispose();
      installService?.dispose();
      authManager?.dispose();
    });

    app.on('window-all-closed', () => {
      app.quit();
    });

    void app
      .whenReady()
      .then(bootstrap)
      .catch((error: unknown) => {
        console.error('Linuxbox Launcher failed to start:', error);
        dialog.showErrorBox(
          'No se pudo iniciar Linuxbox Launcher',
          error instanceof Error ? error.message : 'Error desconocido al arrancar.'
        );
        app.quit();
      });
  }
}

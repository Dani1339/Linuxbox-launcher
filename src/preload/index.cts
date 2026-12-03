import { contextBridge, ipcRenderer } from 'electron';
import type {
  AppSnapshot,
  AuthState,
  GameCompatibility,
  GameConfigEntry,
  GameContentState,
  InstallJob,
  InstallOptions,
  InstallRequest,
  LauncherApi,
  LibraryGame,
  LibraryState,
  ProtonVersion,
  RunningGame,
  Settings,
  StoreRecommendations
} from '../shared/types.js' with { 'resolution-mode': 'import' };

const api: LauncherApi = {
  getSnapshot: () => ipcRenderer.invoke('app:get-snapshot') as Promise<AppSnapshot>,
  login: () => ipcRenderer.invoke('auth:login') as Promise<AuthState>,
  loginWithBrowser: () =>
    ipcRenderer.invoke('auth:login-browser') as Promise<AuthState>,
  loginWithDeviceCode: () =>
    ipcRenderer.invoke('auth:login-device-code') as Promise<AuthState>,
  submitBrowserCode: (value: string) =>
    ipcRenderer.invoke('auth:submit-browser-code', value) as Promise<AuthState>,
  cancelLogin: () => ipcRenderer.invoke('auth:cancel') as Promise<AuthState>,
  logout: () => ipcRenderer.invoke('auth:logout') as Promise<AuthState>,
  refreshAccount: () =>
    ipcRenderer.invoke('auth:refresh') as Promise<AuthState>,
  authorizeStore: () =>
    ipcRenderer.invoke('auth:authorize-store') as Promise<AuthState>,
  cancelStoreAuthorization: () =>
    ipcRenderer.invoke(
      'auth:cancel-store-authorization'
    ) as Promise<AuthState>,
  getLibrary: () =>
    ipcRenderer.invoke('library:get') as Promise<LibraryState>,
  refreshLibrary: () =>
    ipcRenderer.invoke('library:refresh') as Promise<LibraryState>,
  addManualGame: (productId: string) =>
    ipcRenderer.invoke('library:add-manual', productId) as Promise<LibraryGame>,
  getStoreRecommendations: () =>
    ipcRenderer.invoke('store:recommendations') as Promise<StoreRecommendations>,
  getInstallOptions: (productId?: string) =>
    ipcRenderer.invoke('install:get-options', productId) as Promise<InstallOptions>,
  chooseInstallFolder: (defaultPath: string) =>
    ipcRenderer.invoke(
      'install:choose-folder',
      defaultPath
    ) as Promise<string | null>,
  startInstall: (request: InstallRequest) =>
    ipcRenderer.invoke('install:start', request) as Promise<InstallJob>,
  pauseInstall: (jobId: string) =>
    ipcRenderer.invoke('install:pause', jobId) as Promise<InstallJob[]>,
  resumeInstall: (jobId: string) =>
    ipcRenderer.invoke('install:resume', jobId) as Promise<InstallJob[]>,
  cancelInstall: (jobId: string) =>
    ipcRenderer.invoke('install:cancel', jobId) as Promise<InstallJob[]>,
  uninstallInstall: (jobId: string) =>
    ipcRenderer.invoke('install:uninstall', jobId) as Promise<InstallJob[]>,
  clearCompletedInstalls: () =>
    ipcRenderer.invoke('install:clear-completed') as Promise<InstallJob[]>,
  openInstallFolder: (jobId: string) =>
    ipcRenderer.invoke('install:open-folder', jobId) as Promise<boolean>,
  refreshProtons: () =>
    ipcRenderer.invoke('proton:refresh') as Promise<ProtonVersion[]>,
  setGameProton: (productId: string, protonPath: string | null) =>
    ipcRenderer.invoke(
      'game:set-proton',
      productId,
      protonPath
    ) as Promise<GameConfigEntry>,
  setGameCloudSaveSync: (productId: string, enabled: boolean) =>
    ipcRenderer.invoke(
      'game:set-cloud-save-sync',
      productId,
      enabled
    ) as Promise<GameConfigEntry>,
  setGameLaunchOptions: (productId: string, launchOptions: string) =>
    ipcRenderer.invoke(
      'game:set-launch-options',
      productId,
      launchOptions
    ) as Promise<GameConfigEntry>,
  getGameCompatibility: (productId: string) =>
    ipcRenderer.invoke(
      'game:compatibility',
      productId
    ) as Promise<GameCompatibility>,
  getGameContent: (productId: string, refresh?: boolean) =>
    ipcRenderer.invoke(
      'game:get-content',
      productId,
      refresh === true
    ) as Promise<GameContentState>,
  installGameContent: (productId: string, addonProductId: string) =>
    ipcRenderer.invoke(
      'game:install-content',
      productId,
      addonProductId
    ) as Promise<InstallJob>,
  launchGame: (productId: string) =>
    ipcRenderer.invoke('game:launch', productId) as Promise<RunningGame>,
  stopGame: (productId: string) =>
    ipcRenderer.invoke('game:stop', productId) as Promise<void>,
  getGameLog: (productId: string) =>
    ipcRenderer.invoke('game:get-log', productId) as Promise<string>,
  updateSettings: (patch: Partial<Settings>) =>
    ipcRenderer.invoke('settings:update', patch) as Promise<AppSnapshot>,
  onSnapshot: (listener: (snapshot: AppSnapshot) => void) => {
    const handler = (_event: Electron.IpcRendererEvent, snapshot: AppSnapshot) =>
      listener(snapshot);
    ipcRenderer.on('snapshot', handler);
    return () => {
      ipcRenderer.removeListener('snapshot', handler);
    };
  },
  onWindowMaximized: (listener: (maximized: boolean) => void) => {
    const handler = (_event: Electron.IpcRendererEvent, maximized: boolean) =>
      listener(maximized);
    ipcRenderer.on('window:maximized', handler);
    return () => {
      ipcRenderer.removeListener('window:maximized', handler);
    };
  },
  windowMinimize: () => {
    ipcRenderer.send('window:minimize');
  },
  windowToggleMaximize: () =>
    ipcRenderer.invoke('window:toggle-maximize') as Promise<boolean>,
  windowIsMaximized: () =>
    ipcRenderer.invoke('window:is-maximized') as Promise<boolean>,
  windowClose: () => {
    ipcRenderer.send('window:close');
  },
  openExternal: (url: string) =>
    ipcRenderer.invoke('open-external', url) as Promise<boolean>,
  copyText: (text: string) =>
    ipcRenderer.invoke('app:copy-text', text) as Promise<boolean>
};
contextBridge.exposeInMainWorld('linuxbox', api);

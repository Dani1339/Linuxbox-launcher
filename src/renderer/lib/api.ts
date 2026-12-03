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
} from '../../shared/types';
import { DEFAULT_LANGUAGE, normalizeLanguage } from '../../shared/i18n';

const PREVIEW_SETTINGS_KEY = 'linuxbox.preview.settings';

function loadPreviewSettings(): Settings {
  try {
    const raw = window.localStorage.getItem(PREVIEW_SETTINGS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<Settings>;
      return {
        reduceMotion:
          typeof parsed.reduceMotion === 'boolean'
            ? parsed.reduceMotion
            : false,
        language: normalizeLanguage(parsed.language) ?? DEFAULT_LANGUAGE
      };
    }
  } catch {
    // The preview works without storage.
  }
  return { reduceMotion: false, language: DEFAULT_LANGUAGE };
}

function createPreviewApi(): LauncherApi {
  let settings = loadPreviewSettings();
  let auth: AuthState = { status: 'signed-out', sessionPersisted: false };
  const library: LibraryState = { status: 'signed-out', games: [] };
  let installs: InstallJob[] = [];
  const listeners = new Set<(snapshot: AppSnapshot) => void>();

  const snapshot = (): AppSnapshot => ({
    auth,
    settings,
    appVersion: '0.1.0-preview',
    platform: 'linux',
    arch: 'x86_64',
    catalogSource: 'demo',
    librarySource: 'microsoft-store',
    library,
    installs,
    protons: [],
    gameConfigs: {},
    runningGames: [],
    launchErrors: [],
    sessionStorage: 'memory'
  });

  const emit = (): void => {
    const next = snapshot();
    for (const listener of listeners) {
      listener(next);
    }
  };

  const previewAuthError = (): AuthState => {
    auth = {
      status: 'error',
      error: {
        code: 'unknown',
        message:
          'El inicio de sesión de Microsoft solo está disponible dentro de la aplicación de escritorio.'
      }
    };
    emit();
    return auth;
  };

  return {
    getSnapshot: async () => snapshot(),
    login: async () => previewAuthError(),
    loginWithBrowser: async () => previewAuthError(),
    loginWithDeviceCode: async () => previewAuthError(),
    submitBrowserCode: async () => previewAuthError(),
    cancelLogin: async () => {
      auth = { status: 'signed-out', sessionPersisted: false };
      emit();
      return auth;
    },
    logout: async () => {
      auth = { status: 'signed-out', sessionPersisted: false };
      emit();
      return auth;
    },
    refreshAccount: async () => auth,
    authorizeStore: async () => previewAuthError(),
    cancelStoreAuthorization: async () => auth,
    getLibrary: async () => library,
    refreshLibrary: async () => library,
    addManualGame: async (): Promise<LibraryGame> => {
      throw new Error(
        'Añadir juegos por ID solo está disponible dentro de la aplicación de escritorio.'
      );
    },
    getStoreRecommendations: async (): Promise<StoreRecommendations> => ({
      status: 'error',
      source: 'Microsoft Store',
      market: 'US',
      language: 'en-us',
      products: [],
      error:
        'Los recomendados de Microsoft Store solo están disponibles dentro de la aplicación de escritorio.'
    }),
    getInstallOptions: async (productId?: string): Promise<InstallOptions> => {
      const folderName = productId ?? 'Juego';
      return {
        volumes: [
          {
            id: '/home/preview',
            label: 'Disco de vista previa',
            mountPoint: '/home/preview',
            totalBytes: 512 * 1024 ** 3,
            freeBytes: 240 * 1024 ** 3,
            writable: true
          }
        ],
        homePath: '/home/preview',
        defaultPath: `/home/preview/Games/Linuxbox/${folderName}`,
        folderName
      };
    },
    chooseInstallFolder: async (defaultPath: string) => defaultPath,
    startInstall: async (request: InstallRequest): Promise<InstallJob> => {
      const now = new Date().toISOString();
      const job: InstallJob = {
        id: `preview-${Date.now()}`,
        productId: request.productId,
        title: request.productId,
        targetPath: request.targetPath,
        status: 'queued',
        createdAt: now,
        updatedAt: now
      };
      installs = [job, ...installs];
      emit();
      return job;
    },
    pauseInstall: async (jobId: string) => {
      installs = installs.map((job) =>
        job.id === jobId
          ? { ...job, status: 'paused' as const, updatedAt: new Date().toISOString() }
          : job
      );
      emit();
      return installs;
    },
    resumeInstall: async (jobId: string) => {
      installs = installs.map((job) =>
        job.id === jobId
          ? { ...job, status: 'queued' as const, updatedAt: new Date().toISOString() }
          : job
      );
      emit();
      return installs;
    },
    cancelInstall: async (jobId: string) => {
      installs = installs.map((job) =>
        job.id === jobId
          ? { ...job, status: 'cancelled' as const, updatedAt: new Date().toISOString() }
          : job
      );
      emit();
      return installs;
    },
    uninstallInstall: async (jobId: string) => {
      installs = installs.filter((job) => job.id !== jobId);
      emit();
      return installs;
    },
    clearCompletedInstalls: async (): Promise<InstallJob[]> => {
      installs = installs.map((job) =>
        job.status === 'installed' || job.status === 'downloaded'
          ? { ...job, queueClearedAt: new Date().toISOString() }
          : job
      );
      emit();
      return installs;
    },
    openInstallFolder: async () => false,
    refreshProtons: async (): Promise<ProtonVersion[]> => [],
    setGameProton: async (): Promise<GameConfigEntry> => ({}),
    setGameCloudSaveSync: async (): Promise<GameConfigEntry> => ({}),
    setGameLaunchOptions: async (): Promise<GameConfigEntry> => ({}),
    getGameCompatibility: async (): Promise<GameCompatibility> => ({
      level: 'unknown',
      labels: [],
      warnings: [
        'El lanzamiento de juegos solo está disponible dentro de la aplicación de escritorio.'
      ],
      hasEac: false,
      hasBattlEye: false,
      hasGdk: false,
      hasWindowsAppRuntime: false,
      requiresXodusRuntime: false,
      eacRuntime: false,
      battlEyeRuntime: false
    }),
    getGameContent: async (
      productId: string
    ): Promise<GameContentState> => ({
      productId,
      addons: []
    }),
    installGameContent: async (): Promise<InstallJob> => {
      throw new Error(
        'Los complementos solo están disponibles dentro de la aplicación de escritorio.'
      );
    },
    launchGame: async (): Promise<RunningGame> => {
      throw new Error(
        'El lanzamiento de juegos solo está disponible dentro de la aplicación de escritorio.'
      );
    },
    stopGame: async () => {},
    getGameLog: async () => '',
    updateSettings: async (patch) => {
      if (
        typeof patch.reduceMotion === 'boolean' ||
        normalizeLanguage(patch.language) !== null
      ) {
        settings = {
          ...settings,
          ...(typeof patch.reduceMotion === 'boolean'
            ? { reduceMotion: patch.reduceMotion }
            : {}),
          ...(normalizeLanguage(patch.language)
            ? { language: normalizeLanguage(patch.language)! }
            : {})
        };
        try {
          window.localStorage.setItem(
            PREVIEW_SETTINGS_KEY,
            JSON.stringify(settings)
          );
        } catch {
          // Ignore storage failures in preview mode.
        }
        emit();
      }
      return snapshot();
    },
    onSnapshot: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    onWindowMaximized: () => () => {},
    windowMinimize: () => {},
    windowToggleMaximize: async () => false,
    windowIsMaximized: async () => false,
    windowClose: () => {},
    openExternal: async (url) => {
      window.open(url, '_blank', 'noopener,noreferrer');
      return true;
    },
    copyText: async (text) => {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch {
        return false;
      }
    }
  };
}

export const isElectronApp =
  typeof window !== 'undefined' && Boolean(window.linuxbox);

export const api: LauncherApi =
  typeof window !== 'undefined' && window.linuxbox
    ? window.linuxbox
    : createPreviewApi();

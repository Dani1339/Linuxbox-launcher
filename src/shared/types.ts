import type { Language } from './i18n.js';

export type Page = 'home' | 'store' | 'library' | 'downloads' | 'settings';

export interface XboxProfile {
  xuid: string;
  gamertag: string;
  gamerscore: string;
  avatarUrl?: string;
  accountTier?: string;
  reputation?: string;
}

export type AuthStatus = 'signed-out' | 'signing-in' | 'signed-in' | 'error';

export type AuthErrorCode =
  | 'cancelled'
  | 'timeout'
  | 'network'
  | 'token'
  | 'no-xbox-profile'
  | 'region'
  | 'child-account'
  | 'suspended'
  | 'terms'
  | 'unknown';

export interface AuthError {
  code: AuthErrorCode;
  message: string;
}

export interface BrowserLoginState {
  active: boolean;
  hint?: string;
}

export interface DeviceLoginState {
  active: boolean;
  userCode: string;
  verificationUri: string;
  expiresAt: number;
  browserOpened?: boolean;
  copied?: boolean;
  error?: string;
}

export interface AuthState {
  status: AuthStatus;
  profile?: XboxProfile;
  error?: AuthError;
  refreshing?: boolean;
  browserLogin?: BrowserLoginState;
  deviceLogin?: DeviceLoginState;
  /** One-time Microsoft Store authorization for owned purchases. */
  storeLogin?: DeviceLoginState;
  sessionPersisted?: boolean;
}

export interface Settings {
  reduceMotion: boolean;
  language: Language;
}

export type LibraryStatus = 'signed-out' | 'loading' | 'ready' | 'error';

export interface LibraryGame {
  id: string;
  productId: string;
  title: string;
  developer: string;
  publisher?: string;
  coverUrl?: string;
  /** Estimated PC download size from Display Catalog, in bytes. */
  sizeBytes?: number;
  /** Content ID of the PC package used by GetBasePackage. */
  contentId?: string;
  /** MSIXVC, AppxBundle, etc. */
  packageFormat?: string;
  /** False when the current Proton/Xodus backend cannot run this package. */
  installable?: boolean;
  unsupportedReason?: string;
  /** Edition or bundle that groups other Store products instead of shipping its own package. */
  bundle?: boolean;
  /** Store products bundled by this edition, when the catalog declares them. */
  bundledProductIds?: string[];
  /** Added by the user because Microsoft's automatic list did not include it. */
  manual?: boolean;
  kind: 'owned';
}

export interface LibraryState {
  status: LibraryStatus;
  games: LibraryGame[];
  updatedAt?: string;
  error?: string;
  refreshing?: boolean;
  /** The account is connected but needs the Store Collections scope. */
  storeAuthRequired?: boolean;
  /** The saved session predates the MSA user id and must sign in again. */
  sessionRequired?: boolean;
}

/** Public Microsoft Store game shown in the read-only recommendations page.
 * It never represents ownership, a license or an installable package. */
export interface StoreRecommendation {
  productId: string;
  title: string;
  description: string;
  publisher?: string;
  coverUrl?: string;
  posterUrl?: string;
  heroUrl?: string;
  /** Current Microsoft Store price, if the offer has one. */
  price?: string;
  /** Original price shown when the current offer is discounted. */
  originalPrice?: string;
  /** Discount percentage computed from Microsoft's numeric prices. */
  discountPercent?: number;
  includedWith?: string;
  releaseDate?: string;
  averageRating?: number;
  categories: string[];
  storeUrl: string;
}

export type StoreRecommendationsStatus = 'ready' | 'error';

export interface StoreRecommendations {
  status: StoreRecommendationsStatus;
  source: 'Microsoft Store';
  market: string;
  language: string;
  products: StoreRecommendation[];
  updatedAt?: string;
  /** True when the live refresh failed and a previous selection is shown. */
  stale?: boolean;
  error?: string;
}

export type SessionStorage = 'keyring' | 'memory';

export type InstallStatus =
  | 'queued'
  | 'resolving'
  | 'downloading'
  | 'paused'
  | 'installing'
  | 'downloaded'
  | 'installed'
  | 'cancelled'
  | 'error';

export interface InstallVolume {
  id: string;
  label: string;
  mountPoint: string;
  totalBytes: number;
  freeBytes: number;
  writable: boolean;
}

export interface InstallOptions {
  volumes: InstallVolume[];
  homePath: string;
  defaultPath: string;
  folderName: string;
}

export interface InstallJob {
  id: string;
  productId: string;
  title: string;
  coverUrl?: string;
  targetPath: string;
  sizeBytes?: number;
  status: InstallStatus;
  error?: string;
  /** A base game installs a full package; an add-on installs managed content. */
  kind?: 'game' | 'addon';
  /** Base game product ID for an add-on job. */
  parentProductId?: string;
  contentId?: string;
  packageFormat?: string;
  packageFileName?: string;
  /** Temporary install adapter in use for this job. */
  backend?: 'xodus' | 'native';
  /** Backend phase, e.g. metadata, downloading, extracting. */
  phase?: string;
  totalBytes?: number;
  downloadedBytes?: number;
  progress?: number;
  speedBytesPerSecond?: number;
  /** The package is downloaded but the device license is still missing. */
  licensePending?: boolean;
  licenseError?: string;
  /** Hidden from the Downloads queue after the user clears completed jobs.
   * The installation record is kept so Library can still launch/uninstall it. */
  queueClearedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface InstallRequest {
  productId: string;
  targetPath: string;
}

export type GameAddonStatus =
  | 'available'
  | 'queued'
  | 'resolving'
  | 'downloading'
  | 'paused'
  | 'installing'
  | 'installed'
  | 'error';

export interface GameAddon {
  productId: string;
  parentProductId: string;
  title: string;
  contentId: string;
  packageFormat: string;
  sizeBytes?: number;
  status: GameAddonStatus;
  jobId?: string;
  progress?: number;
  downloadedBytes?: number;
  totalBytes?: number;
  speedBytesPerSecond?: number;
  error?: string;
}

export interface GameContentState {
  productId: string;
  /** Last successful Store discovery, if any. */
  checkedAt?: string;
  addons: GameAddon[];
  error?: string;
}

export interface ProtonVersion {
  /** Stable id: the real tool directory. */
  id: string;
  name: string;
  /** Path to the Proton entry script. */
  path: string;
  directory: string;
  isGE: boolean;
}

export type CompatibilityLevel =
  | 'compatible'
  | 'warning'
  | 'blocked'
  | 'unknown';

export interface GameCompatibility {
  level: CompatibilityLevel;
  labels: string[];
  warnings: string[];
  executable?: string;
  titleId?: string;
  storeId?: string;
  hasEac: boolean;
  hasBattlEye: boolean;
  hasGdk: boolean;
  hasWindowsAppRuntime: boolean;
  /** GDK/Xbox title that needs the Xodus xgameruntime instead of stock Proton. */
  requiresXodusRuntime: boolean;
  /** Full MSIX package name used to register the package in the runtime prefix. */
  packageFullName?: string;
  eacRuntime: boolean;
  battlEyeRuntime: boolean;
}

export interface GameConfigEntry {
  protonPath?: string;
  protonName?: string;
  lastPlayedAt?: string;
  cloudSaveSync?: boolean;
  launchOptions?: string;
}

export interface RunningGame {
  productId: string;
  title: string;
  protonName: string;
  startedAt: string;
}

export interface LaunchError {
  productId: string;
  title: string;
  message: string;
  at: string;
}

export interface AppSnapshot {
  auth: AuthState;
  settings: Settings;
  appVersion: string;
  platform: 'linux';
  arch: 'x86_64';
  /** Home still uses the local demo catalog; Store recommendations are
   * fetched separately through `getStoreRecommendations()`. */
  catalogSource: 'demo';
  librarySource: 'microsoft-store';
  library: LibraryState;
  installs: InstallJob[];
  protons: ProtonVersion[];
  gameConfigs: Record<string, GameConfigEntry>;
  runningGames: RunningGame[];
  launchErrors: LaunchError[];
  sessionStorage: SessionStorage;
}

export interface LauncherApi {
  getSnapshot(): Promise<AppSnapshot>;
  login(): Promise<AuthState>;
  loginWithBrowser(): Promise<AuthState>;
  loginWithDeviceCode(): Promise<AuthState>;
  submitBrowserCode(value: string): Promise<AuthState>;
  cancelLogin(): Promise<AuthState>;
  logout(): Promise<AuthState>;
  refreshAccount(): Promise<AuthState>;
  getLibrary(): Promise<LibraryState>;
  refreshLibrary(): Promise<LibraryState>;
  addManualGame(productId: string): Promise<LibraryGame>;
  getStoreRecommendations(): Promise<StoreRecommendations>;
  authorizeStore(): Promise<AuthState>;
  cancelStoreAuthorization(): Promise<AuthState>;
  getInstallOptions(productId?: string): Promise<InstallOptions>;
  chooseInstallFolder(defaultPath: string): Promise<string | null>;
  startInstall(request: InstallRequest): Promise<InstallJob>;
  pauseInstall(jobId: string): Promise<InstallJob[]>;
  resumeInstall(jobId: string): Promise<InstallJob[]>;
  cancelInstall(jobId: string): Promise<InstallJob[]>;
  uninstallInstall(jobId: string): Promise<InstallJob[]>;
  clearCompletedInstalls(): Promise<InstallJob[]>;
  openInstallFolder(jobId: string): Promise<boolean>;
  refreshProtons(): Promise<ProtonVersion[]>;
  setGameProton(
    productId: string,
    protonPath: string | null
  ): Promise<GameConfigEntry>;
  setGameCloudSaveSync(
    productId: string,
    enabled: boolean
  ): Promise<GameConfigEntry>;
  setGameLaunchOptions(
    productId: string,
    launchOptions: string
  ): Promise<GameConfigEntry>;
  getGameCompatibility(productId: string): Promise<GameCompatibility>;
  getGameContent(
    productId: string,
    refresh?: boolean
  ): Promise<GameContentState>;
  installGameContent(
    productId: string,
    addonProductId: string
  ): Promise<InstallJob>;
  launchGame(productId: string): Promise<RunningGame>;
  stopGame(productId: string): Promise<void>;
  getGameLog(productId: string): Promise<string>;
  updateSettings(patch: Partial<Settings>): Promise<AppSnapshot>;
  onSnapshot(listener: (snapshot: AppSnapshot) => void): () => void;
  onWindowMaximized(listener: (maximized: boolean) => void): () => void;
  windowMinimize(): void;
  windowToggleMaximize(): Promise<boolean>;
  windowIsMaximized(): Promise<boolean>;
  windowClose(): void;
  openExternal(url: string): Promise<boolean>;
  copyText(text: string): Promise<boolean>;
}

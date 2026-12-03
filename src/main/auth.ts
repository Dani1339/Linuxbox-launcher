import {
  BrowserWindow,
  clipboard,
  net,
  safeStorage,
  session,
  shell
} from 'electron';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import type {
  AuthErrorCode,
  AuthState,
  SessionStorage,
  XboxProfile
} from '../shared/types.js';
import {
  AUTH_REDIRECT_URI,
  AUTH_SCOPE,
  XBOX_CLIENT_ID,
  XBOX_DEVICE_CLIENT_ID,
  buildAuthorizeUrl,
  deviceCodeErrorInfo,
  isAllowedAuthUrl,
  isAllowedDeviceVerificationUri,
  liveErrorInfo,
  parseAuthRedirect,
  parseDeviceCodeResponse,
  parsePastedRedirect,
  rpsTicketCandidates,
  xstsErrorInfo,
  type AuthRedirectResult,
  type AuthRedirectTokens,
  type DeviceCodeInfo
} from './auth-protocol.js';
import { accountCacheKey } from './account-identity.js';
import { mainLanguage } from './i18n.js';
import { readJson, writeJsonAtomic } from './persistence.js';
import {
  parseXboxPrivileges,
  type XboxOnlinePrivileges
} from './xbox-privileges.js';

const LIVE_TOKEN_URL = 'https://login.live.com/oauth20_token.srf';
const DEVICE_CODE_URL = 'https://login.live.com/oauth20_connect.srf';
const DEVICE_CODE_GRANT = 'urn:ietf:params:oauth:grant-type:device_code';
const COLLECTIONS_SCOPE = 'service::collections.mp.microsoft.com::MBI_SSL';
const XBL_USER_AUTH_URL = 'https://user.auth.xboxlive.com/user/authenticate';
const XSTS_AUTH_URL = 'https://xsts.auth.xboxlive.com/xsts/authorize';
const PROFILE_URL = 'https://profile.xboxlive.com/users/me/profile/settings';
const LOGIN_TIMEOUT_MS = 10 * 60 * 1000;

interface StoredEnvelope {
  version: 1;
  ciphertext: string;
}

interface StoredTokens {
  accessToken: string;
  refreshToken?: string;
  accessExpiresAt: number;
  xstsToken: string;
  xstsExpiresAt: number;
  userHash: string;
  /** OAuth client that issued the refresh token, so refreshes keep working. */
  clientId?: string;
  /** Microsoft account id (PUID) used by Store Collections. */
  msaUserId?: string;
  /** Store Collections OAuth tokens (separate scope/client from Xbox). */
  collectionsAccessToken?: string;
  collectionsRefreshToken?: string;
  collectionsExpiresAt?: number;
  collectionsClientId?: string;
}

interface StoredSession {
  version: 1;
  tokens: StoredTokens;
  profile: XboxProfile;
  savedAt: string;
}

/** Main-process-only Xbox context for services such as the library. */
export interface XboxAuthContext {
  xuid: string;
  userHash: string;
  xstsToken: string;
}

/** Context for the Microsoft Store Collections entitlement endpoint. */
export interface StoreAuthContext {
  accessToken: string;
  msaUserId: string;
  userHash: string;
  xstsToken: string;
}

interface XboxAuthResult {
  xstsToken: string;
  xstsExpiresAt: number;
  userHash: string;
  xuid: string;
  onlinePrivileges?: XboxOnlinePrivileges;
}

interface LiveTokenResult {
  accessToken: string;
  refreshToken?: string;
  expiresIn: number;
  userId?: string;
}

export interface XboxPrivacyResult {
  setting: string;
  allowed: boolean;
  status: number;
  reason?: string;
  restrictedSetting?: string;
}

class AuthFailure extends Error {
  constructor(
    public readonly code: AuthErrorCode,
    message: string
  ) {
    super(message);
    this.name = 'AuthFailure';
  }
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object'
    ? (value as Record<string, unknown>)
    : null;
}

function asString(value: unknown): string | undefined {
  return typeof value === 'string' && value ? value : undefined;
}

function toFailure(error: unknown): AuthFailure {
  if (error instanceof AuthFailure) {
    return error;
  }
  return new AuthFailure(
    'unknown',
    'No se pudo completar el inicio de sesión. Inténtalo de nuevo.'
  );
}

function detectPersistence(): boolean {
  try {
    if (!safeStorage.isEncryptionAvailable()) {
      return false;
    }
    // Electron can fall back to obfuscation (basic_text) when no keyring is
    // available. That is not encryption, so tokens stay in memory instead.
    const backend = safeStorage.getSelectedStorageBackend?.();
    return backend !== 'basic_text';
  } catch {
    return false;
  }
}

function isStoredSession(value: unknown): value is StoredSession {
  const record = asRecord(value);
  const tokens = asRecord(record?.tokens);
  const profile = asRecord(record?.profile);
  return Boolean(
    record?.version === 1 &&
      tokens &&
      typeof tokens.accessToken === 'string' &&
      (tokens.refreshToken === undefined ||
        typeof tokens.refreshToken === 'string') &&
      typeof tokens.xstsToken === 'string' &&
      typeof tokens.userHash === 'string' &&
      (tokens.clientId === undefined || typeof tokens.clientId === 'string') &&
      (tokens.msaUserId === undefined ||
        typeof tokens.msaUserId === 'string') &&
      (tokens.collectionsAccessToken === undefined ||
        typeof tokens.collectionsAccessToken === 'string') &&
      (tokens.collectionsRefreshToken === undefined ||
        typeof tokens.collectionsRefreshToken === 'string') &&
      (tokens.collectionsExpiresAt === undefined ||
        typeof tokens.collectionsExpiresAt === 'number') &&
      (tokens.collectionsClientId === undefined ||
        typeof tokens.collectionsClientId === 'string') &&
      typeof tokens.accessExpiresAt === 'number' &&
      Number.isFinite(tokens.accessExpiresAt) &&
      typeof tokens.xstsExpiresAt === 'number' &&
      Number.isFinite(tokens.xstsExpiresAt) &&
      profile &&
      typeof profile.xuid === 'string' &&
      typeof profile.gamertag === 'string' &&
      typeof profile.gamerscore === 'string'
  );
}

function fallbackProfile(xuid: string): XboxProfile {
  return {
    xuid,
    gamertag: 'Jugador de Xbox',
    gamerscore: '0'
  };
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

export class AuthManager {
  private state: AuthState = { status: 'signed-out', sessionPersisted: false };
  private session: StoredSession | null = null;
  private loginWindow: BrowserWindow | null = null;
  private loginTimer: NodeJS.Timeout | null = null;
  private refreshInFlight: Promise<AuthState> | null = null;
  private pendingState: string | null = null;
  private sessionEpoch = 0;
  private storeGeneration = 0;
  private persistOk = false;
  private disposed = false;
  private readonly canPersist: boolean;

  constructor(
    private readonly options: {
      accountFile: string;
      getParentWindow: () => BrowserWindow | null;
      onChange: () => void;
      onStoreAuthorized?: () => void;
    }
  ) {
    this.canPersist = detectPersistence();
  }

  get current(): AuthState {
    return this.state;
  }

  get storageMode(): SessionStorage {
    return this.canPersist ? 'keyring' : 'memory';
  }

  /**
   * Return a minimal Xbox authentication context for other main-process
   * services. This is intentionally not exposed through the preload API.
   */
  getXboxAuth(): XboxAuthContext | null {
    if (!this.session || this.state.status !== 'signed-in') {
      return null;
    }
    return {
      xuid: this.session.profile.xuid,
      userHash: this.session.tokens.userHash,
      xstsToken: this.session.tokens.xstsToken
    };
  }

  /**
   * Opaque per-account key for the Xodus runtime's identity caches. Prefer the
   * Store PUID when it is available; fall back to the stable XUID.
   */
  getAccountCacheKey(): string | undefined {
    if (!this.session || this.state.status !== 'signed-in') {
      return undefined;
    }
    const account =
      this.session.tokens.msaUserId ?? this.session.profile.xuid;
    return account ? accountCacheKey(account) : undefined;
  }

  /**
   * Read the Xbox privileges that govern online play. This mints a fresh XSTS
   * for the general Xbox relying party, which includes the `prv` and `agg`
   * display claims. It is used for diagnostics; the token is never returned.
   */
  async getOnlinePrivileges(): Promise<XboxOnlinePrivileges | null> {
    if (!this.session || this.state.status !== 'signed-in') {
      return null;
    }
    const xblToken = await this.requestXblUserToken(
      this.session.tokens.accessToken
    );
    const xsts = await this.requestXstsForRelyingParty(
      xblToken,
      'http://xboxlive.com'
    );
    return xsts.onlinePrivileges ?? null;
  }

  /**
   * Check the Xbox privacy settings that control presence, game history,
   * multiplayer and communications. The request is made with a dedicated
   * privacy XSTS token; only the allowed/reason fields are returned.
   */
  async getPrivacyPermissions(): Promise<XboxPrivacyResult[] | null> {
    if (!this.session || this.state.status !== 'signed-in') {
      return null;
    }
    const session = this.session;
    const xblToken = await this.requestXblUserToken(
      session.tokens.accessToken
    );
    const relyingParties = [
      'http://privacy.xboxlive.com',
      'https://privacy.xboxlive.com',
      'http://xboxlive.com',
      'https://xboxlive.com'
    ];
    let xsts: XboxAuthResult | undefined;
    let lastError: unknown;
    for (const relyingParty of relyingParties) {
      try {
        xsts = await this.requestXstsForRelyingParty(
          xblToken,
          relyingParty
        );
        break;
      } catch (error) {
        lastError = error;
      }
    }
    if (!xsts) {
      throw lastError instanceof Error
        ? lastError
        : new Error('Xbox Live no autorizó la consulta de privacidad.');
    }
    const settings = [
      'ViewTargetPresence',
      'ViewTargetGameHistory',
      'PlayMultiplayer',
      'CommunicateUsingText'
    ];
    const results: XboxPrivacyResult[] = [];
    for (const setting of settings) {
      const url = new URL(
        `https://privacy.xboxlive.com/users/xuid(${session.profile.xuid})/permission/validate`
      );
      url.searchParams.set('setting', setting);
      url.searchParams.set('target', `xuid(${session.profile.xuid})`);
      try {
        const response = await this.request(
          url.toString(),
          {
            headers: {
              Authorization: `XBL3.0 x=${xsts.userHash};${xsts.xstsToken}`,
              Accept: 'application/json',
              'X-RequestedServiceVersion': '1',
              'x-xbl-contract-version': '1'
            }
          },
          'la privacidad de Xbox'
        );
        const json = asRecord(await response.json().catch(() => null));
        const reasons = Array.isArray(json?.reasons) ? json.reasons : [];
        const reason = asRecord(reasons[0]);
        results.push({
          setting,
          allowed: json?.isAllowed === true,
          status: response.status,
          reason: asString(reason?.reason),
          restrictedSetting: asString(reason?.restrictedSetting)
        });
      } catch (error) {
        results.push({
          setting,
          allowed: false,
          status: 0,
          reason:
            error instanceof Error ? error.message : 'request failed'
        });
      }
    }
    return results;
  }

  getStoreAuthorizationStatus(): 'ready' | 'needs-auth' | 'needs-login' {
    if (!this.session || this.state.status !== 'signed-in') {
      return 'needs-login';
    }
    const tokens = this.session.tokens;
    if (!tokens.msaUserId) {
      return 'needs-login';
    }
    return tokens.collectionsAccessToken || tokens.collectionsRefreshToken
      ? 'ready'
      : 'needs-auth';
  }

  /**
   * X-token for the PC package service (GetBasePackage). It uses the
   * update.xboxlive.com relying party and the standard Xbox access token.
   */
  async getUpdateAuthContext(): Promise<XboxAuthContext | null> {
    if (!this.session || this.state.status !== 'signed-in') {
      return null;
    }
    const xblToken = await this.requestXblUserToken(
      this.session.tokens.accessToken
    );
    const xsts = await this.requestXstsForRelyingParty(
      xblToken,
      'http://update.xboxlive.com'
    );
    return {
      xuid: this.session.profile.xuid,
      userHash: xsts.userHash,
      xstsToken: xsts.xstsToken
    };
  }

  /**
   * Mint an X-token for the Microsoft Store entitlement endpoint. The
   * Collections token comes from a separate Store authorization because
   * Microsoft does not allow two service:: scopes in one login.
   */
  async getStoreAuthContext(): Promise<StoreAuthContext | null> {
    if (this.getStoreAuthorizationStatus() !== 'ready' || !this.session) {
      return null;
    }
    const msaUserId = this.session.tokens.msaUserId;
    if (!msaUserId) {
      return null;
    }
    const collectionsToken = await this.getCollectionsAccessToken();
    if (!collectionsToken) {
      return null;
    }
    const xblToken = await this.requestXblUserToken(
      this.session.tokens.accessToken
    );
    const xsts = await this.requestXstsForRelyingParty(
      xblToken,
      'http://licensing.xboxlive.com'
    );
    return {
      accessToken: collectionsToken,
      msaUserId,
      userHash: xsts.userHash,
      xstsToken: xsts.xstsToken
    };
  }

  private async getCollectionsAccessToken(): Promise<string | null> {
    const session = this.session;
    if (!session) {
      return null;
    }
    const tokens = session.tokens;
    if (
      tokens.collectionsAccessToken &&
      tokens.collectionsExpiresAt &&
      tokens.collectionsExpiresAt > Date.now() + 60_000
    ) {
      return tokens.collectionsAccessToken;
    }
    if (!tokens.collectionsRefreshToken) {
      return null;
    }

    const clientId = tokens.collectionsClientId ?? XBOX_CLIENT_ID;
    try {
      const refreshed = await this.refreshTokenForScope(
        tokens.collectionsRefreshToken,
        clientId,
        COLLECTIONS_SCOPE,
        false
      );
      if (!this.session || this.session !== session) {
        return null;
      }
      session.tokens.collectionsAccessToken = refreshed.accessToken;
      session.tokens.collectionsRefreshToken =
        refreshed.refreshToken ?? tokens.collectionsRefreshToken;
      session.tokens.collectionsExpiresAt =
        Date.now() + refreshed.expiresIn * 1000;
      session.tokens.collectionsClientId = clientId;
      await this.persist(session);
      return refreshed.accessToken;
    } catch {
      if (this.session === session) {
        delete session.tokens.collectionsAccessToken;
        delete session.tokens.collectionsRefreshToken;
        delete session.tokens.collectionsExpiresAt;
        delete session.tokens.collectionsClientId;
        await this.persist(session).catch(() => undefined);
      }
      return null;
    }
  }

  async init(): Promise<void> {
    if (!this.canPersist) {
      return;
    }

    const envelope = await readJson<StoredEnvelope>(this.options.accountFile);
    if (
      !envelope ||
      envelope.version !== 1 ||
      typeof envelope.ciphertext !== 'string'
    ) {
      return;
    }

    try {
      const decrypted = safeStorage.decryptString(
        Buffer.from(envelope.ciphertext, 'base64')
      );
      const parsed: unknown = JSON.parse(decrypted);
      if (!isStoredSession(parsed)) {
        return;
      }
      this.session = parsed;
      this.persistOk = true;
      this.setState({
        status: 'signed-in',
        profile: parsed.profile,
        refreshing: true
      });
      void this.refresh(true);
    } catch {
      // A keyring change can make old ciphertext unreadable. Stay signed out.
    }
  }

  async login(): Promise<AuthState> {
    if (this.session && this.state.status === 'signed-in') {
      return this.state;
    }
    if (this.loginWindow) {
      return this.state;
    }

    const parent = this.options.getParentWindow();
    if (!parent || parent.isDestroyed()) {
      throw new Error('No hay una ventana principal para abrir el inicio de sesión.');
    }

    const state = randomUUID();
    this.sessionEpoch += 1;
    this.pendingState = state;
    this.setState({
      status: 'signing-in',
      profile: undefined,
      error: undefined,
      browserLogin: undefined,
      refreshing: false
    });

    try {
      const redirect = await this.openLoginWindow(parent, state);
      if (redirect.kind === 'error') {
        const info = liveErrorInfo(redirect.error, redirect.description);
        throw new AuthFailure(info.code, info.message);
      }
      this.assertRedirectState(redirect);
      const next = await this.createSession(redirect);
      await this.commitSession(next);
      return this.state;
    } catch (error) {
      this.pendingState = null;
      const failure = toFailure(error);
      if (failure.code === 'cancelled') {
        this.setState({
          status: 'signed-out',
          profile: undefined,
          error: undefined,
          browserLogin: undefined,
          refreshing: false
        });
      } else {
        this.setState({
          status: 'error',
          profile: undefined,
          error: { code: failure.code, message: failure.message },
          browserLogin: undefined,
          refreshing: false
        });
      }
      return this.state;
    }
  }

  async loginWithBrowser(): Promise<AuthState> {
    if (this.loginWindow) {
      return this.state;
    }
    const state = randomUUID();
    this.sessionEpoch += 1;
    this.pendingState = state;
    this.setState({
      status: 'signing-in',
      profile: undefined,
      error: undefined,
      refreshing: false,
      browserLogin: {
        active: true,
        hint: 'Completa el inicio de sesión en el navegador y pega la dirección final, la que empieza por login.live.com/oauth20_desktop.srf.'
      }
    });

    try {
      await shell.openExternal(buildAuthorizeUrl(state, mainLanguage()));
    } catch {
      this.pendingState = null;
      this.setState({
        status: 'error',
        profile: undefined,
        error: {
          code: 'network',
          message: 'No se pudo abrir el navegador. Elige otro navegador predeterminado e inténtalo de nuevo.'
        },
        browserLogin: undefined
      });
    }
    return this.state;
  }

  async loginWithDeviceCode(): Promise<AuthState> {
    if (this.session && this.state.status === 'signed-in') {
      return this.state;
    }
    if (this.loginWindow) {
      return this.state;
    }

    this.sessionEpoch += 1;
    const epoch = this.sessionEpoch;
    this.pendingState = null;
    this.setState({
      status: 'signing-in',
      profile: undefined,
      error: undefined,
      browserLogin: undefined,
      deviceLogin: undefined,
      refreshing: false
    });

    try {
      const response = await this.request(
        DEVICE_CODE_URL,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
            Accept: 'application/json'
          },
          body: new URLSearchParams({
            client_id: XBOX_DEVICE_CLIENT_ID,
            scope: AUTH_SCOPE,
            response_type: 'device_code'
          }).toString()
        },
        'Microsoft'
      );

      const json = asRecord(await response.json().catch(() => null));
      if (!response.ok) {
        throw new AuthFailure(
          'token',
          'Microsoft no pudo generar un código de inicio de sesión. Inténtalo de nuevo.'
        );
      }

      const info = parseDeviceCodeResponse(json);
      if (!info || !isAllowedDeviceVerificationUri(info.verificationUri)) {
        throw new AuthFailure(
          'token',
          'Microsoft devolvió un código de inicio de sesión no válido.'
        );
      }
      if (this.sessionEpoch !== epoch) {
        return this.state;
      }

      const expiresAt = Date.now() + info.expiresIn * 1000;
      let copied = false;
      try {
        clipboard.writeText(info.userCode);
        copied = true;
      } catch {
        // The dialog offers a manual copy button as fallback.
      }

      let browserOpened = false;
      try {
        await shell.openExternal(info.verificationUri);
        browserOpened = true;
      } catch {
        // The dialog offers an "open again" button as fallback.
      }
      if (this.sessionEpoch !== epoch) {
        return this.state;
      }

      this.setState({
        status: 'signing-in',
        profile: undefined,
        error: undefined,
        browserLogin: undefined,
        refreshing: false,
        deviceLogin: {
          active: true,
          userCode: info.userCode,
          verificationUri: info.verificationUri,
          expiresAt,
          browserOpened,
          copied
        }
      });

      void this.pollDeviceCode(info, epoch);
      return this.state;
    } catch (error) {
      if (this.sessionEpoch !== epoch) {
        return this.state;
      }
      const failure = toFailure(error);
      this.setState({
        status: 'error',
        profile: undefined,
        error: { code: failure.code, message: failure.message },
        browserLogin: undefined,
        deviceLogin: undefined,
        refreshing: false
      });
      return this.state;
    }
  }

  async authorizeStore(): Promise<AuthState> {
    if (!this.session || this.state.status !== 'signed-in') {
      throw new Error(
        'Inicia sesión con Microsoft antes de autorizar Microsoft Store.'
      );
    }
    if (this.state.storeLogin?.active) {
      return this.state;
    }

    this.storeGeneration += 1;
    const generation = this.storeGeneration;
    const xuid = this.session.profile.xuid;
    this.setState({ ...this.state, storeLogin: undefined });

    try {
      const response = await this.request(
        DEVICE_CODE_URL,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
            Accept: 'application/json'
          },
          body: new URLSearchParams({
            client_id: XBOX_CLIENT_ID,
            scope: COLLECTIONS_SCOPE,
            response_type: 'device_code'
          }).toString()
        },
        'Microsoft Store'
      );

      const json = asRecord(await response.json().catch(() => null));
      if (!response.ok) {
        throw new AuthFailure(
          'token',
          'Microsoft Store no pudo generar el código de autorización. Inténtalo de nuevo.'
        );
      }
      const info = parseDeviceCodeResponse(json);
      if (!info || !isAllowedDeviceVerificationUri(info.verificationUri)) {
        throw new AuthFailure(
          'token',
          'Microsoft Store devolvió un código de autorización no válido.'
        );
      }
      if (this.storeGeneration !== generation || this.session?.profile.xuid !== xuid) {
        return this.state;
      }

      const expiresAt = Date.now() + info.expiresIn * 1000;
      let copied = false;
      try {
        clipboard.writeText(info.userCode);
        copied = true;
      } catch {
        // The dialog has a manual copy button.
      }

      let browserOpened = false;
      try {
        await shell.openExternal(info.verificationUri);
        browserOpened = true;
      } catch {
        // The dialog has an "open again" button.
      }
      if (this.storeGeneration !== generation) {
        return this.state;
      }

      this.setState({
        ...this.state,
        error: undefined,
        storeLogin: {
          active: true,
          userCode: info.userCode,
          verificationUri: info.verificationUri,
          expiresAt,
          browserOpened,
          copied
        }
      });

      void this.pollStoreAuthorization(info, generation, xuid);
      return this.state;
    } catch (error) {
      if (this.storeGeneration !== generation) {
        return this.state;
      }
      this.setState({ ...this.state, storeLogin: undefined });
      throw error;
    }
  }

  async cancelStoreAuthorization(): Promise<AuthState> {
    this.storeGeneration += 1;
    this.setState({ ...this.state, storeLogin: undefined, error: undefined });
    return this.state;
  }

  private failStoreAuthorization(
    generation: number,
    message: string
  ): void {
    if (this.storeGeneration !== generation) {
      return;
    }
    this.setState({
      ...this.state,
      storeLogin: this.state.storeLogin
        ? { ...this.state.storeLogin, error: message }
        : undefined
    });
  }

  private async pollStoreAuthorization(
    info: DeviceCodeInfo,
    generation: number,
    xuid: string
  ): Promise<void> {
    const deadline = Date.now() + info.expiresIn * 1000;
    let interval = info.interval;

    while (Date.now() < deadline) {
      await delay(interval * 1000);
      if (
        this.disposed ||
        this.storeGeneration !== generation ||
        !this.session ||
        this.session.profile.xuid !== xuid
      ) {
        return;
      }

      let response: Response;
      try {
        response = await this.request(
          LIVE_TOKEN_URL,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/x-www-form-urlencoded',
              Accept: 'application/json'
            },
            body: new URLSearchParams({
              client_id: XBOX_CLIENT_ID,
              grant_type: DEVICE_CODE_GRANT,
              device_code: info.deviceCode
            }).toString()
          },
          'Microsoft Store'
        );
      } catch {
        continue;
      }
      if (this.storeGeneration !== generation) {
        return;
      }

      const json = asRecord(await response.json().catch(() => null));
      if (response.ok && json) {
        const accessToken = asString(json.access_token)?.trim();
        if (!accessToken) {
          this.failStoreAuthorization(
            generation,
            'Microsoft Store devolvió una autorización incompleta. Inténtalo de nuevo.'
          );
          return;
        }
        const session = this.session;
        if (!session) {
          return;
        }
        const expiresRaw = Number(json.expires_in);
        session.tokens.collectionsAccessToken = accessToken;
        session.tokens.collectionsRefreshToken = asString(json.refresh_token);
        session.tokens.collectionsExpiresAt =
          Date.now() +
          (Number.isFinite(expiresRaw) && expiresRaw > 0 ? expiresRaw : 3600) *
            1000;
        session.tokens.collectionsClientId = XBOX_CLIENT_ID;
        const userId = asString(json.user_id);
        if (userId) {
          session.tokens.msaUserId = userId;
        }
        await this.persist(session);
        if (this.storeGeneration !== generation) {
          return;
        }
        this.setState({
          ...this.state,
          status: 'signed-in',
          profile: session.profile,
          storeLogin: undefined,
          error: undefined,
          refreshing: false
        });
        this.options.onStoreAuthorized?.();
        return;
      }

      const errorCode = asString(json?.error);
      if (errorCode === 'authorization_pending') {
        continue;
      }
      if (errorCode === 'slow_down') {
        interval += 5;
        continue;
      }
      this.failStoreAuthorization(
        generation,
        deviceCodeErrorInfo(errorCode).message
      );
      return;
    }

    this.failStoreAuthorization(
      generation,
      'El código de autorización de Microsoft Store expiró. Solicita uno nuevo.'
    );
  }

  private async pollDeviceCode(
    info: DeviceCodeInfo,
    epoch: number
  ): Promise<void> {
    const deadline = Date.now() + info.expiresIn * 1000;
    let interval = info.interval;

    while (Date.now() < deadline) {
      await delay(interval * 1000);
      if (this.disposed || this.sessionEpoch !== epoch) {
        return;
      }

      let response: Response;
      try {
        response = await this.request(
          LIVE_TOKEN_URL,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/x-www-form-urlencoded',
              Accept: 'application/json'
            },
            body: new URLSearchParams({
              client_id: XBOX_DEVICE_CLIENT_ID,
              grant_type: DEVICE_CODE_GRANT,
              device_code: info.deviceCode
            }).toString()
          },
          'Microsoft'
        );
      } catch {
        // A transient network failure should not cancel the user's browser
        // sign-in; keep polling until the device code expires.
        continue;
      }
      if (this.sessionEpoch !== epoch) {
        return;
      }

      const json = asRecord(await response.json().catch(() => null));
      if (response.ok && json) {
        const accessToken = asString(json.access_token)?.trim();
        if (!accessToken) {
          this.failDeviceLogin(epoch, {
            code: 'token',
            message:
              'Microsoft devolvió una sesión incompleta. Inténtalo de nuevo.'
          });
          return;
        }

        const expiresRaw = Number(json.expires_in);
        try {
          const next = await this.createSession(
            {
              kind: 'tokens',
              accessToken,
              refreshToken: asString(json.refresh_token),
              expiresIn:
                Number.isFinite(expiresRaw) && expiresRaw > 0
                  ? expiresRaw
                  : 3600,
              userId: asString(json.user_id)
            },
            XBOX_DEVICE_CLIENT_ID
          );
          if (this.sessionEpoch !== epoch) {
            return;
          }
          await this.commitSession(next);
        } catch (error) {
          if (this.sessionEpoch !== epoch) {
            return;
          }
          const failure = toFailure(error);
          this.failDeviceLogin(epoch, {
            code: failure.code,
            message: failure.message
          });
        }
        return;
      }

      const errorCode = asString(json?.error);
      if (errorCode === 'authorization_pending') {
        continue;
      }
      if (errorCode === 'slow_down') {
        interval += 5;
        continue;
      }
      this.failDeviceLogin(epoch, deviceCodeErrorInfo(errorCode));
      return;
    }

    this.failDeviceLogin(epoch, {
      code: 'timeout',
      message:
        'El código de inicio de sesión expiró. Solicita uno nuevo e inténtalo otra vez.'
    });
  }

  private failDeviceLogin(
    epoch: number,
    failure: { code: AuthErrorCode; message: string }
  ): void {
    if (this.sessionEpoch !== epoch) {
      return;
    }
    this.setState({
      status: 'error',
      profile: undefined,
      error: { code: failure.code, message: failure.message },
      browserLogin: undefined,
      deviceLogin: undefined,
      refreshing: false
    });
  }

  async submitBrowserCode(input: string): Promise<AuthState> {
    const redirect = parsePastedRedirect(input);
    if (!redirect) {
      this.setState({
        ...this.state,
        status: 'signing-in',
        error: {
          code: 'token',
          message:
            'Esa dirección no contiene un inicio de sesión válido. Copia la URL completa de la barra del navegador.'
        }
      });
      return this.state;
    }

    if (redirect.kind === 'error') {
      this.pendingState = null;
      const info = liveErrorInfo(redirect.error, redirect.description);
      this.setState({
        status: 'error',
        profile: undefined,
        error: { code: info.code, message: info.message },
        browserLogin: undefined
      });
      return this.state;
    }

    if (
      !this.pendingState ||
      !redirect.state ||
      redirect.state !== this.pendingState
    ) {
      this.setState({
        ...this.state,
        status: 'signing-in',
        error: {
          code: 'token',
          message:
            'La dirección no corresponde a este intento de inicio de sesión. Vuelve a abrir el navegador desde Linuxbox y copia la dirección final.'
        }
      });
      return this.state;
    }

    this.setState({
      ...this.state,
      status: 'signing-in',
      error: undefined,
      browserLogin: undefined
    });

    try {
      const next = await this.createSession(redirect);
      await this.commitSession(next);
      return this.state;
    } catch (error) {
      this.pendingState = null;
      const failure = toFailure(error);
      this.setState({
        status: 'error',
        profile: undefined,
        error: { code: failure.code, message: failure.message },
        browserLogin: undefined
      });
      return this.state;
    }
  }

  async cancelLogin(): Promise<AuthState> {
    this.sessionEpoch += 1;
    this.pendingState = null;
    if (this.loginWindow && !this.loginWindow.isDestroyed()) {
      this.loginWindow.destroy();
    }
    this.loginWindow = null;

    if (this.state.status === 'signing-in' || this.state.status === 'error') {
      this.setState({
        status: this.session ? 'signed-in' : 'signed-out',
        profile: this.session?.profile,
        error: undefined,
        browserLogin: undefined,
        refreshing: false
      });
    }
    return this.state;
  }

  async logout(): Promise<AuthState> {
    this.sessionEpoch += 1;
    this.storeGeneration += 1;
    this.pendingState = null;
    if (this.loginWindow && !this.loginWindow.isDestroyed()) {
      this.loginWindow.destroy();
    }
    this.loginWindow = null;
    this.session = null;
    this.persistOk = false;

    try {
      await fs.rm(this.options.accountFile, { force: true });
    } catch {
      // Signing out locally must succeed even if the account file is gone.
    }

    this.setState({
      status: 'signed-out',
      profile: undefined,
      error: undefined,
      browserLogin: undefined,
      refreshing: false
    });
    return this.state;
  }

  refresh(silent = false): Promise<AuthState> {
    if (!this.session) {
      return Promise.resolve(this.state);
    }
    if (this.refreshInFlight) {
      return this.refreshInFlight;
    }
    this.refreshInFlight = this.doRefresh(silent).finally(() => {
      this.refreshInFlight = null;
    });
    return this.refreshInFlight;
  }

  async refreshAccount(): Promise<AuthState> {
    return this.refresh(false);
  }

  dispose(): void {
    this.disposed = true;
    this.sessionEpoch += 1;
    this.storeGeneration += 1;
    if (this.loginTimer) {
      clearTimeout(this.loginTimer);
      this.loginTimer = null;
    }
    if (this.loginWindow && !this.loginWindow.isDestroyed()) {
      this.loginWindow.destroy();
    }
    this.loginWindow = null;
  }

  private setState(next: AuthState): void {
    if (this.disposed) {
      return;
    }
    this.state = {
      ...next,
      sessionPersisted: Boolean(this.session) && this.canPersist && this.persistOk
    };
    this.options.onChange();
  }

  private openLoginWindow(
    parent: BrowserWindow,
    state: string
  ): Promise<AuthRedirectResult> {
    return new Promise<AuthRedirectResult>((resolve, reject) => {
      const partition = `linuxbox-auth-${randomUUID()}`;
      const authSession = session.fromPartition(partition);
      authSession.setPermissionRequestHandler((_wc, _permission, callback) =>
        callback(false)
      );
      authSession.setPermissionCheckHandler(() => false);
      authSession.on('will-download', (event) => event.preventDefault());

      const win = new BrowserWindow({
        parent,
        modal: true,
        width: 580,
        height: 780,
        minWidth: 440,
        minHeight: 560,
        show: false,
        title: 'Microsoft',
        backgroundColor: '#ffffff',
        autoHideMenuBar: true,
        webPreferences: {
          partition,
          sandbox: true,
          contextIsolation: true,
          nodeIntegration: false,
          webSecurity: true,
          spellcheck: false,
          devTools: false
        }
      });

      this.loginWindow = win;

      win.webContents.setUserAgent(
        `Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${process.versions.chrome} Safari/537.36`
      );
      win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));

      let settled = false;
      let closing = false;

      win.on('close', () => {
        closing = true;
      });

      const cleanupSession = async (): Promise<void> => {
        try {
          await authSession.clearStorageData();
          await authSession.clearCache();
        } catch {
          // The ephemeral partition disappears with the app anyway.
        }
      };

      const settle = (
        result: AuthRedirectResult | null,
        failure?: AuthFailure
      ): void => {
        if (settled) {
          return;
        }
        settled = true;
        if (this.loginTimer) {
          clearTimeout(this.loginTimer);
          this.loginTimer = null;
        }
        this.loginWindow = null;
        if (!win.isDestroyed()) {
          win.destroy();
        }
        void cleanupSession();
        if (failure) {
          reject(failure);
        } else if (result) {
          resolve(result);
        } else {
          reject(new AuthFailure('cancelled', 'Inicio de sesión cancelado.'));
        }
      };

      const handleNavigation = (
        event: Electron.Event,
        rawUrl: string,
        isMainFrame: boolean
      ): void => {
        if (!isMainFrame) {
          return;
        }
        const redirect = parseAuthRedirect(rawUrl);
        if (redirect) {
          event.preventDefault();
          settle(redirect);
          return;
        }
        if (!isAllowedAuthUrl(rawUrl)) {
          event.preventDefault();
        }
      };

      win.webContents.on('will-redirect', (event, rawUrl, _inPlace, isMainFrame) =>
        handleNavigation(event, rawUrl, isMainFrame)
      );
      win.webContents.on('will-navigate', (event, rawUrl) =>
        handleNavigation(event, rawUrl, true)
      );
      win.webContents.on('did-navigate', (_event, rawUrl) => {
        const redirect = parseAuthRedirect(rawUrl);
        if (redirect) {
          settle(redirect);
        }
      });
      win.webContents.on(
        'did-fail-load',
        (_event, errorCode, errorDescription, _validatedUrl, isMainFrame) => {
          if (!isMainFrame || errorCode === -3) {
            return;
          }
          settle(
            null,
            new AuthFailure(
              'network',
              `No se pudo cargar la página de Microsoft. ${errorDescription || 'Comprueba tu conexión e inténtalo de nuevo.'}`
            )
          );
        }
      );
      win.webContents.on('render-process-gone', () => {
        settle(
          null,
          new AuthFailure(
            'unknown',
            'La ventana de Microsoft se cerró de forma inesperada. Inténtalo de nuevo.'
          )
        );
      });
      win.once('ready-to-show', () => {
        if (!win.isDestroyed()) {
          win.show();
          win.focus();
        }
      });
      win.on('closed', () => {
        if (!settled) {
          settle(null, new AuthFailure('cancelled', 'Inicio de sesión cancelado.'));
        }
      });

      this.loginTimer = setTimeout(() => {
        settle(
          null,
          new AuthFailure(
            'timeout',
            'El inicio de sesión tardó demasiado. Cierra la ventana e inténtalo de nuevo.'
          )
        );
      }, LOGIN_TIMEOUT_MS);

      void win.loadURL(buildAuthorizeUrl(state)).catch((error: unknown) => {
        // Closing the window (or an aborted redirect) makes loadURL reject
        // with ERR_ABORTED. That is a cancellation, not a network failure.
        const detail = error instanceof Error ? error.message : String(error);
        const code = (error as { code?: string } | null)?.code;
        if (
          settled ||
          closing ||
          win.isDestroyed() ||
          code === 'ERR_ABORTED' ||
          detail.includes('ERR_ABORTED')
        ) {
          return;
        }
        // Give the close event a chance to run before reporting a load error.
        setTimeout(() => {
          if (settled || closing || win.isDestroyed()) {
            return;
          }
          settle(
            null,
            new AuthFailure(
              'network',
              'No se pudo abrir el inicio de sesión de Microsoft. Comprueba tu conexión.'
            )
          );
        }, 200);
      });
    });
  }

  private async createSession(
    redirect: AuthRedirectTokens,
    clientId: string = XBOX_CLIENT_ID
  ): Promise<StoredSession> {
    const accessToken = redirect.accessToken.trim();
    const auth = await this.authenticateWithXbox(accessToken);
    const profile = await this.fetchProfile(auth);
    return {
      version: 1,
      tokens: {
        accessToken,
        refreshToken: redirect.refreshToken,
        accessExpiresAt: Date.now() + redirect.expiresIn * 1000,
        xstsToken: auth.xstsToken,
        xstsExpiresAt: auth.xstsExpiresAt,
        userHash: auth.userHash,
        clientId,
        msaUserId: redirect.userId
      },
      profile,
      savedAt: new Date().toISOString()
    };
  }

  private async doRefresh(silent: boolean): Promise<AuthState> {
    const current = this.session;
    if (!current) {
      return this.state;
    }
    const epoch = this.sessionEpoch;

    this.setState({
      ...this.state,
      status: 'signed-in',
      profile: current.profile,
      refreshing: true,
      error: undefined
    });

    try {
      let accessToken = current.tokens.accessToken;
      let refreshToken = current.tokens.refreshToken;
      let accessExpiresAt = current.tokens.accessExpiresAt;

      if (refreshToken) {
        const refreshed = await this.refreshLiveToken(
          refreshToken,
          current.tokens.clientId ?? XBOX_CLIENT_ID
        );
        accessToken = refreshed.accessToken;
        refreshToken = refreshed.refreshToken ?? refreshToken;
        accessExpiresAt = Date.now() + refreshed.expiresIn * 1000;
        if (refreshed.userId) {
          current.tokens.msaUserId = refreshed.userId;
        }
      } else if (accessExpiresAt <= Date.now() + 60_000) {
        throw new AuthFailure(
          'token',
          'La sesión de Microsoft expiró. Inicia sesión de nuevo.'
        );
      }

      const auth = await this.authenticateWithXbox(accessToken);
      const profile = await this.fetchProfile(auth);
      const next: StoredSession = {
        version: 1,
        tokens: {
          accessToken,
          refreshToken,
          accessExpiresAt,
          xstsToken: auth.xstsToken,
          xstsExpiresAt: auth.xstsExpiresAt,
          userHash: auth.userHash,
          clientId: current.tokens.clientId,
          msaUserId: current.tokens.msaUserId,
          collectionsAccessToken: current.tokens.collectionsAccessToken,
          collectionsRefreshToken: current.tokens.collectionsRefreshToken,
          collectionsExpiresAt: current.tokens.collectionsExpiresAt,
          collectionsClientId: current.tokens.collectionsClientId
        },
        profile,
        savedAt: new Date().toISOString()
      };

      if (this.sessionEpoch !== epoch || this.session !== current) {
        return this.state;
      }

      this.session = next;
      await this.persist(next);
      if (this.sessionEpoch !== epoch || this.session !== next) {
        // A logout happened while the refresh was being written. Do not let a
        // stale background refresh resurrect the session.
        if (!this.session) {
          await fs
            .rm(this.options.accountFile, { force: true })
            .catch(() => undefined);
        }
        return this.state;
      }
      this.setState({
        status: 'signed-in',
        profile,
        refreshing: false,
        error: undefined,
        browserLogin: undefined
      });
      return this.state;
    } catch (error) {
      if (this.sessionEpoch !== epoch) {
        return this.state;
      }
      const failure = toFailure(error);
      if (failure.code === 'network' && this.session) {
        this.setState({
          ...this.state,
          status: 'signed-in',
          profile: current.profile,
          refreshing: false,
          error: silent ? undefined : { code: failure.code, message: failure.message }
        });
        return this.state;
      }

      this.session = null;
      try {
        await fs.rm(this.options.accountFile, { force: true });
      } catch {
        // Nothing else to clean up.
      }
      this.setState({
        status: 'signed-out',
        profile: undefined,
        refreshing: false,
        browserLogin: undefined,
        error: silent ? undefined : { code: failure.code, message: failure.message }
      });
      return this.state;
    }
  }

  private refreshLiveToken(
    refreshToken: string,
    clientId: string = XBOX_CLIENT_ID
  ): Promise<LiveTokenResult> {
    return this.refreshTokenForScope(refreshToken, clientId, AUTH_SCOPE, true);
  }

  private async refreshTokenForScope(
    refreshToken: string,
    clientId: string,
    scope: string,
    includeRedirectUri: boolean
  ): Promise<LiveTokenResult> {
    const body = new URLSearchParams({
      client_id: clientId,
      grant_type: 'refresh_token',
      refresh_token: refreshToken,
      scope
    });
    if (includeRedirectUri) {
      body.set('redirect_uri', AUTH_REDIRECT_URI);
    }

    const response = await this.request(
      LIVE_TOKEN_URL,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          Accept: 'application/json'
        },
        body: body.toString()
      },
      'Microsoft'
    );

    const json = asRecord(await response.json().catch(() => null));
    if (!response.ok || !json) {
      const info = liveErrorInfo(
        asString(json?.error) ?? 'token',
        asString(json?.error_description)
      );
      throw new AuthFailure(
        info.code === 'cancelled' ? 'token' : info.code,
        info.message
      );
    }

    const accessToken = asString(json.access_token);
    if (!accessToken) {
      throw new AuthFailure(
        'token',
        'Microsoft no devolvió un token válido. Inicia sesión de nuevo.'
      );
    }

    const expiresRaw = Number(json.expires_in);
    return {
      accessToken: accessToken.trim(),
      refreshToken: asString(json.refresh_token),
      expiresIn:
        Number.isFinite(expiresRaw) && expiresRaw > 0 ? expiresRaw : 3600,
      userId: asString(json.user_id)
    };
  }

  private async requestXblUserToken(accessToken: string): Promise<string> {
    const requestXbl = (ticket: string): Promise<Response> =>
      this.request(
        XBL_USER_AUTH_URL,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
            'x-xbl-contract-version': '1'
          },
          body: JSON.stringify({
            Properties: {
              AuthMethod: 'RPS',
              SiteName: 'user.auth.xboxlive.com',
              RpsTicket: ticket
            },
            RelyingParty: 'http://auth.xboxlive.com',
            TokenType: 'JWT'
          })
        },
        'Xbox Live'
      );

    const token = accessToken.trim();
    // Classic MSA tokens need "t="; Azure-style JWTs need "d=". Try the most
    // likely form first and keep the fallbacks for Xbox variations.
    const tickets = rpsTicketCandidates(token);
    let xblJson: Record<string, unknown> | null = null;
    let lastStatus = 0;
    let lastXErr: number | undefined;
    let sawForbidden = false;

    for (const ticket of tickets) {
      const response = await requestXbl(ticket);
      lastStatus = response.status;

      if (response.ok) {
        const parsed = asRecord(await response.json().catch(() => null));
        if (parsed) {
          xblJson = parsed;
          break;
        }
        continue;
      }

      if (response.status === 403) {
        sawForbidden = true;
      }
      const errorJson = asRecord(await response.json().catch(() => null));
      const xerr = Number(errorJson?.XErr);
      if (Number.isFinite(xerr) && xerr > 0) {
        lastXErr = xerr;
      }
      if (
        response.status !== 400 &&
        response.status !== 401 &&
        response.status !== 403
      ) {
        break;
      }
    }

    if (!xblJson) {
      if (lastXErr) {
        const info = xstsErrorInfo(lastXErr);
        throw new AuthFailure(info.code, info.message);
      }
      if (sawForbidden) {
        throw new AuthFailure(
          'token',
          'Xbox Live rechazó la cuenta (HTTP 403). Comprueba que usas una cuenta Microsoft personal con un perfil de Xbox activo en xbox.com, que no es una cuenta de trabajo/escuela y que no está restringida. Si el problema continúa, prueba el método manual de URL.'
        );
      }
      throw new AuthFailure(
        'token',
        `Xbox Live rechazó el inicio de sesión de Microsoft${
          lastStatus ? ` (HTTP ${lastStatus})` : ''
        }. Vuelve a intentarlo.`
      );
    }

    const xblToken = asString(xblJson.Token);
    if (!xblToken) {
      throw new AuthFailure(
        'token',
        'Xbox Live no devolvió un token de usuario. Vuelve a intentarlo.'
      );
    }
    return xblToken;
  }

  private async requestXstsForRelyingParty(
    xblToken: string,
    relyingParty: string
  ): Promise<XboxAuthResult> {
    const xstsResponse = await this.request(
      XSTS_AUTH_URL,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'x-xbl-contract-version': '1'
        },
        body: JSON.stringify({
          Properties: {
            SandboxId: 'RETAIL',
            UserTokens: [xblToken]
          },
          RelyingParty: relyingParty,
          TokenType: 'JWT'
        })
      },
      'Xbox Live'
    );

    const xstsJson = asRecord(await xstsResponse.json().catch(() => null));
    if (!xstsResponse.ok || !xstsJson) {
      const xerr = Number(xstsJson?.XErr);
      if (Number.isFinite(xerr) && xerr > 0) {
        const info = xstsErrorInfo(xerr);
        throw new AuthFailure(info.code, info.message);
      }
      throw new AuthFailure(
        'token',
        'Xbox Live no pudo autorizar esta cuenta. Inicia sesión de nuevo.'
      );
    }

    const xstsToken = asString(xstsJson.Token);
    const claims = asRecord(xstsJson.DisplayClaims);
    const xui = Array.isArray(claims?.xui) ? claims.xui[0] : undefined;
    const xuiRecord = asRecord(xui);
    const userHash = asString(xuiRecord?.uhs);
    // The licensing relying party returns uhs but not always xid/XUID.
    // Callers that need the XUID (the normal xboxlive.com flow) get it here;
    // the Store licensing flow only needs uhs + token.
    const xuid = asString(xuiRecord?.xid) ?? '';
    if (!xstsToken || !userHash) {
      throw new AuthFailure(
        'token',
        'Xbox Live devolvió una respuesta incompleta. Inténtalo de nuevo.'
      );
    }

    const notAfter = Date.parse(asString(xstsJson.NotAfter) ?? '');
    return {
      xstsToken,
      xstsExpiresAt: Number.isFinite(notAfter)
        ? notAfter
        : Date.now() + 60 * 60 * 1000,
      userHash,
      xuid,
      onlinePrivileges: parseXboxPrivileges(xui)
    };
  }

  private async authenticateWithXbox(accessToken: string): Promise<XboxAuthResult> {
    const xblToken = await this.requestXblUserToken(accessToken);
    return this.requestXstsForRelyingParty(xblToken, 'http://xboxlive.com');
  }

  private async fetchProfile(auth: XboxAuthResult): Promise<XboxProfile> {
    const url = new URL(PROFILE_URL);
    url.searchParams.set(
      'settings',
      'Gamertag,GameDisplayPicRaw,Gamerscore,AccountTier,XboxOneRep,PreferredColor'
    );

    try {
      const response = await this.request(
        url.toString(),
        {
          headers: {
            Authorization: `XBL3.0 x=${auth.userHash};${auth.xstsToken}`,
            Accept: 'application/json',
            'Accept-Language': 'es-ES,es;q=0.9,en;q=0.8',
            'x-xbl-contract-version': '3'
          }
        },
        'el perfil de Xbox'
      );
      if (!response.ok) {
        return fallbackProfile(auth.xuid);
      }

      const json = asRecord(await response.json().catch(() => null));
      const users = Array.isArray(json?.profileUsers) ? json.profileUsers : [];
      const user = asRecord(users[0]);
      const settings = Array.isArray(user?.settings) ? user.settings : [];
      const values = new Map<string, string>();
      for (const item of settings) {
        const entry = asRecord(item);
        const id = asString(entry?.id);
        const value = asString(entry?.value);
        if (id && value) {
          values.set(id, value);
        }
      }

      const gamertag = values.get('Gamertag');
      if (!gamertag) {
        return fallbackProfile(auth.xuid);
      }

      return {
        xuid: asString(user?.id) ?? auth.xuid,
        gamertag,
        gamerscore: values.get('Gamerscore') ?? '0',
        avatarUrl: values.get('GameDisplayPicRaw'),
        accountTier: values.get('AccountTier'),
        reputation: values.get('XboxOneRep')
      };
    } catch {
      return fallbackProfile(auth.xuid);
    }
  }

  private assertRedirectState(redirect: AuthRedirectTokens): void {
    if (
      !this.pendingState ||
      !redirect.state ||
      redirect.state !== this.pendingState
    ) {
      throw new AuthFailure(
        'token',
        'La respuesta de Microsoft no corresponde a este intento de inicio de sesión. Inténtalo de nuevo desde Linuxbox.'
      );
    }
  }

  private async commitSession(next: StoredSession): Promise<void> {
    this.pendingState = null;
    this.session = next;
    await this.persist(next);
    this.setState({
      status: 'signed-in',
      profile: next.profile,
      error: undefined,
      refreshing: false,
      browserLogin: undefined
    });
  }

  private async persist(next: StoredSession): Promise<void> {
    if (!this.canPersist) {
      this.persistOk = false;
      return;
    }
    try {
      const ciphertext = safeStorage
        .encryptString(JSON.stringify(next))
        .toString('base64');
      await writeJsonAtomic(
        this.options.accountFile,
        { version: 1, ciphertext } satisfies StoredEnvelope,
        0o600
      );
      this.persistOk = true;
    } catch {
      this.persistOk = false;
    }
  }

  private async request(
    url: string,
    init: RequestInit,
    service: string
  ): Promise<Response> {
    try {
      return await net.fetch(url, init);
    } catch {
      throw new AuthFailure(
        'network',
        `No se pudo conectar con ${service}. Comprueba tu conexión e inténtalo de nuevo.`
      );
    }
  }
}

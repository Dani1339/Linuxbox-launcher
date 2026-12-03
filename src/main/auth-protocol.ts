import type { AuthErrorCode } from '../shared/types.js';

/**
 * Public Xbox (Microsoft account) OAuth client. This is the client Microsoft
 * uses for its own Xbox web sign-in; it is a public client and does not use a
 * secret. It can be overridden for testing without touching the source.
 */
export const XBOX_CLIENT_ID =
  process.env.LINUXBOX_XBOX_CLIENT_ID?.trim() || '0000000048093EE3';

/**
 * Public first-party Xbox client used for the device-code flow. The web client
 * above is used for the embedded/browser implicit flow; device-code tokens are
 * exchanged through the RPS/XSTS path and this client is known to support it.
 */
export const XBOX_DEVICE_CLIENT_ID =
  process.env.LINUXBOX_XBOX_DEVICE_CLIENT_ID?.trim() || '00000000497C1B94';

export const AUTH_SCOPE = 'service::user.auth.xboxlive.com::MBI_SSL';
export const AUTH_REDIRECT_URI = 'https://login.live.com/oauth20_desktop.srf';
export const AUTH_REDIRECT_HOST = 'login.live.com';
export const AUTH_REDIRECT_PATH = '/oauth20_desktop.srf';

const AUTHORIZE_URL = 'https://login.live.com/oauth20_authorize.srf';

/** Hosts the embedded Microsoft sign-in window is allowed to visit. */
export const ALLOWED_AUTH_HOSTS = new Set([
  'login.live.com',
  'account.live.com',
  'signup.live.com',
  'login.microsoftonline.com',
  'login.microsoft.com',
  'account.microsoft.com',
  'sisu.xboxlive.com'
]);

export function buildAuthorizeUrl(
  state?: string,
  locale: 'en' | 'es' = 'es'
): string {
  const url = new URL(AUTHORIZE_URL);
  url.searchParams.set('client_id', XBOX_CLIENT_ID);
  url.searchParams.set('redirect_uri', AUTH_REDIRECT_URI);
  url.searchParams.set('response_type', 'token');
  url.searchParams.set('display', 'touch');
  url.searchParams.set('scope', AUTH_SCOPE);
  url.searchParams.set('locale', locale);
  if (state) {
    url.searchParams.set('state', state);
  }
  return url.toString();
}

export function isAllowedAuthUrl(raw: string): boolean {
  try {
    const url = new URL(raw);
    return (
      url.protocol === 'https:' &&
      !url.username &&
      !url.password &&
      !url.port &&
      ALLOWED_AUTH_HOSTS.has(url.hostname)
    );
  } catch {
    return false;
  }
}

export interface AuthRedirectTokens {
  kind: 'tokens';
  accessToken: string;
  refreshToken?: string;
  expiresIn: number;
  state?: string;
  /** Microsoft account id (PUID) returned by the token endpoint. */
  userId?: string;
}

export interface AuthRedirectError {
  kind: 'error';
  error: string;
  description?: string;
  state?: string;
}

export type AuthRedirectResult = AuthRedirectTokens | AuthRedirectError;

/**
 * Recognises the final Microsoft redirect and extracts the implicit-flow
 * tokens from its fragment. Returns null for any other URL.
 */
export function parseAuthRedirect(raw: string): AuthRedirectResult | null {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }

  if (
    url.protocol !== 'https:' ||
    url.username ||
    url.password ||
    url.port ||
    url.hostname !== AUTH_REDIRECT_HOST ||
    url.pathname !== AUTH_REDIRECT_PATH
  ) {
    return null;
  }

  const fragment = new URLSearchParams(url.hash.replace(/^#/, ''));
  const query = url.searchParams;
  const state = fragment.get('state') ?? query.get('state') ?? undefined;

  const error = fragment.get('error') ?? query.get('error');
  if (error) {
    return {
      kind: 'error',
      error,
      description:
        fragment.get('error_description') ??
        query.get('error_description') ??
        undefined,
      state
    };
  }

  const accessToken = fragment.get('access_token');
  if (!accessToken) {
    return null;
  }

  const expiresInRaw = Number(fragment.get('expires_in'));
  return {
    kind: 'tokens',
    accessToken,
    refreshToken: fragment.get('refresh_token') ?? undefined,
    expiresIn:
      Number.isFinite(expiresInRaw) && expiresInRaw > 0 ? expiresInRaw : 3600,
    state,
    userId:
      fragment.get('user_id') ?? query.get('user_id') ?? undefined
  };
}

/**
 * Accepts either a full redirect URL or the query/fragment part of it, which
 * is what a user can copy from the browser fallback.
 */
export function parsePastedRedirect(input: string): AuthRedirectResult | null {
  const value = input.trim();
  if (!value) {
    return null;
  }

  const direct = parseAuthRedirect(value);
  if (direct) {
    return direct;
  }

  // The browser may strip the scheme/host when copying, or the user may paste
  // only the fragment. Normalise both shapes onto the expected redirect URL.
  const suffix = value.replace(/^#/, '');
  if (suffix.includes('access_token=') || suffix.includes('error=')) {
    return parseAuthRedirect(`${AUTH_REDIRECT_URI}#${suffix}`);
  }

  return null;
}

export interface XstsErrorInfo {
  code: AuthErrorCode;
  message: string;
}

const XSTS_ERRORS: Record<number, XstsErrorInfo> = {
  2148916227: {
    code: 'suspended',
    message: 'Esta cuenta está suspendida de Xbox Live. Revisa el estado de la cuenta en xbox.com.'
  },
  2148916229: {
    code: 'suspended',
    message: 'Esta cuenta está suspendida. Revisa el estado de la cuenta en account.microsoft.com.'
  },
  2148916233: {
    code: 'no-xbox-profile',
    message:
      'Esta cuenta de Microsoft todavía no tiene un perfil de Xbox. Créalo en xbox.com y vuelve a intentarlo.'
  },
  2148916234: {
    code: 'terms',
    message:
      'La cuenta necesita aceptar los términos de Xbox Live. Inicia sesión en xbox.com para continuar.'
  },
  2148916235: {
    code: 'region',
    message: 'Xbox Live no está disponible en el país o la región de esta cuenta.'
  },
  2148916236: {
    code: 'child-account',
    message:
      'Esta cuenta pertenece a un menor y necesita la aprobación de un adulto del grupo familiar.'
  },
  2148916237: {
    code: 'child-account',
    message:
      'La configuración familiar de esta cuenta no permite iniciar sesión en Xbox Live.'
  },
  2148916238: {
    code: 'child-account',
    message:
      'Esta cuenta pertenece a un menor. Un adulto del grupo familiar debe unirla a Microsoft Family.'
  }
};

export function xstsErrorInfo(xerr: number): XstsErrorInfo {
  return (
    XSTS_ERRORS[xerr] ?? {
      code: 'unknown',
      message: `Xbox Live rechazó el inicio de sesión (código ${xerr}).`
    }
  );
}

/**
 * Xbox accepts different RPS ticket prefixes depending on the Microsoft token
 * format. JWTs (Azure-style, starting with "eyJ") use "d="; classic MSA
 * access tokens use "t=". Keep the other forms as fallbacks.
 */
export function rpsTicketCandidates(accessToken: string): string[] {
  const token = accessToken.trim();
  if (!token) {
    return [];
  }
  if (token.startsWith('d=') || token.startsWith('t=')) {
    return [token];
  }
  const primary = token.startsWith('eyJ') ? `d=${token}` : `t=${token}`;
  const secondary = token.startsWith('eyJ') ? `t=${token}` : `d=${token}`;
  return [primary, secondary, token];
}

export interface DeviceCodeInfo {
  userCode: string;
  deviceCode: string;
  verificationUri: string;
  interval: number;
  expiresIn: number;
}

const DEVICE_VERIFICATION_HOSTS = new Set([
  'www.microsoft.com',
  'microsoft.com',
  'login.live.com',
  'login.microsoft.com'
]);

export function parseDeviceCodeResponse(value: unknown): DeviceCodeInfo | null {
  if (!value || typeof value !== 'object') {
    return null;
  }
  const record = value as Record<string, unknown>;
  const readString = (key: string): string | undefined =>
    typeof record[key] === 'string' && record[key]
      ? (record[key] as string)
      : undefined;

  const userCode = readString('user_code');
  const deviceCode = readString('device_code');
  const verificationUri = readString('verification_uri');
  if (!userCode || !deviceCode || !verificationUri) {
    return null;
  }

  const interval = Number(record.interval);
  const expiresIn = Number(record.expires_in);
  return {
    userCode,
    deviceCode,
    verificationUri,
    interval:
      Number.isFinite(interval) && interval >= 1 ? interval : 5,
    expiresIn:
      Number.isFinite(expiresIn) && expiresIn > 0 ? expiresIn : 900
  };
}

export function isAllowedDeviceVerificationUri(raw: string): boolean {
  try {
    const url = new URL(raw);
    return (
      url.protocol === 'https:' &&
      !url.username &&
      !url.password &&
      !url.port &&
      DEVICE_VERIFICATION_HOSTS.has(url.hostname)
    );
  } catch {
    return false;
  }
}

export function deviceCodeErrorInfo(error: string | undefined): XstsErrorInfo {
  switch (error) {
    case 'expired_token':
      return {
        code: 'timeout',
        message:
          'El código de inicio de sesión expiró. Solicita uno nuevo e inténtalo otra vez.'
      };
    case 'access_denied':
    case 'authorization_declined':
      return {
        code: 'cancelled',
        message: 'Has cancelado el inicio de sesión en el navegador.'
      };
    case 'invalid_grant':
    case 'bad_verification_code':
      return {
        code: 'token',
        message:
          'Microsoft rechazó ese código. Solicita uno nuevo e inténtalo de nuevo.'
      };
    default:
      return {
        code: 'token',
        message:
          'Microsoft no pudo completar el inicio de sesión con ese código. Inténtalo de nuevo.'
      };
  }
}

export function liveErrorInfo(error: string, description?: string): XstsErrorInfo {
  if (error === 'access_denied') {
    return {
      code: 'cancelled',
      message: 'Inicio de sesión cancelado en la ventana de Microsoft.'
    };
  }
  if (error === 'invalid_grant') {
    return {
      code: 'token',
      message:
        'La sesión de Microsoft expiró o fue revocada. Inicia sesión de nuevo.'
    };
  }
  return {
    code: 'token',
    message:
      description?.replace(/\+/g, ' ') ??
      'Microsoft no pudo completar el inicio de sesión. Inténtalo de nuevo.'
  };
}

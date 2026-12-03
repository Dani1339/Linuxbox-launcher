import { describe, expect, it } from 'vitest';
import {
  XBOX_CLIENT_ID,
  buildAuthorizeUrl,
  deviceCodeErrorInfo,
  isAllowedAuthUrl,
  isAllowedDeviceVerificationUri,
  liveErrorInfo,
  parseAuthRedirect,
  parseDeviceCodeResponse,
  parsePastedRedirect,
  rpsTicketCandidates,
  xstsErrorInfo
} from './auth-protocol';

const REDIRECT =
  'https://login.live.com/oauth20_desktop.srf#access_token=M.R3_BAY.test&token_type=bearer&expires_in=3600&scope=service%3A%3Auser.auth.xboxlive.com%3A%3AMBI_SSL&refresh_token=M.R3_BAY.refresh&state=state-123&user_id=00000000ABCDEF01';

describe('buildAuthorizeUrl', () => {
  it('builds the Xbox web sign-in URL with CSRF state', () => {
    const url = new URL(buildAuthorizeUrl('state-123'));
    expect(url.origin).toBe('https://login.live.com');
    expect(url.pathname).toBe('/oauth20_authorize.srf');
    expect(url.searchParams.get('client_id')).toBe(XBOX_CLIENT_ID);
    expect(url.searchParams.get('response_type')).toBe('token');
    expect(url.searchParams.get('redirect_uri')).toBe(
      'https://login.live.com/oauth20_desktop.srf'
    );
    expect(url.searchParams.get('scope')).toBe(
      'service::user.auth.xboxlive.com::MBI_SSL'
    );
    expect(url.searchParams.get('state')).toBe('state-123');
    expect(url.searchParams.get('locale')).toBe('es');
  });

  it('uses the selected interface language for the Microsoft page', () => {
    const url = new URL(buildAuthorizeUrl('state-123', 'en'));
    expect(url.searchParams.get('locale')).toBe('en');
  });
});

describe('isAllowedAuthUrl', () => {
  it('allows Microsoft sign-in hosts over HTTPS', () => {
    expect(
      isAllowedAuthUrl('https://login.live.com/oauth20_authorize.srf')
    ).toBe(true);
    expect(isAllowedAuthUrl('https://account.live.com/proofs/Manage')).toBe(
      true
    );
    expect(isAllowedAuthUrl('https://signup.live.com/signup')).toBe(true);
    expect(
      isAllowedAuthUrl('https://login.microsoftonline.com/consumers/oauth2')
    ).toBe(true);
  });

  it('rejects non-HTTPS, foreign hosts, ports and credentials', () => {
    expect(isAllowedAuthUrl('http://login.live.com/')).toBe(false);
    expect(isAllowedAuthUrl('https://login.live.com.evil.test/')).toBe(false);
    expect(isAllowedAuthUrl('https://evil.test/login.live.com')).toBe(false);
    expect(isAllowedAuthUrl('https://login.live.com:8443/')).toBe(false);
    expect(isAllowedAuthUrl('https://user:pass@login.live.com/')).toBe(false);
  });
});

describe('parseAuthRedirect', () => {
  it('extracts implicit tokens, refresh token and state', () => {
    const result = parseAuthRedirect(REDIRECT);
    expect(result).toEqual({
      kind: 'tokens',
      accessToken: 'M.R3_BAY.test',
      refreshToken: 'M.R3_BAY.refresh',
      expiresIn: 3600,
      state: 'state-123',
      userId: '00000000ABCDEF01'
    });
  });

  it('ignores unrelated URLs', () => {
    expect(
      parseAuthRedirect('https://example.com/oauth20_desktop.srf#access_token=x')
    ).toBeNull();
    expect(
      parseAuthRedirect('https://login.live.com/oauth20_authorize.srf#x=1')
    ).toBeNull();
  });

  it('extracts OAuth errors', () => {
    const result = parseAuthRedirect(
      'https://login.live.com/oauth20_desktop.srf?error=access_denied&error_description=User%20cancelled&state=state-123'
    );
    expect(result).toMatchObject({
      kind: 'error',
      error: 'access_denied',
      description: 'User cancelled',
      state: 'state-123'
    });
  });

  it('rejects redirect URLs with a port or credentials', () => {
    expect(
      parseAuthRedirect(
        'https://login.live.com:8443/oauth20_desktop.srf#access_token=x'
      )
    ).toBeNull();
    expect(
      parseAuthRedirect(
        'https://user:pass@login.live.com/oauth20_desktop.srf#access_token=x'
      )
    ).toBeNull();
  });
});

describe('parsePastedRedirect', () => {
  it('accepts a full URL and a bare fragment', () => {
    expect(parsePastedRedirect(REDIRECT)).toMatchObject({
      kind: 'tokens',
      state: 'state-123'
    });
    expect(
      parsePastedRedirect(
        '#access_token=token&expires_in=1800&refresh_token=refresh&state=s'
      )
    ).toMatchObject({
      kind: 'tokens',
      accessToken: 'token',
      expiresIn: 1800,
      state: 's'
    });
  });

  it('returns null for unrelated text', () => {
    expect(parsePastedRedirect('hola')).toBeNull();
    expect(parsePastedRedirect('https://example.com/?code=123')).toBeNull();
  });
});

describe('device code flow', () => {
  it('parses a device authorization response', () => {
    expect(
      parseDeviceCodeResponse({
        user_code: '7J7PBUFV',
        device_code: 'device-secret',
        verification_uri: 'https://www.microsoft.com/link',
        interval: 5,
        expires_in: 900
      })
    ).toEqual({
      userCode: '7J7PBUFV',
      deviceCode: 'device-secret',
      verificationUri: 'https://www.microsoft.com/link',
      interval: 5,
      expiresIn: 900
    });
  });

  it('rejects incomplete responses and applies safe defaults', () => {
    expect(parseDeviceCodeResponse(null)).toBeNull();
    expect(
      parseDeviceCodeResponse({
        device_code: 'device-secret',
        verification_uri: 'https://www.microsoft.com/link'
      })
    ).toBeNull();
    expect(
      parseDeviceCodeResponse({
        user_code: 'ABC',
        device_code: 'device-secret',
        verification_uri: 'https://www.microsoft.com/link',
        interval: 0,
        expires_in: -1
      })
    ).toMatchObject({ interval: 5, expiresIn: 900 });
  });

  it('only allows HTTPS Microsoft verification pages', () => {
    expect(
      isAllowedDeviceVerificationUri('https://www.microsoft.com/link')
    ).toBe(true);
    expect(
      isAllowedDeviceVerificationUri('https://login.live.com/device')
    ).toBe(true);
    expect(isAllowedDeviceVerificationUri('http://www.microsoft.com/link')).toBe(
      false
    );
    expect(
      isAllowedDeviceVerificationUri('https://www.microsoft.com.evil.test/link')
    ).toBe(false);
    expect(
      isAllowedDeviceVerificationUri('https://www.microsoft.com:8443/link')
    ).toBe(false);
  });

  it('maps polling failures to useful messages', () => {
    expect(deviceCodeErrorInfo('expired_token').code).toBe('timeout');
    expect(deviceCodeErrorInfo('access_denied').code).toBe('cancelled');
    expect(deviceCodeErrorInfo('bad_verification_code').code).toBe('token');
    expect(deviceCodeErrorInfo('unexpected').code).toBe('token');
  });
});

describe('RPS ticket format', () => {
  it('uses t= for classic MSA tokens and d= for JWTs', () => {
    expect(rpsTicketCandidates('EwAIA+pvBAAUK')).toEqual([
      't=EwAIA+pvBAAUK',
      'd=EwAIA+pvBAAUK',
      'EwAIA+pvBAAUK'
    ]);
    expect(rpsTicketCandidates('eyJhbGciOiJSUzI1NiJ9.payload.sig')).toEqual([
      'd=eyJhbGciOiJSUzI1NiJ9.payload.sig',
      't=eyJhbGciOiJSUzI1NiJ9.payload.sig',
      'eyJhbGciOiJSUzI1NiJ9.payload.sig'
    ]);
    expect(rpsTicketCandidates('t=already')).toEqual(['t=already']);
  });
});

describe('Xbox error messages', () => {
  it('maps the common XSTS account errors', () => {
    expect(xstsErrorInfo(2148916233).code).toBe('no-xbox-profile');
    expect(xstsErrorInfo(2148916235).code).toBe('region');
    expect(xstsErrorInfo(2148916238).code).toBe('child-account');
    expect(xstsErrorInfo(999).code).toBe('unknown');
  });

  it('maps access_denied to a cancellation', () => {
    expect(liveErrorInfo('access_denied').code).toBe('cancelled');
    expect(liveErrorInfo('invalid_grant').code).toBe('token');
  });
});

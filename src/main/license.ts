import { net } from 'electron';
import { randomUUID } from 'node:crypto';
import type { StoreAuthContext } from './auth.js';

const LICENSING_URL =
  'https://licensing.mp.microsoft.com/v7.0/licenses/content';
const REQUEST_TIMEOUT_MS = 30_000;

const CLIENT_CHALLENGE =
  'PD94bWwgdmVyc2lvbj0iMS4wIiBlbmNvZGluZz0idXRmLTgiID8+PENsaWVudENoYWxsZW5nZSB4bWxuczp4c2k9Imh0dHA6Ly93d3cudzMub3JnLzIwMDEvWE1MU2NoZW1hLWluc3RhbmNlIiB4bWxuczp4c2Q9Imh0dHA6Ly93d3cudzMub3JnLzIwMDEvWE1MU2NoZW1hIiB4bWxucz0iaHR0cDovL3NjaGVtYXMubWljcm9zb2Z0LmNvbS9vbmVzdG9yZS9zZWN1cml0eS9rbWtzL0xpY1JlcS92MSIgVmVyc2lvbj0iMiI+PExpY2Vuc2VQcm90b2NvbFZlcnNpb24+NTwvTGljZW5zZVByb3RvY29sVmVyc2lvbj48U2lnbmluZ0tleVZlcnNpb24+MTwvU2lnbmluZ0tleVZlcnNpb24+PENsaWVudFZlcnNpb24+MjwvQ2xpZW50VmVyc2lvbj48L0NsaWVudENoYWxsZW5nZT4=';

export type LicenseProbe =
  | { status: 'ready'; keys: number }
  | { status: 'device-required'; message: string }
  | { status: 'unauthorized'; message: string }
  | { status: 'error'; message: string };

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function asString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

export async function probeContentLicense(
  auth: StoreAuthContext,
  contentId: string,
  market = 'US'
): Promise<LicenseProbe> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  let response: Response;
  try {
    response = await net.fetch(LICENSING_URL, {
      method: 'POST',
      headers: {
        from: 'XboxLicenseManager',
        Authorization: auth.accessToken,
        'user-agent':
          'XboxLm-PC/Microsoft.GamingServices_32.107.4002.0_x64__8wekyb3d8bbwe',
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'MS-CV': `${randomUUID()}.0`
      },
      body: JSON.stringify({
        contentId,
        market,
        clientChallenge: CLIENT_CHALLENGE,
        concurrencyMode: 'Rude',
        licenseVersion: 4,
        needKey: true,
        keyOnly: true,
        deviceContext: {
          hardwareManufacturer: 'Public',
          hardwareType: 'Public',
          mobileOperator: 'Public'
        },
        users: {
          [randomUUID()]: [
            {
              identityType: 'Msa',
              identityValue: auth.accessToken,
              localTicketReference: auth.msaUserId
            }
          ]
        }
      }),
      signal: controller.signal
    });
  } catch (error) {
    const aborted =
      error instanceof Error && error.name.toLowerCase().includes('abort');
    return {
      status: 'error',
      message: aborted
        ? 'Microsoft tardó demasiado en responder al servicio de licencias.'
        : 'No se pudo conectar con el servicio de licencias de Microsoft.'
    };
  } finally {
    clearTimeout(timer);
  }

  let payload: Record<string, unknown> | null = null;
  try {
    payload = asRecord(await response.json());
  } catch {
    payload = null;
  }

  if (response.ok && payload) {
    const license = asRecord(payload.license ?? payload.License);
    const keys = asArray(license?.keys ?? license?.Keys);
    return { status: 'ready', keys: keys.length };
  }

  const inner = asRecord(payload?.innererror ?? payload?.innerError);
  const code = asString(inner?.code);
  if (code === 'DeviceEkbRequired' || code === 'DeviceIdRequired') {
    return {
      status: 'device-required',
      message:
        'Microsoft exige la licencia de dispositivo (EKB) para descifrar el paquete. La descarga puede completarse, pero la instalación quedará pendiente hasta resolver esa licencia.'
    };
  }
  if (response.status === 401 || response.status === 403) {
    return {
      status: 'unauthorized',
      message:
        'La licencia de Microsoft Store no autorizó esta descarga. Vuelve a autorizar Store desde la biblioteca.'
    };
  }

  return {
    status: 'error',
    message: code
      ? `Microsoft rechazó la licencia (${code}).`
      : `Microsoft rechazó la licencia (HTTP ${response.status}).`
  };
}

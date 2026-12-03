import type { InstallStatus } from '../../shared/types';
import {
  localeFor,
  translate,
  type Language
} from '../../shared/i18n';

export function formatBytes(
  value: number | undefined,
  language: Language = 'es'
): string {
  if (!value || !Number.isFinite(value) || value <= 0) {
    return '—';
  }
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let size = value;
  let unit = 0;
  while (size >= 1000 && unit < units.length - 1) {
    size /= 1000;
    unit += 1;
  }
  return `${new Intl.NumberFormat(localeFor(language), {
    maximumFractionDigits: size >= 100 ? 0 : 1
  }).format(size)} ${units[unit]}`;
}

export function installStatusLabel(
  status: InstallStatus,
  language: Language = 'es'
): string {
  switch (status) {
    case 'queued':
      return translate(language, 'En cola');
    case 'resolving':
      return translate(language, 'Resolviendo paquete');
    case 'downloading':
      return translate(language, 'Descargando');
    case 'paused':
      return translate(language, 'En pausa');
    case 'installing':
      return translate(language, 'Instalando');
    case 'downloaded':
      return translate(language, 'Paquete descargado');
    case 'installed':
      return translate(language, 'Instalado');
    case 'cancelled':
      return translate(language, 'Cancelado');
    case 'error':
      return translate(language, 'Error');
    default:
      return translate(language, 'En cola');
  }
}

export function phaseLabel(
  phase: string | undefined,
  language: Language = 'es'
): string | undefined {
  if (!phase) {
    return undefined;
  }
  switch (phase) {
    case 'initializing':
      return translate(language, 'Inicializando');
    case 'metadata':
      return translate(language, 'Preparando paquete');
    case 'downloading':
      return translate(language, 'Descargando');
    case 'extracting':
      return translate(language, 'Extrayendo');
    case 'installing':
      return translate(language, 'Instalando');
    case 'finalizing':
      return translate(language, 'Finalizando');
    case 'verifying':
      return translate(language, 'Verificando');
    case 'complete':
      return translate(language, 'Completado');
    case 'error':
      return translate(language, 'Error');
    default:
      return phase;
  }
}

const relativeTime = {
  en: new Intl.RelativeTimeFormat('en', { numeric: 'auto' }),
  es: new Intl.RelativeTimeFormat('es', { numeric: 'auto' })
};

/** Compact label for the last time a game was launched from Linuxbox. */
export function formatLastPlayed(
  value: string | undefined,
  language: Language = 'es',
  now = Date.now()
): string | undefined {
  if (!value) {
    return undefined;
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return undefined;
  }
  const difference = date.getTime() - now;
  const absolute = Math.abs(difference);
  if (absolute < 60_000) {
    return translate(language, 'Ahora mismo');
  }
  if (absolute < 3_600_000) {
    return relativeTime[language].format(
      Math.round(difference / 60_000),
      'minute'
    );
  }
  if (absolute < 86_400_000) {
    return relativeTime[language].format(
      Math.round(difference / 3_600_000),
      'hour'
    );
  }
  if (absolute < 7 * 86_400_000) {
    return relativeTime[language].format(
      Math.round(difference / 86_400_000),
      'day'
    );
  }
  const currentYear = new Date(now).getFullYear();
  return date.toLocaleDateString(localeFor(language), {
    day: 'numeric',
    month: 'short',
    year: date.getFullYear() === currentYear ? undefined : 'numeric'
  });
}

export function formatGamerscore(
  value: string | undefined,
  language: Language = 'es'
): string {
  const score = Number(value);
  if (!Number.isFinite(score)) {
    return '0';
  }
  return new Intl.NumberFormat(localeFor(language)).format(score);
}

export function initials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2);
  if (parts.length === 0) {
    return 'NX';
  }
  return parts.map((part) => part[0]?.toUpperCase() ?? '').join('');
}

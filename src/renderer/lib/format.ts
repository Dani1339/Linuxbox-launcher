import type { InstallStatus } from '../../shared/types';

export function formatBytes(value: number | undefined): string {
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
  return `${new Intl.NumberFormat('es-ES', {
    maximumFractionDigits: size >= 100 ? 0 : 1
  }).format(size)} ${units[unit]}`;
}

export function installStatusLabel(status: InstallStatus): string {
  switch (status) {
    case 'queued':
      return 'En cola';
    case 'resolving':
      return 'Resolviendo paquete';
    case 'downloading':
      return 'Descargando';
    case 'paused':
      return 'En pausa';
    case 'installing':
      return 'Instalando';
    case 'downloaded':
      return 'Paquete descargado';
    case 'installed':
      return 'Instalado';
    case 'cancelled':
      return 'Cancelado';
    case 'error':
      return 'Error';
    default:
      return 'En cola';
  }
}

export function phaseLabel(phase: string | undefined): string | undefined {
  if (!phase) {
    return undefined;
  }
  switch (phase) {
    case 'initializing':
      return 'Inicializando';
    case 'metadata':
      return 'Preparando paquete';
    case 'downloading':
      return 'Descargando';
    case 'extracting':
      return 'Extrayendo';
    case 'installing':
      return 'Instalando';
    case 'finalizing':
      return 'Finalizando';
    case 'verifying':
      return 'Verificando';
    case 'complete':
      return 'Completado';
    case 'error':
      return 'Error';
    default:
      return phase;
  }
}

const relativeTime = new Intl.RelativeTimeFormat('es', {
  numeric: 'auto'
});

/** Compact label for the last time a game was launched from Linuxbox. */
export function formatLastPlayed(
  value: string | undefined,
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
    return 'Ahora mismo';
  }
  if (absolute < 3_600_000) {
    return relativeTime.format(Math.round(difference / 60_000), 'minute');
  }
  if (absolute < 86_400_000) {
    return relativeTime.format(Math.round(difference / 3_600_000), 'hour');
  }
  if (absolute < 7 * 86_400_000) {
    return relativeTime.format(
      Math.round(difference / 86_400_000),
      'day'
    );
  }
  const currentYear = new Date(now).getFullYear();
  return date.toLocaleDateString('es-ES', {
    day: 'numeric',
    month: 'short',
    year: date.getFullYear() === currentYear ? undefined : 'numeric'
  });
}

export function formatGamerscore(value: string | undefined): string {
  const score = Number(value);
  if (!Number.isFinite(score)) {
    return '0';
  }
  return new Intl.NumberFormat('es-ES').format(score);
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

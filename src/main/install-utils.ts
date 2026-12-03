import path from 'node:path';
import type { InstallVolume } from '../shared/types.js';

export interface MountEntry {
  device: string;
  mountPoint: string;
  fsType: string;
  options: string[];
}

const VIRTUAL_FILESYSTEMS = new Set([
  'autofs',
  'binfmt_misc',
  'bpf',
  'cgroup',
  'cgroup2',
  'configfs',
  'debugfs',
  'devpts',
  'devtmpfs',
  'efivarfs',
  'fusectl',
  'hugetlbfs',
  'mqueue',
  'nsfs',
  'overlay',
  'proc',
  'pstore',
  'ramfs',
  'rpc_pipefs',
  'securityfs',
  'selinuxfs',
  'squashfs',
  'sysfs',
  'tmpfs',
  'tracefs'
]);

const BLOCKED_ROOTS = [
  '/boot',
  '/etc',
  '/usr',
  '/bin',
  '/sbin',
  '/lib',
  '/lib32',
  '/lib64',
  '/libx32',
  '/proc',
  '/sys',
  '/dev',
  '/run',
  '/tmp',
  '/snap'
];

function decodeMountField(value: string): string {
  return value.replace(/\\([0-7]{3})/g, (_match, octal: string) =>
    String.fromCharCode(Number.parseInt(octal, 8))
  );
}

/** Parse /proc/self/mounts into mount entries. */
export function parseMounts(text: string): MountEntry[] {
  const entries: MountEntry[] = [];
  for (const line of text.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) {
      continue;
    }
    const parts = trimmed.split(/\s+/);
    if (parts.length < 4) {
      continue;
    }
    entries.push({
      device: decodeMountField(parts[0]),
      mountPoint: decodeMountField(parts[1]),
      fsType: parts[2],
      options: parts[3].split(',')
    });
  }
  return entries;
}

export function isVirtualFilesystem(fsType: string): boolean {
  const lower = fsType.toLowerCase();
  if (VIRTUAL_FILESYSTEMS.has(lower)) {
    return true;
  }
  return (
    lower.startsWith('fuse.gvfsd') ||
    lower.startsWith('fuse.portal') ||
    lower.startsWith('fuse.snapfuse')
  );
}

export function isBlockedInstallPath(
  rawPath: string,
  homePath?: string
): boolean {
  if (!rawPath || !path.isAbsolute(rawPath) || rawPath.includes('\0')) {
    return true;
  }
  const normalized = path.resolve(rawPath);
  if (normalized === path.parse(normalized).root) {
    return true;
  }
  if (
    normalized === '/home' ||
    normalized === '/root' ||
    normalized === '/mnt' ||
    normalized === '/media'
  ) {
    return true;
  }
  if (homePath && normalized === path.resolve(homePath)) {
    return true;
  }
  // External media is commonly mounted under /run/media, which is the only
  // allowed subtree of /run.
  if (normalized === '/run/media' || normalized.startsWith('/run/media/')) {
    return false;
  }
  return BLOCKED_ROOTS.some(
    (root) => normalized === root || normalized.startsWith(`${root}/`)
  );
}

export function sanitizeFolderName(title: string): string {
  const cleaned = title
    .replace(/[\u0000-\u001f\u007f/\\:*?"<>|]/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[.\s]+|[.\s]+$/g, '')
    .slice(0, 80)
    .trim();
  return cleaned || 'Juego';
}

export function volumeForPath(
  volumes: InstallVolume[],
  targetPath: string
): InstallVolume | null {
  if (!path.isAbsolute(targetPath)) {
    return null;
  }
  const normalized = path.resolve(targetPath);
  let match: InstallVolume | null = null;
  for (const volume of volumes) {
    const mount = path.resolve(volume.mountPoint);
    const inside =
      normalized === mount || mount === '/' || normalized.startsWith(`${mount}/`);
    if (inside && (!match || mount.length > match.mountPoint.length)) {
      match = volume;
    }
  }
  return match;
}

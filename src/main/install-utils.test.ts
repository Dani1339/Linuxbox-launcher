import { describe, expect, it } from 'vitest';
import {
  isBlockedInstallPath,
  isVirtualFilesystem,
  parseMounts,
  sanitizeFolderName,
  volumeForPath
} from './install-utils';
import type { InstallVolume } from '../shared/types';

const volumes: InstallVolume[] = [
  {
    id: '/',
    label: 'Sistema',
    mountPoint: '/',
    totalBytes: 500,
    freeBytes: 100,
    writable: true
  },
  {
    id: '/home',
    label: 'Inicio',
    mountPoint: '/home',
    totalBytes: 1000,
    freeBytes: 400,
    writable: true
  },
  {
    id: '/run/media/daniel/Juegos',
    label: 'Juegos',
    mountPoint: '/run/media/daniel/Juegos',
    totalBytes: 2000,
    freeBytes: 1800,
    writable: true
  }
];

describe('install utilities', () => {
  it('parses mount entries and decodes escaped characters', () => {
    const entries = parseMounts(
      [
        '/dev/sda1 / ext4 rw,relatime 0 0',
        '/dev/sdb1 /media/My\\040Disk exfat rw 0 0',
        '# comment',
        'invalid'
      ].join('\n')
    );
    expect(entries).toHaveLength(2);
    expect(entries[1]).toMatchObject({
      device: '/dev/sdb1',
      mountPoint: '/media/My Disk',
      fsType: 'exfat'
    });
  });

  it('filters virtual filesystems but keeps real disks and FUSE drives', () => {
    expect(isVirtualFilesystem('proc')).toBe(true);
    expect(isVirtualFilesystem('tmpfs')).toBe(true);
    expect(isVirtualFilesystem('fuse.gvfsd-fuse')).toBe(true);
    expect(isVirtualFilesystem('ext4')).toBe(false);
    expect(isVirtualFilesystem('fuseblk')).toBe(false);
  });

  it('sanitizes game folder names', () => {
    expect(sanitizeFolderName('Forza Horizon 5: Premium / Edition')).toBe(
      'Forza Horizon 5 Premium Edition'
    );
    expect(sanitizeFolderName('...')).toBe('Juego');
    expect(sanitizeFolderName('  Minecraft   for Windows  ')).toBe(
      'Minecraft for Windows'
    );
    expect(sanitizeFolderName('a'.repeat(120))).toHaveLength(80);
  });

  it('blocks system locations and allows data disks', () => {
    expect(isBlockedInstallPath('/')).toBe(true);
    expect(isBlockedInstallPath('/etc/games')).toBe(true);
    expect(isBlockedInstallPath('/boot/loader')).toBe(true);
    expect(isBlockedInstallPath('/proc/1')).toBe(true);
    expect(isBlockedInstallPath('relative/path')).toBe(true);
    expect(isBlockedInstallPath('/home/daniel', '/home/daniel')).toBe(true);
    expect(
      isBlockedInstallPath('/home/daniel/Games/Linuxbox/Forza', '/home/daniel')
    ).toBe(false);
    expect(
      isBlockedInstallPath('/run/media/daniel/SSD/Games', '/home/daniel')
    ).toBe(false);
    expect(isBlockedInstallPath('/mnt/juegos', '/home/daniel')).toBe(false);
  });

  it('finds the most specific mounted volume for a path', () => {
    expect(volumeForPath(volumes, '/home/daniel/Games/Linuxbox/Forza')?.id).toBe(
      '/home'
    );
    expect(
      volumeForPath(volumes, '/run/media/daniel/Juegos/Linuxbox/Forza')?.id
    ).toBe('/run/media/daniel/Juegos');
    expect(volumeForPath(volumes, '/srv/games')?.id).toBe('/');
    expect(volumeForPath(volumes, 'relative')).toBeNull();
  });
});

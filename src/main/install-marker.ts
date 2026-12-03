import fs from 'node:fs/promises';
import path from 'node:path';
import { readJson } from './persistence.js';

export const INSTALL_MARKER_FILE = '.linuxbox-install.json';
export const CONTENT_MARKER_FILE = '.linuxbox-content.json';

export interface InstallMarker {
  version: 1;
  app: 'linuxbox-launcher';
  productId: string;
  title: string;
  createdAt: string;
  installedAt?: string;
  backend?: 'xodus';
}

export interface ContentMarker {
  version: 1;
  app: 'linuxbox-launcher';
  kind: 'addon';
  productId: string;
  parentProductId: string;
  title: string;
  contentId: string;
  createdAt: string;
  installedAt: string;
  backend: 'xodus';
}

export type InstallTargetCheck = 'missing' | 'verified';

/**
 * Checks that a recorded install path still belongs to Linuxbox and to the
 * expected product before deleting it. Symlinks are rejected so an uninstall
 * can never follow a link into an unrelated folder.
 */
export async function inspectInstallTarget(
  targetPath: string,
  productId: string
): Promise<InstallTargetCheck> {
  let stats;
  try {
    stats = await fs.lstat(targetPath);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return 'missing';
    }
    throw error;
  }

  if (stats.isSymbolicLink() || !stats.isDirectory()) {
    throw new Error(
      'La carpeta registrada ya no es una carpeta normal. No se eliminará automáticamente.'
    );
  }

  const marker = await readJson<InstallMarker>(
    path.join(targetPath, INSTALL_MARKER_FILE)
  );
  if (
    !marker ||
    marker.version !== 1 ||
    marker.app !== 'linuxbox-launcher' ||
    marker.productId !== productId
  ) {
    throw new Error(
      'La carpeta no contiene una instalación verificable de Linuxbox. No se eliminará automáticamente.'
    );
  }

  return 'verified';
}

/** Checks a managed add-on folder before removing it. */
export async function inspectContentTarget(
  targetPath: string,
  productId: string,
  parentProductId?: string
): Promise<InstallTargetCheck> {
  let stats;
  try {
    stats = await fs.lstat(targetPath);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return 'missing';
    }
    throw error;
  }

  if (stats.isSymbolicLink() || !stats.isDirectory()) {
    throw new Error(
      'La carpeta del complemento ya no es una carpeta normal. No se eliminará automáticamente.'
    );
  }

  const marker = await readJson<ContentMarker>(
    path.join(targetPath, CONTENT_MARKER_FILE)
  );
  if (
    !marker ||
    marker.version !== 1 ||
    marker.app !== 'linuxbox-launcher' ||
    marker.kind !== 'addon' ||
    marker.productId !== productId ||
    (parentProductId !== undefined &&
      marker.parentProductId !== parentProductId)
  ) {
    throw new Error(
      'La carpeta no contiene un complemento verificable de Linuxbox. No se eliminará automáticamente.'
    );
  }

  return 'verified';
}

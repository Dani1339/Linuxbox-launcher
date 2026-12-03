import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Download,
  FolderOpen,
  HardDrive,
  X
} from 'lucide-react';
import type {
  InstallJob,
  InstallOptions,
  InstallVolume,
  LibraryGame
} from '../../shared/types';
import { api } from '../lib/api';
import { formatBytes } from '../lib/format';
import { useI18n } from '../lib/i18n';
import { Modal } from './Modal';

interface InstallGameDialogProps {
  game: LibraryGame;
  onClose: () => void;
  onQueued: (job: InstallJob) => void;
}

function joinPath(...parts: string[]): string {
  const [first, ...rest] = parts;
  return [
    first.replace(/\/+$/, ''),
    ...rest.map((part) => part.replace(/^\/+|\/+$/g, ''))
  ].join('/');
}

function errorMessage(reason: unknown, fallback: string): string {
  const message =
    reason instanceof Error && reason.message ? reason.message : fallback;
  return message.replace(
    /^Error invoking remote method '[^']+':\s*(Error:\s*)?/,
    ''
  );
}

function findVolume(
  volumes: InstallVolume[],
  targetPath: string
): InstallVolume | null {
  const normalized = targetPath.trim().replace(/\/+$/, '');
  if (!normalized.startsWith('/')) {
    return null;
  }
  let match: InstallVolume | null = null;
  for (const volume of volumes) {
    const mount = volume.mountPoint.replace(/\/+$/, '');
    if (
      normalized === mount ||
      normalized.startsWith(`${mount}/`)
    ) {
      if (!match || mount.length > match.mountPoint.length) {
        match = volume;
      }
    }
  }
  return match;
}

export function InstallGameDialog({
  game,
  onClose,
  onQueued
}: InstallGameDialogProps) {
  const { t, language } = useI18n();
  const [options, setOptions] = useState<InstallOptions | null>(null);
  const [pathValue, setPathValue] = useState('');
  const [selectedVolumeId, setSelectedVolumeId] = useState('');
  const [loading, setLoading] = useState(true);
  const [choosing, setChoosing] = useState(false);
  const [installing, setInstalling] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const busy = choosing || installing;

  const close = useCallback(() => {
    if (!busy) {
      onClose();
    }
  }, [busy, onClose]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    api
      .getInstallOptions(game.productId)
      .then((next) => {
        if (cancelled) {
          return;
        }
        setOptions(next);
        setPathValue(next.defaultPath);
        const volume = findVolume(next.volumes, next.defaultPath);
        setSelectedVolumeId(volume?.id ?? next.volumes[0]?.id ?? '');
      })
      .catch((reason: unknown) => {
        if (!cancelled) {
          setError(
            errorMessage(
              reason,
              t('No se pudieron leer los discos del equipo.')
            )
          );
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [game.productId]);

  const volumes = options?.volumes ?? [];
  const selectedVolume = useMemo(
    () => findVolume(volumes, pathValue),
    [pathValue, volumes]
  );

  const homeVolume = useMemo(
    () => (options ? findVolume(volumes, options.homePath) : null),
    [options, volumes]
  );

  const pathIsAbsolute = pathValue.trim().startsWith('/');
  const notWritable = Boolean(selectedVolume && !selectedVolume.writable);
  const insufficient = Boolean(
    selectedVolume &&
      game.sizeBytes &&
      selectedVolume.freeBytes < game.sizeBytes
  );
  const outsideVolume = pathIsAbsolute && !selectedVolume;
  const canInstall =
    !loading &&
    !busy &&
    Boolean(options) &&
    pathIsAbsolute &&
    Boolean(selectedVolume) &&
    !notWritable &&
    !insufficient;

  const selectVolume = (volumeId: string): void => {
    setSelectedVolumeId(volumeId);
    const volume = volumes.find((candidate) => candidate.id === volumeId);
    if (!volume || !options) {
      return;
    }
    const base =
      homeVolume?.id === volume.id
        ? joinPath(options.homePath, 'Games', 'Linuxbox')
        : joinPath(volume.mountPoint, 'Linuxbox');
    setPathValue(joinPath(base, options.folderName));
    setError(null);
  };

  const updatePath = (value: string): void => {
    setPathValue(value);
    setError(null);
    const volume = findVolume(volumes, value);
    if (volume) {
      setSelectedVolumeId(volume.id);
    }
  };

  const chooseFolder = async (): Promise<void> => {
    setChoosing(true);
    setError(null);
    try {
      const picked = await api.chooseInstallFolder(
        pathValue.trim() || options?.defaultPath || ''
      );
      if (picked) {
        updatePath(picked);
      }
    } catch {
      setError(t('No se pudo abrir el selector de carpetas.'));
    } finally {
      setChoosing(false);
    }
  };

  const install = async (): Promise<void> => {
    if (!canInstall) {
      return;
    }
    setInstalling(true);
    setError(null);
    try {
      const job = await api.startInstall({
        productId: game.productId,
        targetPath: pathValue.trim()
      });
      onQueued(job);
    } catch (reason) {
      setError(
        t(errorMessage(reason, 'No se pudo preparar la instalación.'))
      );
    } finally {
      setInstalling(false);
    }
  };

  return (
    <Modal
      open
      onClose={close}
      labelledBy="install-title"
      className="install-modal"
    >
      <button
        type="button"
        className="modal__close"
        onClick={close}
        aria-label={t('Cerrar instalación')}
        disabled={busy}
      >
        <X size={18} />
      </button>

      <div className="install-modal__head">
        <div className="install-modal__cover">
          {game.coverUrl ? (
            <img src={game.coverUrl} alt="" />
          ) : (
            <span>{game.title.slice(0, 1).toUpperCase()}</span>
          )}
        </div>
        <div>
          <p className="install-modal__eyebrow">{t('Instalación')}</p>
          <h2 id="install-title">{game.title}</h2>
          <p className="install-modal__subtitle">
            {t(
              'Elige el disco y la carpeta donde quieres preparar la instalación.'
            )}
          </p>
        </div>
      </div>

      {loading ? (
        <div className="install-modal__loading">
          <span className="spinner spinner--small" aria-hidden="true" />
          {t('Leyendo discos y espacio disponible…')}
        </div>
      ) : (
        <fieldset className="install-form" disabled={busy}>
          <label className="install-field" htmlFor="install-volume">
            <span className="install-field__label">
              <HardDrive size={15} aria-hidden="true" />
              {t('Disco de instalación')}
            </span>
            <select
              id="install-volume"
              value={selectedVolumeId}
              onChange={(event) => selectVolume(event.target.value)}
            >
              {volumes.length === 0 ? (
                <option value="">{t('No hay discos disponibles')}</option>
              ) : null}
              {volumes.map((volume) => (
                <option
                  key={volume.id}
                  value={volume.id}
                  disabled={!volume.writable}
                >
                  {volume.label.startsWith('Disco ')
                    ? t('Disco {id}', {
                        id: volume.label.slice('Disco '.length)
                      })
                    : t(volume.label)}{' '}
                  — {volume.mountPoint} ·{' '}
                  {t('{size} libres', {
                    size: formatBytes(volume.freeBytes, language)
                  })}
                  {volume.writable ? '' : ` ${t('(solo lectura)')}`}
                </option>
              ))}
            </select>
          </label>

          <div className="install-space">
            <span>
              {t('Descarga estimada')}
              <strong>
                {game.sizeBytes
                  ? formatBytes(game.sizeBytes, language)
                  : t('Pendiente')}
              </strong>
            </span>
            <span>
              {t('Espacio libre')}
              <strong>
                {selectedVolume
                  ? formatBytes(selectedVolume.freeBytes, language)
                  : '—'}
              </strong>
            </span>
          </div>

          <label className="install-field" htmlFor="install-path">
            <span className="install-field__label">
              <FolderOpen size={15} aria-hidden="true" />
              {t('Carpeta de instalación')}
            </span>
            <div className="install-path">
              <input
                id="install-path"
                type="text"
                value={pathValue}
                onChange={(event) => updatePath(event.target.value)}
                placeholder="/home/tu-usuario/Games/Linuxbox/Juego"
                spellCheck={false}
                autoComplete="off"
                data-autofocus
              />
              <button
                type="button"
                className="btn btn--ghost btn--small"
                onClick={() => void chooseFolder()}
              >
                <FolderOpen size={14} />
                {t('Seleccionar carpeta…')}
              </button>
            </div>
          </label>

          <p className="install-form__hint">
            {t(
              'Se creará la carpeta si no existe. El juego se guardará exactamente en la ruta indicada.'
            )}
          </p>

          {notWritable ? (
            <div className="inline-alert" role="alert">
              {t(
                'Ese disco es de solo lectura. Elige otro disco o una carpeta con permisos de escritura.'
              )}
            </div>
          ) : null}
          {insufficient && selectedVolume && game.sizeBytes ? (
            <div className="inline-alert" role="alert">
              <AlertTriangle size={14} aria-hidden="true" />
              {t(
                'No hay espacio suficiente: necesitas {needed} y quedan {free} libres.',
                {
                  needed: formatBytes(game.sizeBytes, language),
                  free: formatBytes(selectedVolume.freeBytes, language)
                }
              )}
            </div>
          ) : null}
          {!pathIsAbsolute && pathValue.trim() ? (
            <div className="inline-alert" role="alert">
              {t('Escribe una ruta absoluta que empiece por {slash}.', {
                slash: '/'
              })}
            </div>
          ) : null}
          {outsideVolume ? (
            <div className="inline-alert" role="alert">
              {t(
                'La carpeta debe estar dentro de un disco montado y disponible.'
              )}
            </div>
          ) : null}
          {error ? (
            <div className="inline-alert" role="alert">
              {error}
            </div>
          ) : null}

          <p className="install-form__note">
            {t(
              'Se descargará e instalará el paquete real de Microsoft Store. Ahora mismo la licencia y la extracción MSIXVC usan el backend local de Xodus como adaptador temporal; podrás seguir el progreso en Descargas.'
            )}
          </p>
        </fieldset>
      )}

      <div className="install-modal__actions">
        <button
          type="button"
          className="btn btn--ghost"
          onClick={close}
          disabled={busy}
        >
          {t('Cancelar')}
        </button>
        <button
          type="button"
          className="btn btn--primary"
          onClick={() => void install()}
          disabled={!canInstall}
        >
          {installing ? (
            <span className="spinner" aria-hidden="true" />
          ) : (
            <Download size={16} />
          )}
          {installing ? t('Preparando…') : t('Instalar')}
        </button>
      </div>
    </Modal>
  );
}

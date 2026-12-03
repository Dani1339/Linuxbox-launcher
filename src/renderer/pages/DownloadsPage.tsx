import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FolderOpen,
  HardDrive,
  Info,
  ListX,
  Pause,
  Play,
  RotateCcw,
  Square,
  Trash2,
  X
} from 'lucide-react';
import type {
  InstallJob,
  LibraryGame,
  RunningGame
} from '../../shared/types';
import { api } from '../lib/api';
import {
  formatBytes,
  installStatusLabel,
  phaseLabel
} from '../lib/format';
import { useI18n } from '../lib/i18n';
import { PageHeader } from '../components/PageHeader';
import { UninstallDialog } from '../components/UninstallDialog';

interface DownloadsPageProps {
  installs: InstallJob[];
  runningGames: RunningGame[];
  libraryGames: LibraryGame[];
  onNotify: (message: string, kind?: 'info' | 'success' | 'error') => void;
}

function cleanError(reason: unknown): string {
  const message = reason instanceof Error ? reason.message : '';
  return message.replace(
    /^Error invoking remote method '[^']+':\s*(Error:\s*)?/,
    ''
  );
}

function statusClass(status: InstallJob['status']): string {
  if (status === 'downloaded' || status === 'installed') {
    return 'complete';
  }
  if (status === 'cancelled' || status === 'error') {
    return 'cancelled';
  }
  if (
    status === 'resolving' ||
    status === 'downloading' ||
    status === 'installing'
  ) {
    return 'running';
  }
  return 'paused';
}

function jobProgress(job: InstallJob): number {
  if (typeof job.progress === 'number' && Number.isFinite(job.progress)) {
    return Math.max(0, Math.min(100, job.progress));
  }
  if (job.totalBytes && job.downloadedBytes) {
    return Math.max(
      0,
      Math.min(100, (job.downloadedBytes / job.totalBytes) * 100)
    );
  }
  return 0;
}

export function DownloadsPage({
  installs,
  runningGames,
  libraryGames,
  onNotify
}: DownloadsPageProps) {
  const { t, language } = useI18n();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [clearing, setClearing] = useState(false);
  const [uninstallJob, setUninstallJob] = useState<InstallJob | null>(null);

  const visible = installs.filter(
    (job) => job.status !== 'cancelled' && !job.queueClearedAt
  );
  const completedCount = visible.filter(
    (job) => job.status === 'installed' || job.status === 'downloaded'
  ).length;
  const hasHiddenCompleted = installs.some(
    (job) => job.queueClearedAt !== undefined
  );
  const active =
    visible.find((job) =>
      ['queued', 'resolving', 'downloading', 'installing', 'paused'].includes(
        job.status
      )
    ) ??
    visible.find((job) => job.status === 'downloaded') ??
    visible[0];
  const queued = visible.filter((job) => job.id !== active?.id);
  const activeCount = visible.filter((job) =>
    ['queued', 'resolving', 'downloading', 'installing', 'paused'].includes(
      job.status
    )
  ).length;
  const progress = active ? jobProgress(active) : 0;
  const downloadedLabel = active
    ? active.totalBytes
      ? `${formatBytes(active.downloadedBytes, language)} / ${formatBytes(
          active.totalBytes,
          language
        )}`
      : active.downloadedBytes
        ? formatBytes(active.downloadedBytes, language)
        : t('Pendiente de calcular')
    : '';

  const run = async (
    job: InstallJob,
    action: 'pause' | 'resume' | 'cancel'
  ): Promise<void> => {
    setBusyId(job.id);
    try {
      if (action === 'pause') {
        await api.pauseInstall(job.id);
        onNotify(
          t('Descarga de {title} en pausa.', { title: job.title }),
          'info'
        );
      } else if (action === 'resume') {
        await api.resumeInstall(job.id);
        onNotify(t('Reanudando {title}.', { title: job.title }), 'info');
      } else {
        await api.cancelInstall(job.id);
        onNotify(
          t('Descarga de {title} cancelada.', { title: job.title }),
          'success'
        );
      }
    } catch (reason) {
      onNotify(
        t(cleanError(reason) || 'No se pudo actualizar la descarga.'),
        'error'
      );
    } finally {
      setBusyId(null);
    }
  };

  const openFolder = async (job: InstallJob): Promise<void> => {
    const ok = await api.openInstallFolder(job.id);
    if (!ok) {
      onNotify(t('No se pudo abrir la carpeta de instalación.'), 'error');
    }
  };

  const clearCompleted = async (): Promise<void> => {
    setClearing(true);
    try {
      await api.clearCompletedInstalls();
      onNotify(
        t(
          'Descargas completadas limpiadas. Los juegos siguen instalados en la Biblioteca.'
        ),
        'success'
      );
    } catch (reason) {
      onNotify(
        t(cleanError(reason) || 'No se pudo limpiar la cola de descargas.'),
        'error'
      );
    } finally {
      setClearing(false);
    }
  };

  const parentFor = (job: InstallJob): string | undefined =>
    job.kind === 'addon' ? job.parentProductId : job.productId;

  const runningFor = (job: InstallJob): RunningGame | undefined =>
    runningGames.find((running) => running.productId === parentFor(job));

  const unsupported = (job: InstallJob): boolean =>
    job.kind !== 'addon' &&
    libraryGames.find((game) => game.productId === job.productId)
      ?.installable === false;

  const parentTitle = (job: InstallJob): string | undefined =>
    job.kind === 'addon'
      ? libraryGames.find((game) => game.productId === job.parentProductId)
          ?.title
      : undefined;

  const launch = async (job: InstallJob): Promise<void> => {
    setBusyId(job.id);
    try {
      const running = await api.launchGame(job.productId);
      onNotify(
        t('Iniciando {title} con {proton}.', {
          title: job.title,
          proton: running.protonName
        }),
        'success'
      );
    } catch (reason) {
      onNotify(
        reason instanceof Error
          ? t(
              reason.message.replace(
                /^Error invoking remote method '[^']+':\s*(Error:\s*)?/,
                ''
              )
            )
          : t('No se pudo iniciar el juego.'),
        'error'
      );
    } finally {
      setBusyId(null);
    }
  };

  const stop = async (job: InstallJob): Promise<void> => {
    setBusyId(job.id);
    try {
      await api.stopGame(job.productId);
      onNotify(t('Deteniendo {title}…', { title: job.title }), 'info');
    } catch {
      onNotify(t('No se pudo detener el juego.'), 'error');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="page downloads-page">
      <PageHeader
        title={t('Descargas')}
        subtitle={t('Descarga y preparación de los paquetes de Microsoft Store.')}
        aside={
          <div className="downloads-head-actions">
            <span>
              {activeCount > 0
                ? activeCount === 1
                  ? t('{count} activa', { count: activeCount })
                  : t('{count} activas', { count: activeCount })
                : visible.length > 0
                  ? visible.length === 1
                    ? t('{count} trabajo', { count: visible.length })
                    : t('{count} trabajos', { count: visible.length })
                  : t('Sin descargas')}
            </span>
            {completedCount > 0 ? (
              <button
                type="button"
                className="btn btn--ghost btn--small"
                onClick={() => void clearCompleted()}
                disabled={clearing}
                title={t(
                  'Oculta de Descargas las instalaciones completadas. No desinstala ni borra archivos.'
                )}
              >
                {clearing ? (
                  <span className="spinner spinner--small" aria-hidden="true" />
                ) : (
                  <ListX size={13} aria-hidden="true" />
                )}
                {clearing ? t('Limpiando…') : t('Limpiar completados')}
              </button>
            ) : null}
          </div>
        }
      />

      {!active ? (
        <div className="empty-state library-gate">
          <HardDrive size={28} strokeWidth={1.5} aria-hidden="true" />
          <h2>
            {hasHiddenCompleted
              ? t('No hay descargas pendientes')
              : t('No hay instalaciones preparadas')}
          </h2>
          <p>
            {hasHiddenCompleted
              ? t(
                  'Las instalaciones completadas se han ocultado de esta página. Tus juegos siguen disponibles en la Biblioteca.'
                )
              : t(
                  'Abre tu Biblioteca y pulsa Instalar en un juego para elegir el disco y la carpeta de destino. La descarga aparecerá aquí.'
                )}
          </p>
        </div>
      ) : (
        <>
          <section
            className={`download-panel download-panel--${statusClass(
              active.status
            )}`}
            aria-labelledby="download-title"
          >
            <div className="download-panel__cover">
              {active.coverUrl ? (
                <img src={active.coverUrl} alt="" />
              ) : (
                <span className="download-panel__cover-fallback">
                  {active.title.slice(0, 1).toUpperCase()}
                </span>
              )}
            </div>

            <div className="download-panel__body">
              <div className="download-panel__head">
                <div>
                  <p className="download-panel__reason">
                    {active.kind === 'addon'
                      ? t('Complemento de {title}', {
                          title:
                            parentTitle(active) ??
                            active.parentProductId ??
                            t('un juego')
                        })
                      : t('Paquete de Microsoft Store')}
                  </p>
                  <h2 id="download-title">{active.title}</h2>
                </div>
                <div className="download-panel__statuses">
                  {active.backend === 'xodus' ? (
                    <span className="download-backend">{t('Backend Xodus')}</span>
                  ) : null}
                  <span
                    className={`download-status download-status--${statusClass(
                      active.status
                    )}`}
                  >
                    <span aria-hidden="true" />
                    {installStatusLabel(active.status, language)}
                  </span>
                </div>
              </div>

              <div className="download-target">
                <HardDrive size={14} aria-hidden="true" />
                <span className="mono-value">{active.targetPath}</span>
              </div>

              <div
                className="download-progress"
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(progress)}
                aria-label={t('Progreso de {title}', { title: active.title })}
              >
                <span
                  className="download-progress__fill"
                  style={{ width: `${progress}%` }}
                />
              </div>

              <div className="download-stats">
                <span>{Math.round(progress)} %</span>
                <span>{downloadedLabel}</span>
                {active.speedBytesPerSecond &&
                active.speedBytesPerSecond > 0 ? (
                  <span>
                    <Download size={12} aria-hidden="true" />
                    {formatBytes(active.speedBytesPerSecond, language)}/s
                  </span>
                ) : null}
                <span>
                  <Info size={12} aria-hidden="true" />
                  {phaseLabel(active.phase, language) ??
                    active.packageFormat ??
                    t('Paquete de PC')}
                </span>
              </div>

              {active.status === 'downloaded' && active.licensePending ? (
                <div className="inline-alert" role="status">
                  <AlertTriangle size={14} aria-hidden="true" />
                  {t(
                    'Paquete descargado. La instalación queda pendiente de la licencia de dispositivo de Microsoft Store (EKB).'
                  )}
                </div>
              ) : null}

              {active.status === 'error' && active.error ? (
                <div className="inline-alert" role="alert">
                  {t(active.error)}
                </div>
              ) : null}

              <div className="download-actions">
                {active.status === 'installed' ? (
                  <span className="download-complete">
                    <CheckCircle2 size={15} aria-hidden="true" />
                    {t('Instalación completada')}
                  </span>
                ) : active.status === 'downloaded' ? (
                  <span className="download-complete">
                    <CheckCircle2 size={15} aria-hidden="true" />
                    {t('Paquete listo en disco')}
                  </span>
                ) : active.status === 'error' ? (
                  <span className="download-error">
                    <AlertTriangle size={15} aria-hidden="true" />
                    {t('Descarga interrumpida')}
                  </span>
                ) : active.status === 'paused' ? (
                  <button
                    type="button"
                    className="btn btn--primary btn--small"
                    onClick={() => void run(active, 'resume')}
                    disabled={busyId === active.id}
                  >
                    <Play size={14} fill="currentColor" />
                    {t('Reanudar')}
                  </button>
                ) : active.status === 'resolving' ||
                  active.status === 'downloading' ||
                  active.status === 'installing' ||
                  active.status === 'queued' ? (
                  <button
                    type="button"
                    className="btn btn--ghost btn--small"
                    onClick={() => void run(active, 'pause')}
                    disabled={busyId === active.id || active.status === 'queued'}
                  >
                    <Pause size={14} />
                    {t('Pausar')}
                  </button>
                ) : null}

                {active.status === 'installed' ? (
                  active.kind === 'addon' ? (
                    <span className="download-complete">
                      <CheckCircle2 size={15} aria-hidden="true" />
                      {t('Complemento instalado')}
                    </span>
                  ) : runningFor(active) ? (
                    <button
                      type="button"
                      className="btn btn--ghost btn--small"
                      onClick={() => void stop(active)}
                      disabled={busyId === active.id}
                    >
                      <Square size={13} fill="currentColor" />
                      {t('Detener')}
                    </button>
                  ) : unsupported(active) ? (
                    <span className="download-error">
                      <AlertTriangle size={14} aria-hidden="true" />
                      {t('No compatible')}
                    </span>
                  ) : (
                    <button
                      type="button"
                      className="btn btn--primary btn--small"
                      onClick={() => void launch(active)}
                      disabled={busyId === active.id}
                    >
                      <Play size={14} fill="currentColor" />
                      {t('Jugar')}
                    </button>
                  )
                ) : null}

                {active.status === 'error' ? (
                  <button
                    type="button"
                    className="btn btn--ghost btn--small"
                    onClick={() => void run(active, 'resume')}
                    disabled={busyId === active.id}
                  >
                    <RotateCcw size={14} />
                    {t('Reintentar')}
                  </button>
                ) : null}

                <button
                  type="button"
                  className="btn btn--ghost btn--small"
                  onClick={() => void openFolder(active)}
                >
                  <FolderOpen size={14} />
                  {t('Abrir carpeta')}
                </button>

                {active.status === 'installed' ? (
                  <button
                    type="button"
                    className="btn btn--danger btn--small"
                    onClick={() => setUninstallJob(active)}
                    disabled={
                      busyId === active.id || Boolean(runningFor(active))
                    }
                    title={
                      runningFor(active)
                        ? t('Detén el juego antes de desinstalarlo.')
                        : undefined
                    }
                  >
                    <Trash2 size={14} />
                    {t('Desinstalar')}
                  </button>
                ) : null}

                {active.status !== 'downloaded' &&
                active.status !== 'installed' ? (
                  <button
                    type="button"
                    className="btn btn--danger btn--small"
                    onClick={() => void run(active, 'cancel')}
                    disabled={busyId === active.id}
                  >
                    <X size={14} />
                    {t('Cancelar')}
                  </button>
                ) : null}
              </div>
            </div>
          </section>

          {queued.length > 0 ? (
            <section className="downloads-section" aria-labelledby="queue-title">
              <div className="downloads-section__head">
                <h2 id="queue-title">{t('Cola de instalación')}</h2>
                <span>
                  {queued.length === 1
                    ? t('{count} elemento', { count: queued.length })
                    : t('{count} elementos', { count: queued.length })}
                </span>
              </div>
              {queued.map((job) => (
                <article className="queue-row" key={job.id}>
                  {job.coverUrl ? (
                    <img src={job.coverUrl} alt="" />
                  ) : (
                    <span className="queue-row__cover-fallback">
                      {job.title.slice(0, 1).toUpperCase()}
                    </span>
                  )}
                  <div>
                    <h3>{job.title}</h3>
                    <p className="mono-value">{job.targetPath}</p>
                  </div>
                  <span
                    className={`queue-row__state${
                      job.status === 'downloaded' ||
                      job.status === 'installed'
                        ? ' queue-row__state--done'
                        : ''
                    }`}
                  >
                    {job.status === 'downloaded' ||
                    job.status === 'installed' ? (
                      <CheckCircle2 size={14} aria-hidden="true" />
                    ) : null}
                    {installStatusLabel(job.status, language)}
                  </span>
                  <div className="queue-row__actions">
                    {job.status === 'installed' ? (
                      job.kind === 'addon' ? (
                        <span className="download-complete">
                          {t('Complemento')}
                        </span>
                      ) : runningFor(job) ? (
                        <button
                          type="button"
                          className="btn btn--ghost btn--small"
                          onClick={() => void stop(job)}
                          disabled={busyId === job.id}
                        >
                          <Square size={13} fill="currentColor" />
                          {t('Detener')}
                        </button>
                      ) : unsupported(job) ? (
                        <span className="download-error">{t('No compatible')}</span>
                      ) : (
                        <button
                          type="button"
                          className="btn btn--primary btn--small"
                          onClick={() => void launch(job)}
                          disabled={busyId === job.id}
                        >
                          <Play size={14} fill="currentColor" />
                          {t('Jugar')}
                        </button>
                      )
                    ) : null}
                    <button
                      type="button"
                      className="btn btn--ghost btn--small"
                      onClick={() => void openFolder(job)}
                    >
                      <FolderOpen size={14} />
                      {t('Abrir')}
                    </button>
                    {job.status === 'installed' ? (
                      <button
                        type="button"
                        className="btn btn--danger btn--small"
                        onClick={() => setUninstallJob(job)}
                        disabled={
                          busyId === job.id || Boolean(runningFor(job))
                        }
                        title={
                          runningFor(job)
                            ? t('Detén el juego antes de desinstalarlo.')
                            : undefined
                        }
                      >
                        <Trash2 size={14} />
                        {t('Desinstalar')}
                      </button>
                    ) : null}
                  </div>
                </article>
              ))}
            </section>
          ) : null}
        </>
      )}

      <div className="demo-callout">
        <Info size={16} aria-hidden="true" />
        <p>
          {t(
            'La descarga, licencia y extracción usan temporalmente el {backend} ({command}). Linuxbox no lee sus credenciales directamente. Esta dependencia debe sustituirse por una implementación nativa antes de distribuir el launcher; consulta el README.',
            {
              backend: t('Backend local de Xodus'),
              command: 'xodus-cli streaming'
            }
          )}
        </p>
      </div>

      {uninstallJob ? (
        <UninstallDialog
          job={uninstallJob}
          onClose={() => setUninstallJob(null)}
          onUninstalled={(job) => {
            setUninstallJob(null);
            onNotify(
              job.kind === 'addon'
                ? t('{title} desinstalado.', { title: job.title })
                : t('{title} desinstalado. Los datos de Proton se conservaron.', {
                    title: job.title
                  }),
              'success'
            );
          }}
        />
      ) : null}
    </div>
  );
}

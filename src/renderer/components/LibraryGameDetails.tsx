import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  ExternalLink,
  FolderOpen,
  Info,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Square,
  Terminal,
  Trash2,
  X
} from 'lucide-react';
import type {
  GameAddon,
  GameAddonStatus,
  GameCompatibility,
  GameConfigEntry,
  GameContentState,
  InstallJob,
  LaunchError,
  LibraryGame,
  ProtonVersion,
  RunningGame
} from '../../shared/types';
import { api } from '../lib/api';
import { formatBytes, installStatusLabel } from '../lib/format';
import { useI18n } from '../lib/i18n';
import { translate, type Language } from '../../shared/i18n';
import { Modal } from './Modal';

interface LibraryGameDetailsProps {
  game: LibraryGame;
  installJob?: InstallJob;
  installs: InstallJob[];
  libraryGames: LibraryGame[];
  protons: ProtonVersion[];
  gameConfig?: GameConfigEntry;
  runningGame?: RunningGame;
  launchError?: LaunchError;
  onNotify: (
    message: string,
    kind?: 'info' | 'success' | 'error'
  ) => void;
  onInstall?: () => void;
  onUninstall?: (job: InstallJob) => void;
  onSelectGame?: (game: LibraryGame) => void;
  onClose: () => void;
}

function addonStatusLabel(
  status: GameAddonStatus,
  language: Language
): string {
  switch (status) {
    case 'available':
      return translate(language, 'Disponible');
    case 'queued':
      return translate(language, 'En cola');
    case 'resolving':
      return translate(language, 'Resolviendo');
    case 'downloading':
      return translate(language, 'Descargando');
    case 'paused':
      return translate(language, 'En pausa');
    case 'installing':
      return translate(language, 'Instalando');
    case 'installed':
      return translate(language, 'Instalado');
    case 'error':
      return translate(language, 'Error');
    default:
      return translate(language, 'Disponible');
  }
}

function cleanError(reason: unknown): string {
  const message = reason instanceof Error ? reason.message : '';
  return message.replace(
    /^Error invoking remote method '[^']+':\s*(Error:\s*)?/,
    ''
  );
}

export function LibraryGameDetails({
  game,
  installJob,
  installs,
  libraryGames,
  protons,
  gameConfig,
  runningGame,
  launchError,
  onNotify,
  onInstall,
  onUninstall,
  onSelectGame,
  onClose
}: LibraryGameDetailsProps) {
  const { t, language } = useI18n();
  const [compatibility, setCompatibility] =
    useState<GameCompatibility | null>(null);
  const [loadingCompatibility, setLoadingCompatibility] = useState(false);
  const [selectedProton, setSelectedProton] = useState(
    gameConfig?.protonPath ?? ''
  );
  const [cloudSaveSync, setCloudSaveSync] = useState(
    gameConfig?.cloudSaveSync !== false
  );
  const [launchOptions, setLaunchOptions] = useState(
    gameConfig?.launchOptions ?? ''
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [log, setLog] = useState<string | null>(null);
  const [gameContent, setGameContent] = useState<GameContentState | null>(null);
  const [contentLoading, setContentLoading] = useState(false);
  const [contentError, setContentError] = useState<string | null>(null);
  const [contentBusy, setContentBusy] = useState<string | null>(null);

  const installed = installJob?.status === 'installed';
  const activeJob =
    installJob && installJob.status !== 'installed' ? installJob : undefined;
  const running = Boolean(runningGame);
  const bundle = game.bundle === true;
  const edition = bundle && game.installable === false;
  const unsupported = game.installable === false && !bundle;
  const defaultProton =
    protons.find((proton) => proton.isGE) ?? protons[0];
  const baseGame = edition
    ? game.bundledProductIds
        ?.map((id) =>
          libraryGames.find(
            (candidate) =>
              candidate.productId === id &&
              candidate.productId !== game.productId &&
              candidate.bundle !== true &&
              candidate.installable !== false
          )
        )
        .find((candidate): candidate is LibraryGame => Boolean(candidate))
    : undefined;
  const addonJobs = installs.filter(
    (job) =>
      job.kind === 'addon' &&
      job.parentProductId === game.productId
  );
  const addonJobFor = (productId: string): InstallJob | undefined =>
    addonJobs
      .filter((job) => job.productId === productId)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
  const addonStatus = (addon: GameAddon): GameAddonStatus => {
    const job = addonJobFor(addon.productId);
    if (!job || job.status === 'cancelled') {
      return addon.status;
    }
    return job.status === 'downloaded' ? 'installing' : job.status;
  };
  const addons: GameAddon[] = [];
  for (const addon of gameContent?.addons ?? []) {
    addons.push(addon);
  }
  for (const job of addonJobs) {
    if (!addons.some((addon) => addon.productId === job.productId)) {
      addons.push({
        productId: job.productId,
        parentProductId: game.productId,
        title: job.title,
        contentId: job.contentId ?? '',
        packageFormat: job.packageFormat ?? 'MSIXVC',
        sizeBytes: job.sizeBytes,
        status:
          job.status === 'cancelled'
            ? 'available'
            : job.status === 'downloaded'
              ? 'installing'
              : job.status
      });
    }
  }
  addons.sort((a, b) => a.title.localeCompare(b.title, language));

  useEffect(() => {
    const configured = gameConfig?.protonPath;
    setSelectedProton(
      configured && protons.some((proton) => proton.path === configured)
        ? configured
        : ''
    );
  }, [gameConfig?.protonPath, protons]);

  useEffect(() => {
    setCloudSaveSync(gameConfig?.cloudSaveSync !== false);
  }, [gameConfig?.cloudSaveSync]);

  useEffect(() => {
    setLaunchOptions(gameConfig?.launchOptions ?? '');
  }, [gameConfig?.launchOptions]);

  useEffect(() => {
    if (!installed) {
      setCompatibility(null);
      return;
    }
    let cancelled = false;
    setLoadingCompatibility(true);
    api
      .getGameCompatibility(game.productId)
      .then((value) => {
        if (!cancelled) {
          setCompatibility(value);
        }
      })
      .catch((reason: unknown) => {
        if (!cancelled) {
          setError(cleanError(reason) || t('No se pudo iniciar el juego.'));
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoadingCompatibility(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [game.productId, installed]);

  const loadContent = useCallback(
    async (showLoading = true, refresh = false): Promise<void> => {
      if (!installed || bundle) {
        setGameContent(null);
        setContentError(null);
        return;
      }
      if (showLoading) {
        setContentLoading(true);
      }
      setContentError(null);
      try {
        const value = await api.getGameContent(game.productId, refresh);
        setGameContent(value);
        if (value.error) {
          setContentError(value.error);
        }
      } catch (reason) {
        setContentError(cleanError(reason) || t('No se pudo iniciar el juego.'));
      } finally {
        setContentLoading(false);
      }
    },
    [bundle, game.productId, installed]
  );

  useEffect(() => {
    void loadContent();
  }, [loadContent]);

  const installAddon = async (addon: GameAddon): Promise<void> => {
    setContentBusy(addon.productId);
    setContentError(null);
    try {
      const job = await api.installGameContent(
        game.productId,
        addon.productId
      );
      onNotify(
        job.status === 'installed'
          ? `${addon.title} ya estaba instalado.`
          : `Descarga de ${addon.title} iniciada.`,
        'success'
      );
      await loadContent(false);
    } catch (reason) {
      setContentError(cleanError(reason) || t('No se pudo iniciar el juego.'));
    } finally {
      setContentBusy(null);
    }
  };

  const controlAddon = async (
    job: InstallJob,
    action: 'pause' | 'resume' | 'cancel'
  ): Promise<void> => {
    setContentBusy(job.productId);
    setContentError(null);
    try {
      if (action === 'pause') {
        await api.pauseInstall(job.id);
      } else if (action === 'resume') {
        await api.resumeInstall(job.id);
      } else {
        await api.cancelInstall(job.id);
      }
    } catch (reason) {
      setContentError(cleanError(reason) || t('No se pudo iniciar el juego.'));
    } finally {
      setContentBusy(null);
    }
  };

  const openStore = (): void => {
    void api.openExternal(
      `https://apps.microsoft.com/detail/${game.productId}`
    );
  };

  const openFolder = (): void => {
    if (installJob) {
      void api.openInstallFolder(installJob.id);
    }
  };

  const changeProton = async (value: string): Promise<void> => {
    setSelectedProton(value);
    setError(null);
    try {
      await api.setGameProton(game.productId, value || null);
      onNotify(
        value
          ? `Proton actualizado para ${game.title}.`
          : 'Se usará la versión automática de Proton.',
        'success'
      );
    } catch (reason) {
      setError(cleanError(reason) || t('No se pudo iniciar el juego.'));
    }
  };

  const changeCloudSaveSync = async (enabled: boolean): Promise<void> => {
    setCloudSaveSync(enabled);
    setError(null);
    try {
      await api.setGameCloudSaveSync(game.productId, enabled);
      onNotify(
        enabled
          ? t('Sincronización en la nube activada para {title}.', {
              title: game.title
            })
          : t('Se omite la descarga masiva de guardados para {title}.', {
              title: game.title
            }),
        'success'
      );
    } catch (reason) {
      setCloudSaveSync(!enabled);
      setError(cleanError(reason) || t('No se pudo iniciar el juego.'));
    }
  };

  const saveLaunchOptions = async (): Promise<boolean> => {
    const value = launchOptions.trim();
    if (value === (gameConfig?.launchOptions ?? '')) {
      return true;
    }
    setError(null);
    try {
      await api.setGameLaunchOptions(game.productId, value);
      onNotify(
        value
          ? t('Opciones de lanzamiento guardadas.')
          : t('Opciones de lanzamiento borradas.'),
        'success'
      );
      return true;
    } catch (reason) {
      setError(cleanError(reason) || t('No se pudo iniciar el juego.'));
      setLaunchOptions(gameConfig?.launchOptions ?? '');
      return false;
    }
  };

  const loadLog = async (open = true): Promise<void> => {
    const value = await api.getGameLog(game.productId).catch(() => '');
    const text = value || t('Todavía no hay registro de lanzamiento.');
    setLog(text);
    if (open) {
      setLog(text);
    }
  };

  const launch = async (): Promise<void> => {
    setBusy(true);
    setError(null);
    try {
      if (!(await saveLaunchOptions())) {
        return;
      }
      const started = await api.launchGame(game.productId);
      onNotify(
        t('Iniciando {title} con {proton}.', {
          title: game.title,
          proton: started.protonName
        }),
        'success'
      );
    } catch (reason) {
      setError(cleanError(reason) || t('No se pudo iniciar el juego.'));
      await loadLog(false);
    } finally {
      setBusy(false);
    }
  };

  const stop = async (): Promise<void> => {
    setBusy(true);
    try {
      await api.stopGame(game.productId);
      onNotify(t('Deteniendo {title}…', { title: game.title }), 'info');
    } catch {
      setError(t('No se pudo detener el juego.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      labelledBy="library-game-title"
      className="game-modal"
    >
      <button
        type="button"
        className="modal__close"
        onClick={onClose}
        aria-label={t('Cerrar ficha')}
        data-autofocus
      >
        <X size={18} />
      </button>

      <div className="game-modal__layout">
        <div className="game-modal__media">
          {game.coverUrl ? (
            <img src={game.coverUrl} alt={t('Portada de {title}', { title: game.title })} />
          ) : (
            <div className="game-modal__cover-fallback">
              <span>{game.title.slice(0, 1).toUpperCase()}</span>
            </div>
          )}
          <div className="game-modal__media-shade" />
          <span className="game-modal__media-price">
            {game.manual ? t('Añadido') : t('Comprado')}
          </span>
        </div>

        <div className="game-modal__content">
          <p className="game-modal__genres">{t('Biblioteca de Microsoft Store')}</p>
          <h2 id="library-game-title">{game.title}</h2>
          <p className="game-modal__tagline">
            {t('Vinculado a tu cuenta de Xbox y Microsoft Store.')}
          </p>

          <div className="game-modal__badges">
            <span className="chip chip--installed">
              {game.manual ? t('Añadido') : t('Comprado')}
            </span>
            {bundle ? (
              <span className="chip">{t('Edición')}</span>
            ) : (
              <span className="chip">{t('PC')}</span>
            )}
            {unsupported ? (
              <span className="chip chip--blocked">{t('No compatible')}</span>
            ) : null}
          </div>

          <p className="game-modal__description">
            {bundle
              ? t(
                  'Esta edición agrupa varios productos de Microsoft Store. El juego base y sus complementos se administran desde la ficha del juego.'
                )
              : game.manual
                ? t(
                    'Este juego se añadió manualmente a tu biblioteca. La licencia se comprobará al instalar o jugar.'
                  )
                : t(
                    'Este juego forma parte de tus compras de Microsoft Store. Puedes elegir una versión de Proton y lanzarlo desde este equipo.'
                  )}
          </p>

          {bundle ? (
            <div className="game-modal__bundle" role="status">
              <Info size={14} aria-hidden="true" />
              <span>
                {game.unsupportedReason
                  ? t(game.unsupportedReason)
                  : t('Es una edición o paquete que agrupa juegos y complementos.')}
                {baseGame && onSelectGame ? (
                  <button
                    type="button"
                    className="btn btn--ghost btn--small"
                    onClick={() => onSelectGame(baseGame)}
                  >
                    {t('Abrir {title}', { title: baseGame.title })}
                  </button>
                ) : null}
              </span>
            </div>
          ) : unsupported ? (
            <div className="inline-alert game-modal__unsupported" role="status">
              <AlertTriangle size={14} aria-hidden="true" />
              {game.unsupportedReason
                ? t(game.unsupportedReason)
                : t(
                    'Este juego no es compatible con el instalador y el runtime actuales.'
                  )}
            </div>
          ) : null}

          <dl className="game-modal__facts">
            <div>
              <dt>{t('Desarrollador')}</dt>
              <dd>{game.developer}</dd>
            </div>
            <div>
              <dt>{t('Editor')}</dt>
              <dd>{game.publisher ?? 'Microsoft Store'}</dd>
            </div>
            <div>
              <dt>{t('Product ID')}</dt>
              <dd className="mono-value">{game.productId}</dd>
            </div>
            {game.manual ? (
              <div>
                <dt>{t('Origen')}</dt>
                <dd>{t('Añadido manualmente')}</dd>
              </div>
            ) : null}
            {game.sizeBytes ? (
              <div>
                <dt>{t('Descarga estimada')}</dt>
                <dd>{formatBytes(game.sizeBytes, language)}</dd>
              </div>
            ) : null}
          </dl>

          {activeJob ? (
            <p className="game-modal__install-state">
              <span aria-hidden="true" />
              {installStatusLabel(activeJob.status, language)}
            </p>
          ) : null}

          {installed ? (
            <section className="game-launch-panel" aria-label={t('Lanzamiento')}>
              <div className="game-launch-panel__head">
                <div>
                  <p className="game-launch-panel__eyebrow">{t('Lanzamiento')}</p>
                  <h3>{running ? t('Juego en ejecución') : t('Proton y ejecución')}</h3>
                </div>
                {runningGame ? (
                  <span className="game-launch-panel__running">
                    {runningGame.protonName}
                  </span>
                ) : null}
              </div>

              <label className="install-field" htmlFor="game-proton">
                <span className="install-field__label">
                  {compatibility?.requiresXodusRuntime
                    ? t('Proton para DXVK/VKD3D')
                    : t('Versión de Proton')}
                </span>
                <select
                  id="game-proton"
                  value={selectedProton}
                  onChange={(event) => void changeProton(event.target.value)}
                  disabled={busy || running}
                >
                  <option value="">
                    {t('Automático')}
                    {defaultProton ? ` — ${defaultProton.name}` : ''}
                  </option>
                  {protons.map((proton) => (
                    <option key={proton.id} value={proton.path}>
                      {proton.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="install-field" htmlFor="game-launch-options">
                <span className="install-field__label">
                  {t('Opciones de lanzamiento')}
                </span>
                <input
                  id="game-launch-options"
                  type="text"
                  value={launchOptions}
                  onChange={(event) => setLaunchOptions(event.target.value)}
                  onBlur={() => void saveLaunchOptions()}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      event.currentTarget.blur();
                    }
                  }}
                  placeholder="-novid -windowed"
                  maxLength={2000}
                  spellCheck={false}
                  autoComplete="off"
                  disabled={busy || running}
                />
              </label>
              <p className="game-launch-panel__hint">
                {t(
                  'Argumentos extra para el ejecutable, como en Steam. Separa los argumentos con espacios; usa comillas para valores con espacios.'
                )}
              </p>

              {compatibility?.requiresXodusRuntime ? (
                <div className="game-launch-panel__toggle">
                  <span className="install-field__label">
                    {t('Guardados en la nube')}
                  </span>
                  <label className="game-launch-panel__toggle-row">
                    <input
                      type="checkbox"
                      checked={cloudSaveSync}
                      onChange={(event) =>
                        void changeCloudSaveSync(event.target.checked)
                      }
                      disabled={busy || running}
                    />
                    <span>
                      {cloudSaveSync
                        ? t(
                            'Sincronizar al iniciar. La primera carga puede tardar varios minutos.'
                          )
                        : t(
                            'Omitir la descarga masiva y usar la caché local.'
                          )}
                    </span>
                  </label>
                </div>
              ) : null}

              {protons.length === 0 ? (
                <div className="inline-alert" role="alert">
                  {t('No hay versiones de Proton en {path}.', {
                    path: '~/.local/share/Steam/compatibilitytools.d'
                  })}
                </div>
              ) : null}

              {loadingCompatibility ? (
                <p className="game-launch-panel__hint">
                  {t('Analizando ejecutable y compatibilidad…')}
                </p>
              ) : null}

              {compatibility ? (
                <>
                  <div className="game-launch-panel__badges">
                    {compatibility.labels.map((label) => (
                      <span className="chip" key={label}>
                        {t(label)}
                      </span>
                    ))}
                    {compatibility.eacRuntime ? (
                      <span className="chip">{t('EAC runtime instalado')}</span>
                    ) : null}
                    {compatibility.battlEyeRuntime ? (
                      <span className="chip">{t('BattlEye runtime instalado')}</span>
                    ) : null}
                  </div>
                  {compatibility.warnings.map((warning) => (
                    <div
                      className="inline-alert"
                      role="status"
                      key={warning}
                    >
                      <AlertTriangle size={14} aria-hidden="true" />
                      {t(warning)}
                    </div>
                  ))}
                </>
              ) : null}

              {error ? (
                <div className="inline-alert" role="alert">
                  {t(error)}
                </div>
              ) : launchError ? (
                <div className="inline-alert" role="alert">
                  <AlertTriangle size={14} aria-hidden="true" />
                  {t(launchError.message)}
                </div>
              ) : null}

              <div className="game-launch-panel__actions">
                {running ? (
                  <button
                    type="button"
                    className="btn btn--primary"
                    onClick={() => void stop()}
                    disabled={busy}
                  >
                    <Square size={15} fill="currentColor" />
                    {t('Detener')}
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn btn--primary"
                    onClick={() => void launch()}
                    disabled={
                      busy ||
                      unsupported ||
                      loadingCompatibility ||
                      protons.length === 0 ||
                      compatibility?.level === 'blocked' ||
                      !compatibility?.executable
                    }
                  >
                    <Play size={16} fill="currentColor" />
                    {busy ? t('Iniciando…') : t('Jugar')}
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn--ghost"
                  onClick={openFolder}
                >
                  <FolderOpen size={16} />
                  {t('Abrir carpeta')}
                </button>
                <button
                  type="button"
                  className="btn btn--ghost btn--small"
                  onClick={() => void loadLog()}
                >
                  <Terminal size={14} />
                  {t('Ver registro')}
                </button>
                {onUninstall && installJob ? (
                  <button
                    type="button"
                    className="btn btn--danger btn--small"
                    onClick={() => onUninstall(installJob)}
                    disabled={busy || running}
                    title={
                      running
                        ? t('Detén el juego antes de desinstalarlo.')
                        : undefined
                    }
                  >
                    <Trash2 size={14} />
                    {t('Desinstalar')}
                  </button>
                ) : null}
              </div>

              {log !== null ? (
                <pre className="game-launch-panel__log">{log}</pre>
              ) : null}

              <p className="game-launch-panel__hint">
                {compatibility?.requiresXodusRuntime
                  ? cloudSaveSync
                    ? t(
                        'Este juego GDK usa el runtime experimental de Xodus (runtime Standard de Nexus + bridge TCP de xodus-service). La sincronización de guardados en la nube está activada; la primera carga puede tardar varios minutos. Si se queda en “CARGANDO… ESPERA”, desactívala arriba. El Proton seleccionado solo aporta DXVK/VKD3D.'
                      )
                    : t(
                        'Este juego GDK usa el runtime experimental de Xodus (runtime Standard de Nexus + bridge TCP de xodus-service). La descarga masiva de guardados está desactivada; se usa la caché local. El Proton seleccionado solo aporta DXVK/VKD3D.'
                      )
                  : t(
                      'El lanzamiento usa el backend local de Xodus para materializar el ejecutable y Proton para ejecutarlo. Cambiar de Proton reutiliza el prefijo de Xodus y puede actualizarlo; la compatibilidad con anticheat y DRM depende del juego.'
                    )}
              </p>
            </section>
          ) : null}

          {installed && !bundle ? (
            <section className="game-content" aria-label={t('Complementos')}>
              <div className="game-content__head">
                <div>
                  <p className="game-launch-panel__eyebrow">
                    {t('Contenido adicional')}
                  </p>
<h3>{t('Complementos')}</h3>
                </div>
                <button
                  type="button"
                  className="btn btn--ghost btn--small"
                  onClick={() => void loadContent(true, true)}
                  disabled={contentLoading}
                >
                  <RefreshCw
                    size={13}
                    className={contentLoading ? 'icon-spin' : undefined}
                  />
                  {contentLoading ? t('Buscando…') : t('Buscar')}
                </button>
              </div>

              {contentError ? (
                <div className="inline-alert" role="alert">
                  {t(contentError)}
                </div>
              ) : null}

              {contentLoading && addons.length === 0 ? (
                <p className="game-content__empty">
                  {t('Buscando complementos en Microsoft Store…')}
                </p>
              ) : gameContent &&
                addons.length === 0 &&
                !contentError ? (
                <p className="game-content__empty">
                  {t('Microsoft Store no ha devuelto complementos para este juego.')}
                </p>
              ) : null}

              {addons.length > 0 ? (
                <div className="game-content__list">
                  {addons.map((addon) => {
                    const job = addonJobFor(addon.productId);
                    const status = addonStatus(addon);
                    const active =
                      status === 'queued' ||
                      status === 'resolving' ||
                      status === 'downloading' ||
                      status === 'paused' ||
                      status === 'installing';
                    const progress = Math.max(
                      0,
                      Math.min(
                        100,
                        job?.progress ?? addon.progress ?? 0
                      )
                    );
                    const busy = contentBusy === addon.productId;
                    return (
                      <article
                        className="game-content__item"
                        key={addon.productId}
                      >
                        <div className="game-content__body">
                          <h4>{addon.title}</h4>
                          <p className="game-content__meta">
                            {addon.sizeBytes
                              ? formatBytes(addon.sizeBytes, language)
                              : t('Tamaño desconocido')}
                            {' · '}
                            {addonStatusLabel(status, language)}
                          </p>
                          {active ? (
                            <div
                              className="game-content__progress"
                              role="progressbar"
                              aria-valuemin={0}
                              aria-valuemax={100}
                              aria-valuenow={Math.round(progress)}
                              aria-label={t('Progreso de {title}', { title: addon.title })}
                            >
                              <span
                                style={{
                                  width: `${Math.round(progress)}%`
                                }}
                              />
                            </div>
                          ) : null}
                          {status === 'error' ? (
                            <p className="game-content__error">
                              {t(
                                job?.error ??
                                  addon.error ??
                                  'No se pudo instalar el complemento.'
                              )}
                            </p>
                          ) : null}
                        </div>

                        <div className="game-content__actions">
                          {status === 'installed' ? (
                            <>
                              <span className="chip chip--installed">
                                <CheckCircle2 size={11} aria-hidden="true" />
                                {t('Instalado')}
                              </span>
                              {job ? (
                                <button
                                  type="button"
                                  className="btn btn--danger btn--small"
                                  onClick={() => onUninstall?.(job)}
                                  disabled={busy || running}
                                  title={
                                    running
                                      ? t(
                                          'Detén el juego antes de desinstalar el complemento.'
                                        )
                                      : undefined
                                  }
                                >
                                  <Trash2 size={13} />
                                  {t('Desinstalar')}
                                </button>
                              ) : null}
                            </>
                          ) : active ? (
                            <>
                              {status === 'paused' ? (
                                <button
                                  type="button"
                                  className="btn btn--primary btn--small"
                                  onClick={() =>
                                    job
                                      ? void controlAddon(job, 'resume')
                                      : undefined
                                  }
                                  disabled={busy || !job}
                                >
                                  <Play size={13} fill="currentColor" />
                                  {t('Reanudar')}
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  className="btn btn--ghost btn--small"
                                  onClick={() =>
                                    job
                                      ? void controlAddon(job, 'pause')
                                      : undefined
                                  }
                                  disabled={
                                    busy ||
                                    !job ||
                                    status === 'queued'
                                  }
                                >
                                  <Pause size={13} />
                                  {t('Pausar')}
                                </button>
                              )}
                              <button
                                type="button"
                                className="btn btn--danger btn--small"
                                onClick={() =>
                                  job
                                    ? void controlAddon(job, 'cancel')
                                    : undefined
                                }
                                disabled={busy || !job}
                              >
                                <X size={13} />
                                {t('Cancelar')}
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                className="btn btn--primary btn--small"
                                onClick={() => void installAddon(addon)}
                                disabled={busy || running}
                                title={
                                  running
                                    ? t(
                                        'Detén el juego antes de instalar el complemento.'
                                      )
                                    : undefined
                                }
                              >
                                {status === 'error' ? (
                                  <RotateCcw size={13} />
                                ) : (
                                  <Download size={13} />
                                )}
                                {busy
                                  ? 'Preparando…'
                                  : status === 'error'
                                    ? t('Reintentar')
                                    : t('Instalar')}
                              </button>
                              {status === 'error' && job ? (
                                <button
                                  type="button"
                                  className="btn btn--danger btn--small"
                                  onClick={() =>
                                    void controlAddon(job, 'cancel')
                                  }
                                  disabled={busy}
                                >
                                  <X size={13} />
                                  {t('Cancelar')}
                                </button>
                              ) : null}
                            </>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              ) : null}

              <p className="game-launch-panel__hint">
                {t(
                  'Los complementos compatibles se descargan como contenido del juego base y se montan al iniciar. La licencia la verifica el backend de Xodus; Linuxbox no la elude.'
                )}
              </p>
            </section>
          ) : null}

          <div className="game-modal__actions">
            {installed || activeJob ? null : edition ? (
              baseGame && onSelectGame ? (
                <button
                  type="button"
                  className="btn btn--primary"
                  onClick={() => onSelectGame(baseGame)}
                >
                  <Play size={16} fill="currentColor" />
                  {t('Abrir {title}', { title: baseGame.title })}
                </button>
              ) : (
                <button
                  type="button"
                  className="btn btn--ghost"
                  disabled
                  title={
                    game.unsupportedReason
                      ? t(game.unsupportedReason)
                      : undefined
                  }
                >
                  <Info size={16} />
                  {t('Edición')}
                </button>
              )
            ) : unsupported ? (
              <button
                type="button"
                className="btn btn--ghost"
                disabled
                title={
                  game.unsupportedReason
                    ? t(game.unsupportedReason)
                    : undefined
                }
              >
                <Download size={16} />
                {t('No compatible')}
              </button>
            ) : (
              <button
                type="button"
                className="btn btn--primary"
                onClick={onInstall}
              >
                <Download size={16} />
                {t('Instalar')}
              </button>
            )}
            <button type="button" className="btn btn--ghost" onClick={openStore}>
              <ExternalLink size={16} />
              {t('Abrir en Microsoft Store')}
            </button>
            <button type="button" className="btn btn--ghost" onClick={onClose}>
              {t('Cerrar')}
            </button>
          </div>

          <p className="game-modal__note">
            <Info size={14} aria-hidden="true" />
            {installed
              ? t(
                  'La licencia y el ejecutable se preparan con el adaptador temporal de Xodus; Proton se elige por juego.'
                )
              : t(
                  'La instalación usa el adaptador temporal de Xodus y queda pendiente de sustituirse por una implementación nativa.'
                )}
          </p>
        </div>
      </div>
    </Modal>
  );
}

import { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  FolderOpen,
  Play,
  RefreshCw,
  Search,
  ShieldCheck,
  Square,
  Store
} from 'lucide-react';
import type {
  AuthState,
  GameConfigEntry,
  InstallJob,
  LaunchError,
  LibraryGame,
  LibraryState,
  ProtonVersion,
  RunningGame
} from '../../shared/types';
import { api } from '../lib/api';
import { installStatusLabel } from '../lib/format';
import { InstallGameDialog } from '../components/InstallGameDialog';
import { LibraryGameDetails } from '../components/LibraryGameDetails';
import { PageHeader } from '../components/PageHeader';
import { UninstallDialog } from '../components/UninstallDialog';

interface LibraryPageProps {
  auth: AuthState;
  library: LibraryState;
  installs: InstallJob[];
  protons: ProtonVersion[];
  gameConfigs: Record<string, GameConfigEntry>;
  runningGames: RunningGame[];
  launchErrors: LaunchError[];
  onOpenAuth: () => void;
  onNotify: (
    message: string,
    kind?: 'info' | 'success' | 'error'
  ) => void;
}

type AvailabilityFilter = 'all' | 'available' | 'unavailable';

function updatedLabel(updatedAt: string | undefined): string | null {
  if (!updatedAt) {
    return null;
  }
  const date = new Date(updatedAt);
  if (Number.isNaN(date.getTime())) {
    return null;
  }
  return date.toLocaleString('es-ES', {
    dateStyle: 'short',
    timeStyle: 'short'
  });
}

export function LibraryPage({
  auth,
  library,
  installs,
  protons,
  gameConfigs,
  runningGames,
  launchErrors,
  onOpenAuth,
  onNotify
}: LibraryPageProps) {
  const [query, setQuery] = useState('');
  const [availability, setAvailability] =
    useState<AvailabilityFilter>('all');
  const [refreshing, setRefreshing] = useState(false);
  const [selected, setSelected] = useState<LibraryGame | null>(null);
  const [installGame, setInstallGame] = useState<LibraryGame | null>(null);
  const [uninstallJob, setUninstallJob] = useState<InstallJob | null>(null);
  const [storeBusy, setStoreBusy] = useState(false);
  const [storeCopied, setStoreCopied] = useState(false);
  const storeLogin = auth.storeLogin;

  const ownedProductIds = useMemo(
    () => new Set(library.games.map((game) => game.productId)),
    [library.games]
  );
  const games = useMemo<LibraryGame[]>(() => {
    const merged = new Map(
      library.games.map((game) => [game.productId, game])
    );
    for (const job of installs) {
      if ((job.kind ?? 'game') !== 'game' || job.status !== 'installed') {
        continue;
      }
      if (!merged.has(job.productId)) {
        merged.set(job.productId, {
          id: job.productId,
          productId: job.productId,
          title: job.title,
          developer: 'Instalado en Linuxbox',
          coverUrl: job.coverUrl,
          kind: 'owned'
        });
      }
    }
    return [...merged.values()];
  }, [library.games, installs]);

  const isUnavailable = (game: LibraryGame): boolean =>
    game.installable === false;
  const unavailableCount = games.filter(isUnavailable).length;
  const availableCount = games.length - unavailableCount;

  const visible = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase('es');
    return games.filter((game) => {
      if (availability === 'available' && isUnavailable(game)) {
        return false;
      }
      if (availability === 'unavailable' && !isUnavailable(game)) {
        return false;
      }
      if (!needle) {
        return true;
      }
      return `${game.title} ${game.developer} ${game.productId}`
        .toLocaleLowerCase('es')
        .includes(needle);
    });
  }, [availability, games, query]);

  const resetFilters = (): void => {
    setQuery('');
    setAvailability('all');
  };

  const signedIn = auth.status === 'signed-in';
  const loading =
    signedIn &&
    library.status === 'loading' &&
    games.length === 0 &&
    !library.error;
  const busy = refreshing || library.refreshing === true;
  const updated = updatedLabel(library.updatedAt);

  const refresh = async (): Promise<void> => {
    setRefreshing(true);
    try {
      const next = await api.refreshLibrary();
      if (next.error) {
        onNotify(next.error, 'error');
      } else if (next.status === 'ready') {
        onNotify(
          next.games.length > 0
            ? `Biblioteca actualizada: ${next.games.length} juegos comprados.`
            : 'No hay juegos comprados en esta cuenta.',
          'success'
        );
      }
    } catch {
      onNotify('No se pudo actualizar la biblioteca.', 'error');
    } finally {
      setRefreshing(false);
    }
  };

  const reauthenticate = async (): Promise<void> => {
    try {
      await api.logout();
      onOpenAuth();
    } catch {
      onNotify('No se pudo cerrar la sesión. Inténtalo desde Ajustes.', 'error');
    }
  };

  const startStoreAuthorization = async (): Promise<void> => {
    setStoreBusy(true);
    try {
      await api.authorizeStore();
    } catch (error) {
      onNotify(
        error instanceof Error
          ? error.message
          : 'No se pudo autorizar Microsoft Store. Inténtalo de nuevo.',
        'error'
      );
    } finally {
      setStoreBusy(false);
    }
  };

  const cancelStoreAuthorization = async (): Promise<void> => {
    setStoreBusy(true);
    try {
      await api.cancelStoreAuthorization();
    } finally {
      setStoreBusy(false);
    }
  };

  const copyStoreCode = async (): Promise<void> => {
    if (!storeLogin) {
      return;
    }
    const ok = await api.copyText(storeLogin.userCode);
    setStoreCopied(ok);
    if (ok) {
      window.setTimeout(() => setStoreCopied(false), 2200);
    }
  };

  const needsReauth = library.sessionRequired === true;

  const installFor = (game: LibraryGame): InstallJob | undefined =>
    installs.find(
      (job) =>
        (job.kind ?? 'game') === 'game' &&
        job.productId === game.productId &&
        job.status !== 'cancelled' &&
        job.status !== 'error'
    );

  const openInstallFolder = async (job: InstallJob): Promise<void> => {
    const ok = await api.openInstallFolder(job.id);
    if (!ok) {
      onNotify('No se pudo abrir la carpeta de instalación.', 'error');
    }
  };

  const runningFor = (game: LibraryGame): RunningGame | undefined =>
    runningGames.find((running) => running.productId === game.productId);

  const launch = async (game: LibraryGame): Promise<void> => {
    try {
      const running = await api.launchGame(game.productId);
      onNotify(
        `Iniciando ${game.title} con ${running.protonName}.`,
        'success'
      );
    } catch (reason) {
      onNotify(
        reason instanceof Error
          ? reason.message.replace(
              /^Error invoking remote method '[^']+':\s*(Error:\s*)?/,
              ''
            )
          : 'No se pudo iniciar el juego.',
        'error'
      );
    }
  };

  const stop = async (game: LibraryGame): Promise<void> => {
    try {
      await api.stopGame(game.productId);
      onNotify(`Deteniendo ${game.title}…`, 'info');
    } catch {
      onNotify('No se pudo detener el juego.', 'error');
    }
  };

  const queueInstall = (job: InstallJob): void => {
    setInstallGame(null);
    onNotify(`Instalación de ${job.title} iniciada.`, 'success');
  };

  return (
    <div className="page library-page">
      <PageHeader
        title="Biblioteca"
        subtitle="Tus juegos comprados en Microsoft Store y tus instalaciones locales."
        aside={
          <span>
            {signedIn
              ? loading
                ? 'Cargando…'
                : library.storeAuthRequired
                  ? 'Autorización pendiente'
                  : query.trim() || availability !== 'all'
                    ? `${visible.length} de ${games.length} ${
                        games.length === 1 ? 'juego' : 'juegos'
                      }`
                    : `${games.length} ${
                        games.length === 1 ? 'juego' : 'juegos'
                      }`
              : 'Sin conectar'}
          </span>
        }
      />

      {!signedIn ? (
        <div className="empty-state library-gate">
          <ShieldCheck size={28} strokeWidth={1.5} aria-hidden="true" />
          <h2>Conecta tu cuenta para ver tu biblioteca</h2>
          <p>
            Inicia sesión con Microsoft para cargar los juegos que has comprado
            en Microsoft Store. La biblioteca se guardará en caché en este
            equipo para que puedas consultarla sin conexión.
          </p>
          <button type="button" className="btn btn--primary" onClick={onOpenAuth}>
            Iniciar sesión con Microsoft
          </button>
        </div>
      ) : (
        <>
          <div className="library-toolbar">
            <div className="library-toolbar__left">
              <label className="search library-search">
                <Search size={16} aria-hidden="true" />
                <input
                  type="search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Buscar en tu biblioteca"
                  aria-label="Buscar en tu biblioteca"
                />
              </label>

              <div
                className="filter-chips library-filters"
                role="group"
                aria-label="Filtrar por disponibilidad"
              >
                <button
                  type="button"
                  className="filter-chip"
                  aria-pressed={availability === 'all'}
                  onClick={() => setAvailability('all')}
                  title="Mostrar todos los juegos"
                >
                  Todos
                  <span className="filter-chip__count">{games.length}</span>
                </button>
                <button
                  type="button"
                  className="filter-chip"
                  aria-pressed={availability === 'available'}
                  onClick={() => setAvailability('available')}
                  title="Juegos instalados o con paquete de PC disponible"
                >
                  Disponibles
                  <span className="filter-chip__count">{availableCount}</span>
                </button>
                <button
                  type="button"
                  className="filter-chip"
                  aria-pressed={availability === 'unavailable'}
                  onClick={() => setAvailability('unavailable')}
                  title="Juegos sin paquete de PC o ediciones"
                >
                  No disponibles
                  <span className="filter-chip__count">{unavailableCount}</span>
                </button>
              </div>
            </div>

            <div className="library-toolbar__right">
              <span className="library-toolbar__hint">
                <ShieldCheck size={14} aria-hidden="true" />
                {updated ? `Actualizado ${updated}` : 'Biblioteca de Microsoft Store'}
              </span>
              <button
                type="button"
                className="btn btn--ghost btn--small"
                onClick={() => void refresh()}
                disabled={busy}
              >
                <RefreshCw size={14} className={busy ? 'icon-spin' : undefined} />
                {busy ? 'Actualizando…' : 'Actualizar'}
              </button>
            </div>
          </div>

          {library.error && games.length > 0 ? (
            <div className="library-alert">
              <div className="inline-alert" role="alert">
                {library.error}
              </div>
              <button
                type="button"
                className="btn btn--ghost btn--small"
                onClick={() => void refresh()}
                disabled={busy}
              >
                Reintentar
              </button>
            </div>
          ) : null}

          {library.storeAuthRequired ? (
            <div className="library-store-auth">
              <span className="library-store-auth__icon" aria-hidden="true">
                <Store size={22} strokeWidth={1.5} />
              </span>
              <div className="library-store-auth__body">
                <h2>Conecta Microsoft Store</h2>
                {storeLogin?.active ? (
                  <>
                    <p>
                      Introduce este código en{' '}
                      <strong>microsoft.com/link</strong> para autorizar la
                      lectura de tus compras. Es una autorización adicional de
                      Microsoft Store; tu sesión de Xbox seguirá activa.
                    </p>
                    <div className="library-store-auth__code">
                      <code>{storeLogin.userCode}</code>
                      <button
                        type="button"
                        className="btn btn--ghost btn--small"
                        onClick={() => void copyStoreCode()}
                      >
                        {storeCopied ? <Check size={14} /> : <Copy size={14} />}
                        {storeCopied ? 'Copiado' : 'Copiar'}
                      </button>
                    </div>
                    {storeLogin.error ? (
                      <div className="inline-alert" role="alert">
                        {storeLogin.error}
                      </div>
                    ) : null}
                    <div className="library-error-actions">
                      <button
                        type="button"
                        className="btn btn--primary btn--small"
                        onClick={() =>
                          void api.openExternal(storeLogin.verificationUri)
                        }
                      >
                        <ExternalLink size={14} />
                        Abrir microsoft.com/link
                      </button>
                      <button
                        type="button"
                        className="btn btn--ghost btn--small"
                        onClick={() => void cancelStoreAuthorization()}
                        disabled={storeBusy}
                      >
                        Cancelar
                      </button>
                    </div>
                    <p className="library-store-auth__status">
                      <span className="spinner spinner--small" aria-hidden="true" />
                      Esperando a que completes la autorización…
                    </p>
                  </>
                ) : (
                  <>
                    <p>
                      Tu cuenta de Xbox ya está conectada. Microsoft pide una
                      autorización adicional de Store para leer los juegos que
                      has comprado. Solo tendrás que hacerlo una vez.
                    </p>
                    {storeLogin?.error ? (
                      <div className="inline-alert" role="alert">
                        {storeLogin.error}
                      </div>
                    ) : null}
                    <div className="library-error-actions">
                      <button
                        type="button"
                        className="btn btn--primary btn--small"
                        onClick={() => void startStoreAuthorization()}
                        disabled={storeBusy || busy}
                      >
                        {storeBusy ? 'Generando código…' : 'Autorizar Microsoft Store'}
                      </button>
                    </div>
                  </>
                )}
              </div>
            </div>
          ) : null}

          {!library.storeAuthRequired && loading ? (
            <div className="library-loading">
              <span className="spinner spinner--small" aria-hidden="true" />
              Cargando tus juegos comprados desde Microsoft Store…
            </div>
          ) : null}

          {!library.storeAuthRequired && !loading && games.length === 0 && !library.error ? (
            <div className="empty-state empty-state--compact library-empty">
              <RefreshCw size={24} strokeWidth={1.5} aria-hidden="true" />
              <h2>No hay juegos comprados</h2>
              <p>
                No encontramos compras en esta cuenta. Si acabas de comprar un
                juego, pulsa Actualizar. También puedes comprobar la cuenta en
                xbox.com.
              </p>
              <button
                type="button"
                className="btn btn--ghost btn--small"
                onClick={() => void refresh()}
                disabled={busy}
              >
                {busy ? 'Actualizando…' : 'Actualizar biblioteca'}
              </button>
            </div>
          ) : null}

          {!library.storeAuthRequired && !loading && games.length === 0 && library.error ? (
            <div className="empty-state empty-state--compact library-empty">
              <ShieldCheck size={24} strokeWidth={1.5} aria-hidden="true" />
              <h2>No se pudo cargar la biblioteca</h2>
              <p>{library.error}</p>
              <div className="library-error-actions">
                {needsReauth ? (
                  <button
                    type="button"
                    className="btn btn--primary btn--small"
                    onClick={() => void reauthenticate()}
                  >
                    Volver a iniciar sesión
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn btn--ghost btn--small"
                    onClick={() => void refresh()}
                    disabled={busy}
                  >
                    {busy ? 'Reintentando…' : 'Reintentar'}
                  </button>
                )}
                {needsReauth ? (
                  <button
                    type="button"
                    className="btn btn--ghost btn--small"
                    onClick={() => void refresh()}
                    disabled={busy}
                  >
                    {busy ? 'Reintentando…' : 'Reintentar'}
                  </button>
                ) : null}
              </div>
            </div>
          ) : null}

          {!loading && games.length > 0 ? (
            <div className="library-list">
              {visible.length === 0 ? (
                <div className="empty-state empty-state--compact">
                  <Search size={24} strokeWidth={1.5} aria-hidden="true" />
                  <h2>Sin resultados</h2>
                  <p>
                    {query.trim()
                      ? `Ningún juego coincide con “${query.trim()}”.`
                      : availability === 'available'
                        ? 'No hay juegos disponibles para descargar o jugar.'
                        : 'No hay juegos sin descarga directa.'}
                  </p>
                  <button
                    type="button"
                    className="btn btn--ghost btn--small"
                    onClick={resetFilters}
                  >
                    Limpiar filtros
                  </button>
                </div>
              ) : (
                visible.map((game) => {
                  const job = installFor(game);
                  const running = runningFor(game);
                  const owned = ownedProductIds.has(game.productId);
                  const bundle = game.bundle === true;
                  const edition = bundle && game.installable === false;
                  const unsupported = game.installable === false && !bundle;
                  return (
                    <article className="game-row" key={game.id}>
                      <button
                        type="button"
                        className="game-row__cover"
                        onClick={() => setSelected(game)}
                        aria-label={`Abrir ficha de ${game.title}`}
                      >
                        {game.coverUrl ? (
                          <img src={game.coverUrl} alt="" loading="lazy" />
                        ) : (
                          <span className="game-row__cover-fallback">
                            {game.title.slice(0, 1).toUpperCase()}
                          </span>
                        )}
                      </button>

                      <div className="game-row__body">
                        <button
                          type="button"
                          className="game-row__title"
                          onClick={() => setSelected(game)}
                        >
                          {game.title}
                        </button>
                        <div className="game-row__meta">
                          <span className="library-owned-badge">
                            <Check size={12} aria-hidden="true" />
                            {owned ? 'Comprado' : 'Instalado'}
                          </span>
                          <span>{game.developer}</span>
                          {job?.status === 'installed' ? (
                            <span className="game-row__proton">
                              {running
                                ? 'Jugando'
                                : gameConfigs[game.productId]?.protonName ??
                                  'Proton automático'}
                            </span>
                          ) : null}
                          <span className="mono-value">{game.productId}</span>
                        </div>
                      </div>

                      <div className="game-row__actions">
                        <button
                          type="button"
                          className="btn btn--ghost btn--small"
                          onClick={() => setSelected(game)}
                        >
                          Ficha
                        </button>
                        {job ? (
                          job.status === 'installed' ? (
                            <>
                              {running ? (
                                <button
                                  type="button"
                                  className="btn btn--ghost btn--small"
                                  onClick={() => void stop(game)}
                                >
                                  <Square size={13} fill="currentColor" />
                                  Detener
                                </button>
                              ) : unsupported ? (
                                <span
                                  className="game-row__install-state game-row__install-state--blocked"
                                  title={game.unsupportedReason}
                                >
                                  <span aria-hidden="true" />
                                  No compatible
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  className="btn btn--primary btn--small"
                                  onClick={() => void launch(game)}
                                >
                                  <Play size={14} fill="currentColor" />
                                  Jugar
                                </button>
                              )}
                              <button
                                type="button"
                                className="btn btn--ghost btn--small"
                                onClick={() => void openInstallFolder(job)}
                              >
                                <FolderOpen size={14} />
                                Abrir carpeta
                              </button>
                            </>
                          ) : (
                            <span
                              className={`game-row__install-state game-row__install-state--${job.status}`}
                            >
                              <span aria-hidden="true" />
                              {installStatusLabel(job.status)}
                            </span>
                          )
                        ) : edition ? (
                          <span
                            className="game-row__install-state"
                            title={game.unsupportedReason}
                          >
                            <span aria-hidden="true" />
                            Edición
                          </span>
                        ) : unsupported ? (
                          <span
                            className="game-row__install-state game-row__install-state--blocked"
                            title={game.unsupportedReason}
                          >
                            <span aria-hidden="true" />
                            No compatible
                          </span>
                        ) : (
                          <button
                            type="button"
                            className="btn btn--primary btn--small"
                            onClick={() => setInstallGame(game)}
                          >
                            <Download size={14} />
                            Instalar
                          </button>
                        )}
                      </div>
                    </article>
                  );
                })
              )}
            </div>
          ) : null}

          <p className="demo-note">
            Se muestran juegos comprados en Microsoft Store y juegos instalados
            localmente; no se incluyen juegos de Game Pass ni aplicaciones. El
            lanzamiento usa el backend local de Xodus y las versiones de Proton
            de <code>compatibilitytools.d</code>.
          </p>
        </>
      )}

      {selected ? (
        <LibraryGameDetails
          game={selected}
          installJob={installFor(selected)}
          installs={installs}
          libraryGames={games}
          protons={protons}
          gameConfig={gameConfigs[selected.productId]}
          runningGame={runningFor(selected)}
          launchError={launchErrors.find(
            (error) => error.productId === selected.productId
          )}
          onNotify={onNotify}
          onInstall={() => {
            const game = selected;
            setSelected(null);
            setInstallGame(game);
          }}
          onUninstall={(job) => {
            setSelected(null);
            setUninstallJob(job);
          }}
          onSelectGame={(game) => setSelected(game)}
          onClose={() => setSelected(null)}
        />
      ) : null}

      {uninstallJob ? (
        <UninstallDialog
          job={uninstallJob}
          onClose={() => setUninstallJob(null)}
          onUninstalled={(job) => {
            setUninstallJob(null);
            onNotify(
              job.kind === 'addon'
                ? `${job.title} desinstalado.`
                : `${job.title} desinstalado. Los datos de Proton se conservaron.`,
              'success'
            );
          }}
        />
      ) : null}

      {installGame ? (
        <InstallGameDialog
          game={installGame}
          onClose={() => setInstallGame(null)}
          onQueued={queueInstall}
        />
      ) : null}
    </div>
  );
}

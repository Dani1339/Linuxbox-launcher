import { useMemo, useState } from 'react';
import { Gamepad2, Play, ShieldCheck, Square } from 'lucide-react';
import type {
  AuthState,
  GameConfigEntry,
  InstallJob,
  LibraryState,
  RunningGame
} from '../../shared/types';
import { DISCOVER_GAMES, type Game } from '../data/catalog';
import { localizeDemoGame } from '../data/demo-i18n';
import { GameTile } from '../components/GameTile';
import { MicrosoftMark } from '../components/MicrosoftMark';
import { RecentGameCard } from '../components/RecentGameCard';
import { Shelf } from '../components/Shelf';
import { api } from '../lib/api';
import { useI18n } from '../lib/i18n';
import { formatLastPlayed } from '../lib/format';
import {
  buildRecentGames,
  type RecentGame
} from '../lib/recent-games';

interface HomePageProps {
  auth: AuthState;
  library: LibraryState;
  installs: InstallJob[];
  gameConfigs: Record<string, GameConfigEntry>;
  runningGames: RunningGame[];
  onOpenAuth: () => void;
  onOpenGame: (game: Game) => void;
  onNavigateStore: () => void;
  onNavigateLibrary: () => void;
  onNotify: (
    message: string,
    kind?: 'info' | 'success' | 'error'
  ) => void;
}

function cleanError(reason: unknown): string {
  const message = reason instanceof Error ? reason.message : '';
  return message.replace(
    /^Error invoking remote method '[^']+':\s*(Error:\s*)?/,
    ''
  );
}

export function HomePage({
  auth,
  library,
  installs,
  gameConfigs,
  runningGames,
  onOpenAuth,
  onOpenGame,
  onNavigateStore,
  onNavigateLibrary,
  onNotify
}: HomePageProps) {
  const { t, language } = useI18n();
  const [busyId, setBusyId] = useState<string | null>(null);

  const recentGames = useMemo<RecentGame[]>(
    () =>
      buildRecentGames({
        library,
        installs,
        gameConfigs,
        runningGames
      }),
    [gameConfigs, installs, library, runningGames]
  );

  const heroGame = recentGames[0];

  const launch = async (game: RecentGame): Promise<void> => {
    setBusyId(game.productId);
    try {
      const running = await api.launchGame(game.productId);
      onNotify(
        t('Iniciando {title} con {proton}.', {
          title: game.title,
          proton: running.protonName
        }),
        'success'
      );
    } catch (reason) {
      onNotify(
        t(cleanError(reason) || 'No se pudo iniciar el juego.'),
        'error'
      );
    } finally {
      setBusyId(null);
    }
  };

  const stop = async (game: RecentGame): Promise<void> => {
    setBusyId(game.productId);
    try {
      await api.stopGame(game.productId);
      onNotify(t('Deteniendo {title}…', { title: game.title }), 'info');
    } catch {
      onNotify(t('No se pudo detener el juego.'), 'error');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="page home-page">
      {heroGame ? (
        <section
          className="home-hero home-hero--recent"
          aria-labelledby="featured-title"
        >
          {heroGame.coverUrl ? (
            <img
              className="home-hero__img home-hero__img--backdrop"
              src={heroGame.coverUrl}
              alt=""
              draggable={false}
              onError={(event) => {
                event.currentTarget.style.display = 'none';
              }}
            />
          ) : null}
          <div className="home-hero__shade" />
          <div className="home-hero__content">
            <span className="chip">
              <Gamepad2 size={12} aria-hidden="true" />
              {formatLastPlayed(heroGame.lastPlayedAt, language) ??
                t('Jugado recientemente')}
            </span>
            <h1 id="featured-title">{heroGame.title}</h1>
            <p className="home-hero__tagline">
              {heroGame.developer ?? t('Instalado en Linuxbox')}
            </p>
            <div className="home-hero__meta">
              <span>
                {heroGame.installed ? t('Instalado') : t('En tu biblioteca')}
              </span>
              {heroGame.running ? <span>{t('Jugando ahora')}</span> : null}
            </div>
            <div className="home-hero__actions">
              {heroGame.running ? (
                <>
                  <button
                    type="button"
                    className="btn btn--ghost"
                    onClick={() => void stop(heroGame)}
                    disabled={busyId === heroGame.productId}
                  >
                    {busyId === heroGame.productId ? (
                      <span className="spinner" aria-hidden="true" />
                    ) : (
                      <Square size={16} fill="currentColor" aria-hidden="true" />
                    )}
                    {busyId === heroGame.productId
                      ? t('Deteniendo…')
                      : t('Detener')}
                  </button>
                  <button
                    type="button"
                    className="btn btn--ghost"
                    onClick={onNavigateLibrary}
                  >
                    {t('Ver biblioteca')}
                  </button>
                </>
              ) : heroGame.installed ? (
                <>
                  <button
                    type="button"
                    className="btn btn--primary"
                    onClick={() => void launch(heroGame)}
                    disabled={busyId === heroGame.productId}
                  >
                    {busyId === heroGame.productId ? (
                      <span className="spinner" aria-hidden="true" />
                    ) : (
                      <Play size={16} fill="currentColor" aria-hidden="true" />
                    )}
                    {busyId === heroGame.productId
                      ? t('Iniciando…')
                      : t('Jugar')}
                  </button>
                  <button
                    type="button"
                    className="btn btn--ghost"
                    onClick={onNavigateLibrary}
                  >
                    {t('Ver biblioteca')}
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className="btn btn--primary"
                  onClick={onNavigateLibrary}
                >
                  <Gamepad2 size={16} aria-hidden="true" />
                  {t('Abrir biblioteca')}
                </button>
              )}
            </div>
          </div>
          {heroGame.coverUrl ? (
            <img
              className="home-hero__cover"
              src={heroGame.coverUrl}
              alt={t('Portada de {title}', { title: heroGame.title })}
              onError={(event) => {
                event.currentTarget.style.display = 'none';
              }}
            />
          ) : null}
        </section>
      ) : (
        <section
          className="home-hero home-hero--welcome"
          aria-labelledby="featured-title"
        >
          <div className="home-hero__shade" />
          <div className="home-hero__content">
            <span className="chip">
              <Gamepad2 size={12} aria-hidden="true" />
              Linuxbox
            </span>
            <h1 id="featured-title">{t('Tu biblioteca, lista para jugar.')}</h1>
            <p className="home-hero__tagline">
              {t(
                'Abre tu biblioteca para instalar o lanzar tus juegos de Microsoft Store.'
              )}
            </p>
            <div className="home-hero__actions">
              <button
                type="button"
                className="btn btn--primary"
                onClick={onNavigateLibrary}
              >
                <Gamepad2 size={16} aria-hidden="true" />
                {t('Abrir biblioteca')}
              </button>
              <button
                type="button"
                className="btn btn--ghost"
                onClick={onNavigateStore}
              >
                {t('Ir a la tienda')}
              </button>
            </div>
          </div>
        </section>
      )}

      <div className="home-sections">
        {auth.status !== 'signed-in' ? (
          <section className="account-banner" aria-labelledby="account-banner-title">
            <span className="account-banner__ms">
              <MicrosoftMark size={24} />
            </span>
            <div className="account-banner__copy">
              <h2 id="account-banner-title">{t('Conecta tu cuenta de Microsoft')}</h2>
              <p>
                {t(
                  'Tu biblioteca de Xbox, tus logros y tus licencias en un solo lugar. La tienda seguirá disponible sin iniciar sesión.'
                )}
              </p>
            </div>
            <button
              type="button"
              className="btn btn--primary"
              onClick={onOpenAuth}
            >
              {t('Iniciar sesión')}
            </button>
          </section>
        ) : null}

        <Shelf
          title={t('Últimos jugados')}
          actionLabel={
            recentGames.length > 0 ? t('Ver biblioteca') : undefined
          }
          onAction={
            recentGames.length > 0 ? onNavigateLibrary : undefined
          }
          className="shelf--continue"
        >
          {recentGames.length > 0 ? (
            <div className="game-grid game-grid--continue">
              {recentGames.map((game) => (
                <RecentGameCard
                  key={game.productId}
                  title={game.title}
                  developer={game.developer}
                  coverUrl={game.coverUrl}
                  lastPlayedAt={game.lastPlayedAt}
                  installed={game.installed}
                  running={game.running}
                  busy={busyId === game.productId}
                  onLaunch={() => void launch(game)}
                  onStop={() => void stop(game)}
                  onOpenLibrary={onNavigateLibrary}
                />
              ))}
            </div>
          ) : (
            <div className="recent-empty">
              <Gamepad2 size={22} strokeWidth={1.5} aria-hidden="true" />
              <div className="recent-empty__copy">
                <strong>{t('Aún no hay partidas recientes')}</strong>
                <p>
                  {t(
                    'Cuando juegues desde Linuxbox, tus últimos juegos aparecerán aquí.'
                  )}
                </p>
              </div>
              <button
                type="button"
                className="btn btn--ghost btn--small"
                onClick={onNavigateLibrary}
              >
                {t('Abrir biblioteca')}
              </button>
            </div>
          )}
        </Shelf>

        <Shelf
          title={t('Descubre algo nuevo')}
          actionLabel={t('Ir a la tienda')}
          onAction={onNavigateStore}
        >
          <div className="game-grid game-grid--discover">
            {DISCOVER_GAMES.map((game) => {
              const localized = localizeDemoGame(game, language);
              return (
                <GameTile
                  key={localized.id}
                  game={localized}
                  onOpen={onOpenGame}
                />
              );
            })}
          </div>
        </Shelf>

        <section className="home-footnote">
          <span className="home-footnote__icon">
            {auth.status === 'signed-in' ? (
              <ShieldCheck size={16} aria-hidden="true" />
            ) : (
              <Gamepad2 size={16} aria-hidden="true" />
            )}
          </span>
          <p>
            {t(
              'El destacado y «Últimos jugados» usan tus partidas reales de Linuxbox; la tienda muestra recomendados reales de Microsoft Store. «Descubre algo nuevo» sigue siendo demostración; la compra y la instalación desde la tienda llegarán más adelante.'
            )}
          </p>
        </section>
      </div>
    </div>
  );
}

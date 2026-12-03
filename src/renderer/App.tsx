import { useCallback, useEffect, useRef, useState } from 'react';
import type { Page } from '../shared/types';
import {
  DEFAULT_LANGUAGE,
  translate,
  type Language
} from '../shared/i18n';
import type { Game } from './data/catalog';
import { I18nProvider } from './lib/i18n';
import { useSnapshot } from './lib/useSnapshot';
import { AuthDialog } from './components/AuthDialog';
import { GameDetails } from './components/GameDetails';
import { LinuxboxMark } from './components/LinuxboxMark';
import { Rail } from './components/Rail';
import { Titlebar } from './components/Titlebar';
import { Toast, type ToastMessage } from './components/Toast';
import { DownloadsPage } from './pages/DownloadsPage';
import { HomePage } from './pages/HomePage';
import { LibraryPage } from './pages/LibraryPage';
import { SettingsPage } from './pages/SettingsPage';
import { StorePage } from './pages/StorePage';

export function App() {
  const snapshot = useSnapshot();
  const [page, setPage] = useState<Page>('home');
  const [authOpen, setAuthOpen] = useState(false);
  const [selectedGame, setSelectedGame] = useState<Game | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const toastId = useRef(0);
  const authDialogWasOpen = useRef(false);
  const previousAuthStatus = useRef<string | null>(null);
  const seenLaunchError = useRef<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  const notify = useCallback(
    (message: string, kind: ToastMessage['kind'] = 'info') => {
      if (!message) {
        return;
      }
      toastId.current += 1;
      setToast({ id: toastId.current, kind, message });
    },
    []
  );

  const dismissToast = useCallback(() => setToast(null), []);
  const openAuth = useCallback(() => setAuthOpen(true), []);
  const closeAuth = useCallback(() => {
    authDialogWasOpen.current = false;
    setAuthOpen(false);
  }, []);
  const openGame = useCallback((game: Game) => setSelectedGame(game), []);
  const closeGame = useCallback(() => setSelectedGame(null), []);

  const reduceMotion = snapshot?.settings.reduceMotion ?? false;
  const language: Language =
    snapshot?.settings.language ?? DEFAULT_LANGUAGE;

  useEffect(() => {
    document.documentElement.dataset.reduceMotion = reduceMotion
      ? 'true'
      : 'false';
  }, [reduceMotion]);

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  useEffect(() => {
    if (authOpen) {
      authDialogWasOpen.current = true;
    }
  }, [authOpen]);

  useEffect(() => {
    if (!snapshot) {
      return;
    }
    const status = snapshot.auth.status;
    if (
      status === 'signed-in' &&
      previousAuthStatus.current !== 'signed-in' &&
      authDialogWasOpen.current
    ) {
      authDialogWasOpen.current = false;
      notify(
        translate(language, 'Sesión iniciada como {gamertag}.', {
          gamertag: snapshot.auth.profile?.gamertag ?? 'Xbox'
        }),
        'success'
      );
    }
    previousAuthStatus.current = status;
  }, [snapshot, notify, language]);

  useEffect(() => {
    const error = snapshot?.launchErrors[0];
    if (!error) {
      return;
    }
    const key = `${error.productId}:${error.at}`;
    if (seenLaunchError.current === key) {
      return;
    }
    seenLaunchError.current = key;
    notify(
      translate(language, 'No se pudo iniciar {title}: {message}', {
        title: error.title,
        message: translate(language, error.message)
      }),
      'error'
    );
  }, [snapshot, notify, language]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = 0;
    }
  }, [page]);

  if (!snapshot) {
    return (
      <div className="splash">
        <span className="splash__mark">
          <LinuxboxMark size={40} />
        </span>
        <p>{translate(language, 'Preparando Linuxbox')}</p>
        <span className="splash__bar" aria-hidden="true">
          <span />
        </span>
      </div>
    );
  }

  const handleAccountClick = (): void => {
    if (snapshot.auth.status === 'signed-in') {
      setPage('settings');
    } else {
      setAuthOpen(true);
    }
  };

  return (
    <I18nProvider language={language}>
      <div className="app-shell">
        <Titlebar page={page} version={snapshot.appVersion} />

      <div className="app-body">
        <Rail
          page={page}
          auth={snapshot.auth}
          onNavigate={setPage}
          onAccountClick={handleAccountClick}
        />

        <main className="main">
          <div className="main__scroll" ref={scrollRef}>
            {page === 'home' ? (
              <HomePage
                auth={snapshot.auth}
                library={snapshot.library}
                installs={snapshot.installs}
                gameConfigs={snapshot.gameConfigs}
                runningGames={snapshot.runningGames}
                onOpenAuth={openAuth}
                onOpenGame={openGame}
                onNavigateStore={() => setPage('store')}
                onNavigateLibrary={() => setPage('library')}
                onNotify={notify}
              />
            ) : null}

            {page === 'store' ? <StorePage /> : null}

            {page === 'library' ? (
              <LibraryPage
                auth={snapshot.auth}
                library={snapshot.library}
                installs={snapshot.installs}
                protons={snapshot.protons}
                gameConfigs={snapshot.gameConfigs}
                runningGames={snapshot.runningGames}
                launchErrors={snapshot.launchErrors}
                onOpenAuth={openAuth}
                onNotify={notify}
              />
            ) : null}

            {page === 'downloads' ? (
              <DownloadsPage
                installs={snapshot.installs}
                runningGames={snapshot.runningGames}
                libraryGames={snapshot.library.games}
                onNotify={notify}
              />
            ) : null}

            {page === 'settings' ? (
              <SettingsPage
                snapshot={snapshot}
                settings={snapshot.settings}
                onOpenAuth={openAuth}
                onNotify={notify}
              />
            ) : null}
          </div>
        </main>
      </div>

      <AuthDialog
        open={authOpen}
        auth={snapshot.auth}
        storageMode={snapshot.sessionStorage}
        onClose={closeAuth}
      />

      {selectedGame ? (
        <GameDetails
          game={selectedGame}
          onClose={closeGame}
          onNotify={notify}
        />
      ) : null}

        <Toast toast={toast} onDismiss={dismissToast} />
      </div>
    </I18nProvider>
  );
}

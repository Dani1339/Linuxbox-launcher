import { useCallback, useEffect, useState } from 'react';
import { Copy, Minus, Square, X } from 'lucide-react';
import type { Page } from '../../shared/types';
import { api } from '../lib/api';
import { LinuxboxMark } from './LinuxboxMark';

const PAGE_LABELS: Record<Page, string> = {
  home: 'Inicio',
  store: 'Tienda',
  library: 'Biblioteca',
  downloads: 'Descargas',
  settings: 'Ajustes'
};

interface TitlebarProps {
  page: Page;
  version: string;
}

export function Titlebar({ page, version }: TitlebarProps) {
  const [maximized, setMaximized] = useState(false);

  useEffect(() => {
    let alive = true;
    const unsubscribe = api.onWindowMaximized((value) => {
      if (alive) {
        setMaximized(value);
      }
    });
    void api
      .windowIsMaximized()
      .then((value) => {
        if (alive) {
          setMaximized(value);
        }
      })
      .catch(() => undefined);
    return () => {
      alive = false;
      unsubscribe();
    };
  }, []);

  const toggleMaximize = useCallback(() => {
    void api
      .windowToggleMaximize()
      .then(setMaximized)
      .catch(() => undefined);
  }, []);

  return (
    <header className="titlebar">
      <div className="titlebar__brand" aria-label="Linuxbox Launcher">
        <LinuxboxMark size={17} />
        <strong>Linuxbox</strong>
        <span>Launcher</span>
      </div>

      <div
        className="titlebar__drag"
        onDoubleClick={toggleMaximize}
        aria-hidden="true"
      >
        <span className="titlebar__page">{PAGE_LABELS[page]}</span>
      </div>

      <div className="titlebar__status">
        <span className="titlebar__live" aria-hidden="true" />
        <span>Linux x86_64</span>
        <span className="titlebar__version">v{version}</span>
      </div>

      <div className="window-controls">
        <button
          type="button"
          className="window-control"
          aria-label="Minimizar"
          onClick={() => api.windowMinimize()}
        >
          <Minus size={15} strokeWidth={1.8} />
        </button>
        <button
          type="button"
          className="window-control"
          aria-label={maximized ? 'Restaurar' : 'Maximizar'}
          onClick={toggleMaximize}
        >
          {maximized ? (
            <Copy size={13} strokeWidth={1.8} />
          ) : (
            <Square size={12} strokeWidth={1.8} />
          )}
        </button>
        <button
          type="button"
          className="window-control window-control--close"
          aria-label="Cerrar"
          onClick={() => api.windowClose()}
        >
          <X size={16} strokeWidth={1.8} />
        </button>
      </div>
    </header>
  );
}

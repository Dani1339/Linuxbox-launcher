import { useState } from 'react';
import { Gamepad2, Play, Square } from 'lucide-react';
import { formatLastPlayed } from '../lib/format';
import { useI18n } from '../lib/i18n';

interface RecentGameCardProps {
  title: string;
  developer?: string;
  coverUrl?: string;
  lastPlayedAt: string;
  installed: boolean;
  running: boolean;
  busy: boolean;
  onLaunch: () => void;
  onStop: () => void;
  onOpenLibrary: () => void;
}

export function RecentGameCard({
  title,
  developer,
  coverUrl,
  lastPlayedAt,
  installed,
  running,
  busy,
  onLaunch,
  onStop,
  onOpenLibrary
}: RecentGameCardProps) {
  const { t, language, locale } = useI18n();
  const [imageFailed, setImageFailed] = useState(false);
  const played =
    formatLastPlayed(lastPlayedAt, language) ?? t('Jugado recientemente');
  const date = new Date(lastPlayedAt);
  const exact = Number.isNaN(date.getTime())
    ? undefined
    : date.toLocaleString(locale, {
        dateStyle: 'medium',
        timeStyle: 'short'
      });

  return (
    <article className="recent-card">
      <div className="recent-card__art">
        {coverUrl && !imageFailed ? (
          <img
            src={coverUrl}
            alt=""
            loading="lazy"
            onError={() => setImageFailed(true)}
          />
        ) : (
          <span className="recent-card__fallback" aria-hidden="true">
            <Gamepad2 size={30} strokeWidth={1.4} />
          </span>
        )}
        <span className="recent-card__time" title={exact}>
          {played}
        </span>
        {running ? (
          <span className="recent-card__live">
            <span className="status-dot" aria-hidden="true" />
            Jugando
          </span>
        ) : null}
      </div>

      <div className="recent-card__body">
        <div className="recent-card__copy">
          <h3 className="recent-card__title" title={title}>
            {title}
          </h3>
          <p className="recent-card__meta">
            {developer ?? t('Instalado en Linuxbox')}
          </p>
        </div>

        {running ? (
          <button
            type="button"
            className="btn btn--ghost btn--small"
            onClick={onStop}
            disabled={busy}
          >
            {busy ? (
              <span className="spinner spinner--small" aria-hidden="true" />
            ) : (
              <Square size={12} fill="currentColor" aria-hidden="true" />
            )}
            {busy ? t('Deteniendo…') : t('Detener')}
          </button>
        ) : installed ? (
          <button
            type="button"
            className="btn btn--primary btn--small"
            onClick={onLaunch}
            disabled={busy}
          >
            {busy ? (
              <span className="spinner spinner--small" aria-hidden="true" />
            ) : (
              <Play size={12} fill="currentColor" aria-hidden="true" />
            )}
            {busy ? t('Iniciando…') : t('Jugar')}
          </button>
        ) : (
          <button
            type="button"
            className="btn btn--ghost btn--small"
            onClick={onOpenLibrary}
          >
            {t('Biblioteca')}
          </button>
        )}
      </div>
    </article>
  );
}

import { useState } from 'react';
import { ExternalLink, Gamepad2, Info, Star, X } from 'lucide-react';
import type { StoreRecommendation } from '../../shared/types';
import { api } from '../lib/api';
import { useI18n } from '../lib/i18n';
import { Modal } from './Modal';

interface StoreGameDetailsProps {
  game: StoreRecommendation;
  onClose: () => void;
}

function formatRating(
  value: number | undefined,
  locale: string
): string | undefined {
  if (!value) {
    return undefined;
  }
  return value.toLocaleString(locale, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1
  });
}

function formatReleaseDate(
  value: string | undefined,
  locale: string
): string | undefined {
  if (!value) {
    return undefined;
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return undefined;
  }
  return new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  }).format(date);
}

function isIncludedPrice(price: string): boolean {
  return /^(incluido|incluida|gratis|free|included)$/i.test(price.trim());
}

export function StoreGameDetails({
  game,
  onClose
}: StoreGameDetailsProps) {
  const { t, locale } = useI18n();
  const passLabel = (value: string): string =>
    /game pass/i.test(value) ? 'Game Pass' : t('Incluido');
  const [openError, setOpenError] = useState<string | null>(null);
  const cover = game.posterUrl ?? game.coverUrl ?? game.heroUrl;
  const release = formatReleaseDate(game.releaseDate, locale);
  const rating = formatRating(game.averageRating, locale);
  const genres = game.categories.slice(0, 3).join(' · ');
  const showPrice = Boolean(game.price && !isIncludedPrice(game.price));
  const hasSale = showPrice && Boolean(game.originalPrice);

  const openStore = async (): Promise<void> => {
    setOpenError(null);
    try {
      const opened = await api.openExternal(game.storeUrl);
      if (!opened) {
        setOpenError(t('No se pudo abrir Microsoft Store en el navegador.'));
      }
    } catch {
      setOpenError(t('No se pudo abrir Microsoft Store en el navegador.'));
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      labelledBy="store-game-title"
      className="game-modal store-modal"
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
          {cover ? (
            <img src={cover} alt={t('Portada de {title}', { title: game.title })} />
          ) : (
            <div className="game-modal__cover-fallback" aria-hidden="true">
              <Gamepad2 size={72} strokeWidth={1.2} />
            </div>
          )}
          <div className="game-modal__media-shade" />
          {showPrice ? (
            <span className="game-modal__media-price">{game.price}</span>
          ) : null}
        </div>

        <div className="game-modal__content">
          <p className="game-modal__genres">
            {genres || 'Microsoft Store'}
          </p>
          <h2 id="store-game-title">{game.title}</h2>
          <p className="game-modal__tagline">
            {game.publisher ?? 'Microsoft Store'}
          </p>

          <div className="game-modal__badges">
            {game.includedWith ? (
              <span className="chip chip--gamepass">
                <span className="chip__dot" aria-hidden="true" />
                {passLabel(game.includedWith)}
              </span>
            ) : null}
            {hasSale ? (
              <span className="chip chip--deal" title={t('Descuento')}>
                {game.discountPercent
                  ? `−${game.discountPercent}%`
                  : t('Oferta')}
              </span>
            ) : null}
            {showPrice ? (
              <span className="chip chip--price" title={t('Precio actual')}>
                {game.price}
              </span>
            ) : null}
            {hasSale ? (
              <span
                className="chip chip--old-price"
                title={t('Precio original')}
              >
                {game.originalPrice}
              </span>
            ) : null}
            {rating ? (
              <span className="chip">
                <Star size={11} fill="currentColor" aria-hidden="true" />
                {rating}
              </span>
            ) : null}
          </div>

          <div className="game-modal__actions">
            <button
              type="button"
              className="btn btn--primary"
              onClick={() => void openStore()}
            >
              <ExternalLink size={16} aria-hidden="true" />
              {t('Ver en Microsoft Store')}
            </button>
            <button type="button" className="btn btn--ghost" onClick={onClose}>
              {t('Cerrar')}
            </button>
          </div>

          {openError ? (
            <p className="inline-alert store-modal__error" role="alert">
              {openError}
            </p>
          ) : null}

          {game.description ? (
            <p className="game-modal__description store-modal__description">
              {game.description}
            </p>
          ) : null}

          <dl className="game-modal__facts">
            <div>
              <dt>{t('Editor')}</dt>
              <dd>{game.publisher ?? '—'}</dd>
            </div>
            <div>
              <dt>{t('Fecha de lanzamiento')}</dt>
              <dd>{release ?? '—'}</dd>
            </div>
            <div>
              <dt>{t('Categorías')}</dt>
              <dd>{genres || '—'}</dd>
            </div>
          </dl>

          <p className="game-modal__note">
            <Info size={14} aria-hidden="true" />
            {t(
              'Esta ficha solo muestra información pública de Microsoft Store. Linuxbox no compra ni instala desde aquí.'
            )}
          </p>
        </div>
      </div>
    </Modal>
  );
}

import { Download, Info, Play, X } from 'lucide-react';
import type { Game } from '../data/catalog';
import { Modal } from './Modal';
import { useI18n } from '../lib/i18n';

interface GameDetailsProps {
  game: Game;
  onClose: () => void;
  onNotify: (message: string) => void;
}

export function GameDetails({ game, onClose, onNotify }: GameDetailsProps) {
  const { t } = useI18n();
  const primaryAction = (): void => {
    if (game.installed) {
      onNotify(
        t(
          'El motor de juegos todavía no está conectado. {title} se lanzará desde aquí en la siguiente fase.',
          { title: game.title }
        )
      );
      return;
    }
    onNotify(
      t(
        'La compra e instalación desde la tienda llegarán más adelante. La ficha de {title} ya está lista.',
        { title: game.title }
      )
    );
  };

  return (
    <Modal
      open
      onClose={onClose}
      labelledBy="game-details-title"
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
          <img src={game.cover} alt={t('Portada de {title}', { title: game.title })} />
          <div className="game-modal__media-shade" />
          <span className="game-modal__media-price">{game.price}</span>
        </div>

        <div className="game-modal__content">
          <p className="game-modal__genres">{game.genres.join(' · ')}</p>
          <h2 id="game-details-title">{game.title}</h2>
          <p className="game-modal__tagline">{game.tagline}</p>

          <div className="game-modal__badges">
            <span className="chip">PEGI {game.rating}</span>
            <span className="chip">{game.size}</span>
            {game.gamePass ? (
              <span className="chip chip--gamepass">
                <span className="chip__dot" aria-hidden="true" />
                Game Pass
              </span>
            ) : null}
            {game.installed ? (
              <span className="chip chip--installed">{t('Instalado')}</span>
            ) : null}
          </div>

          <p className="game-modal__description">{game.description}</p>

          <div className="game-modal__features">
            {game.features.map((feature) => (
              <span key={feature} className="feature-chip">
                {feature}
              </span>
            ))}
          </div>

          <dl className="game-modal__facts">
            <div>
              <dt>{t('Estudio')}</dt>
              <dd>{game.publisher}</dd>
            </div>
            <div>
              <dt>{t('Fecha de lanzamiento')}</dt>
              <dd>{game.released}</dd>
            </div>
            <div>
              <dt>{t('Tamaño')}</dt>
              <dd>{game.size}</dd>
            </div>
          </dl>

          <div className="game-modal__actions">
            <button
              type="button"
              className="btn btn--primary"
              onClick={primaryAction}
            >
              {game.installed ? (
                <Play size={16} fill="currentColor" />
              ) : (
                <Download size={16} />
              )}
              {game.installed ? t('Jugar') : t('Instalar')}
            </button>
            <button type="button" className="btn btn--ghost" onClick={onClose}>
              {t('Cerrar')}
            </button>
          </div>

          <p className="game-modal__note">
            <Info size={14} aria-hidden="true" />
            {t(
              'El motor de juegos se conectará en la siguiente fase. Esta ficha ya está preparada para los datos reales de la tienda.'
            )}
          </p>
        </div>
      </div>
    </Modal>
  );
}

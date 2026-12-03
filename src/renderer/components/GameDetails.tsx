import { Download, Info, Play, X } from 'lucide-react';
import type { Game } from '../data/catalog';
import { Modal } from './Modal';

interface GameDetailsProps {
  game: Game;
  onClose: () => void;
  onNotify: (message: string) => void;
}

export function GameDetails({ game, onClose, onNotify }: GameDetailsProps) {
  const primaryAction = (): void => {
    if (game.installed) {
      onNotify(
        `El motor de juegos todavía no está conectado. ${game.title} se lanzará desde aquí en la siguiente fase.`
      );
      return;
    }
    onNotify(
      `La compra e instalación desde la tienda llegarán más adelante. La ficha de ${game.title} ya está lista.`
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
        aria-label="Cerrar ficha"
        data-autofocus
      >
        <X size={18} />
      </button>

      <div className="game-modal__layout">
        <div className="game-modal__media">
          <img src={game.cover} alt={`Portada de ${game.title}`} />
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
              <span className="chip chip--installed">Instalado</span>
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
              <dt>Estudio</dt>
              <dd>{game.publisher}</dd>
            </div>
            <div>
              <dt>Lanzamiento</dt>
              <dd>{game.released}</dd>
            </div>
            <div>
              <dt>Tamaño</dt>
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
              {game.installed ? 'Jugar' : 'Instalar'}
            </button>
            <button type="button" className="btn btn--ghost" onClick={onClose}>
              Cerrar
            </button>
          </div>

          <p className="game-modal__note">
            <Info size={14} aria-hidden="true" />
            El motor de juegos se conectará en la siguiente fase. Esta ficha ya
            está preparada para los datos reales de la tienda.
          </p>
        </div>
      </div>
    </Modal>
  );
}

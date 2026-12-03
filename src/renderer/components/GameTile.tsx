import type { Game } from '../data/catalog';
import { useI18n } from '../lib/i18n';

interface GameTileProps {
  game: Game;
  variant?: 'square' | 'wide';
  onOpen: (game: Game) => void;
}

export function GameTile({ game, variant = 'square', onOpen }: GameTileProps) {
  const { t } = useI18n();
  return (
    <button
      type="button"
      className={`game-tile game-tile--${variant}`}
      onClick={() => onOpen(game)}
      aria-label={t('Abrir ficha de {title}', { title: game.title })}
    >
      <span className="game-tile__art">
        <img src={game.cover} alt="" loading="lazy" />
        {game.gamePass ? (
          <span className="game-tile__gp">
            <span className="game-tile__gp-dot" aria-hidden="true" />
            Game Pass
          </span>
        ) : (
          <span className="game-tile__price">{game.price}</span>
        )}
      </span>
      <span className="game-tile__meta">
        <span className="game-tile__title">{game.title}</span>
        <span className="game-tile__sub">
          {variant === 'wide'
            ? game.lastPlayed ?? game.genres[0]
            : game.genres[0]}
        </span>
      </span>
    </button>
  );
}

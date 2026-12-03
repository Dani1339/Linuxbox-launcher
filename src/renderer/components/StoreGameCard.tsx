import { Gamepad2 } from 'lucide-react';
import type { StoreRecommendation } from '../../shared/types';
import { useI18n } from '../lib/i18n';

interface StoreGameCardProps {
  game: StoreRecommendation;
  variant?: 'square' | 'wide';
  onOpen: (game: StoreRecommendation) => void;
}

function isIncludedPrice(price: string): boolean {
  return /^(incluido|incluida|gratis|free|included)$/i.test(price.trim());
}

export function StoreGameCard({
  game,
  variant = 'square',
  onOpen
}: StoreGameCardProps) {
  const { t } = useI18n();
  const passLabel = (value: string): string =>
    /game pass/i.test(value) ? 'Game Pass' : t('Incluido');
  const art =
    variant === 'wide'
      ? game.heroUrl ?? game.coverUrl
      : game.coverUrl ?? game.heroUrl;
  const showPrice = Boolean(game.price && !isIncludedPrice(game.price));

  return (
    <button
      type="button"
      className={`game-tile game-tile--${variant} store-card`}
      onClick={() => onOpen(game)}
      aria-label={t('Abrir ficha de {title}', { title: game.title })}
    >
      <span className="game-tile__art">
        {art ? (
          <img src={art} alt="" loading="lazy" />
        ) : (
          <span className="store-card__fallback" aria-hidden="true">
            <Gamepad2 size={30} strokeWidth={1.4} />
          </span>
        )}
        {game.includedWith ? (
          <span className="game-tile__gp" title={game.includedWith}>
            <span className="game-tile__gp-dot" aria-hidden="true" />
            {passLabel(game.includedWith)}
          </span>
        ) : null}
        {showPrice ? (
          <span
            className={`store-price${game.originalPrice ? ' store-price--sale' : ''}`}
            title={
              game.originalPrice
                ? t('Precio actual: {price}. Precio original: {original}', {
                    price: game.price ?? '',
                    original: game.originalPrice
                  })
                : t('Precio: {price}', { price: game.price ?? '' })
            }
          >
            {game.originalPrice ? (
              <span className="store-price__discount">
                {game.discountPercent
                  ? `−${game.discountPercent}%`
                  : t('Oferta')}
              </span>
            ) : null}
            <span className="store-price__current">{game.price}</span>
            {game.originalPrice ? (
              <span
                className="store-price__original"
                title={t('Precio original')}
              >
                {game.originalPrice}
              </span>
            ) : null}
          </span>
        ) : null}
      </span>
      <span className="game-tile__meta">
        <span className="game-tile__title">{game.title}</span>
        <span className="game-tile__sub">
          {game.publisher ?? game.categories[0] ?? 'Microsoft Store'}
        </span>
      </span>
    </button>
  );
}

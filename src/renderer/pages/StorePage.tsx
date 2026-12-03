import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Info,
  RefreshCw,
  Store as StoreIcon
} from 'lucide-react';
import type {
  StoreRecommendation,
  StoreRecommendations
} from '../../shared/types';
import { PageHeader } from '../components/PageHeader';
import { Shelf } from '../components/Shelf';
import { StoreGameCard } from '../components/StoreGameCard';
import { StoreGameDetails } from '../components/StoreGameDetails';
import { api } from '../lib/api';
import { useI18n } from '../lib/i18n';

function cleanError(reason: unknown): string {
  const message =
    reason instanceof Error
      ? reason.message
      : '';
  return message.replace(
    /^Error invoking remote method '[^']+':\s*(Error:\s*)?/,
    ''
  );
}

function StoreLoading() {
  const { t } = useI18n();
  return (
    <div className="store-loading" aria-busy="true" aria-live="polite">
      <p className="store-loading__label">
        <span className="spinner spinner--small" aria-hidden="true" />
        {t('Cargando recomendados de Microsoft Store…')}
      </p>
      <div className="game-grid game-grid--store">
        {Array.from({ length: 8 }, (_, index) => (
          <span
            key={index}
            className="store-skeleton"
            aria-hidden="true"
          />
        ))}
      </div>
    </div>
  );
}

function StoreError({
  message,
  onRetry
}: {
  message?: string;
  onRetry: () => void;
}) {
  const { t } = useI18n();
  return (
    <div className="empty-state store-error">
      <StoreIcon size={28} strokeWidth={1.5} aria-hidden="true" />
      <h2>{t('No se pudieron cargar los recomendados')}</h2>
      <p>
        {message ??
          t(
            'Comprueba tu conexión e inténtalo de nuevo. La tienda no necesita iniciar sesión.'
          )}
      </p>
      <button type="button" className="btn btn--ghost" onClick={onRetry}>
        <RefreshCw size={14} aria-hidden="true" />
        {t('Reintentar')}
      </button>
    </div>
  );
}

export function StorePage() {
  const { t, language } = useI18n();
  const [recommendations, setRecommendations] =
    useState<StoreRecommendations | null>(null);
  const [selected, setSelected] = useState<StoreRecommendation | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    api
      .getStoreRecommendations()
      .then((result) => {
        if (cancelled) {
          return;
        }
        setRecommendations(result);
        if (result.status === 'error') {
          setError(
            t(
              result.error ??
                'No se pudieron cargar los recomendados de Microsoft Store.'
            )
          );
        }
      })
      .catch((reason: unknown) => {
        if (!cancelled) {
          setError(
            t(
              cleanError(reason) ||
                'No se pudieron cargar los recomendados de Microsoft Store.'
            )
          );
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [revision, language]);

  const retry = (): void => {
    setRevision((value) => value + 1);
  };

  const closeSelected = useCallback(() => setSelected(null), []);

  const products =
    recommendations?.status === 'ready' ? recommendations.products : [];
  const banner =
    error ??
    (recommendations?.stale ? recommendations.error : undefined);
  const featured = products.length > 3 ? products.slice(0, 3) : [];
  const rest = products.length > 3 ? products.slice(3) : products;
  const dealCount = products.filter(
    (game) => Boolean(game.originalPrice)
  ).length;
  const aside =
    recommendations?.status === 'ready' && products.length > 0
      ? `${products.length === 1
          ? t('{count} título', { count: products.length })
          : t('{count} títulos', { count: products.length })}${
          dealCount > 0
            ? ` · ${t(
                dealCount === 1 ? '{count} oferta' : '{count} ofertas',
                { count: dealCount }
              )}`
            : ''
        } · ${recommendations.source}`
      : 'Microsoft Store';

  return (
    <div className="page store-page">
      <PageHeader
        title={t('Tienda')}
        subtitle={t(
          'Juegos recomendados de Microsoft Store para descubrir en Linux. Solo consulta.'
        )}
        aside={<span>{aside}</span>}
      />

      {loading && products.length === 0 ? <StoreLoading /> : null}

      {!loading && products.length === 0 ? (
        <StoreError message={banner} onRetry={retry} />
      ) : null}

      {products.length > 0 ? (
        <>
          <div className="store-sections">
            {banner ? (
              <div className="inline-alert store-stale" role="status">
                <div className="store-stale__copy">
                  <AlertTriangle size={14} aria-hidden="true" />
                  <span>{banner}</span>
                </div>
                <button
                  type="button"
                  className="btn btn--ghost btn--small"
                  onClick={retry}
                  disabled={loading}
                >
                  {loading ? (
                    <span className="spinner spinner--small" aria-hidden="true" />
                  ) : (
                    <RefreshCw size={13} aria-hidden="true" />
                  )}
                  {loading ? t('Actualizando…') : t('Reintentar')}
                </button>
              </div>
            ) : null}

            {featured.length > 0 ? (
              <Shelf title={t('Destacados')}>
                <div className="game-grid game-grid--continue">
                  {featured.map((game) => (
                    <StoreGameCard
                      key={game.productId}
                      game={game}
                      variant="wide"
                      onOpen={(entry) => setSelected(entry)}
                    />
                  ))}
                </div>
              </Shelf>
            ) : null}

            {rest.length > 0 ? (
              <Shelf
                title={
                  featured.length > 0
                    ? t('Recomendados')
                    : t('Juegos recomendados')
                }
              >
                <div className="game-grid game-grid--store">
                  {rest.map((game) => (
                    <StoreGameCard
                      key={game.productId}
                      game={game}
                      onOpen={(entry) => setSelected(entry)}
                    />
                  ))}
                </div>
              </Shelf>
            ) : null}
          </div>

          <p className="store-note">
            <Info size={14} aria-hidden="true" />
            {t(
              'Selección pública de Microsoft Store. Los precios pueden variar; esta página no realiza compras ni instalaciones.'
            )}
          </p>
        </>
      ) : null}

      {selected ? (
        <StoreGameDetails game={selected} onClose={closeSelected} />
      ) : null}
    </div>
  );
}

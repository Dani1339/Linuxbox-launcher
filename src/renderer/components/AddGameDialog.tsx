import { useState, type FormEvent } from 'react';
import { Plus, X } from 'lucide-react';
import type { LibraryGame } from '../../shared/types';
import { api } from '../lib/api';
import { useI18n } from '../lib/i18n';
import { Modal } from './Modal';

interface AddGameDialogProps {
  onClose: () => void;
  onAdded: (game: LibraryGame) => void;
}

function cleanError(reason: unknown): string {
  const message = reason instanceof Error ? reason.message : '';
  return message.replace(
    /^Error invoking remote method '[^']+':\s*(Error:\s*)?/,
    ''
  );
}

export function AddGameDialog({
  onClose,
  onAdded
}: AddGameDialogProps) {
  const { t } = useI18n();
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const close = (): void => {
    if (!busy) {
      onClose();
    }
  };

  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (!value.trim()) {
      setError(t('Escribe un ID de producto o un enlace de Microsoft Store.'));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const game = await api.addManualGame(value.trim());
      onAdded(game);
    } catch (reason) {
      setError(
        cleanError(reason) ||
          t('No se pudo añadir el juego a la biblioteca.')
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      onClose={close}
      labelledBy="add-game-title"
      className="import-modal"
    >
      <button
        type="button"
        className="modal__close"
        onClick={close}
        aria-label={t('Cerrar importación de juego')}
        disabled={busy}
      >
        <X size={18} />
      </button>

      <p className="import-modal__eyebrow">{t('Biblioteca')}</p>
      <h2 id="add-game-title">{t('Añadir un juego')}</h2>
      <p className="import-modal__description">
        {t(
          'Si compraste un juego en Microsoft Store y no aparece en la lista automática, añádelo con su ID de producto o el enlace de su ficha. Es útil para compras hechas en Xbox que Microsoft no devuelve en el listado de PC.'
        )}
      </p>

      <form className="import-modal__form" onSubmit={submit}>
        <label htmlFor="add-game-id">
          {t('ID de producto o enlace de Microsoft Store')}
        </label>
        <input
          id="add-game-id"
          type="text"
          value={value}
          onChange={(event) => setValue(event.target.value)}
          placeholder="9P2VGCTBMM52 o https://apps.microsoft.com/detail/..."
          spellCheck={false}
          autoComplete="off"
          disabled={busy}
          data-autofocus
        />
        <p className="import-modal__hint">
          {t(
            'Se comprobará el paquete de PC con Microsoft Store y se usará la licencia de tu cuenta al instalar o jugar. No se compra nada.'
          )}
        </p>

        {error ? (
          <div className="inline-alert" role="alert">
            {error}
          </div>
        ) : null}

        <div className="import-modal__actions">
          <button
            type="button"
            className="btn btn--ghost"
            onClick={close}
            disabled={busy}
          >
            {t('Cancelar')}
          </button>
          <button
            type="submit"
            className="btn btn--primary"
            disabled={busy || !value.trim()}
          >
            {busy ? (
              <span className="spinner spinner--small" aria-hidden="true" />
            ) : (
              <Plus size={15} />
            )}
            {busy ? t('Comprobando…') : t('Añadir juego')}
          </button>
        </div>
      </form>
    </Modal>
  );
}

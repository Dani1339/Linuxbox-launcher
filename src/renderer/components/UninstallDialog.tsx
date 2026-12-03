import { useState } from 'react';
import { AlertTriangle, Trash2, X } from 'lucide-react';
import type { InstallJob } from '../../shared/types';
import { api } from '../lib/api';
import { useI18n } from '../lib/i18n';
import { Modal } from './Modal';

interface UninstallDialogProps {
  job: InstallJob;
  onClose: () => void;
  onUninstalled: (job: InstallJob) => void;
}

function cleanError(reason: unknown): string {
  const message = reason instanceof Error ? reason.message : '';
  return message.replace(
    /^Error invoking remote method '[^']+':\s*(Error:\s*)?/,
    ''
  );
}

export function UninstallDialog({
  job,
  onClose,
  onUninstalled
}: UninstallDialogProps) {
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const close = (): void => {
    if (!busy) {
      onClose();
    }
  };

  const uninstall = async (): Promise<void> => {
    setBusy(true);
    setError(null);
    try {
      await api.uninstallInstall(job.id);
      onUninstalled(job);
    } catch (reason) {
      setError(cleanError(reason) || t('No se pudo desinstalar el juego.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      onClose={close}
      labelledBy="uninstall-title"
      className="uninstall-modal"
    >
      <button
        type="button"
        className="modal__close"
        onClick={close}
        aria-label={t('Cerrar desinstalación')}
        disabled={busy}
      >
        <X size={18} />
      </button>

      <p className="uninstall-modal__eyebrow">{t('Desinstalación')}</p>
      <h2 id="uninstall-title">{t('¿Desinstalar {title}?', { title: job.title })}</h2>
      <p className="uninstall-modal__description">
        {job.kind === 'addon'
          ? t(
              'Se eliminará la carpeta del complemento y dejará de montarse al iniciar el juego. La compra seguirá disponible en tu biblioteca de Microsoft Store.'
            )
          : t(
              'Se eliminará la carpeta de instalación y el juego dejará de aparecer como instalado. La compra seguirá disponible en tu biblioteca de Microsoft Store.'
            )}
      </p>

      <div className="uninstall-modal__path">
        <span>{t('Carpeta que se eliminará')}</span>
        <code>{job.targetPath}</code>
      </div>

      <div className="inline-alert" role="status">
        <AlertTriangle size={14} aria-hidden="true" />
        {t(
          'Se conservarán los datos de Proton (partidas guardadas y configuración) para evitar pérdidas accidentales.'
        )}
      </div>

      {error ? (
        <div className="inline-alert" role="alert">
          {error}
        </div>
      ) : null}

      <div className="uninstall-modal__actions">
        <button
          type="button"
          className="btn btn--ghost"
          onClick={close}
          disabled={busy}
          data-autofocus
        >
          {t('Cancelar')}
        </button>
        <button
          type="button"
          className="btn btn--danger"
          onClick={() => void uninstall()}
          disabled={busy}
        >
          <Trash2 size={15} />
          {busy ? t('Desinstalando…') : t('Desinstalar')}
        </button>
      </div>
    </Modal>
  );
}

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  Gamepad2,
  Globe2,
  KeyRound,
  Monitor,
  ShieldCheck,
  Trophy,
  X
} from 'lucide-react';
import type { AuthState, SessionStorage } from '../../shared/types';
import { api } from '../lib/api';
import { formatGamerscore, initials } from '../lib/format';
import { useI18n } from '../lib/i18n';
import { MicrosoftMark } from './MicrosoftMark';
import { Modal } from './Modal';

interface AuthDialogProps {
  open: boolean;
  auth: AuthState;
  storageMode: SessionStorage;
  onClose: () => void;
}

export function AuthDialog({
  open,
  auth,
  storageMode,
  onClose
}: AuthDialogProps) {
  const { t, language, locale } = useI18n();
  const [browserValue, setBrowserValue] = useState('');
  const [busy, setBusy] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const signingIn = auth.status === 'signing-in';
  const browserMode = signingIn && auth.browserLogin?.active === true;
  const activeDevice = auth.deviceLogin?.active ? auth.deviceLogin : null;
  const error = localError ?? (auth.error?.message ? t(auth.error.message) : undefined);

  useEffect(() => {
    if (!open) {
      setBrowserValue('');
      setBusy(false);
      setLocalError(null);
      setCopied(false);
    }
  }, [open]);

  useEffect(() => {
    // Once a flow moves to the waiting screen the action buttons disappear;
    // clearing this lets the cancel button become available immediately.
    setBusy(false);
  }, [signingIn]);

  useEffect(() => {
    setCopied(false);
  }, [activeDevice?.userCode]);

  const close = useCallback(() => {
    if (signingIn) {
      void api.cancelLogin();
    }
    onClose();
  }, [signingIn, onClose]);

  const startLogin = async (): Promise<void> => {
    setBusy(true);
    setLocalError(null);
    try {
      await api.login();
    } catch {
      setLocalError(
        t(
          'No se pudo abrir la ventana de Microsoft. Inténtalo de nuevo o usa el navegador.'
        )
      );
      setBusy(false);
    }
  };

  const startDeviceLogin = async (): Promise<void> => {
    setBusy(true);
    setLocalError(null);
    try {
      await api.loginWithDeviceCode();
    } catch {
      setLocalError(
        t(
          'No se pudo generar el código de inicio de sesión. Comprueba tu conexión e inténtalo de nuevo.'
        )
      );
      setBusy(false);
    }
  };

  const startBrowserLogin = async (): Promise<void> => {
    setBusy(true);
    setLocalError(null);
    try {
      await api.loginWithBrowser();
    } catch {
      setLocalError(
        t(
          'No se pudo abrir el navegador. Comprueba tu navegador predeterminado e inténtalo de nuevo.'
        )
      );
    } finally {
      setBusy(false);
    }
  };

  const switchToManualLogin = async (): Promise<void> => {
    setBusy(true);
    setLocalError(null);
    try {
      await api.cancelLogin();
      await api.loginWithBrowser();
    } catch {
      setLocalError(
        t(
          'No se pudo abrir el navegador. Comprueba tu navegador predeterminado e inténtalo de nuevo.'
        )
      );
    } finally {
      setBusy(false);
    }
  };

  const submitBrowser = async (
    event: FormEvent<HTMLFormElement>
  ): Promise<void> => {
    event.preventDefault();
    if (!browserValue.trim()) {
      setLocalError(
        t(
          'Pega la dirección final del navegador para completar el inicio de sesión.'
        )
      );
      return;
    }
    setBusy(true);
    setLocalError(null);
    try {
      const next = await api.submitBrowserCode(browserValue);
      if (next.status === 'signed-in') {
        setBrowserValue('');
      }
    } catch {
      setLocalError(
        t(
          'No se pudo completar el inicio de sesión con esa dirección. Vuelve a copiarla desde el navegador.'
        )
      );
    } finally {
      setBusy(false);
    }
  };

  const copyDeviceCode = async (): Promise<void> => {
    if (!activeDevice) {
      return;
    }
    const ok = await api.copyText(activeDevice.userCode);
    setCopied(ok);
    if (ok) {
      window.setTimeout(() => setCopied(false), 2200);
    }
  };

  const openDeviceVerification = (): void => {
    if (activeDevice) {
      void api.openExternal(activeDevice.verificationUri);
    }
  };

  const profile = auth.profile;
  const expiresLabel = activeDevice
    ? new Date(activeDevice.expiresAt).toLocaleTimeString(locale, {
        hour: '2-digit',
        minute: '2-digit'
      })
    : '';

  return (
    <Modal
      open={open}
      onClose={close}
      labelledBy="auth-title"
      className="auth-modal"
    >
      <button
        type="button"
        className="modal__close"
        onClick={close}
        aria-label={t('Cerrar inicio de sesión')}
        data-autofocus
      >
        <X size={18} />
      </button>

      <div className="auth-modal__head">
        <span className="auth-modal__ms">
          <MicrosoftMark size={24} />
        </span>
        <span className="auth-modal__provider">{t('Cuenta de Microsoft')}</span>
      </div>

      {auth.status === 'signed-in' && profile ? (
        <div className="auth-success">
          <div className="auth-success__avatar">
            {profile.avatarUrl ? (
              <img src={profile.avatarUrl} alt="" />
            ) : (
              initials(profile.gamertag)
            )}
          </div>
          <h2 id="auth-title">{t('Sesión iniciada')}</h2>
          <p>
            {t('Ya estás conectado como {gamertag}.', {
              gamertag: profile.gamertag
            })}

          </p>
          <div className="auth-success__stats">
            <span>
              <Trophy size={15} aria-hidden="true" />
              {formatGamerscore(profile.gamerscore, language)} G
            </span>
            <span>XUID {profile.xuid}</span>
          </div>
          <button type="button" className="btn btn--primary" onClick={onClose}>
            {t('Continuar')}
          </button>
        </div>
      ) : signingIn ? (
        activeDevice ? (
          <div className="auth-device">
            <h2 id="auth-title">{t('Termina en tu navegador')}</h2>
            <p className="auth-device__lede">
              {activeDevice.browserOpened
                ? t('Se abrió una pestaña en tu navegador. Introduce este código en ')
                : t('Abre ')}
              <strong>microsoft.com/link</strong>
              {activeDevice.browserOpened
                ? t(' para iniciar sesión.')
                : t(' e introduce este código.')}
            </p>

            <div className="auth-device__code">
              <code>{activeDevice.userCode}</code>
              <button
                type="button"
                className="auth-device__copy"
                onClick={() => void copyDeviceCode()}
              >
                {copied ? <Check size={15} /> : <Copy size={15} />}
                {copied ? t('Copiado') : t('Copiar')}
              </button>
            </div>

            {activeDevice.copied ? (
              <p className="auth-device__hint">
                {t('El código ya está en tu portapapeles.')}
              </p>
            ) : null}

            <p className="auth-device__help">
              {t(
                'Si Microsoft no acepta la passkey en este equipo, elige {signInAnotherWay} / {otherWay}, o abre {link} en el móvil u otro PC donde tengas configurada la passkey. Linuxbox seguirá esperando.',
                {
                  signInAnotherWay: '«Sign in another way»',
                  otherWay: '«Otra forma de iniciar sesión»',
                  link: 'microsoft.com/link'
                }
              )}
            </p>

            {error ? (
              <div className="inline-alert" role="alert">
                {error}
              </div>
            ) : null}

            <div className="auth-device__actions">
              <button
                type="button"
                className="btn btn--primary btn--small"
                onClick={openDeviceVerification}
              >
                <ExternalLink size={14} />
                {t('Abrir de nuevo')}
              </button>
              <button
                type="button"
                className="btn btn--ghost btn--small"
                onClick={() => void switchToManualLogin()}
                disabled={busy}
              >
                <Globe2 size={14} />
                {t('Usar método manual')}
              </button>
              <button type="button" className="btn btn--ghost btn--small" onClick={close}>
                {t('Cancelar')}
              </button>
            </div>

            <p className="auth-device__status">
              <span className="spinner spinner--small" aria-hidden="true" />
              {t('Esperando a que completes el inicio de sesión…')}
            </p>
            <p className="auth-modal__note">
              {t(
                'El código caduca a las {time}. No cierres Linuxbox mientras terminas en el navegador.',
                { time: expiresLabel }
              )}
            </p>
          </div>
        ) : (
          <div className="auth-wait">
            <span className="auth-spinner" aria-hidden="true" />
            <h2 id="auth-title">
              {browserMode
                ? t('Completa el inicio de sesión')
                : t('Esperando a Microsoft')}
            </h2>
            <p>
              {browserMode
                ? t(auth.browserLogin?.hint ?? '')
                : t(
                    'Se abrió una ventana segura de Microsoft. Completa el inicio de sesión allí y vuelve a Linuxbox.'
                  )}
            </p>

            {error ? (
              <div className="inline-alert" role="alert">
                {error}
              </div>
            ) : null}

            {browserMode ? (
              <form className="auth-browser-form" onSubmit={submitBrowser}>
                <label htmlFor="auth-browser-url">
                  {t('Dirección final del navegador')}
                </label>
                <input
                  id="auth-browser-url"
                  type="text"
                  value={browserValue}
                  onChange={(event) => setBrowserValue(event.target.value)}
                  placeholder="https://login.live.com/oauth20_desktop.srf#..."
                  spellCheck={false}
                  autoComplete="off"
                  disabled={busy}
                />
                <div className="auth-modal__actions">
                  <button
                    type="submit"
                    className="btn btn--primary"
                    disabled={busy}
                  >
                    {busy ? (
                      <span className="spinner" aria-hidden="true" />
                    ) : null}
                    {t('Completar inicio de sesión')}
                  </button>
                  <button
                    type="button"
                    className="btn btn--ghost"
                    onClick={() => void startBrowserLogin()}
                    disabled={busy}
                  >
                    <Globe2 size={16} />
                    {t('Abrir el navegador de nuevo')}
                  </button>
                </div>
                <p className="auth-modal__note">
                  {t(
                    'La dirección contiene un token de acceso. Pégala solo en Linuxbox y no la compartas.'
                  )}
                </p>
              </form>
            ) : (
              <button type="button" className="btn btn--ghost" onClick={close}>
                {t('Cancelar')}
              </button>
            )}
          </div>
        )
      ) : (
        <>
          <h2 id="auth-title">{t('Inicia sesión con Microsoft')}</h2>
          <p className="auth-modal__lede">
            {t(
              'Conecta tu cuenta para traer tu biblioteca de Xbox, tus logros y tus licencias a Linuxbox.'
            )}
          </p>

          <ul className="auth-benefits">
            <li>
              <Gamepad2 size={18} aria-hidden="true" />
              <div>
                <strong>{t('Tu biblioteca de Xbox')}</strong>
                <span>{t('Juegos, contenido y licencias que ya tienes.')}</span>
              </div>
            </li>
            <li>
              <Trophy size={18} aria-hidden="true" />
              <div>
                <strong>{t('Perfil y logros')}</strong>
                <span>{t('Tu gamertag, tu puntuación y tu progreso.')}</span>
              </div>
            </li>
            <li>
              <ShieldCheck size={18} aria-hidden="true" />
              <div>
                <strong>{t('Una sesión protegida')}</strong>
                <span>{t('La contraseña la gestiona Microsoft, nunca Linuxbox.')}</span>
              </div>
            </li>
          </ul>

          {error ? (
            <div className="inline-alert" role="alert">
              {error}
            </div>
          ) : null}

          <div className="auth-modal__actions">
            <button
              type="button"
              className="btn btn--primary btn--microsoft"
              onClick={() => void startDeviceLogin()}
              disabled={busy}
            >
              {busy ? (
                <span className="spinner" aria-hidden="true" />
              ) : (
                <span className="auth-ms-inline">
                  <MicrosoftMark size={14} />
                </span>
              )}
              {t('Iniciar sesión en el navegador')}
            </button>
            <button
              type="button"
              className="btn btn--ghost"
              onClick={() => void startLogin()}
              disabled={busy}
            >
              <Monitor size={16} />
              {t('Usar la ventana de Microsoft')}
            </button>
          </div>

          <button
            type="button"
            className="auth-text-link"
            onClick={() => void startBrowserLogin()}
            disabled={busy}
          >
{t('Método manual: pegar URL de redirección')}
          </button>

          <div className="auth-passkey-note">
            <KeyRound size={15} aria-hidden="true" />
            <p>
              {t(
                'Si Microsoft te pide {face}, usa el inicio de sesión en el navegador. La ventana embebida no puede abrir esos diálogos en Linux.',
                {
                  face: t('cara, huella, PIN o llave de seguridad')
                }
              )}
            </p>
          </div>

          <p className="auth-modal__note">
            <ShieldCheck size={14} aria-hidden="true" />
            {storageMode === 'keyring'
              ? t('Tu sesión se guardará cifrada en el llavero del sistema.')
              : t(
                  'No hay un llavero disponible: la sesión durará hasta cerrar Linuxbox.'
                )}
          </p>
        </>
      )}
    </Modal>
  );
}

import { useState } from 'react';
import {
  Check,
  Cpu,
  ExternalLink,
  Info,
  KeyRound,
  LogOut,
  Palette,
  RefreshCw,
  ShieldCheck,
  Trophy,
  UserRound
} from 'lucide-react';
import type { AppSnapshot, Settings } from '../../shared/types';
import { api } from '../lib/api';
import { formatGamerscore, initials } from '../lib/format';
import { MicrosoftMark } from '../components/MicrosoftMark';
import { LinuxboxMark } from '../components/LinuxboxMark';
import { PageHeader } from '../components/PageHeader';

type SettingsSection = 'account' | 'appearance' | 'system' | 'about';

const SECTIONS: Array<{
  id: SettingsSection;
  label: string;
  Icon: typeof UserRound;
}> = [
  { id: 'account', label: 'Cuenta', Icon: UserRound },
  { id: 'appearance', label: 'Apariencia', Icon: Palette },
  { id: 'system', label: 'Sistema', Icon: Cpu },
  { id: 'about', label: 'Acerca de', Icon: Info }
];

interface SettingsPageProps {
  snapshot: AppSnapshot;
  settings: Settings;
  onOpenAuth: () => void;
  onNotify: (message: string, kind?: 'info' | 'success' | 'error') => void;
}

export function SettingsPage({
  snapshot,
  settings,
  onOpenAuth,
  onNotify
}: SettingsPageProps) {
  const [section, setSection] = useState<SettingsSection>('account');
  const [refreshing, setRefreshing] = useState(false);
  const { auth } = snapshot;
  const profile = auth.profile;
  const signedIn = auth.status === 'signed-in' && profile;

  const refresh = async (): Promise<void> => {
    setRefreshing(true);
    try {
      const next = await api.refreshAccount();
      if (next.error) {
        onNotify(next.error.message, 'error');
      } else if (next.status === 'signed-in') {
        onNotify('Perfil de Xbox actualizado.', 'success');
      } else {
        onNotify(
          'La sesión de Microsoft ya no es válida. Inicia sesión de nuevo.',
          'error'
        );
      }
    } catch {
      onNotify('No se pudo actualizar el perfil. Comprueba tu conexión.', 'error');
    } finally {
      setRefreshing(false);
    }
  };

  const logout = async (): Promise<void> => {
    try {
      await api.logout();
      onNotify('Sesión cerrada. Tus tokens se han eliminado de este equipo.', 'success');
    } catch {
      onNotify('No se pudo cerrar la sesión. Inténtalo de nuevo.', 'error');
    }
  };

  const toggleReduceMotion = async (): Promise<void> => {
    try {
      await api.updateSettings({ reduceMotion: !settings.reduceMotion });
    } catch {
      onNotify('No se pudo guardar la preferencia de movimiento.', 'error');
    }
  };

  return (
    <div className="page settings-page">
      <PageHeader
        title="Ajustes"
        subtitle="Cuenta, preferencias de la interfaz y estado de tu instalación."
        aside={<span>v{snapshot.appVersion}</span>}
      />

      <div className="settings-layout">
        <nav className="settings-nav" aria-label="Secciones de ajustes">
          {SECTIONS.map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              aria-current={section === id ? 'page' : undefined}
              onClick={() => setSection(id)}
            >
              <Icon size={16} strokeWidth={1.7} aria-hidden="true" />
              {label}
            </button>
          ))}
        </nav>

        <div className="settings-panel">
          {section === 'account' ? (
            <>
              <h2>Cuenta</h2>
              <p>
                Linuxbox usa tu cuenta de Microsoft para acceder a Xbox Live. La
                contraseña nunca pasa por la aplicación.
              </p>

              {auth.error ? (
                <div className="inline-alert" role="alert">
                  {auth.error.message}
                </div>
              ) : null}

              {signedIn ? (
                <div className="account-card account-card--signed-in">
                  <div className="account-avatar">
                    <span>{initials(profile.gamertag)}</span>
                    {profile.avatarUrl ? (
                      <img
                        src={profile.avatarUrl}
                        alt=""
                        onError={(event) => {
                          event.currentTarget.style.display = 'none';
                        }}
                      />
                    ) : null}
                  </div>

                  <div className="account-card__content">
                    <h3>{profile.gamertag}</h3>
                    <p className="account-card__id">
                      Xbox Live · XUID {profile.xuid}
                    </p>

                    <div className="account-stats">
                      <span>
                        <Trophy size={15} aria-hidden="true" />
                        {formatGamerscore(profile.gamerscore)} G
                      </span>
                      <span>
                        <ShieldCheck size={15} aria-hidden="true" />
                        {snapshot.sessionStorage === 'keyring'
                          ? 'Sesión cifrada en el llavero'
                          : 'Sesión solo en memoria'}
                      </span>
                    </div>

                    {auth.refreshing || refreshing ? (
                      <p className="account-card__refreshing">
                        <span className="spinner spinner--small" aria-hidden="true" />
                        Actualizando perfil…
                      </p>
                    ) : null}

                    <div className="account-card__actions">
                      <button
                        type="button"
                        className="btn btn--ghost btn--small"
                        onClick={() => void refresh()}
                        disabled={refreshing || auth.refreshing}
                      >
                        <RefreshCw
                          size={14}
                          className={refreshing ? 'icon-spin' : undefined}
                        />
                        Actualizar perfil
                      </button>
                      <button
                        type="button"
                        className="btn btn--danger btn--small"
                        onClick={() => void logout()}
                      >
                        <LogOut size={14} />
                        Cerrar sesión
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="account-card account-card--guest">
                  <span className="account-card__ms">
                    <MicrosoftMark size={28} />
                  </span>
                  <div className="account-card__content">
                    <h3>Conecta tu cuenta de Microsoft</h3>
                    <p>
                      Inicia sesión para traer tu gamertag, tu puntuación y tu
                      biblioteca de Xbox. Linuxbox no almacena tu contraseña.
                    </p>
                    <div className="account-card__actions">
                      <button
                        type="button"
                        className="btn btn--primary btn--small btn--microsoft"
                        onClick={onOpenAuth}
                      >
                        <span className="auth-ms-inline">
                          <MicrosoftMark size={12} />
                        </span>
                        Iniciar sesión con Microsoft
                      </button>
                    </div>
                    <p className="account-card__note">
                      <KeyRound size={13} aria-hidden="true" />
                      {snapshot.sessionStorage === 'keyring'
                        ? 'Los tokens se guardan cifrados con el llavero del sistema.'
                        : 'No hay llavero disponible: la sesión solo durará hasta cerrar Linuxbox.'}
                    </p>
                  </div>
                </div>
              )}

              <div className="settings-links">
                <button
                  type="button"
                  onClick={() =>
                    void api.openExternal('https://account.microsoft.com/')
                  }
                >
                  Centro de cuentas de Microsoft
                  <ExternalLink size={13} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void api.openExternal(
                      'https://privacy.microsoft.com/es-es/privacystatement'
                    )
                  }
                >
                  Privacidad de Microsoft
                  <ExternalLink size={13} aria-hidden="true" />
                </button>
              </div>
            </>
          ) : null}

          {section === 'appearance' ? (
            <>
              <h2>Apariencia</h2>
              <p>
                Ajusta cómo se mueve la interfaz. Linuxbox respeta también la
                preferencia de accesibilidad de tu escritorio.
              </p>

              <div className="settings-toggle-row">
                <div>
                  <h3>Reducir movimiento</h3>
                  <p>
                    Desactiva las animaciones de entrada y las transiciones
                    largas en toda la aplicación.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={settings.reduceMotion}
                  aria-label="Reducir movimiento"
                  className="switch"
                  onClick={() => void toggleReduceMotion()}
                >
                  <span className="switch__thumb" />
                </button>
              </div>

              <div className="settings-callout">
                <Check size={16} aria-hidden="true" />
                <p>
                  Los cambios se guardan al instante y se aplican a la siguiente
                  pantalla que abras.
                </p>
              </div>
            </>
          ) : null}

          {section === 'system' ? (
            <>
              <h2>Sistema</h2>
              <p>
                Estado de los componentes que Linuxbox necesita para descargar
                y lanzar juegos.
              </p>

              <dl className="settings-list">
                <div>
                  <dt>Plataforma</dt>
                  <dd>Linux</dd>
                </div>
                <div>
                  <dt>Arquitectura</dt>
                  <dd>x86_64</dd>
                </div>
                <div>
                  <dt>Runtime de juegos</dt>
                  <dd className="settings-value--pending">
                    <span className="status-dot status-dot--amber" />
                    No detectado
                  </dd>
                </div>
                <div>
                  <dt>Catálogo</dt>
                  <dd>Inicio demo · Tienda Microsoft Store</dd>
                </div>
                <div>
                  <dt>Compra/instalación</dt>
                  <dd className="settings-value--pending">
                    <span className="status-dot status-dot--amber" />
                    Pendiente
                  </dd>
                </div>
                <div>
                  <dt>Sesión de Microsoft</dt>
                  <dd>
                    {snapshot.sessionStorage === 'keyring'
                      ? 'Llavero del sistema'
                      : 'Solo en memoria'}
                  </dd>
                </div>
                <div>
                  <dt>Versión</dt>
                  <dd>{snapshot.appVersion}</dd>
                </div>
              </dl>
            </>
          ) : null}

          {section === 'about' ? (
            <>
              <h2>Acerca de Linuxbox</h2>
              <p>
                Un cliente de Microsoft Store para Linux, pensado para llevar tu
                biblioteca de Xbox al escritorio sin perder la sensación de una
                consola.
              </p>

              <div className="about-card">
                <span className="about-card__mark">
                  <LinuxboxMark size={42} />
                </span>
                <div>
                  <h3>Linuxbox Launcher</h3>
                  <p>Versión {snapshot.appVersion} · Canal de desarrollo</p>
                  <div className="about-card__badges">
                    <span className="chip">Linux</span>
                    <span className="chip">x86_64</span>
                    <span className="chip">Electron + React</span>
                  </div>
                </div>
              </div>

              <p className="about-copy">
                Esta compilación incluye la interfaz base, el catálogo de
                demostración y el inicio de sesión real con Microsoft y Xbox
                Live. Las descargas, el runtime y el lanzamiento de juegos se
                conectarán en las siguientes fases.
              </p>

              <div className="settings-links">
                <button
                  type="button"
                  onClick={() => void api.openExternal('https://www.xbox.com/es-ES/')}
                >
                  Xbox.com
                  <ExternalLink size={13} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void api.openExternal(
                      'https://privacy.microsoft.com/es-es/privacystatement'
                    )
                  }
                >
                  Privacidad de Microsoft
                  <ExternalLink size={13} aria-hidden="true" />
                </button>
              </div>

              <p className="about-fineprint">
                Compatible exclusivamente con Linux x86_64. No se admite ARM64.
              </p>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}

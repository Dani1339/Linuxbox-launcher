import {
  Download,
  Gamepad2,
  House,
  Settings,
  ShoppingBag,
  UserRound
} from 'lucide-react';
import type { AuthState, Page } from '../../shared/types';
import { initials } from '../lib/format';
import { useI18n } from '../lib/i18n';
import { LinuxboxMark } from './LinuxboxMark';

const ITEMS: Array<{
  page: Page;
  label: string;
  Icon: typeof House;
}> = [
  { page: 'home', label: 'Inicio', Icon: House },
  { page: 'store', label: 'Tienda', Icon: ShoppingBag },
  { page: 'library', label: 'Biblioteca', Icon: Gamepad2 },
  { page: 'downloads', label: 'Descargas', Icon: Download },
  { page: 'settings', label: 'Ajustes', Icon: Settings }
];

interface RailProps {
  page: Page;
  auth: AuthState;
  onNavigate: (page: Page) => void;
  onAccountClick: () => void;
}

export function Rail({ page, auth, onNavigate, onAccountClick }: RailProps) {
  const { t } = useI18n();
  const profile = auth.profile;
  const signedIn = auth.status === 'signed-in' && profile;

  return (
    <aside className="rail" aria-label={t('Navegación principal')}>
      <div className="rail__brand" aria-hidden="true">
        <LinuxboxMark size={22} />
      </div>

      <nav className="rail__nav">
        {ITEMS.map(({ page: target, label, Icon }) => (
          <button
            key={target}
            type="button"
            className="rail__item"
            aria-current={page === target ? 'page' : undefined}
            onClick={() => onNavigate(target)}
            title={t(label)}
          >
            <Icon size={21} strokeWidth={1.7} />
            <span>{t(label)}</span>
          </button>
        ))}
      </nav>

      <button
        type="button"
        className="rail__account"
        onClick={onAccountClick}
        title={signedIn ? t('Cuenta de {gamertag}', { gamertag: profile.gamertag }) : t('Iniciar sesión')}
      >
        <span className="rail__avatar">
          {signedIn ? (
            <>
              <span className="rail__avatar-initials">
                {initials(profile.gamertag)}
              </span>
              {profile.avatarUrl ? (
                <img
                  src={profile.avatarUrl}
                  alt=""
                  onError={(event) => {
                    event.currentTarget.style.display = 'none';
                  }}
                />
              ) : null}
            </>
          ) : (
            <UserRound size={19} strokeWidth={1.7} />
          )}
          {signedIn ? (
            <span className="rail__account-dot" aria-hidden="true" />
          ) : null}
        </span>
        <span className="rail__account-label">
          {signedIn ? profile.gamertag : t('Acceder')}
        </span>
      </button>
    </aside>
  );
}

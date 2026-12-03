import type { LauncherApi } from '../../shared/types';

declare global {
  interface Window {
    linuxbox?: LauncherApi;
  }
}

export {};

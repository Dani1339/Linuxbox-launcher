# MEMORY.md — Blueprint técnico de Nexus Launcher

> Documento de ingeniería creado el **2026-11-29** a partir del análisis del repositorio
> `nexus-launcher` (versión **0.5.1**). Su objetivo es servir como especificación de
> referencia para construir un proyecto nuevo equivalente: arquitectura, contratos,
> formatos en disco, flujos, decisiones de seguridad, pruebas y empaquetado.
>
> No es documentación oficial del proyecto ni sustituye al código. Cuando haya
> discrepancia, el código y `package.json` son la fuente de verdad.

---

## 1. Identidad del producto

| Dato | Valor |
|---|---|
| Nombre interno del paquete | `xodus-nexus` |
| Nombre de producto | `Nexus Launcher` |
| Versión analizada | `0.5.1` |
| Descripción | Launcher de juegos de Microsoft Store para Linux, con inspiración Xbox |
| Licencia | MIT (el backend separado conserva GPLv3 upstream) |
| `appId` Electron Builder | `org.xodusgaming.nexus` |
| Desktop name (Wayland) | `org.xodusgaming.nexus.desktop` |
| Ejecutable Linux | `xodus-nexus` |
| Repositorio | `domsvoboda/nexus-launcher` (legacy: `domsvoboda/xodus-nexus`) |
| Proyecto de traducción | Tolgee 36162 |
| Autor | Xodus Nexus contributors |

### Componentes externos del ecosistema

| Componente | Repositorio | Rol |
|---|---|---|
| Nexus Launcher | `domsvoboda/nexus-launcher` | UI, store, biblioteca, descargas, settings, lanzamiento |
| Nexus backend | `domsvoboda/nexus-backend` | Fork de Xodus: login Microsoft, licencias, descarga de paquetes, preparación de lanzamiento |
| Nexus Runtime | `domsvoboda/nexus-runtime` | Fork de Proton Experimental: Wine + XGameRuntime + DXVK/VKD3D + librerías |
| Nexus Runtime CachyOS | `domsvoboda/nexus-runtime-cachyos` | Variante de runtime con optimizaciones CachyOS |
| Nexus Wine | `domsvoboda/nexus-wine` | Fork de Wine |
| Nexus XGameRuntime | `domsvoboda/nexus-xgameruntime` | Implementación de APIs Xbox/XStore para los juegos |

> Nota de hoja de ruta encontrada en las release notes 0.5.1: el proyecto tiene prevista
> una reescritura de Electron a **Slint** (issue #630). Este documento describe la
> implementación Electron existente, que sigue siendo la referencia funcional.

---

## 2. Stack técnico exacto

### Runtime

| Tecnología | Versión | Uso |
|---|---|---|
| Electron | `45.3.0` | Contenedor de escritorio, main/preload/renderer |
| Node.js | 22 (CI) | Main process, build y scripts |
| React | `^18.3.1` | Renderer |
| React DOM | `^18.3.1` | Renderer |
| i18next | `26.5.11` | Traducciones |
| react-i18next | `17.1.9` | Hook de idioma |
| lucide-react | `^0.468.0` | Iconografía |
| TypeScript | `^5.7.2` | Tipado estricto |
| Vite | `^6.0.7` | Bundler del renderer y del overlay |
| Vitest | `^2.1.8` | Tests unitarios |
| jsdom | `^24.1.3` | Entorno DOM en tests |
| electron-builder | `^25.1.8` | AppImage |
| concurrently | `^9.1.2` | Dev: Vite + Electron |
| wait-on | `^8.0.1` | Espera al dev server |
| @tolgee/cli | `2.21.0` | Sincronización de traducciones |

### Configuración de TypeScript

**`tsconfig.json` (renderer/shared):**
- `target: ES2022`, `lib: ES2022 + DOM + DOM.Iterable`
- `module: ESNext`, `moduleResolution: Bundler`
- `strict: true`, `isolatedModules: true`, `noEmit: true`
- `jsx: react-jsx`
- Incluye `src/renderer`, `src/shared`, `vite.config.ts`

**`tsconfig.electron.json` (main/preload/shared):**
- `target: ES2022`, `module/moduleResolution: NodeNext`
- `strict: true`, `outDir: dist-electron`, `rootDir: src`, `sourceMap: true`
- Incluye `src/main/**/*.ts`, `src/preload/**/*.cts`, `src/shared/**/*.ts`
- Excluye `**/*.test.ts`

### Vite

`vite.config.ts`:
- `base: './'` (necesario para `file://` empaquetado)
- Plugin React
- `outDir: dist`, `emptyOutDir: true`
- Dos entradas: `index.html` (launcher) y `overlay.html` (overlay Xbox)
- Dev server: `127.0.0.1:5173`, `strictPort: true`

### Requisitos de plataforma

- Linux x86_64 es la plataforma estable; ARM64 es experimental.
- El runtime x86_64 actual requiere **glibc 2.38+** (Ubuntu 24.04, SteamOS actual,
  Fedora/Arch recientes). Ubuntu 22.04 no cumple.
- ARM64 requiere launcher, backend y runtime ARM64 nativos, drivers compatibles y
  **FEX** para juegos Windows x86.
- El login por navegador requiere Google Chrome nativo o Flatpak; otros
  navegadores no están soportados.
- Steam nativo para shortcuts; Flatpak Steam no soportado.
- El overlay requiere Python 3, PyGObject, GTK 3 y WebKitGTK 4.1.
- El launcher usa `gh` autenticado solo para el runtime legacy basado en
  GitHub Actions.

### Electron Builder

`package.json → build`:
- Salida: `release/`
- `artifactName`: `Nexus-Launcher-${version}-${arch}.${ext}`
- `linux.target: AppImage`, `category: Game`, icono `assets/icon.png`
- `files`: `dist/**`, `dist-electron/**`, `assets/**`, excluyendo `assets/fonts/**` y
  `assets/overlay/**`, más `package.json` y `LICENSE`
- `extraResources`:
  - `assets/fonts` → `resources/fonts`
  - `assets/overlay/*.py` → `resources/overlay`
- `afterPack`: `scripts/launcher-fonts-after-pack.cjs`

---

## 3. Estructura del repositorio

```
nexus-launcher/
├── index.html                  # Entrada del launcher (CSP estricta)
├── overlay.html                # Entrada del overlay Xbox (WebKitGTK)
├── package.json
├── vite.config.ts
├── vitest.config.ts
├── tsconfig.json
├── tsconfig.electron.json
├── .tolgeerc.json
├── README.md / CHANGELOG.md / CONTRIBUTING.md / SECURITY.md / LICENSE
├── assets/
│   ├── icon.png
│   ├── backend-source.lock.json
│   ├── fonts/                  # DejaVuSans.ttf + LICENSE + source.json
│   ├── locales/                # en, de, es, fr, it, pl-PL, pt-BR, sv, zh-CN, zh-Hant
│   └── overlay/
│       ├── game_monitor.py
│       └── xbox_guide.py
├── build/icon.svg
├── docs/
│   ├── TRANSLATING.md
│   └── screenshots/
├── scripts/
│   ├── install.sh / uninstall.sh
│   ├── localization.mjs
│   ├── tolgee-*.mjs
│   ├── build-backend.mjs
│   ├── launcher-font-*.mjs/.sh/.cjs
│   ├── wine-exception-metadata.mjs
│   ├── eac-trace-summary.mjs
│   ├── ci/*.mjs
│   └── ui/*.cjs               # smoke tests de UI
├── src/
│   ├── main/                  # ~230 archivos TS (proceso principal)
│   ├── preload/               # index.cts, auth.cts
│   ├── renderer/              # React + CSS + tests
│   └── shared/                # contratos y lógica pura compartida
└── .github/
    ├── workflows/             # ci, release, translations
    ├── release-notes/
    ├── translations/review-plan.json
    ├── release-validation.json
    └── ISSUE_TEMPLATE/
```

**Métricas del snapshot analizado:**
- 472 archivos TS/TSX/CTS.
- 256 archivos de test (`*.test.ts`, `*.test.tsx`).
- ~25.800 líneas de código fuente no-test.
- ~28.100 líneas de tests.
- ~1.179 claves en `assets/locales/en.json`.
- 115 canales IPC únicos registrados con `ipcMain.handle` (más eventos push).

---

## 4. Arquitectura de procesos

```
┌────────────────────────────────────────────────────────────────────┐
│ Electron Main (Node.js, sandbox de confianza)                      │
│ src/main/index.ts orquesta todo                                    │
│                                                                    │
│  StateStore ── launcher-state.json                                 │
│  BackendManager ── xodus-cli / xodus-service                       │
│  RuntimeManager ── runtimes legacy + managed families              │
│  CatalogService ── Microsoft Store público                         │
│  Account / Keyring / Offline / Social / Party / Overlay / Steam    │
└───────────────▲──────────────────────────────┬─────────────────────┘
                │ ipcMain.handle / webContents.send │ spawn / HTTP
┌───────────────┴──────────────┐   ┌────────────▼─────────────────────┐
│ Preload (contextBridge)      │   │ Procesos hijos                   │
│ src/preload/index.cts        │   │ - xodus-cli (streaming/run/etc.) │
│ expone window.launcher       │   │ - xodus-service (socket+TCP)     │
│ sin Node ni APIs de sistema  │   │ - proton/wine                    │
└───────────────▲──────────────┘   │ - python3 xbox_guide.py          │
                │                   │ - git/gh/tar para runtime legacy │
┌───────────────┴──────────────┐   └──────────────────────────────────┘
│ Renderer React (sandbox)     │
│ src/renderer/main.tsx        │
│ + NativeRoute (chat/party)   │
└──────────────────────────────┘
```

### 4.1 Main process

- Punto de entrada: `dist-electron/main/index.js`.
- Todo el estado de negocio vive en el main; el renderer solo presenta y envía
  comandos validados.
- Mantiene un único snapshot (`AppSnapshot`) que se empuja al renderer por el canal
  `snapshot`.
- Usa `structuredClone` para no filtrar referencias mutables al renderer.
- Serializa escrituras de estado con una cola de promesas.
- Aplica un modelo de "una operación pesada a la vez" mediante `ensureIdle()` y
  `ComponentUpdateAdmission`.

### 4.2 Preload

`src/preload/index.cts`:
- `contextBridge.exposeInMainWorld('launcher', api)`.
- Tipado con `LauncherApi` de `src/shared/types.ts`.
- Passthrough fino: cada método es `ipcRenderer.invoke(...)`.
- Suscripciones con `ipcRenderer.on` devuelven función de limpieza.
- No accede a disco, red ni Node.
- Compila a CommonJS (`.cts` → `index.cjs`), requerido por `preload` de Electron.

`src/preload/auth.cts`:
- Preload exclusivo de la ventana de login Microsoft.
- Implementa el puente `CloudExperienceHost` para passkeys y el botón
  "Continue in browser".

### 4.3 Renderer

- `src/renderer/main.tsx`: monta `NativeView` + `TooltipLayer`.
- `NativeRoute` decide entre la app principal y vistas nativas por hash:
  - `#xbox-chat=<xuid>` → chat individual.
  - `#xbox-media` → ventana de party/voz (media host).
- `App.tsx` (~1.500 líneas) contiene páginas:
  **Home, Store, My Library, Install Queue/Downloads, Settings, Social**.
- Componentes grandes extraídos: `GameDetails`, `CatalogGameDetails`, `Friends`,
  `XboxSocial`, `XboxPartyPanel`, `XboxChat`, `XboxPeopleBrowser`,
  `XboxProfileGames`, `Achievements`, `Notifications`, `ManagedRuntimeSettings`,
  `ComponentUpdates`, `KeyringSetup`, `OfflinePermissions`, etc.
- CSS modular por dominio: `styles.css`, `controls.css`, `friends.css`,
  `game-details.css`, `notifications.css`, `tooltip.css`, `xbox-*.css`,
  `achievements.css`.
- Soporte de gamepad: `GamepadNavigation.tsx`, `gamepad-navigation.ts`,
  `gamepad-interaction.ts`, selección y navegación por grids.
- Teclado táctil/Steam: `touch-keyboard.ts`, `SteamKeyboard` en main.
- Tooltips propios (no nativos) para evitar popups gigantes en Gaming Mode.

### 4.4 Overlay / Xbox Guide

Dos piezas:

1. **Renderer del overlay**: `overlay.html` + `src/renderer/guide-main.tsx`.
   - Monta `XboxGameGuide`, `XboxSocial`, `XboxOverlayChat`, `TooltipLayer`.
   - Usa `guideApi`/`guideRpc` contra un servidor HTTP local.
2. **Host nativo**: `assets/overlay/xbox_guide.py`.
   - Python 3 + PyGObject + GTK 3 + WebKitGTK 4.1.
   - Opcional: `GtkLayerShell` para layer surface en Wayland.
   - `assets/overlay/game_monitor.py` localiza la ventana del juego.
   - El main lo lanza con `python3 -B`; se comunican por stdin/stdout con eventos
     JSON de ciclo de vida (`show`, `hide`, `quit`).

Transporte del overlay (`src/main/xbox-guide-server.ts`):
- Servidor HTTP en `127.0.0.1`, puerto efímero.
- Token bearer de 32 bytes; comparación `timingSafeEqual`.
- Rutas: `/overlay.html`, `/assets/<archivo>`, `/rpc` (POST JSON), `/events` (SSE).
- Límites: body 16 KiB, 16 peticiones en vuelo, 8 clientes SSE, timeout 15 s.
- Valida `Host`, `Origin`, `Authorization` y que la cuenta vinculada no cambie.
- CSP estricta en las respuestas estáticas.
- Eventos SSE: `auth`, `party`, `voice`, `invites`, `profile`, `overlay`,
  `runtimeInvites`, `visibility`, `language`.

### 4.5 Reglas de aislamiento

- Main window: `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`.
- Preload no expone `ipcRenderer` ni `require`.
- `setWindowOpenHandler` deniega ventanas y abre solo `https://` en el navegador
  externo mediante `shell.openExternal`.
- `will-navigate`/`will-redirect` bloqueados en ventanas nativas.
- CSP del launcher (en `index.html`):
  - `default-src 'self'`
  - `img-src` limitado a orígenes Microsoft/Xbox
  - `script-src 'self'`
  - `connect-src 'self'` + dev server local
- CSP del overlay aún más restrictiva (`frame-ancestors 'none'`, `object-src 'none'`,
  `media-src 'none'`, etc.).
- Ventanas de chat: partición `xbox-chat-local`, sin permisos, navegación bloqueada,
  máximo 8 ventanas.
- Ventana de login: partición efímera sin persistencia, permisos denegados,
  descargas bloqueadas, User-Agent de Windows/Edge.

---

## 5. Arranque y ciclo de vida

Secuencia real en `src/main/index.ts`:

1. **Antes de `app.whenReady()`**
   - `shortcutArguments(process.argv.slice(1))` parsea `--game-id` / `--profile`.
   - `preserveLauncherIdentity(app, profile)` fuerza `userData` a
     `<appData>/xodus-nexus` (identidad legacy estable) y desktop name.
   - En Linux, `adoptLauncherFonts()` recupera la configuración Fontconfig privada
     generada por el wrapper del AppImage.
   - Detecta si el proceso fue lanzado por Steam
     (`captureSteamLaunchEnvironment`).
   - `app.requestSingleInstanceLock()` con datos de shortcut/Steam.
   - Si no es instancia primaria y hay handoff Steam, arranca un proceso secundario
     ligero; si no, `app.quit()`.
   - `second-instance` reenvía la petición de lanzamiento.

2. **`app.whenReady()`**
   - Restaura estado (`StateStore.load()`).
   - Configura bandeja (`LauncherTray`) según `closeToTray`.
   - Inicializa subsistemas sociales: `XboxParty`, `XboxInvites`,
     `XboxVoiceHost`, `XboxChatReads`, `XboxChatWindows`.
   - `DownloadCleanup`, `AccountProfile`, `LicenseProfile`, `LauncherUpdater`.
   - `GameShortcuts` (desktop + applications).
   - En modo demo (`XODUS_DEMO=1`) registra IPC sintético y crea ventana.
   - En modo real:
     - Inspecciona la biblioteca al inicio (`inspectStartupLibrary`).
     - Crea `RuntimeManager` y `BackendManager`.
     - `backend.refresh()` y `runtime.refresh()`.
     - `ComponentUpdates`.
     - `ConnectivityMonitor`.
     - Backend de primer arranque (`prepareFirstRunBackend`).
     - Chequeo opcional del runtime Nexus.
     - `syncManagedWinePath()`.
     - Enriquecimiento de carátulas.
     - Chequeo de actualización del launcher.
     - Registro de IPC.
     - Servidor/guide del overlay y atajo global.
     - Si hay `gameId` de shortcut: prepara wallet, refresca cuenta y lanza.
     - Si no: muestra ventana y refresca cuenta en segundo plano.

3. **Cierre**
   - `before-quit` intercepta y hace cleanup asíncrono:
     - Detiene partys/voice/chat.
     - Cancela login y wallet.
     - Persiste cola como pausada.
     - Envía SIGINT a descargas.
     - Detiene juegos (SIGTERM/SIGINT y luego force-stop con timeout de 8 s).
     - Detiene `xodus-service`.
     - Flushea diagnósticos.
     - `app.quit()`.

### Modos especiales

| Modo | Activación | Comportamiento |
|---|---|---|
| Demo | `XODUS_DEMO=1` | Snapshot sintético, sin backend/runtime/cuenta real. Store sigue usando catálogo público real. |
| Demo tour | `XODUS_DEMO_TOUR=1` | Navegación automática para capturas. |
| Demo capture | `XODUS_DEMO_CAPTURE_DIR` | Requiere demo; captura PNG de Home/Library/Store/Downloads/Settings. |
| Steam shortcut | argv / segunda instancia | Lanza un juego concreto sin abrir UI, o abre la UI si no hay `gameId`. |
| Gaming Mode | `XDG_CURRENT_DESKTOP` contiene `gamescope` | Ventana fullscreen, sin menú, sin diálogos nativos. |
| Smoke screenshot | `XODUS_NEXUS_SMOKE_SCREENSHOT` | Renderiza, captura y sale. |
| Smoke store | `XODUS_NEXUS_SMOKE_STORE*` | Abre Store y opcionalmente busca. |

---

## 6. Contrato IPC

### 6.1 API expuesta

`window.launcher` implementa `LauncherApi` (ver `src/shared/types.ts`), que hereda de
`XboxVoiceApi`, `XboxVoiceControlApi`, `XboxVoiceHostApi` y añade todo lo demás.

Convención:
- Peticiones: `ipcRenderer.invoke('<canal>', ...args)`.
- Eventos push: `ipcRenderer.on('<canal>', listener)` y retorno de unsubscribe.

### 6.2 Eventos push (main → renderer)

| Canal | Contenido |
|---|---|
| `snapshot` | `AppSnapshot` completo |
| `operation-log` | `{ scope, line }` |
| `launcher-page` | `home \| library \| store \| settings` |
| `open-friends` | sin payload |
| `keyring-state` | `KeyringStatus` |
| `xbox-chat-reads` | `XboxChatReadState` |
| `xbox-desktop-profile` | `XboxProfileRequest \| undefined` |
| `xbox-invites` | `XboxInvite[]` |
| `xbox-party-state` | `XboxPartyState` |
| `xbox-voice-state` | `XboxVoiceState` |
| `xbox-voice-owner-command` | `{ id, command }` |
| `nexus-auth:notify` (interno) | payload del puente de login |
| SSE del overlay | ver §4.4 |

### 6.3 Canales `ipcMain.handle` (115)

**Snapshot y settings**
`get-snapshot`, `update-settings`, `choose-directory`, `choose-file`, `open-path`.

**Backend**
`backend-refresh`, `backend-check-update`, `backend-update`, `backend-import`,
`component-updates-status`, `component-updates-plan`, `component-updates-apply`,
`component-updates-retry`.

**Runtime**
`runtime-refresh`, `runtime-families`, `runtime-check-update`,
`runtime-check-nexus`, `runtime-install`, `runtime-install-nexus`,
`runtime-rollback-preview`, `runtime-family-check`, `runtime-family-install`,
`runtime-family-import`.

**Launcher update**
`check-launcher-update`, `install-launcher-update`, `restart-launcher`,
`rollback-launcher-update`.

**Cuenta / keyring**
`account-refresh`, `login`, `logout`, `use-account`, `forget-account`,
`keyring-check`, `keyring-start`, `keyring-create`.

**Offline**
`offline-permissions`, `set-offline-permissions`.

**Catálogo / Store / biblioteca**
`catalog-search`, `catalog-featured`, `catalog-browse`, `catalog-recent-gamepass`,
`store-access`, `account-library`, `game-details`, `game-activity`,
`game-achievements`.

**Instalación / descargas**
`start-install`, `install-plan`, `game-content`, `install-game-content`,
`update-installed-game`, `download-cancel-options`, `cancel-download`,
`pause-download`, `resume-download`, `remove-download`,
`clear-finished-downloads`, `import-game`, `stop-game-update-check`,
`check-game-updates`.

**Juego**
`game-locales`, `update-game`, `remove-game`, `game-runtime-readiness`,
`game-launch-options`, `launch-game`, `cancel-game`, `create-game-shortcut`,
`install-game-vc-runtime`, `add-to-steam`.

**Diagnóstico**
`read-diagnostic-log`, `copy-diagnostic-log`, `reveal-diagnostic-log`,
`read-backend-diagnostic-log`, `create-diagnostic-report`,
`save-diagnostic-report`.

**Social básico (legacy)**
`xbox-friends`, `xbox-conversation`, `xbox-send-message`,
`xbox-social-close`.

**Social nativo**
`xbox-social-friends`, `xbox-social-inbox`, `xbox-social-conversation`,
`xbox-social-send`, `xbox-social-people`, `xbox-social-relationship`,
`xbox-social-relationship-change`, `xbox-player-profile`,
`xbox-player-details`, `xbox-player-games`.

**Chat / perfil / invitaciones**
`pop-out-xbox-chat`, `close-xbox-chat`, `xbox-chat-reads`,
`xbox-chat-viewed`, `open-xbox-player-profile`, `xbox-desktop-profile`,
`xbox-game-invite-availability`, `xbox-game-invite-send`,
`game-invite-choose`, `game-invite-cancel`, `game-invite-accept`,
`game-invite-friend`.

**Party / voz**
`xbox-party-state`, `xbox-party-start`, `xbox-party-active`,
`xbox-party-leave-existing`, `xbox-party-connected`, `xbox-party-leave`,
`xbox-party-invite`, `xbox-party-voice-policy`, `xbox-party-microphone`,
`xbox-party-accept`, `xbox-invites`.

**UI nativa**
`show-touch-keyboard`, `xbox-overlay-recording`.

> El listado completo se puede regenerar con:
> `grep -oE "ipcMain\.handle\('[^']+'" src/main/index.ts | sort -u`

### 6.4 Validación de entrada

- Cada handler valida tipos, longitud, IDs (`/^[1-9][0-9]{0,19}$/` para XUID,
  `/^[A-Z0-9]{12}$/` para Product ID, SHA-256/512 hex, etc.).
- Nunca se aceptan rutas arbitrarias del renderer para operaciones destructivas.
- Los IDs de operación se generan en el main (`randomUUID` o `game-<id>`).
- Las escrituras se serializan y se comparan contra un contexto capturado
  (cuenta + backend + market) después de cada `await`.

---

## 7. Modelo de datos y persistencia

### 7.1 Rutas

| Ruta | Contenido |
|---|---|
| `<appData>/xodus-nexus` | `userData` forzado: estado, backends, runtimes, perfiles, diagnósticos |
| `userData/launcher-state.json` | `PersistedState`: games, downloads, settings, migración |
| `userData/window-state.json` | Posición/tamaño/maximizado de la ventana |
| `userData/xodus-backends/` | Backends gestionados |
| `userData/xodus-backends/current.json` | Puntero al backend activo |
| `userData/xodus-backends/releases/<pkg>-<sha512-prefix>/` | Backend instalado |
| `userData/service-sessions/` | Directorios privados con socket de `xodus-service` |
| `userData/launcher-update.json` | Journal de autoactualización |
| `userData/backend-diagnostics/backend.log` | Log de diagnóstico del backend (rotado, 256 KiB) |
| `~/.local/share/xodus-nexus/runtimes/` | `runtimeRoot` por defecto |
| `runtimeRoot/current.json` | Runtime legacy global |
| `runtimeRoot/variants/<family>/current.json` | Recibo de familia gestionada |
| `runtimeRoot/variants/<family>/releases/<buildId>/` | Payload verificado |
| `runtimeRoot/variants/<family>/receipts/<buildId>.json` | Recibos retenidos para rollback |
| `runtimeRoot/variants/<family>/provenance/*.json` | Procedencia de release/canal |
| `~/Games/Xodus Nexus` | `installRoot` por defecto |
| `~/Games/Xodus Nexus/<gameId>/` | Instalación de juego |
| `<dataRoot>/compatdata/<gameId>/` | Prefijo canónico por juego |
| `<dataRoot>/prefixes/<gameId>/` | Raíz Wine plana canónica |
| `<dataRoot>/runtime-prefixes/<family>/prefixes/<gameId>/` | Prefijo family-wide legacy/experimental |
| `<dataRoot>/runtime-prefixes/<family>/<buildId>/<gameId>/` | Prefijo build-specific |
| `<dataRoot>/logs/<gameId>-latest.log` | Log de lanzamiento (máx. 250 líneas en UI) |
| `<dataRoot>/prerequisites/` | VC++ redist descargado y verificado |
| `<dataRoot>/launch-wrappers/game-tools-*` | Wrappers temporales de launch tools |
| `<dataRoot>/shader-cache/...` | Cachés Mesa/NVIDIA/VKD3D por prefijo |

`dataRoot` se define como `path.dirname(store.settings.runtimeRoot)`.

### 7.2 `PersistedState`

```ts
interface PersistedState {
  games: Game[];
  downloads: DownloadTask[];
  settings: Settings;
  runtimeFamilyMigration?: number; // marcador one-time de 0.5
}
```

- Escritura atómica: archivo temporal `<file>.tmp` con modo `0o600` + `rename`.
- Cola `this.writes` para serializar.
- Al cargar:
  - Descarta campos obsoletos `launchSupport`/`launchBlockReason`.
  - Convierte descargas `running|paused|queued` a `paused` con fase de reanudación.
  - Sanea límites de descarga y shader cache.
  - Normaliza idioma de interfaz y overlay.
  - Filtra la clave obsoleta `separateGameProcess`.
  - Migra una vez la elección global CachyOS legacy a `nexus-cachyos` si existe
    un puntero legacy verificado.

### 7.3 `Settings`

```ts
interface Settings {
  closeToTray?: boolean;
  multiAccountEnabled?: boolean;
  interfaceLanguage?: string;      // 'system' o locale canónico
  installRoot: string;
  market: string;                  // 'neutral' o código de mercado
  parallelDownloads: number;       // default 4
  downloadLimitMiB?: number;       // 0 = ilimitado
  shaderCacheLimitGiB?: number;    // default 4
  winePath: string;
  externalXodusRoot: string;
  runtimeRoot: string;
  verboseLogs: boolean;
  overlayEnabled?: boolean;        // default false
  overlayShortcut?: string;        // default 'Super+G'
  overlaySide?: 'left' | 'right';  // default 'left'
  firstRunCompleted?: boolean;
}
```

Defaults relevantes:
- `installRoot = ~/Games/Xodus Nexus`
- `market = 'neutral'`
- `parallelDownloads = 4`
- `downloadLimitMiB = 0`
- `shaderCacheLimitGiB = 4`
- `runtimeRoot = ~/.local/share/xodus-nexus/runtimes`
- `interfaceLanguage = 'system'`

### 7.4 `Game`

Campos principales:
- Identidad: `id` (SHA-256 de la ruta canónica, primeros 16 hex), `title`, `path`.
- Store: `storeId`, `offerProductId`, `publisher`, `installedVersion`, `packageName`,
  `licenseAccount`.
- Ejecución: `executable`, `launchArgs`, `launchTools`, `locale`, `antiCheat`,
  `vcRedistEncrypted`.
- Runtime: `runtime: 'default' | 'nexus' | 'nexus-cachyos'`,
  `runtimeSeparatePrefix`, `runtimeBuild`, `runtimePrefixes`,
  `runtimePrefixIdentity`.
- Presentación: `coverDataUrl`, `coverUrl`, `heroUrl`.
- Instalación: `installState: 'ready' | 'incomplete' | 'imported'`, `installMessage`,
  `updateIncomplete`, `addedAt`, `installedAt`.
- `winePath` es legacy y se ignora para lanzar.

Detección (`inspectGameDirectory`):
- Requiere `MicrosoftGame.config` o `appxmanifest.xml` (case-insensitive).
- Título: `ShellVisuals/@DefaultDisplayName`, luego `appx/DisplayName`, luego basename.
- Ejecutable: primer `Executable` no-dev de `MicrosoftGame.config`, luego
  `Application/@Executable` de AppX.
- `StoreId`, `PublisherDisplayName`, `Identity/@Version`, `Identity/@Name`.
- Estado:
  - `.xodus-streaming.msixvc` presente + exe válido → `ready`.
  - `.xodus-streaming-tmp.msixvc` presente sin final → `incomplete`.
  - sin contenedor final → `imported`.
  - marcador `.nexus-update-incomplete-v1` → `incomplete` + mensaje de reanudación.
- VC++ encriptado: dependencia `VC14` + `Engine/Extras/Redist/en-us/vc_redist.x64.exe`
  sin cabecera `MZ`.
- Anti-Cheat: lee `EasyAntiCheat/Settings.json` o `EasyAntiCheat_EOS/Settings.json`,
  detecta ejecutable y si está encriptado (sin `MZ`).
- Carátula: `Square480x480Logo` / `Square150x150Logo` / `Square44x44Logo` como data URL
  si < 3 MB.

### 7.5 `DownloadTask`

```ts
interface DownloadTask {
  source?: 'store';
  id: string;
  kind?: 'install' | 'update' | 'content';
  gameId?: string;
  title: string;
  productId: string;
  selectedContentId?: string;
  selectionMarket?: string;
  destination: string;
  status: 'queued' | 'running' | 'paused' | 'complete' | 'failed' | 'cancelled';
  canPause?: boolean;
  controlPending?: boolean;
  cancelling?: boolean;
  progress: number | null;
  downloadedBytes?: number;
  networkBytes?: number;
  reusedBytes?: number;
  totalBytes?: number;
  transferRate?: string;
  coverUrl?: string;
  phase: string;
  log: string[];
  startedAt: string;
  finishedAt?: string;
  exitCode?: number;
  error?: string;
}
```

- `networkBytes` y `reusedBytes` son contadores separados (reutilización local vs red).
- `progress` mide archivos reconstruidos, no solo bytes de red.
- `log` se recorta a 300 líneas.
- Se conservan las últimas 30 tareas terminales; las activas siempre.

### 7.6 `AppSnapshot`

Agrupa: `backend`, `runtime`, `connectivity`, `games`, `downloads`, `settings`,
`auth`, `launcherUpdate`, `componentUpdates`, `gameOperation`, `gameUpdates`,
`downloadProgressSupported`, `overlayShortcut`, `social`.

`emitSnapshot()`:
- Sincroniza backend social.
- Cancela debounce pendiente.
- Envía `snapshot` a main window y ventanas de chat.
- `scheduleSnapshot()` hace debounce de 250 ms.

---

## 8. Backend Nexus

### 8.1 Contrato y descubrimiento de capacidades

El launcher no conoce comandos por versión: ejecuta:

```sh
xodus-cli --help
```

y parsea líneas de comando (`parseBackendHelp`). Capacidades derivadas:
`account`, `profile`, `gameActivity`, `achievements`, `library`, `nativeSocial`,
`login`, `externalAuth`, `logout`, `download`, `streaming`, `run`, `offlinePc`,
`version`.

Luego sondea subcomandos:
- `streaming --help`:
  - `--progress-json` → `streamingProgressJson`
  - `--control-stdin` → `streamingControls`
  - `--download-limit-kib` → `streamingBandwidthLimit`
  - `Nexus capabilities: update-recovery-v1` → `streamingUpdateRecovery`
  - `resolve-package` + `--selected-content-id` → `packageSelection`
  - `resolve-package --help` + `--include-dlc` → `contentPackageSelection`
- `run --help` y `offline-pc --help`:
  - `--license-cache` en ambos → `licenseCache`
  - `--offline` en `run` → `offlineLaunch`
- `login --help`:
  - `--player` → `playerAccount`
- `profile --help`:
  - `--license` → `licenseProfile`
- `saved-accounts --help`:
  - `--enable` → `savedAccounts`

Debe existir al menos `login` y `streaming` para considerar válido el binario.

### 8.2 Fuentes de backend

1. **Managed** (`userData/xodus-backends/current.json`).
2. **External** (`<externalXodusRoot>/target/release/xodus-cli`, build de desarrollo).
3. Ninguno → estado no disponible.

Orden: managed primero; si falla validación, external; si no, `source: 'none'`.

### 8.3 Lock de fuente

`assets/backend-source.lock.json` (schema 2):

```json
{
  "repository": "https://github.com/domsvoboda/nexus-backend.git",
  "commit": "df17d8cc5787e13f9b849c6f6b9ee5f7ec848f7c",
  "version": "0.2.15",
  "minimumVersion": "0.2.14",
  "rust": "1.99.0",
  "cargoLockSha256": "…",
  "buildConfigSha256": "…",
  "compatibility": "linux-run-v25"
}
```

- `compatibility` es el contrato de lanzamiento (`LINUX_RUN_PATCH`).
- `minimumVersion` puede ser menor que la versión de fuente.
- El backend debe implementar `--materialize-chain` en `run --help`.

### 8.4 Release discovery

Repositorios, en orden:
1. `domsvoboda/nexus-backend`
2. `domsvoboda/xodus-nexus` (legacy)
3. `domsvoboda/nexus-launcher` (legacy renombrado, solo assets antiguos)

API:
```
GET https://api.github.com/repos/<repo>/releases?per_page=100
```

Filtros:
- No draft, no prerelease.
- Tag `backend-vX.Y.Z`.
- Versión ≥ `minimumVersion`.
- Debe tener los 5 assets para la arquitectura actual:
  - `xodus-nexus-backend-<ver>-linux-<suffix>.tar.xz`
  - `.manifest.json`
  - `.sha512sum`
  - `-source.tar.xz`
  - `-source.sha512sum`
- URLs deben ser exactamente `https://github.com/<repo>/releases/download/<tag>/<name>`.

Sufijos: `x86_64`, `aarch64`.

### 8.5 Manifest del backend

```ts
interface BackendPackageManifest {
  schema: 1 | 2;
  sourceRepository?: string;      // schema 2 exige el fork
  version: string;                // X.Y.Z
  commit: string;                 // 40 hex
  recipeSha256: string;           // 64 hex
  compatibility: string;
  platform: 'linux';
  arch: 'x64' | 'arm64';
  archive: string;                // <package>.tar.xz
  archiveSha512: string;          // 128 hex
  files: Record<string, string>;  // LICENSE, xodus-cli, xodus-service → sha256
  authUi: 'electron';
}
```

Validaciones:
- `files` debe tener exactamente `LICENSE`, `xodus-cli`, `xodus-service`.
- `authUi === 'electron'`.
- `archive` debe coincidir con el nombre canónico.
- schema 1 solo se acepta desde repos legacy.

### 8.6 Instalación del backend

Pasos (`installBackend`):
1. Verificar plataforma Linux y arquitectura soportada.
2. `assertIdle()`.
3. Descargar archivo con timeout de 300 s y límite de **256 MiB**.
4. SHA-512 en streaming comparado con `archiveSha512`.
5. `tar -tJf` + `tar -tvJf`; validar exactamente:
   - `<pkg>/`
   - `<pkg>/xodus-cli`
   - `<pkg>/xodus-service`
   - `<pkg>/LICENSE`
   - tamaños ≤ 256 MiB.
6. Extraer con `--no-same-owner --no-same-permissions`.
7. Verificar SHA-256 de cada archivo del manifest.
8. Verificar cabecera ELF64 Linux de `xodus-cli` y `xodus-service`.
9. `chmod 0755` y `access(X_OK)`.
10. Ejecutar `xodus-cli --help` y validar capacidades mínimas:
    `account`, `run`, `streaming`, `login`, `logout`, `download`, `externalAuth`,
    `packageSelection`; además `run --help` debe incluir `--materialize-chain`.
11. Mover a `releases/<pkg>-<sha512[0:16]>` de forma atómica.
12. Escribir `metadata.json`.
13. Publicar `current.json` con `rename` atómico.
14. Revalidar el binario activo.

Estados de error fijos para diagnóstico:
`update-blocked`, `update-manifest`, `update-storage`, `update-download-http`,
`update-download-limit`, `update-checksum`, `update-archive`, `update-extract`,
`update-file-mismatch`, `update-binary`, `update-permission`, `update-validate`,
`update-activate`, `update-cleanup`, `update-platform`, `update-stale`,
`update-discovery`, `update-commit`, `update-confirm`, `update-notify`.

### 8.7 Puntero `current.json`

```ts
interface ManagedPointer {
  commit: string;
  binaryPath: string;
  builtAt: string;
  linuxRunPatch?: string;
  recipeSha256?: string;
  version?: string;
  delivery?: 'release' | 'local';
  localBuild?: true;
  diagnosticOnly?: true;
  promotable?: false;
}
```

- `current.json` es el límite de commit, no una garantía de durabilidad.
- La actualización tiene `committed` para distinguir fallo antes/después de publicar.

### 8.8 Backend local

`backend-import` acepta un directorio absoluto con:
- Un manifest `xodus-nexus-backend-<ver>-linux-<arch>.manifest.json`.
- El `.tar.xz`, `.sha512sum`, `-source.tar.xz` y `-source.sha512sum`.
- Debe coincidir exactamente con `backendLock.version`, `recipeSha256` y
  `compatibility`.
- Se copia a un snapshot privado, se verifican SHA-512 y se instala por el mismo
  pipeline. `delivery: 'local'`, tag `local-<version>`.

### 8.9 `xodus-service`

- Se lanza desde el mismo directorio que `xodus-cli`.
- Socket UNIX `xodus.sock` en un directorio privado modo `0700`.
- Límite AF_UNIX: **107 bytes** de pathname UTF-8.
- Si el perfil es demasiado largo, fallback a `XDG_RUNTIME_DIR` o `os.tmpdir()`
  (deben ser privados o sticky y del usuario/root).
- Espera hasta 90 s a que el socket acepte conexiones.
- Crea un **bridge TCP loopback** autenticado con una clave aleatoria de 32 bytes
  representada en 64 caracteres hex:
  - El cliente debe enviar primero la clave exacta.
  - Luego se hace pipe bidireccional al socket UNIX.
  - Timeout inicial 10 s.
- El bridge se expone al juego como `XODUS_BRIDGE_PORT` + `XODUS_BRIDGE_KEY`.
- `XODUS_SOCKET` apunta al socket.
- Stderr se parsea con `CredentialErrorReader` para códigos
  `NEXUS_CREDENTIAL_ERROR_V1`.
- Stop: SIGINT, espera 4 s, SIGTERM; elimina el directorio de sesión.

### 8.10 Protocolo de descarga estructurada

Activación:
```sh
xodus-cli streaming <productId> <destination> \
  --parallel <N> --market <M> \
  [--selected-content-id <UUID>] \
  --progress-json --control-stdin \
  [--download-limit-kib <N>]
```

Progreso: líneas con prefijo `NEXUS_PROGRESS ` + JSON:

```json
{
  "schema": 1,
  "sequence": 12,
  "event": "progress",
  "phase": "...",
  "completedBytes": 123,
  "totalBytes": 456,
  "bytesPerSecond": 789,
  "paused": false,
  "canPause": true
}
```

- `sequence` monotónica.
- `totalBytes` puede ser `null`.
- Actualizaciones de progreso se throttlean; cambios de fase/control/terminal son
  inmediatos.
- El proceso debe salir con código 0 **y** emitir un registro terminal `complete`
  para marcar la instalación como completa.

Control por stdin (una línea JSON):
```json
{"schema":1,"command":"pause"}
{"schema":1,"command":"resume"}
{"schema":1,"command":"set-download-limit","kibPerSecond":1024}
```

- Pause solo durante transferencia de archivos del juego, no metadata/finalización.
- Resume usa Range validados y no reinicia el proceso.
- ACK esperado en 10 s; si no, se rechaza la operación.

Checkpoints:
- `.nexus-streaming-v1.jsonl` en el destino.
- Journal append-only, compactado atómicamente al reabrir.
- Identidad: datos firmados XVD/header + layout exacto.
- Offsets completados + SHA-256 de frontera.
- Sync tras datos, en pausa/complete y como máximo cada 32 MiB.
- Lock exclusivo de carpeta.
- Nunca guarda URLs/CDN ni credenciales.
- Un paquete cambiado, archivo faltante/truncado o frontera no coincidente no se
  reanuda desde offset no verificado.

Actualizaciones incrementales:
- Staging `.nexus-update-v1` dentro de la carpeta del juego.
- Barrera `.nexus-update-incomplete-v1` antes del primer reemplazo.
- Un update cancelado/fallido mantiene la barrera; el launcher y `run` se niegan
  a iniciar hasta "Resume update".
- Reutilización de páginas locales: re-encripta en memoria con la clave licenciada
  y parámetros XTS nuevos, compara SHA-256 truncado.
- No implementa XSP delta de Microsoft.
- Contadores separados de reutilización local y red.

### 8.11 Diagnósticos del backend

- `backend-diagnostics/backend.log` en `userData`.
- Rotación: 1 backup, 256 KiB por archivo.
- Registra operaciones y etapas fijas, nunca mensajes, rutas, URLs, tokens,
  cuentas ni salida hija.
- Operaciones: `update`, `component-update`, `service`, `login`, `keyring`,
  `offline-pc`, etc.
- Códigos de credencial en stderr:
  `keyring-unavailable`, `keyring-invalid-data`, `keyring-write-verification`,
  `keyring-missing-data`, `device-authentication`, `credential-io`.

### 8.12 Credenciales

- Writes persistentes requieren read-back exacto.
- Envelope ASCII versionado `XODUS_KEYRING_BASE64_V1:` para preservar bytes a
  través de serialización del keyring.
- Base64 **no es cifrado**.
- Registros antiguos siguen legibles sin migración automática.
- Logout borra ambos layouts.
- Un keyring con contraseña se recomienda para seguridad en reposo.

---

## 9. Runtime

### 9.1 Dos sistemas coexistentes

1. **Runtime legacy global** (`runtimeRoot/current.json`):
   - Snapshot de `xodus-gaming/Proton` rama `xodus/bleeding-edge`.
   - Se descubre vía `git ls-remote` + GitHub Actions (`gh`), artefacto
     `*-x86_64.tar.xz` + `.sha512sum`.
   - Requiere `gh` autenticado, `tar`, `sha512sum`.
   - También puede instalar un runtime Nexus prebuilt desde releases del launcher.
   - Es fallback de migración si no hay familia gestionada.
2. **Familias gestionadas** (preferido):
   - `nexus` (label **Standard**)
   - `nexus-cachyos` (label **CachyOS**)
   - Selección por juego: `'default' | 'nexus' | 'nexus-cachyos'`.
   - `'default'` = Standard para un juego no configurado.
   - CachyOS nunca es default.

### 9.2 Estructura de familia

```
runtimeRoot/
└── variants/<family>/
    ├── current.json
    ├── receipts/<buildId>.json
    ├── provenance/<buildId>.<candidateSha256>.json
    └── releases/<buildId>/
        ├── nexus-family.json
        ├── XODUS_NEXUS_PATCH.json
        ├── proton
        ├── files/
        │   ├── bin/wine
        │   ├── bin/wineserver
        │   ├── bin/wine.nexus-original
        │   ├── lib/wine/<arch>-windows/xgameruntime.dll
        │   ├── lib/wine/<arch>-windows/winhttp.dll
        │   ├── lib/wine/<arch>-windows/libnghttp2.dll
        │   └── share/default_pfx/...
        └── ...
```

`current.json` (recibo):
```json
{
  "schema": 1,
  "family": "nexus",
  "sourceRepository": "domsvoboda/nexus-runtime",
  "sourceCommit": "<40 hex>",
  "buildId": "<64 hex>",
  "manifestSha256": "<64 hex>",
  "candidateSha256": "<64 hex opcional>"
}
```

`nexus-family.json`:
```json
{
  "schema": 1,
  "family": "nexus",
  "sourceRepository": "...",
  "sourceCommit": "...",
  "buildId": "...",
  "arch": "x64",
  "prefixSchema": 1,
  "sourceLockSha256": "<64 hex>",
  "files": { "ruta/relativa": "<sha256>" },
  "symlinks": { "ruta": "destino relativo" }
}
```

### 9.3 Reglas de verificación

- `sourceRepository` fijo por familia.
- `buildId`, `manifestSha256`, `sourceCommit` con formato exacto.
- Payload debe estar dentro de `runtimeRoot`, sin symlinks que escapen.
- Inventario completo: todos los archivos regulares excepto `nexus-family.json`.
- `XODUS_NEXUS_PATCH.json` forma parte del inventario hasheado.
- `sourceGraph.proton === sourceCommit` y `sourceLockSha256` coincide con el manifest.
- Componentes obligatorios:
  - `proton`
  - `files/bin/wine`
  - `files/bin/wineserver`
  - `files/bin/wine.nexus-original`
  - `XODUS_NEXUS_PATCH.json`
  - `files/share/xodus-nexus/compat/PlayFabGameSave.dll`
  - `.../gaming-services-version.exe`
  - `.../package-registration.exe`
  - `xgameruntime.dll`, `winhttp.dll`, `libnghttp2.dll` para cada directorio de
    arquitectura requerido.
- Directorios de módulos:
  - x64: `x86_64`, `i386`
  - arm64: `aarch64`, `x86_64`, `i386`
- Única excepción de symlink absoluto:
  `files/share/default_pfx/dosdevices/z:` → `/`
  (o `default_pfx_arm64` en ARM64).
- ARM64:
  - Solo familia Standard.
  - `arch: arm64`.
  - `binDirectory: bin-arm64`, `defaultPrefix: default_pfx_arm64`.
  - Entradas `wine`, `wineserver`, `wine.nexus-original` deben ser ELF64
    little-endian `e_machine=183`.
  - `componentsByArch['aarch64-windows']` obligatorio.
- Checksums SHA-256 de todo el payload.
- Caché en memoria de hasta 8 entradas con fingerprint de identidad
  (dev, inode, mode, nlink, size, mtime, ctime) + inventario completo.
- Verificación completa en primera resolución o invalidación.
- Cache hit no rehashea contenido, pero revalida identidad e inventario.
- Requests concurrentes se coalescen.
- Un cambio durante la verificación invalida y falla.

### 9.4 Releases gestionadas

- API `releases?per_page=30` del repo de la familia.
- Tags `runtime-*` o `runtime-cachyos-*`.
- Debe existir `candidate.json`.
- Canales: `stable` / `prerelease`.
- `allowPrerelease` configurable.
- `requiresLauncherVersion` y `requiresBackendVersion`.
- Gates nativos publicados: 12 x64, 16 ARM64.
- Se elige la release más reciente publicada de la arquitectura correcta.
- No hay downgrade silencioso: candidato malformado falla.
- Redirects de descarga solo a
  `release-assets.githubusercontent.com` u `objects.githubusercontent.com`,
  HTTPS, sin credenciales/puerto.
- Límite de metadata 2 MiB; timeout 600 s.
- Instalación verifica candidate, archive, checksums SHA-512, payload completo y
  manifest antes de publicar `current.json`.
- Instaladores deben llamar `retainRuntimeFamilyBuild` **antes** de reemplazar
  `current` para rollback.

### 9.5 Prefijos

Selección de prefijo por juego:
- `Game.runtimePrefixIdentity` es la identidad durable, capturada del estado
  persistido antes de cambiar de familia.
- Layouts:
  - `game`: `compatdata/<gameId>` + `prefixes/<gameId>` (default pre-0.5).
  - `family`: `runtime-prefixes/<family>/prefixes/<gameId>`.
  - `build`: `runtime-prefixes/<family>/<buildId>/<gameId>`.
- Cambiar de familia o build **no** migra, copia, resetea ni fusiona prefijos.
- Prefijos o bindings symlinkeados se rechazan en layouts experimentales y en el
  canónico con runtime gestionado.
- Binding desconocido/parcial/mismatched falla cerrado.
- Una sesión activa conserva runner y wineserver; cambios posteriores no la
  redirigen.

### 9.6 Proton runner

`prepareProtonRunner(winePath, compatibilityDataPath, steamRoot, shaderCacheLimitGiB, options)`:

1. Deriva layout (`layoutOfWine`) y `protonRoot`.
2. Exige `proton` ejecutable y `default_pfx` legible.
3. `prepareManagedPrefix` (permisos de directorios).
4. Crea `steamRoot` (`~/.steam/root`).
5. Repara symlinks del prefijo hacia el runtime.
6. Verifica DLLs requeridas: `libvkd3d-utils-1.dll`, `dxgi.dll`, `d3d12.dll`.
7. Si faltan, inicializa el prefijo con:
   ```sh
   proton run cmd /c exit
   ```
   con `STEAM_COMPAT_DATA_PATH`, `STEAM_COMPAT_CLIENT_INSTALL_PATH`,
   `SteamAppId=0`, `SteamGameId=0`, `UMU_ID=xodus-nexus`, `UMU_USE_STEAM=0`,
   `PYTHONDONTWRITEBYTECODE=1`.
8. Lee `XODUS_NEXUS_PATCH.json` para features:
   `wine-host-libraries-v1`, `wine-winhttp-http2-v1`, `winrt-json-v1`,
   `hlsl-state-keywords-v1`, `appstate-registration-v1`, `dxvk-constant-compare-v1`.
9. Valida y copia DLLs gestionadas al `system32` del prefijo:
   `libnghttp2.dll`, `windows.web.dll`, `libvkd3d-shader-1.dll`,
   `twinapi.appcore.dll`, DLLs DXVK.
10. Genera dos scripts en `compatibilityDataPath`:
    - `xodus-proton-wine`: invoca Wine directamente (operaciones internas/Stop).
    - `xodus-proton-game`: invoca `proton run "$@"` (Play).
11. Exporta entorno:
    - `WINEPREFIX`, `WINEARCH=win64`
    - `WINEDLLPATH`, `LD_LIBRARY_PATH`
    - `ESPEAK_DATA_PATH`
    - `GST_PLUGIN_SYSTEM_PATH_1_0`, `GST_PLUGIN_PATH_1_0=''`,
      `WINE_GST_REGISTRY_DIR`
    - `MEDIACONV_BLANK_VIDEO_FILE`, `MEDIACONV_BLANK_AUDIO_FILE`
    - `PATH`
    - `WINEDLLOVERRIDES` (`dxgi=n;d3d11=n;...`)
    - `VKD3D_SHADER_CACHE_PATH`, `__GL_SHADER_DISK_CACHE_PATH`,
      `__GL_SHADER_DISK_CACHE_SIZE`, `MESA_SHADER_CACHE_DIR`,
      `MESA_SHADER_CACHE_MAX_SIZE`
    - `PROTON_EAC_RUNTIME` / `PROTON_BATTLEYE_RUNTIME` si están instalados
    - `STEAM_COMPAT_DATA_PATH`, `STEAM_COMPAT_CLIENT_INSTALL_PATH`,
      `STEAM_COMPAT_SHADER_PATH`
    - `STEAM_COMPAT_INSTALL_PATH` / `STEAM_COMPAT_LIBRARY_PATHS` solo si son reales
    - `UMU_ID='xodus-nexus'`, `UMU_USE_STEAM='0'`
    - `PYTHONDONTWRITEBYTECODE='1'`
12. El script espera a `wineserver -w` para que el proceso viva hasta que terminen
    todos los procesos Wine del prefijo (incluidos launchers EAC).
13. Modo Stop: `--nexus-stop-prefix` → `wineserver -k`.
14. FEX integration para ARM64: `fexEnvironment` con `proton-fex-config.json` y
    `xgameruntime.dll` i386.

### 9.7 Shader cache

- Preferencia por juego/global: 0.25–1024 GiB en pasos de 0.25; default 4.
- Se aplica en el siguiente lanzamiento.
- Variables gestionadas solo si el usuario no las definió explícitamente.
- Cachés separadas por prefijo:
  - VKD3D: `shaderCaches.vkd3d`
  - NVIDIA: `shaderCaches.nvidia`
  - Mesa: `shaderCaches.mesa`
  - Steam/Proton: `shaderCaches.steamapp`
- `isShaderCacheOnlyPatch` permite guardar sin refrescar auth ni tocar juego activo.

### 9.8 VC++ runtime

- Versión fijada `VC_REDIST_VERSION`; descarga inmutable de Microsoft con hash
  embebido en la ruta CDN.
- Instala con:
  ```sh
  <installer> /install /quiet /norestart
  ```
  dentro del prefijo Proton.
- Verifica versión registrada tras instalar.
- Si el juego trae `vc_redist.x64.exe` encriptado, requiere Proton completo y
  VC++ ya actualizado.

### 9.9 Anti-Cheat

- `antiCheatEnvironment` limpia marcadores heredados por lanzamiento.
- Detecta EAC (`EasyAntiCheat`, `EasyAntiCheat_EOS`).
- Usa `PROTON_EAC_RUNTIME` y `PROTON_BATTLEYE_RUNTIME` de Steam solo si existen.
- No instala ni configura anticheat por sí mismo.

### 9.10 Idioma del juego

- `locale` en `Game` se valida contra locales instalados.
- `gameLocaleEnvironment` exporta `WINEUSERLOCALE` / `XODUS_PACKAGE_LOCALE` según
  corresponda.
- `syncPrefixUserLocale` actualiza el locale de usuario del prefijo.
- `syncUnrealCultureGameIni` escribe un bloque gestionado en
  `GameUserSettings.ini` para juegos Unreal, con marcador
  `; Xodus Nexus game language`.

### 9.11 Offline

- `ConnectivityMonitor` prueba TCP 443 a:
  - `login.live.com`
  - `xsts.auth.xboxlive.com`
- Timeout 3 s; refresco cada 30 s; fresco 10 s.
- Offline solo si no hay interfaz o **todos** los hosts fallan.
- `offline-pc` consulta/cambia el PC designado por Microsoft.
- Límite de cambios por año con `remainingToggles`, `maxToggles`, `periodDays`,
  `nextChangeAt`.
- `--license-cache <dir>` y `run --offline` requieren backend/runtime compatibles.
- `XODUS_FORCE_OFFLINE=1` indica al runtime que no espere timeouts.
- `XODUS_OFFLINE_IDENTITY` y `XODUS_ACCOUNT_HASH` vinculan identidad cacheada.
- Revocación borra licencias e identidades almacenadas.
- Un cambio de cuenta o designación revoca el acceso offline.

---

## 10. Instalación de juegos

### 10.1 Cola

`InstallQueue`:
- Un solo job activo.
- `hold()` permite reservar el slot (p. ej. mientras se prepara metadata).
- `settled(id)` espera a que termine una cancelación.
- `enqueue`, `cancel`, `stop`.
- Si falla la persistencia del fallo, la cola se detiene para no corromper estado.
- Al pausar, el proceso vivo conserva su slot hasta cleanup.

`assertActivityCompatible` impide solapar:
- descargas,
- lanzamientos,
- eliminaciones,
- actualizaciones,
- operaciones de backend/runtime/auth.

### 10.2 Inicio de instalación

`startInstall(request, updateGame?, resumed?)`:
1. Valida `productId` (12 alfanumérico), destino absoluto y cuenta.
2. Verifica acceso Store si `source === 'store'`.
3. Genera `id = randomUUID()`.
4. Crea `DownloadTask` con `kind` (`install|update|content`).
5. Persiste y enriquece carátula.
6. Captura identidad `cuenta:backend:market`.
7. Encola el job:
   - Revalida identidad tras cada `await`.
   - Comprueba que no haya otra descarga externa (`ps` buscando `xodus-cli streaming`).
   - Valida que el destino no se solape con juegos/instalaciones.
   - Prepara cleanup y ejecuta `runDownload`.

### 10.3 `runDownload`

Construye args y lanza `xodus-cli streaming` con:
- `--parallel <settings.parallelDownloads>`
- `--market <currentMarket()>`
- `--selected-content-id` si aplica
- `--progress-json` si soportado
- `--control-stdin` si soportado
- `--download-limit-kib` si soportado

Comportamiento:
- Sin soporte estructurado: el log se usa como fase; se avisa de que faltan
  progreso numérico y pausa.
- Con soporte: `DownloadProgress` parsea `NEXUS_PROGRESS`.
- `downloadControls` envía pause/resume por stdin; ACK 10 s.
- `DownloadBandwidthControls` envía `set-download-limit` a descargas activas.
- Al terminar:
  - `complete` solo si exit 0 y terminal `complete`.
  - `cancelled` si exit 130 o cancelación explícita.
  - En cierre del launcher, una descarga controlable no terminada pasa a `paused`.
  - Inspecciona el directorio para actualizar el `Game`.
  - Un update debe quedar `ready`; si no, falla y conserva archivos.
  - Un install crea/actualiza `Game` con `installedAt` solo si es instalación
    nueva genuina.
- Notifica finalización (`DownloadCompletionNotifications`).
- `DownloadCleanup` gestiona archivos parciales y reanudación.

### 10.4 Cancelación y borrado

- `download-cancel-options` indica si se pueden borrar archivos.
- `cancel-download(id, 'keep' | 'delete-files')`.
- Borrado protegido contra rutas:
  `/boot`, `/dev`, `/etc`, `/proc`, `/run`, `/sys`, `/usr`, `/var`,
  `userData`, `runtimeRoot`, `externalXodusRoot`, `installRoot`, home.
- `remove-download` solo para tareas terminales.
- `clear-finished-downloads` conserva activas/pausadas.

### 10.5 Contenido/DLC

- `install-plan` usa `resolve-package PRODUCT --json --market`.
- Estados: `ready`, `choice`, `unavailable`.
- `InstallChoice`: productId, contentId, título, plataforma, formato, kind,
  supported, parent, package family, bytes de descarga/instalación.
- `game-content` enumera add-ons/campañas.
- `install-game-content` descarga un contentId seleccionado.
- `GameContent.complete` valida metadata tras descargar; si falla, conserva
  archivos para reparación.
- Game Pass access a un bundle no otorga ownership del bundle; solo una ruta de
  membresía desde una oferta **owned** permite elegibilidad para la licencia real.

### 10.6 Importación

- `import-game` abre diálogo o acepta ruta absoluta.
- Inspecciona el directorio, obtiene carátula Store si hay `storeId`.
- Inserta/actualiza en biblioteca.
- No copia archivos.

### 10.7 Eliminación

- `remove-game(id, 'library' | 'delete-files')`.
- `library`: quita la entrada, conserva archivos.
- `delete-files`: valida target, impide rutas protegidas y borra recursivamente.
- Debe esperar a que no haya descargas/operaciones sobre el juego.

---

## 11. Lanzamiento de juego

Flujo `prepareGameLaunch`:

1. `stopGameUpdateCheck()` + `ensureIdle('launch')`.
2. Busca el `Game`; canonicaliza la ruta.
3. Rechaza si hay descarga activa del mismo juego o ruta solapada.
4. Rechaza si existe barrera `.nexus-update-incomplete-v1`.
5. Si `licenseAccount` es otra cuenta guardada, la activa con `useSavedAccount` y
   refresca.
6. Reinspecciona el directorio y actualiza estado/ejecutable/anticheat/VC++.
7. Exige backend `run` y `installState === 'ready'`.
8. Resuelve locale y title ID.
9. Resuelve runtime (`resolveGameRuntime`) y prefijo (`bindRuntimePrefix`).
10. Verifica Wine ejecutable y features de cloud save.
11. Comprueba conectividad (offline si procede).
12. Carga acceso a bundles owned mientras prepara (timeout 2500 ms).
13. Vincula/revoca acceso offline según cuenta.
14. Construye args:
    ```sh
    xodus-cli run <game.path> <wine> \
      --exe <executable> \
      --materialize-chain \
      [--market <market>] \
      [--license-cache <dir>] \
      [--offline]
    ```
    Requiere `backendPatch === 'linux-run-v25'`.
15. Crea log en `<dataRoot>/logs/<gameId>-latest.log`.
16. Crea `GameOperation` (`preparing`).
17. Reducer de logs (`GameLogReducer`) y diagnóstico de cloud saves.
18. Prepara wallet.
19. `prepareProtonRunner`.
20. `prepareGameWrapper` para launch tools:
    - `gamescope`, `mangohud`, `mangoapp`
    - `dualSenseCompatibility` / `dualShock4Compatibility` → `PROTON_DISABLE_HIDRAW`
    - `launchOptions` con `%command%`
    - restauración del overlay de Steam solo alrededor del comando del juego.
21. Notices de componentes Proton opcionales (OptiScaler) y features no soportadas.
22. Si VC++ encriptado, verifica versión.
23. Construye entorno:
    - `gameLoggingEnvironment` (`WINEDEBUG`, `VKD3D_DEBUG`, etc. si verbose)
    - `gameWindowEnvironment`
    - `gameLocaleEnvironment`
    - `antiCheatEnvironment`
    - `WINE_APPLICATION_ID` para icono de ventana.
    - Limpia `NEXUS_RELATED_PRODUCT_IDS`, `NEXUS_INVITE_PORT/KEY`,
      `XODUS_OFFLINE_IDENTITY`, `XODUS_FORCE_OFFLINE`, `XODUS_ACCOUNT_HASH`.
24. Descubre DLC relacionado (`NEXUS_RELATED_PRODUCT_IDS`) y content roots
    (`XODUS_CONTENT_ROOTS` con prefijo `Z:`).
25. Si offline: `XODUS_FORCE_OFFLINE=1`.
26. Sincroniza locale del prefijo y Unreal.
27. Si runtime soporta cloud saves:
    - `startXodusService`.
    - Exporta `XODUS_SOCKET`, `XODUS_BRIDGE_PORT`, `XODUS_BRIDGE_KEY`,
      `XODUS_SAVE_SYNC=auto`.
28. Si runtime soporta invitaciones y hay titleId:
    - `GameInviteBridge` + `XboxTitlePresence`.
    - Exporta `NEXUS_INVITE_PORT`, `NEXUS_INVITE_KEY`.
29. `XODUS_ACCOUNT_HASH` con clave opaca (`accountCacheKey`).
30. `spawnGameProcess` con `spawnTracked`, `cwd = game.path`.
31. Asocia PID al overlay (`gameGuide.bind`).
32. Estado `running`; adquiere `powerSaveBlocker` (`GameDisplayBlocker`).
33. Al terminar:
    - `complete` si exit 0 o stop solicitado.
    - `failed` si error; extrae `contentLicenseFailure` del output.
    - Detiene service, invite bridge, wrapper, game guide.
    - Flushea logs, emite snapshot.
    - En shortcut-only, muestra error si falló.
34. `stop()` / `cancel-game`: SIGTERM al grupo, luego force-stop.

### 11.1 Launch tools

`parseLaunchOptions`:
- Una línea ≤ 2048 chars.
- Sin operadores shell `|&;<>()`$`.
- Comillas simples/dobles y escapes.
- `%command%` una sola vez como palabra separada.
- Variables de entorno iniciales `NAME=value`.
- Prohibido sobrescribir:
  `WINEPREFIX`, `WINEARCH`, `WINE_DLL_FILE_MAP`, `XODUS_*`, `STEAM_COMPAT_*`
  (excepto `STEAM_COMPAT_CONFIG`).
- `gamescopeArgs` no puede incluir `--` ni `%command%`.

### 11.2 Steam overlay

- El wrapper del AppImage elimina `gameoverlayrenderer.so` de `LD_PRELOAD` antes de
  Electron; deja marcador `XODUS_NEXUS_STEAM_OVERLAY_FILTERED=1`.
- El main no restaura el overlay para sí mismo ni para auth/service.
- Solo el comando final del juego recibe las librerías del overlay, resueltas desde
  el Steam root verificado.
- `LD_PRELOAD` explícito del juego gana.

---

## 12. Autenticación y cuentas

### 12.1 Keyring / wallet

`KeyringSupport`:
- Detecta estado: `ready`, `locked`, `stopped`, `disabled`, `missing`,
  `needs-setup`, `unavailable`.
- `gameMode` se deduce del entorno (Gamescope).
- `canStart`, `canCreate`, `canUnlock`.
- Proveedores KDE: activa `org.kde.secretservicecompat` solo si el nombre estándar
  de Secret Service no tiene owner ni activation provider.
- No instala paquetes ni introduce fallback plaintext.
- `WalletUnlocker` abre el diálogo nativo del wallet; el launcher nunca ve la
  contraseña.
- `keyring-create` usa el helper nativo con el handle de ventana.

### 12.2 Protocolo de login Electron

Comando:
```sh
xodus-cli --external-webview-stdio login [--player]
```

Transporte:
- stdio privado, sin puerto.
- Prefijo `NEXUS_AUTH_V1 `.
- Límite de frame 128 KiB; salida total 2 MiB.
- Timeout 600 s; SIGKILL a los 603 s.
- Frames backend → launcher:
  - `{type:'ready',version:1}`
  - `{type:'open',session,url,headers}`
  - `{type:'close',session}`
  - `{type:'context',session,context}`
- Frames launcher → backend:
  - `{type:'hello',version:1}`
  - `{type:'ipc',session,payload}`
  - `{type:'closed',session}`

Validación:
- URL HTTPS, sin usuario/password/puerto.
- Hosts permitidos: `login.live.com`, `account.live.com`,
  `login.microsoftonline.com`, `login.microsoft.com`, `account.microsoft.com`,
  `sisu.xboxlive.com`.
- Headers permitidos: `cxh-capabilities`, `cxh-correlationid`,
  `cxh-msabinaryversion`, `cxh-identityclientbinaryversion`, `cxh-osversioninfo`,
  `cxh-platform`, `cxh-protocol`, `cxh-source`, `hostapp`.
- Máximo 32 sesiones, orden creciente.
- Mensajes nunca van a logs ni UI.

### 12.3 Ventana de login

- `BrowserWindow` 580×760, hija de main.
- Partición efímera `nexus-auth-<uuid>` sin persistencia.
- Preload `auth.cjs`.
- User-Agent Windows/Edge.
- Sin Node, sandbox, `webSecurity`, sin webviews, sin devtools.
- Permisos denegados, descargas bloqueadas.
- Navegación solo a hosts permitidos.
- Inyecta puente `CloudExperienceHost` para passkeys.
- Botón "Continue in browser" → `nexus-auth:browser` → Chrome nativo o Flatpak.
- Cookies se limpian al terminar.
- Si el preload/ventana falla, se aborta el intento.

### 12.4 Fallback de navegador

- Solo Google Chrome (nativo o Flatpak `app/com.google.Chrome`).
- Se lanza con perfil temporal y CDP.
- Se usa para passkeys que no funcionan en Electron WebView.
- Otros navegadores no soportados.

### 12.5 Cuentas guardadas y multi-cuenta

- `saved-accounts` del backend.
- `listSavedAccounts`, `enableSavedAccounts`, `useSavedAccount`,
  `forgetSavedAccount`.
- `multiAccountEnabled` en settings.
- Cuenta de licencia (`username`) y cuenta de jugador (`player`) pueden diferir.
- `licenseProfile` obtiene avatar/suscripción de la cuenta de licencia.
- Un juego recuerda `licenseAccount`; al lanzarlo se activa esa cuenta guardada.
- Logout normal usa `--device` (revoca registro); logout de jugador usa
  `--player`.
- `revokeOffline('sign-out')` al cerrar sesión de licencia.

### 12.6 Perfil y suscripción

- `AccountProfile` cachea perfil en `userData`, normaliza avatares a ≤256 px.
- `AuthStatus.subscription` con estado `active|none|unknown`, productIds y
  `checkedAt`.
- `AccountRefresh` es read-only, deduplicado y cancelable; nunca renueva tokens.

---

## 13. Store y catálogo

`CatalogService` usa APIs públicas de Microsoft:

| Uso | Endpoint |
|---|---|
| Búsqueda | `https://apps.microsoft.com/api/products/search` |
| Detalle | `https://displaycatalog.mp.microsoft.com/v7.0/products?bigIds=...` |
| Colecciones | `https://apps.microsoft.com/api/Reco/GetComputedProductsList` |

Reglas:
- Product ID: `/^[A-Z0-9]{12}$/`.
- Mercado normalizado; `'neutral'` se resuelve al país del sistema para datos de
  cuenta, pero la navegación pública usa un mercado técnico estable.
- `hl=en-us` fijo en metadata.
- Caché de búsqueda: TTL 10 min, 100 entradas, 32 peticiones concurrentes.
- Detalle: TTL 10 min, 100 entradas, 8 peticiones.
- Imágenes solo de hosts permitidos:
  `store-images.s-microsoft.com`, `store-images.microsoft.com`.
- Enlaces solo a `www.xbox.com`, `xbox.com`, `apps.microsoft.com`.
- Búsqueda mínima 2 chars, máxima 100.
- Cursor validado (`base64url`, ≤4096).
- Featured: 12 items/página, 1 página trending + hasta 5 páginas paid.
- Browse: colección `TopPaid`, páginas 1–40.
- `parseCatalogProducts` filtra demos/trials/free según política.
- Paquetes: `directPackageSupport`, `bundleReferences`, `packageSupport`.
- Grafo de bundles:
  - profundidad máxima 6,
  - 48 nodos por raíz,
  - lotes de 25,
  - owned IDs máx. 10.000,
  - IDs solicitados máx. 32.
- `store-access` devuelve `accessByProductId: owned|gamepass|other` y
  `bundleMembershipByProductId` verificado en main.
- `account-library` pagina y clasifica; puede ordenar por `recent-gamepass`.
- `StoreAccess` tiene `expiresAt` y se revalida contra cuenta/backend/market.
- Game Pass reciente: colección oficial pública, no inferida.

### Presentación

- Home: Hero + estanterías (`recentlyInstalledGames`, Game Pass reciente).
- Store: búsqueda, browse, featured, detalle público, precio, compatibilidad.
- Library: owned + Game Pass + instalados; filtros por acceso, play state y título.
- Game details: descripción, categorías, screenshots, logros, tiempo jugado.
- `CatalogProduct.installability`: `supported|unsupported|unknown`.

---

## 14. Social Xbox, party, chat y voz

### 14.1 Transporte nativo

- Comando backend `native-social` (JSON por línea/salida).
- `readXboxSocial(binary, args, input, signal)` con validación estricta.
- Respuestas validadas: schema, kind, account, operation.
- Avatares solo HTTPS de hosts Xbox.
- XUID: entero unsigned 64 en string.
- Mensajes máximo 256 KiB; perfiles/bio 4 KiB; gamertag 256.
- Amistades: `send-request`, `accept-request`, `cancel-request`,
  `decline-request`, `remove-friend`, `favorite`, `unfavorite`, `block`,
  `unblock`.
- Listas: `search`, `recent`, `suggested`, `blocked`, `received-requests`,
  `sent-requests`.

### 14.2 Party y voz

- `XboxParty` usa comando `party` con JSON:
  `{account, operation, ...}`.
- Operaciones: `create`, `join`, `accept-invite`, `get`, `leave`.
- WebRTC offer/answer SDP; answer debe empezar por `v=0\r\n`.
- ICE candidates ≤128.
- `XboxChatSocket` mantiene notificaciones push.
- `XboxVoiceHost` ejecuta un proceso renderer oculto/ventana de voz que controla
  el audio; comandos:
  `start`, `accept`, `mute`, `setMuted`, `leave`, `resume`.
- Solo el frame principal autorizado puede controlar la voz.
- Micrófono solo tras party conectada.
- `XboxInvites` sondea invitaciones cada 30 s y emite `xbox-invites`.

### 14.3 Chat

- Hilos por XUID, máximo 8 ventanas.
- Ventana 500×720.
- `XboxChatReads` rastrea leídos y los publica.
- Mensajes ocultos se muestran vacíos (`hidden:true`).
- `pop-out-xbox-chat` requiere cuenta social activa.

### 14.4 Presencia e invitaciones de juego

- `XboxTitlePresence` usa token XUser real y firmas PoP del título en ejecución.
- `GameInviteBridge` abre un puerto local autenticado con clave.
- El runtime del juego debe soportar `xgame-invitations-v1` o módulos liberados
  verificados por hash.
- Requiere titleId hexadecimal de 1–8 chars.
- Invitaciones se notifican y abren Friends.

---

## 15. Integración con Steam

### 15.1 Shortcuts Non-Steam

- `GameShortcuts` crea `.desktop` para desktop/applications.
- `addToSteam`:
  - Detecta Steam nativo; Flatpak Steam no soportado.
  - Lee/escribe `shortcuts.vdf` binario.
  - Límite 32 MiB y 500.000 campos.
  - Añade icono, artwork cover/wide si existen.
  - `appid` determinista.
  - Comprueba que Steam puede estar corriendo.
- `addToSteam()` sin id añade el propio launcher.

### 15.2 Handoff de lanzamiento

- Steam lanza el AppImage con variables `SteamAppId`, `SteamGameId`, etc.
- Se captura solo una allowlist:
  `SteamAppId`, `SteamGameId`, `SteamOverlayGameId`, `STEAM_COMPAT_APP_ID`,
  configuración SDL de gamepad/Steam Input.
- Proceso primario ofrece un socket UNIX temporal `0700` con token de 32 bytes.
- Proceso secundario (o segunda instancia) recibe el handoff y lanza el juego.
- El primario puede mantenerse vivo como "launcher session" hasta que Steam pare.
- Stop de Steam aborta la señal y detiene el juego.
- No se aceptan rutas ni valores arbitrarios en el handoff.

### 15.3 Overlay y variables

- El wrapper elimina `gameoverlayrenderer.so` del `LD_PRELOAD` del launcher.
- Steam's cache vars se eliminan del entorno del juego cuando el proceso fue
  lanzado por Steam (`MESA_*`, `__GL_*`, `DXVK_STATE_CACHE_PATH`,
  `ENABLE_VK_LAYER_VALVE_steam_fossilize_1`, `STEAM_FOSSILIZE_*`).
- `STEAM_COMPAT_CONFIG` puede pasarse por launch options; el resto de
  `STEAM_COMPAT_*` está gestionado.

---

## 16. Ajustes de UI y comportamiento

- **Cerrar a bandeja**: `closeToTray`.
- **Multi-cuenta**: `multiAccountEnabled`.
- **Idioma de interfaz**: independiente del idioma del juego y del mercado.
- **Descargas**: paralelismo 1–N, límite MiB/s (0 = ilimitado).
- **Shader cache**: GiB por juego.
- **Overlay**: enabled, shortcut, side (left/right).
- **Runtime por juego**: default/Standard/CachyOS.
- **Launch tools**: MangoHud, Gamescope + args, opciones de lanzamiento,
  compatibilidad DualSense/DualShock 4.
- **VC++**: instalar/actualizar por juego.
- **Diagnóstico**: ver/copiar/revelar log, generar informe, guardar.
- **Actualizaciones**: launcher, backend, runtime, componentes, juegos.
- **Steam**: añadir launcher/juego.
- **Offline permissions**.
- **Keyring**: iniciar/crear/desbloquear.

### Ventana

- Tamaño inicial 1440×900, mínimo 800×600 (ajustado al área de trabajo).
- `backgroundColor: '#080a0c'`.
- `autoHideMenuBar`.
- Guarda/restaura posición solo si sigue en un monitor conectado.
- En Gaming Mode: fullscreen, sin menú, sin diálogos nativos.
- `closeToTray` oculta en vez de cerrar.
- Tray con Home, Library, Store, Settings, Quit.

### Accesibilidad y gamepad

- Navegación por gamepad con `data-gamepad-grid`.
- Foco inicial en detalles.
- Teclado táctil para búsquedas.
- Tooltips propios con retardo corto.
- `aria-label`, `role`, foco gestionado en diálogos (`useDialogFocus`).
- `inert` para contenido detrás de diálogos.

---

## 17. Internacionalización

- Archivos planos i18next JSON en `assets/locales/<locale>.json`.
- Inglés es la fuente y fallback.
- Locales incluidas: `en`, `de`, `es`, `fr`, `it`, `pl-PL`, `pt-BR`, `sv`,
  `zh-CN`, `zh-Hant`.
- `validateTranslationCatalog`:
  - objeto plano,
  - ≤10.000 claves,
  - claves `/^[a-z][a-zA-Z0-9_.]*$/`,
  - sin `__proto__`, `prototype`, `constructor`,
  - texto no vacío ≤12.000 chars,
  - sin caracteres de control,
  - placeholders `{{name}}` exactos,
  - sin HTML, `$t()`, nesting ni formatos ICU.
- `ui(key, values)` para claves estáticas.
- `uiText(value)` traduce mensajes ingleses de launcher; nunca contenido de
  juego/store/chat/logs/errores de protocolo.
- `resolveInterfaceLanguage`: preferencia explícita o idioma del sistema;
  negociación especial de chino por script (`zh-Hant`/`zh-Hans`).
- `scripts/localization.mjs check`:
  - valida catálogos,
  - valida claves usadas en JSX/atributos visibles,
  - exige que `ui()` reciba claves estáticas,
  - comprueba parámetros,
  - prohíbe usar texto traducido como clave de protocolo/settings.
- Tolgee:
  - push solo `en.json`,
  - pull estados `REVIEWED` a `work/tolgee-reviewed`,
  - aceptación por lotes con digest,
  - `.github/translations/review-plan.json` para selecciones manuales.

---

## 18. Seguridad: invariantes que deben conservarse

1. **Renderer no confiable**: sandbox, context isolation, sin Node.
2. **Nunca ejecutar rutas arbitrarias** enviadas por renderer.
3. **Canonicalizar rutas** antes de comparar/borrar (`realpath`, resolver symlinks).
4. **Bloquear rutas del sistema** en borrado y destinos de instalación.
5. **Validar todo payload IPC**: tipo, longitud, formato, rango.
6. **Un contexto por operación**: cuenta + backend + market se recapturan y
   comparan tras cada await.
7. **No confiar en `current.json`**: verificar payload/manifest/checksums.
8. **No ejecutar binarios descargados** antes de verificar SHA-512, estructura de
   archivo, ELF y `--help`.
9. **No ejecutar `xodus-service --help`** (inicia keychain/device auth).
10. **Timeouts y límites** en toda descarga/metadata:
    60 s metadata, 300 s backend, 600 s runtime, 20 s catálogo, 15 s update check.
11. **Límites de tamaño**: 2 MiB metadata runtime, 256 MiB backend, 8 MiB output
    de procesos, 4 MiB artwork, etc.
12. **Auth**: stdio privado, hosts/headers allowlist, frames bounded, cookies
    efímeras, sin logs de protocolo.
13. **Overlay**: token bearer, Host/Origin, cuenta vinculada, SSE limitado, CSP.
14. **Steam handoff**: socket local `0700`, token 32 bytes, allowlist de entorno.
15. **Logs de diagnóstico**: solo códigos/etapas fijos, sin credenciales, rutas,
    URLs, cuentas ni salida hija arbitraria.
16. **No descargas automáticas de contenido no solicitado**.
17. **Fail closed**: runtime/familia/prefijo inválido no cae a otro; update
    malformado no downgradea; cuenta cambiada cancela la operación.
18. **Un solo escritor** por descarga (lock de carpeta) y por estado (cola de
    escritura).
19. **Actualización atómica**: staging + rename + revalidación.
20. **No usar APIs propietarias de Microsoft**: solo endpoints públicos y
    binarios/artefactos verificados.

---

## 19. Pruebas

### 19.1 Vitest

- `vitest run`.
- Excluye `dist`, `dist-electron`, `release`, `work` y
  `scripts/**/*.test.mjs`.
- 256 archivos de test; mayoría colocados junto al módulo.
- Cubren:
  - parsers y validadores,
  - flujos de instalación/lanzamiento,
  - stores y migraciones,
  - autorización y límites,
  - renderer con jsdom,
  - gamepad, i18n, settings, notificaciones,
  - seguridad de rutas, IPC y protocolos.

### 19.2 Node test runner

- `npm run test:runtime-tools`:
  - `scripts/eac-trace-summary.test.mjs`
  - `scripts/wine-exception-metadata.test.mjs`
- `npm run test:ci-tools`:
  - `scripts/ci/*.test.mjs`
  - incluye políticas de release, instalador, localización, Tolgee, artefactos,
    source-check plan, issue forms, legacy runtime.

### 19.3 Python

- `scripts/overlay-host.test.py`
- `scripts/game-monitor.test.py`
- `scripts/keyring-textual-roundtrip.test.py` (requiere Python 3 + libglib;
  no toca D-Bus, cuenta ni keyring real).

### 19.4 Smoke de UI

`scripts/ui/*.cjs`:
- accounts, library, store access, people menu, runtime settings, issue455.
- Usan Electron en modo captura/smoke.

### 19.5 Comandos de verificación

```sh
npm ci
npm run i18n:check
npm run typecheck
npm run test
npm run test:runtime-tools
npm run test:ci-tools
npm run build
```

---

## 20. Build, CI y release

### 20.1 Scripts npm

| Script | Acción |
|---|---|
| `dev` | Vite + Electron concurrentes |
| `dev:electron` | Espera 5173, compila TS electron, lanza Electron |
| `clean` | Borra `dist` y `dist-electron` |
| `typecheck` | `tsc --noEmit` para renderer y electron |
| `i18n:check` | Valida catálogos y claves UI |
| `i18n:export` / `i18n:import` | Exporta/importa catálogos |
| `i18n:push` / `i18n:pull` / `i18n:accept` | Tolgee |
| `test` | Vitest |
| `test:runtime-tools` | Node tests de herramientas runtime |
| `test:ci-tools` | Node tests de CI |
| `build` | clean → i18n → typecheck → test → Vite → tsc electron |
| `dist` | build + electron-builder AppImage x64 + arm64 |
| `pack` | build + electron-builder `--linux dir` |

### 20.2 CI (`ci.yml`)

- Push a `main`/`develop` y PRs: solo checks de fuente (sin distribución).
- `paths-ignore: .github/release-validation.json`.
- Node 22, `npm ci`.
- `source-check-plan.mjs resolve-mode/validate-mode/report`.
- Modo `source-only`:
  - `i18n:check`, `typecheck`, `test`
  - tests de runtime tools no compilantes.
- Modo `full` (solo workflow_dispatch en `main`):
  - `npm run build`
  - tests runtime completos
  - electron-builder AppImage (x64 o ambos)
  - `artifact-manifest.mjs write launcher release`
  - sube `launcher-candidate`.
- `test:ci-tools` siempre.
- No publica.

### 20.3 Release (`release.yml`)

- Workflow manual "Promote tested candidate".
- Requiere `kind: launcher`, `candidate_run`, `approve_release: true`.
- Verifica aprobación humana registrada y promueve **los mismos bytes** sin
  reconstruir.
- `release-validation.json` contiene el registro de aprobación.

### 20.4 Artifact manifest

`candidate.json` (schema 1):
```json
{
  "schema": 1,
  "kind": "launcher",
  "commit": "<40 hex>",
  "repository": "owner/repo",
  "ref": "refs/heads/main",
  "runId": "...",
  "files": [{ "name": "...", "sha256": "..." }]
}
```

- Nombres canónicos:
  `Nexus-Launcher-<version>-<x86_64|arm64>.AppImage` (+ `.sha512sum`).
- Legacy `Xodus-Nexus-...` aceptado para releases antiguas.
- Un candidato puede tener 1 o 2 arquitecturas, misma familia/versión.
- Cada binario debe ir con su `.sha512sum`; el backend además con
  `-source.tar.xz`, `-source.sha512sum` y `.manifest.json`.

### 20.5 Wrapper de fuentes y afterPack

`scripts/launcher-fonts-after-pack.cjs`:
- Renombra `xodus-nexus` → `xodus-nexus.bin`.
- Copia `launcher-font-wrapper.sh` como `xodus-nexus`.
- Copia `launcher-font-bootstrap.mjs` y `launcher-fonts.js` a
  `resources/font-bootstrap/`.

`launcher-font-wrapper.sh`:
- Filtra `gameoverlayrenderer.so` de `LD_PRELOAD`.
- Ajusta `GTK_IM_MODULE` en Gamescope/Steam.
- Genera Fontconfig privado con DejaVuSans antes de Chromium.
- `exec` al binario real.

---

## 21. Instalador y desinstalador

### 21.1 `scripts/install.sh`

- Instala dependencias del sistema (salvo `XODUS_NEXUS_SKIP_DEPS=1`):
  WebKitGTK 4.1, GTK3, NSS, XTest, ALSA, desktop-file-utils, etc.
- Descarga el AppImage más reciente de GitHub Releases.
- Verifica SHA-512 publicado.
- Instala en:
  - `~/.local/opt/xodus-nexus` (o `XODUS_NEXUS_PREFIX`)
  - enlace en `~/.local/bin`
  - `.desktop` en `$XDG_DATA_HOME/applications`
  - icono
- Modos: `--install`, `--upgrade`, interactivo.
- Variables:
  - `XODUS_NEXUS_SKIP_DEPS`
  - `XODUS_NEXUS_MODE`
  - `XODUS_NEXUS_APPIMAGE`
  - `XODUS_NEXUS_APPIMAGE_SHA512`
  - `XODUS_NEXUS_PREFIX`
- Nunca mueve settings, cuentas, runtimes, prefijos, saves ni juegos.
- Transaccional con rollback; lock `nexus-update.lock`; reconoce layout legacy.
- Rechaza sobrescribir archivos no propios o symlinks.

### 21.2 `scripts/uninstall.sh`

- Sin sudo.
- Elimina solo instalación de menú de aplicaciones y enlaces propios.
- Conserva juegos, saves, settings, runtimes, wallet y paquetes del sistema.
- `--dry-run` para previsualizar.

---

## 22. Variables de entorno relevantes

### Launcher / desarrollo

| Variable | Uso |
|---|---|
| `XODUS_DEMO=1` | Modo demo sintético |
| `XODUS_DEMO_TOUR=1` | Tour automático |
| `XODUS_DEMO_CAPTURE_DIR` | Capturas demo |
| `XODUS_NEXUS_SMOKE_SCREENSHOT` | Captura smoke |
| `XODUS_NEXUS_SMOKE_STORE=1` | Abrir Store en smoke |
| `XODUS_NEXUS_SMOKE_STORE_QUERY` | Búsqueda en smoke |
| `XODUS_NEXUS_VERBOSE_LOGS=1` | Logs de juego verbose |
| `VITE_DEV_SERVER_URL` | Dev server |
| `APPIMAGE`, `APPDIR`, `ARGV0` | Identidad AppImage |
| `XDG_DATA_HOME`, `XDG_CACHE_HOME`, `XDG_RUNTIME_DIR` | Rutas XDG |
| `XDG_CURRENT_DESKTOP` | Detección Gamescope |
| `WAYLAND_DISPLAY` | Portal/atajo en Wayland |

### Fonts / Steam wrapper

| Variable | Uso |
|---|---|
| `XODUS_NEXUS_FONTCONFIG` | Config Fontconfig privada |
| `XODUS_NEXUS_FONTCONFIG_ORIGINAL_SET` | Restauración |
| `XODUS_NEXUS_FONTCONFIG_ORIGINAL` | Valor original |
| `XODUS_NEXUS_STEAM_IME` | Workaround IME Steam |
| `XODUS_NEXUS_STEAM_OVERLAY_FILTERED` | Overlay filtrado |
| `GTK_IM_MODULE`, `FONTCONFIG_FILE`, `LD_PRELOAD` | Entorno gestionado |

### Juego / runtime

| Variable | Uso |
|---|---|
| `XODUS_SOCKET` | Socket de `xodus-service` |
| `XODUS_BRIDGE_PORT`, `XODUS_BRIDGE_KEY` | Bridge TCP autenticado |
| `XODUS_SAVE_SYNC=auto` | Cloud saves |
| `XODUS_ACCOUNT_HASH` | Identidad opaca offline |
| `XODUS_FORCE_OFFLINE=1` | Forzar offline |
| `XODUS_OFFLINE_IDENTITY` | Identidad offline |
| `XODUS_CONTENT_ROOTS` | Rutas de contenido DLC |
| `NEXUS_RELATED_PRODUCT_IDS` | Descubrimiento DLC |
| `NEXUS_INVITE_PORT`, `NEXUS_INVITE_KEY` | Invitaciones |
| `WINE_APPLICATION_ID` | Icono de ventana |
| `XODUS_PACKAGE_LOCALE` | Locale del paquete |
| `PROTON_DISABLE_HIDRAW` | Compatibilidad mandos |
| `STEAM_COMPAT_*` | Contexto Proton/Steam |
| `XODUS_LOG`, `RUST_LOG` | Logs backend |

### Instalador

`XODUS_NEXUS_SKIP_DEPS`, `XODUS_NEXUS_MODE`, `XODUS_NEXUS_APPIMAGE`,
`XODUS_NEXUS_APPIMAGE_SHA512`, `XODUS_NEXUS_PREFIX`.

---

## 23. Cómo recrear el proyecto desde cero

### Fase 1 — Esqueleto

1. Crear `package.json` con `"type": "module"`, `main:
   "dist-electron/main/index.js"` y los scripts de §20.1.
2. Instalar Electron 45, React 18, Vite 6, TypeScript 5.7, Vitest 2,
   electron-builder 25.
3. Crear `tsconfig.json` (renderer) y `tsconfig.electron.json` (main/preload).
4. Crear `vite.config.ts` con `base: './'` y las dos entradas
   (`index.html`, `overlay.html`).
5. Crear `index.html` con CSP estricta y `#root`.
6. Crear `src/main/index.ts`, `src/preload/index.cts`,
   `src/preload/auth.cts`, `src/renderer/main.tsx`.

### Fase 2 — Contratos compartidos

7. Implementar `src/shared/types.ts` con:
   `Page`, `AppSnapshot`, `Game`, `DownloadTask`, `Settings`, `AuthStatus`,
   `BackendStatus`, `RuntimeStatus`, `LauncherApi`, tipos Xbox.
8. Implementar módulos puros:
   - `runtime-selection.ts`
   - `interface-language.ts`
   - `xbox-overlay-settings.ts`
   - `download-bandwidth.ts`
   - `shader-cache.ts`
   - `launch-tools.ts`
   - `offline-permissions.ts`
   - `utils.ts` (`parseBackendHelp`, `stripAnsi`, `progressFromLine`,
     `isNewerVersion`, `downloadFailure`, `safeProductId`).
9. Añadir tests unitarios para cada validador antes de conectar UI.

### Fase 3 — Persistencia y ventana

10. `StateStore` con escritura atómica, migraciones y saneado.
11. `preserveLauncherIdentity` antes de `whenReady`.
12. Ventana con sandbox, estado guardado, tray, Gaming Mode.
13. `emitSnapshot`/`scheduleSnapshot` y preload passthrough.

### Fase 4 — Backend

14. `BackendManager` + `backend-package.ts` + `backend-releases.ts`.
15. Lock de fuente, descubrimiento GitHub, manifest, instalación verificada,
    puntero `current.json`.
16. `parseBackendHelp` y sondeo de capacidades.
17. Diagnósticos fijos.

### Fase 5 — Runtime

18. `RuntimeManager` legacy.
19. `ManagedRuntimeManager` + `runtime-families.ts`.
20. Verificación de recibos/manifests/payload, caché, retención.
21. `managed-prefix`, `runtime-prefix-binding`, `proton-layout`, `proton.ts`.
22. Shader cache, VC++, anti-cheat, locales.

### Fase 6 — Store e instalación

23. `CatalogService` con caché, límites y allowlists.
24. `InstallQueue`, `DownloadProgress`, `DownloadCleanup`,
    `DownloadBandwidthControls`.
25. `runDownload` con protocolo `NEXUS_PROGRESS`.
26. `inspectGameDirectory`, importación, eliminación, contenido.

### Fase 7 — Cuenta y lanzamiento

27. `KeyringSupport`, `WalletUnlocker`, `keyring-session`.
28. `auth-protocol`, `auth-transport`, `auth-window`, `auth-cdp`,
    `auth-browser`, `auth-fallback`, `auth-passkey`.
29. `AccountRefresh`, `AccountProfile`, saved accounts, player account.
30. `ConnectivityMonitor` + offline permissions/license cache.
31. `launchGame` completo: runtime, Proton, wrapper, entorno, service,
    invitaciones, logs, stop.

### Fase 8 — Social y overlay

32. `XboxSocial` legacy y `XboxNativeSocial`.
33. `XboxParty`, `XboxInvites`, `XboxVoiceHost`, `XboxChatSocket`,
    `XboxChatWindows`, `XboxChatReads`.
34. `XboxGameGuide` + `XboxGuideServer` + `overlay.html` + `guide-main.tsx`.
35. `xbox_guide.py` + `game_monitor.py`.

### Fase 9 — Steam y extras

36. `steam-launch-context`, `steam-shortcuts`, `steam-artwork`, `steam-live`.
37. `game-shortcuts`, `shortcut-launch`, `game-wrapper`.
38. `LauncherUpdater`, `ComponentUpdates`.

### Fase 10 — Calidad y distribución

39. i18n con Tolgee y `localization.mjs`.
40. Tests Vitest + Node + Python + smoke UI.
41. CI source-only/full, artifact manifest, promoción sin rebuild.
42. electron-builder AppImage, wrapper de fuentes, install/uninstall.
43. README, CONTRIBUTING, SECURITY, release notes.

---

## 24. Invariantes y trampas conocidas

1. **No usar `Game.winePath`** para lanzar; es legacy. Usar selección de runtime.
2. **No migrar prefijos al cambiar de familia**. El prefijo es identidad durable.
3. **No caer a Standard** si la familia seleccionada falla; fallar cerrado.
4. **No tratar Game Pass de un bundle como ownership**.
5. **No confundir `addedAt` con instalación completada**; usar `installedAt`.
6. **No borrar archivos de un update fallido**; conservar para reanudar.
7. **No limpiar la barrera de update** hasta commit final de metadata.
8. **No aceptar `totalBytes` como verdad absoluta**; puede ser null.
9. **No marcar descarga completa** solo por exit 0; exigir terminal `complete`.
10. **No reanudar** desde offset no verificado.
11. **No restaurar el overlay de Steam** al launcher/auth/service.
12. **No heredar variables Steam** de caché en el juego.
13. **No usar diálogos nativos en Gaming Mode**.
14. **No abrir wallets en background checks**; solo tras acción visible.
15. **No mostrar el launcher después de un shortcut directo** salvo error.
16. **No filtrar datos de cuenta en logs**.
17. **No ejecutar `xodus-service --help`**.
18. **No confiar en mensajes de error del backend** para decisiones; usar códigos.
19. **No permitir que el renderer nombre rutas de borrado**.
20. **No asumir que el mercado configurado es el mercado público**; hay
    `publicStoreMarket()` separado.
21. **No romper el orden de frames de auth** (sesiones crecientes, ready único).
22. **No mezclar `licenseAccount` y `player`**: son cuentas distintas.
23. **No usar `requestSingleInstanceLock` antes de fijar `userData`**.
24. **No empaquetar fuentes/overlay en asar**; van a `extraResources`.
25. **No publicar un candidato reconstruido**; promover los mismos bytes.

---

## 25. Glosario

| Término | Significado |
|---|---|
| **Backend** | `xodus-cli` + `xodus-service`, fork de Xodus |
| **Runtime** | Proton + Wine + XGameRuntime + gráficos |
| **Familia** | Variante de runtime gestionada (`nexus`, `nexus-cachyos`) |
| **Recibo** | JSON que autoriza un build instalado |
| **Manifest** | Inventario SHA-256 del payload |
| **Prefijo** | `WINEPREFIX` por juego |
| **Compatdata** | Directorio de compatibilidad Proton (`compatdata/<id>`) |
| **Owned** | Licencia directa verificada |
| **Game Pass** | Acceso por suscripción, no ownership |
| **Bundle** | Oferta que contiene hijos; la membresía owned es elegibilidad, no licencia |
| **Materialize chain** | Materialización de la cadena de licencias/paquetes por el backend |
| **XUID** | Xbox User ID (uint64 en string) |
| **Title ID** | ID hexadecimal de título Xbox |
| **PoP** | Proof of Possession para presencia/invitaciones |
| **Guide / Overlay** | UI Xbox superpuesta al juego |
| **Handoff** | Paso de contexto de Steam a una segunda instancia |
| **Gaming Mode** | Sesión Gamescope de SteamOS |
| **Source-only** | CI que solo valida fuente, sin distribución |
| **Candidate** | Artefacto construido y verificado, aún no publicado |

---

## 26. Referencias internas rápidas

| Tema | Archivo |
|---|---|
| Orquestación main | `src/main/index.ts` |
| Contrato IPC/tipos | `src/shared/types.ts`, `src/preload/index.cts` |
| Estado persistido | `src/main/store.ts` |
| Backend | `src/main/backend*.ts`, `src/main/xodus-service.ts` |
| Runtime | `src/main/runtime*.ts`, `src/main/managed-runtime.ts` |
| Proton | `src/main/proton.ts`, `src/main/proton-layout.ts` |
| Instalación | `src/main/install-queue.ts`, `src/main/download-*.ts` |
| Lanzamiento | `src/main/game-launch.ts`, `src/main/game-wrapper.ts`, `src/main/game-process.ts` |
| Auth | `src/main/auth-*.ts`, `src/preload/auth.cts` |
| Keyring | `src/main/keyring*.ts` |
| Offline | `src/main/offline-*.ts`, `src/main/connectivity.ts` |
| Store | `src/main/catalog.ts`, `src/main/catalog-access.ts`, `src/main/store-bundle-access.ts` |
| Social | `src/main/xbox-*.ts` |
| Overlay | `src/main/xbox-game-guide.ts`, `src/main/xbox-guide-server.ts`, `assets/overlay/*.py` |
| Steam | `src/main/steam-*.ts`, `src/main/game-shortcuts.ts` |
| i18n | `src/renderer/i18n.ts`, `src/shared/interface-language.ts`, `scripts/localization.mjs` |
| Build | `package.json`, `vite.config.ts`, `tsconfig*.json`, `scripts/launcher-font*` |
| CI | `.github/workflows/*.yml`, `scripts/ci/*.mjs` |

---

*Fin del documento.*

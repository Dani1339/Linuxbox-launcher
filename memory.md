# MEMORY — Linuxbox Launcher

> Memoria del proyecto. Última actualización: **2026-12-03**.
> Documento de referencia técnica: `memory-xodus.md` (blueprint del launcher
> original de Nexus). **Linuxbox es un proyecto independiente**: no es Nexus
> Launcher ni Xodus Nexus, no comparte su perfil de usuario y no debe reutilizar
> sus nombres de paquete, `appId`, ejecutable ni carpetas.
>
> Estado: **fase 0.1.0 — login real, biblioteca, instalación, complementos,
> lanzamiento con Proton, tienda de recomendados (solo consulta) e inicio con
> últimos jugados reales mediante el adaptador temporal de Xodus**. Forza
> Horizon 5 (Store/GDK) llega al mundo con los DLC; el online sigue limitado por
> el runtime Xodus. La compra/instalación desde la tienda y la sustitución
> nativa del adaptador quedan pendientes.

---

## 1. Objetivo y restricciones

Cliente de la tienda de Xbox/Microsoft para **Linux de 64 bits (x86_64)**,
construido obligatoriamente con **Electron + React**.

Restricciones que no se deben romper:

- Solo Linux **x86_64**. El proceso principal rechaza cualquier otra
  arquitectura (incluida ARM64) antes de crear la ventana.
- No implementar ni anunciar soporte ARM64.
- Toda la lógica sensible (tokens, red, disco, ventanas) vive en el proceso
  principal. El renderer solo usa la API acotada `window.linuxbox`.
- La interfaz es bilingüe **inglés/español**, con inglés por defecto y selector
  en Ajustes → Apariencia; el código y los nombres técnicos siguen en inglés.
- El catálogo de mensajes vive en `src/shared/i18n.ts` (claves = texto fuente en
  español, valores en inglés). `translate()` interpola `{variables}`; si falta
  una entrada, cae al texto fuente para no romper la UI.
- `Settings.language` (`en`|`es`) se persiste en `settings.json`. El renderer
  usa `I18nProvider`/`useI18n`; el proceso principal fija `mainLanguage` para
  sus propios mensajes. Cambiar el idioma recrea el servicio de recomendados
  para que Microsoft Store devuelva metadatos en el idioma elegido sin cambiar
  el mercado/precios del sistema.

## 2. Estado actual (qué funciona)

- Shell de escritorio Electron con ventana sin marco, barra de título propia,
  minimizar/maximizar/cerrar, estado de ventana persistido.
- Navegación: **Inicio, Tienda, Biblioteca, Descargas, Ajustes**.
- Inicio de sesión Microsoft/Xbox Live:
  - Flujo de **código de dispositivo** en el navegador real (recomendado para
    passkeys, cara, huella, PIN o llave de seguridad).
  - Ventana de login aislada y efímera para cuentas con contraseña.
  - OAuth implícito contra `login.live.com` en la ventana embebida.
  - Validación CSRF con `state`.
  - Intercambio XBL → XSTS → perfil de Xbox (gamertag, avatar, gamerscore).
  - Refresh de tokens al arrancar.
  - Logout local y borrado de la sesión cifrada.
  - Fallback de navegador con pegado de la URL final.
- Persistencia cifrada mediante `safeStorage` **solo si el llavero del sistema
  está disponible y no es `basic_text`**. En caso contrario, la sesión vive
  únicamente en memoria y la UI lo indica.
- **Inicio con datos reales (2026-12-03):**
  - `src/renderer/lib/recent-games.ts` une
    `gameConfigs[productId].lastPlayedAt` con la biblioteca y las instalaciones
    (solo juegos base instalados), marca `running`, ordena por fecha y limita a
    3.
  - El hero usa el juego más reciente; si no hay partidas, muestra una
    bienvenida. Acciones Jugar/Detener/Abrir biblioteca y tiempos relativos.
  - «Descubre algo nuevo» sigue usando el catálogo demo de 8 juegos.
  - 3 tests nuevos; total global 114 (incluye 2 tests del respaldo Xodus y 1
    de limpieza de la cola de descargas).
- **Tienda de recomendados (2026-12-03):**
  - `StoreRecommendationsService` consulta el feed público
    `apps.microsoft.com/api/Reco/GetComputedProductsList` (`TopPaid`, 2
    páginas, máximo 15 juegos), sin cuenta, tokens ni cookies.
  - Mercado/locale del sistema (`es-ES` en el equipo de pruebas), filtro de
    demos/trials/ofertas gratuitas sin Game Pass, dedupe por `productId` y
    saneado de textos, IDs, imágenes y enlaces.
  - Caché en memoria de 10 minutos y `store-recommendations.json` (0600); si
    falla la red devuelve la última selección con `stale: true`.
  - Precio actual, precio original y porcentaje de descuento calculado desde
    `priceInfo.price`/`msrp` y el `strikethroughPrice` localizado. La UI marca
    las ofertas con `−N%` y el precio original tachado.
  - UI de solo lectura: 3 destacados, cuadrícula, ficha modal y enlace externo
    a Microsoft Store. Sin búsqueda, compra ni instalación.
  - IPC `store:recommendations`; 9 tests de tienda.
- **Biblioteca de juegos comprados (2026-12-03):**
  - Primero intenta la API nativa de Store con la segunda autorización
    Collections y un X-token para licensing.
  - **El token Collections directo no vale para `b2bLicensePreview`**:
    Microsoft responde `400 MalformedParameter` en `Beneficiaries`; requiere un
    User Collections ID (delegated auth/partner), no un token MSA personal.
    La variante consumer con XBL3 devuelve `200` con `items: []`.
  - Respaldo temporal `xodus-cli library --json --market US`: 64 entitlements
    -> 17 juegos de PC con Display Catalog, incluido Forza Horizon 5.
  - `LibraryService` no acepta un resultado vacío si hubo error o ya había
    juegos; conserva la caché y expone el error. `library.json` no contiene
    tokens.
  - `LibraryPage` fusiona la caché de Store con los juegos instalados
    (`installs.json`), de modo que un juego instalado aparece aunque la caché
    de Store esté vacía; las entradas locales se marcan «Instalado».
  - Filtros **Todos / Disponibles / No disponibles** con contadores y búsqueda
    combinada. `No disponibles` agrupa `installable === false` (No compatible y
    Edición); `Disponibles` incluye instalados y juegos con paquete de PC.
  - **Compras de Xbox no listadas (2026-12-03):** Flight Simulator 2024
    (`9P38D19T7LRV`; edición `9P2VGCTBMM52`) no aparece en
    `PCGAFD/entitlements` de la cuenta, aunque `xodus-cli license` emite la
    licencia correctamente y el juego tiene 37 h de actividad. El endpoint
    `pcgafd/mygames` existe pero exige un Store ticket `t=` que el adaptador no
    expone. Se añadió **Añadir juego** en Biblioteca: acepta un BigID o enlace
    de Store, resuelve la edición al producto base y al `contentId` de PC con
    `xodus-cli resolve-package`, y persiste la entrada manual por XUID en
    `manual-games.json` (0600). La licencia se sigue validando al instalar o
    lanzar; no se concede acceso por aparecer en la lista.
- **Instalación real** desde Biblioteca con adaptador temporal de Xodus:
  - Botón Instalar junto a Ficha y en la ficha del juego.
  - Selector de discos montados con espacio libre (`fs.statfs`).
  - Ruta editable y selector nativo de carpetas.
  - Validación de ruta, permisos y espacio; carpeta + marcador
    `.linuxbox-install.json`.
  - Invoca `xodus-cli streaming <contentId> <carpeta> --progress-json`; el
    backend obtiene la licencia de dispositivo/EKB, descarga y extrae MSIXVC.
  - Progreso por fases (`metadata`, `downloading`, `extracting`, `complete`),
    pausa, reanudación y cancelación.
  - Al terminar, el trabajo queda `installed` y el marcador guarda
    `installedAt` y `backend: "xodus"`.
  - **El adaptador es temporal y debe sustituirse por una implementación
    nativa antes de distribuir el launcher.**
- **Complementos/DLC (2026-11-30):**
  - `GameContentService` descubre DLC con
    `resolve-package <base|edición> --include-dlc --json`, filtrando
    `Durable` + `MSIXVC` + `Windows.Desktop` + `parentProductId === base`.
  - Las ediciones sin paquete propio (Premium Edition) se marcan `bundle: true`
    con `bundledProductIds`; no se intentan instalar como juego.
  - La descarga usa `streaming <contentId> <destino> --market US`; el propio
    `contentId` ya identifica el paquete durable elegido.
  - Se guarda en `<directorio-padre-del-juego>/.linuxbox-content/<StoreId-base>/<StoreId-DLC>`
    (carpeta hermana del juego, no dentro de él).
  - Al completar se valida el `MicrosoftGame.config`, `appxmanifest.xml`,
    editor y dependencia del paquete base; luego se escribe
    `.linuxbox-content.json`.
  - Al lanzar se exportan `XODUS_CONTENT_ROOTS` (rutas `Z:\...`) y
    `NEXUS_RELATED_PRODUCT_IDS`; se limpian si no hay contenido para evitar
    fugas de otro juego.
  - La UI de la ficha del juego base lista los complementos con
    instalar/pausar/reanudar/cancelar/desinstalar y progreso.
  - **Prueba real (2026-11-30):** Hot Wheels (11,5 GB) y Rally Adventure
    (18,2 GB en disco) instalados con `xodus-cli streaming` en
    `/home/daniel/Games/Linuxbox/.linuxbox-content/9NNX1VVR3KNQ/`.
    Forza arrancó con `XODUS_CONTENT_ROOTS` y `NEXUS_RELATED_PRODUCT_IDS` para
    ambos, registro de paquete `hr=00000000`, diagnóstico
    `NEXUS_CONTENT_LICENSE_DIAGNOSTIC_V1 content-parsed 200` y sin error de
    lanzamiento. El juego estuvo abierto ~8,5 min; el usuario confirmó que los
    DLC funcionan, pero el online sigue mostrando “servidor no disponible”.
- **Diagnóstico online (2026-12-01 a 2026-12-03):**
  - La cuenta es `Adult`, `GoodPlayer`, `Silver`; XSTS incluye 254
    (multijugador) y 185 (cross-play). La API de privacidad confirma
    `ViewTargetPresence`, `ViewTargetGameHistory`, `PlayMultiplayer` y
    `CommunicateUsingText` permitidos. No es privacidad ni control parental.
  - La versión instalada `3.688.109.0` es la última: el `store_updates` de
    `xodus-service` devuelve `LatestVersion=3.688.109.0`, `Count=0`.
  - `XODUS_ACCOUNT_HASH` se exporta (SHA-256 de 32 hex del PUID/XUID).
  - `XodusServiceManager` captura stdout/stderr con `LINUXBOX_XODUS_DEBUG=1`
    en `logs/xodus-service.log` (sanitizado, 2 MB). El wrapper registra si
    existen la identidad y el ticket PlayFab, sin imprimir valores.
  - `LINUXBOX_XODUS_COMPATDATA` permite un prefijo aislado;
    `registerXodusPackage` ejecuta `wineboot -u` si falta `system.reg`.
  - Prefijo Standard cálido: `7900c3c7-xodus-online` (878/880 archivos,
    43 MB); prefijo CachyOS de prueba: `7900c3c7-xodus-cachyos`.
  - **Resultado:** PlayFab (`2fe29.playfabapi.com`) responde 200/201;
    XSTS, Store, `titlestorage`, `sessiondirectory` y los WebSockets RTA
    funcionan (101/cierres 0). Pero el `Logon` de
    `gameservices.fh5.forzamotorsport.net/Services/o.xtsw` devuelve
    repetidamente **403 HTML de IIS** (24 intentos con CachyOS; también
    403/412 con Standard). El juego se queda en Hud/offline; los modos
    online están grises. No hay una configuración de Linuxbox que lo
    arregle; apunta a una limitación del runtime Xodus/validación del cliente
    (anti-tamper/sesión) que no se debe eludir. Para online: Steam/Proton o
    Windows/Xbox. El offline y los DLC siguen funcionando.
- **Filtro de compatibilidad antes de instalar**:
  - `readPcPackage` mira `PackageFormat` y `FrameworkDependencies`.
  - Appx/AppxBundle/EAppx/EAppxBundle se marcan `installable: false`.
  - `Microsoft.WindowsAppRuntime.*`, `Microsoft.WindowsAppSDK.*` y
    `Microsoft.UI.Xaml.*` se marcan no compatibles (UWP/MSIX).
  - VCLibs solo no bloquea: Forza/Flight Simulator siguen instalables.
  - La Biblioteca y la ficha desactivan Instalar/Jugar y muestran el motivo;
    Descargas tampoco ofrece Jugar para esos trabajos.
  - `InstallService.start` y `GameLaunchService.launch` validan el bloqueo
    también en el proceso principal.
- **Desinstalación segura**:
  - Botón Desinstalar en la ficha del juego instalado y en Descargas (panel
    activo y cola).
  - Diálogo de confirmación con la ruta, aviso de conservación del prefijo y
    botón destructivo; Escape/backdrop solo cierran si no está trabajando.
  - `InstallService.uninstall` exige estado `installed`, bloquea rutas del
    sistema, rechaza symlinks/no-directorios y exige que
    `.linuxbox-install.json` sea de Linuxbox y del mismo `productId`.
  - Si la carpeta ya no existe, retira el registro; si el marcador no coincide,
    no borra nada.
  - `GameLaunchService.forget` limpia el error de lanzamiento, el wrapper y el
    log del juego.
  - Conserva `game-config.json` y el prefijo de Xodus
    `~/.local/share/xodus/compatdata/<TitleId>` para no borrar partidas o
    configuración. No hay todavía opción para borrar el prefijo.
- **Lanzamiento por juego con Proton**:
  - Descubre las versiones de
    `~/.local/share/Steam/compatibilitytools.d` y lee su `display_name`.
  - Por defecto usa la GE-Proton más reciente; la elección se guarda por juego
    en `game-config.json`.
  - En la ficha hay selector de Proton, Jugar/Detener, Abrir carpeta y Ver
    registro; la fila de Biblioteca y Descargas también permiten Jugar/Detener.
  - El lanzamiento usa un wrapper que ejecuta el Proton elegido con
    `waitforexitandrun` y `xodus-cli run <juego> <wrapper> --materialize-exe`.
  - Prefijo de Xodus `~/.local/share/xodus/compatdata/<TitleId>`.
  - Detecta GDK/Microsoft Store, EasyAntiCheat y BattlEye, avisa y permite
    intentar el lanzamiento; no elude DRM/anticheat.
  - **Opciones de lanzamiento** por juego (`launchOptions`): campo de texto en
    la ficha, parser de comillas/escapes y argumentos citados en el wrapper de
    Proton y GDK.
- La ruta nativa `store-package.ts` + `downloader.ts` + `license.ts` se conserva
  como base para esa sustitución, pero no es la ruta activa.
- Ajustes de cuenta, apariencia (reducir movimiento) y sistema.
- Tests unitarios de autenticación, entitlements, metadatos, paquetes, Proton,
  compatibilidad, rutas, recomendados de tienda, últimos jugados, respaldo de
  biblioteca Xodus, limpieza de cola de descargas y diagnóstico del adaptador
  (114).
- Verificado en Chromium y en Electron real:
  - La build de producción renderiza con la CSP estricta.
  - La ventana de Microsoft carga en español y muestra el branding de Xbox.
  - Cancelar la ventana de login devuelve el estado a `signed-out`.
  - El endpoint de código de dispositivo responde con un código real y el poll
    devuelve `authorization_pending`; falta completar el login con una cuenta.
  - No se ha completado un login real por falta de credenciales en el entorno
    de desarrollo; el intercambio de tokens no se ha probado extremo a extremo.

## 3. Stack y comandos

| Elemento | Versión |
|---|---|
| Electron | 45.3.0 |
| React / React DOM | 18.3.1 |
| TypeScript | 5.7.2 |
| Vite | 6.4.6 |
| Vitest | 5.1.2 |
| electron-builder | 26.18.1 |

```bash
npm install         # el postinstall ejecuta install-electron (~130 MB)
npm run dev         # Vite + Electron (LINUXBOX_DEV=1)
npm run build       # tsc main/preload + bundle renderer
npm run preview     # build + Electron producción
npm run typecheck
npm test
```

`overrides` fija `tar@^8.1.2` y `minimatch@^11.0.10` para cerrar avisos
transitivos de las herramientas de build (`npm audit` → 0). Verificado con
tests, build y AppImage. `npm audit fix --force` había roto la combinación
Vitest/Vite al dejar Vitest 5 con Vite 6.0.7; no repetirlo sin comprobar
`npm run typecheck`, `npm test` y el empaquetado.

Electron 45 ya no descarga su binario desde el `postinstall` del propio paquete
de Electron; por eso el `postinstall` de este proyecto ejecuta
`install-electron`. Si se instala con `--ignore-scripts`, hay que ejecutar
`npx install-electron` antes de arrancar.

- `npm run dev:renderer` sirve solo el renderer en `127.0.0.1:5173`.
- El renderer se puede abrir en un navegador normal: `src/renderer/lib/api.ts`
  crea una API de preview con datos simulados si `window.linuxbox` no existe.
- La build de producción inyecta la CSP desde `vite.config.ts`; en desarrollo no
  se inyecta para no romper HMR.

## 4. Estructura

```
src/
├── main/
│   ├── index.ts           # app, ventana, IPC, allowlist externa, seguridad
│   ├── auth.ts            # AuthManager: login, refresh, persistencia, perfiles
│   ├── auth-protocol.ts   # URLs OAuth, allowlist, parseo, errores XSTS
│   ├── auth-protocol.test.ts
│   ├── persistence.ts     # lectura/escritura JSON atómica (0600)
│   ├── library.ts         # servicio de comprados, caché e IPC
│   ├── library-parse.ts   # entitlements + Display Catalog (puro/testeable)
│   ├── library-parse.test.ts
│   ├── installs.ts        # discos, carpetas, cola, Xodus e IPC
│   ├── install-marker.ts  # marcador y validación de desinstalación
│   ├── install-utils.ts   # montajes y validación de rutas (puro/testeable)
│   ├── install-utils.test.ts
│   ├── proton.ts          # descubrimiento de compatibilitytools.d
│   ├── proton.test.ts
│   ├── game-config.ts     # Proton elegido por juego
│   ├── appx-package.ts    # identidad y nombre de paquete MSIX
│   ├── appx-package.test.ts
│   ├── game-compatibility.ts # GDK, EAC, BattlEye y ejecutable
│   ├── game-compatibility.test.ts
│   ├── game-launch.ts     # wrapper de Proton/GDK, proceso y logs
│   ├── game-launch.test.ts
│   ├── xodus-runtime.ts   # ADAPTADOR TEMPORAL del runtime GDK y xodus-service
│   ├── xodus-runtime.test.ts
│   ├── xodus-backend.ts   # ADAPTADOR TEMPORAL de xodus-cli
│   ├── xodus-backend.test.ts
│   ├── store-package.ts   # resolución nativa (en reserva)
│   ├── store-recommendations.ts # feed público TopPaid, caché y saneado
│   ├── xodus-library.ts   # respaldo temporal de entitlements vía xodus-cli
│   ├── downloader.ts      # descarga nativa (en reserva)
│   ├── license.ts         # sonda nativa de licencia (en reserva)
│   └── window-state.ts    # bounds/maximizado con validación de pantalla
├── preload/index.cts      # contextBridge; único canal renderer<->main
├── renderer/
│   ├── App.tsx            # navegación, modales, toasts, snapshot
│   ├── components/        # AuthDialog, GameDetails, Modal, Rail, Titlebar...
│   ├── pages/             # Home, Store, Library, Downloads, Settings
│   ├── data/catalog.ts    # GAMES demo de «Descubre algo nuevo», categorías
│   ├── lib/               # api, useSnapshot, formatos, recent-games
│   ├── styles/            # tokens, base, layout, componentes, páginas, auth
│   └── assets/art/*.svg   # arte original de los juegos demo
└── shared/types.ts        # AppSnapshot, AuthState, LibraryState, LauncherApi
```

## 5. Diseño de la interfaz

Dirección: **panel de consola / signal deck**, no un dashboard web genérico.

- Paleta importada del archivo de Figma «Sin título» (nodo `0:1`):
  `--void #131010`, `--deck #131010`, `--panel #232323`,
  `--panel-2 #2d2828`, `--panel-3 #363030`,
  `--signal #d9d9d9`, `--text #ffffff`, `--muted #b9b4b4`, `--dim #7b7474`.
  Los estados usan `--amber #c7b18a` y `--danger #d99a92`.
- Tipografía: **Saira Condensed** para títulos y títulos de juego,
  **Archivo Variable** para UI/cuerpo, **IBM Plex Mono** para lecturas técnicas.
- Layout: titlebar de 42 px + rail vertical de 96 px + contenido full-bleed.
  En viewports estrechos el rail pasa a barra inferior.
- Motivos propios:
  - Rail con “blade” claro en la pestaña activa.
  - Esquina clara que aparece en las carátulas al hacer hover.
  - Hero a sangre con degradado lateral, sin tarjetas redondeadas.
  - Controles de ventana agrupados sobre `--panel-2`, como en la referencia.
  - Seams de 1 px y radios de 2–3 px; el arte aporta el color.
- Motion: una entrada de página (fade + 8 px), hover de arte, modales. Se
  respeta `prefers-reduced-motion` y el ajuste “Reducir movimiento”.
- El arte es SVG original, con degradados, siluetas y grano. No usar imágenes
  externas ni assets de terceros sin licencia.
- Puntos de ajuste: `src/renderer/styles/tokens.css`,
  `src/renderer/styles/pages.css`, `src/renderer/data/catalog.ts`,
  `src/shared/i18n.ts`, `src/renderer/lib/i18n.tsx` y
  `src/renderer/data/demo-i18n.ts`.

## 6. Autenticación Microsoft / Xbox

### 6.1 Decisión de diseño

El launcher de referencia (Nexus) delega el login en
`xodus-cli --external-webview-stdio`.
Esta implementación **no tiene backend todavía**, así que hace el flujo web
directamente desde Electron con un cliente público de Xbox:

```ts
XBOX_CLIENT_ID = '0000000048093EE3' // web; override: LINUXBOX_XBOX_CLIENT_ID
XBOX_DEVICE_CLIENT_ID = '00000000497C1B94' // device code; override: LINUXBOX_XBOX_DEVICE_CLIENT_ID
SCOPE = 'service::user.auth.xboxlive.com::MBI_SSL'
REDIRECT = 'https://login.live.com/oauth20_desktop.srf'
response_type = 'token' // implicit flow, tokens en el fragmento
```

El cliente es público (sin secreto) y es el que usa el flujo web de Xbox. Esto es
suficiente para desarrollo. **Antes de distribuir**, revisar términos de
Microsoft y valorar un cliente propio/backend. No inventar client IDs ni añadir
secretos al binario.

### 6.2 Flujo de código de dispositivo (recomendado para passkeys)

- `loginWithDeviceCode()` en `AuthManager`.
- Pide un código con `POST https://login.live.com/oauth20_connect.srf` usando
  `XBOX_DEVICE_CLIENT_ID` (`00000000497C1B94`, override
  `LINUXBOX_XBOX_DEVICE_CLIENT_ID`): `{client_id, scope, response_type:
  'device_code'}`. El cliente web `0000000048093EE3` se reserva para el flujo
  implícito de la ventana/URL manual.
- Valida la respuesta con `parseDeviceCodeResponse()` y
  `isAllowedDeviceVerificationUri()` (solo HTTPS de Microsoft).
- Muestra el `user_code`, lo copia al portapapeles y abre
  `https://www.microsoft.com/link` en el navegador real.
- Sondea `https://login.live.com/oauth20_token.srf` con
  `grant_type=urn:ietf:params:oauth:grant-type:device_code` cada
  `interval` segundos. Maneja `authorization_pending`, `slow_down`
  (aumenta 5 s), `expired_token`, `access_denied` y errores de red transitorios.
- El `device_code` **nunca se envía al renderer**: el estado expone solo
  `userCode`, `verificationUri`, `expiresAt`, `browserOpened` y `copied`.
- Al aprobarse, usa el mismo `createSession()` (XBL → XSTS → perfil) y
  `commitSession()` que el resto de flujos.
- `sessionEpoch` invalida el poll si se cancela, se cierra sesión o se inicia
  otro login.
- Este flujo es la solución para Windows Hello/passkeys: el diálogo nativo lo
  gestiona el navegador del sistema, no Electron.
- El código puede completarse en **otro dispositivo** (móvil u otro PC) donde
  esté configurado el passkey; el poll del launcher no depende del navegador
  local. Si Microsoft muestra un fallo de passkey, la página ofrece
  `Sign in another way` / `Otra forma de iniciar sesión`.

### 6.3 Flujo de la ventana embebida

`AuthManager` (`src/main/auth.ts`):

1. `login()`:
   - Genera `state = randomUUID()` y lo guarda en `pendingState`.
   - Crea una `BrowserWindow` modal hija de la principal con partición
     `linuxbox-auth-<uuid>` (efímera), `sandbox: true`, sin Node, sin preload.
   - Permisos y descargas denegados. `setWindowOpenHandler` deniega popups.
   - User-Agent Chrome de Linux (sin token de Electron) para que Microsoft no
     rechace el navegador.
   - Carga `buildAuthorizeUrl(state)`.
   - Intercepta `will-redirect`, `will-navigate` y `did-navigate`.
     - Si la URL es el redirect esperado, extrae tokens, valida `state` y cierra.
     - Si es otro host fuera de la allowlist, bloquea la navegación.
   - Timeout de 10 min. Cerrar la ventana cancela. Cookies/caché se limpian.
   - Cerrar durante la carga aborta `loadURL` con `ERR_ABORTED`; ese caso se
     trata como cancelación, nunca como error de red.
   - En Linux, Electron no puede mostrar el selector nativo de Windows Hello
     (cara, huella, PIN o llave de seguridad). Esa ventana no debe ser la ruta
     recomendada para cuentas con passkeys; el flujo de código de dispositivo es
     la alternativa soportada.
2. `createSession()`:
   - Microsoft token → `user.auth.xboxlive.com`. El formato del ticket se elige
     según el token: `t=` para tokens MSA clásicos (no empiezan por `eyJ`) y
     `d=` para JWT (`eyJ...`). Se dejan `d=`/`t=` y el token sin prefijo como
     fallbacks; si todos fallan, el error incluye el HTTP status (sin exponer el
     token).
   - XBL token → `xsts.auth.xboxlive.com` (Sandbox `RETAIL`,
     RelyingParty `http://xboxlive.com`).
   - XSTS → `profile.xboxlive.com` con `XBL3.0 x=<uhs>;<xsts>` y
     `x-xbl-contract-version: 3`.
   - Construye `StoredSession` con tokens, `savedAt` y perfil.
3. `commitSession()`:
   - Guarda el perfil y los tokens cifrados si `safeStorage` está sano.
   - Emite el snapshot al renderer; el renderer nunca recibe tokens.
4. `refresh()`:
   - Al arrancar, si hay sesión cifrada, la restaura y refresca en segundo plano.
   - Si el refresh falla por red, conserva el perfil cacheado.
   - Si falla por token (`invalid_grant`), borra la sesión y pide login.
   - Un contador `sessionEpoch` invalida los refresh en vuelo cuando se hace
     login/logout; un refresh viejo no puede resucitar una sesión cerrada.
5. `logout()`:
   - Cierra la ventana de login si existe, borra `account.v1` y emite
     `signed-out`.

### 6.4 Fallback de navegador con URL

`loginWithBrowser()` genera un nuevo `state`, abre `buildAuthorizeUrl(state)` con
`shell.openExternal` y deja el diálogo en modo “pegar URL”. El usuario copia la
dirección final del navegador; `submitBrowserCode()` la parsea, valida `state`,
intercambia tokens y cierra el modo navegador. Es el tercer recurso, para
compatibilidad cuando el flujo de código de dispositivo no esté disponible.
**Nunca loggear esa URL**: contiene tokens.

### 6.5 Persistencia y rutas

- `app.setPath('userData', <appData>/linuxbox-launcher)`. **No usar
  `xodus-nexus`**: esa carpeta pertenece a la instalación existente de Nexus y
  contiene datos reales del usuario. El antiguo perfil de pruebas
  `nexus-launcher` se renombró a `linuxbox-launcher` al separar los proyectos.
- Ficheros propios:
  - `~/.config/linuxbox-launcher/account.v1` — envelope
    `{version: 1, ciphertext}`; el JSON interno va cifrado con `safeStorage`.
  - `~/.config/linuxbox-launcher/settings.json` — preferencias (reduce motion).
  - `~/.config/linuxbox-launcher/window-state.json` — bounds/maximizado.
- La sesión guarda `clientId` (cliente que emitió el refresh token) para que un
  login de código de dispositivo se refresque con el mismo cliente y no con el
  web.
- `safeStorage`:
  - Si `isEncryptionAvailable()` es false o el backend es `basic_text`, no se
    escribe nada. `sessionPersisted: false` y la UI avisa.
  - `writeJsonAtomic` escribe con modo `0600` y `rename` atómico.
- En el entorno de pruebas actual no hay llavero detectado: la sesión es solo en
  memoria. No interpretar eso como un fallo del login.

### 6.6 Errores mapeados

- `access_denied` → cancelación.
- `invalid_grant` → sesión expirada.
- XSTS:
  - `2148916233` → cuenta sin perfil de Xbox.
  - `2148916235` → región no soportada.
  - `2148916234` → términos pendientes.
  - `2148916227/29` → cuenta suspendida.
  - `2148916236/37/38` → cuenta infantil / familia.
- Red: mensaje específico de conexión.
- Errores desconocidos: mensaje genérico, sin filtrar cuerpos de respuesta.

## 7. IPC y seguridad

Canales `invoke`:

- `app:get-snapshot`
- `auth:login`, `auth:login-browser`, `auth:submit-browser-code`,
  `auth:cancel`, `auth:logout`, `auth:refresh`
- `settings:update`
- `window:is-maximized`, `window:toggle-maximize`, `open-external`

Canales `send`:

- `window:minimize`, `window:close`

Push main → renderer:

- `snapshot` — `AppSnapshot` completo (incluye `auth`, `settings`, versión,
  plataforma, arquitectura, storage de sesión).

Seguridad:

- `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`,
  `webSecurity: true`.
- Preload solo expone métodos tipados; no expone `ipcRenderer` ni `require`.
- La ventana principal bloquea `will-navigate` y `will-attach-webview`.
- `openExternal` solo acepta HTTPS de `xbox.com`/`microsoft.com`.
- CSP de producción:
  `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline';
  img-src 'self' data: https://*.xboxlive.com https://*.microsoft.com
  https://store-images.s-microsoft.com; font-src 'self'; connect-src 'self';
  object-src 'none'; base-uri 'none'; form-action 'none';
  frame-ancestors 'none'`.
- El login usa una partición distinta y la limpia; el renderer nunca ve tokens.
- No loggear tokens, URLs de callback, cookies ni datos de cuenta.

## 8. Inicio, tienda de recomendados, descarga e instalación

### Inicio: últimos jugados
- `src/renderer/lib/recent-games.ts` recibe `library`, `installs`,
  `gameConfigs` y `runningGames`, y devuelve hasta 3 juegos reales.
- Solo entran juegos con `lastPlayedAt` válido en `game-config.json` y que
  existan en la biblioteca o en una instalación `game` con estado `installed`;
  los addons y las entradas huérfanas se descartan.
- `HomePage` usa el juego más reciente como hero (portada recortada, fondo
  desenfocado, tiempo relativo) y la misma lista en «Últimos jugados». Cada
  tarjeta permite Jugar, Detener o abrir la biblioteca.
- Si no hay partidas, el hero muestra una bienvenida y la estantería un estado
  vacío. `formatLastPlayed()` produce etiquetas como «hace 2 horas», «ayer» o
  «hace 3 días».
- «Descubre algo nuevo» sigue usando el catálogo demo; no se mezcla con las
  partidas reales.

### Tienda de recomendados
- `src/main/store-recommendations.ts` usa el endpoint público
  `apps.microsoft.com/api/Reco/GetComputedProductsList` con
  `listName=TopPaid`, dos páginas de 12 y un máximo de 15 juegos.
- El mercado sale de la región del sistema (`Intl`/locale de Electron, `es-ES`
  en el equipo de pruebas); el idioma sale de `Settings.language` para que la
  tienda siga el selector aunque el mercado/precio no cambie. `storeLocale()`
  normaliza variantes como `es-419`, `en-GB` o `en-ES`.
- Se descartan demos, trials y ofertas con precio 0 sin Game Pass; se deduplica
  por `productId`. Los textos, IDs, imágenes, precios y enlaces se sanean.
- Solo se aceptan imágenes de `store-images.s-microsoft.com` y enlaces HTTPS de
  `xbox.com`/`apps.microsoft.com`. Si falta el enlace, se usa
  `https://apps.microsoft.com/detail/<productId>`.
- Los descuentos se detectan solo cuando hay un precio actual y un original
  coherentes (`msrp > price`) o un `strikethroughPrice` distinto del actual. El
  porcentaje se redondea con `(1 - price/msrp) * 100`; si no se puede calcular,
  se muestra «Oferta» sin inventar un porcentaje.
- Caché en memoria de 10 minutos y en disco
  `~/.config/linuxbox-launcher/store-recommendations.json` (0600). Si la
  actualización falla, se devuelve la última selección con `stale: true` y el
  error; no se cachea el fallo para que «Reintentar» vuelva a consultar.
- IPC `store:recommendations`; el renderer recibe solo metadatos públicos.
- La UI (`StorePage`) muestra 3 destacados, una cuadrícula y una ficha modal
  con enlace externo. No hay búsqueda, filtros, compra ni instalación.

### Catálogo de «Descubre algo nuevo»
- `src/renderer/data/catalog.ts` contiene 8 juegos ficticios para esa
  estantería y sus fichas de demostración:
  Aether Run, Hollow Crown, Signal Lost, Moss & Machine, Iron Tide,
  Paper Kingdom, Glass Harbor, Warden's Wake.
- Portadas y hero son SVG originales en `src/renderer/assets/art/`.
- Precios, PEGI, estudios y fechas son ficticios.

### Descargas e instalación
- La página de Descargas muestra trabajos reales de `InstallService`:
  - `queued`, `resolving`, `downloading`, `paused`, `installing`,
    `installed`, `error`.
  - Progreso, velocidad, fase del backend, pausa, reanudación y cancelación.
  - Ruta destino y apertura de carpeta.
  - Botón «Limpiar completados»: marca `installed`/`downloaded` con
    `queueClearedAt`, los oculta de Descargas y conserva el registro para
    Biblioteca, Jugar y Desinstalar. No borra archivos ni desinstala.
  - No hay barra de progreso falsa.
- `InstallService`:
  - `/proc/self/mounts` + `fs.statfs` para discos.
  - `dialog.showOpenDialog` para elegir carpeta.
  - Bloquea `/`, `/etc`, `/usr`, `/boot`, `/proc`, `/sys`, `/dev`, `/run`
    (salvo `/run/media`), `/tmp` y `/snap`.
  - Comprueba espacio libre contra `sizeBytes` de Display Catalog.
  - Crea `.linuxbox-install.json`; al terminar guarda `installedAt` y
    `backend: "xodus"`.
  - Al cancelar elimina la carpeta completa del juego.
  - Desinstalar solo actúa sobre trabajos `installed`, valida el marcador y no
    sigue symlinks; no borra el prefijo de Proton ni `game-config.json`.
- **Adaptador de Xodus (deuda técnica):**
  - `xodus-backend.ts` localiza el `xodus-cli` más reciente en
    `~/.config/xodus-nexus/xodus-backends/releases/*/xodus-cli` o usa
    `LINUXBOX_XODUS_CLI`.
  - Ejecuta `xodus-cli streaming <contentId> <carpeta> --progress-json`.
  - Consume líneas `NEXUS_PROGRESS {json}` con `phase`, `completedBytes`,
    `totalBytes`, `bytesPerSecond`, `paused` y `canPause`.
  - Pausa con `SIGTERM`; reanudar relanza el proceso (puede reiniciar la
    descarga). Cancelar mata el proceso y borra la carpeta.
  - Nunca lee tokens ni escribe la configuración de `~/.config/xodus-nexus`;
    solo localiza el ejecutable y el CLI usa su propia sesión.
- **Lanzamiento con Proton:**
  - `ProtonService` escanea solo `compatibilitytools.d`, valida el script
    `proton`, lee el VDF y desambigua nombres duplicados.
  - `GameConfigService` persiste `protonPath`/`protonName` por `productId`.
  - `GameCompatibility` detecta `MicrosoftGame.Config`/GDK, EAC, BattlEye,
    `Microsoft.WindowsAppRuntime`, ejecutable y runtimes de Steam; nivel
    `compatible`/`warning`/`blocked`.
  - UWP/Windows App Runtime se marca `blocked` y desactiva Jugar aunque el
    juego ya esté instalado.
  - `GameLaunchService` genera `wrappers/<productId>.sh`:
    `cd <juego>; exec <proton> waitforexitandrun "$1"`.
  - Ejecuta
    `xodus-cli run <juego> <wrapper> --materialize-exe --exe <exe>` con
    `STEAM_COMPAT_DATA_PATH=~/.local/share/xodus/compatdata/<TitleId>`,
    `STEAM_COMPAT_CLIENT_INSTALL_PATH`, `SteamAppId`, `SteamGameId` y
    `PROTON_EAC_RUNTIME`/`PROTON_BATTLEYE_RUNTIME` si existen.
  - Procesos `detached`; Detener envía SIGINT al grupo y luego SIGKILL.
  - Captura stdout/stderr y `PROTON_LOG=1` en
    `~/.config/linuxbox-launcher/logs`; filtra tokens y muestra el diagnóstico.
  - Un cierre con código 0 en menos de 12 s o un error fatal de Proton se
    convierte en `launchErrors`; el error se muestra en la ficha y como toast.
- **Runtime GDK/Xbox experimental**:
  - `GameCompatibility` marca los MSIXVC/GDK con `requiresXodusRuntime` y
    calcula `packageFullName` desde `<Identity>` de `appxmanifest.xml`.
  - `appx-package.ts` reproduce el publisher id de Windows: SHA-256 UTF-16LE
    del publisher, primeros 8 bytes y base32 Crockford.
  - `xodus-runtime.ts` prefiere el runtime Standard (`nexus`) y deja CachyOS
    como fallback; también acepta `LINUXBOX_XODUS_RUNTIME`.
  - Inicia `xodus-service` en `XDG_RUNTIME_DIR/linuxbox-launcher-xodus`, un
    socket privado que no colisiona con Nexus, y crea un **bridge TCP loopback
    autenticado** (`startXodusBridge`): puerto y clave aleatorios, escucha solo
    en `127.0.0.1`, exige la clave de 32 bytes y hace pipe al socket. El wrapper
    exporta `XODUS_SOCKET`, `XODUS_BRIDGE_PORT` y `XODUS_BRIDGE_KEY`; el runtime
    Standard usa el bridge y ya no necesita AF_UNIX.
  - Prefijo separado `~/.local/share/xodus/compatdata/<TitleId>-xodus`.
  - `registerXodusPackage` importa un `.reg` con `Container`, `Root`,
    `Provider=WineVerifiedXvd-v1`, `Ready` e `InstallationMode`.
  - `prepareXodusBuiltinOverlay` queda como fallback experimental para la
    combinación CachyOS + Standard; el camino normal usa el `xgameruntime` del
    runtime Standard.
  - Sincroniza `xgameruntime.dll`/`libnghttp2.dll` Standard al prefijo y copia
    DXVK/VKD3D del Proton elegido; el wrapper fuerza DXGI y D3D12 nativos. Sin
    `libnghttp2` WinHTTP devuelve `0x8007007e`.
  - Lanza `xodus-cli run ... --materialize-chain` (no `--materialize-exe`,
    que provocaba un page fault en Forza).
  - El selector de Proton pasa a ser “Proton para DXVK/VKD3D”; el juego se
    ejecuta con el `wine` del runtime Standard (CachyOS es opcional).
  - `XODUS_SAVE_SYNC=auto` por defecto; `0` omite la descarga masiva y usa la
    caché local. La ficha expone `GameConfigEntry.cloudSaveSync` mediante
    `setGameCloudSaveSync`.
  - El wrapper exporta `XDG_RUNTIME_DIR`, `PULSE_SERVER` y
    `PIPEWIRE_RUNTIME_DIR` del host para que `winepulse`/`winepipewire`
    encuentren el servidor de audio; `XODUS_SOCKET` sigue privado.
  - Forza supera el page fault, el splash y la autenticación, y llega al menú
    (`INICIAR CARRERA`) con el runtime Standard + bridge. El online sigue sin
    validar; la integración replica la ruta de Nexus y se probará con FH5 y un
    título de control.
- **Ruta nativa en reserva** (no activa):
  - `store-package.ts` resuelve `GetBasePackage` con XSTS de update.
  - `downloader.ts` descarga por rangos con `.part`.
  - `license.ts` comprobó `DeviceEkbRequired`; falta el flujo de dispositivo/EKB.
- **Minecraft for Windows (UWP/MSIX) no arranca**: Proton inicia, pero el
  ejecutable falla con `Windows App Runtime 1.8 (MSIX) ... not available`.
  El diagnóstico se captura y se muestra; no se debe afirmar que el juego
  funciona. Los juegos Win32/MSIXVC que no dependan de MSIX pueden funcionar.
- No marcar como instalado si el proceso de Xodus no termina con código 0.

## 9. Verificación realizada

- `npm run typecheck` ✅
- `npm test` ✅ 114 tests
- `npm run build` ✅
- Inicio (2026-12-03) ✅: con datos de prueba (FH5, Cyberpunk y Sea of Thieves)
  el hero mostró la partida más reciente, la estantería ordenó por fecha,
  mostró Jugar/Biblioteca/Detener y las imágenes cargaron. También se verificó
  el estado de bienvenida sin partidas.
- Esquema de color Figma (2026-12-03) ✅: paleta `#131010`/`#232323`/`#2d2828`/
  `#d9d9d9`/blanco aplicada a tokens, chrome, rail, controles, botones, modales,
  biblioteca, tienda e inicio. Verificado con capturas de Inicio y Biblioteca.
- Descargas (2026-12-03) ✅: con trabajos `installed`/`downloaded` y uno
  `paused`, la UI mostró «Limpiar completados»; el test del servicio comprobó
  que oculta los completados y conserva el registro para Biblioteca.
- Tienda de recomendados (2026-12-03) ✅: el feed real `TopPaid` con
  `es-ES` devolvió 15 juegos con carátula y hero, 6 de ellos con descuento
  (Forza Horizon 6/5, Flight Simulator 2024, GTA V + Shark Card, FH6 Premium y
  Fallout 76). La UI de Electron mostró 15 tarjetas, todas las imágenes
  cargadas, precios actuales/originales, el modal y el enlace externo. La caché
  `store-recommendations.json` se escribió con modo 0600.
- Renderer en Chromium (1440×900, 1280×800, 900×760) ✅
- Electron real (Wayland, ventana maximizada) ✅: preload, IPC, snapshot,
  actualización de settings, CSP y arte.
- Ventana de Microsoft real ✅: carga `login.live.com` en español, con branding
  Xbox. Cancelar → `signed-out` y tokens no persistidos.
- Flujo de código de dispositivo verificado ✅:
  - `oauth20_connect.srf` devolvió un `user_code`/`device_code` real.
  - `oauth20_token.srf` respondió `authorization_pending` al sondear.
  - El diálogo real mostró el código, lo copió al portapapeles y abrió
    `https://www.microsoft.com/link` con `browserOpened: true`.
  - El renderer recibió solo `userCode`, `verificationUri`, `expiresAt`,
    `browserOpened` y `copied`; nunca el `device_code`.
- Login real verificado con la cuenta `Danieltecno200`: refresh, gamertag,
  avatar, perfil y biblioteca.
- Biblioteca (2026-12-03):
  - Los endpoints simples `collections/.../browse`, `purchase/.../entitlements`
    e `inventory` devolvieron 403/404 con el X-token estándar. No son la ruta
    fiable para un cliente.
  - `b2bLicensePreview` con el token Collections directo devuelve **400
    MalformedParameter** en `Beneficiaries`; el formato esperado es un User
    Collections ID/delegated auth, no un token MSA personal. La variante
    consumer con XBL3 devuelve `200` con `items: []`.
  - Esa respuesta vacía sobrescribió `library.json` con `games: []`; se guardó
    una copia en `library.json.before-fix`.
  - El respaldo `xodus-cli library --json --market US` devolvió 64
    entitlements; tras Display Catalog quedaron **17 juegos de PC**, incluido
    Forza Horizon 5 (`9NNX1VVR3KNQ`, MSIXVC). La caché real se repobló.
  - `LibraryPage` fusiona la caché con `installs.json`; Forza Horizon 5
    aparece como instalado aunque Store no responda.
  - UI real: 17 juegos, 9 disponibles y 8 no disponibles; Forza Horizon 5 está
    en Disponibles y no aparece en No disponibles. La búsqueda se combina con
    el filtro.
  - `user.auth` y XSTS para licensing funcionan con la sesión actual. El XSTS de
    licensing no incluye `xid`; exigir XUID ahí provocaba el error “respuesta
    incompleta”, ya corregido.
  - Tamaños de descarga leídos de Display Catalog: Forza Horizon 5 159,9 GB,
    Flight Simulator 2024 10,8 GB, Minecraft for Windows 2,1 GB.
- Instalación con adaptador de Xodus (verificada en Electron real):
  - El diálogo lista `/home`, el disco extraíble, `/` y `/boot` (estos dos como
    solo lectura), con espacio libre real.
  - Ruta por defecto `~/Games/Linuxbox/<juego>`; el selector de disco actualiza
    la ruta a `<montaje>/Linuxbox/<juego>`.
  - **Minecraft Launcher (10,6 MB) se instaló completo** con
    `xodus-cli streaming`: se extrajeron `Minecraft.exe`, `appxmanifest.xml`,
    DLLs y recursos, y el marcador guardó `installedAt` y
    `backend: "xodus"`.
  - La UI mostró “Backend Xodus”, fases `metadata`/`downloading`/`complete`,
    progreso y estado **Instalado**; la fila de Biblioteca pasó a
    **Abrir carpeta**.
  - Pausar mató el proceso de Xodus y reanudar lo relanzó; cancelar eliminó la
    carpeta completa.
  - Minecraft for Windows se usó antes para probar la ruta nativa: 141 MB por
    el CDN, pausa/reanudación por rangos y cancelación.
  - `GetBasePackage` devolvió el `.msixvc` real de Minecraft (2.087.256.064
    bytes) y de Forza (159.934.996.480 bytes).
  - `license.ts` devolvió `DeviceEkbRequired` en la ruta nativa.
  - Candy Crush (AppxBundle) no está publicado en `packagespc` y muestra
    “Microsoft no encontró un paquete descargable”.
  - Forza quedó deshabilitado con el mensaje de espacio insuficiente (53,7 GB
    libres frente a 159,9 GB necesarios).
  - Rutas del sistema y juegos ajenos a la biblioteca se rechazan.
- Lanzamiento con Proton (verificado en Electron real):
  - El descubrimiento encontró 10 herramientas en `compatibilitytools.d`;
    `DW-Proton Latest` duplicado se desambiguó con su carpeta.
  - La ficha de Minecraft mostró el selector con `Automático — GE-Proton11-12`,
    la advertencia de Microsoft Store/GDK y los botones Jugar/Abrir carpeta.
  - Elegir GE-Proton11-6 guardó `game-config.json`; Jugar cambió la fila a
    **Detener** y el panel a **Juego en ejecución**.
  - El wrapper recibió `waitforexitandrun` y el ejecutable materializado; el
    entorno incluía `STEAM_COMPAT_DATA_PATH` y el prefijo de Xodus.
  - Minecraft se cerró con el diagnóstico real de Windows App Runtime 1.8; la
    ficha mostró el error persistente y el registro lo incluyó.
  - Cambiar entre GE-Proton11-12 y 11-6 reutilizó el prefijo de Xodus y Proton
    avisó de que lo actualizaba.
  - El lanzamiento de un juego Win32 real no se pudo validar porque el único
    juego instalado es UWP/MSIX.
- Filtro de compatibilidad previo (verificado en Electron real):
  - La biblioteca marcó **Minecraft for Windows** (`Microsoft.WindowsAppRuntime.1.8`)
    y **Candy Crush** (`AppxBundle`) como `installable: false`.
  - **Forza Horizon 5** (MSIXVC, solo VCLibs) siguió mostrando Instalar.
  - Minecraft instalado mostró `No compatible` + Abrir carpeta, sin Jugar; la
    ficha explicó el motivo y Jugar quedó deshabilitado.
  - Candy Crush mostró No compatible y el botón Instalar deshabilitado.
  - Descargas mostró `No compatible` en lugar de Jugar para Minecraft.
- Desinstalación (verificada en Electron real con una instalación de prueba de
  Forza Horizon 5):
  - La ficha mostró Desinstalar; el diálogo mostró el título, la ruta, el aviso
    de conservar Proton y los botones Cancelar/Desinstalar.
  - Cancelar cerró el diálogo sin tocar la carpeta.
  - Confirmar eliminó la carpeta, vació `installs.json`, cerró el diálogo y la
    fila pasó de Jugar/Abrir carpeta a Instalar.
  - Desde Descargas, el panel instalado mostró Desinstalar y tras confirmar
    quedó el estado vacío “No hay instalaciones preparadas”.
  - Tests de `inspectInstallTarget`: marcador válido, carpeta ausente, marcador
    ajeno/ausente, symlink y archivo no-directorio.
- Runtime GDK con Forza Horizon 5 (histórico, 2026-11-29):
  - El page fault original (`ForzaHorizon5.exe+0x4f43b30`) desaparece.
  - `xgameruntime.dll` carga, el paquete MSIXVC se registra y vkd3d-proton crea
    la swapchain 1600×900.
  - `nexus` (runtime actual) fallaba con
    `Tickets.h::get_rps_tickets ... hr 0x8007273f`; `nexus-cachyos` conecta con
    `xodus-service` y completa las peticiones (`Verification successful`).
  - Debe usarse `XDG_RUNTIME_DIR` privado y no definir `XODUS_SOCKET` ni
    `WINE_HOST_XDG_RUNTIME_DIR` manualmente; con esas variables el socket no
    conectaba.
  - `--materialize-chain` es obligatorio; `--materialize-exe` crashea antes de
    vkd3d.
  - `HttpClient 0x8007007e` era `libnghttp2.dll` ausente en el prefijo
    migrado. Al copiarla desde `nexus-cachyos`, el error desaparece; Forza
    llega a vkd3d, crea la swapchain, muestra el splash y sigue consumiendo CPU.
  - Histórico: el juego se quedaba atascado en el splash y no llegaba al menú
    con la configuración de esa fecha. La verificación 2026-11-30 con el runtime
    mixto sí llega al menú.
  - La app muestra `Runtime Xbox (Xodus)` y mantiene el estado Detener; el
    filtro de logs elimina el spam de bcrypt.
- Runtime GDK mixto con Forza Horizon 5 (2026-11-30, verificación manual):
  - El error `Tickets.h::get_rps_tickets ... hr 0x8007273f` era
    `WSAEAFNOSUPPORT`: el `ws2_32` del runtime Standard no implementa AF_UNIX;
    el de `nexus-cachyos` sí (`{ family AF_UNIX, path %s }`).
  - La combinación que funciona es Wine `nexus-cachyos` + `xgameruntime`
    Standard en overlay builtin (`xgameruntime=b`) + `XODUS_SOCKET` absoluto +
    `XODUS_SAVE_SYNC` configurable (`1` por defecto).
  - Forza supera el splash, autentica `DANIELTECNO200` y llega al menú
    (`INICIAR CARRERA`) a los ~90 s.
  - La primera sincronización masiva con la caché vacía puede tardar >12 min;
    con la caché tibia y `XODUS_SAVE_SYNC=auto` el sync descargó 0/subió 1 y el
    juego llegó al menú de configuración en ~3-5 min. La ficha permite
    desactivarla si la espera es excesiva.
  - Audio verificado con `pactl`: el juego crea sink inputs
    `ForzaHorizon5.exe` (audio stream #2/#3/#5) en el sink por defecto, sin
    mute. El `XDG_RUNTIME_DIR` privado ocultaba `/run/user/1000`; el wrapper
    ahora exporta el runtime real para audio/DBus.
  - Opciones de lanzamiento: parser de comillas/escapes y wrappers de Proton y
    GDK con argumentos citados; persistidas por juego en `game-config.json`.
  - `npm run typecheck` ✅, `npm test` ✅ 114 tests, `npm run build` ✅.
- Runtime GDK Standard + bridge TCP (2026-11-30, integración):
  - `startXodusBridge` crea el listener TCP autenticado en `127.0.0.1` y
    `XodusServiceManager` devuelve `bridgePort`/`bridgeKey`; el wrapper exporta
    `XODUS_BRIDGE_PORT`/`XODUS_BRIDGE_KEY`.
  - `findXodusRuntime` prioriza el runtime Standard; `XODUS_SAVE_SYNC=auto` por
    defecto. Los tests del bridge y de los wrappers pasan (114 en total).
  - Prueba de ejecución FH5 (2026-11-30): el bridge TCP conectó, no hubo
    `get_rps_tickets`/AF_UNIX, el sync completó (`downloaded 0 uploaded 1`) y
    el juego llegó a una cinemática. Se quedó en “CONTACTANDO CON EL SERVIDOR /
    Estableciendo contacto con la Tienda” durante >5 min.
  - El prefijo `7900c3c7-xodus` fue creado por CachyOS; con Standard Wine
    apareció un flood `setupapi:create_dest_file ... error=80` (archivos ya
    existentes). Próximo test: prefijo Standard limpio, `XODUS_ACCOUNT_HASH` y
    logs debug de `xodus-service`. El online de FH5 sigue sin validar; el
    bridge no es el bloqueo.

## 10. Deuda técnica y siguientes fases

Prioridad sugerida:

1. **Sustituir el adaptador de Xodus (prioridad máxima)**:
   - `xodus-backend.ts` (streaming) y `game-launch.ts` (`run` + wrapper Proton)
     son adaptadores temporales aprobados por el usuario. **No se deben
     distribuir así.**
   - Implementar de forma nativa `deviceaddcredential.srf` + `RST2.srf` con
     RSA/CLEP y WS-Trust, o el flujo equivalente que Microsoft acepte.
   - Implementar la materialización del ejecutable y el lanzamiento con Proton
     sin `xodus-cli run`.
   - Mantener la ruta nativa `store-package.ts`/`downloader.ts`/`license.ts`
     como base y eliminar la dependencia de `xodus-cli`.
   - Documentar el cambio en README y no presentar la integración como
     definitiva.
2. **Helper nativo Rust para MSIXVC/XVC**: parseo, descifrado y extracción con
   las content keys de la licencia. El usuario aprobó un binario auxiliar dentro
   de Linuxbox, sin depender de Nexus/Xodus.
3. **Runtime de lanzamiento**:
   - Windows App Runtime 1.8/MSIX para juegos UWP: Minecraft for Windows falla
     actualmente. Si no se puede instalar de forma fiable, clasificar los
     UWP/MSIX como no compatibles y no ofrecer Jugar.
   - GDK/Xbox: el runtime Standard + bridge TCP (`XODUS_BRIDGE_PORT/KEY` +
     `XODUS_SAVE_SYNC=auto`) lleva Forza al menú y alinea el transporte con
     Nexus. Pendiente validar online y partida completa.
   - Prefijo: valorar prefijos separados por versión de Proton o un botón para
     reiniciar el prefijo de Xodus al cambiar de versión.
   - Añadir una opción explícita para borrar el prefijo de Proton al
     desinstalar; por ahora se conserva para proteger partidas/configuración.
   - Instalar/verificar runtimes de EAC/BattlEye desde Steam; no eludir
     anticheat de kernel.
   - Dependencias VC++, accesos directos y lanzamiento de juegos Win32 reales.
4. Añadir tests unitarios para `AuthManager` con `net.fetch` mockeado (estado,
   refresh, errores, persistencia).
5. Ampliar la tienda con búsqueda, compra e instalación, y conectar «Descubre
   algo nuevo» al catálogo real; el destacado y «Últimos jugados» ya usan
   partidas reales y la tienda usa el feed público `TopPaid`.
6. Revisar traducciones de mensajes dinámicos y de contenido de terceros;
   valorar Tolgee u otro formato si el catálogo sigue creciendo.
7. Añadir pruebas E2E del shell (ventana, cancelación de login y persistencia de
   ajustes); la sincronización de `maximize`/`unmaximize` ya está implementada.
8. Diagnóstico de llavero: mostrar backend seleccionado (`gnome-libsecret`,
   `kwallet`, `basic_text`) para ayudar a depurar persistencia en Linux.
9. Empaquetado AppImage y prueba de instalación/desinstalación. El `appId` es
   `org.linuxbox.launcher`, el ejecutable `linuxbox-launcher` y el perfil de
   usuario `linuxbox-launcher`, independientes de Nexus/Xodus.
10. **Passkeys/Windows Hello: resuelto (2026-12-04).** El flujo de código de
    dispositivo se verificó contra el endpoint real y se completó un login real
    con la cuenta `Danieltecno200` en un perfil temporal: la sesión quedó en
    `signed-in`, `account.v1` se escribió con modo `0600` y el perfil temporal se
    eliminó después. La UI prioriza el navegador, permite pasar al método manual
    desde la pantalla de espera y la página de Microsoft sigue el idioma de la
    interfaz. Tests de la URL y del fallback añadidos; el fallback está
    documentado en el README. La sesión real del usuario no se tocó.

## 11. Decisiones y trampas

- **Linuxbox es independiente de Nexus/Xodus.** No reutilizar nombres, `appId`,
  ejecutable ni `userData` de Nexus. El perfil propio es
  `<appData>/linuxbox-launcher`; el antiguo `nexus-launcher` de las pruebas se
  renombró al separar la identidad.
- **No cambiar `userData` a `xodus-nexus`.** Durante el desarrollo se detectó
  que esa carpeta es del launcher Nexus existente (contiene
  `launcher-state.json`, `xbox-profile.json`, backends, sesiones y cookies
  reales). Se limpiaron solo los archivos creados por esta app (`settings.json`,
  `window-state.json`, temporales y `DevToolsActivePort`). El `window-state.json`
  original del launcher Nexus se perdió y se eliminó para que lo regenere; el
  resto de datos reales quedó intacto. No repetir pruebas usando ese perfil.
- **No usar el cliente `00000000402b5328`** (Minecraft) para el flujo web; el
  cliente web es `0000000048093EE3` y el de código de dispositivo
  `00000000497C1B94`. Son identificadores públicos, no secretos; no añadir
  `client_secret`.
- **OAuth implícito**: los tokens llegan en el fragmento. El `state` es
  obligatorio para evitar login CSRF. Nunca aceptar callbacks sin `state`.
- **Prefijo de `RpsTicket`**: no asumir `d=`. Los tokens MSA clásicos del flujo
  de código de dispositivo no son JWT y Xbox espera `t=<token>`; los JWT
  (`eyJ...`) esperan `d=<token>`. `rpsTicketCandidates()` elige el orden y deja
  los otros formatos como fallback. Un `d=` en un token clásico produce HTTP
  401. No registrar el token; conservar solo el status/`XErr`.
- **Clientes separados**: el flujo web/implícito usa `0000000048093EE3`
  (`XBOX_CLIENT_ID`); el flujo de código usa `00000000497C1B94`
  (`XBOX_DEVICE_CLIENT_ID`). No mezclarlos: el refresh token de un cliente no se
  puede refrescar con el otro. La sesión guarda `clientId`.
- **HTTP 403 en user.auth**: puede ser cuenta sin perfil de Xbox, cuenta de
  trabajo/escuela, menor de edad sin familia o cuenta restringida; también un
  cliente de dispositivo no autorizado. El mensaje de UI lo explica; el método
  manual de URL sirve para comprobar si es la cuenta. No reintentar en bucle:
  Xbox puede limitar la tasa.
- **`safeStorage` no es cifrado en Linux si cae a `basic_text`**. Rechazarlo.
- **No añadir hosts a la allowlist sin justificación**. Microsoft puede usar
  hosts nuevos; si un flujo legítimo se bloquea, añadir el host exacto y probar.
- **No registrar la URL del callback** (contiene tokens). Tampoco la del
  fallback de navegador.
- **`ERR_ABORTED` no es un fallo de red**. Al cerrar la ventana de login,
  `loadURL` puede rechazar porque la carga se abortó. El handler espera un poco
  y comprueba `closing`/`settled`; si no, mostraría un error falso al cancelar.
- **Windows Hello/passkeys no se implementan dentro de Electron**. La ventana
  embebida no puede abrir el selector nativo de cara/huella/PIN/llave en Linux.
  La solución es `loginWithDeviceCode()`: el navegador real gestiona el diálogo.
  No intentar simularlo con popups ni inyectar UI en la página de Microsoft.
- **No enviar el `device_code` de Microsoft al renderer**. Solo el `user_code`
  visible, la URL de verificación y la caducidad. El `device_code` es el secreto
  que canjea el token y vive únicamente en el proceso principal.
- **No habilitar popups** en la ventana de login; para passkeys/Windows Hello
  usar el flujo de código de dispositivo, que se ejecuta en el navegador real.
- **No usar `nodeIntegration` ni `webSecurity: false`** para “arreglar” el
  login.
- **No mezclar el catálogo demo con los datos reales de Inicio**: el destacado,
  «Últimos jugados», Tienda, Biblioteca y Descargas usan datos reales;
  «Descubre algo nuevo» y sus fichas siguen siendo demostración. No reutilizar
  los juegos ficticios como si fueran productos de Microsoft Store.
- **El feed de recomendados es público pero no documentado**:
  `GetComputedProductsList` puede cambiar o limitar peticiones. Mantenerlo en
  el proceso principal, con timeout, límite de respuesta, hosts permitidos y
  caché stale; nunca enviar tokens de cuenta a ese endpoint.
- **El token Collections no es un User Collections ID**: `b2bLicensePreview`
  con el token MSA directo devuelve **400 MalformedParameter** en
  `Beneficiaries`; el endpoint espera un User Store ID generado con delegated
  auth/partner, no el token OAuth personal. La variante consumer con XBL3
  devuelve `200` vacío. No interpretar ese vacío como “la cuenta no tiene
  compras”.
- **Nunca sobrescribir una biblioteca válida con un resultado vacío**: si la
  consulta nativa falla o devuelve vacío, usar el respaldo `xodus-cli library`;
  si también queda vacío y ya había juegos, conservar la caché y mostrar error.
- **El respaldo `xodus-cli library --json` es temporal**: solo devuelve IDs y
  estado; Linuxbox los enriquece con Display Catalog y no lee credenciales de
  Xodus. `LibraryPage` añade además los juegos instalados localmente. Eliminar
  este respaldo cuando la ruta nativa de Store vuelva a funcionar con User
  Collections ID.
- **`user_id` (PUID) se obtiene al iniciar sesión** desde `user_id` del
  fragmento/token de Microsoft. Sin él, la biblioteca pide volver a iniciar
  sesión; no inventarlo con el XUID.
- **La instalación no debe confiar en el renderer**: el proceso principal
  valida que el juego exista en la biblioteca, que la ruta sea absoluta, que no
  sea un directorio del sistema y que el disco tenga espacio. El renderer solo
  recibe discos, rutas y estado del trabajo, nunca tokens.
- **`GetBasePackage` usa otro relying party**: el XSTS debe ser para
  `http://update.xboxlive.com`. Con `http://xboxlive.com` o con el token de
  Collections devuelve 401. El XSTS de update no incluye `xid`; no exigirlo.
- **El CDN de paquetes usa HTTP**: `assets1.xboxlive.com` no presenta un
  certificado válido para HTTPS. La URL se obtiene por HTTPS autenticado y solo
  se aceptan hosts de Microsoft; no inventar URLs ni aceptar hosts externos.
- **La licencia no se obtiene con los tokens actuales**: el servicio exige un
  token de dispositivo con EKB (`DeviceEkbRequired`). El token de Collections,
  el XSTS de licensing y un device token XAL no sirven. No presentar el paquete
  descargado como instalado.
- **La descarga se reanuda por rangos**: usar `.part` y `Range`; al pausar hay
  que abortar el lector y cerrar el stream, no solo dejar de leer. Un
  `reader.cancel()` pendiente no debe bloquear el cierre.
- **No descargar Forza por defecto**: son ~159,9 GB. El diálogo debe bloquearlo
  si el disco no tiene espacio; Minecraft (2,1 GB) o Minecraft Launcher
  (10,6 MB) son los casos de prueba.
- **El adaptador de Xodus es temporal y está aislado**: solo
  `src/main/xodus-backend.ts` lanza `xodus-cli`. No leer ni escribir
  `~/.config/xodus-nexus` desde Linuxbox; el CLI usa su propia sesión. El
  renderer no recibe tokens ni rutas internas del backend.
- **Descubrimiento del CLI**: buscar el `xodus-cli` más reciente en
  `~/.config/xodus-nexus/xodus-backends/releases/*/xodus-cli` y aceptar
  `LINUXBOX_XODUS_CLI` como override. No usar el binario `xodus-nexus` de la GUI.
- **Protocolo de progreso**: las líneas empiezan por `NEXUS_PROGRESS ` y son
  JSON con `schema:1`, `phase`, `completedBytes`, `totalBytes`,
  `bytesPerSecond`, `paused` y `canPause`. Ignorar otras líneas de diagnóstico.
- **Pausa del adaptador**: `SIGTERM` al proceso; reanudar lo relanza y puede
  reiniciar la descarga. No prometer reanudación byte-exacta con Xodus.
- **No marcar `installed` hasta que el proceso salga con código 0**. Si sale
  con error, conservar el estado `error` y no escribir `installedAt`.
- **`xodus-cli run` 0.2.16 no auto-detecta Proton**: el segundo argumento
  `<WINE>` es el runner y se ejecuta como `<WINE> <stub.exe>`. La única forma de
  elegir Proton es pasar un wrapper que haga
  `exec <proton> waitforexitandrun "$1"`. No usar `PROTON_PATH` con este
  backend: no lo respeta.
- **`--materialize-chain` para GDK**: con `--materialize-exe` Forza cae en
  `ForzaHorizon5.exe+0x4f43b30` antes de vkd3d. `--materialize-chain` crea la
  vista con los ejecutables desencriptados y permite llegar a la swapchain.
- **Runtime GDK Standard + bridge**: el `ws2_32` del runtime Standard no
  implementa AF_UNIX, pero `xodus-service` se expone por un bridge TCP
  autenticado (`XODUS_BRIDGE_PORT`/`KEY`); el runtime lo usa y no necesita el
  socket Unix. `startXodusBridge` vive en el proceso principal, escucha solo en
  `127.0.0.1` y hace pipe al `xodus.sock`. El wrapper exporta `XODUS_SOCKET`,
  `XODUS_BRIDGE_PORT` y `XODUS_BRIDGE_KEY`. La sincronización es configurable:
  `XODUS_SAVE_SYNC=auto` por defecto; `0` omite la descarga masiva. El overlay
  CachyOS + Standard queda como fallback experimental.
- **Audio GDK**: el `XDG_RUNTIME_DIR` privado del servicio rompe
  `winepulse`/`winepipewire`; el wrapper debe exportar el runtime real
  (`XDG_RUNTIME_DIR`, `PULSE_SERVER=unix:.../pulse/native`,
  `PIPEWIRE_RUNTIME_DIR`). `XODUS_SOCKET` absoluto mantiene el servicio. Con
  esto `pactl` muestra los streams de `ForzaHorizon5.exe` en el sink por
  defecto, sin mute.
- **Opciones de lanzamiento**: `parseLaunchOptions` separa comillas/escapes y
  el wrapper cita cada argumento; en Proton van tras `"$1"` y en GDK tras
  `"$@"`. No interpolar la cadena cruda en el shell. `game-config.json`
  persiste `launchOptions`; la ficha guarda al salir del campo y antes de
  lanzar.
- **Paquete GDK**: el prefijo nuevo necesita la clave
  `HKCU\Software\Wine\Appx\RegisteredPackages\<PackageFullName>` con
  `Container=.xodus-streaming.msixvc`, `Root`, `Provider=WineVerifiedXvd-v1` y
  `Ready=1`. Sin ella el runtime imprime “authenticated package registration
  failed”. El publisher id se calcula con SHA-256 UTF-16LE + Crockford base32.
- **DXVK/VKD3D en el prefijo GDK**: el wrapper de Xodus fuerza DXGI/D3D12
  nativos; hay que copiar `dxvk/x86_64-windows` y
  `vkd3d-proton/x86_64-windows` del Proton elegido al `system32` del prefijo.
  Sin esas DLL el juego falla con `d3d12.dll not found`.
- **`libnghttp2.dll` es obligatoria para WinHTTP**: el wrapper fuerza
  `libnghttp2=n`, pero el prefijo migrado no la tenía; `HttpClient` fallaba con
  `0x8007007e`. Linuxbox la copia desde el runtime Standard al `system32` y al
  overlay. Con el runtime Standard + bridge Forza llega al menú; el online sigue sin
  validarse.
- **`BCryptCreateHash ignoring object buffer` es un FIXME de Wine, no un
  error fatal**: son llamadas del anti-tamper de Forza. Rellenan el log, pero no
  eran la causa del cuelgue: el bloqueo real era `WSAEAFNOSUPPORT` en el
  `ws2_32` Standard. `sanitizeGameLog` también filtra los miles de
  `fixme:combase:RoActivateInstance/RoGetActivationFactory` que llenaban el
  límite de 1 MB y ocultaban las líneas útiles.
- **El `run` necesita `--materialize-exe --exe <exe>`**: sin esas opciones puede
  fallar con “no encrypted launch image was found”. El wrapper recibe el
  ejecutable materializado como `$1`.
- **El entorno del wrapper contiene `XODUS_XSTS_PLAYFAB`**: es un token de
  sesión. No imprimir el entorno, no volcarlo a logs y filtrar líneas
  `XODUS_XSTS`/`playfab`/`eyJ`. El wrapper generado contiene rutas y la clave efímera del bridge, no tokens.
- **El prefijo de Xodus es compartido por juego**: cambiar de Proton lo
  reutiliza y Proton puede actualizarlo; se vio “Prefix has an invalid
  version?!” al alternar 11-12 y 11-6. Añadir reinicio de prefijo o prefijos por
  versión antes de pulir el lanzamiento.
- **`PROTON_LOG` es necesario para diagnosticar**: Proton escribe
  `steam-<appId>.log`; si el proceso sale con 0 pero el log contiene
  `Windows App Runtime`/`Bootstrapper initialization failed`, hay que tratarlo
  como error. Un cierre en menos de 12 s también se considera fallo.
- **Minecraft for Windows es UWP/MSIX**: Proton arranca pero el juego falla por
  falta de Windows App Runtime 1.8. No presentarlo como compatible hasta
  resolver MSIX o clasificarlo como no soportado.
- **Solo compatibilitytools.d**: no mezclar Proton 11.0 de `steamapps/common`
  mientras el usuario no lo pida. Los nombres duplicados se desambigüan con la
  carpeta.
- **Descubrimiento DLC**: `resolve-package <juego-base>` no devuelve los
  paquetes durables; hay que consultar también las ediciones/bundles no
  instalables de la biblioteca (p. ej. Premium Edition) y filtrar por
  `parentProductId`. El backend 0.2.16 soporta `--include-dlc`; si falta, hay
  que actualizar el backend.
- **Instalación DLC**: usar `streaming <contentId> <destino> --market US`. No
  usar el producto de la edición como fuente ni añadir
  `--selected-content-id` cuando la fuente ya es el `contentId`; Nexus usa esa
  opción solo cuando descarga desde un `productId`. La licencia la sigue
  verificando xodus-cli.
- **Layout de contenido**:
  `<directorio-padre-del-juego>/.linuxbox-content/<base>/<dlc>`. No escribir
  dentro de la carpeta del juego para que una actualización o desinstalación
  del juego base no borre los DLC. Validar el layout y el marcador antes de
  borrar o montar.
- **Variables de lanzamiento DLC**: exportar `XODUS_CONTENT_ROOTS` como rutas
  `Z:\...` separadas por `;` y `NEXUS_RELATED_PRODUCT_IDS` separadas por `,`.
  Limpiarlas con `unset` si no hay contenido para no heredar las de otro juego.
- **Validación DLC**: tras la descarga exigir `MicrosoftGame.config` con el
  `StoreId` del DLC, `appxmanifest.xml`, editor compatible y, si existe,
  `MainPackageDependency` hacia el paquete base. Si el config solo aparece en
  `src/`, materializarlo en la raíz como hace Nexus. Un fallo de validación deja
  el trabajo en `error` y conserva los archivos para reintentar.
- **Premium/VIP/Car Pass**: la Premium Edition es un bundle; VIP, Car Pass y
  Welcome Pack son entitlements de Store, no paquetes descargables. No
  inventar content roots para ellos.
- **ARM64**: el chequeo de `process.arch !== 'x64'` es deliberado. No eliminarlo
  ni añadir soporte sin una decisión explícita del proyecto.
- **Store/archivos de la app**: `dist/`, `dist-electron/` y `release/` son
  artefactos. No editar a mano.
- `README.md` es la guía pública; este documento es la memoria técnica interna.
- La titlebar recibe eventos `maximize`/`unmaximize` del main
  (`window:maximized`), no solo el retorno de `toggle-maximize`, para que el
  icono no se desfase con el gestor de ventanas.

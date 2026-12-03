# Linuxbox Launcher

Cliente de Microsoft Store para **Linux x86_64**, inspirado en la interfaz de
Xbox. La interfaz está construida con **Electron + React + TypeScript** y el
inicio de sesión se realiza directamente contra Microsoft y Xbox Live.

> **Proyecto independiente.** Linuxbox no forma parte de Nexus Launcher ni de
> Xodus Nexus y no comparte su perfil, su `appId` ni sus carpetas de usuario.

> **Deuda técnica pendiente: adaptador de Xodus.** Para no bloquear la fase de
> instalación, Linuxbox invoca temporalmente el binario local
> `xodus-cli streaming` del backend de Xodus para obtener la licencia de
> dispositivo/EKB, descargar y extraer MSIXVC. El lanzamiento usa
> `xodus-cli run` para materializar el ejecutable. Los juegos GDK usan además el
> runtime parcheado de Xodus y `xodus-service` para cargar `xgameruntime.dll`.
> Linuxbox no lee las credenciales directamente; el binario/servicio de Xodus
> usa su propia sesión y su propio llavero. La biblioteca intenta primero la API
> nativa de Microsoft Store y, si Microsoft rechaza el token Collections, usa
> temporalmente `xodus-cli library --json` para obtener los IDs y los enriquece
> con Display Catalog. **Esto debe sustituirse por una implementación nativa
> antes de distribuir el launcher.** El adaptador está aislado en
> `src/main/xodus-backend.ts`, `src/main/xodus-runtime.ts`,
> `src/main/xodus-library.ts` y `src/main/game-launch.ts`.

> Esta es una compilación de desarrollo. La página Tienda muestra una selección
> pública real de recomendados de Microsoft Store, solo de consulta. Inicio
> muestra tus últimos jugados reales y un destacado con la partida más reciente;
> «Descubre algo nuevo» sigue usando el catálogo de demostración. La biblioteca
> de comprados es real y la instalación y el lanzamiento con Proton funcionan
> mediante el adaptador temporal de Xodus. La compra/instalación desde la tienda
> y la sustitución nativa de ese adaptador quedan para fases posteriores.

## Estado actual

- Interfaz completa y navegable: Inicio, Tienda, Biblioteca, Descargas y Ajustes.
- Inicio de sesión con Microsoft: OAuth 2.0, intercambio Xbox Live/XSTS y perfil
  de jugador.
- Ventana de autenticación aislada con sesión efímera, allowlist de hosts y
  validación CSRF mediante `state`.
- Inicio de sesión con **código de dispositivo** en el navegador real, pensado
  para cuentas con passkeys, cara, huella, PIN o llave de seguridad.
- Persistencia cifrada de la sesión con el llavero del sistema cuando está
  disponible; en caso contrario, la sesión solo vive en memoria.
- **Biblioteca de juegos comprados** en Microsoft Store, con carátulas y
  metadatos de Display Catalog, caché local y búsqueda. Usa la API nativa de
  Store cuando acepta el token Collections y un respaldo temporal
  `xodus-cli library --json` cuando Microsoft lo rechaza; los juegos instalados
  localmente también se muestran aunque la caché de Store esté vacía. Incluye
  filtros Todos / Disponibles / No disponibles con contadores.
- **Inicio con partidas reales**: el destacado y «Últimos jugados» se construyen
  con `lastPlayedAt` de `game-config.json`, la biblioteca y las instalaciones.
  Muestran tiempo relativo y permiten Jugar/Detener o abrir la biblioteca. Si no
  hay partidas, aparece un estado de bienvenida. «Descubre algo nuevo» sigue
  siendo demostración.
- **Tienda de recomendados reales** de Microsoft Store (solo consulta): feed
  público `TopPaid`, localizado según el sistema, con precio actual, precio
  original y descuento cuando Microsoft los ofrece. Incluye caché en memoria y
  disco, sin cuenta ni tokens.
- **Instalación real de paquetes** desde Biblioteca: selector de disco y
  carpeta, descarga, licencia de dispositivo, extracción MSIXVC, progreso,
  pausa, reanudación y cancelación.
- **Limpieza de Descargas**: el botón «Limpiar completados» oculta de la cola
  los trabajos `installed`/`downloaded` sin desinstalar ni borrar archivos;
  Biblioteca conserva Jugar y Desinstalar.
- **Filtro previo de compatibilidad**: los paquetes Appx/AppxBundle y los que
  dependen de Windows App Runtime se marcan como **No compatible** y no
  permiten Instalar ni Jugar. Los MSIXVC con solo VCLibs (Forza, Flight
  Simulator, etc.) siguen siendo instalables.
- **Complementos y ediciones**: la ficha del juego base descubre DLC durables
  con `resolve-package --include-dlc`, los descarga como contenido administrado,
  valida su metadata y los monta con `XODUS_CONTENT_ROOTS` y
  `NEXUS_RELATED_PRODUCT_IDS`. Las ediciones como Premium Edition se muestran
  como **Edición** y enlazan al juego base.
- **Desinstalación segura**: botón Desinstalar en la ficha y en Descargas, con
  confirmación, validación del marcador de Linuxbox y conservación del prefijo
  de Proton.
- La licencia y la extracción se delegan temporalmente en el backend local de
  Xodus (`xodus-cli streaming`); es la deuda técnica principal del proyecto.
- **Lanzamiento por juego con Proton**: selector de versiones de
  `~/.local/share/Steam/compatibilitytools.d`, por defecto la GE-Proton más
  reciente, y botón Jugar en Biblioteca/ficha/Descargas.
- **Opciones de lanzamiento por juego**: campo de texto en la ficha, como las
  launch options de Steam (`-novid -windowed`). Se guardan en
  `game-config.json` y se añaden al ejecutable con Proton o con el runtime GDK;
  admite comillas para argumentos con espacios.
- **Runtime GDK experimental**: los juegos MSIXVC/GDK usan el runtime
  Standard de Nexus (`nexus`) y el bridge TCP autenticado de `xodus-service`
  (`XODUS_BRIDGE_PORT`/`XODUS_BRIDGE_KEY`), además del registro del paquete
  MSIXVC, `libnghttp2.dll` y DXVK/VKD3D del Proton elegido. CachyOS queda como
  variante opcional. Forza Horizon 5 supera el splash y llega al menú; la
  sincronización de guardados se controla por juego (`XODUS_SAVE_SYNC=auto/0`).
- **Detección de compatibilidad**: ejecutable, GDK/Microsoft Store,
  EasyAntiCheat, BattlEye y runtimes de Steam, con avisos y registro de
  lanzamiento. No se implementa ningún bypass de DRM/anticheat.
- Se conserva la ruta nativa de resolución/descarga (`store-package.ts` y
  `downloader.ts`) como base para sustituir el adaptador.
- 114 tests unitarios para autenticación, entitlements, metadatos, paquetes,
  Proton, compatibilidad, identidad MSIX, runtime GDK, rutas, desinstalación,
  bundles, validación de DLC, recomendados de tienda, últimos jugados, respaldo
  de biblioteca Xodus, limpieza de cola y diagnóstico del adaptador.

## Requisitos

- Linux **x86_64**. ARM64 no está soportado.
- Node.js 22 o posterior y npm.
- Para el llavero: un Secret Service (GNOME Keyring, KWallet, etc.) accesible
  desde Electron. Sin llavero, el inicio de sesión funciona pero no persiste al
  cerrar la aplicación.

## Desarrollo

```bash
npm install
npm run dev
```

`postinstall` descarga el binario de Electron (~130 MB) con `install-electron`.
Si instalas con `--ignore-scripts`, ejecuta `npx install-electron` antes de
arrancar. El servidor de Vite escucha en `127.0.0.1:5173` y Electron carga esa
URL. Para probar la versión de producción:

```bash
npm run build
npm run preview
```

Otros comandos:

```bash
npm run typecheck   # renderer + main/preload
npm test            # tests de Vitest
npm run build       # tsc del proceso principal + bundle del renderer
```

## Inicio de sesión con Microsoft

Linuxbox ofrece dos caminos. El recomendado usa tu navegador real y un código de
dispositivo; así los diálogos de Windows Hello/passkey (cara, huella, PIN o llave
de seguridad) los gestiona el navegador, no Electron.

### Código de dispositivo (recomendado para passkeys)

1. Linuxbox pide un código a
   `https://login.live.com/oauth20_connect.srf` con el cliente público de
   dispositivo `00000000497C1B94` y el scope
   `service::user.auth.xboxlive.com::MBI_SSL`. El identificador se puede
   sobreescribir con `LINUXBOX_XBOX_DEVICE_CLIENT_ID`.
2. Muestra un código de 8 caracteres, lo copia al portapapeles y abre
   `https://www.microsoft.com/link` en el navegador predeterminado.
3. El usuario introduce el código y completa el inicio de sesión en el navegador
   con contraseña, passkey, huella, PIN o llave de seguridad. Si el passkey no
   está disponible en ese equipo, puede elegir **Sign in another way** o abrir
   `microsoft.com/link` en el móvil u otro PC donde esté configurado.
4. Linuxbox consulta `oauth20_token.srf` cada pocos segundos con el grant
   `urn:ietf:params:oauth:grant-type:device_code` hasta que Microsoft aprueba el
   código. El `device_code` nunca sale del proceso principal; el renderer solo
   recibe el código visible, la URL y la caducidad.
5. Al aprobarse, el token de Microsoft se intercambia por un token de usuario de
   Xbox Live y después por un token XSTS. Con XSTS se consulta el perfil
   (gamertag, avatar, gamerscore) en `profile.xboxlive.com`. El intercambio con
   Xbox Live usa `t=` para los tokens MSA clásicos y `d=` para los JWT, con
   fallbacks a los otros formatos; si todos fallan, el error muestra el código
   HTTP de Xbox para poder diagnosticarlo.

### Ventana embebida (cuentas con contraseña)

1. Se abre una `BrowserWindow` modal con una partición efímera
   (`linuxbox-auth-<uuid>`), sin preload, con sandbox, sin Node y con permisos
   y descargas denegados.
2. Se autoriza con el cliente web público de Xbox `0000000048093EE3` y
   respuesta implícita (`response_type=token`). El identificador se puede
   sobreescribir con `LINUXBOX_XBOX_CLIENT_ID`.
3. La ventana solo puede navegar por hosts de Microsoft/Xbox permitidos. Al
   recibir `oauth20_desktop.srf` se extraen los tokens del fragmento, se valida
   el `state` y se cierra la ventana.
4. El token de Microsoft se intercambia por un token de usuario de Xbox Live y
   después por un token XSTS. Con XSTS se consulta el perfil (gamertag, avatar,
   gamerscore) en `profile.xboxlive.com`.
5. Los tokens nunca se envían al renderer. Si el llavero está disponible se
   guardan cifrados con `safeStorage` en `~/.config/linuxbox-launcher/account.v1`;
   si no, se mantienen solo en memoria.
6. El cierre de la ventana, el timeout de 10 minutos o el botón Cancelar
   devuelven la aplicación a un estado limpio. Las cookies de la partición se
   borran al terminar.

La ventana embebida no puede abrir el selector nativo de Windows Hello
(cara, huella, PIN o llave de seguridad) en Linux. Si Microsoft lo muestra, hay
que cerrar esa ventana y usar el flujo de código de dispositivo.

### Biblioteca de juegos comprados

La página **Biblioteca** intenta primero los entitlements nativos de Microsoft
Store y, si Microsoft rechaza el token Collections, usa temporalmente
`xodus-cli library --json`:

1. Guarda el identificador MSA (`user_id`) que Microsoft devuelve al iniciar
   sesión.
2. Pide una **autorización adicional de Microsoft Store** con el scope
   `service::collections.mp.microsoft.com::MBI_SSL` mediante código de
   dispositivo. Solo se solicita una vez; el refresh token se guarda cifrado.
3. Solicita un X-token de Xbox para el relying party
   `http://licensing.xboxlive.com`.
4. Intenta `collections.mp.microsoft.com/v8.0/collections/b2bLicensePreview`.
   Microsoft puede rechazar el token Collections directo
   (`400 MalformedParameter`); en ese caso lee solo IDs/estado con
   `xodus-cli library --json --market US`.
5. Deduplica los Product IDs y los enriquece con
   `displaycatalog.mp.microsoft.com` (título, estudio, carátula, plataforma PC y
   tamaño de descarga).
6. Guarda la lista en `~/.config/linuxbox-launcher/library.json` (sin tokens)
   para mostrarla al instante en el siguiente arranque.

La página incluye filtros **Todos / Disponibles / No disponibles** con
contadores y búsqueda combinada. «Disponibles» incluye juegos instalados o con
paquete de PC; «No disponibles» agrupa los `No compatible` y las ediciones sin
paquete directo. Los juegos instalados localmente también se fusionan en la
lista aunque la caché de Store esté vacía.

Solo se muestran compras e instalaciones locales; Game Pass, aplicaciones y
otras clases de entitlement quedan para fases posteriores. Si la sesión se creó
antes de que existiera el almacenamiento de `user_id`, la biblioteca pedirá
volver a iniciar sesión. Si Microsoft revoca la autorización de Store, la propia
página ofrece volver a concederla.

> **Verificado con una cuenta real:** la biblioteca muestra Forza Horizon 5 y
> Minecraft, entre otras compras de la misma cuenta. Con la caché recuperada,
> los filtros muestran 17 juegos totales, 9 disponibles y 8 no disponibles.

### Descargar un juego

Solo los juegos compatibles muestran **Instalar**. Los formatos
Appx/AppxBundle y los juegos que declaran una dependencia
`Microsoft.WindowsAppRuntime` aparecen como **No compatible** y no permiten
instalar ni jugar. Forza Horizon 5 y Flight Simulator 2024, por ejemplo, siguen
siendo instalables porque su MSIXVC solo declara VCLibs.

Desde un juego compatible, **Instalar** abre el diálogo de destino:

1. Lista los discos montados y su espacio libre con `fs.statfs`.
2. Propone `~/Games/Linuxbox/<juego>` como carpeta por defecto.
3. Permite editar la ruta o elegirla con el selector nativo del sistema.
4. Valida que la ruta sea escribible, que no sea un directorio del sistema y
   que haya espacio para el tamaño de descarga de Display Catalog.
5. Crea la carpeta, escribe un marcador `.linuxbox-install.json` y añade el
   trabajo a `~/.config/linuxbox-launcher/installs.json`.
6. Invoca temporalmente `xodus-cli streaming <contentId> <carpeta>
   --progress-json`. Ese proceso obtiene la licencia de dispositivo/EKB,
   descarga el paquete y extrae MSIXVC con la sesión existente de Xodus.
7. Consume el protocolo `NEXUS_PROGRESS` (fases `metadata`, `downloading`,
   `extracting`, `complete`), muestra progreso/velocidad y permite pausar,
   reanudar o cancelar. Al terminar, actualiza el marcador con `installedAt`.

El adaptador de Xodus es **temporal**. La ruta nativa de `GetBasePackage` y
descarga por rangos sigue en el código, pero la licencia de dispositivo y la
extracción MSIXVC aún no están implementadas de forma nativa. **Sustituir este
adaptador es obligatorio antes de distribuir Linuxbox como proyecto
independiente.**

### Complementos y ediciones

La ficha de un juego instalado incluye una sección **Complementos**. Para
descubrirlos, Linuxbox consulta temporalmente `xodus-cli resolve-package
<producto> --include-dlc --json` sobre el juego base y sobre las ediciones o
paquetes no instalables de la biblioteca (por ejemplo, *Forza Horizon 5
Premium Edition*). Solo se aceptan paquetes `Durable`, `MSIXVC` y
`Windows.Desktop` compatibles cuyo `parentProductId` sea el juego base.

Cada complemento se descarga con `xodus-cli streaming <contentId> <carpeta>
--market US` y se guarda en una carpeta hermana del juego:
`<directorio-padre-del-juego>/.linuxbox-content/<StoreId-base>/<StoreId-DLC>`.
Al terminar se valida `MicrosoftGame.config`, `appxmanifest.xml`, el editor y
la dependencia del paquete base antes de escribir `.linuxbox-content.json`.

Al lanzar un juego GDK, Linuxbox exporta:

- `XODUS_CONTENT_ROOTS` con las rutas de los complementos instalados en formato
  `Z:\...` (Wine).
- `NEXUS_RELATED_PRODUCT_IDS` con los productos descubiertos y los instalados.

Las ediciones como *Premium Edition* se muestran como **Edición** y enlazan al
juego base; no se instalan como si fueran un juego independiente. Los
contenidos que no son paquetes descargables (VIP, Car Pass, Welcome Pack) son
derechos de Store/Xbox y no generan una carpeta de contenido.

> **Verificado con Forza Horizon 5:** Hot Wheels (11,5 GB) y Rally Adventure
> (18,2 GB en disco) se descargaron e instalaron; el lanzamiento GDK exportó
> ambos content roots y el juego arrancó sin error de lanzamiento.

### Lanzar con Proton

En la ficha de un juego instalado y compatible hay un selector de **Proton** y
un botón **Jugar**:

1. Linuxbox escanea `~/.local/share/Steam/compatibilitytools.d` y lee el
   `display_name` de cada herramienta.
2. Por defecto usa la **GE-Proton más reciente**; la elección se guarda por
   juego en `~/.config/linuxbox-launcher/game-config.json`.
3. Genera un wrapper temporal que ejecuta el Proton elegido con
   `waitforexitandrun`. El campo **Opciones de lanzamiento** de la ficha añade
   esos argumentos al ejecutable; se guardan por juego y se citan en el wrapper
   para que el shell no los interprete.
4. Invoca `xodus-cli run <juego> <wrapper> --materialize-exe --exe <exe>` para
   que Xodus prepare la licencia y el ejecutable materializado.
5. Usa el prefijo de Xodus `~/.local/share/xodus/compatdata/<TitleId>`.
6. Captura el log de Proton y muestra un error persistente si el juego se cierra
   inmediatamente o si falta un runtime (por ejemplo, Windows App Runtime).

La compatibilidad no está garantizada: se detectan GDK/Microsoft Store,
EasyAntiCheat y BattlEye, se muestran avisos y se permite intentar el
lanzamiento, pero **no se elude ningún DRM ni anticheat**. Los anticheat de
nivel kernel no funcionan en Linux.

### Juegos GDK/Xbox (experimental)

Los juegos GDK de Microsoft Store necesitan `xgameruntime.dll`, que Proton no
incluye. Linuxbox detecta el paquete GDK y usa automáticamente el runtime
parcheado de Xodus en lugar de ejecutar el `.exe` directamente con Proton:

1. Localiza los runtimes en `~/.local/share/xodus-nexus/runtimes/variants`.
   Usa el runtime **Standard** (`nexus`) como primario, que incluye
   `xgameruntime` y los parches GDK. CachyOS queda como variante opcional o
   fallback. Se puede forzar un runtime con `LINUXBOX_XODUS_RUNTIME`.
2. Inicia `xodus-service` en un directorio privado dentro de `XDG_RUNTIME_DIR`
   (`linuxbox-launcher-xodus`), pasa `XODUS_SOCKET` y crea un **bridge TCP
   loopback autenticado** con `XODUS_BRIDGE_PORT`/`XODUS_BRIDGE_KEY`. El runtime
   usa el bridge, así que no necesita AF_UNIX en su `ws2_32`. El wrapper también
   devuelve `XDG_RUNTIME_DIR`, `PULSE_SERVER` y `PIPEWIRE_RUNTIME_DIR` al
   runtime real del usuario para audio/DBus.
3. Crea un prefijo separado `~/.local/share/xodus/compatdata/<TitleId>-xodus` y
   registra en él la identidad MSIXVC leída de `appxmanifest.xml`.
4. Copia `xgameruntime.dll`, `libnghttp2.dll` y DXVK/VKD3D. Con el runtime
   Standard se usa su propio `xgameruntime`; el overlay CachyOS + Standard queda
   solo como fallback experimental.
5. Ejecuta `xodus-cli run` con `--materialize-chain` y un wrapper que llama al
   `wine` del runtime elegido. El wrapper aplica la preferencia de guardados en
   la nube (`XODUS_SAVE_SYNC=auto` por defecto; `0` omite la descarga masiva y
   usa la caché local).

En la ficha, el selector de Proton pasa a llamarse **Proton para DXVK/VKD3D**:
ese Proton ya no ejecuta el juego, solo aporta las DLL de gráficos. El estado
**Runtime Xbox (Xodus)** aparece en la ficha.

Forza Horizon 5 supera el page fault, el splash y la autenticación, y llega al
menú principal con el runtime Standard y el bridge. El fallo anterior de tickets
(`Tickets.h::get_rps_tickets ... hr 0x8007273f`) era `WSAEAFNOSUPPORT`: el
`ws2_32` del runtime Standard no implementa AF_UNIX. El bridge TCP evita esa
limitación y permite usar el runtime Standard completo, que es la ruta de
Nexus. La sincronización inicial de guardados puede tardar varios minutos; se
puede desactivar en la ficha. El online de FH5 sigue sin verificar: con el bridge y el runtime Standard el
juego llega a “CONTACTANDO CON EL SERVIDOR / Estableciendo contacto con la
Tienda” y se queda ahí; es la capa Store/cuenta, no el bridge.

### Desinstalar un juego

En la ficha de un juego instalado o en la página Descargas, **Desinstalar**
abre una confirmación con la carpeta que se va a borrar:

1. Comprueba que la ruta registrada sea una ubicación permitida y que no sea un
   enlace simbólico.
2. Exige que la carpeta contenga `.linuxbox-install.json` y que el marcador
   pertenezca al mismo `productId`. Si no coincide, no elimina nada.
3. Borra la carpeta de instalación y quita el trabajo de `installs.json`.
4. Elimina el wrapper y el log de lanzamiento del juego.
5. **Conserva el prefijo de Proton**
   `~/.local/share/xodus/compatdata/<TitleId>` para no borrar partidas
   guardadas o configuración. Tampoco borra la selección de Proton.

Si la carpeta ya no existe, Linuxbox solo retira el registro. Desinstalar no
elimina la compra: el juego sigue en la biblioteca y puede instalarse de nuevo.

### Pegar URL de redirección

Como tercer recurso, `Usar el navegador y pegar la URL` abre la URL de
autorización en el navegador predeterminado. Después de iniciar sesión, el
usuario pega la dirección final
(`https://login.live.com/oauth20_desktop.srf#...`) en el diálogo de Linuxbox.
Esa dirección contiene un token de acceso: se valida el `state` y no se registra
en logs.

### Nota de producción

El `client_id` es un cliente público de primera parte de Xbox, usado por el
propio flujo web de Microsoft. Para distribuir el launcher a gran escala conviene
revisar los términos de Microsoft y valorar delegar la autenticación en el
backend del ecosistema (como hace el proyecto de referencia), en lugar de
depender de un cliente de primera parte.

## Estructura

```
src/
├── main/
│   ├── index.ts          # ciclo de vida, ventana, IPC y seguridad
│   ├── auth.ts           # flujo Microsoft/Xbox, refresh y persistencia
│   ├── auth-protocol.ts  # URLs, allowlist, parseo del redirect, errores
│   ├── library.ts        # comprados, caché, refresco y fallback
│   ├── library-parse.ts  # entitlements y Display Catalog
│   ├── xodus-library.ts  # respaldo temporal de entitlements vía xodus-cli
│   ├── installs.ts       # discos, carpetas, cola, progreso e IPC
│   ├── install-marker.ts # marcador y validación de desinstalación
│   ├── install-utils.ts  # montajes y validación de rutas
│   ├── proton.ts         # descubrimiento de compatibilitytools.d
│   ├── game-config.ts    # Proton elegido por juego
│   ├── appx-package.ts   # identidad y nombre de paquete MSIX
│   ├── game-compatibility.ts # GDK, EAC, BattlEye y ejecutable
│   ├── game-launch.ts    # wrapper de Proton/GDK, proceso y logs
│   ├── xodus-runtime.ts  # ADAPTADOR TEMPORAL del runtime GDK y xodus-service
│   ├── xodus-backend.ts  # ADAPTADOR TEMPORAL de xodus-cli
│   ├── store-package.ts  # resolución nativa de paquetes (en reserva)
│   ├── store-recommendations.ts # recomendados públicos de la tienda
│   ├── downloader.ts     # descarga nativa por rangos (en reserva)
│   ├── license.ts        # sonda nativa de licencia (en reserva)
│   ├── persistence.ts    # escritura JSON atómica
│   └── window-state.ts   # tamaño/posición de la ventana
├── preload/index.cts     # contextBridge -> window.linuxbox
├── renderer/
│   ├── App.tsx           # navegación y estado de la interfaz
│   ├── pages/            # Inicio, Tienda, Biblioteca, Descargas, Ajustes
│   ├── components/       # diálogos, rail, fichas, avisos, iconos
│   ├── data/catalog.ts   # catálogo de «Descubre algo nuevo»
│   ├── lib/              # api, snapshot, formatos y últimos jugados
│   ├── styles/           # sistema visual (tokens, layout, páginas, auth)
│   └── assets/art/       # pósteres SVG originales
└── shared/types.ts       # contrato de la API y del snapshot
```

## Diseño

La dirección visual es la de un panel de consola neutro, basado en el esquema de
color de Figma: barra y riel `#131010`, fondo principal `#232323`, controles y
superficies `#2D2828`, acento claro `#D9D9D9` y texto blanco. La tipografía
condensada de póster (`Saira Condensed`) se usa para títulos, `Archivo` para la
interfaz e `IBM Plex Mono` para lecturas técnicas. La navegación lateral tiene un
indicador claro que conecta la pestaña activa con el contenido, y las carátulas
conservan su arte original. El ámbar desaturado marca trabajo pendiente y el rojo
apagado los errores.

## Seguridad

- `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`.
- El renderer solo recibe `window.linuxbox` (métodos IPC acotados), nunca tokens
  ni APIs de Node.
- En el flujo de código de dispositivo, el `device_code` de Microsoft se queda
  en el proceso principal; el renderer solo recibe el código visible, la URL y
  la caducidad.
- La biblioteca solo expone títulos, estudio, Product ID, tamaño y carátula al
  renderer. La caché `library.json` no contiene tokens ni el `user_id` de
  Microsoft. El respaldo `xodus-cli library` solo devuelve IDs y estado; Linuxbox
  no lee sus credenciales y lo conserva como deuda técnica aislada.
- La tienda de recomendados usa solo el feed público de Microsoft Store, sin
  tokens ni cookies. Las imágenes y los enlaces se limitan a hosts de
  Microsoft/Xbox, y `store-recommendations.json` contiene solo metadatos
  públicos.
- La instalación solo escribe en rutas absolutas elegidas por el usuario y
  validadas en el proceso principal; se bloquean directorios del sistema.
  `installs.json` no contiene tokens.
- La desinstalación revalida la ruta y exige un marcador de Linuxbox del mismo
  juego; rechaza enlaces simbólicos y no borra carpetas ajenas. El prefijo de
  Proton se conserva para proteger partidas y configuración.
- Los complementos viven en `.linuxbox-content/<StoreId-base>/<StoreId-DLC>`.
  La descarga, la desinstalación y el lanzamiento exigen ese layout exacto y un
  marcador `.linuxbox-content.json` del mismo producto y juego base; las rutas
  con enlaces simbólicos o fuera del layout administrado se rechazan.
- Las URLs de descarga se obtienen por HTTPS autenticado y solo se aceptan
  hosts de `xboxlive.com`/`microsoft.com`. El CDN histórico usa HTTP; el
  contenido va firmado/cifrado por Microsoft y la URL no se acepta si no
  procede de `GetBasePackage`.
- El adaptador de Xodus ejecuta `xodus-cli` como proceso hijo y solo consume su
  stdout de progreso. El renderer no recibe credenciales, rutas de tokens ni
  detalles internos del backend. El adaptador debe eliminarse en la fase nativa.
- El runtime GDK lanza `xodus-service` con un `XDG_RUNTIME_DIR` privado de
  Linuxbox, pasa `XODUS_SOCKET`, `XODUS_BRIDGE_PORT`/`XODUS_BRIDGE_KEY` al
  wrapper y registra el paquete en un prefijo separado. El bridge escucha solo
  en `127.0.0.1`, exige una clave aleatoria de 32 bytes y se cierra al terminar
  el juego. No reutiliza el socket ni el prefijo del launcher Nexus.
  `xodus-service` sí usa el llavero de Xodus para sus propios tokens; Linuxbox
  no los lee ni los muestra.
- El lanzamiento usa un wrapper temporal que contiene rutas y la clave efímera
  del bridge local; no recibe tokens. El token de PlayFab que Xodus inyecta en
  el proceso se queda en el entorno del hijo y los logs se filtran antes de
  mostrarse o guardarse.
- Proton se ejecuta con el prefijo de Xodus. Los logs de Proton se guardan en
  `~/.config/linuxbox-launcher/logs` y se limpian de líneas sensibles.
- Navegación del launcher bloqueada; los enlaces externos solo se abren para
  dominios HTTPS de Microsoft/Xbox.
- Ventana de login: partición efímera, permisos denegados, descargas y popups
  bloqueados, hosts permitidos, timeout y limpieza de cookies.
- CSP estricta inyectada en la build de producción.
- Tokens cifrados con el llavero del sistema; `basic_text` se rechaza porque no
  es cifrado real.
- Los logs de la aplicación no incluyen tokens, URLs de callback ni datos de
  cuenta.

## Limitaciones conocidas

- La página Tienda muestra recomendados reales, pero todavía no permite buscar,
  comprar ni instalar desde ella; «Descubre algo nuevo» en Inicio sigue usando
  el catálogo de demostración. El runtime propio (sin el adaptador de Xodus)
  sigue pendiente.
- El feed de recomendados es un endpoint público no documentado de Microsoft
  Store. Si cambia, la tienda muestra la última selección cacheada o un error
  con reintento; no afecta a la biblioteca ni a la instalación.
- La biblioteca incluye compras e instalaciones locales; Game Pass, apps y
  otras clases de entitlement todavía no se clasifican. Las ediciones o bundles
  se marcan como **Edición**; sus complementos descargables se administran desde
  la ficha del juego base. Los DLC que no forman parte de una edición de la
  cuenta o que Store no devuelve con `resolve-package --include-dlc` todavía no
  se pueden descubrir.
- Microsoft Store puede rechazar el token Collections directo en
  `b2bLicensePreview` (400 MalformedParameter). En ese caso Linuxbox usa
  `xodus-cli library --json` como respaldo temporal para obtener los IDs; si el
  backend no está disponible, conserva la última caché y muestra los juegos
  instalados localmente. No se acepta un resultado vacío como biblioteca vacía
  si la consulta falló.
- La primera consulta de la biblioteca requiere una sesión creada con la versión
  actual, porque Microsoft devuelve el `user_id` necesario al iniciar sesión.
- **La instalación y el lanzamiento dependen del backend local de Xodus**
  (`xodus-cli streaming`, `xodus-cli run`, el runtime `xodus-runtime` y
  `xodus-service`). Sin esos binarios o sin su sesión iniciada, fallan con un
  mensaje claro. Esta dependencia debe sustituirse por una implementación
  nativa.
- **Los juegos GDK siguen siendo experimentales**: Forza Horizon 5 supera el
  splash y llega al mundo con el runtime Standard + bridge TCP, los DLC y la
  sincronización de guardados configurable. **El online no está soportado con
  el runtime Xodus actual**: con cuenta adulta, privilegios de multijugador y
  privacidad abiertos, versión `3.688.109.0` (la última), prefijo Standard
  limpio y también con CachyOS, el `Logon` de
  `gameservices.fh5.forzamotorsport.net/Services/o.xtsw` devuelve repetidamente
  **403 HTML de IIS**, aunque PlayFab/XSTS/WebSockets funcionan. No se elude
  ninguna validación ni anti-tamper. Para online, usa la versión Steam con
  Proton o Windows/Xbox.
- El adaptador de Xodus puede reiniciar la descarga al pausar y reanudar, porque
  el proceso externo se relanza. La ruta nativa por rangos está preparada pero
  no es la activa.
- **Los juegos UWP/MSIX se marcan como No compatible**: Minecraft for Windows
  necesita Windows App Runtime 1.8 (MSIX), no disponible en Proton. La
  Biblioteca desactiva Instalar/Jugar y muestra el motivo; si ya estaba
  instalado, solo queda Abrir carpeta. El error también aparece en el registro.
- Candy Crush (AppxBundle) y otros formatos Appx/AppxBundle quedan como **No
  compatible** porque el instalador actual solo procesa MSIXVC.
- Cambiar de Proton reutiliza el prefijo de Xodus y puede actualizarlo. Si un
  juego deja de arrancar tras el cambio, hay que reiniciar el prefijo desde
  Xodus; Linuxbox todavía no tiene un botón de reinicio de prefijo.
- Desinstalar conserva el prefijo de Proton para no perder partidas o
  configuración. Si se quiere recuperar ese espacio, hay que borrar
  manualmente `~/.local/share/xodus/compatdata/<TitleId>`; todavía no hay una
  opción para hacerlo desde la interfaz.
- EasyAntiCheat/BattlEye y los DRM de Microsoft Store pueden impedir el
  lanzamiento. Linuxbox solo detecta y avisa; no elude anticheat ni DRM.
- La autorización de Microsoft Store se guarda cifrada; si se revoca, la
  biblioteca pedirá concederla de nuevo.
- La ventana embebida no puede mostrar el selector nativo de Windows Hello
  (cara, huella, PIN o llave de seguridad). Para esas cuentas hay que usar el
  flujo de código de dispositivo en el navegador. Un passkey ligado a Windows
  Hello no se puede usar desde Linux: completa el código en el dispositivo donde
  esté configurado o usa otra forma de inicio en la página de Microsoft.
- El login real y el intercambio XBL/XSTS están verificados con una cuenta con
  perfil de Xbox. Un HTTP 403 de Xbox Live tras un login correcto suele indicar
  una cuenta sin perfil de Xbox, una cuenta de trabajo/escuela, una cuenta
  infantil con restricciones o una cuenta suspendida. Comprueba la cuenta en
  `xbox.com` y prueba el método manual de URL para aislar si el problema es de
  la cuenta o del cliente de dispositivo.
- La sesión no persiste en equipos sin llavero.
- Solo Linux x86_64; ARM64 se rechaza al arrancar.
- «Descubre algo nuevo» y las fichas de demostración usan juegos, precios y
  arte ficticios. El destacado y «Últimos jugados» son reales; la página Tienda
  usa recomendados públicos reales de Microsoft Store.
- Falta i18n formal; la interfaz está en español.

## Licencia

MIT. Consulta `LICENSE`.

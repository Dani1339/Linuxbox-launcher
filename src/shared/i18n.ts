export const LANGUAGES = ['en', 'es'] as const;
export type Language = (typeof LANGUAGES)[number];

export const DEFAULT_LANGUAGE: Language = 'en';

export type TranslationVars = Record<string, string | number>;

/** English catalog keyed by the Spanish source string. Missing entries fall
 * back to the source text, so a new string never prevents the UI from loading. */
const EN: Record<string, string> = {
  'Abrir ficha de {title}': 'Open details for {title}',
  'Abrir microsoft.com/link': 'Open microsoft.com/link',
  'Autorización pendiente': 'Authorization pending',
  'Cargando…': 'Loading…',
  'Escribe un ID de producto o un enlace de Microsoft Store.':
    'Enter a product ID or a Microsoft Store link.',
  'Instalación de {title} iniciada.': 'Installation of {title} started.',
  'Jugando': 'Playing',
  'No se pudo autorizar Microsoft Store. Inténtalo de nuevo.':
    'Could not authorize Microsoft Store. Try again.',
  'No se pudo añadir el juego a la biblioteca.':
    'Could not add the game to the library.',
  'Precio actual': 'Current price',
  'Proton automático': 'Automatic Proton',
  'Sin conectar': 'Not connected',
  'Sin resultados': 'No results',
  'un juego': 'a game',
  '{count} juego': '{count} game',
  '{count} juegos': '{count} games',
  '{visible} de {total} juego': '{visible} of {total} game',
  '{visible} de {total} juegos': '{visible} of {total} games',

  'Runtime Xbox (Xodus)': 'Xbox runtime (Xodus)',
  'Este juego usa EasyAntiCheat. El runtime de Steam está instalado, pero el servidor del juego también debe permitir Linux/Proton.':
    'This game uses EasyAntiCheat. The Steam runtime is installed, but the game server must also allow Linux/Proton.',
  'Este juego usa EasyAntiCheat y falta Proton EasyAntiCheat Runtime en Steam. Instálalo desde Steam > Herramientas antes de probar.':
    'This game uses EasyAntiCheat and Proton EasyAntiCheat Runtime is missing from Steam. Install it from Steam > Tools before testing.',
  'Este juego usa BattlEye. El runtime de Steam está instalado, pero el soporte depende del juego.':
    'This game uses BattlEye. The Steam runtime is installed, but support depends on the game.',
  'Este juego usa BattlEye y falta Proton BattlEye Runtime en Steam. Instálalo desde Steam > Herramientas antes de probar.':
    'This game uses BattlEye and Proton BattlEye Runtime is missing from Steam. Install it from Steam > Tools before testing.',
  'Juego GDK: se lanzará con el runtime experimental de Xodus (runtime Standard de Nexus + bridge TCP de xodus-service). La sincronización de guardados en la nube está activada por defecto; la primera carga puede tardar varios minutos. Puedes desactivarla en la ficha. La versión de Proton elegida se usa para DXVK/VKD3D.':
    'GDK game: it will launch with the experimental Xodus runtime (Nexus Standard runtime + xodus-service TCP bridge). Cloud save sync is enabled by default; the first load can take several minutes. You can disable it in the details. The selected Proton version is used for DXVK/VKD3D.',
  'Juego empaquetado para Microsoft Store/GDK. Algunos títulos necesitan servicios de Xbox o el runtime GDK y pueden no arrancar con Proton.':
    'Game packaged for Microsoft Store/GDK. Some titles need Xbox services or the GDK runtime and may not start with Proton.',
  'Este juego necesita Windows App Runtime (MSIX/UWP). Ese runtime no está disponible en Wine/Proton; no se puede lanzar con la configuración actual.':
    'This game needs Windows App Runtime (MSIX/UWP). That runtime is not available in Wine/Proton; it cannot launch with the current setup.',
  'No se encontró un ejecutable de Windows en la carpeta del juego.':
    'No Windows executable was found in the game folder.',

  // Main-process messages
  'No se pudo completar el inicio de sesión. Inténtalo de nuevo.':
    'Could not complete sign-in. Try again.',
  'No hay una ventana principal para abrir el inicio de sesión.':
    'There is no main window to open sign-in.',
  'Inicia sesión con Microsoft antes de autorizar Microsoft Store.':
    'Sign in with Microsoft before authorizing Microsoft Store.',
  'Microsoft no pudo generar un código de inicio de sesión. Inténtalo de nuevo.':
    'Microsoft could not generate a sign-in code. Try again.',
  'Microsoft devolvió un código de inicio de sesión no válido.':
    'Microsoft returned an invalid sign-in code.',
  'Microsoft Store no pudo generar el código de autorización. Inténtalo de nuevo.':
    'Microsoft Store could not generate the authorization code. Try again.',
  'Microsoft Store devolvió un código de autorización no válido.':
    'Microsoft Store returned an invalid authorization code.',
  'Microsoft Store devolvió una autorización incompleta. Inténtalo de nuevo.':
    'Microsoft Store returned an incomplete authorization. Try again.',
  'El código de autorización de Microsoft Store expiró. Solicita uno nuevo.':
    'The Microsoft Store authorization code expired. Request a new one.',
  'Microsoft devolvió una sesión incompleta. Inténtalo de nuevo.':
    'Microsoft returned an incomplete session. Try again.',
  'El código de inicio de sesión expiró. Solicita uno nuevo e inténtalo otra vez.':
    'The sign-in code expired. Request a new one and try again.',
  'Esa dirección no contiene un inicio de sesión válido. Copia la URL completa de la barra del navegador.':
    'That address does not contain a valid sign-in. Copy the full URL from the browser address bar.',
  'La dirección no corresponde a este intento de inicio de sesión. Vuelve a abrir el navegador desde Linuxbox y copia la dirección final.':
    'The address does not match this sign-in attempt. Reopen the browser from Linuxbox and copy the final address.',
  'Inicio de sesión cancelado.': 'Sign-in cancelled.',
  'La ventana de Microsoft se cerró de forma inesperada. Inténtalo de nuevo.':
    'The Microsoft window closed unexpectedly. Try again.',
  'El inicio de sesión tardó demasiado. Cierra la ventana e inténtalo de nuevo.':
    'Sign-in took too long. Close the window and try again.',
  'No se pudo abrir el inicio de sesión de Microsoft. Comprueba tu conexión.':
    'Could not open Microsoft sign-in. Check your connection.',
  'La sesión de Microsoft expiró. Inicia sesión de nuevo.':
    'The Microsoft session expired. Sign in again.',
  'Microsoft no devolvió un token válido. Inicia sesión de nuevo.':
    'Microsoft did not return a valid token. Sign in again.',
  'Xbox Live rechazó la cuenta (HTTP 403). Comprueba que usas una cuenta Microsoft personal con un perfil de Xbox activo en xbox.com, que no es una cuenta de trabajo/escuela y que no está restringida. Si el problema continúa, prueba el método manual de URL.':
    'Xbox Live rejected the account (HTTP 403). Check that you are using a personal Microsoft account with an active Xbox profile at xbox.com, that it is not a work/school account and that it is not restricted. If the problem continues, try the manual URL method.',
  'Xbox Live no pudo autorizar esta cuenta. Inicia sesión de nuevo.':
    'Xbox Live could not authorize this account. Sign in again.',
  'La respuesta de Microsoft no corresponde a este intento de inicio de sesión. Inténtalo de nuevo desde Linuxbox.':
    'The Microsoft response does not match this sign-in attempt. Try again from Linuxbox.',

  'La respuesta de Microsoft Store es demasiado grande.':
    'The Microsoft Store response is too large.',
  'Microsoft Store pidió volver a validar la sesión. Inicia sesión de nuevo si el problema continúa.':
    'Microsoft Store asked to revalidate the session. Sign in again if the problem continues.',
  'Microsoft Store no permite leer la biblioteca con esta cuenta (HTTP 403). Comprueba que la cuenta tenga un perfil de Xbox activo.':
    'Microsoft Store does not allow reading the library with this account (HTTP 403). Check that the account has an active Xbox profile.',
  'Microsoft Store recibió demasiadas solicitudes. Espera un momento y reinténtalo.':
    'Microsoft Store received too many requests. Wait a moment and try again.',
  'No se pudo conectar con Microsoft Store. Comprueba tu conexión.':
    'Could not connect to Microsoft Store. Check your connection.',
  'No se pudo cargar la información de tus juegos.':
    'Could not load information for your games.',
  'La biblioteca nativa necesita una sesión nueva. Cierra sesión y vuelve a iniciarla para guardar el identificador de compra de Microsoft.':
    'The native library needs a new session. Sign out and sign in again to save the Microsoft purchase identifier.',
  'Microsoft Store necesita una autorización adicional para leer tus compras.':
    'Microsoft Store needs additional authorization to read your purchases.',
  'La autorización de Microsoft Store caducó. Vuelve a autorizarla para leer tus compras.':
    'Microsoft Store authorization expired. Authorize it again to read your purchases.',
  'Microsoft Store no devolvió compras. Se conserva la última biblioteca.':
    'Microsoft Store returned no purchases. The last library is kept.',
  'Microsoft Store no devolvió juegos de PC. Se conserva la última biblioteca.':
    'Microsoft Store returned no PC games. The last library is kept.',
  'No se pudo cargar tu biblioteca de Microsoft Store.':
    'Could not load your Microsoft Store library.',

  'Ese juego no aparece en tu biblioteca de Microsoft Store. Actualiza la biblioteca e inténtalo de nuevo.':
    'That game is not in your Microsoft Store library. Refresh the library and try again.',
  'Este juego no es compatible con el instalador actual.':
    'This game is not supported by the current installer.',
  'La biblioteca no tiene el identificador del paquete de PC. Actualiza la biblioteca e inténtalo de nuevo.':
    'The library does not have the PC package identifier. Refresh the library and try again.',
  'Esa carpeta es una ubicación del sistema. Elige una carpeta dentro de tus discos de datos.':
    'That folder is a system location. Choose a folder on one of your data disks.',
  'No se encontró el backend de Xodus. Linuxbox usa temporalmente xodus-cli para la licencia y la extracción. Define LINUXBOX_XODUS_CLI o instala el backend.':
    'The Xodus backend was not found. Linuxbox temporarily uses xodus-cli for licensing and extraction. Set LINUXBOX_XODUS_CLI or install the backend.',
  'No se encontró el backend de Xodus. Define LINUXBOX_XODUS_CLI o instala el backend.':
    'The Xodus backend was not found. Set LINUXBOX_XODUS_CLI or install the backend.',
  'La ruta elegida ya existe y no es una carpeta.':
    'The chosen path already exists and is not a folder.',
  'La carpeta no está vacía. Elige una carpeta nueva o una instalación de Linuxbox de este mismo juego.':
    'The folder is not empty. Choose a new folder or a Linuxbox installation of the same game.',
  'La carpeta debe estar dentro de un disco montado y disponible.':
    'The folder must be on a mounted and available disk.',
  'No tienes permisos de escritura en ese disco.':
    'You do not have write permission on that disk.',
  'Microsoft Store no devolvió un paquete válido para el complemento.':
    'Microsoft Store did not return a valid package for the add-on.',
  'Instala el juego base antes de añadir complementos.':
    'Install the base game before adding add-ons.',
  'La descarga no es válida.': 'The download is invalid.',
  'La instalación ya terminó. Si quieres eliminarla, borra su carpeta desde el administrador de archivos.':
    'Installation already finished. To remove it, delete its folder from the file manager.',
  'La instalación no es válida.': 'The installation is invalid.',
  'La instalación ya no existe.': 'The installation no longer exists.',
  'Solo se pueden desinstalar juegos que estén instalados.':
    'Only installed games can be uninstalled.',
  'La ruta registrada no es una ubicación segura para desinstalar.':
    'The recorded path is not a safe location to uninstall from.',

  'Microsoft pidió volver a validar la sesión para descargar el paquete.':
    'Microsoft asked to revalidate the session to download the package.',
  'Microsoft no permite descargar este paquete con la cuenta actual.':
    'Microsoft does not allow downloading this package with the current account.',
  'Microsoft no encontró el paquete de PC de este juego.':
    'Microsoft did not find the PC package for this game.',
  'Microsoft recibió demasiadas solicitudes. Espera y reinténtalo.':
    'Microsoft received too many requests. Wait and try again.',
  'El juego no tiene un identificador de paquete de PC válido. Actualiza la biblioteca.':
    'The game does not have a valid PC package identifier. Refresh the library.',
  'Microsoft tardó demasiado en resolver el paquete.':
    'Microsoft took too long to resolve the package.',
  'No se pudo conectar con el servicio de paquetes de Microsoft.':
    'Could not connect to the Microsoft package service.',
  'Microsoft no encontró un paquete descargable para este juego.':
    'Microsoft did not find a downloadable package for this game.',
  'El paquete de PC no contiene un archivo instalable compatible.':
    'The PC package does not contain a compatible installable file.',

  'Instala el juego antes de lanzarlo. La instalación debe estar completada.':
    'Install the game before launching it. The installation must be complete.',
  'Este juego no es compatible con la configuración actual de Proton.':
    'This game is not supported by the current Proton configuration.',
  'No se encontró el ejecutable del juego en la carpeta instalada.':
    'The game executable was not found in the installed folder.',
  'No hay ninguna versión de Proton en ~/.local/share/Steam/compatibilitytools.d.':
    'There is no Proton version in ~/.local/share/Steam/compatibilitytools.d.',
  'No se encontró el backend de Xodus necesario para materializar el ejecutable del juego.':
    'The Xodus backend needed to materialize the game executable was not found.',
  'El runtime GDK arrancó el juego pero se cerró antes de estabilizarse. Revisa el registro de lanzamiento.':
    'The GDK runtime started the game but it closed before stabilizing. Check the launch log.',
  'El juego terminó inmediatamente. Revisa el registro de lanzamiento.':
    'The game exited immediately. Check the launch log.',
  'No se encontró el runtime de Xodus con xgameruntime.dll. Instala o actualiza el runtime de Xodus para lanzar juegos GDK.':
    'The Xodus runtime with xgameruntime.dll was not found. Install or update the Xodus runtime to launch GDK games.',
  'No se pudo determinar la identidad del paquete MSIXVC del juego. El runtime GDK no puede registrarlo.':
    'Could not determine the game MSIXVC package identity. The GDK runtime cannot register it.',
  'Falta el contenedor MSIXVC de la instalación. Vuelve a instalar el juego para usar el runtime GDK.':
    'The MSIXVC container is missing from the installation. Reinstall the game to use the GDK runtime.',
  'El runtime de Xodus no pudo cargar xgameruntime.dll. Revisa que el runtime instalado esté completo.':
    'The Xodus runtime could not load xgameruntime.dll. Check that the installed runtime is complete.',
  'xgameruntime.dll no pudo conectar con xodus-service. El servicio de Xodus no está disponible o falló al iniciar.':
    'xgameruntime.dll could not connect to xodus-service. The Xodus service is unavailable or failed to start.',
  'El runtime de Xodus no pudo registrar el paquete MSIXVC del juego.':
    'The Xodus runtime could not register the game MSIXVC package.',
  'El runtime GDK arrancó el juego, pero una petición de red interna falló (hr 0x8007007e). El juego se cerró antes de estabilizarse.':
    'The GDK runtime started the game, but an internal network request failed (hr 0x8007007e). The game closed before stabilizing.',
  'Windows App Runtime 1.8 (MSIX) no está disponible en el prefijo de Proton. Este juego UWP/MSIX necesita ese runtime y no puede iniciarse con la configuración actual.':
    'Windows App Runtime 1.8 (MSIX) is not available in the Proton prefix. This UWP/MSIX game needs that runtime and cannot start with the current setup.',

  'Microsoft Store devolvió un formato de paquete desconocido.':
    'Microsoft Store returned an unknown package format.',
  'Microsoft Store devolvió una selección de paquete no válida.':
    'Microsoft Store returned an invalid package selection.',
  'Microsoft Store devolvió un paquete no válido.':
    'Microsoft Store returned an invalid package.',
  'Microsoft Store devolvió una respuesta demasiado grande para un complemento.':
    'Microsoft Store returned a response that is too large for an add-on.',
  'Microsoft Store devolvió un producto o mercado distinto.':
    'Microsoft Store returned a different product or market.',
  'El juego no está instalado.': 'The game is not installed.',
  'No se pudieron consultar los complementos.':
    'Could not query add-ons.',
  'Microsoft Store no ofreció ese complemento para este juego.':
    'Microsoft Store did not offer that add-on for this game.',
  'Este complemento ya está instalado.': 'This add-on is already installed.',
  'La instalación anterior del complemento está en otra carpeta. Desinstálala antes de continuar.':
    'The previous add-on installation is in another folder. Uninstall it before continuing.',
  'No se pudieron consultar los complementos en Microsoft Store.':
    'Could not query add-ons on Microsoft Store.',

  'El backend local devolvió una biblioteca no válida.':
    'The local backend returned an invalid library.',
  'El backend local tardó demasiado en leer la biblioteca.':
    'The local backend took too long to read the library.',
  'El backend local devolvió una biblioteca demasiado grande.':
    'The local backend returned a library that is too large.',
  'No se pudo ejecutar el backend local para leer la biblioteca.':
    'Could not run the local backend to read the library.',
  'El backend local no pudo leer la biblioteca.':
    'The local backend could not read the library.',

  'Microsoft tardó demasiado en responder al servicio de licencias.':
    'Microsoft took too long to respond to the licensing service.',
  'No se pudo conectar con el servicio de licencias de Microsoft.':
    'Could not connect to the Microsoft licensing service.',
  'Microsoft exige la licencia de dispositivo (EKB) para descifrar el paquete. La descarga puede completarse, pero la instalación quedará pendiente hasta resolver esa licencia.':
    'Microsoft requires the device license (EKB) to decrypt the package. The download can complete, but installation will wait until that license is resolved.',
  'La licencia de Microsoft Store no autorizó esta descarga. Vuelve a autorizar Store desde la biblioteca.':
    'The Microsoft Store license did not authorize this download. Authorize Store again from the library.',

  'La URL del paquete no pertenece a un dominio de Microsoft.':
    'The package URL does not belong to a Microsoft domain.',
  'No se pudo conectar con el CDN de Microsoft.':
    'Could not connect to the Microsoft CDN.',
  'El archivo parcial no se puede reanudar. Vuelve a iniciar la descarga.':
    'The partial file cannot be resumed. Restart the download.',
  'El CDN de Microsoft denegó la descarga del paquete.':
    'The Microsoft CDN denied the package download.',
  'El CDN de Microsoft devolvió una respuesta vacía.':
    'The Microsoft CDN returned an empty response.',
  'La descarga se interrumpió.': 'The download was interrupted.',
  'La descarga quedó incompleta. Puedes reanudarla.':
    'The download is incomplete. You can resume it.',

  'Microsoft Store no devolvió juegos recomendados.':
    'Microsoft Store returned no recommended games.',
  'Microsoft Store devolvió una respuesta demasiado grande.':
    'Microsoft Store returned a response that is too large.',
  'Microsoft Store devolvió una respuesta no válida.':
    'Microsoft Store returned an invalid response.',
  'Microsoft Store tardó demasiado en responder.':
    'Microsoft Store took too long to respond.',

  'Este juego se añadió manualmente a tu biblioteca. La licencia se comprobará al instalar o jugar.':
    'This game was added manually to your library. The license will be checked when installing or playing.',

  'Disco {id}': 'Disk {id}',

  'cara, huella, PIN o llave de seguridad':
    'face, fingerprint, PIN or security key',

  'Xodus (temporal)': 'Xodus (temporary)',
  'Instalación local disponible': 'Local installation available',
  'Esta compilación incluye la biblioteca de Microsoft Store, la instalación de paquetes, Proton y el runtime experimental GDK. La integración con Xodus sigue siendo temporal.':
    'This build includes the Microsoft Store library, package installation, Proton and the experimental GDK runtime. The Xodus integration is still temporary.',

  '{count} trabajo': '{count} job',
  '{count} elemento': '{count} item',
  '{count} título': '{count} title',

  'Usar método manual': 'Use manual method',

  // More main-process messages
  'La solicitud de instalación no es válida.':
    'The installation request is invalid.',
  'El juego no es válido.':
    'The game is invalid.',
  'La versión de Proton no es válida.':
    'The Proton version is invalid.',
  'La versión de Proton ya no está instalada. Actualiza la lista.':
    'The Proton version is no longer installed. Refresh the list.',
  'La preferencia de guardados no es válida.':
    'The save preference is invalid.',
  'Las opciones de lanzamiento no son válidas.':
    'The launch options are invalid.',
  'El complemento no es válido.':
    'The add-on is invalid.',
  'Linuxbox Launcher solo es compatible con Linux x86_64. Esta versión no admite ARM64 ni otras arquitecturas.':
    'Linuxbox Launcher only supports Linux x86_64. This version does not support ARM64 or other architectures.',
  'El registro del paquete agotó el tiempo de espera.':
    'The package registration timed out.',
  'La versión de Proton seleccionada no incluye DXVK/VKD3D para el runtime de Xodus.':
    'The selected Proton version does not include DXVK/VKD3D for the Xodus runtime.',
  'El runtime GDK necesita xodus-service y no se encontró junto al backend de Xodus.':
    'The GDK runtime needs xodus-service and it was not found next to the Xodus backend.',
  'xodus-service no respondió. No se puede iniciar el runtime GDK.':
    'xodus-service did not respond. The GDK runtime cannot start.',
  'Seleccionar carpeta de instalación':
    'Select installation folder',
  'La carpeta de instalación no es válida.':
    'The installation folder is invalid.',
  'El nombre del complemento no es válido.':
    'The add-on name is invalid.',
  'La carpeta del complemento no es válida.':
    'The add-on folder is invalid.',
  'La carpeta del complemento está en una ubicación del sistema.':
    'The add-on folder is in a system location.',
  'La carpeta del complemento no está vacía y no pertenece a Linuxbox. Elige otra instalación o bórrala manualmente.':
    'The add-on folder is not empty and does not belong to Linuxbox. Choose another installation or delete it manually.',
  'Esta instalación no se puede pausar.':
    'This installation cannot be paused.',
  'Esta instalación no se puede reanudar.':
    'This installation cannot be resumed.',
  'El complemento no tiene un juego base o paquete válido.':
    'The add-on has no valid base game or package.',
  'El juego base ya no está instalado. Instálalo antes de descargar el complemento.':
    'The base game is no longer installed. Install it before downloading the add-on.',
  'El juego ya no está en tu biblioteca o no tiene paquete de PC.':
    'The game is no longer in your library or has no PC package.',
  'El complemento no tiene un paquete válido.':
    'The add-on has no valid package.',
  'Xbox Live no autorizó la consulta de privacidad.':
    'Xbox Live did not authorize the privacy query.',
  'No se pudo abrir el navegador. Elige otro navegador predeterminado e inténtalo de nuevo.':
    'Could not open the browser. Choose another default browser and try again.',
  'Comprueba tu conexión e inténtalo de nuevo.':
    'Check your connection and try again.',
  'Xbox Live no devolvió un token de usuario. Vuelve a intentarlo.':
    'Xbox Live did not return a user token. Try again.',
  'Xbox Live devolvió una respuesta incompleta. Inténtalo de nuevo.':
    'Xbox Live returned an incomplete response. Try again.',
  'La ruta del complemento contiene caracteres no válidos.':
    'The add-on path contains invalid characters.',
  'No se encontró el backend de Xodus. Define LINUXBOX_XODUS_CLI o instala el backend para gestionar complementos.':
    'The Xodus backend was not found. Set LINUXBOX_XODUS_CLI or install the backend to manage add-ons.',
  'La carpeta del complemento ya no contiene una instalación válida. Vuelve a instalarlo.':
    'The add-on folder no longer contains a valid installation. Install it again.',
  'Falta libnghttp2.dll en el prefijo del runtime GDK. Linuxbox debería copiarla desde el runtime de Xodus.':
    'libnghttp2.dll is missing from the GDK runtime prefix. Linuxbox should copy it from the Xodus runtime.',
  'El identificador del complemento no es válido.':
    'The add-on identifier is invalid.',
  'El complemento no contiene una identidad de paquete válida.':
    'The add-on does not contain a valid package identity.',
  'El MicrosoftGame.config de SRC no coincide con el de la raíz.':
    'The SRC MicrosoftGame.config does not match the root one.',
  'Es una edición o paquete que agrupa juegos y complementos. Instala el juego base y añade los complementos desde su ficha.':
    'It is an edition or bundle that groups games and add-ons. Install the base game and add the add-ons from its details page.',
  'No se encontró un paquete de PC compatible para este juego.':
    'No compatible PC package was found for this game.',
  'Requiere Windows App Runtime (UWP/MSIX), que no está disponible en Wine/Proton.':
    'It requires Windows App Runtime (UWP/MSIX), which is not available in Wine/Proton.',
  'La carpeta registrada ya no es una carpeta normal. No se eliminará automáticamente.':
    'The recorded folder is no longer a normal folder. It will not be deleted automatically.',
  'La carpeta no contiene una instalación verificable de Linuxbox. No se eliminará automáticamente.':
    'The folder does not contain a verifiable Linuxbox installation. It will not be deleted automatically.',
  'La carpeta del complemento ya no es una carpeta normal. No se eliminará automáticamente.':
    'The add-on folder is no longer a normal folder. It will not be deleted automatically.',
  'La carpeta no contiene un complemento verificable de Linuxbox. No se eliminará automáticamente.':
    'The folder does not contain a verifiable Linuxbox add-on. It will not be deleted automatically.',
  'Esta cuenta está suspendida de Xbox Live. Revisa el estado de la cuenta en xbox.com.':
    'This account is suspended from Xbox Live. Check the account status at xbox.com.',
  'Esta cuenta está suspendida. Revisa el estado de la cuenta en account.microsoft.com.':
    'This account is suspended. Check the account status at account.microsoft.com.',
  'Esta cuenta de Microsoft todavía no tiene un perfil de Xbox. Créalo en xbox.com y vuelve a intentarlo.':
    'This Microsoft account does not have an Xbox profile yet. Create one at xbox.com and try again.',
  'La cuenta necesita aceptar los términos de Xbox Live. Inicia sesión en xbox.com para continuar.':
    'The account needs to accept the Xbox Live terms. Sign in at xbox.com to continue.',
  'Xbox Live no está disponible en el país o la región de esta cuenta.':
    'Xbox Live is not available in this account\'s country or region.',
  'Esta cuenta pertenece a un menor y necesita la aprobación de un adulto del grupo familiar.':
    'This account belongs to a minor and needs approval from an adult in the family group.',
  'La configuración familiar de esta cuenta no permite iniciar sesión en Xbox Live.':
    'This account\'s family settings do not allow signing in to Xbox Live.',
  'Has cancelado el inicio de sesión en el navegador.':
    'You cancelled sign-in in the browser.',
  'Microsoft rechazó ese código. Solicita uno nuevo e inténtalo de nuevo.':
    'Microsoft rejected that code. Request a new one and try again.',
  'Microsoft no pudo completar el inicio de sesión con ese código. Inténtalo de nuevo.':
    'Microsoft could not complete sign-in with that code. Try again.',
  'Inicio de sesión cancelado en la ventana de Microsoft.':
    'Sign-in cancelled in the Microsoft window.',
  'La sesión de Microsoft expiró o fue revocada. Inicia sesión de nuevo.':
    'The Microsoft session expired or was revoked. Sign in again.',
  'Microsoft no pudo completar el inicio de sesión. Inténtalo de nuevo.':
    'Microsoft could not complete sign-in. Try again.',
  'Las opciones de lanzamiento no pueden contener saltos de línea.':
    'Launch options cannot contain line breaks.',

  // Navigation and window chrome
  Inicio: 'Home',
  Tienda: 'Store',
  Biblioteca: 'Library',
  Descargas: 'Downloads',
  Ajustes: 'Settings',
  'Navegación principal': 'Main navigation',
  'Iniciar sesión': 'Sign in',
  Acceder: 'Sign in',
  'Cuenta de {gamertag}': '{gamertag} account',
  Minimizar: 'Minimize',
  Restaurar: 'Restore',
  Maximizar: 'Maximize',
  Cerrar: 'Close',
  'Cerrar aviso': 'Dismiss notification',
  'Cerrar ficha': 'Close details',
  'Cerrar instalación': 'Close installation',
  'Cerrar desinstalación': 'Close uninstall',
  'Cerrar importación de juego': 'Close game import',
  'Cerrar inicio de sesión': 'Close sign-in',

  // Common actions
  Actualizar: 'Refresh',
  'Actualizando…': 'Refreshing…',
  Reintentar: 'Retry',
  Cancelar: 'Cancel',
  Continuar: 'Continue',
  Copiar: 'Copy',
  Copiado: 'Copied',
  Instalar: 'Install',
  Instalando: 'Installing',
  Instalado: 'Installed',
  Desinstalar: 'Uninstall',
  'Desinstalando…': 'Uninstalling…',
  Jugar: 'Play',
  Detener: 'Stop',
  'Deteniendo…': 'Stopping…',
  'Iniciando…': 'Starting…',
  Abrir: 'Open',
  'Abrir carpeta': 'Open folder',
  'Abrir biblioteca': 'Open library',
  'Ver biblioteca': 'View library',
  'Ir a la tienda': 'Go to store',
  'Ver registro': 'View log',
  'Buscar': 'Search',
  'Buscando…': 'Searching…',
  'Pausar': 'Pause',
  'Reanudar': 'Resume',
  'Limpiar completados': 'Clear completed',
  'Limpiando…': 'Clearing…',
  'Seleccionar carpeta…': 'Choose folder…',
  'Añadir juego': 'Add game',
  'Añadir por ID': 'Add by ID',
  'Añadir un juego': 'Add a game',
  'Comprobando…': 'Checking…',
  'Preparando…': 'Preparing…',
  'Pendiente': 'Pending',
  'Pendiente de calcular': 'Pending calculation',
  'Descarga estimada': 'Estimated download',
  'Espacio libre': 'Free space',
  'Tamaño desconocido': 'Unknown size',
  'No compatible': 'Not supported',
  'Comprado': 'Purchased',
  'Añadido': 'Added',
  'Edición': 'Edition',
  'PC': 'PC',
  'Origen': 'Source',
  'Añadido manualmente': 'Added manually',
  'Desarrollador': 'Developer',
  'Editor': 'Publisher',
  'Fecha de lanzamiento': 'Release date',
  'Lanzamiento': 'Launch',
  'Categorías': 'Categories',
  'Estudio': 'Studio',
  'Tamaño': 'Size',
  'Product ID': 'Product ID',

  // Status
  'En cola': 'Queued',
  'Resolviendo paquete': 'Resolving package',
  'Resolviendo': 'Resolving',
  'Descargando': 'Downloading',
  'En pausa': 'Paused',
  'Paquete descargado': 'Package downloaded',
  'Cancelado': 'Cancelled',
  'Cancelada': 'Cancelled',
  'Error': 'Error',
  'Completado': 'Completed',
  'Inicializando': 'Initializing',
  'Preparando paquete': 'Preparing package',
  'Extrayendo': 'Extracting',
  'Finalizando': 'Finalizing',
  'Verificando': 'Verifying',
  'Disponible': 'Available',
  'Instalación completada': 'Installation complete',
  'Paquete listo en disco': 'Package ready on disk',
  'Descarga interrumpida': 'Download interrupted',
  'No hay descargas': 'No downloads',
  'Sin descargas': 'No downloads',

  // Format
  'Ahora mismo': 'Just now',
  'Jugado recientemente': 'Played recently',
  'Instalado en Linuxbox': 'Installed in Linuxbox',

  // App / splash / errors
  'Preparando Linuxbox': 'Preparing Linuxbox',
  'Linuxbox encontró un problema': 'Linuxbox ran into a problem',
  'La interfaz se detuvo antes de terminar de dibujarse. Reinicia la aplicación para volver al inicio.':
    'The interface stopped before it finished rendering. Restart the application to return to the start.',
  'Reiniciar Linuxbox': 'Restart Linuxbox',
  'Sesión iniciada como {gamertag}.': 'Signed in as {gamertag}.',
  'No se pudo iniciar {title}: {message}': 'Could not launch {title}: {message}',
  'No se pudo iniciar el juego.': 'Could not launch the game.',
  'No se pudo detener el juego.': 'Could not stop the game.',
  'No se pudo actualizar la biblioteca.': 'Could not refresh the library.',
  'No se pudo cerrar la sesión. Inténtalo desde Ajustes.':
    'Could not sign out. Try again from Settings.',
  'No se pudo abrir la carpeta de instalación.':
    'Could not open the installation folder.',
  'No se pudo actualizar la descarga.': 'Could not update the download.',
  'No se pudo limpiar la cola de descargas.':
    'Could not clear the download queue.',
  'No se pudo iniciar Microsoft Store en el navegador.':
    'Could not open Microsoft Store in the browser.',
  'No se pudo abrir Microsoft Store en el navegador.':
    'Could not open Microsoft Store in the browser.',

  // Home
  'Tu biblioteca, lista para jugar.': 'Your library, ready to play.',
  'Abre tu biblioteca para instalar o lanzar tus juegos de Microsoft Store.':
    'Open your library to install or launch your Microsoft Store games.',
  'Conecta tu cuenta de Microsoft': 'Connect your Microsoft account',
  'Tu biblioteca de Xbox, tus logros y tus licencias en un solo lugar. La tienda seguirá disponible sin iniciar sesión.':
    'Your Xbox library, achievements and licenses in one place. The store stays available without signing in.',
  'Últimos jugados': 'Recently played',
  'Aún no hay partidas recientes': 'No recent games yet',
  'Cuando juegues desde Linuxbox, tus últimos juegos aparecerán aquí.':
    'When you play from Linuxbox, your recent games will appear here.',
  'Descubre algo nuevo': 'Discover something new',
  'El destacado y «Últimos jugados» usan tus partidas reales de Linuxbox; la tienda muestra recomendados reales de Microsoft Store. «Descubre algo nuevo» sigue siendo demostración; la compra y la instalación desde la tienda llegarán más adelante.':
    'The featured game and Recently played use your real Linuxbox sessions; the store shows real Microsoft Store recommendations. Discover something new is still demo content; purchasing and installing from the store will come later.',
  'Jugando ahora': 'Playing now',
  'En tu biblioteca': 'In your library',
  'Iniciando {title} con {proton}.': 'Starting {title} with {proton}.',
  'Deteniendo {title}…': 'Stopping {title}…',
  'Portada de {title}': 'Cover for {title}',
  'Linuxbox': 'Linuxbox',

  // Store
  'Juegos recomendados de Microsoft Store para descubrir en Linux. Solo consulta.':
    'Microsoft Store recommendations to discover on Linux. Read-only.',
  'Cargando recomendados de Microsoft Store…':
    'Loading Microsoft Store recommendations…',
  'No se pudieron cargar los recomendados': 'Could not load recommendations',
  'No se pudieron cargar los recomendados de Microsoft Store.':
    'Could not load Microsoft Store recommendations.',
  'Comprueba tu conexión e inténtalo de nuevo. La tienda no necesita iniciar sesión.':
    'Check your connection and try again. The store does not require signing in.',
  'Microsoft Store': 'Microsoft Store',
  'Destacados': 'Featured',
  'Recomendados': 'Recommended',
  'Juegos recomendados': 'Recommended games',
  'Selección pública de Microsoft Store. Los precios pueden variar; esta página no realiza compras ni instalaciones.':
    'Public Microsoft Store selection. Prices may change; this page does not make purchases or installations.',
  'Incluido': 'Included',
  'Oferta': 'Deal',
  'Precio actual: {price}. Precio original: {original}':
    'Current price: {price}. Original price: {original}',
  'Precio: {price}': 'Price: {price}',
  'Precio original': 'Original price',
  'Descuento': 'Discount',
  'Ver en Microsoft Store': 'View in Microsoft Store',
  'Esta ficha solo muestra información pública de Microsoft Store. Linuxbox no compra ni instala desde aquí.':
    'This page only shows public Microsoft Store information. Linuxbox does not purchase or install from here.',
  '{count} títulos': '{count} titles',
  '{count} oferta': '{count} deal',
  '{count} ofertas': '{count} deals',

  // Library
  'Tus juegos comprados en Microsoft Store y tus instalaciones locales.':
    'Your Microsoft Store purchases and local installations.',
  'Conecta tu cuenta para ver tu biblioteca':
    'Connect your account to see your library',
  'Inicia sesión con Microsoft para cargar los juegos que has comprado en Microsoft Store. La biblioteca se guardará en caché en este equipo para que puedas consultarla sin conexión.':
    'Sign in with Microsoft to load the games you have purchased from Microsoft Store. The library is cached on this device for offline viewing.',
  'Buscar en tu biblioteca': 'Search your library',
  'Filtrar por disponibilidad': 'Filter by availability',
  'Mostrar todos los juegos': 'Show all games',
  'Todos': 'All',
  'Juegos instalados o con paquete de PC disponible':
    'Installed games or games with a PC package',
  'Disponibles': 'Available',
  'Juegos sin paquete de PC o ediciones': 'Games without a PC package or editions',
  'No disponibles': 'Unavailable',
  'Actualizado {date}': 'Updated {date}',
  'Biblioteca de Microsoft Store': 'Microsoft Store library',
  'Conecta Microsoft Store': 'Connect Microsoft Store',
  'Introduce este código en {url} para autorizar la lectura de tus compras. Es una autorización adicional de Microsoft Store; tu sesión de Xbox seguirá activa.':
    'Enter this code at {url} to authorize reading your purchases. This is an additional Microsoft Store authorization; your Xbox session stays active.',
  'Esperando a que completes la autorización…':
    'Waiting for you to complete authorization…',
  'Tu cuenta de Xbox ya está conectada. Microsoft pide una autorización adicional de Store para leer los juegos que has comprado. Solo tendrás que hacerlo una vez.':
    'Your Xbox account is already connected. Microsoft asks for an additional Store authorization to read the games you have purchased. You only need to do this once.',
  'Generando código…': 'Generating code…',
  'Autorizar Microsoft Store': 'Authorize Microsoft Store',
  'Cargando tus juegos comprados desde Microsoft Store…':
    'Loading your purchased games from Microsoft Store…',
  'No hay juegos comprados': 'No purchased games',
  'No encontramos compras en esta cuenta. Si acabas de comprar un juego, pulsa Actualizar. También puedes comprobar la cuenta en xbox.com o añadir un juego por su ID de Microsoft Store.':
    'We found no purchases on this account. If you just bought a game, press Refresh. You can also check the account at xbox.com or add a game by its Microsoft Store ID.',
  'Actualizar biblioteca': 'Refresh library',
  'No se pudo cargar la biblioteca': 'Could not load the library',
  'Volver a iniciar sesión': 'Sign in again',
  'Reintentando…': 'Retrying…',
  'No hay juegos disponibles para descargar o jugar.':
    'No games available to download or play.',
  'No hay juegos sin descarga directa.': 'No games without a direct download.',
  'Limpiar filtros': 'Clear filters',
  'Se muestran juegos comprados en Microsoft Store y juegos instalados localmente; no se incluyen juegos de Game Pass ni aplicaciones. Si una compra no aparece, puedes añadirla por ID. El lanzamiento usa el backend local de Xodus y las versiones de Proton de {path}.':
    'Shows Microsoft Store purchases and locally installed games; Game Pass games and applications are not included. If a purchase is missing, you can add it by ID. Launching uses the local Xodus backend and the Proton versions in {path}.',
  'Ficha': 'Details',
  'Biblioteca actualizada: {count} juegos comprados.':
    'Library refreshed: {count} purchased games.',
  'No hay juegos comprados en esta cuenta.': 'There are no purchased games on this account.',
  'Añadir juego a la biblioteca': 'Add a game to the library',
  'Si compraste un juego en Microsoft Store y no aparece en la lista automática, añádelo con su ID de producto o el enlace de su ficha. Es útil para compras hechas en Xbox que Microsoft no devuelve en el listado de PC.':
    'If you purchased a game from Microsoft Store and it does not appear in the automatic list, add it by product ID or Store link. This is useful for Xbox purchases that Microsoft does not return in the PC list.',
  'ID de producto o enlace de Microsoft Store':
    'Product ID or Microsoft Store link',
  'Se comprobará el paquete de PC con Microsoft Store y se usará la licencia de tu cuenta al instalar o jugar. No se compra nada.':
    'The PC package will be checked with Microsoft Store and your account license will be used when installing or playing. Nothing is purchased.',
  '{title} se añadió a la biblioteca.': '{title} was added to the library.',
  'El ID del juego no es válido. Usa un ID de 12 caracteres o un enlace de Microsoft Store.':
    'The game ID is invalid. Use a 12-character ID or a Microsoft Store link.',
  'Inicia sesión con Microsoft antes de añadir un juego a la biblioteca.':
    'Sign in with Microsoft before adding a game to the library.',
  'Microsoft Store no devolvió información para ese juego. Comprueba el ID e inténtalo de nuevo.':
    'Microsoft Store did not return information for that game. Check the ID and try again.',
  'Ese producto no tiene un paquete de PC instalable. Usa el ID del juego base de Microsoft Store.':
    'That product has no installable PC package. Use the base game ID from Microsoft Store.',

  // Library game details
  'Vinculado a tu cuenta de Xbox y Microsoft Store.':
    'Linked to your Xbox and Microsoft Store account.',
  'Esta edición agrupa varios productos de Microsoft Store. El juego base y sus complementos se administran desde la ficha del juego.':
    'This edition groups several Microsoft Store products. The base game and its add-ons are managed from the game details.',
  'Este juego forma parte de tus compras de Microsoft Store. Puedes elegir una versión de Proton y lanzarlo desde este equipo.':
    'This game is part of your Microsoft Store purchases. You can choose a Proton version and launch it from this device.',
  'Es una edición o paquete que agrupa juegos y complementos.':
    'This is an edition or bundle that groups games and add-ons.',
  'Este juego no es compatible con el instalador y el runtime actuales.':
    'This game is not supported by the current installer and runtime.',
  'Abrir {title}': 'Open {title}',
  'Juego en ejecución': 'Game running',
  'Proton y ejecución': 'Proton and launch',
  'Proton para DXVK/VKD3D': 'Proton for DXVK/VKD3D',
  'Versión de Proton': 'Proton version',
  'Automático': 'Automatic',
  'Opciones de lanzamiento': 'Launch options',
  'Argumentos extra para el ejecutable, como en Steam. Separa los argumentos con espacios; usa comillas para valores con espacios.':
    'Extra arguments for the executable, as in Steam. Separate arguments with spaces; use quotes for values with spaces.',
  'Guardados en la nube': 'Cloud saves',
  'Sincronizar al iniciar. La primera carga puede tardar varios minutos.':
    'Sync on launch. The first load can take several minutes.',
  'Omitir la descarga masiva y usar la caché local.':
    'Skip the bulk download and use the local cache.',
  'No hay versiones de Proton en {path}.':
    'There are no Proton versions in {path}.',
  'Analizando ejecutable y compatibilidad…':
    'Analyzing executable and compatibility…',
  'EAC runtime instalado': 'EAC runtime installed',
  'BattlEye runtime instalado': 'BattlEye runtime installed',
  'Detén el juego antes de desinstalarlo.':
    'Stop the game before uninstalling it.',
  'Detén el juego antes de instalar el complemento.':
    'Stop the game before installing the add-on.',
  'Detén el juego antes de desinstalar el complemento.':
    'Stop the game before uninstalling the add-on.',
  'Este juego GDK usa el runtime experimental de Xodus (runtime Standard de Nexus + bridge TCP de xodus-service). La sincronización de guardados en la nube está activada; la primera carga puede tardar varios minutos. Si se queda en “CARGANDO… ESPERA”, desactívala arriba. El Proton seleccionado solo aporta DXVK/VKD3D.':
    'This GDK game uses the experimental Xodus runtime (Nexus Standard runtime + xodus-service TCP bridge). Cloud save sync is enabled; the first load can take several minutes. If it stays on “LOADING… PLEASE WAIT”, disable it above. The selected Proton only provides DXVK/VKD3D.',
  'Este juego GDK usa el runtime experimental de Xodus (runtime Standard de Nexus + bridge TCP de xodus-service). La descarga masiva de guardados está desactivada; se usa la caché local. El Proton seleccionado solo aporta DXVK/VKD3D.':
    'This GDK game uses the experimental Xodus runtime (Nexus Standard runtime + xodus-service TCP bridge). The bulk save download is disabled; the local cache is used. The selected Proton only provides DXVK/VKD3D.',
  'El lanzamiento usa el backend local de Xodus para materializar el ejecutable y Proton para ejecutarlo. Cambiar de Proton reutiliza el prefijo de Xodus y puede actualizarlo; la compatibilidad con anticheat y DRM depende del juego.':
    'Launching uses the local Xodus backend to materialize the executable and Proton to run it. Changing Proton reuses the Xodus prefix and may update it; anti-cheat and DRM compatibility depends on the game.',
  'Contenido adicional': 'Additional content',
  'Complementos': 'Add-ons',
  'Buscando complementos en Microsoft Store…':
    'Searching for add-ons on Microsoft Store…',
  'Microsoft Store no ha devuelto complementos para este juego.':
    'Microsoft Store returned no add-ons for this game.',
  'No se pudo instalar el complemento.': 'Could not install the add-on.',
  'Los complementos compatibles se descargan como contenido del juego base y se montan al iniciar. La licencia la verifica el backend de Xodus; Linuxbox no la elude.':
    'Supported add-ons are downloaded as base-game content and mounted on launch. The license is verified by the Xodus backend; Linuxbox does not bypass it.',
  'La licencia y el ejecutable se preparan con el adaptador temporal de Xodus; Proton se elige por juego.':
    'The license and executable are prepared with the temporary Xodus adapter; Proton is selected per game.',
  'La instalación usa el adaptador temporal de Xodus y queda pendiente de sustituirse por una implementación nativa.':
    'Installation uses the temporary Xodus adapter and is pending replacement with a native implementation.',
  'Abrir en Microsoft Store': 'Open in Microsoft Store',
  'Proton actualizado para {title}.': 'Proton updated for {title}.',
  'Se usará la versión automática de Proton.':
    'The automatic Proton version will be used.',
  'Sincronización en la nube activada para {title}.':
    'Cloud save sync enabled for {title}.',
  'Se omite la descarga masiva de guardados para {title}.':
    'Bulk save download is skipped for {title}.',
  'Opciones de lanzamiento guardadas.': 'Launch options saved.',
  'Opciones de lanzamiento borradas.': 'Launch options cleared.',
  'Todavía no hay registro de lanzamiento.':
    'There is no launch log yet.',
  '{title} ya estaba instalado.': '{title} was already installed.',
  'Descarga de {title} iniciada.': 'Download of {title} started.',
  'Progreso de {title}': 'Progress for {title}',

  // Install dialog
  'Instalación': 'Installation',
  'Elige el disco y la carpeta donde quieres preparar la instalación.':
    'Choose the disk and folder where you want to prepare the installation.',
  'Leyendo discos y espacio disponible…':
    'Reading disks and available space…',
  'Disco de instalación': 'Installation disk',
  'No hay discos disponibles': 'No disks available',
  '{size} libres': '{size} free',
  '(solo lectura)': '(read-only)',
  'Carpeta de instalación': 'Installation folder',
  'Se creará la carpeta si no existe. El juego se guardará exactamente en la ruta indicada.':
    'The folder will be created if it does not exist. The game will be saved exactly at the specified path.',
  'Ese disco es de solo lectura. Elige otro disco o una carpeta con permisos de escritura.':
    'That disk is read-only. Choose another disk or a folder with write permissions.',
  'No hay espacio suficiente: necesitas {needed} y quedan {free} libres.':
    'Not enough space: you need {needed} and {free} is free.',
  'Escribe una ruta absoluta que empiece por {slash}.':
    'Enter an absolute path starting with {slash}.',
  'Se descargará e instalará el paquete real de Microsoft Store. Ahora mismo la licencia y la extracción MSIXVC usan el backend local de Xodus como adaptador temporal; podrás seguir el progreso en Descargas.':
    'The real Microsoft Store package will be downloaded and installed. The license and MSIXVC extraction currently use the local Xodus backend as a temporary adapter; you can follow progress in Downloads.',
  'No se pudieron leer los discos del equipo.':
    'Could not read the device disks.',
  'No se pudo abrir el selector de carpetas.':
    'Could not open the folder picker.',
  'No se pudo preparar la instalación.': 'Could not prepare the installation.',

  // Downloads
  'Descarga y preparación de los paquetes de Microsoft Store.':
    'Download and preparation of Microsoft Store packages.',
  '{count} activa': '{count} active',
  '{count} activas': '{count} active',
  '{count} trabajos': '{count} jobs',
  'Oculta de Descargas las instalaciones completadas. No desinstala ni borra archivos.':
    'Hide completed installations from Downloads. Does not uninstall or delete files.',
  'No hay descargas pendientes': 'No pending downloads',
  'No hay instalaciones preparadas': 'No prepared installations',
  'Las instalaciones completadas se han ocultado de esta página. Tus juegos siguen disponibles en la Biblioteca.':
    'Completed installations are hidden from this page. Your games remain available in the Library.',
  'Abre tu Biblioteca y pulsa Instalar en un juego para elegir el disco y la carpeta de destino. La descarga aparecerá aquí.':
    'Open your Library and press Install on a game to choose the destination disk and folder. The download will appear here.',
  'Complemento de {title}': 'Add-on for {title}',
  'Paquete de Microsoft Store': 'Microsoft Store package',
  'Backend Xodus': 'Xodus backend',
  'Paquete de PC': 'PC package',
  'Paquete descargado. La instalación queda pendiente de la licencia de dispositivo de Microsoft Store (EKB).':
    'Package downloaded. Installation is waiting for the Microsoft Store device license (EKB).',
  'Descarga de {title} en pausa.': 'Download of {title} paused.',
  'Reanudando {title}.': 'Resuming {title}.',
  'Descarga de {title} cancelada.': 'Download of {title} cancelled.',
  'Descargas completadas limpiadas. Los juegos siguen instalados en la Biblioteca.':
    'Completed downloads cleared. The games remain installed in the Library.',
  'Cola de instalación': 'Installation queue',
  '{count} elementos': '{count} items',
  'Complemento': 'Add-on',
  'Complemento instalado': 'Add-on installed',
  'La descarga, licencia y extracción usan temporalmente el {backend} ({command}). Linuxbox no lee sus credenciales directamente. Esta dependencia debe sustituirse por una implementación nativa antes de distribuir el launcher; consulta el README.':
    'Download, licensing and extraction temporarily use the {backend} ({command}). Linuxbox does not read its credentials directly. This dependency must be replaced with a native implementation before distributing the launcher; see the README.',
  '{title} desinstalado.': '{title} uninstalled.',
  '{title} desinstalado. Los datos de Proton se conservaron.':
    '{title} uninstalled. Proton data was preserved.',
  'Backend local de Xodus': 'local Xodus backend',
  'xodus-cli streaming': 'xodus-cli streaming',

  // Settings
  'Cuenta, preferencias de la interfaz y estado de tu instalación.':
    'Account, interface preferences and installation status.',
  'Secciones de ajustes': 'Settings sections',
  'Cuenta': 'Account',
  'Apariencia': 'Appearance',
  'Sistema': 'System',
  'Acerca de': 'About',
  'Linuxbox usa tu cuenta de Microsoft para acceder a Xbox Live. La contraseña nunca pasa por la aplicación.':
    'Linuxbox uses your Microsoft account to access Xbox Live. Your password never passes through the application.',
  'Sesión cifrada en el llavero': 'Session encrypted in the keyring',
  'Sesión solo en memoria': 'Session in memory only',
  'Actualizando perfil…': 'Refreshing profile…',
  'Actualizar perfil': 'Refresh profile',
  'Cerrar sesión': 'Sign out',
  'Inicia sesión para traer tu gamertag, tu puntuación y tu biblioteca de Xbox. Linuxbox no almacena tu contraseña.':
    'Sign in to bring your gamertag, gamerscore and Xbox library. Linuxbox does not store your password.',
  'Iniciar sesión con Microsoft': 'Sign in with Microsoft',
  'Los tokens se guardan cifrados con el llavero del sistema.':
    'Tokens are stored encrypted with the system keyring.',
  'No hay llavero disponible: la sesión solo durará hasta cerrar Linuxbox.':
    'No keyring is available: the session only lasts until Linuxbox closes.',
  'Centro de cuentas de Microsoft': 'Microsoft account center',
  'Privacidad de Microsoft': 'Microsoft privacy',
  'Ajusta el idioma y cómo se mueve la interfaz. Linuxbox respeta también la preferencia de accesibilidad de tu escritorio.':
    'Adjust the language and how the interface moves. Linuxbox also respects your desktop accessibility preference.',
  'Idioma': 'Language',
  'Elige el idioma de la interfaz.': 'Choose the interface language.',
  'English': 'English',
  'Español': 'Español',
  'Reducir movimiento': 'Reduce motion',
  'Desactiva las animaciones de entrada y las transiciones largas en toda la aplicación.':
    'Disable entrance animations and long transitions across the application.',
  'Los cambios se guardan al instante y se aplican a la siguiente pantalla que abras.':
    'Changes are saved instantly and applied to the next screen you open.',
  'Estado de los componentes que Linuxbox necesita para descargar y lanzar juegos.':
    'Status of the components Linuxbox needs to download and launch games.',
  'Plataforma': 'Platform',
  'Arquitectura': 'Architecture',
  'Runtime de juegos': 'Game runtime',
  'No detectado': 'Not detected',
  'Catálogo': 'Catalog',
  'Inicio demo · Tienda Microsoft Store': 'Demo home · Microsoft Store',
  'Compra/instalación': 'Purchase/installation',
  'Sesión de Microsoft': 'Microsoft session',
  'Llavero del sistema': 'System keyring',
  'Solo en memoria': 'Memory only',
  'Versión': 'Version',
  'Acerca de Linuxbox': 'About Linuxbox',
  'Un cliente de Microsoft Store para Linux, pensado para llevar tu biblioteca de Xbox al escritorio sin perder la sensación de una consola.':
    'A Microsoft Store client for Linux, built to bring your Xbox library to the desktop without losing the feel of a console.',
  'Versión {version} · Canal de desarrollo': 'Version {version} · Development channel',
  'Esta compilación incluye la interfaz base, el catálogo de demostración y el inicio de sesión real con Microsoft y Xbox Live. Las descargas, el runtime y el lanzamiento de juegos se conectarán en las siguientes fases.':
    'This build includes the base interface, the demo catalog and real Microsoft/Xbox Live sign-in. Downloads, runtime and game launching will be connected in later phases.',
  'Compatible exclusivamente con Linux x86_64. No se admite ARM64.':
    'Linux x86_64 only. ARM64 is not supported.',
  'Perfil de Xbox actualizado.': 'Xbox profile refreshed.',
  'La sesión de Microsoft ya no es válida. Inicia sesión de nuevo.':
    'The Microsoft session is no longer valid. Sign in again.',
  'No se pudo actualizar el perfil. Comprueba tu conexión.':
    'Could not refresh the profile. Check your connection.',
  'Sesión cerrada. Tus tokens se han eliminado de este equipo.':
    'Signed out. Your tokens were removed from this device.',
  'No se pudo cerrar la sesión. Inténtalo de nuevo.':
    'Could not sign out. Try again.',
  'No se pudo guardar la preferencia de movimiento.':
    'Could not save the motion preference.',
  'No se pudo guardar el idioma.': 'Could not save the language.',

  // Auth dialog
  'Cuenta de Microsoft': 'Microsoft account',
  'Sesión iniciada': 'Signed in',
  'Ya estás conectado como {gamertag}.': 'You are signed in as {gamertag}.',
  'Termina en tu navegador': 'Finish in your browser',
  'Se abrió una pestaña en tu navegador. Introduce este código en ':
    'A tab opened in your browser. Enter this code at ',
  'Abre ': 'Open ',
  ' para iniciar sesión.': ' to sign in.',
  ' e introduce este código.': ' and enter this code.',
  'El código ya está en tu portapapeles.': 'The code is already in your clipboard.',
  'Si Microsoft no acepta la passkey en este equipo, elige {signInAnotherWay} / {otherWay}, o abre {link} en el móvil u otro PC donde tengas configurada la passkey. Linuxbox seguirá esperando.':
    'If Microsoft does not accept the passkey on this device, choose {signInAnotherWay}, or open {link} on your phone or another PC where the passkey is configured. Linuxbox will keep waiting.',
  'Abrir de nuevo': 'Open again',
  'Esperando a que completes el inicio de sesión…':
    'Waiting for you to complete sign-in…',
  'El código caduca a las {time}. No cierres Linuxbox mientras terminas en el navegador.':
    'The code expires at {time}. Do not close Linuxbox while you finish in the browser.',
  'Completa el inicio de sesión': 'Complete sign-in',
  'Esperando a Microsoft': 'Waiting for Microsoft',
  'Se abrió una ventana segura de Microsoft. Completa el inicio de sesión allí y vuelve a Linuxbox.':
    'A secure Microsoft window opened. Complete sign-in there and return to Linuxbox.',
  'Dirección final del navegador': 'Final browser address',
  'Completar inicio de sesión': 'Complete sign-in',
  'Abrir el navegador de nuevo': 'Open the browser again',
  'La dirección contiene un token de acceso. Pégala solo en Linuxbox y no la compartas.':
    'The address contains an access token. Paste it only into Linuxbox and do not share it.',
  'Inicia sesión con Microsoft': 'Sign in with Microsoft',
  'Conecta tu cuenta para traer tu biblioteca de Xbox, tus logros y tus licencias a Linuxbox.':
    'Connect your account to bring your Xbox library, achievements and licenses to Linuxbox.',
  'Tu biblioteca de Xbox': 'Your Xbox library',
  'Juegos, contenido y licencias que ya tienes.':
    'Games, content and licenses you already own.',
  'Perfil y logros': 'Profile and achievements',
  'Tu gamertag, tu puntuación y tu progreso.':
    'Your gamertag, gamerscore and progress.',
  'Una sesión protegida': 'A protected session',
  'La contraseña la gestiona Microsoft, nunca Linuxbox.':
    'Microsoft handles your password, never Linuxbox.',
  'Iniciar sesión en el navegador': 'Sign in with the browser',
  'Usar la ventana de Microsoft': 'Use the Microsoft window',
  'Método manual: pegar URL de redirección': 'Manual method: paste redirect URL',
  'Si Microsoft te pide {face}, usa el inicio de sesión en el navegador. La ventana embebida no puede abrir esos diálogos en Linux.':
    'If Microsoft asks for {face}, use browser sign-in. The embedded window cannot open those dialogs on Linux.',
  'Tu sesión se guardará cifrada en el llavero del sistema.':
    'Your session will be stored encrypted in the system keyring.',
  'No hay un llavero disponible: la sesión durará hasta cerrar Linuxbox.':
    'No keyring is available: the session will last until Linuxbox closes.',
  'No se pudo abrir la ventana de Microsoft. Inténtalo de nuevo o usa el navegador.':
    'Could not open the Microsoft window. Try again or use the browser.',
  'No se pudo generar el código de inicio de sesión. Comprueba tu conexión e inténtalo de nuevo.':
    'Could not generate the sign-in code. Check your connection and try again.',
  'No se pudo abrir el navegador. Comprueba tu navegador predeterminado e inténtalo de nuevo.':
    'Could not open the browser. Check your default browser and try again.',
  'Pega la dirección final del navegador para completar el inicio de sesión.':
    'Paste the final browser address to complete sign-in.',
  'No se pudo completar el inicio de sesión con esa dirección. Vuelve a copiarla desde el navegador.':
    'Could not complete sign-in with that address. Copy it from the browser again.',
  'Completa el inicio de sesión en el navegador y pega la dirección final, la que empieza por login.live.com/oauth20_desktop.srf.':
    'Complete sign-in in the browser and paste the final address, the one starting with login.live.com/oauth20_desktop.srf.',

  // Uninstall
  'Desinstalación': 'Uninstall',
  '¿Desinstalar {title}?': 'Uninstall {title}?',
  'Se eliminará la carpeta del complemento y dejará de montarse al iniciar el juego. La compra seguirá disponible en tu biblioteca de Microsoft Store.':
    'The add-on folder will be deleted and will no longer be mounted when the game starts. The purchase remains available in your Microsoft Store library.',
  'Se eliminará la carpeta de instalación y el juego dejará de aparecer como instalado. La compra seguirá disponible en tu biblioteca de Microsoft Store.':
    'The installation folder will be deleted and the game will no longer appear as installed. The purchase remains available in your Microsoft Store library.',
  'Carpeta que se eliminará': 'Folder to delete',
  'Se conservarán los datos de Proton (partidas guardadas y configuración) para evitar pérdidas accidentales.':
    'Proton data (saved games and configuration) will be preserved to avoid accidental loss.',
  'No se pudo desinstalar el juego.': 'Could not uninstall the game.',

  // Demo / game details
  'El motor de juegos todavía no está conectado. {title} se lanzará desde aquí en la siguiente fase.':
    'The game engine is not connected yet. {title} will launch from here in a later phase.',
  'La compra e instalación desde la tienda llegarán más adelante. La ficha de {title} ya está lista.':
    'Purchasing and installing from the store will come later. The page for {title} is ready.',
  'El motor de juegos se conectará en la siguiente fase. Esta ficha ya está preparada para los datos reales de la tienda.':
    'The game engine will be connected in a later phase. This page is ready for real store data.',
};

export function normalizeLanguage(value: unknown): Language | null {
  if (typeof value !== 'string') {
    return null;
  }
  const normalized = value.toLowerCase();
  if (normalized === 'en' || normalized.startsWith('en-')) {
    return 'en';
  }
  if (normalized === 'es' || normalized.startsWith('es-')) {
    return 'es';
  }
  return null;
}

export function translate(
  language: Language,
  source: string,
  vars?: TranslationVars
): string {
  let text = language === 'en' ? (EN[source] ?? source) : source;
  if (vars) {
    for (const [name, value] of Object.entries(vars)) {
      text = text.replaceAll(`{${name}}`, String(value));
    }
  }
  return text;
}

export function localeFor(language: Language): string {
  return language === 'en' ? 'en-US' : 'es-ES';
}

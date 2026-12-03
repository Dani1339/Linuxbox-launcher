<p align="center">
  <img src="assets/icon.png" width="112" height="112" alt="Linuxbox Launcher icon" />
</p>

<h1 align="center">Linuxbox Launcher</h1>

<p align="center">
  A Microsoft Store PC game launcher for Linux x86_64.
</p>

Linuxbox is an independent Electron + React launcher for Microsoft Store games
on Linux. It signs in with a Microsoft/Xbox account, reads owned Store games,
installs packages through a local compatibility backend, and launches titles
with Proton or the experimental Xodus GDK runtime.

> **Development status.** This is version `0.1.0`, a development build. The
> supported installation path is building from source with the steps below. The
> Xodus backend/runtime integration is temporary technical debt. Linuxbox does
> not bypass DRM or anti-cheat protections.

## Features

- Microsoft/Xbox sign-in with device-code or browser flow and encrypted session
  storage when a system keyring is available. Tokens stay in the Electron main
  process; the renderer only receives library and runtime data.
- Owned-game library with search, availability filters, and a fallback for
  Microsoft Store entitlement checks.
- Independent application identity and data folder. Linuxbox does not reuse
  Nexus or Xodus profiles, folders, or app IDs.
- Real package installation: disk and folder selection, pause/resume, cancel,
  progress, DLC management, and a clean-up action for completed downloads.
- Per-game Proton selection from `compatibilitytools.d`.
- GDK/MSIXVC launch support through the experimental Xodus runtime.
- Home screen with the most recently played games and direct play/stop actions.
- Read-only Microsoft Store recommendations with current/original prices and
  discount badges.
- Linux x86_64 only; ARM64 is rejected at startup.

## Requirements

- Linux **x86_64**. ARM64 is not supported.
- Node.js **22.12 or newer** and npm (required by Electron 45).
- A Secret Service provider such as GNOME Keyring or KWallet for persistent
  encrypted sessions. Without one, sign-in works but the session lives only in
  memory.
- A Microsoft account with an Xbox profile, Microsoft Store access, and
  ownership of the games you want to install.
- Network access to Microsoft and Xbox services.
- Proton or GE-Proton installed in
  `~/.local/share/Steam/compatibilitytools.d`.
- A compatible local **Xodus backend** (`xodus-cli`) and, for GDK titles, the
  matching `xodus-service` runtime. Linuxbox does not ship these binaries.

### Xodus backend

Linuxbox currently uses the Xodus backend for package download, license
handling, library fallback, and the experimental GDK runtime. This dependency is
documented technical debt and is isolated from the rest of the application.

Linuxbox looks for the backend automatically in the local Xodus installation.
If it is installed elsewhere, point Linuxbox to it explicitly:

```bash
export LINUXBOX_XODUS_CLI=/path/to/xodus-cli
export LINUXBOX_XODUS_RUNTIME=/path/to/xodus-runtime
```

Upstream projects: [Nexus Launcher](https://github.com/domsvoboda/nexus-launcher)
and [Nexus backend](https://github.com/domsvoboda/nexus-backend). Linuxbox is
independent and is not affiliated with those projects.

## Build and run

There is currently no graphical installer. The supported development path is
building from source:

```bash
git clone https://github.com/Dani1339/Linuxbox-launcher.git
cd Linuxbox-launcher
npm install
npm run build
npm start
```

`npm install` also downloads the Electron runtime. If scripts were disabled,
run `npx install-electron` before starting the launcher.

For development:

```bash
npm run dev
```

Useful checks:

```bash
npm run typecheck
npm test
```

`electron-builder` is configured for an AppImage target. No prebuilt binaries
are included in this repository; build your own with:

```bash
npx electron-builder --linux AppImage
```

## First launch

1. Sign in with Microsoft. The device-code flow is recommended for passkeys,
   Windows Hello, PINs, and security keys.
2. When prompted, grant the additional Microsoft Store Collections permission
   so Linuxbox can read owned games.
3. Open **Library**, choose a game, click **Install**, and select a disk with
   enough free space plus a destination folder.
4. Optionally choose a Proton version for that game in its details panel.
5. Launch the game. GDK/MSIXVC titles use the Xodus runtime automatically when
   detected.

## Tested games

These are the configurations verified by the maintainers. Other Store titles
may appear in the library but have not been fully launch-tested.

| Game | Package | Result |
| --- | --- | --- |
| **Forza Horizon 5** | MSIXVC / GDK | **Playable offline.** Reaches the open world; the Hot Wheels and Rally Adventure DLCs were installed and verified. Online is not supported: Forza WebServices `Logon` returns HTTP 403 under the current Xodus runtime. |
| **Minecraft for Windows** | MSIXVC (UWP) | **Not compatible.** Fails because Windows App Runtime 1.8 is unavailable; Linuxbox marks it as **No compatible** and disables launch. |
| **Minecraft Launcher** | MSIXVC | **Installation path verified** with Xodus streaming. Full gameplay was not validated. |

Forza Horizon 5 online play is a known runtime limitation. Linuxbox does not
attempt to bypass client validation, anti-tamper, or anti-cheat. Use the Steam
version with Proton, Windows, or an Xbox console for online play.

## Current limitations

- The Xodus CLI/runtime integration is an external temporary dependency. A
  native implementation is planned.
- Forza Horizon 5 online modes are not supported.
- GDK/Xbox titles are experimental and may regress between runtime versions.
- UWP/MSIX packages that require Windows App Runtime may not run. Kernel-level
  anti-cheat is not supported, and Linuxbox does not bypass it.
- The Store page is read-only: it shows real recommendations but does not
  support search, purchase, or installation from the Store.
- Home shows real recently played games, but the **Descubre algo nuevo**
  ("Discover something new") shelf is still demo content.
- Microsoft may reject the direct Store Collections token for entitlement
  queries. In that case Linuxbox uses a local Xodus library fallback and keeps
  the last cached/installed library visible.
- Cloud save synchronization is per-game and handled by the Xodus runtime. It
  can be disabled from the game details panel.
- Only Linux x86_64 is supported. ARM64 is rejected before the window opens.

## Credits

- **Linuxbox Launcher contributors** — application code, design, and original
  demo artwork.
- **Xodus / Xodus Nexus** — temporary backend, runtime integration, and
  compatibility research. Linuxbox is an independent project and is not
  affiliated with Xodus.
- **Nexus Launcher** — reference architecture and testing groundwork.
- **Microsoft and Xbox** — Store/Xbox services and public metadata. Linuxbox is
  not affiliated with or endorsed by Microsoft.
- **Valve, Proton, Wine, DXVK, and VKD3D** — the Linux compatibility stack used
  to run Windows titles.
- **Electron, React, TypeScript, Vite, Vitest, electron-builder, and
  lucide-react** — application framework and tooling.
- **Fontsource** and the **Archivo**, **Saira Condensed**, and **IBM Plex Mono**
  typefaces, distributed under their respective licenses.
- **Figma reference** — source of the current neutral color palette.

Game titles, trademarks, and store artwork belong to their respective owners.

## License

Linuxbox Launcher is released under the **MIT License**.

Copyright (c) 2026 Linuxbox Launcher contributors.

See [LICENSE](LICENSE) for the full text. Third-party components, fonts, game
artwork, trademarks, and Microsoft/Xbox services remain subject to their own
terms and licenses.

## Disclaimer

Linuxbox is a development project and is not affiliated with Microsoft, Xbox,
Valve, Proton, Xodus, or Nexus. Microsoft Store behavior and compatibility can
change at any time. Use the launcher at your own risk. No DRM, license, or
anti-cheat protection is bypassed.

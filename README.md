<p align="center">
  <img src="assets/icon.png" width="112" height="112" alt="Linuxbox Launcher icon" />
</p>

<h1 align="center">Linuxbox Launcher</h1>

<p align="center">
  A Microsoft Store PC game launcher for Linux x86_64.
</p>

Linuxbox is an independent Microsoft Store games launcher for Linux. It signs in trough a Microsoft/Xbox account, reads owned Store games, installs packages through a local compatibility backend, and launches titles with Proton or the experimental Xodus GDK runtime.


## Features

- Microsoft/Xbox sign-in with device-code or browser flow and encrypted session
  storage when a system keyring is available. Tokens stay in the Electron main
  process; the renderer only receives library and runtime data.
- Owned-game library with search, availability filters, and a fallback for
  Microsoft Store entitlement checks. Purchases missing from Microsoft's PC
  entitlement list can be added by product ID or Store link.
- Independent application identity and data folder. Linuxbox does not reuse
  Nexus or Xodus profiles, folders, or app IDs.
- Real package installation: disk and folder selection, pause/resume, cancel,
  progress, DLC management, and a clean-up action for completed downloads.
- Per-game Proton selection from `compatibilitytools.d`.
- GDK/MSIXVC launch support through the experimental Xodus runtime.
- Home screen with the most recently played games and direct play/stop actions.
- Read-only Microsoft Store recommendations with current/original prices and
  discount badges.
- English and Spanish interface with a language selector in Settings.
- Linux x86_64 only; ARM64 is rejected at startup.

### Xodus backend

Linuxbox currently uses the Xodus backend for package download, license
handling, library fallback, and the experimental GDK runtime. This dependency is
documented technical debt and is isolated from the rest of the application.

Upstream projects: [Nexus Launcher](https://github.com/domsvoboda/nexus-launcher)
and [Nexus backend](https://github.com/domsvoboda/nexus-backend). Linuxbox is
independent to those projects.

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

## Sign-in and passkeys

The recommended path is **Sign in with the browser** (device code). Linuxbox
shows a short code, copies it to the clipboard, and opens
`microsoft.com/link` in your default browser:

1. Enter the code and sign in with your Microsoft account.
2. Use a passkey, Windows Hello, PIN, or security key in that browser.
3. If the browser is on another device, complete the code there; Linuxbox keeps
   polling for up to 15 minutes.

The embedded Microsoft window cannot display some platform-authenticator
dialogs on Linux. If it rejects a passkey, choose **Sign in another way** or
close it and use the browser flow instead.

If the device-code flow is unavailable, use **Manual method: paste redirect
URL**:

1. Open the Microsoft sign-in page from Linuxbox.
2. Complete sign-in. The browser ends on
   `login.live.com/oauth20_desktop.srf#...`.
3. Copy the complete final address and paste it into Linuxbox.

That address contains a short-lived access token. Paste it only into Linuxbox,
never share it, and close the browser tab afterwards. Linuxbox never receives
your password; the device-code and manual flows only return OAuth tokens.

## Tested games

These are the configurations verified by the maintainers. Other Store titles
may appear in the library but have not been fully launch-tested.

| Game | Package | Result |
| --- | --- | --- |
| **Forza Horizon 5** | MSIXVC / GDK | **Playable offline.** Reaches the open world; the Hot Wheels and Rally Adventure DLCs were installed and verified. Online is not supported: Forza WebServices `Logon` returns HTTP 403 under the current Xodus runtime. |
| **Microsoft Flight Simulator** | N/A | N/A |
| **Minecraft Launcher** | MSIXVC | **Installation path verified** with Xodus streaming. Full gameplay was not validated. |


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

# N-Droid

N-Droid is a Windows software catalog and installer manager. It is delivered as an installable WebApp (PWA) and a Windows desktop application with an EXE installer.

## Features

- Curated Windows software catalog, categories, search, app details, and local bookmarks.
- Public GitHub and GitLab repository discovery and release inspection.
- Windows installer/source archive downloads with progress, pause, resume, retry, and history.
- Persistent partial download data in the browser Origin Private File System (OPFS) where supported.
- WinGet, Scoop, and Chocolatey script generation with package-ID validation.
- Installed-app tracking starts empty; finishing a download does not mark an app as installed.
- Light, dark, and system themes.
- Installable PWA with an offline app shell.
- Windows desktop app hosts its API locally and can launch a downloaded Windows installer after an explicit user click.

## Local development

Requires Node.js 22.12+.

```bash
npm install
npm run dev
```

Open the URL printed in the terminal (normally http://localhost:3000).

## Build

```bash
npm run lint
npm test
npm run build
npm run build:windows
```

- `N-Droid-WebApp` contains the static WebApp/PWA output from `dist/`.
- `N-Droid-Windows-EXE-Installer` contains the Windows NSIS setup executable.

Every push to `main` runs type-checks and unit tests, builds the WebApp, then builds the Windows installer. The same two build jobs can be started manually from GitHub Actions.

## Download and installation behavior

A completed transfer means the installer file was saved, not that the application was installed. In the Windows desktop build, choose **Run installer** in Downloads. In a browser, open the file from your Windows Downloads folder. Mark an app installed only after setup has finished.

Chromium browsers with OPFS support persist partial data on disk so interrupted transfers can resume after refresh or restart. Other browsers use an in-memory fallback.

## Security

- Download URLs are limited to approved HTTPS hosts with validated redirect destinations.
- Package IDs are checked before being placed into WinGet, Scoop, Chocolatey, PowerShell, or CMD commands.
- Installer files are not launched automatically; the user must explicitly click **Run installer**.
- The Windows installer is not code-signed, so Windows may show its standard unknown-publisher warning.

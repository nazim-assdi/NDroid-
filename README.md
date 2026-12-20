# N-Droid

N-Droid is an open-source software catalog and installer manager for Windows, with a Progressive Web App, an Electron desktop build, and an Android companion APK.

## Features

- Curated Windows software catalog, categories, search, app details, and local bookmarks.
- Public GitHub and GitLab repository discovery and release inspection.
- Windows installer/source archive downloads with progress, pause, resume, retry, and history.
- Persistent partial download data in OPFS where supported.
- WinGet, Scoop, and Chocolatey script generation with package-ID validation.
- Installed-app tracking starts empty; finishing a download no longer marks an app as installed.
- Light, dark, and system themes.
- Installable PWA with an offline app shell.
- Windows desktop app hosts its API locally and can launch downloaded Windows installers after an explicit user click.
- Android APK keeps its UI on-device; configure an HTTPS API base URL in Settings to enable online services.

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

GitHub Actions creates the Android APK using Java 21 and the Android SDK. The CI APK is debug-signed and installable; a Play Store release needs a separately managed signing key.

## Android API connection

In Android Settings → Online API server, enter the HTTPS base URL of a deployed N-Droid Express API, without a trailing slash. Do not enter credentials in this field. The Android app stores its UI and catalog locally; repository search, release lookup, updates, and downloads use this API. For CI builds, the optional Actions variable `NDROID_API_BASE_URL` is injected at build time.

## Download and installation behavior

A completed transfer means the installer file was saved, not that the application was installed. In the Windows desktop build, use **Run installer** in Downloads. In a browser, open the file from your OS Downloads folder. Mark an app installed only after setup has finished.

Chromium browsers with OPFS support persist partial data on disk so interrupted transfers can resume after refresh/restart. Other browsers use an in-memory fallback.

## GitHub Actions artifacts

Every push to `main` runs type-checks and unit tests, then builds `N-Droid-WebApp`, `N-Droid-Windows-EXE-Installer`, and `N-Droid-Android-APK`. Download these from the Actions run's Artifacts section.

## Security

- Download URLs are limited to approved HTTPS hosts with validated redirect destinations.
- Package IDs are checked before being placed into WinGet, Scoop, Chocolatey, PowerShell, or CMD commands.
- Installer files are not launched automatically. The user must explicitly click **Run installer**.
- The Windows installer is not code-signed; Windows may show its standard unknown-publisher warning.

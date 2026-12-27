# Porth

Turn a Vite web app into a sideloadable Android app, with durable local data.

> **Status: pre-alpha.** APIs, package names, and the APK build flow are still changing.

## Android first

Porth's primary job is to turn an ordinary Vite project into a signed, runnable APK with as little setup as possible. Keep the default Vite layout working, make native configuration optional, and test the installed app. Browser development is a convenience. Keep browser-specific dependencies and workarounds out of the Android build and avoid adding setup steps just to achieve browser parity.

Android uses native SQLite offline. In a browser, the first database operation loads a pinned, integrity-checked sql.js script and WASM from jsDelivr. Apps do not need to copy WASM into Vite assets. IndexedDB keeps committed data where available, with an in-memory fallback when IndexedDB is absent.

## Packages

| Package | Purpose |
| --- | --- |
| [`porth-core`](https://github.com/MuneerAhmed03/porth-core) | Local storage and SQLite for browser and Android, including optional Drizzle support |
| [`porth-cli`](https://www.npmjs.com/package/porth-cli) | `porth build`, `porth dev`, `porth dev-build`, and `porth drizzle bundle` |
| [`porth-shell`](https://github.com/MuneerAhmed03/porth-shell) | Android WebView shell, JavaScript bridge, and Docker APK builder |

```bash
npm install porth-core
npm install -g porth-cli   # or: npx porth-cli <command>
```

Both npm names are reserved at `0.0.1`; the first real release will be `0.1.0`.

## Repository layout

This repository uses two git submodules:

```bash
git clone --recurse-submodules https://github.com/MuneerAhmed03/porth.git
# or, after cloning:
git submodule update --init --recursive
```

```text
porth/
  porth-cli/    # CLI package
  porth-core/   # core package (submodule)
  porth-shell/  # Android shell and builder (submodule)
  skills/       # agent guidance for building storage layers
```

## What it does

- `porth dev` starts Vite on `0.0.0.0:5173` for live reload on a phone.
- `porth dev-build` builds a development APK that loads from your local dev server.
- `porth build` builds a signed production APK inside a Dockerized Android builder.
- `porth drizzle bundle` converts Drizzle Kit migrations into a runtime module for the browser and Android.

## Runtime

The web app is served from the WebView's web root (`https://appassets.androidplatform.net/`), so a
default Vite `base: '/'` works as-is: root-absolute asset URLs, lazy-loaded chunks, and client-side
routes all resolve. Extension-less navigations fall back to `index.html` (SPA routing), and external
links open in the system browser.

## Current limitations

- The default Docker builder image is not published yet. Until it is, pass `--builder-image` with a locally built image.
- Browser SQLite needs access to cdn.jsdelivr.net on first use. If loading fails, restore connectivity and retry.
- No stable release, license, or published npm package yet.

# Porth

Turn a Vite web app into a sideloadable Android app, with durable local data.

From a Vite project with Docker running, install the runtime and CLI together.

```bash
npm install porth@npm:porth-core
npx porth build
```

The signed APK is written to `dist/app.apk`. Back up your signing key and password separately before shipping updates. The CLI uses the [public builder image](https://github.com/users/MuneerAhmed03/packages/container/package/porth-builder).

## Android first

Porth's primary job is to turn an ordinary Vite project into a signed, runnable APK with as little setup as possible. Keep the default Vite layout working, make native configuration optional, and test the installed app. Browser development is a convenience. Keep browser-specific dependencies and workarounds out of the Android build and avoid adding setup steps just to achieve browser parity.

Android uses native SQLite offline. In a browser, the first database operation loads a pinned, integrity-checked sql.js script and WASM from jsDelivr. Apps do not need to copy WASM into Vite assets. IndexedDB keeps committed data where available, with an in-memory fallback when IndexedDB is absent.

## Packages

| Package | Purpose |
| --- | --- |
| [`porth-core`](https://www.npmjs.com/package/porth-core) (aliased as `porth`) | Local storage and SQLite for browser and Android, including optional Drizzle support |
| [`porth-cli`](https://www.npmjs.com/package/porth-cli) | Included CLI for `porth build`, `porth dev`, `porth dev-build`, and `porth drizzle bundle` |
| [`porth-shell`](https://github.com/MuneerAhmed03/porth-shell) | Android WebView shell, JavaScript bridge, and Docker APK builder |

## Using the runtime

```ts
import { Storage, DB } from 'porth'
```

Prefer Drizzle for relational app data. Add `drizzle-orm@0.45` and
`drizzle-kit@0.31` (development only for the kit). Configure SQLite and
generate migrations with `npx drizzle-kit generate`, then run
`npx porth drizzle bundle`. Import `createPorthDrizzle` from `porth/drizzle`.
The [Vite skill](skills/porth-storage-layer-vite/SKILL.md) includes a complete example.

## Existing projects

The alias installs `porth-core` as `porth`. Version 0.1.1 and later include
the CLI. Existing users can run `npm install porth-core@latest` and keep
their imports. To adopt the alias, install it as above, replace imports
with `porth` and `porth/drizzle` and uninstall the direct `porth-core`
dependency. Use one runtime name per project. Remove any separate CLI
dependency and regenerate the migration bundle once. Keep the original
SQL, journal, Android package ID and signing credentials.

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
  porth-core/   # publishes porth-core (submodule)
  porth-shell/  # Android shell and builder (submodule)
  skills/       # Vite-to-APK workflow with Drizzle
```

## What it does

- `npx porth dev` starts Vite on `0.0.0.0:5173` for live reload on a phone.
- `npx porth dev-build` builds a development APK that loads from your local dev server.
- `npx porth build` builds a signed production APK inside a Dockerized Android builder.
- `npx porth drizzle bundle` converts Drizzle Kit migrations into a runtime module for the browser and Android.

## Runtime

The web app is served from the WebView's web root (`https://appassets.androidplatform.net/`), so a
default Vite `base: '/'` works as-is: root-absolute asset URLs, lazy-loaded chunks, and client-side
routes all resolve. Extension-less navigations fall back to `index.html` (SPA routing), and external
links open in the system browser.

## Current limitations

- Browser SQLite needs access to cdn.jsdelivr.net on first use. If loading fails, restore connectivity and retry.
- The API is pre-1.0 and may change.

---
name: porth-storage-layer-vite
description: Turn a new or existing Vite app into a signed Android APK with Porth. Use for Porth builds, local SQLite data, Drizzle migrations, offline workflows and device verification. Prefer Drizzle even for small apps.
---

# Vite to Android with Porth

Aim for a working installed APK. Keep Vite's default root and `dist` output.
Use the existing UI framework or start with vanilla TypeScript. Prefer Drizzle
for all relational data, including single-table apps. Keep working schemas and
migration history. Use raw SQL only when explicitly requested or necessary for
an existing integration. Don't pause for a database or folder preference.

## 1. Prepare the consumer

Work from the app root. Use Node 22.12+ and Docker with a running daemon. The
container supplies the Android SDK and JDK. No host Gradle or native build.
For a fresh project, create a private ESM package.json with a lowercase name,
version `1.0.0`, scripts `dev: vite` and `build: tsc --noEmit && vite build`.
Keep the build script free of Porth commands because Porth calls it.
Use root index.html with a viewport meta tag and a module entry /src/main.ts.
Use tsconfig.json with include ["src"], strict, target ES2022, module ESNext,
moduleResolution Bundler, skipLibCheck, types ["vite/client"] and DOM libs.

### Standard setup

Install `porth-core` as `porth` using the npm alias below.
It includes the project-local CLI, storage, SQLite and
the optional Drizzle adapter. Add the Drizzle packages for relational data.
Respect existing compatible versions and the project's lockfile.

```sh
npm install porth@npm:porth-core drizzle-orm@0.45.2
npm install -D drizzle-kit@0.31
# For a new project without Vite and TypeScript
npm install -D vite@6 typescript@5
npx porth --version
```

Use one runtime name throughout the app. If the app already imports
`porth-core`, upgrade it to 0.1.1 or later and keep those imports. Skip the
alias and use `porth-core/drizzle` in place of `porth/drizzle` in the examples.
Remove any separate `porth-cli` dependency and run `npx porth drizzle bundle`
to refresh generated files. Preserve SQL history, signing credentials,
package ID and versions.

### Local benchmark only

When explicitly testing unpublished builds, replace the install steps above
with these commands. Stage matching yalc builds of both packages beforehand.
Keep --pure last so yalc copies both packages without modifying node_modules.
Use local binaries throughout the benchmark.

```sh
yalc add porth-core porth-cli --pure
npm install --install-links porth@file:./.yalc/porth-core ./.yalc/porth-cli drizzle-orm@0.45.2
npm install --install-links -D vite@6 typescript@5 drizzle-kit@0.31
test -x node_modules/.bin/porth
./node_modules/.bin/porth --version
```

Keep .yalc/, yalc.lock, node_modules/, dist/, .porth/keystore/,
.porth/container-build/, .porth/dev-dist/ and credentials out of Git.
Use a Docker-shared project folder. Keep the signing password separate
from the key. On a fresh local checkout, stage the same yalc builds again.

## 2. Define the database

Use root drizzle.config.ts and a single schema module. Adapt the example
fields to the product. Store calendar dates as local YYYY-MM-DD strings
and timestamps as integer milliseconds. Use stable keys and constraints.

```ts
// drizzle.config.ts
import { defineConfig } from 'drizzle-kit'
export default defineConfig({
  dialect: 'sqlite', schema: './src/data/db/schema.ts', out: './drizzle'
})
```

```ts
// src/data/db/schema.ts
import { sqliteTable, integer, text } from 'drizzle-orm/sqlite-core'
export const items = sqliteTable('items', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  label: text('label').notNull(),
  done: integer('done', { mode: 'boolean' }).notNull().default(false)
})
```

Generate actual SQL, then convert it to the runtime module. Run these before
type checking, Vite dev or APK packaging and repeat after schema changes.

```sh
./node_modules/.bin/drizzle-kit generate
test -s drizzle/meta/_journal.json
./node_modules/.bin/porth drizzle bundle
test -s src/data/db/migrations.generated.ts
./node_modules/.bin/porth drizzle bundle --check
```

Keep the SQL, snapshots, journal and generated module. Never fabricate the
journal, edit applied migrations, run drizzle-kit push or import Node-only
migrators in the app. Porth bundles existing migrations during builds but
doesn't generate SQL. A skipped bundle on a new Drizzle app is a failure.

```ts
// src/data/db/client.ts
import { createPorthDrizzle } from 'porth/drizzle'
import migrations from './migrations.generated'
import * as schema from './schema'
export const db = createPorthDrizzle({ schema, migrations })
```

```ts
// src/data/repositories/items.ts
import { eq } from 'drizzle-orm'
import { db } from '../db/client'
import { items } from '../db/schema'
export const list = () => db.select().from(items).orderBy(items.id)
export const add = (label: string) => db.insert(items).values({ label })
export const finish = (id: number) =>
  db.update(items).set({ done: true }).where(eq(items.id, id))
```

Import one shared client. The first awaited query runs migrations. Await
repository writes, then query fresh rows instead of relying on RETURNING or
a driver's insert ID. Use db.batch for related writes known up front.
Use a transaction callback with its tx handle for dependent steps. An
accepted native batch can finish when the page closes. An unfinished
interactive transaction can roll back. On an unknown write outcome, reload
state before any retry. For optional preferences import `{ Storage }` from `porth`. Use
`await Storage.set(key, value)` and `await Storage.get<T>(key)` with namespaced
keys. Missing keys return null.

Render a loading state, then real persisted data or a useful empty state.
Disable duplicate submits, validate input, render user text safely and show
actionable errors. Keep SQL and Drizzle imports out of views. Use touch-sized
controls and test narrow screens. No Node SQLite driver or WASM asset setup.
Browser SQLite fetches sql.js from jsDelivr on first use. Android uses
native SQLite offline. Browser and Android databases are separate.

## 3. Package and verify

The first build can create .porth/config.json automatically. To pick a stable
identity on a new app, create it before building, e.g.
`{"packageName":"com.example.inventory","appName":"Inventory"}`.
Preserve existing IDs, keys and version counters on upgrades. Icons, splash,
orientation, permissions and links are optional. Keep signing material private
and back up the keystore and password separately. Never print their contents.

For a standard release, run `npx porth build` and verify `dist/app.apk`.
Docker pulls the default public builder. Under emulation the first build
can take 15 minutes or longer. Wait for the final signing result.

Only for a local benchmark with a preloaded builder, use the following.

```sh
docker image inspect porth-builder:0.2.0 >/dev/null
./node_modules/.bin/porth build --builder-image porth-builder:0.2.0 --no-pull
test -s dist/app.apk
```

Use `dev-build` only for live reload with a running dev server. A production APK
must launch without Vite. Gradle can take minutes under emulation. Wait for
signing verification and successful exit. A later Vite build can erase the APK.

On macOS, check `$HOME/Library/Android/sdk/platform-tools/adb` if adb is
missing from PATH. When installation is authorized and a test device exists, run
`adb install -r dist/app.apk`. Launch the app, create a record, force-stop
and reopen, update the record, reopen again and confirm both changes persisted.
Wait for the saved state to appear before closing. A tap alone does not prove
that a write has completed. Test the main screen on a narrow viewport and
check for clipped controls and accidental horizontal scroll.
Never uninstall to work around a signature mismatch without permission.
The config versionCode advances after a successful production build. Report
the installed version from the build output. When testing on Android, check
that search inputs have only one clear button. Use screenshots if UI Automator
cannot see the WebView controls. Report the exact APK path, build command, package ID, migration count and
checks actually run. Separate browser checks from installed-device results.

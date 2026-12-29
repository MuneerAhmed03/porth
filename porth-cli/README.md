# porth-cli

Build and run Vite apps as sideloadable Android APKs.

`porth-core` includes this CLI from 0.1.1 onward. Start Docker and run these commands from a Vite project.

```bash
npm install porth-core
npx porth build
```

For CLI-only automation, `npx porth-cli --help` remains available.

The `porth-core` wrapper (0.1.2+) also provides `npx porth skill install`
and `npx porth skill print`. These require Core. The standalone CLI
does not ship the skill.

## Commands

```bash
npx porth dev          # start Vite on 0.0.0.0:5173 for phone live reload
npx porth dev-build    # build dist/app-dev.apk that loads your dev server
npx porth build        # build a signed dist/app.apk
npx porth drizzle bundle
npx porth doctor       # diagnose your environment when a build fails
```

## Requirements

- Node.js 18+
- Docker for `build` and `dev-build`
- The default public image is pulled automatically. To override it, use the following flag.

```bash
npx porth build --builder-image ghcr.io/muneerahmed03/porth-builder:0.2.0
```

### Gradle progress and disk use

`porth build` and `porth dev-build` stream Gradle tasks directly to the terminal.
A `FROM-CACHE` task reused a previous result. Long tasks may take a few
minutes under emulation. The CLI prints elapsed time once a minute.

Docker creates one shared volume, `porth-build-cache-v1`, on the first cached
build. It holds Gradle task outputs. The preinstalled wrapper and dependencies
stay in the image. Gradle may cache compiled app resources, so use a trusted
Docker daemon and builder image. Signing credentials are supplied separately
after Gradle exits.

Pass `--no-cache` to skip reading and writing the volume without deleting it.
Gradle periodically cleans up entries unused for seven days. Disk usage can still grow during that period. To check volume sizes or reclaim the cache after all
builds have stopped, run the following commands as needed.

```bash
docker system df -v                     # inspect Docker storage
docker volume rm porth-build-cache-v1   # delete the shared task cache
```

#### Example benchmark

Two consecutive `porth build --builder-image porth-builder:0.2.0 --no-pull`
runs used the same Use First Vite sources, signing key and version code on
Apple Silicon with a fresh linux/amd64 container each time. The image was
already present. The first run started with an empty task cache.

| Run | End to end | Gradle | Tasks restored | Volume after build |
| --- | ---: | ---: | ---: | ---: |
| Cold | 14m 54s | 14m 23s | 0 of 48 | 9.04 MiB |
| Warm | 5m 21s | 4m 52s | 23 of 48 | 9.04 MiB |

Both APKs passed signature verification and had the same SHA-256 hash.
This is a single repeat-build measurement. Normal version increments and
source changes can invalidate cache entries.

### Platform note (Apple Silicon)

`porth` always builds in a `linux/amd64` container (Google's `aapt2` ships x86_64-only).
Docker Desktop and OrbStack run amd64 under Rosetta automatically. If you use **colima**,
enable x86_64 emulation:

```bash
colima start --arch x86_64 --vz-rosetta
```

### Troubleshooting

```bash
npx porth doctor
```

checks Node, Docker, and amd64-container support, and prints the exact fix for each failure.

## App configuration

`porth` creates `.porth/config.json` on first build:

```json
{
  "packageName": "com.example.myapp",
  "versionCode": 1,
  "keystorePath": ".porth/keystore/release.p12"
}
```

Keep `.porth/keystore/` backed up. Losing it means you cannot ship updates that Android
will install over the previous version.

## Links

- Core package: <https://github.com/MuneerAhmed03/porth-core>
- Monorepo: <https://github.com/MuneerAhmed03/porth>

### Signing

Contributors building from source must initialize the submodules first. It packages the
matching shell and uses the builder image for its SDK. Only use trusted
images. The signer receives credentials on stdin.

Back up both .porth/keystore/release.p12 and the corresponding private file
under ~/.porth/signing/ separately. The CLI prints the path at creation.
Existing default passwordless keys are re-encrypted in place on first use.
To use your own JKS or PKCS12 file, configure keystorePath and keystoreAlias
in .porth/config.json and supply PORTH_STORE_PASSWORD and optionally
PORTH_KEY_PASSWORD via your secret manager. Keep custom files outside version
control. To restore a managed key without the password file, supply the saved
password as PORTH_STORE_PASSWORD.

### App identity

Add optional settings to .porth/config.json alongside packageName and versionCode.

```json
{
  "packageName": "org.example.kitchen",
  "appName": "My Kitchen",
  "icon": "assets/icon.png",
  "splash": { "image": "assets/mark.png", "backgroundColor": "#194134" },
  "orientation": "portrait",
  "permissions": ["CAMERA"],
  "deepLinks": ["kitchen://", "https://kitchen.example.org"]
}
```

Paths start at the app root. Use a square PNG icon and PNG splash art up to
4096 pixels per side. Orientation accepts auto, portrait or landscape. Ask for
declared runtime permissions with Permissions.request from `porth-core`. This
does not automatically grant web APIs camera or microphone access.

Both `kitchen://history?year=2026` and `https://kitchen.example.org/history?year=2026`
open `#/history?year=2026` on cold and warm launches. Android matches the
declared intent filters first. HTTPS App Links require a Digital Asset Links
association on the domain. Porth checks delivered URLs again and routes only
within the app. An unrecognized link opens the home screen on cold launch
and leaves an already running screen untouched. Treat link data as untrusted.

Run `porth version` to inspect the current app version. Append major, minor
or patch to update a numeric x.y.z in package.json and package-lock.json.
The next Android version code still increments only after a successful
production build.

## License

This project is licensed under the [MIT License](LICENSE). Include the copyright and permission notice when redistributing copies or substantial portions of the software.

Third-party components retain their own licenses. The MIT license does not grant trademark rights to the Porth name or logo.

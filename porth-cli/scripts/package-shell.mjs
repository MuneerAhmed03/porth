import { cp, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

// Ship the matching shell with the CLI. The Docker image supplies the SDK.
const source = fileURLToPath(new URL('../../porth-shell/', import.meta.url));
const target = fileURLToPath(new URL('../dist/shell/', import.meta.url));
await rm(target, { recursive: true, force: true });
for (const file of [
  'app/src/main', 'app/build.gradle.kts', 'app/proguard-rules.pro',
  'gradle', 'gradlew', 'build.gradle.kts', 'settings.gradle.kts', 'gradle.properties', 'builder',
]) {
  await cp(path.join(source, file), path.join(target, file), { recursive: true });
}

import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm, writeFile, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const cli = fileURLToPath(new URL('../dist/index.js', import.meta.url));

async function fixture(t) {
  const cwd = await mkdtemp(path.join(tmpdir(), 'porth-docker-'));
  t.after(() => rm(cwd, { recursive: true, force: true }));
  await writeFile(path.join(cwd, 'package.json'), JSON.stringify({
    name: 'demo', version: '1.0.0', scripts: { build: 'mkdir -p dist && touch dist/index.html' },
  }));

  // Wait for the parent to see the task before exiting. Buffered logs would deadlock.
  await writeFile(path.join(cwd, 'docker'), `#!/bin/sh
set -eu
[ "$1" = run ] || exit 0
printf '%s\\n' "$@" > args
read -r signing
echo '> Task :app:compileReleaseKotlin'
for i in $(seq 1 100); do
  if [ -f progress-seen ]; then break; fi
  sleep 0.05
done
test -f progress-seen
echo 'test builder error' >&2
exit 1
`, { mode: 0o755 });
  return cwd;
}

for (const [command, flags, cached] of [['build', [], true], ['dev-build', ['--no-cache'], false]]) {
  test(`${command} streams task progress and respects cache selection`, { skip: process.platform === 'win32' }, async t => {
    const cwd = await fixture(t);
    const child = spawn(process.execPath, [cli, command, '--no-pull', ...flags], {
      cwd, env: { ...process.env, HOME: cwd, PATH: cwd + path.delimiter + process.env.PATH },
    });
    let stdout = '';
    let stderr = '';
    let marker;
    child.stdout.on('data', chunk => {
      stdout += chunk;
      if (stdout.includes('> Task :app:compileReleaseKotlin')) {
        marker ??= writeFile(path.join(cwd, 'progress-seen'), '');
      }
    });
    child.stderr.on('data', chunk => { stderr += chunk; });
    const [code] = await once(child, 'close');
    await marker;
    assert.equal(code, 1);
    assert.match(stderr, /Container APK build failed/);
    assert.equal(stderr.match(/test builder error/g)?.length, 1, stderr);
    const args = (await readFile(path.join(cwd, 'args'), 'utf8')).split('\n');
    assert.equal(args.includes('porth-build-cache-v1:/work'), cached);
    assert.equal(args.includes('PORTH_BUILD_CACHE_DIR=/work/gradle-build-cache'), cached);
    assert.ok(!args.some(arg => arg.includes('/home/porth/.gradle')));
    assert.ok(args.some(arg => arg.endsWith(':/work/input:ro')));
    assert.ok(args.some(arg => arg.endsWith(':/work/output')));
  });
}

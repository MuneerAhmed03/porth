import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { bundleDrizzleMigrations } from '../dist/utils/drizzleMigrations.js';

test('regenerates v1 bundles without depending on a runtime package name', async t => {
  const cwd = await mkdtemp(path.join(tmpdir(), 'porth-bundle-'));
  t.after(() => rm(cwd, { recursive: true, force: true }));
  await mkdir(path.join(cwd, 'drizzle/meta'), { recursive: true });
  await writeFile(path.join(cwd, 'drizzle/meta/_journal.json'), JSON.stringify({
    dialect: 'sqlite', entries: [{ idx: 0, tag: '0000_init', when: 1, breakpoints: true }],
  }));
  await writeFile(path.join(cwd, 'drizzle/0000_init.sql'), 'CREATE TABLE notes (id INTEGER);');
  const { outPath } = await bundleDrizzleMigrations(cwd);
  const output = path.resolve(cwd, outPath);
  const original = await readFile(output, 'utf8');
  assert.doesNotMatch(original, /import /);
  const statePath = path.join(cwd, '.porth/drizzle-bundle-state.json');
  const state = JSON.parse(await readFile(statePath, 'utf8'));
  await writeFile(statePath, JSON.stringify({ ...state, version: 1, outputHash: 'legacy' }));
  assert.equal((await bundleDrizzleMigrations(cwd)).status, 'updated');
  assert.equal(await readFile(output, 'utf8'), original);
  assert.equal((await bundleDrizzleMigrations(cwd, { check: true })).status, 'unchanged');
});

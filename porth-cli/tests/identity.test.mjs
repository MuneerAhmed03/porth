import test from 'node:test';
import assert from 'node:assert/strict';
import { bump } from '../dist/commands/version.js';
import { validateIdentity } from '../dist/utils/identity.js';

test('version bumps reset lower components', () => {
  assert.deepEqual(['major','minor','patch'].map(part => bump('1.8.9',part)), ['2.0.0','1.9.0','1.8.10']);
  assert.throws(() => bump('1.2','minor'));
});

test('rejects malformed app settings and unsafe link handlers', () => {
  validateIdentity({deepLinks:['pantry://','https://example.org'],permissions:['CAMERA']});
  for (const config of [{deepLinks:['file://']},{deepLinks:['https://']},{orientation:'up'},
    {splash:{backgroundColor:'green'}},{permissions:['CAMERA"']}]) {
    assert.throws(() => validateIdentity(config));
  }
});

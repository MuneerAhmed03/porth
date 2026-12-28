import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

test('the hoisted CLI executable delegates skill print to Core', () => {
  const cli = fileURLToPath(new URL('../dist/index.js', import.meta.url))
  const output = execFileSync(process.execPath, [cli, 'skill', 'print'], { encoding: 'utf8' })
  assert.equal(output, readFileSync(new URL('../../porth-core/skills/porth/SKILL.md', import.meta.url), 'utf8'))
})

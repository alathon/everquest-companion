// The installer carries every license file (owner, 2026-11-29: "send the license files (all of
// them) with the installer going forward"). electron-builder only WARNS on a missing
// extraResources source and builds anyway, so this pins both the entries and their sources.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const ROOT = join(import.meta.dirname, '..')
const yml = readFileSync(join(ROOT, 'electron-builder.yml'), 'utf8').replace(/\r\n/g, '\n')

const SHIPPED: readonly (readonly [string, string])[] = [
  ['LICENSE', 'licenses/LICENSE'],
  ['licenses/LICENSE-MIT', 'licenses/LICENSE-MIT'],
  ['licenses/LICENSING.md', 'licenses/LICENSING.md']
]

test('every license file is an extraResources entry and its source exists', () => {
  for (const [from, to] of SHIPPED) {
    assert.ok(yml.includes(`  - from: ${from}\n    to: ${to}\n`), `electron-builder.yml ships ${from} as ${to}`)
    assert.ok(existsSync(join(ROOT, from)), `${from} exists in the repo`)
  }
})

test('the licenses folder holds no file the installer leaves out', () => {
  const listed = new Set(SHIPPED.map(([from]) => from))
  for (const name of readdirSync(join(ROOT, 'licenses'))) assert.ok(listed.has(`licenses/${name}`), `licenses/${name} ships`)
})

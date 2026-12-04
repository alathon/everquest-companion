// The install root's listing, kept a moment and dropped by the root watcher (src/main/outputs/rootListing.ts;
// docs/community/audits/2026-12-03-efficiency-review.md, Main process: discovery listed 3,257 names
// three times per tab switch).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { LISTING_TTL_MS, forgetRootListing, rootListing } from '../src/main/outputs/rootListing'

test('the root is listed once per moment; the watcher\'s word or the TTL lists it again', () => {
  const dir = mkdtempSync(join(tmpdir(), 'eqc-root-listing-'))
  try {
    forgetRootListing()
    writeFileSync(join(dir, 'Drywrought_oggok-Inventory.txt'), 'x')
    const t0 = 1_000_000
    assert.deepEqual(rootListing(dir, t0), ['Drywrought_oggok-Inventory.txt'])
    writeFileSync(join(dir, 'Malkil_oggok-Inventory.txt'), 'x')
    assert.deepEqual(rootListing(dir, t0 + 10), ['Drywrought_oggok-Inventory.txt'], 'inside the TTL the kept names answer')
    forgetRootListing()
    assert.deepEqual(rootListing(dir, t0 + 20).sort(), ['Drywrought_oggok-Inventory.txt', 'Malkil_oggok-Inventory.txt'], 'a file appeared: listed again at once')
    writeFileSync(join(dir, 'Valtari_neriak-Inventory.txt'), 'x')
    assert.equal(rootListing(dir, t0 + 20 + LISTING_TTL_MS - 1).length, 2)
    assert.equal(rootListing(dir, t0 + 20 + LISTING_TTL_MS).length, 3, 'past the TTL: listed again with nobody saying so')
    const other = mkdtempSync(join(tmpdir(), 'eqc-root-listing-'))
    try {
      assert.deepEqual(rootListing(other, t0 + 20 + LISTING_TTL_MS + 1), [], 'another root (the Settings override changed) is its own listing')
    } finally {
      rmSync(other, { recursive: true, force: true })
    }
  } finally {
    forgetRootListing()
    rmSync(dir, { recursive: true, force: true })
  }
})

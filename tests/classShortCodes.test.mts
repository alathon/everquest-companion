// THE TWO-LETTER CLASS CODES (src/shared/classShortCodes.ts): one for every class, no two alike.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { CLASS_ABBRS } from '../src/shared/classCombo'
import { CLASS_SHORT_CODES, classShortCode } from '../src/shared/classShortCodes'

test('every class has a two-letter code and no two are alike', () => {
  const codes = CLASS_ABBRS.map(classShortCode)
  assert.ok(codes.every((c) => /^[A-Z]{2}$/.test(c)))
  assert.equal(new Set(codes).size, CLASS_ABBRS.length)
  assert.equal(Object.keys(CLASS_SHORT_CODES).length, CLASS_ABBRS.length)
  assert.equal(classShortCode('SHM'), 'SH')
  assert.equal(classShortCode('SHD'), 'SK')
  assert.equal(classShortCode('WIZ'), 'WZ')
})

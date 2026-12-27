'use strict';
const { assert } = require('./support/level-model.cjs');
const fs = require('node:fs');
const U = window.UID;
const path =
  process.env.UI_TEST_FONT ||
  ['/System/Library/Fonts/Supplemental/Arial.ttf', '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'].find(
    (f) => fs.existsSync(f)
  );
assert.equal(U.glyphCoverage('data:font/woff2;base64,AA=='), undefined);
if (path) {
  const test = U.glyphCoverage('data:font/ttf;base64,' + fs.readFileSync(path).toString('base64'));
  assert(test('C'));
  assert(test('8'));
  assert.equal(test('氧'), false);
  assert.equal(test(String.fromCodePoint(0x10ffff)), false);
  console.log(
    'PASS local TrueType character mapping for Latin, CJK and supplementary Unicode, undecoded data remains unverified'
  );
} else console.log('SKIP no test font');

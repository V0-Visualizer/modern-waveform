'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const src = fs.readFileSync(path.join(__dirname, '../modern-waveform.js'), 'utf8');
const context = { window: {} };
vm.runInNewContext(src.replace('  const style = document.createElement("style");', '  globalThis.adjust = levelForStroke; return;'), context);
const { adjust } = context;
const amp = d => 10 ** (d / 20);
const db = a => 20 * Math.log10(a);
const assertNear = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, a + ' vs ' + b);
test('a shallow isolated dip moves halfway toward its nearest neighbor at 1 s per bar', () => {
  const a = [-5, -8, -6].map(amp);
  assertNear(db(adjust(a, 1, 1)), -7);
  assertNear(db(adjust(a, 1, 2)), -7.5);
  assertNear(db(adjust(a, 0, 1)), -5);
});
test('a strong attack, a monotonic entry, and an unmeasured gap do not get smoothed', () => {
  for (const series of [[-24, -9, -23], [-24, -17, -12], [-6, -9, -Infinity]]) {
    assertNear(db(adjust(series.map(amp), 1, 1)), series[1]);
  }
});

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
function filter(data) {
  const context = {};
  vm.runInNewContext(fs.readFileSync('bnu-etd-extension/watermark.js', 'utf8'), context);
  context.CrowWatermark.filterPixels(data);
}
test('light gray watermark becomes white while dark text and color survive', () => {
  const pixels = new Uint8ClampedArray([225,225,225,255, 0,0,0,255, 70,70,70,255, 190,10,20,255, 255,255,255,255]);
  filter(pixels);
  assert.deepEqual([...pixels], [255,255,255,255, 0,0,0,255, 70,70,70,255, 190,10,20,255, 255,255,255,255]);
});
test('neutral antialiasing is lightened gradually and alpha stays unchanged', () => {
  const pixels = new Uint8ClampedArray([150,150,150,128, 209,209,209,255, 210,210,210,255]);
  filter(pixels);
  assert.deepEqual([...pixels], [173,173,173,128, 254,254,254,255, 255,255,255,255]);
});

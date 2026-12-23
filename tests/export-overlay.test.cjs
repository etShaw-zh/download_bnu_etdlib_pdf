const { test } = require('node:test');
const assert = require('node:assert/strict');
const { direct, vpn, runContent } = require('./helpers/extension.cjs');
const { element } = require('./helpers/dom.cjs');
const flush = () => new Promise(resolve => setImmediate(resolve));

async function exportPage({
  fail = false, reduceWatermark = false, watermarkUnlocked = true,
  base = direct, contentType = 'image/jpeg', firstImage = `${direct}/0.jpg`
} = {}) {
  let listener;
  const body = element('body');
  const events = new Map();
  const snapshots = [];
  const requests = [];
  let filtered = 0, closed = 0;
  const images = [firstImage, `${direct}/1.jpg`].map(src => ({ tagName: 'IMG', complete: true, naturalWidth: 100, naturalHeight: 200, src }));
  images[1].currentSrc = `${base}/1.jpg?page=2`;
  const containers = images.map((image, i) => ({ id: `loadingBg${i}`, querySelector: () => image, scrollIntoView() {} }));
  const all = node => [node, ...node.children.flatMap(all)];
  const overlay = () => body.children.find(n => n.id === 'crow-pdf-export-overlay');
  const doc = {
    title: '测试论文', body, documentElement: body,
    querySelector: s => s.includes('.loadingBg') ? containers[0] : null,
    querySelectorAll: () => containers, getElementById: () => null,
    createElement: tag => {
      const n = element(tag); n.click = () => {};
      if (tag === 'canvas') {
        n.getContext = () => ({ drawImage() {}, getImageData: () => ({ data: new Uint8ClampedArray([225,225,225,255]) }), putImageData(image) { assert.equal(image.data[0], 255); } });
        n.toDataURL = () => 'data:image/jpeg;base64,/9j/2Q==';
      }
      return n;
    },
    addEventListener(type, fn) { events.set(type, fn); },
    removeEventListener(type, fn) { if (events.get(type) === fn) events.delete(type); }
  };
  runContent({
    document: doc, window: {}, location: new URL(`${base}/read/pdfindex1.jsp?fid=one`),
    createImageBitmap: async () => ({ width: 100, height: 200, close() { closed++; } }),
    CrowWatermark: { filterPixels(data) { filtered++; data.fill(255); } },
    atob,
    chrome: { storage: { local: { async get() { return { reduceWatermark, watermarkUnlocked }; } } }, runtime: { onMessage: { addListener(fn) { listener = fn; } }, async sendMessage(msg) {
      const host = overlay();
      snapshots.push({ message: msg, host, nodes: host ? all(host.shadowRoot).map(n => ({ tagName: n.tagName, text: n.textContent, value: n.value })) : [] });
      return { ok: true };
    } } },
    fetch: async (url, options) => {
      requests.push([url, options.credentials]);
      return { ok: !fail, status: fail ? 403 : 200, headers: new Headers({ 'Content-Type': contentType }),
        arrayBuffer: async () => new Uint8Array([255,216,255,217]).buffer };
    },
    URL: class extends URL { static createObjectURL() { return 'blob:test'; } static revokeObjectURL() {} },
    setTimeout: fn => setImmediate(fn), clearTimeout, TextEncoder, Uint8Array, Blob
  });
  listener({ target: 'content-script', type: 'start-export' }, {}, () => {});
  for (let i = 0; i < 12; i++) await flush();
  return { snapshots, overlay: overlay(), events, filtered, closed, requests };
}

test('WebVPN images use the active proxy once with the existing session', async () => {
  const page = await exportPage({ base: vpn });
  assert.deepEqual(page.requests, [[`${vpn}/0.jpg`, 'include'], [`${vpn}/1.jpg?page=2`, 'include']]);
  assert.ok(page.snapshots.some(s => s.message.type === 'done'));
});

test('WebVPN leaves blob URLs unchanged even when the embedded origin is the thesis system', async () => {
  const firstImage = `blob:${direct}/test`;
  const page = await exportPage({ base: vpn, firstImage });
  assert.equal(page.requests[0][0], firstImage);
});

test('an HTML login response stops the WebVPN export before creating a broken PDF', async () => {
  const page = await exportPage({ base: vpn, contentType: 'text/html; charset=utf-8' });
  assert.ok(page.snapshots.some(s => s.message.type === 'error' && /登录/.test(s.message.error)));
  assert.ok(!page.snapshots.some(s => s.message.type === 'done'));
  assert.equal(page.overlay, undefined);
});

test('overlay shows phase, page counts and percent through loading and image download', async () => {
  const page = await exportPage();
  for (const phase of ['加载页面', '下载图像']) {
    for (const current of [0, 1, 2]) {
      const sample = page.snapshots.find(s => s.message.type === 'progress' && s.message.text === phase && s.message.current === current);
      assert.ok(sample?.host, `${phase} ${current}: visible overlay`);
      assert.ok(sample.nodes.some(n => n.text === `${current} / 2 · ${current * 50}%`));
      assert.ok(sample.nodes.some(n => n.tagName === 'PROGRESS' && n.value === current * 50));
    }
  }
  assert.equal(page.overlay, undefined);
  assert.ok(!page.events.has('wheel'));
  assert.ok(!page.events.has('keydown'));
});

test('export failure removes overlay and input blockers', async () => {
  const page = await exportPage({ fail: true });
  assert.ok(page.snapshots.some(s => s.host));
  assert.ok(page.snapshots.some(s => s.message.type === 'error'));
  assert.equal(page.overlay, undefined);
  assert.ok(!page.events.has('wheel'));
});

test('enabled watermark filtering processes every page, releases bitmaps and completes export', async () => {
  const page = await exportPage({ reduceWatermark: true });
  assert.equal(page.filtered, 2);
  assert.equal(page.closed, 2);
  assert.ok(page.snapshots.some(s => s.message.type === 'progress' && s.message.text === '下载并淡化水印' && s.message.current === 2));
  assert.ok(page.snapshots.some(s => s.message.type === 'done'));
  assert.equal(page.overlay, undefined);
});

test('disabled watermark filtering keeps the original image export path', async () => {
  const page = await exportPage();
  assert.equal(page.filtered, 0);
  assert.equal(page.closed, 0);
  assert.ok(page.snapshots.some(s => s.message.type === 'done'));
});

test('locked reader ignores an old enabled watermark preference', async () => {
  const page = await exportPage({ reduceWatermark: true, watermarkUnlocked: false });
  assert.equal(page.filtered, 0);
  assert.ok(page.snapshots.some(s => s.message.type === 'done'));
});

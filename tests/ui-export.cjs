'use strict';
const assert = require('node:assert/strict');
const { chromium, webkit } = require('playwright');
const { open, errors } = require('./foundation.cjs');
const { example } = require('./ui-system.cjs');
async function run(p) {
  await example(p);
  p.setDefaultTimeout(12000);
  const actual = await p.evaluate(async () => {
    const U = UID,
      state = structuredClone(K.projectView.get()),
      d = state.uiDesign;
    const c = U.context(state, { input: 'touch', device: d.uiDevices[0].id });
    const opt = U.newDelivery(c, {
      name: '背包 / 缺氧',
      format: 'bundle',
      images: 'both',
      safe: true,
      hits: true,
      width: 800
    });
    opt.situations.push({
      ...opt.situations[0],
      previewId: d.uiPreviews.find((t) => t.name === '背包打开时缺氧').id
    });
    const pkg = U.delivery(c, opt);
    const steps = new Set(),
      pack = await U.renderDelivery(pkg, (o) => steps.add(o.step));
    const files = K.archive.unzip(await pack.blob.arrayBuffer());
    const txt = (name) => new TextDecoder().decode(files.get(name));
    const bytes = (name) => files.get(name).slice().buffer;
    const book = K.archive.unzip(bytes('ui.xlsx'));
    const pdf = txt('ui.pdf');
    const engine = JSON.parse(txt('ui.engine.json'));
    const svg = txt('screen-001.svg'),
      diagram = txt('flow-001.svg');
    const images = [];
    for (const [name] of files) {
      if (!name.endsWith('.png')) continue;
      const blob = new Blob([bytes(name)], { type: 'image/png' });
      const img = new Image();
      img.src = URL.createObjectURL(blob);
      await img.decode();
      const test = document.createElement('canvas');
      test.width = 32;
      test.height = 20;
      const ctx = test.getContext('2d');
      ctx.drawImage(img, 0, 0, 32, 20);
      const colors = new Set(new Uint32Array(ctx.getImageData(0, 0, 32, 20).data.buffer));
      images.push([name, img.width, img.height, colors.size]);
      URL.revokeObjectURL(img.src);
    }
    const checkSVG = (s) =>
      new DOMParser().parseFromString(s, 'image/svg+xml').querySelector('parsererror')?.textContent || '';
    const flat = U.delivery(c, {
      ...opt,
      format: 'svg',
      situations: opt.situations.slice(0, 1),
      images: 'scene',
      background: 'transparent',
      safe: false,
      hits: false
    });
    const art = await U.renderDelivery(flat);
    const minimal = await art.blob.text();
    const cancel = await U.renderDelivery(
      pkg,
      () => {},
      () => false
    );
    const asyncPkg = await U.buildDelivery(c, opt);
    const cancelled = await U.buildDelivery(
      c,
      opt,
      () => {},
      () => false
    );
    const workspace = await U.renderDelivery({
      ...flat,
      opt: { ...flat.opt, format: 'workspace', legacyImages: true }
    });
    const editable = JSON.parse(await workspace.blob.text());
    return {
      bundle: pack.name,
      files: [...files.keys()].sort(),
      images,
      sheet: new TextDecoder().decode(book.get('xl/worksheets/sheet1.xml')).includes('快捷道具栏'),
      pdf: [pdf.substring(0, 8), pdf.includes('%%EOF'), (pdf.match(/\/Type \/Page /g) || []).length],
      svg: [
        checkSVG(svg),
        checkSVG(diagram),
        svg.includes('class="ui-safe"'),
        svg.includes('data-ui-node'),
        svg.includes('data:image/jpeg'),
        diagram.includes('背包')
      ],
      flat: [
        art.name,
        art.blob.type,
        checkSVG(minimal),
        !minimal.includes('data:image/jpeg'),
        !minimal.includes('class="ui-safe"'),
        minimal.includes('width="800"')
      ],
      engine: [engine.layout, engine.frames.length, engine.frames[1].expected.stack.length],
      cancel: !cancel && !cancelled,
      steps: steps.size,
      pass: asyncPkg.frames.length === 2 && asyncPkg.result === pkg.result,
      editable: [
        editable.type,
        editable.workspace,
        editable.uiDeliveries.length,
        editable.uiDeliveries[0].format,
        editable.uiDeliveries[0].legacyImages
      ],
      formats: [
        txt('ui.csv').includes('图层'),
        txt('ui.md').includes('游戏接入'),
        txt('ui.html').includes('Content-Security-Policy')
      ]
    };
  });
  assert.deepEqual(actual.files, [
    'flow-001.png',
    'flow-001.svg',
    'screen-001.png',
    'screen-001.svg',
    'screen-002.png',
    'screen-002.svg',
    'ui.csv',
    'ui.engine.json',
    'ui.html',
    'ui.md',
    'ui.pdf',
    'ui.xlsx'
  ]);
  assert(!actual.bundle.includes('/'));
  assert.deepEqual(actual.formats, [true, true, true]);
  assert(actual.steps >= 6 && actual.cancel && actual.pass && actual.sheet);
  assert(actual.pdf[0] === '%PDF-1.4' && actual.pdf[1] && actual.pdf[2] >= 4);
  assert.deepEqual(actual.svg, ['', '', true, true, true, true]);
  assert.deepEqual(actual.flat.slice(1), ['image/svg+xml', '', true, true, true]);
  assert.deepEqual(actual.engine, ['rules', 2, 3]);
  assert.deepEqual(actual.editable, ['kapsule-workspace', 'ui', 1, 'workspace', false]);
  for (const [file, w, h, colors] of actual.images) {
    assert.equal(w, 800);
    if (file.startsWith('screen')) assert.equal(h, 450);
    assert(colors > 10, file + ' ' + colors);
  }
  assert.deepEqual(errors, []);
  console.log(
    'PASS design bundle, complete graphics, focus-stack runtime, byte-checked ZIP/XLSX, PNG pixels, SVG validity, paged PDF, editable settings, progress and cancellation',
    actual.pdf[2],
    'pages'
  );
}
if (require.main === module)
  (async () => {
    const b = await (process.env.LD_WEBKIT ? webkit.launch() : chromium.launch({ channel: 'chrome' }));
    try {
      await run(await open(b));
    } finally {
      await b.close();
    }
  })().catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });

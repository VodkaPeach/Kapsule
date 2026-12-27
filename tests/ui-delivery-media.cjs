'use strict';
const assert = require('node:assert/strict');
const { chromium, webkit } = require('playwright');
const { open, errors } = require('./foundation.cjs');
const { example } = require('./ui-system.cjs');
async function run(b) {
  const p = await open(b);
  await example(p);
  const report = await p.evaluate(async () => {
    const U = UID,
      state = structuredClone(K.projectView.get()),
      c = U.context(state);
    const opt = U.newDelivery(c, { format: 'engine', mode: 'formal', all: true });
    const ids = [];
    for (const [kind, mime] of [
      ['图片', 'image/png'],
      ['字体', 'font/ttf'],
      ['语音', 'audio/wav']
    ]) {
      const a = U.storeAsset(c, {
        name: kind + '样本',
        kind,
        data: 'data:' + mime + ';base64,QUJDRA==',
        distribute: true
      });
      ids.push(a.id);
    }
    const before = JSON.stringify(state);
    const progress = [];
    const pkg = await U.buildDelivery(c, opt, (x) => progress.push(x.step));
    const text = JSON.stringify([pkg.workspace, U.engineData(pkg), U.readerData(pkg)]);
    const reopened = WorkspaceIO.preview(K.projectView.get(), pkg.workspace);
    const pending = pkg.problems
      .filter((q) => ids.includes(q.assetId) && q.type === '读取素材')
      .map((q) => q.result);
    let stop = false;
    const cancelled = await U.buildDelivery(
      c,
      opt,
      (q) => {
        if (q.step === '读取素材') stop = true;
      },
      () => !stop
    );
    return {
      files: ids.map((id) => !!U.fileFor(pkg.state, U.find(pkg.state.uiDesign.uiAssets, id))),
      original: before === JSON.stringify(state),
      damaged: text.includes('QUJDRA=='),
      hasValid: pkg.workspace.media.some((v) => !!v.data),
      warnings: pending,
      progress,
      cancel: !cancelled,
      kept: ids.every((id) => !!U.find(pkg.state.uiDesign.uiAssets, id)),
      editable: !!reopened.result
    };
  });
  assert.equal(report.original, true);
  assert(report.hasValid && report.editable && report.kept);
  assert(!report.damaged);
  assert.deepEqual(report.files, [false, false, false]);
  assert.deepEqual(report.warnings, ['未验证', '未验证', '未验证']);
  assert(report.progress.includes('读取素材'));
  assert(report.cancel);
  assert.deepEqual(errors, []);
  console.log(
    'PASS image, font and audio decoding, reference-only fallback, unverified status, cancellation and untouched source design'
  );
}
if (require.main === module)
  (async () => {
    const b = await (process.env.LD_WEBKIT ? webkit.launch() : chromium.launch({ channel: 'chrome' }));
    try {
      await run(b);
    } finally {
      await b.close();
    }
  })().catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });

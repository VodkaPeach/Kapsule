'use strict';
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const fs = require('node:fs');
const { open, errors, reload, download } = require('./foundation.cjs');
const { enter, layer, tool, edit, choose, state } = require('./ui-editor.cjs');
const { example, cmd, D, key, submit } = require('./ui-system.cjs');
const png = Buffer.from(require('../docs/ai/examples/full.ui.json').media[0].data.split(',')[1], 'base64');
async function run(p) {
  await example(p);
  await p.context().setOffline(true);
  const chooseAsset = async (action, root = '#ui-left', file = '供氧.png', buffer = png) => {
    const ready = p.waitForEvent('filechooser');
    await cmd(p, action, root);
    await (await ready).setFiles({ name: file, mimeType: 'image/png', buffer });
    await p.waitForSelector(D + ' [name=name]');
    await p.fill(key('author'), '项目美术');
    await p.fill(key('license'), '可随工程分发');
    await p.fill(key('tags'), '氧气,道具');
    await submit(p);
  };
  await p.click('#ui-tabs [data-id=assets]');
  await chooseAsset('assetAdd');
  const assets = async () => (await state(p)).uiDesign.uiAssets;
  assert.equal((await assets())[0].author, '项目美术');
  const card = '#ui-left [data-ui=placeAsset]';
  await p.fill('#ui-asset-search', '氧气');
  await p
    .locator(card)
    .first()
    .dragTo(p.locator('#ui-board'), { targetPosition: { x: 250, y: 220 } });
  await p.waitForSelector(layer('图片') + ' use');
  await edit(p, 'w', 160);
  await cmd(p, 'imageMode');
  await p.selectOption(key('fit'), 'nine');
  await submit(p);
  assert.equal(await p.locator(layer('图片') + ' use').count(), 9);
  await cmd(p, 'duplicate');
  await p.waitForSelector(layer('图片') + ':nth-last-child(n)');
  assert.equal(await p.locator(layer('图片')).count(), 2);
  await chooseAsset('assetHere', '#ui-right', '阀门.png');
  const [a, b] = await assets();
  assert(a.id !== b.id && a.mediaId !== b.mediaId);
  await p.click('#ui-tabs [data-id=assets]');
  await p.fill('#ui-asset-search', '供氧');
  await cmd(p, 'assetEdit', '#ui-left');
  assert.match(await p.innerText(D), /1 处/);
  await p.fill(key('name'), '高压瓶');
  await submit(p);
  await p.waitForFunction(() => K.projectView.get().uiDesign.uiAssets[0].name === '高压瓶');
  const file = await download(p);
  await reload(p);
  await enter(p);
  assert.deepEqual(await assets(), file.uiDesign.uiAssets);
  assert.equal(await p.locator(layer('图片') + ' use').count(), 18);
  await p.click('#ui-tabs [data-id=assets]');
  // PCM silence keeps the fixture short and exercises the actual audio decoder offline.
  const wav = Buffer.alloc(1644);
  wav.write('RIFF');
  wav.writeUInt32LE(wav.length - 8, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(8000, 24);
  wav.writeUInt32LE(16000, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(1600, 40);
  await chooseAsset('assetAdd', '#ui-left', '提示音.wav', wav);
  assert.equal((await assets()).at(-1).duration, 0.1);
  assert.equal((await assets()).at(-1).kind, '音效');
  const fontFile = process.env.UI_TEST_FONT || '/System/Library/Fonts/Supplemental/Arial.ttf';
  if (fs.existsSync(fontFile)) {
    await chooseAsset('assetAdd', '#ui-left', '拉丁字母.ttf', fs.readFileSync(fontFile));
    assert.equal((await assets()).at(-1).kind, '字体');
  }
  const archive = await p.evaluate(async () => {
    const project = structuredClone(K.projectView.get());
    const c = UID.context(project);
    UID.saveVersion(c, '当前图片');
    project.uiDesign.templates = [UID.libraryEntry(c, { name: '图片模板' })];
    const copy = structuredClone(project);
    delete copy.snapshots;
    project.snapshots = [{ data: copy }];
    const packed = K.archive.pack(project),
      unpacked = await K.archive.unpack(packed);
    const rows = K.archive.unzip(await packed.arrayBuffer());
    const files = unpacked.uiDesign.uiFiles;
    return {
      same: JSON.stringify(unpacked) === JSON.stringify(project),
      inline: new TextDecoder().decode(rows.get('project.json')).includes('data:image/'),
      count: files.length,
      binary: [...rows.keys()].filter((p) => /\.(ttf|wav)$/.test(p)).length
    };
  });
  assert(archive.same);
  assert(!archive.inline);
  assert.equal(archive.count, archive.binary);
  console.log('PASS offline audio duration and archive binary entries including snapshots', archive.count);
  console.log(
    'PASS searchable asset library, attribution, image placement, nine-slice, independent local replacement and reopen'
  );
}
(async () => {
  const b = await chromium.launch({ channel: 'chrome' });
  try {
    await run(await open(b));
    assert.deepEqual(errors, []);
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

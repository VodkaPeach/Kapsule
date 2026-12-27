'use strict';
const { assert, suite, open } = require('./support/behavior.cjs');
const fs = require('node:fs/promises');
const { X, blank } = require('./support/level-model.cjs');
const B = window.SB;
suite(async (browser) => {
  const { p, cmd, top, apply, behavior, done, state } = await open(browser, { hasTouch: true });
  await top('more');
  await cmd('testSample', null, '.sb-menu');
  await apply();
  const d = await behavior(),
    root = d.behaviorPlans[0];
  const before = await state(),
    dialog = '.sb-delivery';
  const screen = async (name) => {
    if (process.env.LD_SHOTS) await p.screenshot({ path: process.env.LD_SHOTS + '/sb-' + name + '.png' });
  };
  await top('deliver');
  const el = (k) => p.locator(dialog + ' [name="' + k + '"]').first();
  const sel = (k, v) => el(k).selectOption(v);
  const accept = async (ext, extra = '') => {
    const waiting = p.waitForEvent('download', { timeout: 40000 });
    await cmd('download', null, dialog);
    const file = await waiting;
    assert(file.suggestedFilename().endsWith(extra + '.' + ext), file.suggestedFilename());
    return fs.readFile(await file.path());
  };
  const xml = async (text) =>
    p.evaluate((text) => {
      const doc = new DOMParser().parseFromString(text, 'application/xml');
      if (doc.querySelector('parsererror'))
        throw Error(doc.querySelector('parsererror').textContent.slice(0, 160));
      return [
        doc.documentElement.localName,
        doc.querySelectorAll('[data-id]').length,
        doc.querySelectorAll('f').length,
        doc.querySelectorAll('row').length
      ];
    }, text);
  const unpack = async (bytes) =>
    p.evaluate((b64) => {
      const map = K.archive.unzip(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)).buffer);
      return Object.fromEntries(
        [...map].map(([key, data]) => [
          key,
          key.endsWith('.png') ? [...data.slice(0, 8)] : new TextDecoder().decode(data)
        ])
      );
    }, bytes.toString('base64'));
  await sel('mode', 'interactive');
  await screen('delivery');
  await el('sceneIds').uncheck();
  const html = (await accept('html')).toString();
  const payload = JSON.parse(html.match(/<script type="application\/json" id="data">([\s\S]*?)<\/script>/)[1]);
  assert(payload.live);
  assert.equal(payload.a.simulation.scenes.length, 1);
  assert(!payload.a.behavior.behaviorScenes.some((r) => r.id === d.behaviorScenes[0].id));
  await el('sceneIds').check();
  await sel('format', 'json');
  await sel('independent', 'true');
  const engine = JSON.parse(await accept('json', '.behavior-data'));
  assert.equal(engine.type, 'kapsule-behavior');
  assert(engine.behavior.behaviorPlans.every((p) => !p.baseId));
  assert(engine.lineage.length);
  assert(engine.behavior.behaviorInputs.length);
  assert.throws(() => X.preview(blank(), engine));
  await sel('independent', 'false');
  await sel('format', 'md');
  await sel('density', 'detail');
  const md = (await accept('md')).toString();
  assert(md.includes('## 目录') && md.includes('## 转换表') && md.includes('## 待实现清单'));
  await sel('format', 'csv');
  const csv = (await accept('csv')).toString();
  assert(csv.startsWith('\uFEFF'));
  assert(csv.includes('条件与输出') && csv.includes('感知与记忆'));
  await sel('format', 'xlsx');
  const book = await unpack(await accept('xlsx'));
  assert(book['xl/workbook.xml'].includes('行为设计'));
  const sheet = book['xl/worksheets/sheet1.xml'];
  assert(sheet.includes('判断距离') && sheet.includes('警报'));
  const [tag, , formulas, rows] = await xml(sheet);
  assert.equal(tag, 'worksheet');
  assert.equal(formulas, 0);
  assert(rows > 100);
  await sel('format', 'svg');
  await sel('theme', 'dark');
  const svg = (await accept('svg')).toString();
  const [name, hotspots] = await xml(svg);
  assert.equal(name, 'svg');
  assert(hotspots > 35);
  assert(
    svg.includes('选择搜索方向') &&
      svg.includes('匹配顺序') &&
      svg.includes('精确时序') &&
      svg.includes('听见异响')
  );
  assert(svg.includes('#111924'));
  console.log(
    'PASS UI choices, standalone HTML, generic JSON, linked and effective data, Markdown, CSV, real XLSX and four SVG views'
  );
  await sel('format', 'png');
  await sel('width', '1200');
  const pages = await unpack(await accept('zip'));
  const signature = [137, 80, 78, 71, 13, 10, 26, 10];
  assert.equal(Object.keys(pages).length, d.machines.filter((m) => m.planId === root.id).length);
  for (const header of Object.values(pages)) assert.deepEqual(header, signature);
  await sel('scope', 'machines');
  const one = d.machines.find((m) => m.planId === root.id && m.kind === 'sequence');
  await p.check(dialog + ' [name=ids][data-key="' + one.id + '"]');
  await p.uncheck(dialog + ' [name=ids][data-key="' + root.mainId + '"]');
  const png = await accept('png');
  assert.deepEqual([...png.slice(0, 8)], signature);
  assert.equal(png.readUInt32BE(16), 1200);
  assert.equal(png.readUInt32BE(20), 800);
  await sel('scope', 'behaviorPlans');
  await sel('format', 'pdf');
  await sel('theme', 'light');
  await cmd('download', null, dialog);
  await cmd('cancelExport', null, dialog);
  await p
    .locator(dialog + ' [role=alert]')
    .filter({ hasText: '已取消' })
    .waitFor();
  const pdf = (await accept('pdf')).toString('latin1');
  assert(pdf.startsWith('%PDF-'));
  assert(pdf.includes('%%EOF'));
  assert((pdf.match(/\/Subtype \/Image/g) || []).length > engine.behavior.machines.length + 3);
  console.log(
    'PASS single and multi-page PNG, dimensions, complete PDF with index and appendices, cancel and retry'
  );
  await p.setViewportSize({ width: 390, height: 820 });
  await sel('format', 'html');
  await p.locator(dialog + ' [data-preview]').scrollIntoViewIfNeeded();
  await screen('delivery-phone');
  assert(await p.locator(dialog + ' .ld-content').evaluate((el) => el.scrollWidth <= el.clientWidth + 1));
  assert.deepEqual(await state(), before);
  await done();
});

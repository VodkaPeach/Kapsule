'use strict';
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { open, download, reload, upload, errors, library, ready } = require('./foundation.cjs');
const { action, dialog, view } = require('./mapping.cjs');
const { field, submit } = require('./touch.cjs');
const { enter, tool, state, setting, layer, choose, edit } = require('./ui-editor.cjs');
const pick = async (p, key) => p.click('dialog[open] ' + tool(key));
async function templates(p) {
  await enter(p);
  await p.click('#ui-stage ' + tool('example'));
  const original = await state(p);
  await view(p, 'overview');
  const tab = () => p.click('[data-resource=templates]');
  await tab();
  await p.click(action('saveTemplate'));
  await p.fill(field('name'), '潜水模板');
  await submit(p);
  const custom = '.template-row:has-text("潜水模板")';
  await p.waitForSelector(custom);
  await library(p);
  dialog(p, '新工程');
  await p.click('#new-project');
  await ready(p);
  await view(p, 'overview');
  await tab();
  await p.click(custom + ' ' + action('apply'));
  await submit(p);
  const copy = await state(p);
  const active = copy.controls.plans.at(-1),
    gauge = active.nodes.find((n) => n.type === '氧气条');
  assert(gauge.capsuleId);
  assert.equal(copy.items.find((i) => i.id === gauge.capsuleId).title, '氧气');
  assert(!original.items.some((i) => i.id === gauge.capsuleId));
  await tab();
  await p.click(custom + ' ' + action('apply'));
  await p.selectOption(field('mode'), '仅布局');
  await submit(p);
  assert((await state(p)).controls.plans.at(-1).nodes.every((n) => !n.capsuleId));
  await reload(p);
  assert.equal((await state(p)).controls.plans.length, copy.controls.plans.length + 1);
  console.log(
    'PASS control templates carry HUD capsule sources to another project and detach them for layout only'
  );
}
async function legacy(p) {
  const data = await download(p);
  const d = { id: '19.5:9', w: 975, h: 450, left: 18, right: 33, top: 0, bottom: 9, cut: '开孔', round: 14 };
  const n = {
    id: 'old',
    type: '道具栏',
    anchor: 7,
    ref: d,
    x: 465,
    y: 375,
    w: 275,
    h: 65,
    hitW: 295,
    hitH: 75,
    dx: 4,
    dy: 4,
    font: 14,
    angle: 0,
    radius: 8,
    alpha: 90,
    overrides: { '975x450': { x: 142 } },
    sectors: 4
  };
  delete data.uiDesign;
  data.version = 8;
  const groupId = data.groups.find((r) => r.fixedRole === 'item').id;
  data.items.push({ id: 'supply', title: '补氧', groupId });
  data.controls = {
    plans: ['甲', '乙'].map((name, i) => ({
      id: 'plan' + i,
      name,
      screen: d,
      scenes: [
        { id: 'S', name: '探索' },
        { id: 'T', name: '打捞' }
      ],
      nodes: [
        n,
        {
          ...n,
          id: 'hud',
          hud: true,
          type: '血条',
          x: 147,
          y: 50,
          overrides: {},
          sample: '78',
          color: '#007766'
        }
      ],
      bindings: [
        {
          id: 'use',
          scene: '',
          platform: 'touch',
          base: { keys: ['old/1'], targets: ['supply'], trigger: '单击' },
          changes: { T: null }
        }
      ]
    }))
  };
  const url = require('../docs/ai/examples/full.ui.json').media[0].data;
  data.controls.media = { sea: url };
  for (const [i, plan] of data.controls.plans.entries())
    plan.backgrounds = {
      S: { id: 'sea', x: i * 10, y: 0, left: 0, top: 0, right: 0, bottom: 0, alpha: 95, scale: 100 }
    };
  data.snapshots = [{ id: 'initial', name: '原工程', data: structuredClone(data) }];
  const restored = await open(p.context().browser());
  await restored.context().setOffline(true);
  const bytes = await p.evaluate(
    async (old) => Array.from(new Uint8Array(await K.archive.pack(old).arrayBuffer())),
    data
  );
  await restored.setInputFiles('#archive-file', {
    name: '旧打捞.kapsule',
    mimeType: 'application/zip',
    buffer: Buffer.from(bytes)
  });
  await restored.getByText(/已打开工程文件/).waitFor();
  await reload(restored);
  const migratedZip = await download(restored);
  await restored.context().close();
  await upload(p, data);
  await p.getByText(/已打开工程文件/).waitFor();
  await enter(p);
  assert.deepEqual(await download(p), migratedZip);
  await p.selectOption(setting('game'), migratedZip.uiDesign.gameScenes[0].id);
  const bg = '#ui-board > svg[opacity] > svg';
  assert.equal(await p.getAttribute(bg, 'x'), '0');
  await choose(p, 'sheet', '乙 · 界面');
  await choose(p, 'plan', '乙');
  await p.selectOption(setting('game'), migratedZip.uiDesign.gameScenes[2].id);
  assert.equal(await p.getAttribute(bg, 'x'), '10');
  await choose(p, 'plan', '甲');
  await choose(p, 'sheet', '甲 · 界面');
  await choose(p, 'game', '通用');
  const transformed = () => p.getAttribute(layer('道具栏'), 'transform');
  assert.match(await transformed(), /142 /);
  assert.deepEqual((await state(p)).controls, data.controls);
  assert.equal(await p.locator(layer('血条') + ' [fill="#007766"]').count(), 1);
  assert.equal(await p.locator(layer('血条') + ' [fill="#22c55e"]').count(), 1);
  await p.click('#ui-left ' + tool('migration'));
  assert.match(await p.innerText('dialog[open]'), /探索 × 2/);
  await submit(p);
  await p.click('#ui-tools ' + tool('devices'));
  await pick(p, 'deviceNew');
  await p.fill(field('name'), '新开孔手机');
  await submit(p);
  assert.match(await transformed(), /465 /);
  await p.click('#ui-tools ' + tool('devices'));
  await pick(p, 'split');
  assert.match(await p.innerText('dialog[open]'), /465 → 142/);
  await submit(p);
  assert.match(await transformed(), /142 /);
  await p.click(layer('道具栏'));
  await p.selectOption(setting('scope'), 'device');
  await edit(p, 'x', '160');
  assert.match(await transformed(), /160 /);
  await choose(p, 'device', '方案屏幕');
  assert.match(await transformed(), /142 /);
  await choose(p, 'device', '新开孔手机');
  assert.match(await transformed(), /160 /);
  await view(p, 'touch');
  assert.match(await p.getAttribute('[data-node=old]', 'transform'), /160 /);
  const saved = await download(p);
  assert.deepEqual(saved.controls, data.controls);
  assert.deepEqual(saved.snapshots[0].data.controls, data.controls);
  assert.equal(saved.snapshots[0].data.uiDesign.gameScenes.length, 4);
  console.log(
    'PASS v8 JSON and offline archive, per-scene backgrounds, snapshots, copied plans, disabled slot, size-key split, named preset in both views'
  );
}
(async () => {
  const b = await chromium.launch({ channel: 'chrome' });
  try {
    await legacy(await open(b));
    await templates(await open(b));
    assert.deepEqual(errors, []);
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

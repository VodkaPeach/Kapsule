'use strict';
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { open, errors, reload, download, upload } = require('./foundation.cjs');
const { choose, layer, enter, edit, state, setting } = require('./ui-editor.cjs');
const { view, change } = require('./mapping.cjs');
const button = (k, parent = 'dialog[open]') => parent + ' [data-ui="' + k + '"]';
const ok = 'dialog[open] [value=ok]';
const png = Buffer.from(require('../docs/ai/examples/full.ui.json').media[0].data.split(',')[1], 'base64');
const file = async (p, button) => {
  const waiting = p.waitForEvent('filechooser');
  await p.click(button);
  await (await waiting).setFiles({ name: '试排.png', mimeType: 'image/png', buffer: png });
};
async function mixed(p) {
  const raw = await download(p);
  raw.version = 8;
  delete raw.uiDesign;
  const base = {
    id: 'same',
    y: 80,
    w: 80,
    h: 80,
    hitW: 86,
    hitH: 86,
    font: 14,
    angle: 0,
    alpha: 90,
    dx: 0,
    dy: 0,
    radius: 6
  };
  raw.controls = {
    plans: [
      {
        id: 'first',
        name: '显示端',
        bindings: [],
        scenes: [],
        nodes: [{ ...base, x: 135, hud: true, type: '地图' }]
      },
      { id: 'other', name: '操作端', bindings: [], scenes: [], nodes: [{ ...base, x: 765, type: '圆形' }] }
    ]
  };
  await upload(p, raw);
  await p.getByText(/已打开工程文件/).waitFor();
  await enter(p);
  await choose(p, 'plan', '操作端');
  const m = layer('地图'),
    key = layer('圆形');
  await p.click(m);
  await edit(p, 'x', 186);
  assert.match(await p.getAttribute(m, 'transform'), /translate\(186 /);
  await p.click(key);
  await edit(p, 'x', 810);
  const data = await state(p);
  assert.deepEqual(
    data.controls.plans.map((p) => [p.nodes[0].id, p.nodes[0].x]),
    [
      ['same', 186],
      ['same', 810]
    ]
  );
  await view(p, 'touch');
  await p.selectOption(change('node'), 'same');
  await p.click('[data-do=style]');
  assert.equal(await p.inputValue('dialog[open] [name=x]'), '810');
  await p.fill('dialog[open] [name=x]', '750');
  await p.click(ok);
  await enter(p);
  assert.match(await p.getAttribute(m, 'transform'), /translate\(186 /);
  assert.match(await p.getAttribute(key, 'transform'), /translate\(750 /);
  console.log('PASS mixed legacy HUD and control with the same local ID edit independently in both views');
}
async function run(p) {
  await enter(p);
  await p.click('#ui-empty [data-ui=example]');
  const map = layer('地图');
  const transform = (sel) => p.getAttribute(sel, 'transform');
  const joystick = layer('固定摇杆');
  const initial = await transform(map),
    right = await transform(joystick);
  await choose(p, 'plan', '左手操作');
  assert.equal(await transform(map), initial);
  assert.notEqual(await transform(joystick), right);
  await p.click(map);
  await p.selectOption(setting('scope'), 'pair');
  await edit(p, 'x', 900);
  assert.match(await transform(map), /translate\(900 /);
  await choose(p, 'plan', '默认操作');
  assert.equal(await transform(map), initial);
  await choose(p, 'plan', '左手操作');
  await choose(p, 'sheet', '沉浸界面');
  assert.doesNotMatch(await transform(map), /translate\(900 /);
  await choose(p, 'sheet', '标准界面');
  await p.click(button('manage', '#ui-tools'));
  await p.click(button('recommend'));
  await choose(p, 'plan', '默认操作');
  await p.click(button('manage', '#ui-tools'));
  await p.click(button('useRecommended'));
  assert.match(await transform(map), /translate\(900 /);
  await p.click(joystick);
  await choose(p, 'input', '键鼠');
  assert.equal(await p.locator(joystick).count(), 0);
  assert.equal(await p.locator('#ui-outlines [data-ring]').count(), 0);
  await choose(p, 'input', '触屏');
  assert.equal(await p.locator(joystick).count(), 1);
  await p.click(button('rotate', '#ui-tools'));
  assert.equal(await p.getAttribute('#ui-board', 'viewBox'), '0 0 720 1280');
  await p.click('#ui-actions [data-id=safe]');
  await p.waitForSelector('#ui-board .ui-safe');
  await p.click(button('rotate', '#ui-tools'));
  await choose(p, 'game', '打捞');
  await p.click(map);
  await p.click(button('background', '#ui-actions'));
  await file(p, button('loadBackground'));
  await p.waitForFunction(() =>
    document.querySelector('#ui-board > svg image').getAttribute('href').startsWith('data:image/png')
  );
  await p.click(button('background', '#ui-actions'));
  await p.click(button('bgEdit'));
  await p.fill('dialog[open] [name=alpha]', '62');
  await p.click(ok);
  assert.equal(await p.getAttribute('#ui-board > svg[opacity]', 'opacity'), '0.62');
  // Independent uploads keep independent identities, even if byte-identical.
  await file(p, button('icon', '#ui-right'));
  await p.waitForSelector(map + ' image');
  assert.equal(Object.keys((await state(p)).controls.media).length, 3);
  await p.click('#btn-undo');
  await p.click('#ia-project');
  await p.click('[data-tool=media]');
  await p.locator('[data-image]').filter({hasText:'试排.png'}).click();
  await p.click('[data-attach=selection]');
  await p.waitForFunction(()=>document.querySelectorAll('[data-pic-visit]').length === 2);
  await p.click('#ia-close');
  await p.waitForSelector(map + ' image');
  const active = await state(p),
    surface = active.uiDesign.uiPlans[0];
  assert.equal(Object.keys(active.controls.media).length, 2);
  assert.equal(surface.recommendedId, active.controls.plans[1].id);
  const base = active.controls.plans[0];
  const work = base.scenes.find((s) => s.name === '打捞');
  const adjusted = active.uiDesign.uiLayouts.find((r) => r.values.icon);
  assert.equal(base.backgrounds[work.id].id, adjusted.values.icon);
  await view(p, 'touch');
  await p.selectOption(change('node'), adjusted.nodeId);
  const removeIcon = '[data-do=mediaToggle][data-value=icon]';
  assert.equal(await p.locator(removeIcon).count(), 1);
  await p.click(removeIcon);
  assert.equal(await p.locator(removeIcon).count(), 0);
  assert.equal((await state(p)).uiDesign.uiLayouts.find((r) => r.id === adjusted.id).values.icon, '');
  await p.click('#btn-undo');
  await enter(p);
  await p.waitForSelector(map + ' image');
  await choose(p, 'game', '探索');
  assert.match(await p.getAttribute('#ui-board > svg image', 'href'), /^data:image\/jpeg/);
  assert.equal(await p.locator(map + ' image').count(), 0);
  await choose(p, 'game', '打捞');
  await p.click(button('manage', '#ui-tools'));
  await p.click(button('copySheet'));
  await p.fill('dialog[open] [name=name]', '修理台');
  await p.click(ok);
  await p.click(map);
  await edit(p, 'w', 85);
  await view(p, 'touch');
  const copy = (await state(p)).uiDesign.uiPlans.at(-1);
  assert.equal(await p.inputValue(change('interfacePlan')), copy.id);
  assert.equal(await p.inputValue(change('plan')), surface.recommendedId);
  const original = await download(p);
  await reload(p);
  await enter(p);
  await choose(p, 'sheet', '修理台');
  await choose(p, 'plan', '左手操作');
  await choose(p, 'game', '打捞');
  assert.equal(await p.getAttribute(map, 'data-w'), '85');
  await choose(p, 'sheet', '标准界面');
  assert.equal(await p.getAttribute(map, 'data-w'), '117');
  const received = await p.evaluate(() => {
    const src = K.projectView.get(),
      file = WorkspaceIO.exportData(src, 'ui');
    const b = structuredClone(src);
    b.uiDesign = UID.empty();
    delete b.controls;
    b.items = [];
    const ctx = WorkspaceIO.preview(b, file);
    const a = ctx.result,
      d = a.uiDesign,
      game = d.gameScenes.find((g) => g.name === '打捞');
    const c = UID.context(a, { game: game.id, sheet: d.uiPlans.at(-1).id, plan: a.controls.plans[1].id });
    const n = UID.visibleNodes(c).find((n) => n.type === '地图'),
      map = UID.project(c, n);
    return {
      problems: ctx.problems,
      alpha: UID.background(c).alpha,
      icon: map.icon === UID.background(c).id,
      width: map.w,
      count: Object.keys(a.controls.media).length
    };
  });
  assert.deepEqual(received, { problems: [], alpha: 62, icon: true, width: 85, count: 2 });
  assert.deepEqual(original.uiDesign, (await state(p)).uiDesign);
  console.log(
    'PASS left-handed pairing, recommended controller, backdrop and icon reuse, separate sheet, cross-project references'
  );
}
(async () => {
  const b = await chromium.launch({ channel: 'chrome' });
  try {
    await mixed(await open(b));
    await run(await open(b));
    assert.deepEqual(errors, []);
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

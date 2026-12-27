const { chromium } = require('playwright');
const { open, errors, download, reload, upload } = require('./foundation.cjs');
const { view, change, action } = require('./mapping.cjs');
const assert = require('node:assert/strict');
const tool = (k) => '[data-ui="' + k + '"]';
const field = (k) => '[data-ui-field="' + k + '"]';
const setting = (k) => '[data-ui-setting="' + k + '"]';
const enter = (p) => require('./foundation.cjs').activate(p, 'ui');
const layer = (type) => '#ui-board [data-kind="' + type + '"]';
const choose = (p, k, label) => p.selectOption(setting(k), { label });
const state = (p) => p.evaluate(() => K.projectView.get());
const edit = async (p, k, v) => {
  await p.fill(field(k), String(v));
  await p.press(field(k), 'Enter');
};
const drag = async (p, selector, dx, dy) => {
  const b = await p.locator(selector).first().boundingBox();
  const x = b.x + b.width / 2,
    y = b.y + b.height / 2;
  await p.mouse.move(x, y);
  await p.mouse.down();
  await p.mouse.move(x + dx, y + dy, { steps: 6 });
  await p.mouse.up();
};
async function sample(p) {
  await enter(p);
  assert.equal((await state(p)).controls, undefined);
  await p.click('#ui-stage ' + tool('example'));
  await p.waitForSelector(layer('地图'));
  const start = await state(p);
  assert.equal(start.uiDesign.gameScenes.length, 4);
  assert.equal(start.uiDesign.uiPlans.length, 2);
  assert.equal(start.controls.plans.length, 2);
  const bar = start.controls.plans[0].nodes.find((n) => n.type === '道具栏');
  const slot = start.controls.plans[0].bindings.find((b) => b.base.keys[0] === bar.id + '/1');
  assert(slot && start.items.some((i) => i.id === slot.base.targets[0]));
  const transfer = await p.evaluate(() => {
    const src = K.projectView.get(),
      X = WorkspaceIO;
    const blank = structuredClone(src);
    blank.uiDesign = UID.empty();
    delete blank.controls;
    blank.items = [];
    const opt = X.preview(blank, X.exportData(src, 'ui'));
    const target = opt.result;
    return {
      problems: opt.problems,
      plans: target.controls.plans.length,
      games: target.uiDesign.gameScenes.map((g) => g.name),
      media: Object.values(target.controls.media).includes(UID.wreck),
      refs: target.controls.plans.every(
        (p) =>
          p.nodes.filter((n) => n.capsuleId).every((n) => target.items.some((i) => i.id === n.capsuleId)) &&
          p.bindings.every((b) => b.base.targets.every((id) => target.items.some((i) => i.id === id)))
      )
    };
  });
  assert.deepEqual(transfer, {
    problems: [],
    plans: 2,
    games: ['探索', '打捞', '躲藏', '撤离'],
    media: true,
    refs: true
  });
  const width = () => p.locator(layer('地图')).getAttribute('data-w');
  const originalWidth = +(await width());
  await choose(p, 'game', '打捞');
  assert(+(await width()) < originalWidth);
  assert.equal(await p.locator(layer('道具栏')).count(), 0);
  await p.waitForSelector(layer('进度条'));
  await p.click(layer('地图'));
  await edit(p, 'w', 90);
  assert.equal(+(await width()), 90);
  await choose(p, 'game', '探索');
  assert.equal(+(await width()), originalWidth);
  await p.waitForSelector(layer('道具栏'));
  assert.equal(await p.locator(layer('进度条')).count(), 0);
  await drag(p, layer('道具栏'), -70, -10);
  const transform = await p.getAttribute(layer('道具栏'), 'transform');
  await view(p, 'touch');
  assert.equal(await p.getAttribute('[data-node="' + bar.id + '"]', 'transform'), transform);
  assert.deepEqual((await state(p)).controls.plans[0].bindings, start.controls.plans[0].bindings);
  await p.selectOption(change('node'), bar.id);
  await p.click(action('style'));
  await p.fill('dialog[open] [name=x]', '420');
  await p.click('dialog[open] [value=ok]');
  await enter(p);
  assert.match(await p.getAttribute(layer('道具栏'), 'transform'), /translate\(420 /);
  await p.click('#btn-undo');
  assert.equal(await p.getAttribute(layer('道具栏'), 'transform'), transform);
  await p.click('#btn-redo');
  const file = await download(p);
  await reload(p);
  await enter(p);
  await choose(p, 'game', '探索');
  assert.match(await p.getAttribute(layer('道具栏'), 'transform'), /translate\(420 /);
  assert.deepEqual((await state(p)).uiDesign, file.uiDesign);
  await upload(p, file);
  await p.getByText(/已打开工程文件/).waitFor();
  await enter(p);
  await choose(p, 'game', '打捞');
  assert.equal(+(await width()), 90);
  console.log(
    'PASS UI sample, scenes, two-way touch positions, slot references, undo, redo, reload and file'
  );
}
async function run() {
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    await sample(await open(browser));
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
}
if (require.main === module)
  run().catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
module.exports = { tool, field, setting, enter, layer, choose, state, edit, drag, sample };

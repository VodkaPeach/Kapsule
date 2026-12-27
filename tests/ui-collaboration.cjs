'use strict';
const assert = require('node:assert/strict');
const { chromium, webkit } = require('playwright');
const { open, errors, reload } = require('./foundation.cjs');
const { enter, choose, state, layer } = require('./ui-editor.cjs');
const { example, cmd, D, key, submit } = require('./ui-system.cjs');
const left = (p, k) => cmd(p, k, '#ui-left'),
  dialog = (p, k) => cmd(p, k, D);
const assets = (p) => p.click('#ui-tabs [data-id=assets]');
const exchange = (k) => '#exchange [data-io="' + k + '"]';
const close = (p) => p.keyboard.press('Escape');
async function shelf(p) {
  await example(p);
  const x = () =>
    p.evaluate(() => K.projectView.get().controls.plans[0].nodes.find((n) => n.type === '氧气条').x);
  const now = await x();
  await assets(p);
  await left(p, 'versions');
  await dialog(p, 'saveVersion');
  await p.fill(key('name'), '甲板下潜前');
  await submit(p);
  await p.click(layer('氧气条'));
  await p.keyboard.press('ArrowLeft');
  assert.equal(+(await x()), Number(now) - 1);
  await left(p, 'versions');
  await dialog(p, 'compareVersion');
  await p.click(D + ' [data-pair=overlay]');
  await p.waitForSelector('.ui-revision-pair.is-overlay');
  assert.match(await p.innerText(D), /横坐标/);
  await submit(p);
  assert.equal(await x(), now);
  assert.equal((await state(p)).uiDesign.versions.length, 2);
  await left(p, 'versions');
  await dialog(p, 'fromVersion');
  await p.fill(key('name'), '水面仪表');
  await submit(p);
  assert.equal((await state(p)).uiDesign.uiPlans.at(-1).name, '水面仪表');
  await choose(p, 'page', '背包');
  await assets(p);
  await left(p, 'templates');
  await dialog(p, 'saveTemplate');
  await submit(p);
  await left(p, 'templates');
  await dialog(p, 'useTemplate');
  await p.fill(key('name'), '工具箱');
  await submit(p);
  const d = (await state(p)).uiDesign;
  const box = d.uiPages.find((v) => v.name === '工具箱');
  assert(box && d.templates.length === 1);
  await p.click('#btn-workspace');
  await p.selectOption('#exchange [name=scope]', 'uiPages');
  const data = JSON.parse(await p.inputValue('#exchange textarea'));
  assert.deepEqual(data.uiScope.ids, [box.id]);
  assert.equal(data.uiPages.length, 1);
  await p.click(exchange('close'));
  await assets(p);
  await left(p, 'templates');
  await dialog(p, 'saveTemplate');
  await p.fill(key('name'), '打捞工具');
  await p.selectOption(key('group'), 'local');
  await submit(p);
  await p.waitForFunction(async () => (await UID.shelf('templates')).length === 1);
  await reload(p);
  await enter(p);
  await assets(p);
  await left(p, 'templates');
  await p.waitForSelector(D + ' [data-ui=useTemplate]');
  assert.match(await p.innerText(D), /打捞工具/);
  assert.equal((await state(p)).uiDesign.templates.length, 1);
  await close(p);
  await p.click('#ia-project');
  await p.click('[data-tool=templates]');
  await p.waitForSelector('#ia-template-results[data-ready=true]');
  await p.selectOption('#ia-template-area', 'ui');
  assert.equal(await p.locator('[data-template]').count(), 2);
  await p.locator('[data-template]').filter({ hasText: '打捞工具' }).click();
  assert.match(await p.innerText('#ia-body'), /独立设计/);
  await p.click('#ia-template-use');
  await p.fill(key('name'), '从工程模板库创建');
  await submit(p);
  assert((await state(p)).uiDesign.uiPages.some((r) => r.name === '从工程模板库创建'));
  console.log(
    'PASS compare snapshot, restore and detach, personal and project templates, scope follows selected page after rename'
  );
}
async function review(p) {
  await example(p);
  const start = (await state(p)).uiDesign;
  await p.evaluate(() => {
    const X = WorkspaceIO,
      d = X.exportData(K.projectView.get(), 'ui', { source: X.currentSource() });
    X.rememberSource();
    const page = d.uiPages[0];
    page.nodes[0].x -= 40;
    page.priority = 15;
    d.uiFlows[0].nodes[1].x += 22;
    X.openData(d);
  });
  await p.waitForSelector('.ui-import-review');
  assert.equal(await p.locator('#exchange [data-category]').count(), 3);
  assert(!(await p.isChecked('#exchange [data-category=editor]')));
  await p.click('#exchange [data-pair=overlay]');
  await p.click('#exchange [data-pair=b]');
  const trial = 'dialog[open] .ui-reading';
  await p
    .locator(trial + ' [data-pair=event]')
    .filter({ hasText: '缺氧' })
    .first()
    .click();
  assert.match(await p.innerText(trial + ' output'), /氧/);
  await p.click(trial + ' [data-pair=undo]');
  await close(p);
  await p.uncheck('#exchange [data-category=logic]');
  await p.waitForSelector('#exchange [data-category=logic]:not(:checked)');
  await p.click(exchange('apply'));
  await p.waitForSelector('#exchange', { state: 'hidden' });
  const after = (await state(p)).uiDesign;
  assert.equal(after.uiPages[0].nodes[0].x, start.uiPages[0].nodes[0].x - 40);
  assert.equal(after.uiPages[0].priority, start.uiPages[0].priority);
  assert.deepEqual(after.uiFlows, start.uiFlows);
  await p.click('#btn-undo');
  assert.deepEqual((await state(p)).uiDesign, start);
  console.log('PASS trial event, overlay review, visual only and single undo');
}
async function task(p) {
  await example(p);
  await choose(p, 'game', '打捞');
  await p.click(layer('地图'));
  await assets(p);
  await left(p, 'uiTasks');
  await p.click(D + ' [data-ui=newTask][data-id=edit]');
  await p.fill(key('goal'), '只缩小打捞地图，保留探索和操作绑定');
  await p.fill(key('name'), '海床定位');
  await submit(p);
  const prompt = await p.inputValue('[data-prompt]');
  const head = JSON.parse(prompt.split('\n').find((l) => l.startsWith('{')));
  const input = JSON.parse(prompt.split('\n').at(-1));
  const map = input.plans[0].nodes.find((n) => n.type === '地图');
  const row = input.uiLayouts.find(
    (v) => v.nodeId === map.id && v.gameId === input.gameScenes.find((r) => r.name === '打捞').id
  );
  const reply = (w) => ({
    ...head,
    uiLayouts: [{ id: row.id, values: { ...row.values, w } }],
    plans: [{ id: input.plans[0].id, bindings: [] }]
  });
  await p.click(D + ' [data-ui-io=compare]');
  await p.fill(key('a'), JSON.stringify(reply(85)));
  await p.fill(key('b'), JSON.stringify(reply(65)));
  await submit(p);
  await p.waitForSelector('.ui-revision-pair');
  assert.match(await p.innerText(D), /候选 B/);
  assert.match(await p.innerText(D), /绑定/);
  await submit(p, 'b');
  await p.waitForSelector('#exchange [name=confirmScope]');
  assert(await p.isDisabled(exchange('apply')));
  await p.check('#exchange [name=confirmScope]');
  await p.click(exchange('apply'));
  await p.waitForSelector('#exchange', { state: 'hidden' });
  const width = () => p.getAttribute(layer('地图'), 'data-w');
  assert.equal(await width(), '65');
  await p.click('#btn-undo');
  assert.equal(await width(), String(row.values.w));
  await reload(p);
  await enter(p);
  await p.evaluate((data) => WorkspaceIO.openData(data), reply(95));
  await p.waitForSelector('#exchange [name=confirmScope]');
  assert.match(await p.innerText('#exchange'), /海床定位/);
  assert.match(await p.innerText('#exchange'), /仅可回看/);
  await p.check('#exchange [name=confirmScope]');
  assert(await p.isDisabled(exchange('apply')));
  await p.click(exchange('close'));
  console.log(
    'PASS compare two AI replies, explicit out-of-scope acknowledgement, undisturbed controls, undo, reload local authorization'
  );
}
(async () => {
  const b = await (process.env.LD_WEBKIT ? webkit.launch() : chromium.launch({ channel: 'chrome' }));
  try {
    for (const run of [shelf, review, task]) {
      const p = await open(b);
      p.setDefaultTimeout(6500);
      await run(p);
      await p.context().close();
    }
    assert.deepEqual(errors, []);
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

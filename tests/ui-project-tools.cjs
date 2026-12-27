'use strict';
const { chromium, webkit } = require('playwright');
const { open, errors, download, reload, activate, ready, saved } = require('./foundation.cjs');
const { example, cmd, D, key, submit } = require('./ui-system.cjs');
const { enter, layer, choose, state } = require('./ui-editor.cjs');
const assert = require('node:assert/strict');
const project = async (p, id) => {
  await p.click('#ia-project');
  await p.click('[data-tool=' + id + ']');
};
const close = (p) => p.keyboard.press('Escape');
const task = (p, k) => p.click('[data-task-action=' + k + ']');
const io = (p, k) => p.click('#exchange [data-io=' + k + ']');
async function history(p) {
  await example(p);
  await p.click('#ui-tabs [data-id=assets]');
  await cmd(p, 'versions', '#ui-left');
  await cmd(p, 'saveVersion', D);
  await p.fill(key('name'), '进仓库之前');
  await submit(p);
  await p.click(layer('氧气条'));
  await p.keyboard.press('ArrowLeft');
  await activate(p, 'graph');
  await project(p, 'timeline');
  await p.selectOption('#ia-time-area', 'ui');
  await p.selectOption('#ia-time-type', 'version');
  await p.locator('#ia-timeline [data-record]').filter({ hasText: '进仓库之前' }).click();
  await p.click('[data-history=compare]');
  await p.waitForSelector('.ui-revision-pair');
  assert.match(await p.innerText(D), /横坐标/);
  await close(p);
  for (const fmt of ['engine', 'html']) {
    await activate(p, 'graph');
    await project(p, 'exchange');
    await p.selectOption('#ia-transfer-area', 'ui');
    await p.click('[data-output=' + fmt + ']');
    assert.equal(await p.inputValue('.ui-delivery [name=format]'), fmt);
    await close(p);
  }
  console.log(
    'PASS common history opens original UI comparison, project handoff opens runtime data and interactive preview'
  );
}
async function create(p, name) {
  await project(p, 'tasks');
  await p.selectOption('#ia-task-area', 'ui');
  await task(p, 'new');
  await p.fill(key('goal'), '仅缩小打捞小地图');
  await p.fill(key('name'), name);
  await submit(p);
  const prompt = await p.inputValue('[data-prompt]');
  const head = JSON.parse(prompt.split('\n').find((l) => l.startsWith('{')));
  const data = JSON.parse(prompt.split('\n').at(-1));
  const map = data.plans[0].nodes.find((n) => n.type === '地图');
  const layout = data.uiLayouts.find(
    (r) => r.nodeId === map.id && r.gameId === data.gameScenes.find((g) => g.name === '打捞').id
  );
  await close(p);
  return { prompt, reply: { ...head, uiLayouts: [{ id: layout.id, values: { ...layout.values, w: 83 } }] } };
}
const entry = (p, title) => p.locator('#ia-task-list [data-task]').filter({ hasText: title }).first().click();
async function receive(p, name, record) {
  await project(p, 'tasks');
  await entry(p, name);
  await p.waitForSelector('[data-task-action=receive]');
  const d = p.locator('#ia-task-detail');
  assert.match(await d.innerText(), /仅缩小打捞小地图/);
  await d.locator('summary').filter({ hasText: '可修改' }).click();
  assert.match(await d.innerText(), /布局覆盖 · 打捞 · 小地图/);
  assert.equal(await d.locator('textarea').inputValue(), record.prompt);
  await task(p, 'receive');
  await p.fill('#io-input', JSON.stringify(record.reply));
  await io(p, 'check');
  await p.waitForSelector('#exchange [data-io=apply]:enabled');
}
async function tasks(p) {
  await enter(p);
  await choose(p, 'game', '打捞');
  await p.click(layer('地图'));
  const a = await create(p, '仓库地图 A');
  await reload(p);
  await enter(p);
  await receive(p, '仓库地图 A', a);
  await io(p, 'apply');
  await p.waitForSelector('#exchange', { state: 'hidden' });
  await project(p, 'tasks');
  await entry(p, '仓库地图 A');
  await p.waitForSelector('[data-task-locate]');
  assert.match(await p.innerText('#ia-task-detail'), /已采纳/);
  await p.click('[data-task-locate]');
  await p.waitForSelector('#ui-outlines [data-ring]');
  assert.equal(await p.getAttribute(layer('地图'), 'data-w'), '83');
  const b = await create(p, '仓库地图 B');
  b.reply.uiLayouts[0].values.w = 79;
  await receive(p, '仓库地图 B', b);
  await saved(p);
  const other = await p.context().newPage();
  await other.goto(p.url());
  await ready(other);
  await project(other, 'tasks');
  await entry(other, '仓库地图 B');
  other.once('dialog', (d) => d.accept());
  await task(other, 'cancel');
  await other.waitForFunction(() => document.querySelector('#ia-task-detail').innerText.includes('已取消'));
  await other.close();
  await io(p, 'apply');
  await p.waitForFunction(() => document.querySelector('#exchange').innerText.includes('已结束'));
  await io(p, 'close');
  await p.click('#ui-tabs [data-id=assets]');
  await cmd(p, 'uiTasks', '#ui-left');
  assert.match(await p.innerText(D), /已取消/);
  assert.match(await p.innerText(D), /已采纳/);
  assert.equal(await p.locator(D + ' [data-ui=taskReply]').count(), 0);
  await close(p);
  await project(p, 'tasks');
  await entry(p, '仓库地图 B');
  assert.match(await p.innerText('#ia-task-detail'), /已取消/);
  assert(!(await p.locator('[data-task-action=receive]').count()));
  p.once('dialog', (d) => d.accept());
  await task(p, 'delete');
  await p.waitForFunction(() => !document.querySelector('#ia-task-list').innerText.includes('仓库地图 B'));
  await p.click('#ia-close');
  assert.equal(
    await p.evaluate(async () => (await UID.shelf('tasks/' + WorkspaceIO.currentProject())).length),
    1
  );
  assert(!JSON.stringify(await download(p)).includes('仓库地图 A'));
  console.log(
    'PASS UI task lifecycle, matching authorization, applied layer location, late cancellation, deletion and local-only prompt'
  );
}
if (require.main === module)
  (async () => {
    const browser = await (process.env.LD_WEBKIT ? webkit.launch() : chromium.launch({ channel: 'chrome' }));
    try {
      const p = await open(browser);
      p.setDefaultTimeout(4800);
      await history(p);
      await tasks(p);
      assert.deepEqual(errors, []);
    } finally {
      await browser.close();
    }
  })().catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });

const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const {
  open,
  activate,
  ready,
  saved,
  reload,
  download,
  upload,
  errors,
  edit,
  pool,
  node
} = require('./foundation.cjs');
const action = (name) => '[data-do="' + name + '"]';
const key = (k) => '[data-key="' + k + '"]';
const change = (name) => '[data-change="' + name + '"]';
const dialog = (p, answer) => p.once('dialog', (d) => (answer === false ? d.dismiss() : d.accept(answer)));
async function create(p, title, role = 'action') {
  dialog(p, title);
  await p.click(action('create') + '[data-value="' + role + '"]');
  return p.getAttribute('[data-capsule][aria-pressed=true]', 'data-capsule');
}
const view = async (p, v) => {
  await activate(p, 'mapping');
  await p.click('[data-view=' + v + ']');
};
const capsule = (id) => '[data-capsule="' + id + '"]';
const rows = async (p) => (await download(p)).controls.plans[0].bindings;
async function first(p) {
  await view(p, 'gamepad');
  const dodge = await create(p, '闪避');
  const other = await create(p, '闪避');
  assert.notEqual(dodge, other);
  await p.dragAndDrop(capsule(dodge), key('B'));
  assert.equal((await rows(p))[0].base.targets[0], dodge);
  await p.click('#btn-undo');
  assert.equal(await p.locator('.binding').count(), 0);
  await p.click('#btn-redo');
  await p.click(action('remove'));
  await p.click(key('B'));
  await p.selectOption(change('target'), dodge);
  await p.click(action('bind'));
  assert.deepEqual((await rows(p))[0].base.targets, [dodge]);
  dialog(p, '翻滚');
  await p.click(action('rename'));
  await p.click(action('locate'));
  assert(await p.isVisible(pool(dodge) + '.is-selected'));
  assert.match(await p.textContent(pool(other)), /闪避/);
  assert.match(await p.textContent(pool(dodge)), /翻滚/);
  await p.click('#btn-cap-place');
  await p.click('#to-mapping');
  await p.click(action('remove'));
  await p.dragAndDrop(capsule(dodge), key('B'));
  await p.click(action('locate'));
  await p.click(node(dodge));
  await p.keyboard.press('Delete');
  const before = await download(p);
  assert.equal(before.instances.length, 0);
  assert.equal(before.edges.length, 0);
  assert.deepEqual(before.controls.plans[0].bindings[0].base.targets, [dodge]);
  await reload(p);
  assert.deepEqual((await download(p)).controls, before.controls);
  await upload(p, before);
  await p.getByText(/已打开工程文件/).waitFor();
  await view(p, 'gamepad');
  await p.click(key('B'));
  assert.match(await p.textContent('.binding'), /翻滚/);
  assert.deepEqual((await download(p)).controls, before.controls);
  console.log('PASS #4 drag, click, duplicate names, locate, return, history, storage and JSON');
  return { dodge, other };
}
async function lifecycle(p, ids) {
  const { dodge, other } = ids;
  const grenade = (ids.grenade = await create(p, '手雷', 'item'));
  await p.click(key('B'));
  await p.selectOption(change('target'), other);
  await p.selectOption(change('partner'), grenade);
  const start = await rows(p);
  await p.click(action('bind'));
  await p.click('[data-cancel]');
  assert.deepEqual(await rows(p), start);
  await p.click(action('bind'));
  await p.click('button[value=append]');
  const pair = await rows(p);
  assert.deepEqual(
    pair.map((b) => b.base.targets),
    [[dodge], [other, grenade]]
  );
  await p.dragAndDrop(capsule(grenade), key('B'));
  await p.click('button[value=replace]');
  assert.deepEqual(
    (await rows(p)).map((b) => b.base.targets),
    [[grenade]]
  );
  await p.click('#btn-undo');
  assert.deepEqual(await rows(p), pair);
  await p.click(capsule(grenade));
  await p.click(action('locate'));
  dialog(p, false);
  await p.click('[data-pick-group=""]');
  assert.deepEqual(await rows(p), pair);
  dialog(p);
  await p.click('#btn-cap-delete');
  assert.deepEqual(await rows(p), start);
  await p.click('#btn-undo');
  assert.deepEqual(await rows(p), pair);
  await p.click(pool(grenade));
  await p.click('#btn-cap-duplicate');
  assert.deepEqual(await rows(p), pair);
  await p.click('#btn-undo');
  await p.click(pool(grenade));
  await p.check('#copy-bindings');
  await p.click('#btn-cap-duplicate');
  const copy = await download(p);
  assert.deepEqual(copy.controls.plans[0].bindings[2].base.targets, [other, copy.items.at(-1).id]);
  await p.click('#btn-undo');
  await reload(p);
  assert.deepEqual(await rows(p), pair);
  await p.click(pool(grenade));
  await p.click('#btn-cap-place');
  await p.click('#btn-sel-define-system');
  await p.check('#copy-bindings');
  await p.click('#btn-sys-duplicate');
  const systems = await download(p);
  assert.deepEqual(systems.controls.plans[0].bindings[2].base.targets, [
    other,
    systems.instances.find(n => n.id === systems.systems[1].nodeIds[0]).capsuleId
  ]);
  await p.click('#btn-undo');
  await p.click('#btn-undo');
  await p.click('#btn-undo');
  await reload(p);
  assert.deepEqual(await rows(p), pair);
  console.log('PASS #5 append, replace, cancel, paired targets, impact, undo and optional copy');
}
async function scenarios(p, ids) {
  await view(p, 'keyboard');
  const { dodge, other, grenade } = ids;
  const slot = (k) => p.selectOption(change('slot'), k);
  const attach = async (k, id, append = false) => {
    await slot(k);
    await p.selectOption(change('target'), id);
    await p.click(action('bind'));
    if (append) await p.click('[value=append]');
  };
  await attach('E', dodge);
  await attach('E', other, true);
  const editAt = async (i, k) => {
    await p.locator(action('edit')).nth(i).click();
    await p.selectOption('dialog[open] [name=key]', k);
    await p.click('dialog[open] button[value=ok]');
  };
  await p.locator(action('edit')).nth(1).click();
  const field = (f) => 'dialog[open] [name=' + f + ']';
  await p.selectOption(field('trigger'), '长按');
  await p.fill(field('duration'), '-1');
  await p.click('dialog[open] button[value=ok]');
  assert(await p.isVisible(field('duration')));
  await p.fill(field('duration'), '0.5');
  await p.fill(field('priority'), '1');
  await p.fill(field('condition'), '两米内');
  await p.selectOption(field('refs'), grenade);
  await p.selectOption(field('policy'), '条件互斥');
  await p.click('dialog[open] button[value=ok]');
  assert.match(await p.locator('.binding').first().textContent(), /0.5 秒.*手雷.*两米内/);
  await p.click(capsule(grenade));
  await p.click(action('locate'));
  let warning;
  p.once('dialog', (d) => {
    warning = d.message();
    return d.accept();
  });
  await p.click('#btn-cap-delete');
  assert.match(warning, /条件引用[\s\S]*手雷/);
  assert.equal((await rows(p)).length, 2);
  await p.click('#btn-undo');
  await view(p, 'keyboard');
  await slot('E');
  assert.match(await p.locator('.binding').first().textContent(), /手雷/);
  console.log('PASS #6 trigger validation, timing, priority, conditions, delete and undo');
  const make = async (type, name, cmd = 'new') => {
    dialog(p, name);
    await p.selectOption(change(type + 'Command'), cmd);
    return p.inputValue(change(type));
  };
  const explore = await make('scene', '探索');
  const combat = await make('scene', '战斗');
  const observed = () =>
    p.evaluate(() => K.ctx.rows.filter((r) => r.platform === 'keyboard').map((r) => [r.keys[0], r.source]));
  await slot('E');
  await editAt(0, 'F');
  assert.deepEqual(await observed(), [
    ['F', '战斗覆盖'],
    ['E', '继承通用']
  ]);
  await p.selectOption(change('scene'), explore);
  assert.deepEqual(await observed(), [
    ['E', '继承通用'],
    ['E', '继承通用']
  ]);
  await p.selectOption(change('scene'), combat);
  await slot('F');
  await p.click(action('remove'));
  assert.deepEqual(await observed(), [['E', '继承通用']]);
  await p.selectOption(change('scene'), '');
  await slot('E');
  await editAt(0, 'Q');
  await p.selectOption(change('scene'), combat);
  await p.click(action('restore'));
  assert.deepEqual(await observed(), [
    ['Q', '继承通用'],
    ['E', '继承通用']
  ]);
  await slot('Q');
  await editAt(0, 'F');
  const original = await p.inputValue(change('plan'));
  await make('plan', '副本', 'copy');
  await slot('F');
  await editAt(0, 'G');
  await p.selectOption(change('plan'), original);
  await p.selectOption(change('scene'), combat);
  assert.deepEqual(await observed(), [
    ['F', '战斗覆盖'],
    ['E', '继承通用']
  ]);
  dialog(p, false);
  await p.selectOption(change('sceneCommand'), 'delete');
  assert.equal(await p.inputValue(change('scene')), combat);
  await reload(p);
  await view(p, 'keyboard');
  await p.selectOption(change('scene'), combat);
  assert.deepEqual(await observed(), [
    ['F', '战斗覆盖'],
    ['E', '继承通用']
  ]);
  console.log('PASS #7 per-record override, disable, latest inheritance, copy and reload');
  await p.selectOption(change('scene'), '');
  for (const k of ['左Shift', '右Shift', '1', '小键盘1', '鼠标左键', '自由移动', '左键拖动'])
    await attach(k, dodge);
  await p.click(action('adjust'));
  await p.fill(field('y'), '19');
  await p.click('dialog[open] button[value=ok]');
  await p.click(action('resetLabel'));
  for (const layout of ['87 键', '75%', '60%', 'WASD']) {
    await p.selectOption(change('layout'), layout);
    assert.match(await p.textContent('#resource-detail'), /当前布局缺位/);
  }
  await p.selectOption(change('layout'), '104 键');
  await p.click(action('boundOnly'));
  assert.equal(await p.locator('.device [data-key]:not(.callout)').count(), 9);
  await p.selectOption(change('density'), '详细');
  await reload(p);
  assert.equal((await rows(p)).length, 11);
  console.log('PASS #8 distinct modifiers, keypad, mouse, labels, layouts and persistence');
}
async function compound(p, ids) {
  const field = (n) => 'dialog[open] [name=' + n + ']';
  const submit = () => p.click('dialog[open] button[value=ok]');
  const slot = (k) =>
    p
      .locator(change('slot') + ':visible')
      .last()
      .selectOption(k);
  const set = async (first, mode, rest) => {
    await p.locator(action('edit')).first().click();
    await p.selectOption(field('mode'), mode);
    await p.selectOption(field('key'), first);
    await p.click('[data-clear]');
    for (const k of rest) {
      await p.click('[data-add]');
      await p.locator(field('member')).last().selectOption(k);
    }
    await p.fill(field('interval'), '0.25');
    await submit();
  };
  await view(p, 'keyboard');
  await slot('左Shift');
  await set('鼠标左键', '组合输入', ['左Shift']);
  let record = (await rows(p)).find((b) => b.base.mode === '组合输入');
  assert.deepEqual(record.base.keys, ['左Shift', '鼠标左键']);
  await slot('右Shift');
  await set('↓', '顺序输入', ['→', '→', '鼠标左键']);
  await p.click(action('edit'));
  await p.click('[data-clear]');
  await submit();
  assert(await p.isVisible('dialog[open] [role=alert]'));
  await p.click('[data-cancel]');
  await reload(p);
  record = (await rows(p)).find((b) => b.base.mode === '顺序输入');
  assert.deepEqual(record.base.keys, ['↓', '→', '→', '鼠标左键']);
  assert.equal(record.base.interval, 0.25);
  console.log('PASS #9 explicit order, repeated steps, canonical chord, cancellation and reopen');
  await view(p, 'gamepad');
  await p.dragAndDrop(capsule(ids.dodge), key('A'));
  const label = () => p.locator('.device [data-key=A]:not(.callout) text').first().textContent();
  await p.selectOption(change('model'), 'Switch Pro');
  assert.equal(await label(), 'B');
  await p.selectOption(change('model'), 'PlayStation');
  assert.equal(await label(), '×');
  await p.selectOption(change('scene'), { label: '战斗' });
  await slot('A');
  await p.click(action('edit'));
  await p.selectOption(field('key'), 'Y');
  await submit();
  await p.selectOption(change('layer'), 'model');
  await p.click(action('edit'));
  await p.selectOption(field('key'), 'RT·阈值');
  await p.click('dialog[open] summary');
  await p.fill(field('threshold'), '65');
  await submit();
  assert.match(await p.textContent('.binding'), /R2·阈值 ≥ 65%/);
  await p.selectOption(change('model'), 'Xbox');
  await slot('Y');
  assert.match(await p.textContent('.binding'), /战斗覆盖/);
  await p.selectOption(change('model'), 'PlayStation');
  await slot('RT·阈值');
  await p.click(action('restore'));
  await slot('Y');
  assert.match(await p.textContent('.binding'), /战斗覆盖/);
  await set('LS·快拨', '顺序输入', ['十字键·右上', 'RT·半按']);
  await reload(p);
  assert(
    (await rows(p)).some((b) =>
      Object.values(b.changes).some((v) => v?.keys.join('/') === 'LS·快拨/十字键·右上/RT·半按')
    )
  );
  console.log('PASS #10 physical labels, scene then model, advanced controls and restore');
}
async function main() {
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    const page = await open(browser);
    const ids = await first(page);
    await lifecycle(page, ids);
    await scenarios(page, ids);
    await compound(page, ids);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
}
module.exports = { action, key, change, dialog, create, view, capsule, rows };
if (require.main === module)
  main().catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });

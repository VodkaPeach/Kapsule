'use strict';
const {
  browserTest,
  assert,
  action,
  form,
  field,
  upload,
  book,
  snapshot,
  activate,
  view
} = require('./support/writing-browser.cjs');
const { X, blank } = require('./support/level-model.cjs');
const G = window.GW;
let p = X.preview(blank(), require('../docs/ai/examples/full.ui.json')).result;
p = X.preview(p, require('../docs/ai/examples/full.mapping.json')).result;
const plan = p.controls.plans.find((v) => v.bindings[0].id === 'key'),
  item = plan.bindings[0].base.targets[0];
plan.bindings[0].changes.s = { ...plan.bindings[0].base, keys: ['F'] };
p.writing = G.change(p, (t) => {
  for (const [id, title, text] of [
    ['normal', '正常', '供应正常。'],
    ['exhausted', '耗尽', '氧气耗尽。'],
    ['press', '单击模板', '按 {按键}'],
    ['oxygen', '氧气状态', '{状态}'],
    ['door', '交互提示', '{操作} 打开舱门']
  ]) {
    t.entry({ id, title });
    const r = t.revise(id, text);
    if (['normal', 'exhausted', 'press'].includes(id))
      t.review(r.id, 'approve', { by: '甲', seen: G.seen(t.project, r.id, t.idx) });
  }
  G.variable(t, {
    entryId: 'oxygen',
    name: '余量',
    type: 'number',
    timing: 'runtime',
    field: 'bottle.current',
    example: '0'
  });
});
browserTest(async (page) => {
  page.setDefaultTimeout(5000);
  const click = (k, id) => action(page, k, id),
    el = (k) => field(page, k),
    save = () => form(page, 'submit');
  await upload(page, p);
  await form(page, 'trust');
  await page.getByText(/已打开工程文件/).waitFor();
  await activate(page, 'writing');
  await view(page, 'library');
  await click('row', 'oxygen');
  await click('detail', 'preview');
  await click('variable');
  await el('name').fill('状态');
  await el('type').selectOption('switch');
  await el('from').selectOption('余量');
  await el('ref0').selectOption('exhausted');
  await el('max0').fill('0');
  await form(page, 'add-row');
  await el('ref1').selectOption('normal');
  await el('otherwise1').check();
  await snapshot(page, 'branches');
  await save();
  const shows = async (s) =>
    page.waitForFunction(
      (s) => document.querySelector('#writing-right [data-rendered]')?.textContent === s,
      s
    );
  await shows('氧气耗尽。');
  await click('preview-settings');
  await el('sheet').selectOption(p.uiDesign.uiPlans[0].id);
  await el('node').selectOption('gauge');
  await page.locator('[data-input-var]').first().fill('30');
  await save();
  await shows('供应正常。');
  const panel = page.locator('[data-live-preview]');
  assert.match(await panel.innerText(), /界面设计/);
  assert.equal(await page.locator('.gw-map .selected').count(), 1);
  await snapshot(page, 'actual-layout');
  await page.locator('#writing-right [data-enlarge]').click();
  await snapshot(page, 'zoom-layout');
  assert.equal(await page.locator('.gw-zoom .gw-caption-layer').innerText(), '供应正常。');
  await form(page, 'cancel');
  await click('preview-pin');
  await click('row', 'door');
  await click('variable');
  await el('name').fill('操作');
  await el('type').selectOption('action');
  await el('plan').selectOption(plan.id);
  await el('action').selectOption(item);
  await el('scene').selectOption('s');
  await el('target0').selectOption('press');
  await save();
  await shows('按 F 打开舱门');
  await click('preview-settings');
  await el('platform').selectOption('gamepad');
  await el('model').selectOption('PlayStation');
  await save();
  await shows('按 × 打开舱门');
  await snapshot(page, 'gamepad');
  await click('edit', 'door');
  await form(page, 'form-preview');
  const edit = el('text');
  await edit.fill('{操作} 拾取潜水灯');
  assert.match(await page.locator('[data-form-preview]').innerText(), /按 × 拾取潜水灯/);
  await form(page, 'cancel');
  assert.equal((await book(page)).decisions.length, 3);
  console.log('PASS condition editor, real UI and effective mapping in pinned preview, draft-only edits');
});

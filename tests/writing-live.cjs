'use strict';
const {
  browserTest,
  assert,
  action,
  form,
  field,
  fromJson,
  book,
  snapshot,
  reload,
  activate,
  view
} = require('./support/writing-browser.cjs');
const { sample } = require('./writing-batch.cjs');
browserTest(async (p) => {
  p.setDefaultTimeout(4300);
  const click = (key, id) => action(p, key, id),
    save = () => form(p, 'submit');
  const data = sample(2);
  data.texts[0].text = '氧气剩余 ';
  data.texts[1].text = '当前氧气告警将在背包和地图同时打开时继续提示，请尽快返回舱门。';
  await fromJson(p, data);
  await view(p, 'library');
  await click('row', 'oxygen-0');
  await view(p, 'write');
  const text = p.locator('#writing-stage [name=writing]').first();
  await text.focus();
  await text.evaluate((el) => el.setSelectionRange(el.value.length, el.value.length));
  await click('toggle-preview');
  await click('variable');
  await field(p, 'name').fill('剩余');
  await field(p, 'type').selectOption('stock');
  await field(p, 'timing').selectOption('runtime');
  await field(p, 'field').fill('bottle.oxygen');
  await field(p, 'example').fill('999');
  await field(p, 'group').check();
  await field(p, 'unit').fill(' 点');
  await snapshot(p, 'variable');
  await save();
  const v = (await book(p)).variables[0];
  await text.focus();
  await text.evaluate((el) => el.setSelectionRange(el.value.length, el.value.length));
  await click('insert-var', v.id);
  assert.equal(await text.inputValue(), '氧气剩余 {剩余}');
  const preview = p.locator('#writing-right [data-live-preview]'),
    out = preview.locator('[data-rendered]').first();
  await p.waitForFunction(() => document.querySelector('[data-rendered]')?.textContent === '氧气剩余 999 点');
  await text.fill('随身氧气 {剩余}');
  await p.waitForFunction(() => document.querySelector('[data-rendered]')?.textContent === '随身氧气 999 点');
  await click('save-text');
  await snapshot(p, 'live');
  await click('preview-settings');
  await field(p, 'width').fill('86');
  await field(p, 'height').fill('35');
  await field(p, 'scale').fill('150');
  await field(p, 'lines').fill('1');
  await field(p, 'noEllipsis').check();
  await p.locator('.gw-dialog[open] [data-input-var]').first().fill('10000');
  await save();
  await p.waitForFunction(
    () => document.querySelector('[data-rendered]')?.textContent === '随身氧气 10,000 点'
  );
  assert.match(await preview.innerText(), /行数|溢出/);
  assert.match(await preview.innerText(), /禁止省略/);
  await snapshot(p, 'overflow');
  await click('preview-case');
  await field(p, 'name').fill('手机告警');
  await save();
  let w = await book(p);
  assert.equal(w.caseRuns.length, 1);
  assert.equal(w.caseRuns[0].passed, false);
  assert.equal(w.decisions.length, 0);
  await click('preview-settings');
  await field(p, 'width').fill('400');
  await field(p, 'height').fill('95');
  await save();
  await click('preview-case');
  await field(p, 'name').fill('桌面告警');
  await save();
  w = await book(p);
  assert.equal(w.caseRuns.length, 2);
  assert.equal(w.caseRuns[1].passed, true);
  await click('rerun-cases');
  assert.equal((await book(p)).caseRuns.length, 4);
  await click('expression');
  await field(p, 'name').fill('极简');
  await field(p, 'limit').fill('3');
  await field(p, 'required').check();
  await save();
  await text.fill('低氧');
  await click('save-text');
  w = await book(p);
  assert.equal(w.revisions.at(-1).variant, w.variants[0].key);
  await click('use-expression', 'default');
  assert.equal(await text.inputValue(), '随身氧气 {剩余}');
  await text.fill('本地草稿 {剩余}');
  await click('use-expression', w.variants[0].key);
  assert.equal(await text.inputValue(), '低氧');
  await click('use-expression', 'default');
  assert.equal(await text.inputValue(), '本地草稿 {剩余}');
  await reload(p);
  await activate(p, 'writing');
  assert.equal(await text.inputValue(), '本地草稿 {剩余}');
  await view(p, 'review');
  await click('toggle-preview');
  const panel = p.locator('#writing-right [data-live-preview]');
  if (!(await panel.count())) await click('toggle-preview');
  await snapshot(p, 'live-review');
  await p.setViewportSize({ width: 390, height: 844 });
  await click('aside', 'right');
  await panel.waitFor({ state: 'visible' });
  await snapshot(p, 'phone-preview');
  await click('preview-settings');
  await snapshot(p, 'phone-settings');
  assert.ok(await p.locator('.gw-dialog[open]').evaluate((el) => el.scrollWidth <= el.clientWidth + 2));
  await form(p, 'cancel');
  console.log('PASS live insertion, responsive reflow, test cases, variant isolation and draft resume');
});

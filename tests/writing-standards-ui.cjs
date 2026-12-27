'use strict';
const {
  browserTest,
  assert,
  form,
  action,
  field,
  upload,
  book,
  view,
  snapshot,
  activate,
  pop
} = require('./support/writing-browser.cjs');
const { p: project, old, leak } = require('./writing-standards.cjs');
browserTest(async (p) => {
  p.setDefaultTimeout(5500);
  const click = (k, id) => action(p, k, id),
    save = () => form(p, 'submit'),
    el = (k) => field(p, k);
  await upload(p, project);
  await form(p, 'trust');
  await p.getByText(/已打开工程文件/).waitFor();
  await activate(p, 'writing');
  await view(p, 'standards');
  await click('rule-group', 'world');
  await click('standard', 'accident');
  await snapshot(p, 'lore');
  await click('pin-rule', 'accident');
  await click('rule-group', 'voice');
  await click('standard', 'casual');
  await click('pin-rule', 'casual');
  await view(p, 'library');
  await click('row', 'old');
  await view(p, 'write');
  await click('references');
  const aside = p.locator('#writing-right');
  assert.match(await aside.innerText(), /长期独自打捞/);
  await click('read-pin', 'rule/accident');
  assert.match(await aside.innerText(), /事故由主管手动/);
  await snapshot(p, 'pinned');
  await click('ai-task');
  await save();
  const preview = p.locator(pop + '[name=packet]').last();
  let d = JSON.parse(await preview.inputValue());
  assert.doesNotMatch(JSON.stringify(d), /主管手动|私密笔记/);
  assert.match(JSON.stringify(d), /曾发生事故/);
  await preview.locator('xpath=ancestor::dialog').locator('[data-gw=cancel]').last().click();
  await el('type').selectOption('inspect');
  await p.locator('.gw-dialog[open] [data-reading-secret]').check();
  await save();
  assert.match(await p.locator('.gw-dialog[open] .gw-error').first().innerText(), /授权/);
  await el('allowSecrets').check();
  await snapshot(p, 'permission');
  await save();
  d = JSON.parse(await preview.inputValue());
  assert.match(JSON.stringify(d), /事故由主管手动/);
  assert.doesNotMatch(JSON.stringify(d), /私密笔记/);
  await p.keyboard.press('Escape');
  await p.keyboard.press('Escape');
  await view(p, 'standards');
  await click('rule-group', 'term');
  await click('standard', 'term');
  await click('edit-standard', 'term');
  await el('name').fill('撤出');
  await el('by').fill('沈');
  await el('reason').fill('对齐结算用语');
  await form(p, 'check-impact');
  await snapshot(p, 'impact-preview');
  await save();
  assert.equal((await book(p)).standards.find((v) => v.id === 'term').number, 3);
  await click('rule-tab', 'inspection');
  await p.selectOption('#writing-area [name=checkTopic]', 'spoiler');
  await click('run-inspection');
  await snapshot(p, 'checks');
  assert.match(await p.locator('#writing-stage').innerText(), /手动打开舱门/);
  await click('check-revision', leak.id);
  assert.match(await p.locator('#writing-stage').innerText(), /尚不知情/);
  await click('effective-rules', leak.id);
  assert.match(await p.locator(pop + 'section').innerText(), /七号站事故/);
  await form(p, 'cancel');
  await p.evaluate(() => {
    document.documentElement.dataset.theme = 'dark';
  });
  await p.setViewportSize({ width: 390, height: 844 });
  await view(p, 'standards');
  await snapshot(p, 'checks-phone');
  await click('rule-tab', 'library');
  await click('new-standard');
  await el('kind').selectOption('world');
  await el('name').fill('海底设施');
  await el('meaning').fill('已废弃。');
  await el('secret').fill('公司刻意隐瞒事故');
  await form(p, 'add-public');
  await el('stage0').fill('第一章');
  await el('public0').fill('这里曾经发生事故。');
  await el('by').fill('沈');
  await el('reason').fill('增加世界观');
  await snapshot(p, 'rule-phone');
  await save();
  assert.equal((await book(p)).standards.at(-1).disclosure[0].stage, '第一章');
  assert.equal((await book(p)).decisions.length, project.writing.decisions.length);
  console.log(
    'PASS rule authoring, multiple pinned references, protected AI handoff, term impact and issue location on narrow and wide layouts'
  );
});

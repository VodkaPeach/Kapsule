'use strict';
const {
  browserTest,
  assert,
  action,
  form,
  field,
  upload,
  activate,
  view,
  snapshot,
  book,
  pop,
  official,
  reload
} = require('./support/writing-browser.cjs');
const { p: example, by, entry, decide, en, v4 } = require('./writing-locales.cjs');
const G = window.GW;
const project = structuredClone(example);
let source;
project.writing = G.change(project, (t) => {
  t.entry({ id: 'duplicate', title: '安全卡片', folder: '潜水提示', speaker: '导航仪' });
  source = t.revise('duplicate', '立即撤离。');
  decide(t, source, []);
  t.entry({ id: 'radio', title: '老潜水员 · 低氧' });
  const r = t.revise('radio', '上去吧，氧气不够了。');
  decide(t, r, []);
  const a = t.revise('radio', 'Go up. Low oxygen.', { lang: en });
  decide(t, a, []);
  const b = t.revise('radio', '上去吧，氧气不够了！');
  decide(t, b, []);
});
browserTest(async (p) => {
  p.setDefaultTimeout(4400);
  const click = (k, id) => action(p, k, id),
    el = (k) => field(p, k),
    save = () => form(p, 'submit');
  await activate(p, 'writing');
  assert.equal(await p.locator('#writing-tools [data-key=localization]').count(), 0);
  await click('language-settings');
  await form(p, 'add-language');
  await el('id').fill('en-US');
  await el('name').fill('英语');
  await save();
  assert.equal((await book(p)).locales.length, 1);
  await view(p, 'localization');
  await view(p, 'library');
  await upload(p, project);
  await form(p, 'trust');
  await p.getByText(/已打开工程文件/).waitFor();
  await activate(p, 'writing');
  await view(p, 'localization');
  await click('local-row', 'duplicate');
  assert.match(await p.locator('#writing-right').innerText(), /Evacuate now/);
  await snapshot(p, 'memory');
  await click('use-memory', v4.id);
  await el('by').fill(by);
  await save();
  const next = (await book(p)).revisions.at(-1);
  assert.equal(next.entryId, 'duplicate');
  assert.equal(next.translationOf, source.id);
  assert.equal(next.state, 'pending');
  assert(!(await official(p, 'duplicate', en)));
  await click('local-edit', 'duplicate');
  await el('target').fill('Evacuate immediately.');
  await form(p, 'cancel');
  await click('local-edit', 'duplicate');
  assert.equal(await el('target').inputValue(), 'Evacuate immediately.');
  await snapshot(p, 'pair');
  await save();
  assert.equal((await book(p)).revisions.at(-1).text, 'Evacuate immediately.');
  await p.selectOption('#writing-actions [name=localShow]', 'stale');
  assert.equal(await p.locator('[data-gw=local-row]').count(), 1);
  await click('local-row', 'radio');
  await snapshot(p, 'comparison');
  await click('carry');
  await el('by').fill(by);
  await el('note').fill('标点变化，英文仍适用');
  await save();
  assert.equal((await book(p)).alignments.at(-1).note, '标点变化，英文仍适用');
  await p.selectOption('#writing-actions [name=localShow]', 'all');
  await p.locator('input[name=localPick][value=duplicate]').check();
  await click('translate-task');
  assert.equal(await el('lang').inputValue(), en);
  await save();
  const task = JSON.parse(
    await p
      .locator(pop + '[name=packet]')
      .last()
      .inputValue()
  );
  assert.equal(task.targets.length, 1);
  assert.equal(task.targets[0].baseId, source.id);
  assert.equal(task.targets[0].lang, en);
  await form(p, 'cancel');
  await form(p, 'cancel');
  await click('review-translations');
  assert.equal(await p.locator('#writing-area').getAttribute('data-view'), 'review');
  assert.match(await p.locator('#writing-stage').innerText(), /Evacuate immediately/);
  await view(p, 'localization');
  await p.setViewportSize({ width: 390, height: 844 });
  await click('local-edit', 'duplicate');
  await snapshot(p, 'mobile-pair');
  await form(p, 'cancel');
  await snapshot(p, 'mobile-list');
  assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await reload(p);
  await activate(p, 'writing');
  assert.equal((await book(p)).alignments.at(-1).note, '标点变化，英文仍适用');
  console.log(
    'PASS language activation, exact memory, draft recovery, source comparison, carry, selected AI translation and queue on two widths'
  );
});

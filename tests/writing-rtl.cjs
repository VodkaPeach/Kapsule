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
  official
} = require('./support/writing-browser.cjs');
const { p: example, by, decide, en } = require('./writing-locales.cjs');
const G = window.GW,
  project = structuredClone(example);
project.writing = G.change(project, (t) => {
  G.locale(t, { id: 'ar', name: '阿拉伯语', direction: 'rtl', size: 23, font: 'serif' });
  t.entry({ id: 'radio', title: '返航提醒', speaker: '老潜水员', folder: '第一章' });
  const r = t.revise('radio', '上去吧，氧气不够了。');
  decide(t, r, []);
  t.revise('radio', 'ارجع إلى سطح الماء الآن.', { lang: 'ar' });
  t.entry({ id: 'crate', title: '获得物品' });
  G.variable(t, {
    id: 'qty',
    entryId: 'crate',
    type: 'stock',
    name: '数量',
    field: 'count',
    timing: 'runtime',
    example: '2'
  });
  const src = t.revise('crate', '获得氧气瓶 × {数量}');
  decide(t, src, []);
});
browserTest(async (p) => {
  p.setDefaultTimeout(5500);
  const click = (k, id) => action(p, k, id),
    el = (k) => field(p, k),
    save = () => form(p, 'submit');
  const panel = p.locator('#writing-right'),
    sample = panel.locator('[data-rendered]').first();
  await upload(p, project);
  await form(p, 'trust');
  await p.getByText(/已打开工程文件/).waitFor();
  await activate(p, 'writing');
  await view(p, 'localization');
  await click('locale-preview', 'radio');
  await sample.waitFor();
  assert.match(await panel.innerText(), /预览回退原文/);
  assert.equal(await sample.innerText(), '上去吧，氧气不够了。');
  await p.selectOption('[name=localLanguage]', 'ar');
  await click('locale-preview', 'radio');
  assert.equal(await sample.evaluate((e) => getComputedStyle(e).direction), 'rtl');
  assert.equal(await sample.evaluate((e) => getComputedStyle(e).fontSize), '23px');
  await snapshot(p, 'rtl');
  await click('translation-filter');
  await el('speaker').selectOption('老潜水员');
  await el('folder').selectOption('第一章');
  await save();
  assert.equal(await p.locator('[data-gw=local-row]').count(), 1);
  await click('locale-clear');
  await p.selectOption('[name=localLanguage]', en);
  await click('local-row', 'crate');
  await click('language-form', 'qty');
  await el('alias').fill('count');
  await el('grammar').selectOption('plural');
  assert.match(await p.locator(pop + '[data-grammar-hint]').innerText(), /count\|plural\|one:/);
  await save();
  await click('local-edit', 'crate');
  await el('target').fill('Obtained {count} {count|plural|one:tank|other:tanks}.');
  await save();
  await click('locale-preview', 'crate');
  assert.equal(await sample.innerText(), 'Obtained 2 tanks.');
  await p.evaluate(() => (document.documentElement.dataset.theme = 'dark'));
  await snapshot(p, 'plural');
  await click('local-row', 'alert');
  await click('add-pair');
  await el('by').fill(by);
  await el('note').fill('简单直接');
  await save();
  assert.equal((await book(p)).bilingual.length, 1);
  await click('use-original', 'alert-use');
  await el('by').fill(by);
  await el('note').fill('试验例外');
  await save();
  assert.equal((await book(p)).revisions.at(-1).state, 'pending');
  assert.equal((await official(p, 'alert', en)).text, 'Evacuate now.');
  await click('cancel-original', 'alert-use');
  await el('by').fill(by);
  await el('note').fill('不能保留');
  await save();
  assert((await book(p)).originalUses.at(-1).revoke);
  console.log(
    'PASS labeled source fallback, real RTL font and layout preview, filters, plural form, bilingual examples and explicit exceptions'
  );
});

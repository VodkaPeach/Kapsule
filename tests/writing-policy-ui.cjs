'use strict';
const {
  browserTest,
  assert,
  action,
  form,
  field,
  book,
  view,
  upload,
  snapshot,
  activate,
  fromJson,
  official,
  reload
} = require('./support/writing-browser.cjs');
const { p: project } = require('./writing-standards.cjs');
const G = window.GW;
const w = G.index(project.writing);
browserTest(async (p) => {
  p.setDefaultTimeout(4300);
  const click = (k, id) => action(p, k, id),
    el = (k) => field(p, k),
    save = () => form(p, 'submit');
  await upload(p, project);
  await form(p, 'trust');
  await p.getByText(/已打开工程文件/).waitFor();
  await activate(p, 'writing');
  await view(p, 'standards');
  await click('standard', 'station');
  await click('rule-tab', 'impact');
  const item = w.formal('maybe');
  await p.locator('[name=impact-row][value="' + item.id + '"]').check();
  await click('term-edit');
  await el('by').fill('叶');
  await snapshot(p, 'rename');
  await save();
  assert.equal((await book(p)).revisions.at(-1).state, 'pending');
  assert.equal((await official(p, 'maybe')).text, item.text);
  const n = await book(p);
  await p.click('#btn-undo');
  assert.equal((await book(p)).revisions.length, n.revisions.length - 1);
  await p.click('#btn-redo');
  assert.equal((await book(p)).revisions.length, n.revisions.length);
  await click('rule-tab', 'library');
  await click('standard', 'term');
  await click('waiver', 'term');
  await el('entryId').selectOption('bad');
  await el('by').fill('沈');
  await el('note').fill('引文中有意用错词。');
  await save();
  assert.equal((await book(p)).waivers.at(-1).note, '引文中有意用错词。');
  await view(p, 'library');
  await click('row', 'history');
  await click('detail', 'history');
  assert.match(await p.locator('#writing-right').innerHTML(), /当时的审核依据/);
  await click('detail', 'context');
  await click('choose-example');
  await el('by').fill('罗');
  await el('reason').fill('保留时代用语');
  await save();
  assert.equal((await book(p)).standards.at(-1).kind, 'example');
  const doc = {
    type: 'kapsule-workspace',
    version: 1,
    workspace: 'writing',
    materials: [
      {
        id: 'standards/dialogue',
        kind: 'standards',
        value: { id: 'dialogue', kind: 'voice', name: '新角色', traits: '反应平静' }
      }
    ]
  };
  await fromJson(p, doc);
  await view(p, 'standards');
  await click('rule-tab', 'offers');
  const offer = (await book(p)).standardOffers.at(-1);
  assert.equal(offer.state, 'pending');
  await click('adopt', offer.id);
  await el('by').fill('罗');
  await el('note').fill('确认资料完整');
  await save();
  assert.equal((await book(p)).standards.at(-1).id, 'dialogue');
  await reload(p);
  await activate(p, 'writing');
  assert.equal((await book(p)).standardOffers.at(-1).state, 'adopted');
  console.log(
    'PASS term replacement undo, waiver, historical basis, opt-in examples, external review and reload'
  );
});

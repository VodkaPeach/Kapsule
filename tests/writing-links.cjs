'use strict';
const {
  browserTest,
  assert,
  activate,
  action,
  book,
  confirm,
  download,
  field,
  form,
  fromJson,
  official,
  pop,
  reload,
  sel,
  snapshot,
  upload,
  view
} = require('./support/writing-browser.cjs');
browserTest(async (p) => {
  const click = (key, id, scope) => action(p, key, id, scope);
  await fromJson(p, require('../docs/ai/examples/minimal.graph.json'));
  await p.locator('.capsule-node').first().click();
  await p.click('#to-writing');
  await click('new');
  assert.equal(await field(p, 'text').inputValue(), '');
  assert(await field(p, 'refs').isChecked());
  await field(p, 'title').fill('低氧');
  await field(p, 'text').fill('氧气不足');
  await field(p, 'place').fill('探索 HUD');
  await form(p, 'send');
  const w = await book(p),
    v = w.revisions[0],
    e = w.entries[0],
    u = w.usages[0];
  assert.equal(v.state, 'pending');
  assert.equal(e.refs.length, 1);
  await click('approve');
  await field(p, 'positions').check();
  await confirm(p);
  await activate(p, 'graph');
  await p.locator('.capsule-node').first().click();
  await p.fill('#cap-title', '氧气瓶_测试编号');
  await p.locator('#cap-title').blur();
  assert.equal((await official(p, e.id)).text, '氧气不足');
  await p.click('#cap-references');
  await p.locator('[data-references-in=writing] [data-visit]').filter({ hasText: 'V1' }).click();
  assert(await p.isVisible('#writing-area'));
  assert.match(await p.innerText('#writing-stage'), /当前正式稿/);
  assert.equal((await book(p)).decisions.length, 1);
  await p.click('#ia-back');
  await p.waitForSelector('#graph-area');
  await activate(p, 'writing');
  const prior = await book(p);
  const packet = {
    type: 'kapsule-workspace',
    workspace: 'writing',
    version: 1,
    source: 'partner',
    texts: [{ id: v.id, text: '外部修订', entryId: e.id, source: 'human', approved: true }]
  };
  await fromJson(p, packet);
  assert.equal((await book(p)).revisions.length, 2);
  await p.click('#btn-undo');
  assert.deepEqual(await book(p), prior);
  await p.click('#btn-redo');
  const approved = await official(p, e.id);
  assert.equal(approved.id, v.id);
  const copy = await download(p);
  copy.writing.revisions[0].text = '换了文字，保留原批准';
  await upload(p, copy);
  await form(p, 'merge');
  await p.locator('#exchange [data-io=apply]').click();
  await p.locator('#exchange').waitFor({ state: 'hidden' });
  const result = await book(p);
  assert.equal(result.decisions.length, 1);
  assert.equal(result.revisions.at(-1).state, 'pending');
  assert.equal(result.revisions.at(-1).text, copy.writing.revisions[0].text);
  assert.equal((await official(p, e.id)).text, '氧气不足');
  await fromJson(p, packet, false);
  assert(await p.locator('#exchange [data-io=apply]').isDisabled());
  await p.keyboard.press('Escape');
  await view(p, 'usage');
  await click('edit-usage', u.id);
  await field(p, 'condition').fill('剧情中无法撤离');
  await form(p, 'submit');
  assert.match(await p.innerText('#writing-stage'), /使用位置待确认/);
  console.log('PASS capsule linkage, navigation view only, undo/redo, external file and re-check');
});

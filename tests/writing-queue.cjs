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
  activate
} = require('./support/writing-browser.cjs');
const { sample } = require('./writing-batch.cjs');
browserTest(async (p) => {
  const click = (key, id) => action(p, key, id);
  await fromJson(p, sample(300));
  assert.equal((await book(p)).decisions.length, 0);
  await click('lock-queue');
  await p.keyboard.press('j');
  assert.match(await p.innerText('#writing-actions'), /2 \/ 300/);
  await p.keyboard.press('Space');
  assert.equal((await book(p)).decisions.length, 0);
  await click('toggle-list');
  await click('mark', 'v0');
  await click('pick-reviewed');
  assert.match(await p.innerText('#writing-actions'), /已勾选 2/);
  await snapshot(p, 'list');
  await click('page', '1');
  await click('one-review', 'v86');
  await fromJson(p, sample(23, 300));
  assert.match(await p.innerText('#writing-actions'), /87 \/ 300/);
  assert.match(await p.innerText('#writing-stage'), /另有 23 份新稿/);
  await reload(p);
  await activate(p, 'writing');
  assert.match(await p.innerText('#writing-actions'), /87 \/ 300/);
  await click('toggle-list');
  assert.doesNotMatch(await p.innerText('#writing-actions'), /已勾选 [1-9]/);
  if (await p.locator('[data-gw=page][data-key="-1"]:enabled').count()) await click('page', '-1');
  await click('mark', 'v0');
  await click('mark', 'v1');
  await click('pick-reviewed');
  await fromJson(p, {
    ...sample(0),
    texts: [{ id: 'v0b', entryId: 'oxygen-0', text: '本地改稿', source: 'ai' }]
  });
  await click('bulk-review');
  await form(p, 'batch-choice', 'approve');
  assert.match(await p.innerText('.gw-dialog[open]'), /已变化/);
  await snapshot(p, 'batch');
  await field(p, 'by').fill('沈清');
  await form(p, 'submit');
  assert.equal((await book(p)).decisions.length, 1);
  assert.equal((await book(p)).decisions[0].revisionId, 'v1');
  await p.keyboard.press('Escape');
  assert.equal((await book(p)).revisions.length, 324);
  console.log(
    'PASS 300 queue, 87th resume, 23 late arrivals, volatile selected versions and stale exclusion'
  );
});

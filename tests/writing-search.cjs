'use strict';
const { browserTest, assert, fromJson, book, activate } = require('./support/writing-browser.cjs');
const { sample } = require('./writing-batch.cjs');
browserTest(async (p) => {
  const d = sample(1);
  delete d.entries[0].title;
  d.entries[0].reference = '私人笔记不会索引';
  d.texts[0].text = '沉没前的最后一封来信。';
  await fromJson(p, d);
  await activate(p, 'graph');
  const before = await book(p);
  await p.click('#ia-search');
  const search = async (q) => {
    await p.fill('#ia-query', q);
    await p.waitForSelector('#ia-count[data-complete=true]');
    return Number(await p.getAttribute('#ia-count', 'data-total'));
  };
  assert.equal(await search('沉没前的最后一封来信'), 0);
  assert.equal(await search('探索 0'), 1);
  assert.doesNotMatch(await p.innerText('#ia-results'), /沉没前/);
  await p.check('#ia-full');
  assert.equal(await search('私人笔记不会索引'), 0);
  assert.equal(await search('沉没前的最后一封来信'), 1);
  await p.click('#ia-results [data-hit][data-kind=revisions]');
  await p.locator('#writing-stage .gw-paper').waitFor();
  assert.match(await p.innerText('#writing-stage'), /沉没前/);
  assert.deepEqual(await book(p), before);
  assert.equal(await p.locator('#writing-stage [data-gw=mark][aria-pressed=true]').count(), 0);
  console.log(
    'PASS opt-in project body search, no private references, navigate without approval or checking'
  );
});

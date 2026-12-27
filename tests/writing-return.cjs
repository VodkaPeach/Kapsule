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
  view
} = require('./support/writing-browser.cjs');
const { sample } = require('./writing-batch.cjs');
browserTest(async (p) => {
  p.setDefaultTimeout(4000);
  const click = (k, id) => action(p, k, id);
  await fromJson(p, sample(5));
  await click('toggle-list');
  for (const k of ['v0', 'v1']) await click('mark', k);
  await click('pick-reviewed');
  await click('bulk-review');
  await form(p, 'batch-choice', 'return');
  await field(p, 'note').fill('减少形容词');
  await field(p, 'examples').fill('播报使用简短指令。');
  await field(p, 'extra-0').fill('指出舱门位置');
  await field(p, 'span-0').fill('错误原文');
  await field(p, 'by').fill('林夏');
  await form(p, 'submit');
  assert.match(await p.innerText('.gw-dialog[open]'), /标注/);
  await field(p, 'span-0').fill('氧气不足');
  await form(p, 'submit');
  const w = await book(p);
  assert.equal(w.decisions.length, 2);
  await click('batch-view');
  await form(p, 'revise-batch', w.batches[0].id);
  assert.equal(await field(p, 'type').inputValue(), 'revision');
  await form(p, 'submit');
  const request = JSON.parse(await field(p, 'packet').inputValue());
  assert.equal(request.targets.length, 2);
  assert.match(request.targets[0].instructions[0], /指出舱门位置/);
  assert.doesNotMatch(request.targets[1].instructions[0], /指出舱门位置/);
  await form(p, 'submit');
  await fromJson(p, {
    ...request.reply,
    texts: request.targets.map((r, i) => ({
      entryId: r.entryId,
      id: 'ret-' + i,
      text: '前往气闸 ' + i + '。'
    }))
  });
  await click('one-review', 'ret-0');
  assert.match(await p.innerText('#writing-stage'), /原稿返修要求/);
  const again = await book(p);
  assert.equal(again.decisions.length, 2);
  assert.equal(again.revisions.length, 7);
  assert.equal(again.revisions.at(-1).baseId, 'v1');
  await p.setViewportSize({ width: 385, height: 812 });
  await p.evaluate(() => document.querySelector('.topbar .brand')?.style.setProperty('visibility', 'hidden'));
  await snapshot(p, 'return');
  await p.keyboard.press('Control+Enter');
  assert.equal((await book(p)).decisions.length, 2);
  await p.keyboard.press('Escape');
  await click('toggle-list');
  await snapshot(p, 'mobile-queue');
  assert.ok(await p.locator('#writing-stage').evaluate((el) => el.scrollWidth <= el.clientWidth + 2));
  console.log('PASS annotated batch return, local task, pending resubmission and phone reading');
});

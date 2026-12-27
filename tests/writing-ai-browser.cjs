'use strict';
const {
  browserTest,
  assert,
  action,
  form,
  field,
  book,
  snapshot,
  fromJson,
  view,
  download,
  upload,
  activate
} = require('./support/writing-browser.cjs');
const fs = require('node:fs/promises');
browserTest(async (p) => {
  const click = (key, id, scope) => action(p, key, id, scope);
  await fromJson(p, require('../docs/ai/examples/full.writing.json'));
  await click('ai-task');
  await field(p, 'type').selectOption('inspect');
  await field(p, 'goal').fill('仅报告问题，不改写');
  await form(p, 'submit');
  const preview = JSON.parse(await field(p, 'packet').inputValue());
  assert.deepEqual(preview.fields, ['feedback']);
  const wait = p.waitForEvent('download');
  await form(p, 'submit');
  const data = JSON.parse(await fs.readFile(await (await wait).path(), 'utf8'));
  assert.deepEqual(data, preview);
  const reply = {
    ...data.reply,
    feedback: [{ id: 'r', entryId: 'oxygen', message: '语气不清楚', quote: '尽快' }],
    texts: [{ id: 'intruder', entryId: 'oxygen', text: '不应回写正文' }]
  };
  await fromJson(p, reply, false);
  assert.match(await p.innerText('#exchange'), /超出本机任务/);
  await snapshot(p, 'ai');
  await p.click('#exchange [data-io=apply]');
  await p.locator('#exchange').waitFor({ state: 'hidden' });
  const result = await book(p);
  assert.equal(result.revisions.length, 1);
  assert.equal(result.batches.at(-1).feedback[0].message, '语气不清楚');
  await view(p, 'review');
  assert.match(await p.innerText('#writing-stage'), /语气不清楚/);
  await click('ai-history');
  p.once('dialog', (d) => d.accept());
  await form(p, 'revoke', data.taskId);
  await p.keyboard.press('Escape');
  await fromJson(p, reply, false);
  assert.match(await p.innerText('#exchange .io-report'), /本机/);
  await p.keyboard.press('Escape');
  const file = await download(p);
  assert.equal(JSON.stringify(file).includes('"rights"'), false);
  console.log('PASS AI task preview, download, report-only scope, revocation, local-only authorizations');
});

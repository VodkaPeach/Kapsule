'use strict';
const {
  browserTest,
  assert,
  action,
  form,
  field,
  book,
  snapshot,
  reload,
  fromJson,
  view,
  confirm,
  official,
  activate,
  download
} = require('./support/writing-browser.cjs');
const fs = require('node:fs/promises');
browserTest(async (p) => {
  p.setDefaultTimeout(5300);
  const tool = async (k) => {
    await p.click('#ia-project');
    await p.click('[data-tool=' + k + ']');
  };
  const task = (k) => p.click('[data-task-action=' + k + ']');
  const entry = (id) => p.locator('[data-task="writing-' + id + '"]');
  const file = async (fn) => {
    const [file] = await Promise.all([p.waitForEvent('download'), fn()]);
    return JSON.parse(await fs.readFile(await file.path(), 'utf8'));
  };
  const fixture = structuredClone(require('../docs/ai/examples/full.writing.json'));
  fixture.entries.push({ id: 'pickup', title: '拾取提示' });
  await fromJson(p, fixture);
  await view(p, 'review');
  await action(p, 'approve');
  await confirm(p);
  const before = await official(p, 'oxygen');
  assert.equal(before.id, 'oxygen-v1');
  await view(p, 'library');
  await p.check('[name=select-entry][value=oxygen]');
  await tool('exchange');
  assert.equal(await p.inputValue('#ia-transfer-area'), 'writing');
  assert.equal(await p.locator('#ia-transfer-scope [value=selection]').count(), 1);
  await p.selectOption('#ia-transfer-scope', 'selection');
  await p.click('[data-run=workspace-export]');
  const selected = JSON.parse(await p.inputValue('#exchange textarea[readonly]'));
  assert.deepEqual(
    selected.entries.map((r) => r.id),
    ['oxygen']
  );
  await p.click('#exchange [data-io=close]');
  await tool('tasks');
  await task('new');
  await field(p, 'name').fill('压缩低氧告警');
  await form(p, 'submit');
  const send = await file(() => form(p, 'submit'));
  assert.equal(send.targets[0].entryId, 'oxygen');
  const id = send.taskId;
  await reload(p);
  await activate(p, 'graph');
  await tool('tasks');
  await entry(id).click();
  await p.waitForSelector('#ia-task-detail [data-task-action=receive]');
  const detail = () => p.innerText('#ia-task-detail');
  assert.match(await detail(), /人工审核/);
  assert.match(await detail(), /下载任务/);
  assert.deepEqual(await file(() => task('file')), send);
  await p.locator('#ia-task-detail details summary').first().click();
  assert.match(await detail(), /低氧告警.*oxygen-v1/);
  await p.evaluate(() => document.querySelector('.topbar .brand')?.style.setProperty('visibility', 'hidden'));
  await snapshot(p, 'rights');
  await task('receive');
  const submit = async (d) => {
    await p.fill('#io-input', JSON.stringify(d));
    await p.click('#exchange [data-io=check]');
  };
  await submit(fixture);
  assert.match(await p.innerText('#exchange .io-report'), /本机/);
  const reply = {
    ...send.reply,
    texts: [
      { id: 'oxygen-v1', entryId: 'oxygen', text: '氧气不足，立即撤离。', approved: true },
      { id: 'stolen', entryId: 'pickup', text: '不在本次授权内' }
    ]
  };
  await submit(reply);
  assert.match(await p.innerText('#exchange'), /超出本机任务/);
  await p.click('#exchange [data-io=apply]');
  await p.locator('#exchange').waitFor({ state: 'hidden' });
  const after = await book(p);
  assert.equal(after.revisions.length, 2);
  const next = after.revisions.at(-1);
  assert.notEqual(next.id, 'oxygen-v1');
  assert(next.ai);
  assert.equal((await official(p, 'oxygen')).id, before.id);
  await reload(p);
  await tool('tasks');
  await entry(id).click();
  await p.locator('[data-task-locate]').waitFor();
  assert.match(await detail(), /部分接收/);
  assert.doesNotMatch(await detail(), /已采纳|已批准/);
  assert.equal(await p.locator('[data-task-locate]').count(), 1);
  await p.setViewportSize({ width: 390, height: 844 });
  await p.locator('[data-task-locate]').scrollIntoViewIfNeeded();
  await snapshot(p, 'receipt');
  await p.click('[data-task-locate]');
  assert.match(await p.innerText('#writing-stage'), /氧气不足，立即撤离。/);
  await p.setViewportSize({ width: 1440, height: 900 });
  await snapshot(p, 'located');
  // A single local grant can receive another batch. Previously received revisions stay locatable.
  await tool('tasks');
  await entry(id).click();
  await task('receive');
  await submit({ ...reply, texts: [{ id: 'oxygen-v3', entryId: 'oxygen', text: '氧气不足，尽快上浮。' }] });
  await p.click('#exchange [data-io=apply]');
  await p.locator('#exchange').waitFor({ state: 'hidden' });
  assert.equal((await official(p, 'oxygen')).id, before.id);
  await tool('tasks');
  await entry(id).click();
  await p.waitForSelector('[data-task-action=stop]');
  assert.equal(await p.locator('[data-task-locate]').count(), 2);
  p.once('dialog', (d) => d.accept());
  await task('stop');
  await p.locator('[data-task-action=stop]').waitFor({ state: 'detached' });
  await p.locator('[data-task-locate]').first().click();
  assert.match(await p.innerText('#writing-stage'), /氧气不足，立即撤离。/);
  await fromJson(p, reply, false);
  assert.match(await p.innerText('#exchange .io-report'), /本机/);
  await p.keyboard.press('Escape');
  await action(p, 'ai-task');
  await field(p, 'name').fill('收回授权');
  await form(p, 'submit');
  const other = await file(() => form(p, 'submit'));
  await tool('tasks');
  await entry(other.taskId).click();
  p.once('dialog', (d) => d.accept());
  await task('reject');
  await entry(other.taskId).getByText('已拒绝').waitFor();
  // Removing the history record must leave authorizations revoked.
  p.once('dialog', (d) => d.accept());
  await task('delete');
  await entry(other.taskId).waitFor({ state: 'detached' });
  await p.click('#ia-close');
  await fromJson(p, { ...reply, taskId: other.taskId }, false);
  assert.match(await p.innerText('#exchange .io-report'), /本机/);
  await p.keyboard.press('Escape');
  await activate(p, 'graph');
  await tool('exchange');
  await p.selectOption('#ia-transfer-area', 'writing');
  await snapshot(p, 'transfer');
  await p.click('[data-output=writing]');
  assert(await p.locator('[data-gw=pack][data-key=release]').isDisabled());
  assert(!JSON.stringify(await download(p)).includes('"rights"'));
  console.log('PASS 工程面板文案选区、原任务回传、越权排除、定位改稿、拒绝、交付与人工审批隔离');
});

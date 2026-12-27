'use strict';
const {
  browserTest,
  assert,
  action,
  field,
  form,
  book,
  fromJson,
  ready,
  download
} = require('./support/writing-browser.cjs');
browserTest(async (p) => {
  p.setDefaultTimeout(6200);
  await fromJson(p, require('../docs/ai/examples/full.writing.json'));
  const original = await book(p);
  const task = async (name) => {
    await action(p, 'ai-task');
    await field(p, 'name').fill(name);
    await form(p, 'submit');
    return JSON.parse(await field(p, 'packet').inputValue());
  };
  const issue = async (name) => {
    const data = await task(name);
    await Promise.all([p.waitForEvent('download'), form(p, 'submit')]);
    return { ...data.reply, texts: [{ id: 'return', entryId: 'oxygen', text: '立即上浮！' }] };
  };
  const show = async (q, id) => {
    await q.click('#ia-project');
    await q.click('[data-tool=tasks]');
    await q.click('[data-task="writing-' + id + '"]');
    await q.waitForSelector('#ia-task-detail [data-task-action=file]');
  };
  const response = await issue('氧气广播');
  await fromJson(p, response, false);
  await p.waitForSelector('#exchange [data-io=apply]:enabled');
  const q = await p.context().newPage();
  q.setDefaultTimeout(6000);
  await q.goto(p.url());
  await ready(q);
  await show(q, response.taskId);
  assert.match(await q.innerText('#ia-task-detail'), /待核对/);
  q.once('dialog', (d) => d.accept());
  await q.click('[data-task-action=cancel]');
  await q.locator('#ia-task-list').getByText('已取消', { exact: true }).waitFor();
  await p.click('#exchange [data-io=apply]');
  await p.locator('#exchange .io-report').getByText(/本机/).waitFor();
  assert.deepEqual(await book(p), original);
  await p.click('#exchange [data-io=close]');
  await q.close();
  const next = await issue('仅保留任务原文');
  await p.evaluate(() => localStorage.removeItem('kapsule.writing.grants.' + WorkspaceIO.currentProject()));
  await show(p, next.taskId);
  assert.match(await p.innerText('#ia-task-detail'), /已取消/);
  assert.equal(await p.locator('[data-task-action=receive]').count(), 0);
  await p.click('#ia-close');
  await fromJson(p, next, false);
  assert.match(await p.innerText('#exchange .io-report'), /本机/);
  await p.click('#exchange [data-io=close]');
  await p.evaluate(() => {
    const save = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, ...args) {
      if (key.startsWith('kapsule.writing.grants.')) throw new Error('配额不足');
      return save.call(this, key, ...args);
    };
    window.restoreStorage = () => {
      Storage.prototype.setItem = save;
    };
  });
  const failed = await task('授权未写入');
  await form(p, 'submit');
  assert.match(await p.innerText('.gw-dialog[open]:not([inert]) .gw-error'), /任务授权未保存/);
  assert(!(await p.evaluate((id) => GW.lookupGrant(WorkspaceIO.currentProject(), id), failed.taskId)));
  await form(p, 'cancel');
  await p.locator('.gw-dialog[open]:not([inert]) [name=goal]').waitFor();
  await form(p, 'cancel');
  await p.evaluate(() => {
    window.restoreStorage();
    const open = IDBFactory.prototype.open;
    IDBFactory.prototype.open = function (name, ...args) {
      if (name === 'KapsuleTaskJournal') throw Error('任务记录不可用');
      return open.call(this, name, ...args);
    };
  });
  const fallback = await issue('本页临时记录');
  await show(p, fallback.taskId);
  assert.match(await p.innerText('#ia-task-message'), /部分本机记录不可用/);
  await p.click('[data-task-action=receive]');
  await p.fill('#io-input', JSON.stringify(fallback));
  await p.click('#exchange [data-io=check]');
  await p.click('#exchange [data-io=apply]:enabled');
  await p.waitForSelector('#exchange', { state: 'hidden' });
  assert.equal((await book(p)).revisions.length, 2);
  assert.equal((await book(p)).decisions.length, 0);
  await show(p, fallback.taskId);
  assert.match(await p.innerText('#ia-task-detail'), /已接收/);
  await p.click('#ia-close');
  const exported = await download(p);
  assert(!JSON.stringify(exported).includes('"rights"'));
  await assert.rejects(
    p.evaluate(() => K.taskJournal.forget(WorkspaceIO.currentProject())),
    /任务记录不可用/
  );
  assert(!(await p.evaluate((id) => GW.lookupGrant(WorkspaceIO.currentProject(), id), fallback.taskId)));
  console.log('PASS 跨窗口撤回、只读原文无权授权、本机额度不足、任务库临时副本和工程清理');
});

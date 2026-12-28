'use strict';
const { open, suite, assert, upload, reload, download } = require('./support/behavior.cjs');
const { mixed } = require('./support/workbench.cjs');
const { activate } = require('./foundation.cjs');
const fs = require('node:fs/promises');
suite(async (browser) => {
  const { p, done, cmd, top } = await open(browser);
  await upload(p, mixed());
  await p.getByText(/已打开工程文件/).waitFor();
  const tasks = async () => {
    await p.click('#ia-project');
    await p.click('[data-tool=tasks]');
    await p.waitForSelector('#ia-tasks');
  };
  const entry = (title) => p.locator('#ia-task-list [data-task]').filter({ hasText: title }).first();
  const button = (key) => p.click('[data-task-action=' + key + ']');
  const io = (k) => p.click('#exchange [data-io=' + k + ']');
  const close = () => p.click('#ia-close');
  const file = async (selector) => {
    const d = p.waitForEvent('download');
    await p.click(selector);
    return fs.readFile(await (await d).path(), 'utf8');
  };
  await activate(p, 'level');
  await p.evaluate(() => {
    editor.select([editor.sc.all.find((o) => o.name === '货舱').id], true);
    editor.render();
  });
  await p.click('#ld-right [data-ld=levelTask]');
  const create = async (goal) => {
    await p.fill('dialog[open] [name=goal]', goal);
    return file('dialog[open] [data-ld=file]');
  };
  const first = await create('货舱留出通路 A');
  const second = await create('货舱留出通路 B');
  const { data, source } = JSON.parse(first.split('本次任务数据').at(-1));
  const boxes = data.objects.filter((o) => o.capsuleId === data.items.find((i) => i.title === '货箱').id);
  await p.keyboard.press('Escape');
  await reload(p);
  await tasks();
  await entry('通路 A').click();
  await p.waitForSelector('#ia-task-detail [data-task-action=receive]');
  assert.match(await p.innerText('#ia-task-detail'), /共享胶囊/);
  assert.equal(await file('[data-task-action=file]'), first);
  await entry('通路 B').click();
  assert.equal(await file('[data-task-action=file]'), second);
  p.once('dialog', (d) => d.accept());
  await button('cancel');
  await entry('通路 B').getByText('已取消', { exact: true }).first().waitFor();
  await entry('通路 A').click();
  await button('receive');
  const proposal = {
    type: data.type,
    version: 1,
    workspace: 'level',
    scope: 'areas',
    mode: 'delta',
    source,
    objects: boxes.slice(0, 2).map((o, i) => ({ id: o.id, angle: 27 + i }))
  };
  const submit = async (d) => {
    await p.fill('#io-input', JSON.stringify(d));
    await io('check');
  };
  // Neither switching tabs nor the writing-specific preview may drop a task guard.
  const before = await p.evaluate(() => K.projectView.get());
  await io('export');
  await io('import');
  await submit(require('../docs/ai/examples/full.writing.json'));
  assert.match(await p.innerText('#exchange [role=alert]'), /关卡设计任务/);
  assert.equal(await p.locator('#exchange [data-io=apply]').count(), 0);
  assert.deepEqual(await p.evaluate(() => K.projectView.get()), before);
  await submit({ ...proposal, source: 'wrong-project' });
  assert.match(await p.innerText('#exchange'), /回传来源不符/);
  if (await p.isVisible('[data-io=edit]')) await io('edit');
  await submit(proposal);
  await p.click('[data-review-view=list]');
  await p.locator('[name=includeEntry]').last().uncheck();
  await p.click('[data-io=apply]:enabled');
  await p.waitForSelector('#exchange', { state: 'hidden' });
  await reload(p);
  await tasks();
  await entry('通路 A').click();
  await p.waitForSelector('[data-task-locate]');
  assert.match(await p.innerText('#ia-task-detail'), /部分采纳/);
  assert.equal(await p.locator('[data-task-locate]').count(), 1);
  await p.click('[data-task-locate]');
  const selected = await p.evaluate(() => [...editor.ui.selected]);
  assert.equal(selected.length, 1);
  const actual = await p.evaluate(
    (ids) => K.projectView.get().levelDesign.objects.filter((o) => ids.includes(o.id)),
    boxes.map((o) => o.id)
  );
  const moved = actual.filter((r) => [27, 28].includes(r.angle));
  assert.equal(moved.length, 1);
  assert.equal(moved[0].id, selected[0]);
  await activate(p, 'behavior');
  await top('task');
  await p.fill('dialog[open] [name=goal]', '核对巡游行为描述');
  await cmd('prepare', null, '.sb-dialog[open]');
  const text = await p.inputValue('.sb-task-preview textarea');
  await cmd('keep', null, '.sb-dialog[open]');
  await p.keyboard.press('Escape');
  await reload(p);
  await tasks();
  await entry('核对巡游').click();
  assert.equal(await file('[data-task-action=file]'), text);
  await button('receive');
  await p.waitForSelector('#io-input');
  assert.match(await p.innerText('#exchange'), /按原任务核对回传/);
  await io('close');
  await tasks();
  await entry('核对巡游').click();
  p.once('dialog', (d) => d.accept());
  await button('reject');
  await entry('核对巡游').getByText('已拒绝', { exact: true }).first().waitFor();
  await close();
  await p.click('#ia-project');
  await p.click('[data-tool=timeline]');
  await p.selectOption('#ia-time-type', 'task');
  await p.locator('#ia-records [data-record]').filter({ hasText: '通路 A' }).click();
  assert.match(await p.innerText('#ia-record'), /部分采纳/);
  await p.click('[data-history=task]');
  await p.waitForSelector('#ia-task-detail [data-task-locate]');
  assert.match(await p.innerText('#ia-task-detail'), /通路 A/);
  await close();
  const exported = await download(p);
  assert(!/货舱留出通路|核对巡游行为描述/.test(JSON.stringify(exported)));
  await upload(p, exported);
  await p.getByText(/已打开工程文件/).waitFor();
  await tasks();
  await p.getByText('还没有 AI 任务', { exact: true }).waitFor();
  await close();
  console.log('PASS 多任务重开、重复下载、按原范围回传、部分采纳与定位、拒绝和取消、时间线和跨工程隔离');
  await done();
});

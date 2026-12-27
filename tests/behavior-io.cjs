const { open, suite, assert } = require('./support/behavior.cjs');
const fs = require('node:fs/promises');
suite(async (browser) => {
  const { p, cmd, top, apply, behavior, state, status, input, fill, sample, reloadHere, done } =
    await open(browser);
  const io = (k) => p.locator('#exchange [data-io=' + k + ']');
  const task = (k) => cmd(k, null, '.sb-dialog[open]');
  const record = () => p.evaluate(() => SB.records(sb.host.project())[0]);
  const provide = async (file) => {
    await p.fill('#io-input', JSON.stringify(file));
    await io('check').click();
  };
  await sample();
  const design = await behavior(),
    first = design.states[0],
    other = design.states[2];
  await p.click('#btn-workspace');
  const exported = () => p.locator('#exchange textarea[readonly]').inputValue().then(JSON.parse);
  assert.equal(await p.inputValue('#exchange [name=scope]'), 'selection');
  assert.equal((await exported()).states.length, 1);
  await p.selectOption('#exchange [name=scope]', 'all');
  const full = await exported();
  assert.equal(full.workspace, 'behavior');
  assert.equal(full.states.length, 5);
  const file = p.waitForEvent('download');
  await io('download').click();
  const saved = await file;
  assert.match(saved.suggestedFilename(), /\.behavior\.json$/);
  assert.deepEqual(JSON.parse(await fs.readFile(await saved.path(), 'utf8')), full);
  await p.selectOption('#exchange [name=scope]', 'selection');
  assert.equal((await exported()).states.length, 1);
  await p.selectOption('#exchange [name=scope]', 'machines');
  assert.equal((await exported()).transitions.length, 6);
  await p.selectOption('#exchange [name=scope]', 'behaviorInputs');
  await p.locator('#exchange [name=ids]').first().check();
  assert.equal((await exported()).behaviorInputs.length, 1);
  await io('import').click();
  await provide(full);
  await io('done').waitFor();
  await io('close').click();
  assert.deepEqual(await behavior(), design);
  console.log('PASS .behavior.json download, full and local selection, chart and input scopes, repeat preview');
  await p.locator('#sb-right summary').filter({ hasText: '显示与引用' }).click();
  await fill('notes', '私人备注，不应写入任务');
  await top('task');
  await input('goal', '.sb-dialog').fill('只修改巡逻说明');
  await p.locator('.sb-dialog summary').click();
  await p.locator('.sb-dialog [name=category][data-key=rules]').uncheck();
  await p.locator('.sb-dialog [name=allowed][data-key=name]').uncheck();
  await task('prepare');
  const text = await p.locator('.sb-task-preview textarea').inputValue();
  assert(!text.includes('私人备注'));
  assert(text.includes(first.id));
  await task('keep');
  const a = await record();
  assert.deepEqual(a.rights.find((r) => r.k === 'states').fields, ['description']);
  assert(!JSON.stringify(a).includes('私人备注'));
  assert(!JSON.stringify(a).includes(first.description));
  assert(!('text' in a));
  assert.equal(a.status, 'open');
  await p.click('.sb-dialog [data-ld=close]');
  await fill('description', '先留在原处');
  await reloadHere();
  assert.equal((await record()).id, a.id);
  await top('task');
  await task('records');
  await task('receive');
  const proposed = {
    type: 'kapsule-workspace',
    version: 1,
    mode: 'delta',
    workspace: 'behavior',
    taskId: a.id,
    source: a.source,
    states: [
      { id: first.id, description: '靠近船头', x: 912 },
      { id: other.id, description: '越界内容' }
    ],
    delete: { states: [other.id] }
  };
  await provide(proposed);
  assert.match(await p.innerText('#exchange'), /同时更新和删除/);
  assert.equal((await record()).status, 'open');
  proposed.delete.states = [design.states[4].id];
  await provide(proposed);
  await p.waitForSelector('#exchange [name=conflict-0]');
  assert.match(await p.innerText('#exchange'), /已排除 3 项/);
  assert.match(await p.innerText('#exchange'), /仅合并任务授权的修改/);
  assert.equal(
    await p.locator('#exchange [name=mode],#exchange [name=layout],#exchange [name=styles]').count(),
    0
  );
  await assert.rejects(
    p.evaluate(
      (file) =>
        WorkspaceIO.preview(K.projectView.get(), file, {
          behaviorTask: SB.records(sb.host.project())[0],
          mode: 'replace'
        }),
      proposed
    ),
    /AI 回传不能改为替换/
  );
  await p.selectOption('#exchange [name=conflict-0]', 'remote');
  assert(await io('apply').isDisabled());
  await p.check('#exchange [name=confirmScope]');
  const before = await state();
  await apply();
  assert.equal((await record()).status, 'applied');
  const patched = await state();
  assert.equal(patched.snapshots.length, before.snapshots.length + 1);
  assert.deepEqual(patched.snapshots[0].data.behavior, before.behavior);
  assert.deepEqual(patched.items, before.items);
  const expected = structuredClone(before.behavior);
  expected.states[0].description = '靠近船头';
  assert.deepEqual(patched.behavior, expected);
  await p.click('#btn-undo');
  assert.deepEqual(await behavior(), before.behavior);
  await p.click('#btn-redo');
  assert.deepEqual(await behavior(), expected);
  await top('task');
  await task('records');
  assert.equal(await p.locator('.sb-dialog [data-sb=receive]').count(), 0);
  await task('deleteTask');
  await task('deleteTask');
  assert.equal(await record(), undefined);
  await task('compose');
  await input('kind', '.sb-dialog').selectOption('analysis');
  await input('goal', '.sb-dialog').fill('分析可能的优先级冲突');
  await task('prepare');
  await task('keep');
  assert.equal((await record()).kind, 'analysis');
  assert.equal(await p.locator('.sb-dialog [data-sb=receive]').count(), 0);
  await task('cancelTask');
  assert.equal((await record()).status, 'cancelled');
  await p.click('.sb-dialog [data-ld=close]');
  assert.equal((await status()).plan, '警戒巡逻');
  await done();
  console.log(
    'PASS local task resume, privacy, scope and deletion guard, divergent field choice, automatic snapshot, undo/redo, cancel and delete records'
  );
});

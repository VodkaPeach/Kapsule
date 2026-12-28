'use strict';
const { open, suite, assert, upload, saved } = require('./support/behavior.cjs');
const { mixed } = require('./support/workbench.cjs');
const { activate, ready } = require('./foundation.cjs');
suite(async (browser) => {
  const { p, done } = await open(browser);
  await upload(p, mixed());
  await p.getByText(/已打开工程文件/).waitFor();
  await activate(p, 'level');
  const task = async (goal) => {
    await p.evaluate(() => {
      editor.select([editor.sc.all.find((o) => o.name === '货舱').id], true);
      editor.render();
    });
    await p.click('#ld-right [data-ld=levelTask]');
    await p.fill('dialog[open] [name=goal]', goal);
    const text = await p.inputValue('dialog[open] .ld-task-output textarea');
    const { data, source } = JSON.parse(text.split('本次任务数据').at(-1));
    const row = data.objects.find((r) => r.capsuleId === data.items.find((i) => i.title === '货箱').id);
    const proposal = {
      type: data.type,
      version: 1,
      workspace: 'level',
      scope: 'areas',
      mode: 'delta',
      source,
      objects: [{ id: row.id, angle: row.angle === 37 ? 38 : 37 }]
    };
    await p.click('dialog[open] [data-ld=apply]');
    await p.fill('#io-input', JSON.stringify(proposal));
    await p.click('#exchange [data-io=check]');
    await p.waitForSelector('#exchange [data-io=apply]:enabled');
    return { text, row };
  };
  const tasks = async (page, goal) => {
    await page.click('#ia-project');
    await page.click('[data-tool=tasks]');
    await page.locator('#ia-task-list [data-task]').filter({ hasText: goal }).click();
    await page.waitForSelector('[data-task-action=file]');
  };
  const goal = '仅调整货箱朝向';
  const { row } = await task(goal);
  const other = await p.context().newPage();
  other.setDefaultTimeout(5000);
  await other.goto(p.url());
  await ready(other);
  await tasks(other, goal);
  assert.match(await other.innerText('#ia-task-detail'), /待核对/);
  other.once('dialog', (d) => d.accept());
  await other.click('[data-task-action=cancel]');
  await other.locator('#ia-task-list').getByText('已取消', { exact: true }).waitFor();
  await p.click('#exchange [data-io=apply]');
  await p
    .locator('#exchange [role=alert]')
    .getByText(/任务已结束/)
    .waitFor();
  assert.equal(
    await p.evaluate((id) => K.projectView.get().levelDesign.objects.find((o) => o.id === id).angle, row.id),
    row.angle
  );
  await p.click('[data-io=close]');
  await other.close();
  await saved(p);
  // A receipt failure after persistence must not look like a rejected import.
  const receipt = await task('模拟本机回执失败');
  await p.evaluate(() => {
    const commit = K.taskJournal.commit;
    K.taskJournal.commit = () => {
      K.taskJournal.commit = commit;
      throw Error('receipt failed');
    };
  });
  const message = p.waitForEvent('dialog');
  const click = p.click('#exchange [data-io=apply]');
  const warning = await message;
  assert.match(warning.message(), /改动已导入工程.*勿重复导入/);
  await warning.accept();
  await click;
  await p.waitForSelector('#exchange', {state:'hidden'});
  assert.equal(await p.evaluate(id => K.projectView.get().levelDesign.objects.find(o => o.id === id).angle,
    receipt.row.id), 37);
  await p.evaluate(() => {
    const open = IDBFactory.prototype.open;
    IDBFactory.prototype.open = function (name, ...args) {
      if (name === 'KapsuleTaskJournal') throw Error('本机任务库不可用');
      return open.call(this, name, ...args);
    };
  });
  const next = '应急保存副本';
  const { text } = await task(next);
  await p.click('[data-io=close]');
  await tasks(p, next);
  assert.match(await p.innerText('#ia-task-message'), /部分本机记录不可用/);
  assert.equal(await p.inputValue('#ia-task-detail textarea'), text);
  await p.click('#ia-close');
  console.log('PASS 在另一窗口取消任务阻止原预览写入，任务库不可用时保留会话副本并提示备份');
  await done();
});

const assert = require('node:assert/strict');

module.exports = async function progressionOffline(p, before) {
  await p.click('#progression-tools [data-pg=manage]');
  await p.click('.pg-manager [data-pg=shelf]');
  await p.click('.pg-shelf [data-value=growthVersions]');
  await p.click('.pg-shelf [data-pg=capture]');
  await p.click('dialog.map-dialog[open] button[type=submit]');
  await p.getByText('当前图和快照一致。').waitFor();
  await p.click('.pg-shelf [data-pg=close]');
  assert.equal(await p.evaluate(() => K.projectView.get().progression.growthVersions.length), 1);
  await p.click('#btn-undo');
  await p.click('#progression-tools [data-pg=task]');
  const task = p.locator('.pg-growth-task[open]');
  await task.locator('[name=kind]').selectOption('branch');
  await task.locator('[name=request]').fill('在已选成长项下新增一条分支');
  await task.locator('button[type=submit]').click();
  const text = await task.locator('textarea[readonly]').inputValue();
  const response = JSON.parse(text.split('返回结构示意，示意值不代表建议值\n')[1].split('\n\n')[0]);
  response.growthItems = [{ id: before.growthItems[0].id, name: '不允许的重命名' }];
  await p.click('.pg-growth-task [data-pg=receive]');
  await p.fill('#io-input', JSON.stringify(response));
  await p.click('#exchange [data-io=check]');
  await p.waitForSelector('.pg-review [data-kind=denied]');
  assert.equal(await p.locator('.pg-review [name=pick]:checked').count(), 0);
  await p.click('#exchange [data-io=close]');
  assert.deepEqual(await p.evaluate(() => K.projectView.get().progression), before);
  await p.click('#progression-tools [data-pg=deliver]');
  const file = p.waitForEvent('download');
  await p.click('.pg-delivery [data-pg=download]');
  const artifact = await file;
  assert(artifact.suggestedFilename().endsWith('.html'));
  const html = await require('node:fs/promises').readFile(await artifact.path(), 'utf8');
  assert(html.includes('Content-Security-Policy') && html.includes(before.growthItems[0].name));
  await p.click('.pg-delivery [data-pg=close]');
  assert.deepEqual(await p.evaluate(() => K.projectView.get().progression), before);
  console.log('PASS installed PWA exports an offline growth reader without modifying the design');
  console.log(
    'PASS installed PWA saves a growth snapshot, prepares a task and rejects a disallowed edit offline'
  );
};

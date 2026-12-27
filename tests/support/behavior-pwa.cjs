'use strict';
const assert = require('node:assert/strict');
async function offline(page, before) {
  const click = (cmd) => page.click('.sb-config[open] [data-sb="' + cmd + '"]');
  const tab = (key) => page.click('.sb-config[open] [data-sb=tab][data-val="' + key + '"]');
  const submit = async (name) => {
    await page.fill('.map-dialog.sb-dialog[open] [name=name]', name);
    await page.click('.map-dialog.sb-dialog[open] button[value=ok]');
  };
  const behavior = () => page.evaluate(() => K.projectView.get().behavior);
  await page.click('#behavior-tools [data-sb=more]');
  await page.click('.sb-menu [data-sb=settings][data-val=versions]');
  await click('save');
  await submit('离线存档');
  const version = (await behavior()).behaviorVersions.at(-1);
  assert.equal(version.name, '离线存档');
  assert.deepEqual(version.data.states, before.states);
  await tab('library');
  await click('saveLocal');
  await submit('离线模板');
  assert.equal(await page.evaluate(() => SB.personal()[0].name), '离线模板');
  await click('insert');
  await submit('离线新方案');
  assert.equal((await behavior()).behaviorPlans.at(-1).name, '离线新方案');
  await page.click('#btn-undo');
  assert.equal((await behavior()).behaviorVersions.at(-1).name, '离线存档');
  await page.click('#btn-undo');
  assert.deepEqual(await behavior(), before);
  console.log('PASS offline plan version, device library, independent import and undo in installed PWA');
}
module.exports = { offline };

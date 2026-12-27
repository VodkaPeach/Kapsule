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
  await page.click('#behavior-tools [data-sb=more]');
  await page.click('.sb-menu [data-sb=lab]');
  await page.click('.sb-lab [data-sb=send]');
  await page.click('.map-dialog.sb-dialog[open] button[value=send]');
  assert.match(await page.innerText('.sb-lab-side'), /调查/);
  await page.click('.sb-lab [data-sb=saveScene]');
  assert.equal((await behavior()).behaviorScenes.length, 1);
  const action = (key, value) =>
    page.click('.sb-lab [data-sb="' + key + '"]' + (value ? '[data-val="' + value + '"]' : ''));
  await action('branches');
  await action('saveRecord');
  await submit('离线推演证据');
  const archive = (await behavior()).behaviorRecords[0];
  assert.equal(archive.name, '离线推演证据');
  await action('makeCase');
  await submit('离线用例');
  await action('runCase');
  await page.waitForSelector('.sb-result-detail');
  await action('saveResult');
  await submit('离线验证结果');
  assert.equal((await behavior()).behaviorResults.length, 1);
  await page.click('.sb-lab [data-ld=close]');
  for (let i = 0; i < 3; i++) await page.click('#btn-undo');
  assert.equal((await behavior()).behaviorRecords.length, 0);
  console.log('PASS offline branch archive, case conversion, verification, saved result and undo');
  await page.click('#behavior-tools [data-sb=more]');
  await page.click('.sb-menu [data-sb=lab]');
  await page.click('.sb-lab [data-ld=close]');
  await page.click('#btn-undo');
  assert.deepEqual(await behavior(), before);
  console.log('PASS offline event injection, independent simulation, scene save and undo');
  console.log('PASS offline plan version, device library, independent import and undo in installed PWA');
  const joint = await page.evaluate(async () => {
    const X = window.WorkspaceIO,
      B = window.SB,
      L = window.LD,
      P = window.KapsuleProjects;
    const s = P.normalize({
      version: 6,
      meta: { title: '离线样本', updatedAt: '2020-01-01T00:00:00Z' },
      viewport: { x: 0, y: 0, zoom: 1 },
      groups: [],
      items: [],
      edges: [],
      instances: [],
      systems: [],
      cycle: P.emptyCycle(),
      relationTypes: [{ id: 'r', name: '依赖', color: '#115599' }]
    });
    const sample = X.preview(X.preview(s, B.jointLevel()).result, B.jointSample()).result;
    const w = new L.Walk(sample, { journeyId: sample.levelDesign.journeys[0].id, seed: 7 });
    w.advance(4);
    const at = w.checkpoint();
    w.advance(2);
    const door = sample.levelDesign.passages.find((a) => a.name === '引擎室门').doorId;
    const closed = w.q.doors.get(door);
    w.restore(at.index);
    const html = await L.deliveryFile(
      sample,
      L.deliveryOptions(L.scene(sample), { include: { checks: false } }),
      'html'
    );
    return [
      closed,
      w.q.doors.get(door),
      w.joint.status()[0].rows[0].state,
      (await html.blob.text()).includes('class JointWalk')
    ];
  });
  assert.deepEqual(joint, ['closed', 'open', '追踪', true]);
  assert.deepEqual(await behavior(), before);
  console.log(
    'PASS installed offline joint patrol, door rewind and self-contained level export on an isolated copy'
  );
}
module.exports = { offline };

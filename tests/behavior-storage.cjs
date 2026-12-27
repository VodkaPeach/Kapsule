'use strict';
const { assert, suite, open, upload } = require('./support/behavior.cjs');
const { X, blank } = require('./support/level-model.cjs');
const fs = require('node:fs/promises'),
  B = window.SB;
suite(async (browser) => {
  const { p, top, cmd, done, behavior, state, reloadHere } = await open(browser, { hasTouch: true });
  const s = X.preview(blank(), B.testSample()).result;
  const d = s.behavior,
    plan = d.behaviorPlans[0],
    shy = d.behaviorPlans.find((a) => a.baseId);
  B.saveVersion(s, plan.id, '保留的方案快照');
  B.saveVersion(s, shy.id, '另一份方案的快照');
  B.preserve(s, B.runCase(s, d.behaviorCases[0].id).sim, '巡逻现场');
  const exp = new B.Experiment(s, d.behaviorExperiments[0]);
  while (exp.status === 'running') exp.step();
  exp.save(s, '对照结果');
  const previous = structuredClone(s);
  delete previous.snapshots;
  s.snapshots = [{ id: 'before', name: '存档前', time: Date.now(), data: previous }];
  await upload(p, s);
  await p.getByText(/已打开工程文件/).waitFor();
  await p.click('[data-area=behavior]');
  const before = await behavior(),
    sheet = '.sb-dialog[open]';
  await top('more');
  await cmd('storage', null, '.sb-menu');
  await p.selectOption(sheet + ' [name=historyPlan]', plan.id);
  const select = (k) => p.check(sheet + ' [name=historyKind][data-key="' + k + '"]');
  await select('behaviorRecords');
  await select('behaviorResults');
  await p.check(sheet + ' [name=omit]');
  if (process.env.LD_SHOTS) await p.screenshot({ path: process.env.LD_SHOTS + '/sb-storage.png' });
  const downloading = p.waitForEvent('download');
  await cmd('compact', null, sheet);
  const file = await downloading;
  assert.match(file.suggestedFilename(), /精简副本\.kapsule$/);
  const packed = (await fs.readFile(await file.path())).toString('base64');
  const slim = await p.evaluate(async (raw) => {
    const data = await K.archive.unpack(new Blob([Uint8Array.from(atob(raw), (c) => c.charCodeAt(0))]));
    KapsuleProjects.normalize(data);
    return data;
  }, packed);
  assert.equal(slim.snapshots.length, 0);
  assert.equal(slim.behavior.behaviorRecords.length + slim.behavior.behaviorResults.length, 0);
  assert.deepEqual(slim.behavior.behaviorVersions, before.behaviorVersions);
  assert.deepEqual(slim.behavior.behaviorCases, before.behaviorCases);
  assert.deepEqual(slim.levelDesign, s.levelDesign);
  assert.deepEqual(await behavior(), before);
  await cmd('prune', null, sheet);
  assert.match(await p.innerText(sheet), /确认清理/);
  await cmd('prune', null, sheet);
  assert.deepEqual(await behavior(), slim.behavior);
  assert.equal((await state()).snapshots.length, 1);
  await p.click('#btn-undo');
  assert.deepEqual(await behavior(), before);
  await p.click('#btn-redo');
  await reloadHere();
  assert.deepEqual(await behavior(), slim.behavior);
  console.log(
    'PASS size summary, per-plan choices, packed compact copy, untouched source and snapshots, confirmed cleanup, undo/redo and reload'
  );
  await p.click('#btn-workspace');
  const scope = (k) => p.selectOption('#exchange [name=scope]', k);
  const exported = async () => JSON.parse(await p.inputValue('#exchange textarea[readonly]'));
  const ids = (id) => p.locator('#exchange [name=ids][value="' + id + '"]');
  await scope('behaviorPlans');
  await ids(shy.id).check();
  await ids(plan.id).uncheck();
  await p.check('#exchange [name=omitParents]');
  const part = await exported();
  assert.equal(part.behaviorPlans.length, 1);
  assert(part.behaviorPlans[0].baseRef);
  await p.check('#exchange [name=independent]');
  assert(!(await exported()).behaviorPlans[0].baseRef);
  await ids(plan.id).check();
  await p.locator('#exchange summary').filter({ hasText: '随附用例' }).click();
  await p.locator('#exchange [name=sbCases]').first().uncheck();
  const small = await exported();
  assert(small.behaviorPartial);
  assert(!X.canReplace(small));
  assert(!small.behaviorVersions.length);
  await scope('machines');
  await ids(plan.mainId).check();
  await p.check('#exchange [name=omitCalls]');
  const partial = await exported();
  assert.equal(partial.machines.length, 1);
  assert(partial.behaviorSteps.some((a) => a.chartRef) || partial.states.some((a) => a.chartRef));
  assert.deepEqual(await behavior(), slim.behavior);
  console.log(
    'PASS choosing parent dependencies, flat effective contents, omitted cases and standalone chart references'
  );
  await done();
});

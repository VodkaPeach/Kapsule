const { suite, open, assert, reload } = require('./support/level.cjs');
const shot = async (p, key) => {
  if (process.env.LD_SHOTS) {
    await p.waitForTimeout(150);
    await p.screenshot({ path: process.env.LD_SHOTS + '/' + key + '.png' });
  }
};
const form = 'dialog[open] ';
const finish = (p) => p.waitForFunction(() => !!editor.ui.caseStatus, null, { timeout: 15000 });
const clickDialog = (p, k) => p.click(form + '[data-ld=' + k + ']');
const dismiss = async (p) => {
  await p.keyboard.press('Escape');
  await p.locator('dialog[open]').waitFor({ state: 'hidden' });
};
async function reports(b) {
  const { page: p, cmd, sample, done, state, ok } = await open(b);
  await sample();
  const design = async () => (await state()).levelDesign;
  const d = await design(),
    test = d.cases[1];
  await cmd('walk');
  await cmd('openDock', 'cases', '#ld-bottom');
  await cmd('runCases');
  await finish(p);
  assert.match(await p.innerText('#ld-bottom'), /未通过 1/);
  await shot(p, 'ld05-cases');
  await cmd('levelTask', 'cases');
  assert.match(await p.inputValue(form + 'textarea'), /"status": "fail"/);
  await dismiss(p);
  await p.click('[data-ld=caseReport][data-case="' + test.id + '"]');
  assert.match(await p.innerText('.ld-measures'), /3\.9 秒/);
  await p.selectOption('[name=reportMap]', 'heat');
  await shot(p, 'ld05-heat');
  await p.selectOption('[name=reportMap]', 'exposure');
  await shot(p, 'ld05-exposed');
  await p.selectOption('[name=reportMap]', 'uses');
  assert.equal(await p.locator('.ld-log-entry').count(), 2);
  await cmd('reportEvent');
  assert.equal(await p.evaluate(() => editor.camera().x), 50);
  await p.selectOption('[name=reportMap]', 'events');
  assert.match(await p.innerText('.ld-report-log'), /警报/);
  await p.selectOption('[name=reportMap]', 'resources');
  await cmd('reportTab', 'curves');
  await p.selectOption('[name=reportMetric]', 'res0');
  await shot(p, 'ld05-curve');
  await p.uncheck('[data-bind=reportSubject]');
  assert.equal(await p.locator('.ld-expected').count(), 0);
  await p.check('[data-bind=reportSubject]');
  await p.selectOption('[name=reportMetric]', 'interactions');
  assert(await p.locator('.ld-expected').isVisible());
  await p.selectOption('[name=reportMetric]', 'speed');
  const scrub = p.locator('[name=reportTime]');
  await scrub.focus();
  await scrub.press('Home');
  await p.waitForFunction(() => editor.ui.runView.index === 0);
  await cmd('reportTab', 'compare');
  await p.selectOption('[name=reportCompare]', { index: 1 });
  assert.match(await p.innerText('.ld-stat'), /打捞员/);
  assert.match(await p.innerText('.ld-stat'), /轻装侦察员/);
  await p.selectOption('[name=reportCompare]', { index: 1 });
  assert.equal(await p.locator('.ld-stat thead th').count(), 4);
  await cmd('dropCompare');
  await shot(p, 'ld05-compare');
  await cmd('saveReport');
  await p.fill(form + '[name=value]', '出发前未等待');
  await ok();
  const history = (await design()).runs[0];
  assert.equal(history.name, '出发前未等待');
  assert.equal(history.journey.steps.length, 15);
  await cmd('cases', null, '#ld-bottom');
  await cmd('trips', null, '#ld-bottom');
  await cmd('editBeats', d.journeys[0].id);
  await shot(p, 'ld05-beats');
  await p.fill(form + '[name="beats.0.play"]', '蹭过巡逻盲区');
  await clickDialog(p, 'addBeat');
  await p.fill(form + '[name="beats.3.name"]', '撤离点回看');
  await clickDialog(p, 'addCurve');
  await ok();
  assert.equal((await design()).journeys[0].beats.length, 4);
  await cmd('journey', d.journeys[0].id, '#ld-bottom');
  await cmd('insertStep', 'steps.0', form);
  await p.selectOption(form + '[name="steps.1.type"]', 'wait');
  await p.fill(form + '[name="steps.1.seconds"]', '2');
  await cmd('earlier', 'steps.1', form);
  await ok();
  await cmd('openDock', 'cases', '#ld-bottom');
  await cmd('runCase', test.id);
  await finish(p);
  assert.match(await p.innerText('.ld-case-line'), /0\.1 秒/);
  assert((await p.innerText('#ld-bottom')).includes('通过 1'));
  assert.deepEqual((await design()).runs[0], history);
  await p.click('[data-ld=caseReport][data-case="' + test.id + '"]');
  await cmd('reportTab', 'compare');
  await p.selectOption('[name=reportCompare]', history.id);
  const compare = await p.innerText('.ld-stat');
  assert.match(compare, /0\.1 秒/);
  assert.match(compare, /3\.9 秒/);
  await shot(p, 'ld05-retry');
  await reload(p);
  assert(await p.isVisible('#level-area'));
  await cmd('walk');
  await cmd('openDock', 'cases', '#ld-bottom');
  await cmd('reports', null, '#ld-bottom');
  assert.deepEqual((await design()).runs[0], history);
  await cmd('renameRun');
  await p.fill(form + '[name=value]', '旧走法');
  await ok();
  assert.equal((await design()).runs[0].name, '旧走法');
  p.once('dialog', (d) => d.accept());
  await cmd('deleteRun');
  assert.equal((await design()).runs.length, 0);
  await p.click('#btn-undo');
  assert.equal((await design()).runs.length, 1);
  await done();
  console.log(
    'PASS heat, exposure, resources and event pins, three-way comparison, rhythm, two-second delay, saved result intact on reload and deletion undo'
  );
}
async function resume(b) {
  const { page: p, sample, done, cmd, state, ok } = await open(b);
  await sample();
  const first = (await state()).levelDesign;
  await cmd('walk');
  await cmd('walkNext');
  await cmd('walkNext');
  const cursor = await p.evaluate(() => editor.ui.walk.w.cursor);
  await cmd('walkReport');
  await cmd('saveReport');
  await ok();
  await cmd('resumeWalk');
  assert.equal(await p.evaluate(() => editor.ui.walk.w.cursor), cursor);
  await cmd('walkNext');
  await cmd('walkBack');
  assert.equal(await p.evaluate(() => editor.ui.walk.w.cursor), cursor);
  await cmd('openDock', 'reports', '#ld-bottom');
  await cmd('reportCase');
  await p.fill(form + '[name=name]', '检查剩余氧气');
  await p.fill(form + '[name=seedList]', '55，78');
  await p.selectOption(form + '[name="expects.0.type"]', 'resource');
  await p.fill(form + '[name="expects.0.value"]', '20');
  await clickDialog(p, 'addSetup');
  await p.selectOption(form + '[name="setup.0.type"]', 'resource');
  await p.fill(form + '[name="setup.0.key"]', '氧气');
  await p.fill(form + '[name="setup.0.value"]', '5');
  await shot(p, 'ld05-new-case');
  await ok();
  const added = (await state()).levelDesign.cases.at(-1);
  assert.equal(added.name, '检查剩余氧气');
  assert.equal(added.commands.length, 2);
  await cmd('runCase', added.id);
  await finish(p);
  assert.match(await p.innerText('#ld-bottom'), /未通过 2/);
  await cmd('editCase', added.id);
  await p.fill(form + '[name="setup.0.value"]', '90');
  await ok();
  await cmd('runCase', added.id);
  await finish(p);
  assert.match(await p.innerText('#ld-bottom'), /通过 2/);
  await cmd('caseSeed', 0);
  await finish(p);
  assert.match(await p.innerText('#ld-bottom'), /未验证 1/);
  await cmd('duplicateCase', added.id);
  await ok();
  assert.equal((await state()).levelDesign.cases.length, 4);
  p.once('dialog', (d) => d.accept());
  await cmd('removeCase', added.id);
  await p.click('#btn-undo');
  assert.equal((await state()).levelDesign.cases.length, 4);
  assert.deepEqual((await state()).levelDesign.objects, first.objects);
  await done();
  console.log(
    'PASS pause and resume unchanged walk, convert to test, low oxygen, repair and rerun, limited seeds, duplicate, remove and undo'
  );
}
async function touch(b) {
  const {
    page: p,
    sample,
    done,
    cmd,
    state,
    ok,
    point
  } = await open(b, { hasTouch: true, viewport: { width: 390, height: 844 } });
  await sample();
  await p.evaluate(() => (document.documentElement.dataset.theme = 'dark'));
  const d = (await state()).levelDesign;
  const panel = (k) => p.selectOption('[name=allPanels]', k);
  await p.tap('#level-tools [data-ld=walk]');
  await panel('path');
  await p.tap('[data-ld=pickEndpoint][data-val=end]');
  await p.touchscreen.tap(...(await point([47, 19])));
  await p.tap('[data-ld=findPath]');
  await p.waitForFunction(() => !editor.ui.queryPath.running);
  assert(Math.abs((await p.evaluate(() => editor.ui.queryPath.end))[0] - 47) < 0.25);
  await shot(p, 'ld05-path-touch');
  await panel('checks');
  await p.waitForFunction(() => !editor.ui.report.running, null, { timeout: 12000 });
  await shot(p, 'ld05-checks-touch');
  await panel('cases');
  await p.tap('[data-ld=runCases]');
  await finish(p);
  await shot(p, 'ld05-results-touch');
  await p.tap('[data-ld=caseReport]');
  await p.selectOption('[name=reportMap]', 'exposure');
  await shot(p, 'ld05-report-touch');
  await p.tap('[data-ld=reportTab][data-val=curves]');
  await p.locator('.ld-rhythm-chart').scrollIntoViewIfNeeded();
  await shot(p, 'ld05-curves-touch');
  await panel('trips');
  await p.tap('[data-ld=editBeats]');
  await shot(p, 'ld05-dialog-touch');
  await dismiss(p);
  await panel('cases');
  await p.tap('[data-ld=newCase]');
  await p.fill(form + '[name=name]', '上甲板人工确认');
  await p.selectOption(form + '[name="expects.0.type"]', 'manual');
  await p.fill(form + '[name="expects.0.key"]', '核对遮挡');
  await ok();
  await p.tap('[data-ld=runCase]');
  await finish(p);
  assert.match(await p.innerText('#ld-bottom'), /待确认 1/);
  assert.deepEqual((await state()).levelDesign.objects, d.objects);
  await done();
  console.log(
    'PASS 390px dark touch endpoints, dock switching, hot spots, subjective curve, manual case never auto-passes'
  );
}
suite(async (b) => {
  await reports(b);
  await resume(b);
  await touch(b);
}).catch((err) => {
  console.error(err);
  process.exitCode = 1;
});

const { assert, suite, open, upload } = require('./support/behavior.cjs');
const { blank, X } = require('./support/level-model.cjs'),
  B = window.SB;
const scene = X.preview(X.preview(blank(), B.jointLevel()).result, B.jointSample()).result;
suite(async (browser) => {
  const { p, ld, cmd, top, input, apply, done, behavior, reloadHere, state } = await open(browser, {
    viewport: { width: 1440, height: 900 },
    hasTouch: true
  });
  const shot = async (name) => {
    if (!process.env.LD_SHOTS) return;
    await p.evaluate(() => document.fonts.ready);
    await p.waitForTimeout(160);
    await p.screenshot({ path: process.env.LD_SHOTS + '/' + name + '.png' });
  };

  await upload(p, scene);
  await p.getByText(/已打开工程文件/).waitFor();
  await p.click('[data-area=level]');
  await ld.click([52, 32]);
  const fish = (await ld.selected())[0];
  assert.equal(fish.name, '巡游鱼 02');
  await ld.cmd('behavior', fish.id);
  const modal = '.sb-dialog[open]';

  const dialog = modal + ':has(.sb-task-body)',
    task = (k) => cmd(k, null, dialog);
  const d = await behavior(),
    find = (n) => d.behaviorInputs.find((i) => i.name === n);
  const duration = find('调查时长'),
    limit = find('听觉范围（米）');
  await top('task');
  await input('goal', dialog).fill('只修改 02 号的调查时长');
  await p.check(dialog + ' [name=local][data-key="' + duration.id + '"]');
  await shot('sb-task');
  await task('prepare');
  const text = await p.inputValue('.sb-task-preview textarea');
  assert(text.includes('调查时长') && !text.includes(limit.id));
  await task('keep');
  const record = () => p.evaluate(() => SB.records(sb.host.project())[0]);
  const a = await record();
  assert.equal(a.rights[0].inputIds.length, 1);
  await p.click(dialog + ' [data-ld=close]');
  const local = p.locator('#sb-right [name=instanceValue][data-key="' + duration.id + '"]');
  await local.fill('7');
  await local.press('Tab');
  const kept = await state();
  assert.equal(B.effective(kept, fish).values.get(duration.id), 7);
  await reloadHere();
  await top('task');
  await task('records');
  await task('receive');
  const submit = async (file) => {
    await p.fill('#io-input', JSON.stringify(file));
    await p.click('[data-io=check]');
  };
  const response = {
    ...X.defaults,
    workspace: 'behavior',
    mode: 'delta',
    source: a.source,
    taskId: a.id,
    behaviorOverrides: [
      {
        id: a.rights[0].id,
        walk: false,
        values: [
          { inputId: duration.id, value: 2 },
          { inputId: limit.id, value: 3 }
        ]
      }
    ],
    states: [{ id: d.states[0].id, x: 155 }],
    behaviorInputs: [{ id: duration.id, value: 999 }]
  };
  await submit(response);
  assert.match(await p.innerText('#exchange'), /已排除 4 项/);
  const applyBtn = p.locator('#exchange [data-io=apply]');
  assert(await applyBtn.isDisabled());
  await shot('sb-conflict');
  await p.uncheck('#exchange [name=behaviorPick]');
  assert.equal(await p.locator('[name=conflict-0]').count(), 0);
  await p.check('#exchange [name=behaviorPick]');
  await p.selectOption('#exchange [name=conflict-0]', 'remote');
  await p.check('#exchange [name=confirmScope]');
  await apply();
  assert.equal((await record()).status, 'applied');
  const updated = await state();
  assert.equal(B.effective(updated, fish).values.get(duration.id), 2);
  assert.equal(B.effective(updated, fish).values.get(limit.id), 12);
  assert.deepEqual(updated.behavior.states, kept.behavior.states);
  assert.deepEqual(updated.behavior.behaviorInputs, d.behaviorInputs);
  assert.deepEqual(updated.levelDesign, kept.levelDesign);
  assert(updated.behavior.behaviorOverrides[0].walk);
  await p.click('#btn-undo');
  assert.deepEqual(await behavior(), kept.behavior);
  console.log(
    'PASS original task after reopening, 02 only, local 7 vs proposed 2 seconds, four exclusions, item selection, undo'
  );
  await p.click('#btn-workspace');
  await p.click('[data-io=import]');
  await submit({
    ...X.defaults,
    workspace: 'behavior',
    source: a.source,
    mode: 'delta',
    behaviorInputs: [{ id: duration.id, value: 8 }]
  });
  await p.waitForSelector('[name=behaviorDestination]');
  assert(await applyBtn.isDisabled());
  await p.selectOption('[name=behaviorDestination]', 'object/' + fish.id);
  await p.waitForSelector('#exchange [data-io=apply]:enabled');
  await shot('sb-shared');
  await apply();
  const directed = await state();
  assert.equal(B.effective(directed, fish).values.get(duration.id), 8);
  assert.deepEqual(directed.behavior.behaviorInputs, d.behaviorInputs);
  assert.deepEqual(directed.levelDesign, kept.levelDesign);
  await p.click('#btn-undo');
  assert.deepEqual(await behavior(), kept.behavior);
  console.log('PASS shared parameter preview, keep local by default, redirect to just 02, undo');
  await done();
  await suiteReport(browser);
});
async function suiteReport(browser) {
  const { p, cmd, top, apply, done, behavior } = await open(browser);
  const modal = '.sb-dialog[open]:has(.sb-task-body)',
    lab = (k, v) => cmd(k, v, '.sb-lab');
  const sel = (k, v) => p.selectOption('.sb-lab [name=' + k + ']', v);
  await top('more');
  await cmd('testSample', null, '.sb-menu');
  await apply();
  const d = await behavior(),
    plan = d.behaviorPlans[0];
  await cmd('lab', null, '#sb-controls');
  await lab('tab', 'verify');
  await sel('verifyPage', 'cases');
  await sel('caseId', d.behaviorCases.find((a) => a.order === 2).id);
  await lab('runCase');
  await p.waitForSelector('.sb-first');
  await lab('analyzeFailure');
  await p.fill(modal + ' [name=from]', '4');
  await p.fill(modal + ' [name=to]', '5');
  await cmd('prepare', null, modal);
  const evidence = JSON.parse((await p.inputValue('.sb-task-preview textarea')).split('\n\n').at(-1));
  assert.equal(evidence.from, 4);
  assert.equal(evidence.to, 5);
  assert(evidence.events.every((a) => a.time >= 4 && a.time <= 5));
  assert.equal(evidence.observed.status, 'fail');
  assert(evidence.expected.length > 0);
  await cmd('revise', null, modal);
  await p.uncheck(modal + ' [name=design]');
  await cmd('prepare', null, modal);
  assert(!(await p.inputValue('.sb-task-preview textarea')).includes('"design":'));
  await cmd('keep', null, modal);
  assert.equal(await p.locator(modal + ' [data-sb=receive]').count(), 0);
  await cmd('finishReport', null, modal);
  await p.click(modal + ' [data-ld=close]');
  await p.click('.sb-lab [data-ld=close]');
  await p.click('#btn-workspace');
  await p.click('[data-io=import]');
  const src = await p.evaluate(() => WorkspaceIO.currentSource());
  await p.fill(
    '#io-input',
    JSON.stringify({
      ...X.defaults,
      workspace: 'behavior',
      source: src,
      mode: 'delta',
      behaviorPlans: [{ id: plan.id, name: '检查全部用例' }],
      baseline: { [X.token('behaviorPlans', plan.id)]: X.baseOf(plan) }
    })
  );
  await p.click('[data-io=check]');
  await p.click('[data-io=behaviorTests]');
  await p.waitForFunction(() =>
    /已运行 (\d+) \/ \1/.test(document.querySelector('#io-behavior-results')?.textContent)
  );
  assert.match(await p.innerText('#io-behavior-results'), /通过/);
  assert.deepEqual(await behavior(), d);
  console.log(
    'PASS failure analysis with selected window, redaction, report-only record, related cases against preview, original unchanged'
  );
  await done();
}

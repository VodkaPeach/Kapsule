'use strict';
const { assert, suite, open, saved } = require('./support/behavior.cjs');
suite(async (browser) => {
  const { p, cmd, top, form, apply, done, behavior, reloadHere } = await open(browser);
  const lab = (key, id) => cmd(key, id, '.sb-lab'),
    sel = (key, v) => p.selectOption('.sb-lab [name=' + key + ']', v);
  const launch = () => cmd('lab', null, '#sb-controls');
  const close = () => p.click('.sb-lab [data-ld=close]');
  const modal = '.map-dialog[open]',
    sheet = '.sb-lab-sheet[open]';
  const scene = () =>
    p.evaluate(() => ({
      time: sb.lab.sim.q.time,
      op: sb.lab.sim.q.op,
      paused: sb.lab.sim.paused?.name,
      state: sb.lab.sim.map.states.get(sb.lab.active().r?.at)?.name,
      branches: sb.lab.h.branches.length
    }));
  const step = async (n) => {
    await p.fill('.sb-lab [name=amount]', String(n));
    await p.press('.sb-lab [name=amount]', 'Tab');
    await lab('step');
  };
  const result = () => p.waitForSelector('.sb-show-report');
  await top('more');
  await cmd('testSample', null, '.sb-menu');
  await apply();
  const d = await behavior();
  const plan = d.behaviorPlans.find((a) => a.name === '普通型巡游鱼');
  const charts = d.machines.filter((m) => m.planId === plan.id);
  const cycle = d.behaviorCases.find((a) => a.order === 1);
  await launch();
  await lab('tab', 'debug');
  await sel('debugTool', 'breaks');
  await lab('toggleBreak');
  await step(10);
  assert.equal((await scene()).time, 4);
  assert.equal((await scene()).paused, '发现玩家');
  assert.match(await p.innerText('.sb-lab-caption'), /断点/);
  await sel('debugTool', 'targets');
  assert.match(await p.innerText('.sb-lab-side'), /得分 5/);
  await sel('debugTool', 'watch');
  await lab('pinWatch');
  assert.match(await p.innerText('.sb-lab-side'), /移动/);
  await step(2);
  await sel('liveChart', charts.find((a) => a.kind === 'tree').id);
  assert.match(await p.textContent('.sb-lab-scene'), /判断距离/);
  await sel('liveChart', charts.find((a) => a.kind === 'rules').id);
  assert.match(await p.innerText('.sb-lab-scene'), /命中/);
  await sel('liveChart', charts.find((a) => a.kind === 'sequence').id);
  assert.match(await p.innerText('.sb-lab-scene'), /设计时序/);
  await lab('timeline');
  const n = await p.evaluate(() => sb.lab.sim.log.find((e) => e.kind === 'enter' && e.time === 2).op);
  await p.fill(sheet + ' [name=op]', String(n));
  await cmd('byOp', null, sheet);
  assert.equal((await scene()).op, n);
  await lab('branches');
  await lab('fork');
  await form({ name: '保留改答', notes: '仍在第 2 秒' });
  assert.equal((await scene()).branches, 2);
  await step(1);
  assert.equal((await scene()).time, 3);
  await lab('compareBranches');
  assert.match(await p.innerText(sheet), /原始推演|位置/);
  await p.click(sheet + ' [data-ld=close]');
  await lab('branch');
  assert.equal((await scene()).time, 6);
  await lab('saveRecord');
  await form({ name: '第六秒' });
  assert.equal((await behavior()).behaviorRecords.length, 1);
  await lab('makeCase');
  await form({ name: '从分支转出' });
  assert.equal((await behavior()).behaviorCases.length, 5);
  await lab('runCase');
  await result();
  assert.match(await p.innerText('.sb-result-detail'), /通过/);
  await lab('saveResult');
  await form({ name: '验证存档' });
  assert.equal((await behavior()).behaviorResults.length, 1);
  await close();
  await p.click('#btn-undo');
  assert.equal((await behavior()).behaviorResults.length, 0);
  await p.click('#btn-redo');
  await saved(p);
  await reloadHere();
  await launch();
  await lab('branches');
  await lab('recall');
  assert.equal((await scene()).time, 6);
  await lab('tab', 'verify');
  await sel('verifyPage', 'history');
  await lab('openResult');
  await result();
  assert.match(await p.innerText('.sb-lab-side'), /验证存档/);
  console.log(
    'PASS live diagram modes, breakpoints, pins, same-time seek, fork and compare, archived evidence, undo and reload'
  );
  await sel('verifyPage', 'cases');
  await sel('caseId', d.behaviorCases.find((a) => a.order === 2).id);
  await lab('runCase');
  await result();
  assert.match(await p.innerText('.sb-first'), /首次差异 · 5 秒/);
  await lab('inspectFailure');
  assert.equal((await scene()).time, 5);
  assert.equal((await scene()).state, '追踪');
  await lab('tab', 'verify');
  await sel('verifyPage', 'cases');
  await sel('caseId', d.behaviorCases.find((a) => a.order === 3).id);
  await lab('runCase');
  await result();
  await lab('adjudicate');
  await form({ reason: '可辨认' }, 'pass');
  assert.match(await p.innerText('.sb-result-detail'), /人工验收 · 可辨认/);
  await sel('verifyPage', 'batch');
  await sel('experimentId', d.behaviorExperiments.find((a) => a.plans).id);
  await lab('runExp');
  await result();
  assert.equal(await p.locator('.sb-sample').count(), 8);
  await lab('coverage');
  await cmd('map', null, sheet);
  assert((await p.locator('.sb-live-node.covered').count()) > 0);
  assert((await p.locator('.sb-live-node.uncovered').count()) > 0);
  await p.locator('.sb-live-node.covered').last().click();
  assert.match(await p.innerText(sheet), /已覆盖/);
  await p.click(sheet + ' [data-ld=close]');
  await lab('leaveCover');
  await lab('retryFailures');
  await result();
  assert.equal(await p.locator('.sb-sample').count(), 6);
  await sel('verifyPage', 'batch');
  await lab('expEdit');
  await form({ repeats: 500 });
  await lab('runExp');
  await lab('pauseExp');
  const count = await p.locator('.sb-lab progress').getAttribute('value');
  assert.match(await p.innerText('.sb-lab-side'), /已暂停/);
  assert.equal(await p.locator('.sb-lab progress').getAttribute('value'), count);
  await lab('resumeExp');
  await lab('cancelExp');
  await result();
  assert.match(await p.innerText('.sb-lab-side'), /已取消/);
  console.log(
    'PASS first difference, human assessment, graph coverage and case lookup, rerun failures, pause and cancel'
  );
  await sel('verifyPage', 'cases');
  await sel('caseId', cycle.id);
  await lab('caseNew');
  await form({ name: '手工创建', duration: 12 });
  await lab('expectNew');
  await form({
    kind: 'at',
    name: '正在追踪',
    stateId: d.states.find((a) => a.machineId === plan.mainId && a.name === '追踪').id,
    time: 5
  });
  await lab('runCase');
  await result();
  assert.match(await p.innerText('.sb-result-detail'), /通过/);
  await sel('verifyPage', 'cases');
  await lab('caseSequence');
  await form();
  assert.match(await p.innerText('.sb-lab-side'), /警报/);
  await sel('verifyPage', 'batch');
  await lab('expNew');
  await form({ name: '多参数', seeds: '1,2', dimensions: '听觉范围（米） = 4；10' });
  assert.match(await p.innerText('.sb-lab-side'), /运行 4 个样本/);
  await sel('verifyPage', 'cases');
  await lab('caseDrop');
  await form();
  assert.equal((await behavior()).behaviorCases.length, 5);
  await lab('tab', 'debug');
  await sel('debugTool', 'breaks');
  await lab('breakAdd');
  await form({ kind: 'time', name: '第 1 秒', time: 1 });
  await lab('restart');
  await step(5);
  assert.equal((await scene()).paused, '第 1 秒');
  await lab('clearBreaks');
  await form();
  assert.equal((await behavior()).behaviorBreaks.length, 0);
  await lab('branches');
  await lab('retry');
  await form({ inputId: d.behaviorInputs.find((a) => a.name === '听觉范围（米）').id, value: 2 }, 'resume');
  await step(1);
  assert.equal((await scene()).state, '巡逻');
  await close();
  assert.equal(await p.locator(modal).count(), 0);
  console.log('PASS case, expectation and experiment editors, sequence generation, compatible retry and cleanup');
  await done();
});

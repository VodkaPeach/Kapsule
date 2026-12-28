'use strict';
const path = require('node:path');
const { blank, P, X, L, assert } = require('./support/level-model.cjs');
const { suite, open, upload, ready } = require('./support/behavior.cjs');
const { activate } = require('./foundation.cjs');
require('../assets/economy-records.js');
const { SB, EC } = window;
let s = blank();
for (const data of [SB.jointLevel(), SB.jointSample(), EC.fleetMinimal()])
  s = X.commitData(s, X.preview(s, data));
const d = s.levelDesign, a = s.economy, player = d.players[0], journey = d.journeys[0];
journey.steps = [{ id: 'watch', type: 'wait', seconds: 10 }];
d.triggers.find((r) => r.event.key === '引擎室警报').responses.unshift({
  type: 'resource', key: '氧气', mode: 'add', value: -20
});
d.cases.push({
  id: 'alarm', name: '警报扣氧', playerId: player.id, levelId: player.levelId, journeyId: journey.id,
  seeds: [7], expects: [{ id: 'done', type: 'complete' }]
});
const scenario = a.ecScenarios[0];
scenario.rounds = 1;
scenario.routeCaseId = 'alarm';
a.ecRoutes = [{
  id: 'resource', metric: 'resource', ruleId: a.ecRules[0].id, scenarioId: scenario.id,
  stockId: a.ecStocks[0].id, key: '氧气'
}];
a.ecCases[0].target = 50;
s = P.normalize(s);
const off = structuredClone(s);
off.behavior.behaviorOverrides[0].walk = false;
const { basis } = EC.records;
assert.doesNotThrow(() => basis({ economy: {}, levelDesign: {} }));
assert.doesNotThrow(() => basis({ ...s, behavior: undefined }));
assert.doesNotThrow(() => basis({ ...s, behavior: {} }));
assert.notEqual(basis(s), basis(off));
const partial = structuredClone(s);
partial.behavior.behaviorOverrides[0].values[0].value++;
assert.notEqual(basis(s), basis(partial));
const saved = structuredClone(s);
const run = L.consume(L.simulate(s, d.cases[0], 7)).run;
saved.levelDesign.runs.push(run);
assert.equal(basis(s), basis(saved));
saved.economy.ecScenarios.push({ ...scenario, id: 'saved', routeRunId: run.id, routeCaseId: '' });
const copy = structuredClone(saved);
copy.behavior = off.behavior;
assert.equal(basis(saved, 'saved'), basis(copy, 'saved'));
assert.notEqual(basis(saved, scenario.id), basis(copy, scenario.id));
copy.levelDesign.runs = [];
assert.notEqual(basis(saved, 'saved'), basis(copy, 'saved'));
const join = SB.joinWalk;
try {
  delete SB.joinWalk;
  const { rows } = EC.experiments(s, a.ecBatches[0]);
  assert(rows.every((r) => !r.valid && r.reason.includes('实例行为未加载')));
  assert.equal(EC.verifyExperiment(a.ecCases[0], rows).status, 'unverified');
} finally {
  SB.joinWalk = join;
}
console.log('PASS 走查报告与实时用例分别判断版本，缺少联动模块时样本不计为有效');

suite(async (browser) => {
  const { p, ld, input, done } = await open(browser, { viewport: { width: 1780, height: 960 } });
  // A file URL runs slices on the main thread. Let the worker fetch the real scripts from a test origin.
  await p.context().route('https://joint.test/**', (route) => {
    const file = new URL(route.request().url()).pathname.slice(1);
    if (!/^(?:assets\/)?[\w.-]+$/.test(file)) return route.abort();
    return route.fulfill({ path: path.resolve(__dirname, '..', file) });
  });
  await p.goto('https://joint.test/index.html');
  await ready(p);
  const points = structuredClone(s);
  const b = points.behavior, id = b.behaviorPlans[0].id;
  const l = SB.input(b, id, '起点', 'point', { x: 3, y: 5 });
  const r = SB.input(b, id, '终点', 'point', { y: 5, x: 3 });
  Object.assign(b.transitions[0], { inputId: l.id, compareId: r.id, op: 'eq' });
  for (const [state, balance] of [[s, 50], [off, 70], [P.normalize(points), 50]]) {
    const actual = await p.evaluate(async (project) => {
      const spec = project.economy.ecBatches[0], test = project.economy.ecCases[0];
      const quick = EC.experiments(project, spec).rows;
      const id = await EC.tasks.submit('joint', 'experiments', project, spec);
      for (let i = 0; i < 200; i++) {
        const meta = (await EC.tasks.history('joint')).find((m) => m.id === id);
        if (meta.state === 'failed') throw Error(meta.reason);
        if (meta.state === 'done') break;
        await new Promise((resolve) => setTimeout(resolve, 50));
      }
      const { meta, rows, payload } = await EC.tasks.read(id);
      const rerun = EC.campaign(payload.design, spec.scenarioId, EC.experimentOptions(spec, 1));
      const detail = await EC.tasks.sample(id, 1);
      return {
        method: meta.method, count: meta.totals.valid, same: JSON.stringify(quick) === JSON.stringify(rows),
        batch: rows.map((r) => r.balance), verdict: EC.verifyExperiment(test, rows).status,
        replay: rerun.rounds[0].run.balances.get(spec.stockId),
        trace: JSON.stringify(detail.events) === JSON.stringify(rerun.events)
      };
    }, state);
    assert.deepEqual(actual, {
      method: 'worker', count: 4, same: true, batch: Array(4).fill(balance),
      verdict: balance === 50 ? 'passed' : 'failed', replay: balance, trace: true
    });
  }
  console.log('PASS 警报开关、坐标比较、后台四个样本与单次复算、验证和事件明细一致');
  const old = await p.evaluate(async ({ design, off, frozen }) => {
    const spec = design.economy.ecBatches[0];
    const meta = {
      kind: 'task', engine: 'experiments', method: 'worker', state: 'paused', done: 1, total: spec.runs,
      chunks: 1, kept: 0, project: 'legacy', revision: 1
    };
    const block = [0, { start: 0, rows: [{ sample: 1, balance: 70 }] }];
    async function saved(id, project, fields = {}, task = {}) {
      const payload = { version: 1, engine: meta.engine, design: project, spec, ...task };
      await EC.records.save({ ...meta, id, ...fields }, payload, [block]);
      return !!(await EC.tasks.read(id)).jointWarning;
    }
    const warned = await saved('worker', design);
    let blocked = false;
    try {
      await EC.tasks.control('worker', 'resume');
    } catch (e) {
      blocked = e.message.includes('旧版后台推演');
    }
    const { rows, meta: after } = await EC.tasks.archive('worker');
    const study = structuredClone(design);
    study.economy.ecStudies = [{ id: 'study', batchId: spec.id }];
    const compare = { engine: 'comparisons', attributes: { candidate: design }, spec: { ...spec, groups: [{ spec }] } };
    const archived = { spec: { ...spec, scenarioId: 'saved' } };
    const missing = structuredClone(design);
    delete missing.levelDesign.cases;
    const inactive = structuredClone(design);
    inactive.levelDesign.cases[0].enabled = false;
    return {
      warned, blocked, balance: rows[0].balance, revision: after.revision,
      study: await saved('study', study, {}, { engine: 'studies', spec: { runs: spec.runs, studyId: 'study' } }),
      candidate: await saved('candidate', off, {}, compare),
      clean: [
        await saved('off', off), await saved('slices', design, { method: 'slices' }),
        await saved('new', design, { jointVersion: 1 }), await saved('archived', frozen, {}, archived),
        await saved('missing', missing), await saved('inactive', inactive),
        await saved('prior', { ...design, behavior: undefined })
      ]
    };
  }, { design: s, off, frozen: saved });
  assert.deepEqual(old, {
    warned: true, blocked: true, balance: 70, revision: 1, study: true, candidate: true, clean: Array(7).fill(false)
  });
  console.log('PASS 仅提示实际执行过联合走查的旧后台任务，禁止混算，历史样本仍可读取和下载');
  await upload(p, s);
  await p.getByText(/已打开工程文件/).waitFor();
  await activate(p, 'economy');
  await p.selectOption('[name=ecDesk]', 'experiments');
  await p.click('#economy-tools [data-lab=batch-start]');
  const task = p.locator('[data-task-state=done]').first();
  await task.waitFor();
  await p.evaluate(async (id) => {
    const meta = await EC.records.meta(id);
    delete meta.jointVersion;
    await EC.records.save(meta);
  }, await task.getAttribute('data-task'));
  await task.locator('[data-lab=batch-result]').first().click();
  assert.match(await p.innerText('.ec-batch-history'), /旧版后台推演漏算了实例行为/);
  await p.selectOption('[name=ecDesk]', 'simulation');
  const start = p.locator('#economy-tools [data-lab=sim-run]');
  await start.click();
  await p.locator('.ec-sim-tick').waitFor();
  await activate(p, 'level');
  await ld.click([52, 32]);
  await ld.cmd('behavior', (await ld.selected())[0].id);
  await input('joinWalk').uncheck();
  await activate(p, 'economy');
  assert.match(await start.innerText(), /用最新设计重跑/);
  assert.match(await p.innerText('.ec-sim-session'), /50 点/);
  await start.click();
  assert.doesNotMatch(await start.innerText(), /用最新设计重跑/);
  assert.match(await p.innerText('.ec-sim-session'), /70 点/);
  await done();
  console.log('PASS 取消实例参加走查时保留原数值并提示重跑，重跑后更新耗氧');
});

'use strict';
const assert = require('node:assert/strict');
if (process.env.KAPSULE_ECONOMY_PERF)
  bench().catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
async function bench() {
  const { chromium } = require('playwright'),
    { open, errors } = require('./foundation.cjs');
  const { sample, tab } = require('./economy-study-editor.cjs');
  const root = require('node:path').resolve(__dirname, '..');
  const b = await chromium.launch({ channel: 'chrome', args: ['--enable-precise-memory-info'] });
  try {
    const p = await open(b);
    await p.context().route('http://127.0.0.1:40006/**', (route) => {
      const file = new URL(route.request().url()).pathname.slice(1) || 'index.html';
      return /^(?:assets\/)?[\w.-]+$/.test(file) ? route.fulfill({ path: root + '/' + file }) : route.abort();
    });
    p.on('pageerror', (e) => console.log('page error', e.message));
    await p.goto('http://127.0.0.1:40006/');
    await p.waitForSelector('#app:not([inert])');
    await sample(p);
    const id = await p.evaluate(() => K.projectView.get().economy.ecStudies[1].id);
    await p.selectOption('[data-lab-field=studyChoose]', id);
    await p.click('#ec-content [data-lab=study-run]');
    await p.waitForSelector('[data-task-state=running] progress[value]:not([value="0"])', { timeout: 30000 });
    const key = await p.getAttribute('[data-task-state=running]', 'data-task');
    const pause = await p.evaluate(async (key) => {
      const start = performance.now();
      await EC.tasks.control(key, 'pause');
      const meta = await EC.records.meta(key);
      return { ms: performance.now() - start, state: meta.state };
    }, key);
    await p.waitForSelector('[data-task-state=paused]');
    assert(pause.ms < 1000);
    await p.click('[data-command=resume]');
    await tab(p, 'setup');
    await p.click('.ec-study-setup [data-lab=study-edit]');
    await p.fill('#ec-right [name=notes]', '运行中仍能编辑');
    await p.click('[data-lab-form=studySave] [type=submit]');
    await tab(p, 'queue');
    await p.waitForSelector('[data-task-state=done]', { timeout: 60000 });
    await p.click('[data-lab=study-result]');
    await p.waitForSelector('.ec-study-matrix');
    assert.match(await p.innerText('.ec-study-results'), /已有变化/);
    const report = await p.evaluate(async (key) => {
      const start = performance.now(),
        T = EC.tasks,
        R = EC.records;
      const { meta: m, payload, rows } = await T.read(key);
      const readMs = performance.now() - start;
      const { design: s, spec } = payload;
      const summary = EC.studySummary(EC.prepareStudy(s, spec.studyId), rows);
      const rate = s.economy.ecAdjustments[0];
      const task = EC.createAITask(s, {
        name: '回收',
        kind: 'tune',
        brief: '检查利润变化',
        studyId: spec.studyId,
        write: [{ k: 'ecAdjustments', id: rate.id, field: 'value' }]
      });
      const proposal = EC.previewProposal(s, task, {
        ...EC.taskMaterial(task).response,
        ecAdjustments: [{ id: rate.id, value: 84 }]
      });
      if (!proposal.allowed) throw Error(JSON.stringify([proposal.issues, proposal.blocked]));
      const setup = EC.trialSpec(s, task);
      const submit = () =>
        T.submit(m.project, 'comparisons', s, setup, {
          task,
          raw: proposal.raw,
          options: proposal.options,
          candidate: proposal.candidate
        });
      const next = await submit();
      const cancelStart = performance.now();
      await T.control(next, 'cancel');
      const cancelMs = performance.now() - cancelStart;
      const finish = new Promise((resolve, reject) => {
        const stop = T.listen((v) => {
          if (v.engine !== 'comparisons' || v.id === next) return;
          if (v.state === 'done') {
            stop();
            resolve(v);
          }
          if (v.state === 'failed') {
            stop();
            reject(Error(v.reason));
          }
        });
      });
      const time = performance.now(),
        id = await submit(),
        wroteMs = performance.now() - time;
      const trial = await finish;
      const proof = EC.trialEvidence(s, proposal, setup, (await T.read(id)).rows);
      const round = (n) => Math.round(n * 10) / 10;
      return {
        method: m.method,
        groups: rows.length,
        distinct: new Set(rows.map((r) => r.values.join(','))).size,
        passing: summary.passing,
        best: summary.best.values,
        mean: summary.best.metrics.profit,
        experiments: summary.experiments,
        studyMs: round(m.ms),
        readMs: round(readMs),
        studyBytes: m.bytes,
        submitMs: round(wroteMs),
        cancelMs: round(cancelMs),
        trialMs: round(trial.ms),
        trialBytes: trial.bytes,
        compared: proof.after.summary.total,
        pageHeapMiB: round(performance.memory.usedJSHeapSize / 1048576)
      };
    }, key);
    assert.equal(report.groups, 36);
    assert.equal(report.distinct, 36);
    assert.equal(report.experiments, 3600);
    assert.deepEqual(report.best, [150, 0.8, 50]);
    assert.equal(report.passing, 11);
    assert.equal(report.mean, 110.2);
    assert.equal(report.compared, 100);
    assert.equal(report.method, 'worker');
    assert(report.cancelMs < 1000);
    assert.deepEqual(errors, []);
    console.log(
      'PASS Worker pause, resume, edit and 3,600 real runs, paired 100-sample comparison',
      JSON.stringify({ ...report, pauseMs: Math.round(pause.ms * 10) / 10 })
    );
  } finally {
    await b.close();
  }
}

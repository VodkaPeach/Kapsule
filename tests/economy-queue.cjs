'use strict';
const { chromium, webkit } = require('playwright'),
  { open, errors, reload } = require('./foundation.cjs'),
  assert = require('node:assert/strict');
const history = (p) => p.evaluate(() => EC.tasks.history('ec-recovery'));
const record = async (p, id) => (await history(p)).find((r) => r.id === id);
const wait = async (p, id, state, limit = 12000) => {
  const start = Date.now();
  let snapshot;
  do {
    snapshot = await record(p, id);
    if (snapshot?.state === state) return snapshot;
    await p.waitForTimeout(15);
  } while (Date.now() - start < limit);
  assert.fail('Wanted ' + state + ' but found ' + JSON.stringify(snapshot));
};
const action = (p, id, act) => p.evaluate(([id, act]) => EC.tasks.control(id, act), [id, act]);
async function run(p) {
  await p.click('[data-area=economy]');
  await p.selectOption('[name=ecDesk]', 'simulation');
  await p.click('[data-lab=sim-example]');
  await p.click('[data-io=apply]');
  await p.waitForSelector('.ec-sim-setup');
  const submit = (runs, extra = {}) =>
    p.evaluate(
      async ({ runs, extra }) => {
        const data = K.projectView.get(),
          d = data.economy;
        const b = {
          name: '复查旧样本',
          scenarioId: d.ecScenarios[0].id,
          runs,
          rounds: 4,
          store: 'summary',
          ...extra
        };
        const id = await EC.tasks.submit('ec-recovery', 'experiments', data, b);
        b.runs = 1;
        return id;
      },
      { runs, extra }
    );
  const a = await submit(250, { store: 'specified', keepers: '1,88' }),
    b = await submit(5);
  assert.equal((await record(p, b)).state, 'queued');
  await p.evaluate(async (id) => {
    if ((await EC.tasks.history('ec-recovery')).some((r) => r.id === id && r.done > 0)) return;
    await new Promise((resolve) => {
      const stop = EC.tasks.listen((m) => {
        if (m.id === id && m.done) {
          stop();
          resolve();
        }
      });
    });
  }, a);
  const t = Date.now();
  await action(p, a, 'pause');
  const stopped = await wait(p, a, 'paused');
  assert(Date.now() - t < 1000);
  assert(stopped.done > 0 && stopped.done < 250);
  const small = await wait(p, b, 'done');
  assert.equal(small.done, 5);
  assert.equal(small.totals.rounds, 20);
  await reload(p);
  assert.equal((await record(p, a)).done, stopped.done);
  await action(p, a, 'resume');
  const full = await wait(p, a, 'done', 30000);
  assert.equal(full.done, 250);
  assert.equal(full.totals.rounds, 1000);
  const summary = await p.evaluate(async (id) => {
    const { payload, rows } = await EC.tasks.read(id),
      detail = await EC.tasks.sample(id, 88);
    const rerun = EC.campaign(
      payload.design,
      payload.spec.scenarioId,
      EC.experimentOptions(payload.spec, 88)
    );
    return {
      ids: rows.map((a) => a.sample),
      profit: rows[87].profit,
      check: rerun.stats.profit,
      equal: JSON.stringify(rerun.events) === JSON.stringify(detail.events)
    };
  }, a);
  assert.deepEqual(
    summary.ids,
    Array.from({ length: 250 }, (_, i) => i + 1)
  );
  assert.equal(summary.profit, summary.check);
  assert.equal(summary.equal, true);
  await action(p, a, 'pin');
  assert((await record(p, a)).pinned);
  const interrupted = await submit(300);
  await wait(p, interrupted, 'running');
  await p.waitForTimeout(130);
  await reload(p);
  const lost = await wait(p, interrupted, 'interrupted');
  assert(lost.done < 300);
  await action(p, interrupted, 'resume');
  const resumed = await wait(p, interrupted, 'done', 30000);
  assert.equal(resumed.totals.rounds, 1200);
  assert.equal(await p.evaluate(async (id) => (await EC.tasks.read(id)).rows.length, interrupted), 300);
  const cap = await submit(500, { budgetTime: 0.01 });
  const limited = await wait(p, cap, 'budget');
  assert(limited.done < 500);
  const next = await submit(750);
  await wait(p, next, 'running');
  const u = Date.now();
  await action(p, next, 'cancel');
  const canceled = await wait(p, next, 'canceled');
  assert(Date.now() - u < 1000);
  assert(canceled.done < 750);
  await action(p, cap, 'cancel');
  assert.equal((await record(p, cap)).state, 'canceled');
  await action(p, next, 'delete');
  assert.equal(await record(p, next), undefined);
  assert.equal((await record(p, a)).done, 250);
  console.log(
    'PASS browser queue, pause at ' +
      stopped.done +
      ', reload, exact sample #88, budget, cancellation and pinned history'
  );
}
(async () => {
  const b = await (process.env.LD_WEBKIT ? webkit : chromium).launch(
    process.env.LD_WEBKIT ? {} : { channel: 'chrome' }
  );
  try {
    const p = await open(b);
    await run(p);
    assert.deepEqual(errors, []);
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

'use strict';
const assert = require('node:assert/strict');
function stress(n = 100000) {
  const { X, blank } = require('./support/level-model.cjs'),
    E = window.EC;
  const base = blank(),
    s = X.commitData(base, X.preview(base, E.fleetMinimal()));
  const d = s.economy;
  d.ecRules[0].inputs[0].amount = 0.5;
  const plan = { ...d.ecBatches[0], runs: n, rounds: 100, store: 'summary' };
  let count = 0,
    rounds = 0,
    peak = 0;
  const start = performance.now();
  for (const row of E.experimentSeries(s, plan)) {
    if (!row) continue;
    assert.equal(row.valid, true);
    assert.equal(row.sample, ++count);
    assert.equal(row.balance, 30);
    assert.equal(row.seconds, 1000);
    assert.equal(row.statement.expense, 50);
    rounds += row.rounds;
    if (count % 100 === 0) peak = Math.max(peak, process.memoryUsage().heapUsed);
    if (count % 10000 === 0)
      console.log('STRESS marker', count, Math.round((performance.now() - start) / 1000) + 's');
  }
  assert.equal(count, n);
  assert.equal(rounds, n * 100);
  const ms = performance.now() - start;
  console.log(
    'STRESS complete',
    process.version,
    JSON.stringify({
      n,
      rounds,
      ms: Math.round(ms),
      roundsPerSecond: Math.round((rounds * 1000) / ms),
      heapMiB: Math.round(peak / 1048576)
    })
  );
}
if (process.env.KAPSULE_ECONOMY_STRESS) stress(Number(process.env.KAPSULE_ECONOMY_STRESS));

async function benchmark() {
  const { chromium } = require('playwright'),
    { open, errors } = require('./foundation.cjs');
  const root = require('node:path').resolve(__dirname, '..');
  const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-precise-memory-info'] });
  try {
    // Same-origin app fixture, including Worker script fetches, with no external network.
    const p = await open(browser),
      context = p.context();
    await context.route('http://127.0.0.1:40003/**', (route) => {
      const file = new URL(route.request().url()).pathname.slice(1) || 'index.html';
      if (!/^(?:assets\/)?[\w.-]+$/.test(file)) return route.abort();
      return route.fulfill({ path: root + '/' + file });
    });
    p.on('console', (m) => {
      if (m.type() === 'error') console.log('console', m.text().slice(0, 200));
    });
    await p.goto('http://127.0.0.1:40003/index.html');
    await p.waitForSelector('#app:not([inert])');
    await p.click('[data-area=economy]');
    await p.selectOption('[name=ecDesk]', 'simulation');
    await p.click('[data-lab=sim-example]');
    await p.click('[data-io=apply]');
    await p.waitForSelector('.ec-sim-setup');
    const report = await p.evaluate(async () => {
      const data = K.projectView.get(),
        d = data.economy,
        E = window.EC,
        project = 'formal';
      const spec = {
        name: '经营风险',
        scenarioId: d.ecScenarios[0].id,
        strategyId: d.ecStrategies[2].id,
        stockId: d.ecStocks.find((s) => s.name === '随身氧气瓶').id,
        accountIds: [d.ecModels[0].walletId],
        lowStock: 55,
        swingLimit: 500,
        runs: 1000,
        rounds: 30,
        store: 'typical'
      };
      let peak = 0;
      const measure = () => (peak = Math.max(peak, performance.memory.usedJSHeapSize));
      const just = async (id, fn) => {
        for (let i = 0; i < 12000; i++) {
          const m = (await E.tasks.history(project)).find((a) => a.id === id);
          if (m.state === 'failed') throw Error(m.reason);
          if (fn(m)) return m;
          measure();
          await new Promise((resolve) => setTimeout(resolve, 25));
        }
        throw Error('任务超时');
      };
      const now = () => performance.now(),
        round = (n) => Math.round(n * 10) / 10;
      const small = await E.tasks.submit(project, 'experiments', data, {
        ...spec,
        rounds: 10,
        runs: 100,
        store: 'summary'
      });
      const before = await just(small, (m) => m.state === 'done');
      if (before.method !== 'worker') throw Error('Expected background worker, got ' + before.method);
      const start = now();
      const id = await E.tasks.submit(project, 'experiments', data, spec);
      const save = round(now() - start);
      await just(id, (m) => m.done >= 10);
      const pause = now();
      await E.tasks.control(id, 'pause');
      const part = await just(id, (m) => m.state === 'paused');
      const pauseMs = round(now() - pause);
      const prior = await E.tasks.read(id);
      if (!prior.rows.length || prior.rows.length >= 1000) throw Error('pause did not retain a checkpoint');
      await E.tasks.control(id, 'resume');
      const result = await just(id, (m) => m.state === 'done'),
        elapsed = now() - start;
      const readAt = now(),
        { rows, payload } = await E.tasks.read(id);
      const readMs = round(now() - readAt);
      measure();
      const stamps = [];
      for (const sample of [1, part.done, part.done + 1, 317, 1000]) {
        const replay = E.campaign(payload.design, spec.scenarioId, E.experimentOptions(spec, sample));
        const a = rows[sample - 1];
        if (replay.stats.wallet !== a.wallet || replay.stop.kind !== a.stop)
          throw Error('bad replay ' + sample);
        stamps.push(a.wallet);
      }
      const cleanup = await E.tasks.submit(project, 'experiments', data, spec);
      await just(cleanup, (m) => m.done > 0);
      const cancel = now();
      await E.tasks.control(cleanup, 'cancel');
      await just(cleanup, (m) => m.state === 'canceled');
      const { valid, rounds, stops } = E.experimentSummary(rows),
        p = E.estimate(rows, 'interrupted');
      const stopped = rows.find((r) => r.interrupted);
      return {
        small: { rounds: before.totals.rounds, ms: round(before.ms), bytes: before.bytes },
        runs: rows.length,
        valid,
        rounds,
        stops,
        checkpoint: part.done,
        stamps,
        firstShortage: [stopped?.sample, stopped?.rounds],
        wallet: E.estimate(rows, 'wallet').mean,
        rate: p.mean,
        lower: p.lower,
        upper: p.upper,
        method: result.method,
        save,
        readMs,
        bytes: result.bytes,
        designBytes: E.records.bytes(payload.design),
        peakMiB: round(peak / 1048576),
        elapsedMs: round(elapsed),
        computeMs: round(result.ms),
        roundsPerSecond: Math.round((rounds * 1000) / elapsed),
        pauseMs,
        cancelMs: round(now() - cancel)
      };
    });
    console.log('Worker campaign', browser.version(), JSON.stringify(report));
    assert.equal(report.valid, 1000);
    assert.equal(report.runs, 1000);
    assert(report.rounds < 30000 && report.rounds > 20000);
    assert(report.pauseMs < 1000 && report.cancelMs < 1000);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
}
if (process.env.KAPSULE_ECONOMY_PERF)
  benchmark().catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });

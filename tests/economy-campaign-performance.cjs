'use strict';
// Measure the actual shipment, its rendering and the IndexedDB checkpoint separately.
const { chromium } = require('playwright'),
  { open, errors } = require('./foundation.cjs'),
  assert = require('node:assert/strict');
async function main() {
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    const p = await open(browser);
    await p.click('[data-area=economy]');
    await p.selectOption('[name=ecDesk]', 'simulation');
    await p.click('#economy-tools [data-lab=sim-example]');
    await p.click('[data-io=apply]');
    await p.waitForSelector('.ec-sim-setup', { timeout: 5000 });
    const result = await p.evaluate(async () => {
      const now = () => performance.now(),
        s = K.projectView.get(),
        E = window.EC,
        q = s.economy.ecScenarios[0];
      const ctx = E.prepareExperiment(s, q.id);
      const report = {};
      let peak = 0;
      const heap = () => (peak = Math.max(peak, performance.memory?.usedJSHeapSize || 0));
      for (const compact of [false, true]) {
        E.runExperiment(ctx, { compact, rounds: 10 });
        const t = now();
        let events = 0,
          rounds = 0;
        for (let sample = 1; sample <= 10; sample++) {
          const r = E.runExperiment(ctx, { sample, rounds: 30, compact });
          if (r.stop.kind !== 'rounds') throw Error(r.stop.reason);
          events += r.last.position + 1;
          rounds += r.rounds.length;
          heap();
        }
        report[compact ? 'summary' : 'journal'] = {
          rounds,
          events,
          roundsPerSec: Math.round((1000 * rounds) / (now() - t))
        };
      }
      const snapshot = E.records.copyDesign(s);
      const data = { design: snapshot, scenarioId: q.id, options: { sample: 1, rounds: 30 }, index: 72 };
      const t = now(),
        m = await E.records.save(
          { project: 'fixture', id: 'qa', name: 'readback', kind: 'checkpoint' },
          data
        );
      report.saveMs = +(now() - t).toFixed(1);
      report.bytes = m.bytes;
      const t2 = now(),
        read = await E.records.load(m.id);
      const r = E.campaign(read.design, read.scenarioId, read.options);
      if (r.rounds.length !== 30) throw Error('Lost progress');
      report.loadAndReplayMs = +(now() - t2).toFixed(1);
      await E.records.remove(m.id);
      const click = (selector) => document.querySelector(selector).click();
      click('#economy-tools [data-lab=sim-run]');
      const latencies = [];
      for (let i = 0; i < 50; i++) {
        const t = now();
        click('[data-lab=sim-step][data-id="-1"]');
        document.querySelector('.ec-sim-rule').getBoundingClientRect();
        latencies.push(now() - t);
        heap();
      }
      report.stepP95 = +latencies.sort((a, b) => a - b)[47].toFixed(1);
      report.peakHeapMiB = +(peak / 1048576).toFixed(1);
      return report;
    });
    assert.equal(result.journal.events, result.summary.events);
    console.log('Campaign', browser.version(), JSON.stringify(result));
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
}
if (process.env.KAPSULE_ECONOMY_PERF)
  main().catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });

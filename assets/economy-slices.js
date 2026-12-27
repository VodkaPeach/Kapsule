'use strict';
(() => {
  const E = window.EC;
  const taskEngines = {
    experiments: (payload, start) => E.experimentSeries(payload.design, payload.spec, start)
  };
  function detailsFor(payload) {
    const { spec, design } = payload;
    const keep = E.sampleIds(spec.store === 'specified' ? spec.keepers : '');
    let ctx;
    return (row) => {
      const i = row.sample - (spec.firstSample ?? 1);
      const record = {
        summary: false,
        full: true,
        typical: i === 0 || i === Math.floor(spec.runs / 2) || i === spec.runs - 1,
        specified: keep.has(row.sample),
        anomaly: !row.valid || row.interrupted || row.incidents.length
      }[spec.store || 'typical'];
      if (!record) return;
      ctx ??= E.prepareExperiment(design, spec.scenarioId, E.experimentOptions(spec));
      const run = E.runExperiment(ctx, { sample: row.sample });
      E.check(
        row.stop === run.stop.kind && row.profit === run.stats.profit && row.wallet === run.stats.wallet,
        '样本 ' + row.sample + ' 复算出现差异，请保留原进度'
      );
      return { sample: row.sample, seed: run.seed, stop: run.stop, events: run.events };
    };
  }
  function taskSlices(payload, start = 0) {
    const { spec, version, engine } = payload;
    E.check(version === 1 && Object.hasOwn(taskEngines, engine), '无法继续这个版本的任务，请另行重跑');
    E.check(Number.isSafeInteger(start) && start >= 0 && start <= spec.runs, '进度不在任务范围内');
    const iterator = taskEngines[engine](payload, start);
    const replay = engine === 'experiments' ? detailsFor(payload) : null;
    function take(budget = 50, maximum = 48) {
      const rows = [],
        details = [];
      const begin = performance.now();
      let done = false,
        eventCount = 0;
      do {
        const step = iterator.next();
        if (step.done) {
          done = true;
          break;
        }
        if (!step.value) continue;
        const row = step.value,
          record = replay?.(row);
        rows.push(row);
        if (record) {
          details.push(record);
          eventCount += record.events.length;
        }
        if (eventCount >= 500 || rows.length >= maximum) break;
      } while (performance.now() - begin < budget);
      return { rows, details, done, ms: performance.now() - begin };
    }
    return { take };
  }
  Object.assign(E, { taskEngines, taskSlices });
})();

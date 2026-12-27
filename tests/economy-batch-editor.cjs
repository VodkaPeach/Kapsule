'use strict';
const { chromium, webkit } = require('playwright'),
  { open, errors, ready, reload } = require('./foundation.cjs'),
  assert = require('node:assert/strict');
const shot = (key, id) => '[data-lab="' + key + '"]' + (id == null ? '' : '[data-id="' + id + '"]');
const act = (p, k, id) =>
  p
    .locator(shot(k, id) + ':visible')
    .first()
    .click();
const tab = (p, id) => p.click('#ec-bar ' + shot('batch-tab', id));
const design = (p) => p.evaluate(() => K.projectView.get().economy);
const form = '#ec-right [data-lab-form=batchSave]';
async function sample(p) {
  await p.click('[data-area=economy]');
  await p.selectOption('[name=ecDesk]', 'experiments');
  await p.click('#economy-tools [data-lab=batch-example]');
  await p.click('[data-io=apply]');
  await p.waitForSelector('.ec-batch-setup');
}
async function save(p) {
  await p.click(form + ' [type=submit]');
  assert.equal((await p.locator('#ec-right .ec-error').allTextContents()).join(''), '');
}
async function check(p) {
  await sample(p);
  const old = await design(p);
  assert.equal(old.ecBatches.length, 3);
  assert.match(await p.innerText('.ec-batch-setup'), /30,?000/);
  await act(p, 'batch-edit', old.ecBatches[0].id);
  await p.fill(form + ' [name=runs]', '20');
  await save(p);
  assert.equal((await design(p)).ecBatches[0].runs, 20);
  await p.click('#btn-undo');
  assert.deepEqual(await design(p), old);
  await p.click('#btn-redo');
  await p.click('#economy-tools [data-lab=batch-start]');
  await p.waitForSelector('[data-task-state=done]', { timeout: 30000 });
  assert.match(await p.innerText('.ec-batch-task'), /575/);
  await act(p, 'batch-result');
  await p.waitForSelector('.ec-batch-report');
  assert.match(await p.innerText('.ec-batch-report'), /5(?:\.0+)?%/);
  assert.match(await p.innerText('.ec-batch-report'), /暂时短缺/);
  console.log('PASS batch input, undo/redo, 20 × 30 with one early stop and frozen report');
  for (const type of [
    'trend',
    'histogram',
    'cdf',
    'box',
    'scatter',
    'retention',
    'waterfall',
    'flow',
    'stages'
  ]) {
    await p.selectOption('[data-lab-field=chartType]', type);
    const graph = p.locator('.ec-batch-chart svg').first();
    assert(await graph.isVisible());
    assert(!/NaN|Infinity|undefined/.test(await graph.innerHTML()));
    if (type === 'flow') {
      const widths = await graph.locator('path').evaluateAll((paths) =>
        paths.map((p) => {
          const nums = p
            .getAttribute('d')
            .match(/-?[\d.]+(?:e[+-]?\d+)?/g)
            .map(Number);
          return [nums.at(-1) - nums[1], nums[8]];
        })
      );
      assert(widths.length >= 3);
      for (const [source, target] of widths)
        assert(Math.abs(source - target) < 1e-6, 'flow width must be proportional at both ends');
    }
    assert((await graph.getAttribute('aria-label')).length > 3);
  }
  await p.selectOption('[data-lab-field=chartType]', 'trend');
  await p.selectOption('[data-lab-field=chartMetric]', 'profit');
  await p.selectOption('[data-lab-field=chartStat]', 'mean');
  await p.selectOption('[data-lab-field=chartFilter]', 'interrupted');
  assert.match(await p.innerText('.ec-batch-chart'), /1 次/);
  await act(p, 'batch-filtered');
  assert.match(await p.innerText('.ec-batch-samples'), /样本 13/);
  await act(p, 'batch-replay', 13);
  await p.waitForSelector('.ec-sim-session');
  assert.match(await p.innerText('.ec-sim-session'), /暂时短缺|还差/);
  await p.selectOption('[name=ecDesk]', 'experiments');
  await tab(p, 'audit');
  await p.waitForSelector('.ec-batch-findings');
  assert.match(await p.innerText('.ec-batch-findings'), /随身氧气瓶/);
  await p.locator('.ec-batch-findings [data-lab=batch-replay]').first().click();
  await p.waitForSelector('.ec-sim-session');
  console.log('PASS nine chart templates, cohort filter, exact replay from sample 13 and an audit finding');
  await p.selectOption('[name=ecDesk]', 'experiments');
  await tab(p, 'samples');
  await act(p, 'batch-inspect', 13);
  await act(p, 'batch-regression', 13);
  assert.equal(await p.inputValue(form + ' [name=target]'), '0');
  assert.equal(await p.inputValue(form + ' [name=sample]'), '13');
  await save(p);
  const d = await design(p),
    test = d.ecCases.at(-1);
  assert.equal(test.kind, 'seeded');
  assert.equal(test.seed, 'wreck-17');
  assert.equal(test.sample, 13);
  assert.equal(test.strategyId, d.ecBatches[0].strategyId);
  const validate = async (t, status) => {
    await act(p, 'batch-test', t.id);
    await p.waitForSelector('.ec-batch-task.ec-batch-selected[data-task-state=done]', { timeout: 30000 });
    await p.click('.ec-batch-selected [data-lab=batch-result]');
    await p.waitForSelector('.ec-batch-validation [data-status=' + status + ']');
    assert.match(await p.innerText('.ec-batch-validation'), new RegExp(t.name));
  };
  await validate(test, 'passed');
  await act(p, 'batch-replay', 13);
  await p.waitForSelector('.ec-sim-session');
  assert.match(await p.innerText('.ec-sim-session'), /暂时短缺|还差/);
  await p.selectOption('[name=ecDesk]', 'experiments');
  await tab(p, 'queue');
  const archive = await Promise.all([
    p.waitForEvent('download'),
    p.click('.ec-batch-selected [data-command=archive]')
  ]).then((result) => result[0]);
  const json = JSON.parse(require('node:fs').readFileSync(await archive.path(), 'utf8'));
  assert.equal(json.rows.length, 1);
  assert.equal(json.details[0].sample, 13);
  assert(json.details[0].events.length > 10);
  await archive.delete();
  await p.click('.ec-batch-selected [data-command=pin]');
  await p.waitForSelector('.ec-batch-selected:has-text("已保留")');
  await tab(p, 'setup');
  await act(p, 'batch-pick', d.ecBatches[2].id);
  await tab(p, 'audit');
  assert.match(await p.innerText('.ec-batch-findings'), /循环增产/);
  assert.match(await p.innerText('.ec-batch-findings'), /规则可证/);
  await act(p, 'batch-accept');
  assert.match(await p.innerText('.ec-batch-findings'), /已保留/);
  await tab(p, 'setup');
  await validate(d.ecCases[3], 'failed');
  assert.match(await p.innerText('.ec-batch-validation'), /结果 3/);
  await tab(p, 'queue');
  await p.click('.ec-batch-task:last-of-type [data-lab=batch-result]');
  await p.waitForSelector('.ec-batch-report');
  assert.match(await p.innerText('.ec-batch-history'), /旧设计/);
  assert.match(await p.innerText('.ec-batch-report'), /575/);
  await tab(p, 'audit');
  assert.match(await p.innerText('.ec-batch-validation'), /需要 1000 个有效读数/);
  console.log(
    'PASS seeded regression saved from sample 13, archive, protection, fixed counterexample, stale alert and statistical evidence gap'
  );
}
module.exports = { sample, shot, act, tab, design, form, save };
if (require.main === module)
  (async () => {
    const b = await (process.env.LD_WEBKIT ? webkit : chromium).launch(
      process.env.LD_WEBKIT ? {} : { channel: 'chrome' }
    );
    try {
      const p = await open(b);
      p.setDefaultTimeout(5000);
      await check(p);
      assert.deepEqual(errors, []);
    } finally {
      await b.close();
    }
  })().catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });

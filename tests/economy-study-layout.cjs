'use strict';
const assert = require('node:assert/strict'),
  path = require('node:path'),
  { pathToFileURL } = require('node:url');
const { chromium, webkit } = require('playwright'),
  { open, ready, errors } = require('./foundation.cjs'),
  { sample, act, tab, form, save, run } = require('./economy-study-editor.cjs'),
  { create, inspect, packet, trial } = require('./economy-request-editor.cjs');
const shots = process.env.KAPSULE_ECONOMY_SHOTS,
  engine = process.env.LD_WEBKIT ? webkit : chromium;
async function layout(p) {
  await sample(p);
  await p.click('[data-area=graph]');
  await p.addStyleTag({ content: '.brand{visibility:hidden}' });
  await p.evaluate(() => {
    const d = K.projectView.get().economy;
    d.ecStudies[0].name = '订货批次 · 最小可接受的废旧金属综合回收率';
    d.ecGoals[0].name = '每日除去加工和损耗至少保留 150 金币';
    d.ecGoals[1].name = '实际入账至少 150 金币';
    d.ecBatches[3].name = '工坊 · 按交付量检查回收率';
    d.ecDefinitions.find((a) => a.name === '回收率').name = '分拣及回收率';
    d.ecDefinitions.find((a) => a.name === '补给费用').name = '固定加工费';
    d.ecStudies[0].notes = '只出售一批，按实际入账核对预计收益。';
  });
  await p.click('[data-area=economy]');
  await p.selectOption('[name=ecDesk]', 'studies');
  await run(p);
  await act(p, 'study-pick-row', '10');
  const task = await create(p);
  const rate = task.design.ecAdjustments[0];
  const raw = packet(task, rate, 84);
  raw.analysis = '按加工费和回收比例估算。';
  await inspect(p, raw);
  await trial(p, 'passed');
  const issues = [];
  for (const theme of ['light', 'dark']) {
    await p.evaluate((t) => (document.documentElement.dataset.theme = t), theme);
    for (const [width, height] of [
      [1440, 900],
      [1280, 800],
      [1024, 768],
      [820, 1180],
      [640, 360],
      [390, 844],
      [320, 640]
    ]) {
      await p.setViewportSize({ width, height });
      for (const key of ['setup', 'results', 'compare', 'request', 'queue']) {
        await tab(p, key);
        const problems = await p.evaluate(() => {
          const list = [];
          for (const s of [
            '#economy-tools',
            '#ec-bar',
            '#ec-left',
            '#ec-right',
            '#ec-content',
            '.ec-batch-body',
            '.ec-study-setup',
            '.ec-study-results',
            '.ec-study-compare',
            '.ec-request-packet',
            '.ec-request-preview',
            '.ec-request-verdict',
            '.ec-request-op',
            '.ec-study-sensitivity',
            '.ec-batch-facts',
            '.ec-batch-line',
            '.ec-batch-report',
            '.ec-batch-chart',
            '.ec-batch-plot[data-plot=numeric]',
            '.ec-inspect'
          ]) {
            const a = document.querySelector(s);
            if (a?.clientWidth && a.scrollWidth > a.clientWidth + 3)
              list.push([s, a.scrollWidth - a.clientWidth]);
          }
          if (document.documentElement.scrollWidth > innerWidth + 1) list.push('page overflow');
          if (document.querySelector('.ec-batch-body')?.clientHeight < 36) list.push('no space for results');
          for (const el of document.querySelectorAll('.ec-batch-tabs button')) {
            const r = el.getBoundingClientRect();
            if (r.right > innerWidth || r.left < 0) list.push('unreachable tab ' + el.textContent);
          }
          return list;
        });
        const name = 'study-' + theme + '-' + width + '-' + key;
        if (problems.length) issues.push([name, problems]);
        if (shots && (problems.length || [1280, 390, 320].includes(width)))
          await p.screenshot({ path: path.join(shots, name + '.png') });
      }
    }
  }
  assert.deepEqual(issues, []);
  console.log('PASS seven sizes 320–1440 × five tabs × two themes with a workshop rename and no brand');
}
async function mobile(b) {
  const ctx = await b.newContext({
    hasTouch: true,
    viewport: { width: 390, height: 844 },
    reducedMotion: 'reduce'
  });
  try {
    const p = await ctx.newPage();
    p.setDefaultTimeout(5000);
    p.on('pageerror', (e) => errors.push(e));
    const tap = (q) => p.locator(q).first().tap();
    await p.goto(pathToFileURL(path.resolve(__dirname, '../index.html')).href);
    await ready(p);
    await tap('[data-area=economy]');
    await p.selectOption('[name=ecDesk]', 'studies');
    await tap('#economy-tools [data-lab=more-tools]');
    await tap('#ec-right [data-lab=study-example]');
    await tap('[data-io=apply]');
    await tap('.ec-study-setup [data-lab=study-edit]');
    await p.fill(form('studySave') + ' [name=limit]', '16');
    await tap(form('studySave') + ' [type=submit]');
    await tap('.ec-study-setup [data-lab=study-run]');
    await tap('.ec-study-proof [data-lab=study-pick-row]');
    await tap('.ec-study-compare [data-lab=study-request]');
    await tap(form('requestSave') + ' [type=submit]');
    await tap('.ec-request-packet [data-lab=request-sample]');
    await tap('.ec-request-preview [data-lab=request-trial]');
    await p.waitForSelector('.ec-request-verdict[data-status=passed]');
    await tap('[data-lab=request-apply]');
    await p.waitForFunction(() => K.projectView.get().economy.ecAdjustments[0].value === 84);
    await tap('#btn-undo');
    await p.waitForFunction(() => K.projectView.get().economy.ecAdjustments[0].value === 75);
    console.log('PASS touch edit, search, compare, local example, independent verification and undo');
  } finally {
    await ctx.close();
  }
}
(async () => {
  const b = await engine.launch(process.env.LD_WEBKIT ? {} : { channel: 'chrome' });
  try {
    const p = await open(b);
    p.setDefaultTimeout(6000);
    await layout(p);
    await mobile(b);
    assert.deepEqual(errors, []);
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

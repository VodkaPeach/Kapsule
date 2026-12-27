'use strict';
const assert = require('node:assert/strict'),
  path = require('node:path'),
  { pathToFileURL } = require('node:url');
const { chromium, webkit } = require('playwright'),
  { open, ready, errors } = require('./foundation.cjs'),
  { sample, act, tab, form, save } = require('./economy-batch-editor.cjs');
const shots = process.env.KAPSULE_ECONOMY_SHOTS,
  engine = process.env.LD_WEBKIT ? webkit : chromium;
async function layout(p) {
  await sample(p);
  await p.click('[data-area=graph]');
  await p.addStyleTag({ content: '.brand{visibility:hidden}' });
  await p.evaluate(() => {
    const d = K.projectView.get().economy;
    d.ecBatches[0].name = '回收加工厂 · 高负荷批量拆解与再加工的连续经营风险';
    d.ecCases[0].name = '首批订单完成后的账面结余能否达到计划值';
    d.ecStrategies[1].name = '优先满足大型加急订单并保持原料流转';
    d.ecStocks.find((a) => a.name === '随身氧气瓶').name = '精炼助剂储罐';
    d.ecRules.find((a) => a.name === '出售遗物').name = '转卖本次回收保留下来的可拆卸机械部件';
  });
  await p.click('[data-area=economy]');
  await p.selectOption('[name=ecDesk]', 'experiments');
  await act(p, 'batch-edit');
  await p.fill(form + ' [name=runs]', '20');
  await save(p);
  await p.click('#economy-tools [data-lab=batch-start]');
  await p.waitForSelector('[data-task-state=done]', { timeout: 25000 });
  await act(p, 'batch-result');
  await p.waitForSelector('.ec-batch-report');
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
      for (const key of ['setup', 'queue', 'report', 'samples', 'audit']) {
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
            '.ec-batch-setup',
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
        const name = 'batch-' + theme + '-' + width + '-' + key;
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
    await p.selectOption('[name=ecDesk]', 'experiments');
    await tap('#economy-tools [data-lab=more-tools]');
    await tap('#ec-right [data-lab=batch-example]');
    await tap('[data-io=apply]');
    await p.waitForSelector('.ec-batch-setup');
    await tap('.ec-batch-setup [data-lab=batch-edit]');
    await p.fill(form + ' [name=runs]', '20');
    await tap(form + ' [type=submit]');
    await tap('.ec-batch-setup [data-lab=batch-start]');
    await p.waitForSelector('[data-task-state=done]', { timeout: 25000 });
    await tap('.ec-batch-task [data-lab=batch-result]');
    await p.selectOption('[data-lab-field=chartType]', 'histogram');
    await tap('.ec-batch-plot g[data-id="13"]');
    await p.waitForSelector('.ec-sim-session');
    assert.match(await p.innerText('.ec-sim-session'), /样本 13/);
    console.log('PASS touch-only navigation, configure and run, tap a histogram bin and replay');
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

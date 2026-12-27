'use strict';
const assert = require('node:assert/strict'),
  path = require('node:path'),
  { pathToFileURL } = require('node:url');
const { chromium, webkit } = require('playwright'),
  { ready, open, errors } = require('./foundation.cjs');
const sizes = [
  [1440, 900],
  [1280, 800],
  [1024, 768],
  [820, 1180],
  [640, 360],
  [390, 844],
  [320, 640]
];
const engine = process.env.LD_WEBKIT ? webkit : chromium,
  shots = process.env.KAPSULE_ECONOMY_SHOTS;
const choose = (p, id) => p.selectOption('[name=ecDesk]', id);
async function load(p, touch = false) {
  const tap = (q) => (touch ? p.locator(q).first().tap() : p.click(q));
  await tap('[data-area=economy]');
  await choose(p, 'simulation');
  if (touch) await tap('#economy-tools [data-lab=more-tools]');
  await tap((touch ? '#ec-right' : '#economy-tools') + ' [data-lab=sim-example]');
  await tap('[data-io=apply]');
  await p.waitForSelector('.ec-sim-setup');
}
async function layout(p) {
  await load(p);
  await p.click('[data-area=graph]');
  await p.addStyleTag({ content: '.brand{visibility:hidden}' });
  await p.evaluate(() => {
    const d = K.projectView.get().economy;
    d.ecScenarios[0].name = '远洋设备回收与维修 · 连续六次出航的经营条件';
    d.ecStrategies[1].name = '重视时间但保留应急余量的船长';
    d.ecWatches[0].name = '回收作业中的剩余氧气与备份储量';
    d.ecRules.find((a) => a.name === '出售遗物').name = '转卖本次回收保留下来的可拆卸机械部件';
  });
  await p.click('[data-area=economy]');
  await choose(p, 'simulation');
  await p.click('#economy-tools [data-lab=sim-compare]');
  await p.locator('.ec-sim-comparisons [data-lab=sim-branch]').filter({ hasText: '船长' }).click();
  await p.locator('.ec-sim-row').filter({ hasText: '可拆卸' }).click();
  const issues = [];
  for (const theme of ['light', 'dark']) {
    await p.evaluate((t) => (document.documentElement.dataset.theme = t), theme);
    for (const [width, height] of sizes) {
      await p.setViewportSize({ width, height });
      for (const kind of ['setup', 'timeline', 'compare', 'records']) {
        await p.click('#ec-bar [data-id=' + kind + ']');
        if (kind === 'records') await p.waitForSelector('.ec-sim-body');
        const errors = await p.evaluate((kind) => {
          const list = [];
          for (const q of [
            '#economy-tools',
            '#ec-bar',
            '#ec-left',
            '#ec-right',
            '#ec-content',
            '.ec-sim-body',
            '.ec-sim-controls',
            '.ec-sim-tick',
            '.ec-sim-row',
            '.ec-sim-active',
            '.ec-inspect'
          ]) {
            const a = document.querySelector(q);
            if (a?.clientWidth && a.scrollWidth > a.clientWidth + 3)
              list.push([q, a.scrollWidth - a.clientWidth]);
          }
          if (document.documentElement.scrollWidth > innerWidth + 1) list.push('page overflow');
          if (document.querySelector('.ec-sim-body')?.clientHeight < 36) list.push('body unusable');
          if (kind === 'timeline' && !document.querySelector('.ec-sim-row.selected'))
            list.push('no selected event');
          if (kind === 'timeline')
            for (const el of document.querySelectorAll('.ec-sim-controls button,.ec-sim-controls select')) {
              const b = el.getBoundingClientRect();
              if (b.width && (b.bottom > innerHeight || b.right > innerWidth))
                list.push('control out of view ' + el.textContent);
            }
          return list;
        }, kind);
        const label = [theme, width, kind].join('-');
        if (errors.length) issues.push([label, ...errors]);
        if (shots && (errors.length || ([1280, 390].includes(width) && kind !== 'records')))
          await p.screenshot({ path: path.join(shots, 'sim-' + label + '.png') });
      }
    }
  }
  assert.deepEqual(issues, []);
  console.log('PASS simulator at 320 to 1440, four tabs, two themes and blind workshop rename');
}
async function mobile(b) {
  const ctx = await b.newContext({
    hasTouch: true,
    viewport: { width: 390, height: 844 },
    reducedMotion: 'reduce'
  });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(e));
  p.setDefaultTimeout(5000);
  try {
    await p.goto(pathToFileURL(path.resolve(__dirname, '../index.html')).href);
    await ready(p);
    await load(p, true);
    const tap = (q) => p.locator(q).first().tap();
    await tap('.ec-sim-setup [data-lab=sim-run]');
    assert(await p.isVisible('.ec-sim-session.ec-still'));
    await tap('.ec-sim-rounds button');
    await p.selectOption('[data-lab-field=simStride]', 'round');
    await tap('[data-lab=sim-step][data-id="1"]');
    assert.match(await p.innerText('.ec-sim-tick'), /第 2/);
    await tap('[data-lab=sim-inspect]');
    assert(await p.isVisible('#ec-right'));
    await tap('#ec-right [data-lab=close]');
    await tap('[data-lab=sim-edit-run]');
    await p.selectOption('[data-lab-form=simIntervention] [name=stockId]', { label: '随身氧气瓶' });
    await p.fill('[data-lab-form=simIntervention] [name=amount]', '5');
    await tap('[data-lab-form=simIntervention] [type=submit]');
    assert.match(await p.innerText('.ec-sim-branch-title'), /补入/);
    assert.match(await p.innerText('.ec-sim-readings'), /85 点/);
    await tap('#ec-bar [data-id=compare]');
    assert.equal(await p.locator('.ec-sim-comparisons section').count(), 2);
    console.log('PASS touch run, reduced motion, round stepping, more detail, intervention and compare');
  } finally {
    await ctx.close();
  }
}
(async () => {
  const b = await engine.launch(process.env.LD_WEBKIT ? {} : { channel: 'chrome' });
  try {
    await mobile(b);
    const p = await open(b);
    p.setDefaultTimeout(5000);
    await layout(p);
    assert.deepEqual(errors, []);
  } finally {
    await b.close();
  }
})();

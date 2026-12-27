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
const snap = async (p, name) => {
  if (shots) await p.screenshot({ path: path.join(shots, 'lab-' + name + '.png') });
};
const view = (p, v) => p.selectOption('[name=ecDesk]', v);
async function sample(p, touch = false) {
  const click = (sel) => (touch ? p.locator(sel).first().tap() : p.click(sel));
  await click('[data-area=economy]');
  await view(p, 'ecTables');
  await click('#ec-content [data-lab=sample]');
  await click('[data-io=apply]');
  await p.waitForSelector('.ec-grid');
}
async function run(p) {
  await sample(p);
  await p.click('[data-area=graph]');
  await p.addStyleTag({ content: '.brand{visibility:hidden}' });
  await p.evaluate(() => {
    const d = K.projectView.get().economy;
    d.ecModels[0].name = '维修工坊 · 旧机拆卸和回收成本核算';
    d.ecTables[0].name = '不同批次与交付数量的成本预测';
    d.ecCurves[0].name = '积压工时与配件损耗的关系';
    d.ecPlans[0].name = '高峰期加急交付新报价';
    d.ecColumns[1].name = '采购成本上浮比例';
  });
  await p.click('[data-area=economy]');
  const issues = [];
  for (const theme of ['light', 'dark']) {
    await p.evaluate((t) => (document.documentElement.dataset.theme = t), theme);
    for (const [width, height] of sizes) {
      await p.setViewportSize({ width, height });
      await p.waitForTimeout(100);
      for (const key of ['ecTables', 'ecCurves', 'ecPlans', 'deps']) {
        await view(p, key);
        const label = theme + '-' + width + '-' + key;
        await p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
        if (key === 'ecPlans') await p.locator('.ec-pin').first().scrollIntoViewIfNeeded();
        const problems = await p.evaluate((view) => {
          const problems = [],
            $ = (q) => document.querySelector(q);
          if (
            document.scrollingElement.scrollWidth > innerWidth ||
            document.scrollingElement.scrollHeight > innerHeight
          )
            problems.push('page scroll');
          const needed = {
            ecTables: '.ec-grid',
            ecCurves: 'svg.ec-plot',
            ecPlans: '.ec-pin',
            deps: '#ec-content'
          };
          for (const q of ['[name=ecDesk]', '#ec-content', needed[view]]) {
            const a = $(q)?.getBoundingClientRect();
            if (
              !a ||
              a.width < 20 ||
              a.height < 20 ||
              a.bottom < 0 ||
              a.top > innerHeight ||
              a.left > innerWidth ||
              a.right <= 0
            )
              problems.push(q + ' unavailable ' + (a && [a.left, a.top, a.width, a.height]));
          }
          for (const q of [
            '#ec-left',
            '#ec-right',
            '#ec-content',
            '#ec-bar',
            '.ec-formula-line',
            '.ec-grid-foot',
            '.ec-inspect',
            '.ec-pin'
          ]) {
            const a = $(q);
            if (a?.clientWidth && a.scrollWidth > a.clientWidth + 2)
              problems.push(q + ' x overflow ' + (a.scrollWidth - a.clientWidth));
          }
          return problems;
        }, key);
        if (problems.length) issues.push([label, ...problems]);
        if (problems.length || [320, 390, 640, 1280, 1440].includes(width)) await snap(p, label);
      }
    }
  }
  assert.deepEqual(issues, []);
  console.log(
    'PASS grid, linked curves, tuning and dependencies in both themes at seven viewport sizes after blind rename'
  );
}
async function mobile(browser) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(e));
  p.setDefaultTimeout(5500);
  const tap = (q) => p.locator(q).first().tap(),
    get = () => p.evaluate(() => K.projectView.get().economy);
  try {
    await p.goto(pathToFileURL(path.resolve(__dirname, '../index.html')).href);
    await ready(p);
    await sample(p, true);
    await tap('#economy-tools [data-lab=more-tools]');
    assert(await p.isVisible('#ec-right [data-lab-field=model]'));
    await tap('#ec-right [data-lab=close]');
    const before = await get(),
      column = '[data-cell][data-r="2"][data-c="1"]';
    await tap(column);
    await p.fill('[data-ec-formula]', '1.45');
    await tap('[data-lab=cell-save]');
    assert.equal(await p.textContent(column), '1.45');
    await tap('#btn-undo');
    assert.deepEqual(await get(), before);
    await tap(column);
    await tap('[data-lab=inspect]');
    assert(await p.isVisible('#ec-right'));
    await tap('#ec-right [data-lab=close]');
    await view(p, 'ecCurves');
    const point = p.locator('[data-control]').nth(2);
    await point.tap();
    assert(await p.isVisible('#ec-right [data-lab=close]'));
    await tap('#ec-right [data-lab=close]');
    if (!process.env.LD_WEBKIT) {
      const box = await point.boundingBox(),
        x = box.x + box.width / 2,
        y = box.y + box.height / 2;
      const cdp = await ctx.newCDPSession(p);
      const touch = (type, dy) =>
        cdp.send('Input.dispatchTouchEvent', {
          type: 'touch' + type,
          touchPoints: dy == null ? [] : [{ x, y: y + dy, id: 1, radiusX: 3, radiusY: 3 }]
        });
      await touch('Start', 0);
      await touch('Move', -17);
      await touch('End');
      await p.waitForFunction(
        (base) => JSON.stringify(K.projectView.get().economy.ecCells) !== base,
        JSON.stringify(before.ecCells)
      );
      await tap('#btn-undo');
      assert.deepEqual(await get(), before);
    }
    await view(p, 'ecPlans');
    await tap('[data-lab=more]');
    assert.notDeepEqual(await get(), before);
    await tap('#btn-undo');
    assert.deepEqual(await get(), before);
    console.log(
      'PASS touch editing, inspection, ' +
        (process.env.LD_WEBKIT ? 'point selection' : 'point drag') +
        ', tuning and undo'
    );
  } catch (e) {
    await snap(p, 'mobile-error');
    throw e;
  } finally {
    await ctx.close();
  }
}
(async () => {
  const b = await engine.launch(process.env.LD_WEBKIT ? {} : { channel: 'chrome' });
  try {
    const p = await open(b);
    p.setDefaultTimeout(6500);
    await run(p);
    await p.context().close();
    await mobile(b);
    assert.deepEqual(errors, []);
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

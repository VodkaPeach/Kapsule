'use strict';
const { chromium, webkit } = require('playwright');
const { open, errors } = require('./foundation.cjs');
const assert = require('node:assert/strict');
const path = require('node:path');
const sizes = [
  [1440, 900],
  [1280, 800],
  [1024, 768],
  [820, 1180],
  [640, 360],
  [390, 844],
  [320, 640]
];
const shots = process.env.KAPSULE_ECONOMY_SHOTS;
const engine = process.env.LD_WEBKIT ? webkit : chromium;

async function inspect(p, view, label) {
  await p.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
  const issues = await p.evaluate((view) => {
    const $ = (s) => document.querySelector(s),
      errors = [];
    const inBox = (target, box) => {
      const el = $(target),
        parent = $(box);
      if (!el?.getClientRects().length) return errors.push('missing ' + target);
      const a = el.getBoundingClientRect(),
        b = parent.getBoundingClientRect();
      if (a.left < b.left - 1 || a.right > b.right + 1 || a.top < b.top - 1 || a.bottom > b.bottom + 1)
        errors.push(target + ' clipped in ' + box);
    };
    if (
      document.scrollingElement.scrollWidth > innerWidth ||
      document.scrollingElement.scrollHeight > innerHeight
    )
      errors.push('page scroll');
    inBox('[data-area=economy]', '.workspace-nav');
    inBox('#ec-bar [data-ec=run]', '#ec-bar');
    inBox('#ec-bar [data-ec=view][aria-pressed=true]', '#ec-bar');
    inBox('#ec-playback [data-ec=play]', '#ec-playback');
    if (innerHeight > 520) inBox('.ec-timeline [aria-pressed=true]', '.ec-timeline');
    for (const q of ['#ec-left', '#ec-right', '#ec-bar', '#ec-playback']) {
      const el = $(q);
      if (el.clientWidth && el.scrollWidth > el.clientWidth + 1)
        errors.push(q + ' overflow by ' + (el.scrollWidth - el.clientWidth));
    }
    const content = $('#ec-content');
    if (
      ((view === 'values' && content.clientWidth <= 600) ||
        (view === 'ledger' && content.clientWidth <= 780)) &&
      content.scrollWidth > content.clientWidth + 1
    )
      errors.push('unexpected horizontal scroll in ' + view);
    if (view === 'flow') {
      inBox('#ec-zoom', '#ec-stage');
      if ($('#ec-stage').clientHeight < 90) errors.push('canvas too short');
      if (innerHeight > 520) inBox('.ec-step-active', '#ec-stage');
    } else if (!$('#ec-content').clientHeight) errors.push('content not visible');
    return errors;
  }, view);
  if (shots) await p.screenshot({ path: path.join(shots, label + '-' + view + '.png') });
  assert.deepEqual(issues, [], label + ' ' + view + ' ' + issues.join(', '));
}
async function run(p) {
  await p.click('[data-area=economy]');
  await p.click('#ec-content [data-ec=example]');
  await p.click('[data-io=apply]');
  await p.waitForSelector('.ec-node');
  await p.click('[data-area=graph]');
  await p.addStyleTag({ content: '.brand{visibility:hidden}' });
  // Vary the domain vocabulary and lengths while keeping every identifier and calculation unchanged.
  await p.evaluate(() => {
    const s = K.projectView.get(),
      d = s.economy;
    d.ecModels[0].name = '维修工坊 · 旧机拆卸和回收成本核算';
    d.ecStocks.find((r) => r.name === '玩家钱包').name = '维修组本周可支用的周转资金';
    d.ecRules.find((r) => r.name === '出售遗物').name = '交付验收合格的组件';
    s.items.find((r) => r.title === '打捞遗物').title = '修复后的组件';
  });
  await p.click('[data-area=economy]');
  await p.click('#ec-bar [data-ec=run]');
  assert.match(await p.textContent('.ec-summary'), /\+155 金币/);
  assert.match(await p.textContent('#ec-content tbody'), /交付验收合格的组件/);
  for (const theme of ['light', 'dark']) {
    await p.evaluate((value) => (document.documentElement.dataset.theme = value), theme);
    for (const [width, height] of sizes) {
      const label = theme + '-' + width;
      await p.setViewportSize({ width, height });
      await p.waitForTimeout(120);
      for (const view of ['flow', 'values', 'order', 'ledger']) {
        await p.click('#ec-bar [data-ec=view][data-id=' + view + ']');
        await inspect(p, view, label);
      }
    }
  }
  console.log('PASS light/dark, 320–1440 px, four views, active step, long names and unchanged settlement');
}
(async () => {
  const b = await engine.launch(process.env.LD_WEBKIT ? {} : { channel: 'chrome' });
  try {
    await run(await open(b));
    assert.deepEqual(errors, []);
  } finally {
    await b.close();
  }
})();

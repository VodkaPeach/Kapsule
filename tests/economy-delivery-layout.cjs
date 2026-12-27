'use strict';
const { chromium, webkit } = require('playwright'),
  assert = require('node:assert/strict'),
  path = require('node:path'),
  { pathToFileURL } = require('node:url');
const { open, errors, ready } = require('./foundation.cjs');
const { sample, tab, act, control } = require('./economy-delivery-editor.cjs');
const shots = process.env.KAPSULE_ECONOMY_SHOTS;
async function layout(p) {
  await sample(p);
  await p.click('[data-area=graph]');
  await p.addStyleTag({ content: '.brand{visibility:hidden}' });
  await p.evaluate(() => {
    const d = K.projectView.get().economy;
    d.ecDeliveries[0].name = '旧设备加工与零件回收的跨平台结算差异';
    d.ecModels.at(-2).name = '旧设备拆卖 · 每一件合金配件向下取整';
    d.ecModels.at(-1).name = '旧设备批量出售 · 汇总全部回收款再取整';
    d.ecRules.at(-2).name = '分批拆分回收一组零件';
    d.ecRules.at(-1).name = '整体熔炼后回收一组零件';
  });
  await p.click('[data-area=economy]');
  await p.selectOption('[name=ecDesk]', 'delivery');
  assert.match(await p.innerText('.ec-delivery-title'), /旧设备加工/);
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
      for (const key of ['scope', 'preview', 'compare']) {
        await tab(p, key);
        if (key === 'scope') await p.waitForSelector('.ec-delivery-scope');
        if (key === 'preview') await p.waitForSelector('.ec-delivery-cases');
        if (key === 'compare') await p.waitForSelector('.ec-delivery-input');
        const problems = await p.evaluate(() => {
          const problems = [];
          for (const name of [
            '#economy-tools',
            '#ec-content',
            '#ec-left',
            '#ec-right',
            '#ec-bar',
            '.ec-delivery-body',
            '.ec-delivery-status',
            '.ec-delivery-title',
            '.ec-delivery-scope',
            '.ec-delivery-output',
            '.ec-delivery-cases',
            '.ec-delivery-maps',
            '.ec-delivery-input',
            '.ec-delivery-settings',
            '.ec-delivery-manifest',
            '.ec-inspect'
          ]) {
            const n = document.querySelector(name);
            if (n?.clientWidth && n.scrollWidth > n.clientWidth + 3)
              problems.push([name, n.scrollWidth - n.clientWidth]);
          }
          if (document.documentElement.scrollWidth > innerWidth + 1) problems.push('page');
          if (document.querySelector('.ec-delivery-body').clientHeight < 36)
            problems.push('no vertical room');
          for (const n of document.querySelectorAll('#ec-bar .ec-tabs button')) {
            const r = n.getBoundingClientRect();
            if (r.right > innerWidth || r.left < 0) problems.push(n.innerText);
          }
          return problems;
        });
        const name = 'delivery-' + theme + '-' + width + '-' + key;
        if (problems.length) issues.push([name, problems]);
        if (shots && (problems.length || [1280, 390, 320].includes(width)))
          await p.screenshot({ path: path.join(shots, name + '.png') });
      }
    }
  }
  assert.deepEqual(issues, []);
  console.log(
    'PASS three delivery tabs × seven viewports 320–1440 × light and dark with renamed metal recycling and no brand'
  );
}
async function mobile(b) {
  const p = await b.newPage({
    hasTouch: true,
    viewport: { width: 390, height: 844 },
    reducedMotion: 'reduce'
  });
  p.on('pageerror', (e) => errors.push(e));
  p.setDefaultTimeout(6000);
  const tap = (s) => p.locator(s).first().tap();
  await p.goto(pathToFileURL(path.resolve(__dirname, '../index.html')).href);
  await ready(p);
  await tap('[data-area=economy]');
  await p.selectOption('[name=ecDesk]', 'delivery');
  await tap('#economy-tools [data-lab=more-tools]');
  await tap('#ec-right [data-lab=delivery-example]');
  await tap('[data-io=apply]');
  await tap('#ec-content [data-lab=delivery-settings]');
  await p.fill(control('name'), '手机核对');
  await tap('#ec-right [data-lab=delivery-save-as]');
  await p.waitForFunction(() => K.projectView.get().economy.ecDeliveries.at(-1).name === '手机核对');
  await tap('#ec-bar [data-id=preview]');
  await tap('.ec-delivery-receipt summary');
  await p.waitForSelector('.ec-delivery-receipt details[open]');
  await tap('.ec-delivery-cases [data-id=compare]');
  const [d] = await Promise.all([
    p.waitForEvent('download'),
    tap('.ec-delivery-input [data-lab=delivery-template]')
  ]);
  assert.equal(d.suggestedFilename(), '手机核对.economy.results.json');
  const raw = JSON.parse(await require('node:fs/promises').readFile(await d.path()));
  await d.delete();
  raw.cases[0].values.net = 28;
  await p.fill('[data-lab-field=deliveryText]', JSON.stringify(raw));
  await tap('.ec-delivery-input [data-lab=delivery-compare]');
  assert.match(await p.innerText('.ec-delivery-verdict'), /差值 \+1金币/);
  if (shots) await p.screenshot({ path: path.join(shots, 'delivery-touch-difference.png') });
  await tap('#ec-bar [data-id=scope]');
  await tap('[data-lab=delivery-list]');
  await p.selectOption('[data-lab-field=deliveryList]', 'ecResources');
  await tap('.ec-delivery-manifest [data-lab=delivery-exclude]');
  await tap('.ec-delivery-manifest [data-lab=delivery-restore]');
  await tap('#btn-undo');
  assert.equal(await p.evaluate(() => K.projectView.get().economy.ecDeliveries.length), 2);
  await p.close();
  console.log('PASS touch settings, template, actual difference, exclude/restore dependency and undo');
}
(async () => {
  const b = await (process.env.LD_WEBKIT ? webkit : chromium).launch(
    process.env.LD_WEBKIT ? {} : { channel: 'chrome' }
  );
  try {
    await layout(await open(b));
    await mobile(b);
    assert.deepEqual(errors, []);
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

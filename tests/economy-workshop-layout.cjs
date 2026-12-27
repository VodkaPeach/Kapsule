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
  await choose(p, 'workshop');
  if (touch) await tap('#economy-tools [data-lab=more-tools]');
  await tap((touch ? '#ec-right' : '#economy-tools') + ' [data-lab=op-sample]');
  await tap('[data-io=apply]');
  await p.waitForSelector('.ec-workshop');
}
async function layout(p) {
  await load(p);
  await p.click('[data-area=graph]');
  await p.addStyleTag({ content: '.brand{visibility:hidden}' });
  await p.evaluate(() => {
    const d = K.projectView.get().economy;
    d.ecModels[0].name = '维修工坊 · 港口旧设备拆解与再利用成本核对';
    d.ecRecipes[0].name = '提取一批可用于维修的替换零件';
    d.ecStores[0].name = '码头仓库与新区物资调度处';
    d.ecRules[0].name = '支付远航和临时租赁设备产生的费用';
    d.ecOffers[0].name = '回收备用的零件和旧零件';
  });
  await p.click('[data-area=economy]');
  const issues = [];
  for (const theme of ['light', 'dark']) {
    await p.evaluate((t) => (document.documentElement.dataset.theme = t), theme);
    for (const [width, height] of sizes) {
      await p.setViewportSize({ width, height });
      await choose(p, 'workshop');
      for (const kind of [
        'ecRecipes',
        'ecStores',
        'ecDrops',
        'ecBins',
        'ecEndings',
        'ecPorts',
        'ecZones',
        'flow',
        'order',
        'rules',
        'ledger'
      ]) {
        if (kind === 'flow') await choose(p, 'flow');
        else if (kind.startsWith('ec')) await p.selectOption('[data-lab-field=opGroup]', kind);
        else await p.click('#ec-bar [data-ec=view][data-id=' + kind + ']');
        const label = theme + '-' + width + '-' + kind;
        await p.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))));
        const failed = await p.evaluate((kind) => {
          const issues = [];
          if (
            document.scrollingElement.scrollWidth > innerWidth ||
            document.scrollingElement.scrollHeight > innerHeight
          )
            issues.push('page overflow');
          for (const q of [
            '#ec-bar',
            '#ec-left',
            '#ec-right',
            '#ec-content',
            '.ec-workshop',
            '.ec-order',
            '.ec-rules',
            '.ec-inspect',
            '.ec-lab-tools:has([data-lab-field=opGroup])'
          ]) {
            const a = document.querySelector(q);
            if (
              a?.clientWidth &&
              a.scrollWidth > a.clientWidth + 2 &&
              !(kind === 'ledger' && q === '#ec-content' && a.clientWidth > 780)
            )
              issues.push(q + ' x overflow ' + (a.scrollWidth - a.clientWidth));
          }
          const root = document.querySelector(
            kind === 'flow' ? '#ec-stage' : kind.startsWith('ec') ? '.ec-workshop' : '#ec-content'
          );
          if (!root || root.clientHeight < 36 || root.clientWidth < 40) issues.push('no content area');
          return issues;
        }, kind);
        if (failed.length) issues.push([label, ...failed]);
        if (
          shots &&
          (failed.length ||
            ([390, 1280].includes(width) &&
              ['ecBins', 'ecStores', 'ecRecipes', 'order', 'rules', 'flow'].includes(kind)))
        )
          await p.screenshot({ path: path.join(shots, 'ops-' + label + '.png') });
      }
    }
  }
  assert.deepEqual(issues, []);
  console.log(
    'PASS seven operating groups, graph, execution, rule list and journal, 320–1440, blind rename in light and dark'
  );
}
async function mobile(b) {
  const ctx = await b.newContext({ hasTouch: true, viewport: { width: 390, height: 844 } });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(e));
  p.setDefaultTimeout(6000);
  try {
    await p.goto(pathToFileURL(path.resolve(__dirname, '../index.html')).href);
    await ready(p);
    await load(p, true);
    const tap = (sel) => p.locator(sel).first().tap();
    await p.selectOption('[data-lab-field=opGroup]', 'ecStores');
    await tap('#ec-content [data-lab=op-edit][data-k=ecPrices]');
    assert(await p.isVisible('#ec-right'));
    await p.fill('#ec-right [name=fixedFee]', '5');
    await tap('#ec-right [type=submit]');
    assert.match(await p.innerText('.ec-work-profit'), /130/);
    await tap('#btn-undo');
    await tap('[data-lab=home]');
    await tap('#ec-bar [data-id=rules]');
    await tap('[data-lab-field=rulePick]');
    await tap('[data-lab=rule-batch]');
    await p.fill('[name=tag]', '报价');
    await tap('.ec-batch-rules [type=submit]');
    assert.equal(await p.evaluate(() => K.projectView.get().economy.ecRules[0].tags[0]), '报价');
    await tap('#btn-undo');
    await tap('#ec-bar [data-id=flow]');
    await tap('[data-lab=map-toggle]');
    await p.selectOption('#ec-map-tools [name=kind]', 'stocks');
    await tap('[data-lab-form=mapFilter] [type=submit]');
    assert.equal(await p.locator('.ec-node[data-k=ecRules]').count(), 0);
    await tap('[data-lab=map-clear]');
    await tap('#ec-map-tools [data-lab=map-toggle]');
    assert((await p.locator('.ec-node[data-k=ecRules]').count()) > 0);
    console.log('PASS touch drawer, fee change, batch selection, undo, filter and clear');
  } finally {
    await ctx.close();
  }
}
(async () => {
  const b = await engine.launch(process.env.LD_WEBKIT ? {} : { channel: 'chrome' });
  try {
    await mobile(b);
    await layout(await open(b));
    assert.deepEqual(errors, []);
  } finally {
    await b.close();
  }
})();

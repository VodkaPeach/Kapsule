'use strict';
const { chromium, webkit } = require('playwright'),
  assert = require('node:assert/strict');
const { open, errors, reload, saved } = require('./foundation.cjs');
const engine = process.env.LD_WEBKIT ? webkit : chromium;
const action = (k, kind) => '[data-lab="' + k + '"]' + (kind ? '[data-k="' + kind + '"]' : '');
const pick = (p, k) => p.selectOption('[data-lab-field=opGroup]', k);
const view = (p, id) => p.click('#ec-bar [data-ec=view][data-id=' + id + ']');
const right = '#ec-right form[data-lab-form=opRecord]';
const get = (p) => p.evaluate(() => K.projectView.get().economy);
const run = (p) =>
  p.evaluate(() => {
    const s = K.projectView.get(),
      z = EC.simulate(EC.scene(s));
    return { net: z.last.net, wallet: z.last.wallet, issues: z.issues, time: z.last.time };
  });
const save = async (p, form = right) => {
  await p.click(form + ' [type=submit]');
  assert.equal((await p.locator('#ec-right .ec-error').allTextContents()).join(''), '');
};
const set = (p, k, v) => p.fill(right + ' [name=' + k + ']', String(v));
const select = (p, k, label) => p.selectOption(right + ' [name=' + k + ']', { label });
const sample = async (p) => {
  await p.click('[data-area=economy]');
  await p.selectOption('[name=ecDesk]', 'workshop');
  await p.click('#economy-tools ' + action('op-sample'));
  await p.waitForSelector('.ec-import');
  await p.click('[data-io=apply]');
  await p.waitForSelector('.ec-workshop');
};
async function workshop(p) {
  await sample(p);
  const base = await get(p);
  assert.deepEqual(await run(p), { net: 135, wallet: 635, issues: [], time: 70 });
  await set(p, 'duration', 12);
  await save(p);
  assert.equal((await get(p)).ecRecipes[0].duration, 12);
  await p.click('#btn-undo');
  assert.deepEqual(await get(p), base);
  await p
    .locator('#ec-content ' + action('op-add', 'ecParts'))
    .last()
    .click();
  assert.equal(await p.inputValue(right + ' [name=side]'), 'give');
  await select(p, 'resourceId', '钛合金');
  await set(p, 'amount', 1);
  await save(p);
  assert.equal((await get(p)).ecParts.length, base.ecParts.length + 1);
  await p.click('#btn-undo');
  await pick(p, 'ecStores');
  assert.match(await p.textContent('.ec-workshop'), /本次成交 255/);
  await p
    .locator('#ec-content ' + action('op-edit', 'ecPrices'))
    .first()
    .click();
  await set(p, 'fixedFee', 5);
  await save(p);
  assert.equal((await run(p)).net, 130);
  await p.click('#btn-undo');
  assert.deepEqual(await get(p), base);
  await pick(p, 'ecDrops');
  await p.click('#ec-content ' + action('op-edit', 'ecDrops') + ':text("展开")');
  assert.match(await p.textContent('.ec-workshop'), /5%/);
  await pick(p, 'ecBins');
  await set(p, 'maxWeight', 3);
  await save(p);
  assert.match((await run(p)).issues[0].reason, /千克/);
  await p.click('#btn-undo');
  assert.deepEqual(await get(p), base);
  await pick(p, 'ecEndings');
  await p
    .locator('#ec-content ' + action('op-edit', 'ecDisposals'))
    .first()
    .click();
  assert.equal(await p.inputValue(right + ' [name=method]'), 'move');
  await pick(p, 'ecPorts');
  await p
    .locator('#ec-content ' + action('op-edit', 'ecLinks'))
    .last()
    .click();
  assert.equal(
    await p.inputValue(right + ' [name=definitionId]'),
    base.ecDefinitions.find((a) => a.name === '维修预算').id
  );
  await p.click(action('home'));
  assert.equal(await p.locator('.ec-node').filter({ hasText: '玩家钱包' }).count(), 3);
  await view(p, 'rules');
  await p.locator('.ec-rule-summary [data-ec=pick]').filter({ hasText: '加购氧气' }).click();
  assert.match(await p.textContent('#ec-right'), /等待手动操作/);
  assert.doesNotMatch(await p.textContent('#ec-right'), /undefined|NaN/);
  assert.equal(await p.locator('#ec-right [data-ec=go-step]').count(), 0);
  await p.fill('[data-lab-field=ruleSearch]', '钱包');
  assert((await p.locator('.ec-rule-summary').count()) >= 1);
  await p.fill('[data-lab-field=ruleSearch]', '');
  await p.selectOption('[data-lab-field=ruleKind]', 'craft');
  await p.click(action('rule-all'));
  await p.click(action('rule-batch'));
  await p.fill('.ec-batch-rules [name=tag]', '车间');
  await p.fill('.ec-batch-rules [name=priority]', '7');
  await p.click('.ec-batch-rules [type=submit]');
  assert.equal((await get(p)).ecRules.filter((a) => a.tags?.includes('车间') && a.priority === 7).length, 2);
  await p.click('#btn-undo');
  assert.deepEqual(await get(p), base);
  await p.locator('.ec-rule-summary [data-ec=pick]').first().click();
  const recipe = await p.inputValue('#ec-form [name=recipeId]');
  await p.fill('#ec-form [name=times]', '2');
  await save(p, '#ec-form');
  assert.equal((await get(p)).ecRules.find((a) => a.recipeId === recipe).times, 2);
  assert.match((await run(p)).issues[0].reason, /废金属/);
  await p.click('#btn-undo');
  await view(p, 'order');
  await p.locator(action('branch')).first().click();
  assert.equal(await p.inputValue('#ec-form [name=kind]'), 'result');
  await view(p, 'flow');
  await p.locator('.ec-node[data-node]').filter({ hasText: '玩家钱包' }).first().click();
  await p.click(action('map-toggle'));
  await p.check('#ec-map-tools [name=locked]');
  await p.check('#ec-map-tools [name=favorite]');
  await p.fill('#ec-map-tools [name=tags]', '出航');
  await p.click('[data-lab-form=mapNode] [type=submit]');
  const locked = (await get(p)).ecNodes.find((a) => a.locked);
  assert.equal(locked.tags[0], '出航');
  await p.click('[data-lab=map-lay][data-id=horizontal]');
  assert.deepEqual(
    (await get(p)).ecNodes.find((a) => a.id === locked.id),
    locked
  );
  await p.click('#btn-undo');
  await p.locator('#ec-map-tools summary').filter({ hasText: '筛选与路径' }).click();
  await p.selectOption('[data-lab-form=mapFilter] [name=kind]', 'favorite');
  await p.click('[data-lab-form=mapFilter] [type=submit]');
  assert.equal(await p.locator('.ec-node[data-node]').count(), 1);
  await p.click(action('map-clear'));
  await p.click(action('map-toggle-mini'));
  assert(await p.isVisible('#ec-minimap'));
  await p.click('#ec-minimap');
  await p.click(action('map-toggle'));
  await p.click('[data-ec=fit-all]');
  await p.locator('[data-ec-zone] button').first().click();
  assert((await get(p)).ecZones[0].collapsed);
  assert.equal((await run(p)).net, 135);
  await p.click('#btn-undo');
  await p.click('#btn-undo');
  assert.deepEqual(await get(p), base);
  await view(p, 'ledger');
  assert.match(await p.textContent('.ec-summary'), /635/);
  await saved(p);
  await reload(p);
  assert.deepEqual(await get(p), base);
  assert.equal((await run(p)).net, 135);
  console.log(
    'PASS workshop object editing, conditions, links, flow, batch undo, shared stock, filtering, pinning, grouping, saved reopen'
  );
}

async function empty(p) {
  await p.click('[data-area=economy]');
  await p.selectOption('[name=ecDesk]', 'workshop');
  await p.click('#ec-content ' + action('op-add', 'ecRecipes'));
  await set(p, 'name', '拆解木箱');
  await select(p, 'process', '分解');
  await set(p, 'duration', 15);
  await save(p);
  assert.equal((await get(p)).ecRecipes[0].process, 'break');
  await pick(p, 'ecStores');
  await p.click('#ec-content ' + action('op-add', 'ecStores'));
  await set(p, 'name', '码头');
  await save(p);
  assert.equal((await get(p)).ecStores[0].name, '码头');
  await pick(p, 'ecDrops');
  await p.click('#ec-content ' + action('op-add', 'ecDrops'));
  await set(p, 'name', '补给箱');
  await save(p);
  await p.click('#ec-content ' + action('op-add', 'ecRewards'));
  await set(p, 'name', '空箱');
  await set(p, 'weight', 2);
  await save(p);
  assert.equal((await get(p)).ecRewards[0].weight, 2);
  console.log('PASS blank workspace starts from shared recipe, store and reward table');
}
(async () => {
  const b = await engine.launch(process.env.LD_WEBKIT ? {} : { channel: 'chrome' });
  try {
    await workshop(await open(b));
    await empty(await open(b));
    assert.deepEqual(errors, []);
  } finally {
    await b.close();
  }
})();

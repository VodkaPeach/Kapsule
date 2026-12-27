'use strict';
const { chromium, webkit } = require('playwright'),
  assert = require('node:assert/strict'),
  path = require('node:path');
const { open, reload, errors, saved } = require('./foundation.cjs');
const engine = process.env.LD_WEBKIT ? webkit : chromium;
const input = '[data-ec-formula]';
const button = (key, id) => '[data-lab="' + key + '"]' + (id !== undefined ? '[data-id="' + id + '"]' : '');
const field = (k) => '[data-lab-field="' + k + '"]';
const cell = (r, c) => '[data-position="0"] [data-cell][data-r="' + r + '"][data-c="' + c + '"]';
const form = (key) => '#ec-right form[data-lab-form="' + key + '"]';
const data = (p) => p.evaluate(() => K.projectView.get().economy);
const view = (p, key) => p.selectOption('[name=ecDesk]', key);
const choose = (p, k, label) => p.selectOption(field(k), { label });
const shotRoot = process.env.KAPSULE_ECONOMY_SHOTS;
const shot = async (p, name) => {
  if (shotRoot) await p.screenshot({ path: path.join(shotRoot, 'lab-' + name + '.png') });
};
async function example(p) {
  await p.click('[data-area=economy]');
  await view(p, 'ecTables');
  await p.click('#economy-tools ' + button('sample'));
  await p.waitForSelector('.ec-import');
  assert.match(await p.textContent('#exchange'), /数值改动/);
  await p.click('[data-io=apply]');
  await p.waitForSelector('.ec-grid');
}
async function submit(p, key) {
  await p.click(form(key) + ' [type=submit]');
  const message = await p.locator('#ec-right .ec-error').allTextContents();
  assert.equal(message.join(''), '');
}
async function edit(p, r, c, value) {
  await p.click(cell(r, c));
  await p.fill(input, String(value));
  await p.press(input, 'Enter');
}
async function verify(p) {
  await example(p);
  const original = await data(p);
  assert.equal(await p.textContent(cell(2, 1)), '1.3');
  await p.dblclick(cell(2, 1));
  await p.fill('.ec-editing', '1.4');
  await p.press('.ec-editing', 'Tab');
  assert.equal(await p.textContent(cell(2, 1)), '1.4');
  assert.equal(await p.getAttribute(cell(2, 2), 'aria-selected'), 'true');
  assert.equal(await p.textContent(cell(2, 3) + ' .ec-cell-value'), '49');
  await p.click('#btn-undo');
  assert.deepEqual(await data(p), original);
  await p.click('#btn-redo');
  assert.equal(await p.textContent(cell(2, 1)), '1.4');
  await p.click(cell(2, 1));
  await p.keyboard.type('1.35');
  await p.keyboard.press('Enter');
  assert.equal(await p.textContent(cell(2, 1)), '1.35');
  await p.click(cell(1, 1));
  await p.click(cell(3, 1), { modifiers: ['Shift'] });
  assert.equal(await p.locator('[data-cell][aria-selected=true]').count(), 3);
  await p.click('#ec-content ' + button('batch'));
  await p.selectOption(form('batch') + ' [name=operation]', 'series');
  await p.fill(form('batch') + ' [name=value]', '1.15');
  await p.fill(form('batch') + ' [name=increment]', '0.2');
  await submit(p, 'batch');
  assert.match(await p.innerText('#ec-right'), /2 处修改[\s\S]*跳过 1 个相同值/);
  assert.equal(await p.textContent(cell(2, 1)), '1.35');
  await p.click(button('apply-grid'));
  assert.equal(await p.textContent(cell(3, 1)), '1.55');
  await p.click('#btn-undo');
  assert.equal(await p.textContent(cell(3, 1)), '1.6');
  await p.click(cell(0, 2));
  await p.click(cell(2, 2), { modifiers: ['Shift'] });
  await p.click(button('copy-region'));
  await p.click(cell(2, 2));
  await p.click('#ec-content ' + button('batch'));
  await p.click(button('paste-region'));
  await p.click(button('apply-grid'));
  assert.equal(await p.textContent(cell(4, 2)), '24');
  await p.click('#btn-undo');
  assert.equal(await p.textContent(cell(4, 2)), '8');
  await p.click(cell(0, 0));
  await p.click(button('sort-desc'));
  assert.equal(await p.textContent(cell(0, 0)), '40');
  await p.click(button('filter'));
  await p.fill(form('filter') + ' [name=search]', '1.35');
  await submit(p, 'filter');
  assert.equal(await p.locator('[data-cell]').count(), 4);
  await p.click(button('filter'));
  await p.click(button('clear-filter'));
  await choose(p, 'table', '潜水装备');
  await edit(p, 0, 0, '160');
  await choose(p, 'table', '装备采购价');
  assert.equal(await p.textContent(cell(0, 0)), '160');
  assert.equal(
    await p.evaluate(
      () =>
        K.projectView
          .get()
          .items.find((r) => r.title === '标准氧气瓶')
          .attrs.find((a) => a.key === '采购价').value
    ),
    '160'
  );
  await choose(p, 'table', '水深与耗氧');
  await p.click(button('layout'));
  await p.click(button('split', 2));
  await p.waitForSelector('[data-position="1"] svg.ec-plot');
  await shot(p, 'split');
  await p.click(button('lock', 0));
  await p.click(button('layout'));
  await p.click(button('split', 1));
  await view(p, 'ecCurves');
  await p.fill(field('read-x'), '20');
  assert.match(await p.textContent('.ec-curve-values'), /1.35 倍/);
  const point = p.locator('[data-control]').nth(2);
  await point.waitFor({ state: 'visible' });
  await p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  const box = await point.boundingBox(),
    x = box.x + box.width / 2,
    y = box.y + box.height / 2;
  await p.mouse.move(x, y);
  await p.mouse.down();
  await p.mouse.move(x, y - 24, { steps: 7 });
  await p.mouse.up();
  const moved = Number(await p.inputValue(form('point') + ' [name=amount]'));
  assert(moved > 1.35 && moved < 1.6, 'drag ' + moved);
  await p.click('#ec-content ' + button('compare'));
  await p
    .locator(form('compare') + ' label')
    .filter({ hasText: '匀速增长参考' })
    .locator('input')
    .check();
  await p.fill(form('compare') + ' [name=lo]', '1.2');
  await p.fill(form('compare') + ' [name=hi]', '1.6');
  await submit(p, 'compare');
  assert.match(await p.textContent('.ec-curve-values'), /差值/);
  await shot(p, 'compare');
  await p.click('#ec-content ' + button('sample-table'));
  await p.fill(form('sampling') + ' [name=steps]', '4');
  await submit(p, 'sampling');
  assert.equal((await data(p)).ecTables.length, 5);
  assert.equal(await p.textContent(cell(2, 1)), String(moved));
  await p.click('#btn-undo');
  assert.equal((await data(p)).ecTables.length, 4);
  await choose(p, 'table', '水深与耗氧');
  assert.equal(await p.textContent(cell(2, 1)), String(moved));
  await view(p, 'ecPlans');
  assert.match(await p.textContent('.ec-outcome'), /125 金币/);
  const rate = '.ec-pin input[type=number][aria-label=回收率]';
  await p.fill(rate, '84');
  assert.match(await p.textContent('.ec-outcome'), /152 金币/);
  await p.press(rate, 'Tab');
  assert.equal((await data(p)).ecDefinitions.find((a) => a.name === '回收率').value, 85);
  assert.equal((await data(p)).ecAdjustments[0].value, 84);
  await p.click('#ec-content ' + button('compare-plans'));
  await choose(p, 'comparison', '低压力方案');
  assert.match(await p.innerText('.ec-compare'), /185 金币/);
  await p.click(button('compare-plans'));
  await p.click('#ec-content ' + button('adopt'));
  await submit(p, 'adopt');
  assert.equal((await data(p)).ecDefinitions.find((a) => a.name === '回收率').value, 84);
  await p.click('#btn-undo');
  assert.equal((await data(p)).ecDefinitions.find((a) => a.name === '回收率').value, 85);
  await view(p, 'deps');
  await choose(p, 'dep-id', '耗氧需求');
  assert.match(await p.innerText('.ec-tree'), /水深耗氧/);
  await p.click(button('trace-direction', 'users'));
  assert.match(await p.innerText('.ec-tree'), /潜水耗氧/);
  const final = await data(p);
  await reload(p);
  assert.deepEqual(await data(p), final);
  console.log(
    'PASS editing, range, clipboard, sort/filter, shared capsule, split, control drag, sampling, tuning, apply, undo and reload'
  );
}
async function create(p) {
  await p.click('[data-area=economy]');
  await view(p, 'ecTables');
  await p.click('#ec-content ' + button('new', 'ecTables'));
  await p.fill(form('table') + ' [name=name]', '维护成本');
  await p.fill(form('table') + ' [name=count]', '3');
  await submit(p, 'table');
  await p.fill(form('column') + ' [name=name]', '成本');
  await submit(p, 'column');
  await edit(p, 0, 0, 20);
  await edit(p, 1, 0, 40);
  await edit(p, 2, 0, 60);
  await p.click(button('new-col'));
  await p.fill(form('column') + ' [name=name]', '总价');
  await p.fill(form('column') + ' [name=formula]', '[本行 · 维护成本 · 成本] * 3');
  await submit(p, 'column');
  assert.equal(await p.textContent(cell(2, 1) + ' .ec-cell-value'), '180');
  await p.click('#economy-tools ' + button('new', 'ecCurves'));
  await p.fill(form('curve') + ' [name=name]', '总价曲线');
  await submit(p, 'curve');
  assert.equal(await p.locator('.ec-control').count(), 3);
  await p.click('#ec-content ' + button('new', 'ecCurves'));
  await p.selectOption(field('origin'), 'formula');
  await p.fill(form('curve') + ' [name=name]', '折扣');
  await p.fill(form('curve') + ' [name=formula]', '[x] * 0.8');
  await submit(p, 'curve');
  await p.fill(field('read-x'), '20');
  assert.match(await p.innerText('.ec-curve-values'), /16/);
  await p.click(button('add-point'));
  await p.fill(form('point') + ' [name=at]', '20');
  await p.fill(form('point') + ' [name=amount]', '12');
  await submit(p, 'point');
  assert.match(await p.innerText('.ec-curve-values'), /12/);
  await p.click('#economy-tools ' + button('new', 'ecPlans'));
  await p.fill(form('plan') + ' [name=name]', '维护方案');
  await submit(p, 'plan');
  await p.click('#ec-content ' + button('new-adjust'));
  await p.selectOption(field('adjust-kind'), 'pointId');
  await p.fill(form('adjust') + ' [name=value]', '13');
  await submit(p, 'adjust');
  const d = await data(p);
  assert.equal(d.ecPlans.length, 1);
  assert.equal(d.ecAdjustments[0].value, 13);
  assert.equal(d.ecPoints[0].amount, 12);
  assert.equal(d.ecModels.length, 0);
  p.once('dialog', (dlg) => dlg.accept('维护备份'));
  await p.click('#economy-tools ' + button('snapshot'));
  await saved(p);
  assert.equal(await p.evaluate(() => K.projectView.get().snapshots[0].data.economy.ecPoints[0].amount), 12);
  console.log(
    'PASS independent table, column formula, table and expression curves, local exception, named plan, numeric snapshot without a model'
  );
}
(async () => {
  const browser = await engine.launch(process.env.LD_WEBKIT ? {} : { channel: 'chrome' });
  try {
    for (const fn of [verify, create]) {
      const p = await open(browser);
      try {
        await fn(p);
        await p.context().close();
      } catch (e) {
        await shot(p, 'error');
        console.error((await p.innerText('#ec-right')).slice(0, 650));
        throw e;
      }
    }
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
})();

'use strict';
const { chromium, webkit } = require('playwright');
const assert = require('node:assert/strict');
const { activate, open, saved, reload, download, upload, errors } = require('./foundation.cjs');
const fs = require('node:fs/promises');
const browserEngine = process.env.LD_WEBKIT ? webkit : chromium;
const data = (p) => p.evaluate(() => K.projectView.get());
const design = (p) => p.evaluate(() => K.projectView.get().economy);
const summary = (p) =>
  p.evaluate(() => {
    const s = K.projectView.get(),
      id = document.querySelector('[name=ecModel]')?.value;
    return EC.simulate(EC.scene(s, id)).last;
  });
const btn = (act, k = '') => '[data-ec="' + act + '"]' + (k ? '[data-k="' + k + '"]' : '');
const field = (k) => '#ec-form [name="' + k + '"]';
const view = (p, id) => p.click('#ec-bar [data-ec=view][data-id=' + id + ']');
const top = (p, k) => p.click('#economy-tools ' + btn('new', k));
const nav = (p) => activate(p, 'economy');
const stock = (p, name) => p.locator('.ec-node[data-node]').filter({ hasText: name }).first();
async function commit(p) {
  await p.click('#ec-form button[type=submit]');
  const error = await p
    .locator('#ec-form .ec-error')
    .first()
    .textContent({ timeout: 1000 })
    .catch(() => '');
  assert.equal(error, '');
}
async function example(p) {
  await nav(p);
  await p.click('#economy-tools ' + btn('example'));
  await p.locator('.ec-import').waitFor();
  assert.match(await p.textContent('.ec-import'), /净收益 \+155 金币/);
  await p.click('[data-io=apply]');
  await p.waitForSelector('.ec-node');
}
async function sample(p) {
  await nav(p);
  await p.click('#ec-content ' + btn('example'));
  await p.locator('.ec-import').waitFor();
  await p.keyboard.press('Escape');
  assert.equal((await design(p)).ecModels.length, 0);
  await example(p);
  const s = await data(p),
    d = s.economy;
  assert.equal(d.ecModels.length, 1);
  assert.equal(d.ecStocks.length, 4);
  assert.equal(s.instances.length, 0);
  assert.equal(s.snapshots[0].data.economy.ecModels.length, 0);
  assert.equal((await summary(p)).net, 155);
  await p.click('#btn-undo');
  assert.equal((await data(p)).items.length, 0);
  await p.click('#btn-redo');
  assert.deepEqual(await design(p), d);
  await p.click('.ec-timeline [data-id="4"]');
  assert.match(await p.textContent('.ec-metrics'), /钱包 400 金币.*估值 300 金币/);
  await p.click(btn('prev'));
  assert.match(await stock(p, '随身氧气瓶').innerText(), /85/);
  await p.click(btn('start'));
  assert.match(await stock(p, '随身氧气瓶').innerText(), /80/);
  await p.selectOption('[name=ecSpeed]', '4');
  await p.click(btn('play'));
  await p.waitForFunction(
    () => document.querySelector('.ec-timeline [aria-pressed=true]')?.dataset.id === '6'
  );
  await p.click(btn('run'));
  assert.match(
    await p.textContent('.ec-summary'),
    /总收入 255 金币.*总支出 100 金币.*净收益 \+155 金币.*钱包余额 655 金币/
  );
  assert.equal(await p.locator('#ec-content tbody tr').count(), 7);
  assert.match(await p.textContent('#ec-content tr[data-id="4"]'), /300估算 \+200/);
  await p.click('.ec-log-filter summary');
  await p.selectOption('[name=ecStock]', d.ecModels[0].walletId);
  assert.equal(await p.locator('#ec-content tbody tr').count(), 2);
  await p.selectOption('[name=ecEvent]', 'sale');
  assert.equal(await p.locator('#ec-content tbody tr').count(), 1);
  await p.click(btn('clear-log'));
  await p.click('#ec-content tr[data-id="2"]');
  assert.match(await p.textContent('.ec-trace'), /500 → 460 点.*80 → 120 点/);
  await p.click('#ec-right ' + btn('flow'));
  await p.click('#ec-zoom ' + btn('fit'));
  assert.deepEqual(await design(p), d);
  await stock(p, '出发补氧').click();
  await p.fill(field('inputsAmount'), '50');
  await p.click('#ec-right ' + btn('cancel'));
  assert.deepEqual(await design(p), d);
  await p.fill(field('inputsAmount'), '50');
  await commit(p);
  assert.match(await p.textContent('#ec-bar'), /异常/);
  await p.click('#ec-bar ' + btn('issue'));
  assert.match(await p.textContent('.ec-trace'), /容量/);
  await p.click('#btn-undo');
  assert.deepEqual(await design(p), d);
  await p.click('#economy-tools ' + btn('model'));
  await p.selectOption(field('outcome'), 'failure');
  await commit(p);
  assert.equal((await summary(p)).net, -100);
  await p.click('#btn-undo');
  await view(p, 'values');
  await p.locator('#ec-content button').filter({ hasText: '回收率' }).first().click();
  await p.locator('#ec-right summary').filter({ hasText: '本次试算' }).click();
  await p.fill('#ec-right [name=testValue]', '50');
  await p.click('#ec-right ' + btn('test'));
  assert.match(await p.textContent('.ec-metrics'), /\+50 金币/);
  assert.deepEqual(await design(p), d);
  await p.click(btn('clear-temp'));
  assert.match(await p.textContent('.ec-metrics'), /\+155 金币/);
  await p.click('#ec-right ' + btn('override'));
  await p.fill(field('value'), '75');
  await commit(p);
  assert.equal((await summary(p)).net, 125);
  assert.deepEqual((await design(p)).ecDefinitions, d.ecDefinitions);
  await p.click('#ec-right ' + btn('inherit'));
  assert.equal((await summary(p)).net, 155);
  await p.click('#economy-tools ' + btn('model'));
  await p.click('#ec-right ' + btn('copy-model'));
  const multi = await design(p);
  assert.equal(multi.ecModels.length, 2);
  assert.equal(multi.ecStocks.length, 8);
  assert.deepEqual(multi.ecResources, d.ecResources);
  assert.equal((await summary(p)).net, 155);
  await p.click('#btn-undo');
  assert.equal((await design(p)).ecModels.length, 1);
  await reload(p);
  await nav(p);
  assert.equal((await summary(p)).net, 155);
  const exported = await download(p);
  assert.equal(exported.version, 12);
  assert.equal(exported.economy.ecModels.length, 1);
  assert.deepEqual(exported.economy.ecStocks, d.ecStocks);
  assert.deepEqual(exported.progression, s.progression);
  assert.equal(exported.economy.events, undefined);
  const pending = p.waitForEvent('download');
  await p.click('#btn-io-menu');
  await p.click('[data-action=archive-as]');
  const buffer = await fs.readFile(await (await pending).path());
  const clean = await open(p.context().browser());
  // Playwright WebKit offline emulation also rejects new Blob(['abc']).arrayBuffer().
  // Block external requests during local file IO, then run the simulation in offline mode.
  if (process.env.LD_WEBKIT)
    await clean.context().route(/^https?:/, (route) => route.abort('internetdisconnected'));
  else await clean.context().setOffline(true);
  await clean.setInputFiles('#archive-file', {
    name: 'economy.kapsule',
    mimeType: 'application/zip',
    buffer
  });
  await clean.getByText(/已打开工程文件/).waitFor();
  await reload(clean);
  assert.deepEqual(await download(clean), exported);
  assert.deepEqual(exported.behavior, await clean.evaluate(() => SB.empty()));
  const invalid = structuredClone(exported);
  invalid.snapshots[0].data.behavior = null;
  await upload(clean, invalid);
  await clean.getByText(/工程未打开/).waitFor();
  assert.deepEqual(await download(clean), exported);
  if (process.env.LD_WEBKIT) await clean.context().setOffline(true);
  await nav(clean);
  await clean.click('#ec-bar ' + btn('run'));
  assert.match(await clean.textContent('.ec-summary'), /655 金币/);
  assert.equal((await summary(clean)).net, 155);
  await clean.context().close();
  console.log(
    'PASS local archive round trip, unrecognized snapshot refused, prior project intact, offline replay'
  );
  console.log(
    'PASS sample preview, cancel, apply, undo, replay, overflow, failure, local override, repeated model, reload and backup'
  );
}
async function layouts(p) {
  const before = await design(p);
  await p.click('#ec-zoom ' + btn('fit'));
  const n = stock(p, '随身氧气瓶'),
    a = await n.boundingBox();
  const nodeId = await n.getAttribute('data-node');
  const find = (d) => d.ecNodes.find((x) => x.id === nodeId);
  await p.mouse.move(a.x + 17, a.y + 17);
  await p.mouse.down();
  await p.mouse.move(a.x + 39, a.y + 49, { steps: 5 });
  await p.mouse.up();
  assert(find(await design(p)).x > find(before).x);
  await p.click('#btn-undo');
  assert.deepEqual(await design(p), before);
  await n.focus();
  await p.keyboard.press('ArrowRight');
  assert.equal(find(await design(p)).x, find(before).x + 8);
  await p.keyboard.press('Control+d');
  let d = await design(p);
  assert.equal(d.ecNodes.length, before.ecNodes.length + 1);
  assert.equal(d.ecStocks.length, 4);
  assert.equal((await summary(p)).net, 155);
  await p.keyboard.press('Delete');
  assert.equal((await design(p)).ecNodes.length, before.ecNodes.length);
  await p.click('#ec-right ' + btn('independent'));
  assert.equal((await design(p)).ecStocks.length, 5);
  assert.equal((await design(p)).ecResources.length, 3);
  await p.click('#btn-undo');
  await p.click('#ec-zoom ' + btn('fit'));
  await stock(p, '基地储气罐').click();
  await p.click('#ec-right ' + btn('connect'));
  await n.focus();
  await p.keyboard.press('Enter');
  assert.equal(await p.inputValue(field('kind')), 'transfer');
  await p.fill(field('inputsAmount'), '5');
  await p.fill(field('name'), '返程补氧');
  await commit(p);
  await view(p, 'ledger');
  assert.match(await p.textContent('#ec-content tbody'), /85 → 90 点/);
  await view(p, 'order');
  await p.locator('.ec-order-row').last().locator(btn('earlier')).click();
  assert.match(await p.locator('.ec-order-row').nth(5).textContent(), /返程补氧/);
  await view(p, 'flow');
  const count = (await design(p)).ecStocks.length;
  await p.click('#ec-left [data-ec=category][data-id=items]');
  const capsule = p.locator('#ec-list .ec-capsule').filter({ hasText: '氧气' }).first();
  await capsule.dragTo(p.locator('#ec-stage'), { targetPosition: { x: 190, y: 300 } });
  assert.equal(await p.inputValue(field('name')), '氧气库存');
  await p.fill(field('name'), '备用瓶');
  await commit(p);
  assert.equal((await design(p)).ecStocks.length, count + 1);
  await p.click('#btn-undo');
  assert.equal((await design(p)).ecStocks.length, count);
  console.log(
    'PASS drag, keyboard movement, duplicate view vs stock, undo, keyboard transfer, reorder, drag from capsule library'
  );
}
async function sharedCapsule(p) {
  await example(p);
  await p.click('#ec-left [data-ec=category][data-id=items]');
  await p.locator('#ec-left .ec-capsule').filter({ hasText: '打捞遗物' }).locator(btn('pick')).click();
  const id = (await data(p)).items.find((a) => a.title === '打捞遗物').id;
  // Use a real instance with a distinct inherited key to exercise graph-side renaming.
  await p.evaluate((id) => {
    const area = K.projectView.get().levelDesign;
    LD.addLevel(area, { name: '试放属性' });
    area.objects.push({
      id: 'relic-placed',
      kind: 'instance',
      capsuleId: id,
      floorId: area.floors[0].id,
      layerId: area.layers[0].id,
      x: 0,
      y: 0,
      attrs: { 基础价值: '430' }
    });
  }, id);
  await p.click('#ec-right ' + btn('locate-item'));
  await p.waitForSelector('#graph-area:not([hidden])');
  assert.equal(await p.inputValue('.attr-key-input'), '基础价值');
  await p.fill('.attr-key-input', '回收单价');
  await p.keyboard.press('Tab');
  const state = await data(p);
  assert.equal(state.economy.ecBindings.find((b) => b.capsuleId === id).key, '回收单价');
  assert.deepEqual(state.levelDesign.objects[0].attrs, { 回收单价: '430' });
  await p.click('[data-attr-del="0"]');
  assert.equal((await data(p)).items.find((a) => a.id === id).attrs.length, 1);
  let message;
  p.once('dialog', async (d) => {
    message = d.message();
    await d.accept();
  });
  await p.click('#btn-cap-delete');
  assert.match(message, /数值推演/);
  assert.equal((await data(p)).items.length, 4);
  await p.click('#btn-add-attr');
  const extra = p.locator('.attr-key-input').last();
  await extra.fill('回收单价');
  await p.keyboard.press('Tab');
  assert.equal(await extra.inputValue(), '');
  await extra.fill('回收单价说明');
  await p.keyboard.press('Tab');
  assert.equal((await data(p)).items.find((a) => a.id === id).attrs[1].key, '回收单价说明');
  await p.click('[data-attr-del="1"]');
  await p.fill('.attr-val-input', '400');
  await p.keyboard.press('Tab');
  await nav(p);
  assert.equal((await summary(p)).net, 240);
  await saved(p);
  await reload(p);
  await nav(p);
  assert.equal((await summary(p)).net, 240);
  assert.deepEqual((await data(p)).levelDesign.objects[0].attrs, { 回收单价: '430' });
  console.log(
    'PASS graph attribute rename, instance override, capsule and attribute deletion guards, persisted shared value'
  );
  const legacy = await download(p);
  const relic = legacy.items.find((a) => a.id === id);
  const gold = legacy.items.find((a) => a.title === '金币');
  relic.attrs.push(
    { key: '原文', value: '\r\n1. 晾干。\r\n2. <整理> & 入库。\n', pinned: true },
    { key: '结算币种', type: 'capsule', value: gold.id },
    { key: '品相', type: 'enum', options: ['一般', '极佳'], value: '极佳' }
  );
  await upload(p, legacy);
  await p.getByText(/已打开工程文件/).waitFor();
  await nav(p);
  await p.click('#ec-left [data-ec=category][data-id=items]');
  await p.locator('#ec-left .ec-capsule').filter({ hasText: '打捞遗物' }).locator(btn('pick')).click();
  assert.match(await p.inputValue(field('attr1')), /<整理> & 入库/);
  assert.equal(await p.inputValue(field('attr2')), gold.id);
  assert.equal(await p.inputValue(field('attr3')), '极佳');
  await p.fill(field('title'), '回收遗物');
  await commit(p);
  assert.deepEqual((await data(p)).items.find((a) => a.id === id).attrs, relic.attrs);
  assert.equal((await summary(p)).net, 240);
  await p.click('#ec-right [data-ec=promote][data-id="3"]');
  await commit(p);
  const promoted = await design(p);
  assert.deepEqual(promoted.ecDefinitions.at(-1).options, ['一般', '极佳']);
  assert.match(await p.textContent('#ec-right .ec-value'), /极佳/);
  console.log(
    'PASS untouched multiline legacy text, pinned state, enum choices and capsule attributes are preserved'
  );
}
async function create(p) {
  await nav(p);
  const add = async (k, name) => {
    await top(p, k);
    await p.fill(field('name'), name);
  };
  await add('ecDefinitions', '每秒耗氧');
  await p.fill(field('value'), '1.5');
  await p.fill(field('unit'), '点/秒');
  await commit(p);
  assert.equal((await design(p)).ecModels.length, 0);
  await add('ecDefinitions', '潜水时长');
  await p.selectOption(field('type'), 'duration');
  await p.fill(field('value'), '40');
  await commit(p);
  await add('ecDefinitions', '用氧');
  await p.selectOption(field('role'), 'result');
  await p.fill(field('unit'), '点');
  await p.selectOption(field('method'), 'formula');
  await p.fill(field('formula'), '最小');
  assert.match(await p.textContent('#ec-hints'), /最小值 · min/);
  await p.keyboard.press('ArrowDown');
  await p.keyboard.press('Enter');
  assert.equal(await p.inputValue(field('formula')), 'min()');
  await p.fill(field('formula'), '潜水');
  assert.match(await p.textContent('#ec-hints'), /潜水时长/);
  await p.keyboard.press('ArrowDown');
  await p.keyboard.press('Enter');
  assert.equal(await p.inputValue(field('formula')), '[潜水时长]');
  await p.keyboard.insertText(' * [每秒');
  await p.locator('#ec-hints button').first().click();
  assert.equal(await p.inputValue(field('formula')), '[潜水时长] * [每秒耗氧]');
  await p.click('[data-area=progression]');
  assert(await p.isVisible('#progression-area'));
  assert.match(await p.innerText('#ia-drafts'), /1/);
  await p.click('#ia-prev');
  assert.equal(await p.getAttribute('[data-area=economy]', 'aria-pressed'), 'true');
  assert.equal(await p.inputValue(field('formula')), '[潜水时长] * [每秒耗氧]');
  assert.match(await p.textContent('.ec-live'), /60 点/);
  await commit(p);
  const defs = (await design(p)).ecDefinitions;
  assert.equal(defs[2].formula, '[def:' + defs[1].id + '] * [def:' + defs[0].id + ']');
  assert.match(await p.textContent('#ec-content'), /60 点/);
  await add('ecModels', '水下训练');
  await commit(p);
  await add('ecStocks', '储气瓶');
  await p.fill(field('resourceTitle'), '氧气');
  await p.fill(field('initial'), '120');
  await commit(p);
  const cap = (await data(p)).items[0];
  assert.equal(cap.title, '氧气');
  assert.equal(cap.groupId, null);
  await p.click('#btn-undo');
  assert.equal((await data(p)).items.length, 0);
  await p.click('#btn-redo');
  assert.equal((await data(p)).items.length, 1);
  await add('ecRules', '普通游泳');
  await p.click('#ec-form ' + btn('draft'));
  assert.equal((await design(p)).ecRules[0].draft, true);
  assert.equal((await summary(p)).status, 'invalid');
  assert.match(await p.textContent('#ec-right'), /草稿/);
  await p.selectOption(field('inputsStock'), (await design(p)).ecStocks[0].id);
  await p.fill(field('inputsAmount'), '[用氧]');
  await commit(p);
  assert.equal((await design(p)).ecRules[0].draft, undefined);
  await p.click(btn('run'));
  assert.match(await p.textContent('#ec-content'), /120 → 60 点/);
  await p.click('#ec-left [data-ec=category][data-id=items]');
  await p.click('#ec-left ' + btn('pick', 'items'));
  await p.fill(field('extraKey'), '初值');
  await p.fill(field('extraValue'), '100');
  await commit(p);
  await p.click('#ec-right ' + btn('promote'));
  await p.fill(field('newName'), '初始氧气');
  await p.fill(field('newUnit'), '点');
  await commit(p);
  const s = await data(p);
  assert.equal(s.economy.ecBindings[0].capsuleId, cap.id);
  assert.deepEqual(s.items[0].attrs, [{ key: '初值', value: '100' }]);
  await view(p, 'flow');
  await stock(p, '储气瓶').click();
  await p.fill(field('initial'), '[氧气 · 初值]');
  await commit(p);
  await p.click(btn('run'));
  assert.match(await p.textContent('#ec-content'), /100 → 40 点/);
  await view(p, 'values');
  await p.locator('#ec-content button').filter({ hasText: '每秒耗氧' }).first().click();
  await p.fill(field('name'), '水下耗氧率');
  await commit(p);
  assert.match(await p.textContent('#ec-content'), /水下耗氧率/);
  assert.equal((await design(p)).ecDefinitions[2].formula, defs[2].formula);
  await p.click('#btn-workspace');
  await p.click('[data-io=ai]');
  await p.check('#exchange [name=context]');
  const prompt = await p.inputValue('#exchange textarea');
  assert.match(prompt, /ecResources/);
  assert(prompt.includes(cap.id));
  assert(prompt.includes('水下耗氧率'));
  await p.keyboard.press('Escape');
  await saved(p);
  await reload(p);
  await nav(p);
  assert.equal((await design(p)).ecDefinitions[2].formula, defs[2].formula);
  console.log(
    'PASS build from blank, independent typed formulas, shared resource, attribute promotion, stable rename and AI context'
  );
}
(async () => {
  const b = await browserEngine.launch(process.env.LD_WEBKIT ? {} : { channel: 'chrome' });
  try {
    const p = await open(b);
    await sample(p);
    await layouts(p);
    const fresh = await open(b);
    await create(fresh);
    await sharedCapsule(await open(b));
    assert.deepEqual(errors, []);
  } finally {
    await b.close();
  }
})();

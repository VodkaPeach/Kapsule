'use strict';
const { open, activate, upload, reload, edit, errors } = require('./foundation.cjs');
const { suite, assert } = require('./support/level.cjs');
const { X, P, blank } = require('./support/level-model.cjs');
const { view, create, change, action } = require('./mapping.cjs');
const { fixture } = require('./ui-scope.cjs');
const { UID: U, GW: G } = window;

async function references(p, id) {
  await p.click('#ia-project');
  await p.click('[data-tool=capsules]');
  await p.click('#ia-capsules [data-item="' + id + '"] [data-references]');
}
const visits = (p, area) => p.locator('[data-references-in="' + area + '"] [data-visit]');

async function search(browser) {
  const p = await open(browser);
  await p.click('#btn-new-capsule');
  await edit(p, '#cap-title', '返航');
  await view(p, 'keyboard');
  const dodge = await create(p, '闪避');
  const grenade = await create(p, '手雷', 'item');
  async function query(name) {
    await p.click('#ia-search');
    await p.fill('#ia-query', name);
    await p.waitForSelector('#ia-count[data-complete=true]');
    assert.match(await p.innerText('#ia-results'), new RegExp(name));
    await p.click('#ia-close');
  }
  await query('返航');
  await query('闪避');
  await p.selectOption(change('slot'), 'E');
  await p.selectOption(change('target'), dodge);
  await p.click(action('bind'));
  await p.locator(action('edit')).first().click();
  await p.fill('dialog[open] [name=condition]', '两米内');
  await p.selectOption('dialog[open] [name=refs]', grenade);
  await p.click('dialog[open] button[value=ok]');
  await reload(p);
  assert.equal(await p.evaluate(() => K.projectView.get().controls.plans[0].nodes), undefined);
  await query('闪避');
  await references(p, grenade);
  assert.equal(await visits(p, 'mapping').count(), 1);
  assert.match(await visits(p, 'mapping').innerText(), /E.*默认方案.*键鼠.*闪避.*条件/s);
  await visits(p, 'mapping').click();
  assert.match(await p.innerText('.binding'), /手雷/);
  await p.click('#ia-search');
  await p.fill('#ia-query', '手雷');
  await p.click('[data-expand-hit]');
  await p.click('[data-hits-area=mapping] summary');
  assert.match(await p.innerText('[data-hit-ref]'), /闪避.*条件/);
  await p.click('#ia-close');
  await view(p, 'gamepad');
  await p.dragAndDrop('[data-capsule="' + dodge + '"]', '[data-key=B]');
  await reload(p);
  await query('返航');
  await references(p, dodge);
  assert.equal(await visits(p, 'mapping').count(), 2);
  await p.click('#ia-close');

  // A failed build must neither spin indefinitely nor poison subsequent searches.
  await reload(p);
  await p.evaluate(() => {
    const original = K.eachTarget;
    K.eachTarget = () => {
      K.eachTarget = original;
      throw Error('测试索引失败');
    };
  });
  await p.click('#ia-search');
  await p.fill('#ia-query', '闪避');
  await p.click('#ia-query-retry');
  await p.waitForSelector('#ia-count[data-complete=true]');
  assert.match(await p.innerText('#ia-results'), /闪避/);
  await p.context().close();
  console.log('PASS 无触屏节点的键鼠与手柄方案、重开后搜索和条件引用、搜索失败重试');
}

async function writing(browser) {
  const p = await open(browser);
  const s = X.preview(blank(), require('../docs/ai/examples/minimal.graph.json')).result;
  const i = s.items[0];
  i.attrs.push({ key: '深度', value: '95' });
  s.writing = G.change(s, t => {
    t.entry({ id: 'text', title: '深度提示' });
    t.usage({ id: 'hud', name: '探索 HUD', entryId: 'text' });
    G.variable(t, { entryId: 'text', name: '水深', type: 'number', timing: 'attribute', object: i.id, field: '深度', unit: ' 米' });
    const r = t.revise('text', '当前深度：{水深}');
    t.review(r.id, 'approve', { by: '沈', seen: G.seen(t.project, r.id, t.idx), positions: ['hud'] });
  });
  await upload(p, s);
  await p.click('.gw-dialog[open] [data-gw=trust]');
  await p.getByText(/已打开工程文件/).waitFor();
  await activate(p, 'graph');
  const result = () => p.evaluate(() => {
    const s = K.projectView.get(), idx = GW.index(s.writing);
    return [GW.renderCopy(s, idx.formal('text')).text, GW.gap(s, idx.usages.get('hud')), s.writing.decisions.length];
  });
  const before = await result();
  assert.deepEqual(before, ['当前深度：95 米', '', 1]);
  await p.locator('.capsule-node').first().click();
  await p.click('#cap-references');
  const place = /深度提示.*探索 HUD.*水深.*深度/s;
  assert.equal(await visits(p, 'writing').count(), 1);
  assert.match(await visits(p, 'writing').innerText(), place);
  await p.click('#ia-close');
  for (const accept of [false, true]) {
    let prompt;
    p.once('dialog', d => {
      prompt = d.message();
      return accept ? d.accept() : d.dismiss();
    });
    await p.click('#btn-cap-delete');
    assert.match(prompt, place);
    if (!accept) assert.deepEqual(await result(), before);
  }
  assert.match((await result())[1], /属性已失效/);
  await p.click('#btn-undo');
  assert.deepEqual(await result(), before);
  await p.click('#btn-redo');
  await reload(p);
  assert.match((await result())[1], /属性已失效/);
  await p.context().close();
  console.log('PASS 文案变量依赖、删除提示、取消、保留审核记录、缺口及撤销恢复');
}

async function ui(browser) {
  const p = await open(browser);
  const { state: s } = fixture(), d = s.uiDesign, plan = s.controls.plans[0];
  const ctl = plan.nodes.find(n => !n.hud), hud = plan.nodes.find(n => n.hud);
  const battery = { ...s.items[0], id: 'battery', title: '罗盘电量', attrs: [{ key: '剩余', value: '82' }] };
  s.items.push(battery);
  const display = U.create(d.uiDisplays, '电量', { sources: {
    current: { kind: 'attribute', capsuleId: battery.id, key: '剩余' },
    max: { kind: 'literal', value: 100 }
  } });
  const sheet = U.create(d.uiPlans, '独立 HUD', {
    recommendedId: plan.id,
    nodes: [{ ...hud, id: ctl.id, displayId: display.id, label: '氧气仪表' }]
  });
  await upload(p, P.normalize(s));
  await p.getByText(/已打开工程文件/).waitFor();
  await references(p, battery.id);
  assert.match(await visits(p, 'ui').innerText(), /氧气仪表.*当前值.*剩余/s);
  await visits(p, 'ui').click();
  const selected = () => p.getAttribute('[data-ui=pick][aria-pressed=true]', 'data-id');
  assert.equal(await selected(), 'hud:' + ctl.id);
  const save = async (key, title) => {
    await p.click('[data-ui=pick][data-id="' + key + '"]');
    await p.click('#ia-search');
    await p.click('#ia-mark-new');
    await p.fill('#ia-mark-name', title);
    await p.click('#ia-mark-save');
    await p.click('#ia-close');
  };
  await save(ctl.id, '操作按钮');
  await save('hud:' + ctl.id, '独立仪表');
  const jump = async title => {
    await p.click('#ia-search');
    await p.click('#ia-bookmarks');
    await p.locator('[data-mark=open]').filter({ hasText: title }).click();
  };
  await jump('操作按钮');
  assert.equal(await selected(), ctl.id);
  await jump('独立仪表');
  assert.equal(await selected(), 'hud:' + ctl.id);
  await references(p, plan.bindings[0].base.targets[0]);
  assert.match(await visits(p, 'mapping').first().innerText(), /道具栏.*扇区 1/);
  await p.click('#ia-close');
  await p.context().close();
  console.log('PASS 仪表数据定位、同标识 HUD 和触屏控件书签、扇区名称');

  const example = await open(browser);
  await require('./ui-system.cjs').example(example);
  const bottle = await example.evaluate(() => K.projectView.get().items.find(i => i.title === '补氧瓶').id);
  for (const [type, cmd] of [['页面响应', 'editRoute'], ['分步教学', 'lessonSettings']]) {
    await references(example, bottle);
    const rows = visits(example, 'ui');
    assert.equal(await rows.count(), 4);
    await rows.filter({ hasText: type }).click();
    assert(await example.isVisible('#ui-area[data-view=flow] [data-ui=' + cmd + ']'));
  }
  await example.context().close();
  console.log('PASS 场景示例的页面输入、图层、响应、教学四处引用可追查');

  const device = d.uiDevices[0].id;
  s.workbench = { version: 1, bookmarks: ['16:9','19.5:9',device].map((v, i) => ({
    id: 'pin' + i, name: '视角' + i, group: '', target: { area: 'ui', kind: 'uiPlans', id: sheet.id },
    position: { x: 10, y: 20, z: 1, device: v, plan: plan.id }
  })) };
  const file = X.exportData(P.normalize(s), 'ui', { sharedBookmarks: true });
  assert.equal(file.sharedBookmarks.length, 3);
  const first = X.preview(blank(), file);
  assert.deepEqual(first.problems, []);
  const result = first.result;
  const devices = result.workbench.bookmarks.map(b => b.position.device);
  assert.deepEqual(devices, ['16:9','19.5:9', result.uiDesign.uiDevices[0].id]);
  assert.notEqual(devices[2], device);
  assert(!X.preview(result, file).changed);
  file.sharedBookmarks[0].position.device = '不存在的设备';
  assert.throws(() => X.parse(file), /共享书签/);
  console.log('PASS 内置屏幕比例保留，自建设备重定向，重复导入与无效设备');
}

suite(async browser => {
  await search(browser);
  await writing(browser);
  await ui(browser);
  assert.deepEqual(errors, []);
}).catch(error => { console.error(error); process.exitCode = 1; });

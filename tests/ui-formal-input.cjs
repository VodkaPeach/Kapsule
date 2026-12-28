'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const { chromium, webkit } = require('playwright');
const { open, errors, upload, activate } = require('./foundation.cjs');
const { key, submit } = require('./ui-system.cjs');
const { offline } = require('./ui-reader.cjs');

function fixture([ui, mapping]) {
  const state = WorkspaceIO.preview(WorkspaceIO.preview(K.projectView.get(), ui).result, mapping).result;
  const plan = state.controls.plans[0];
  const action = state.items[0];
  const b = plan.bindings[0];
  Object.assign(b.base, { keys: ['左Shift', 'E'], mode: '顺序输入' });
  plan.bindings.push({ ...structuredClone(b), id: 'alternate', base: { ...b.base, keys: ['A', 'B'] } });
  state.writing = GW.change(state, (t) => {
    function approve(entry, text, positions) {
      const r = t.revise(entry, text);
      t.review(r.id, 'approve', { by: '测试', seen: GW.seen(t.project, r.id, t.idx), positions });
    }
    t.entry({ id: 'loot', title: '道具名' });
    approve('loot', '航海日志', []);
    t.entry({ id: 'hint', title: '打捞提示' });
    t.usage({ id: 'here', entryId: 'hint', name: '界面' });
    GW.variable(t, { entryId: 'hint', name: '物品', type: 'name', ref: 'loot' });
    GW.variable(t, {
      entryId: 'hint', name: '交互', type: 'key', plan: plan.id, scene: '', action: action.id,
      platform: 'keyboard'
    });
    approve('hint', '按 {交互} 获得 {物品}', ['here']);
  });
  const link = UID.create(state.uiDesign.uiCopyLinks, '提示', {
    entryId: 'hint', usageId: 'here', fit: { order: ['strict'] },
    variables: [
      { key: '物品', kind: 'literal', value: '试排专用样例' },
      { key: '交互', kind: 'key', capsuleId: action.id }
    ]
  });
  Object.assign(state.uiDesign.uiPlans[0].nodes[0], {
    copyId: link.id, type: '文字', x: 300, y: 150, w: 520, h: 55
  });
  return KapsuleProjects.normalize(state);
}

function inspect(state) {
  const plan = state.controls.plans[0];
  const link = state.uiDesign.uiCopyLinks[0];
  const c = UID.context(state, {
    sheet: state.uiDesign.uiPlans[0].id, plan: plan.id, input: 'keyboard'
  });
  const deliver = (mode) => UID.delivery(c, UID.newDelivery(c, { format: 'engine', mode, layout: 'resolved' }));
  const layer = (mode) => deliver(mode).frames[0].layers.find((l) => l.copyId === link.id).text.full;
  const trial = layer('draft');
  const devices = ['gamepad', 'touch', 'keyboard'].map((input, i) => {
    const v = UID.deliveryChoice(c);
    v.input = input;
    v.model = 'PlayStation';
    if (i === 2) v.gameRef = c.design.gameScenes[0].id;
    const result = UID.delivery(c, { mode: 'formal', situations: [v] });
    return {
      status: result.result,
      text: result.frames[0].layers.find((l) => l.copyId === link.id).text.full
    };
  });
  const html = UID.readerFile(UID.delivery(c, { mode: 'formal', format: 'html' }));
  const input = (...keys) => ({ type: 'input', platform: 'keyboard', keys });
  function walk(...commands) {
    const w = UID.startWalk(c);
    for (const cmd of commands) UID.walkStep(c, w, cmd);
    return w.trace.filter((t) => t.type === 'game').length;
  }
  const a = input('左Shift'), e = input('E'), both = input('左Shift', 'E'), reverse = input('E', '左Shift');
  const order = [walk(a, e), walk(e, a), walk(both), walk(reverse), walk(a, input('F'), e)];
  const w = UID.startWalk(c);
  UID.walkStep(c, w, a);
  UID.walkStep(c, w, e);
  UID.walkUndo(w);
  UID.walkStep(c, w, e);
  const restored = w.trace.filter((t) => t.type === 'game').length;
  const revision = GW.index(state.writing).formal('hint');
  const writing = GW.renderCopy(state, revision).text;
  link.variables[0] = { key: '物品', kind: 'name', capsuleId: state.items[0].id };
  state.items[0].title = '内部改名';
  const renamed = layer('formal');
  link.variables = [];
  const automatic = layer('formal');
  const b = plan.bindings[0];
  b.base.mode = '组合输入';
  const combo = [walk(a, e), walk(e, a), walk(both), walk(reverse)];
  const stale = deliver('formal');
  b.base.mode = '顺序输入';
  b.base.keys = ['E', 'E', 'F'];
  const repeated = [walk(e, e, input('F')), walk(e, input('F')), walk(e, e, e, input('F'))];
  state.writing = GW.change(state, (t) => {
    const r = t.idx.formal('loot');
    t.review(r.id, 'withdraw', { by: '测试', note: '撤销道具名', seen: GW.seen(t.project, r.id, t.idx) });
  });
  const missing = deliver('formal');
  return {
    devices, trial, html, order, combo, restored, repeated, writing, renamed, automatic,
    stale: stale.problems.map((p) => p.message), missing: missing.problems.map((p) => p.message)
  };
}

async function main() {
  const b = await (process.env.LD_WEBKIT ? webkit.launch() : chromium.launch({ channel: 'chrome' }));
  try {
    const p = await open(b);
    const state = await p.evaluate(fixture, [
      require('../docs/ai/examples/minimal.ui.json'),
      require('../docs/ai/examples/full.mapping.json')
    ]);
    const result = await p.evaluate(inspect, state);
    const expected = '按 左Shift → E 获得 航海日志';
    assert.equal(result.trial, '按 左Shift → E 获得 试排专用样例');
    assert.equal(result.writing, expected);
    assert.equal(result.devices[0].text, '按 × 获得 航海日志');
    for (const unavailable of result.devices.slice(1)) {
      assert.notEqual(unavailable.status, '已通过');
      assert.doesNotMatch(unavailable.text, /左Shift|试排专用样例/);
    }
    assert.equal(result.renamed, expected);
    assert.equal(result.automatic, expected);
    assert.match(result.stale.join(), /复核/);
    assert.match(result.missing.join(), /正式稿/);
    assert.deepEqual(result.order, [1, 0, 0, 0, 0]);
    assert.deepEqual(result.combo, [0, 0, 1, 1]);
    assert.deepEqual(result.repeated, [1, 0, 1]);
    assert.equal(result.restored, 1);

    const reader = await offline(b, result.html);
    assert.doesNotMatch(result.html, /试排专用样例/);
    assert.match(await reader.textContent('#stage'), /航海日志/);
    await reader.selectOption('#input', 'gamepad');
    assert.doesNotMatch(await reader.textContent('#stage'), /左Shift/);
    assert.match(await reader.textContent('#stage'), /航海日志/);
    await reader.selectOption('#input', 'touch');
    assert.doesNotMatch(await reader.textContent('#stage'), /左Shift/);
    assert.match(await reader.innerText('#history'), /文案未验证/);
    await reader.selectOption('#input', 'keyboard');
    assert.match(await reader.textContent('#stage'), /左Shift/);
    await reader.focus('#stage');
    await reader.keyboard.press('a+b');
    await reader.keyboard.press('Shift+e');
    assert.doesNotMatch(await reader.innerText('#history'), /执行 下潜/);
    await reader.keyboard.press('Shift');
    assert.match(await reader.innerText('#history'), /等待后续输入/);
    await reader.keyboard.press('e');
    assert.match(await reader.innerText('#history'), /执行 下潜/);
    await reader.keyboard.press('a');
    await reader.keyboard.press('b');
    assert.equal((await reader.innerText('#history')).match(/执行 下潜/g)?.length, 2);
    await reader.close();

    await upload(p, state);
    await p.click('.gw-dialog[open] [data-gw=trust]');
    await p.getByText(/已打开工程文件/).waitFor();
    await activate(p, 'ui');
    await p.selectOption('[data-ui-setting=sheet]', { label: '水面' });
    await p.click('#ui-views [data-ui=delivery]');
    for (const [name, value] of [['format','engine'], ['layout','resolved'], ['input','keyboard'], ['mode','formal']])
      await p.selectOption(key(name), value);
    await submit(p, 'review');
    await p.waitForSelector('.ui-delivery-report');
    assert.match(await p.textContent('.ui-delivery-report'), /航海日志/);
    const receive = p.waitForEvent('download');
    await submit(p, 'download');
    const text = await fs.readFile(await (await receive).path(), 'utf8');
    const file = JSON.parse(text);
    assert.doesNotMatch(text, /试排专用样例/);
    assert.equal(file.verification.result, '已通过');
    assert.equal(file.frames[0].bindings.find((row) => row.platform === 'keyboard').description, '左Shift → E');
    for (const view of [file.frames[0], file.pageSets[0].pages[0]]) {
      const layer = view.layers.find((r) => r.copyId);
      assert.equal(layer.text.value, expected);
      assert.equal(layer.text.full, expected);
    }
    assert.deepEqual(errors, []);
    console.log('PASS approved dynamic copy in downloaded layers, page sets and offline output, ordered keys vs combinations');
  } finally {
    await b.close();
  }
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

'use strict';
const { assert, suite, splitProject, activate, edit, reload } = require('./support/split.cjs');
const { open, errors } = require('./foundation.cjs');
const { action, change, dialog, view } = require('./mapping.cjs');
const { example } = require('./ui-system.cjs');
const { choose } = require('./ui-editor.cjs');
const { fromJson, view: writingView, confirm, action: writingAction } = require('./support/writing-browser.cjs');
const { X, blank } = require('./support/level-model.cjs');
const sample = name => require('../docs/ai/examples/' + name + '.json');
const io = (p, k) => p.click('#exchange [data-io=' + k + ']');
const file = async p => JSON.parse(await p.inputValue('#exchange textarea[readonly]'));

function roundTrip() {
  const s = blank();
  const opt = { source: 'original' };
  const d = X.exportData(s, 'mapping', opt);
  assert.equal(X.preview(s, d, opt).changed, false);
  assert.equal(X.preview(blank(), d, {source:'other'}).counts.新增, 1);
  d.plans[0].name = '首套操作';
  const update = X.preview(s, d, opt);
  assert.equal(update.counts.更新, 1);
  const next = X.commitData(s, update);
  assert.deepEqual(next.controls.plans.map(p => p.name), ['首套操作']);
  assert.equal(X.preview(next, d, opt).changed, false);
  for (const k of ['guard','uiTask','growthTask','behaviorTask']) {
    const other = sample('full.writing');
    assert.throws(() => X.preview(s, other, {[k]:{}}), /回传来源不符/);
    const c = X.preview(s, other);
    assert.throws(() => X.commitData(s, {...c,opt:{...c.opt,[k]:{}}}), /回传来源不符/);
  }
  console.log('PASS default plan replay, rename, foreign merge, wrong task type at preview and commit');
}
async function lock(browser) {
  const { p, pane, beside, state, done } = await splitProject(browser, { viewport:{width:2300,height:1000} });
  await activate(p, 'graph');
  await beside('cycle');
  const side = pane('cycle'), toggle = side.locator('[data-panel=lock]');
  await toggle.click();
  const initial = await state();
  await side.locator('[data-panel=json]').click();
  await io(p, 'import');
  await p.fill('#io-input', JSON.stringify(sample('minimal.cycle')));
  await io(p, 'check');
  const apply = p.locator('#exchange [data-io=apply]');
  assert.match(await p.innerText('#exchange'), /核心循环为只读参考/);
  assert(await apply.isDisabled());
  await p.selectOption('#exchange [name=mode]', 'new');
  assert(await apply.isEnabled());
  await p.selectOption('#exchange [name=mode]', 'replace');
  assert(await apply.isDisabled());
  // Exercise the commit guard independently of the disabled button.
  await apply.evaluate(b => b.onclick());
  assert.match(await p.innerText('#exchange [role=alert]'), /解除只读/);
  await io(p, 'close');
  await fromJson(p, sample('full.writing'), false);
  assert(await apply.isDisabled());
  await io(p, 'close');
  assert.deepEqual((await state()).cycle, initial.cycle);
  assert.deepEqual((await state()).snapshots, initial.snapshots);
  await reload(p);
  assert.equal(await toggle.getAttribute('aria-pressed'), 'true');
  await toggle.click();
  await fromJson(p, sample('minimal.cycle'));
  assert.equal((await state()).cycle.phases.length, 2);
  await toggle.click();
  await side.locator('[data-panel=json]').click();
  await io(p, 'history');
  assert.match(await p.innerText('#exchange'), /解除只读后可恢复快照/);
  assert.equal(await p.locator('#exchange [data-io^="restore-"]').count(), 0);
  await done();
  console.log('PASS locked side preview, merge, replace, separate project, writing, reload, unlock and snapshot guard');
}
async function scope(browser) {
  const p = await open(browser);
  await example(p);
  await choose(p, 'page', '背包');
  await p.click('#btn-workspace');
  const page = await file(p);
  assert.deepEqual(page.uiPages.map(r => r.name), ['背包']);
  assert.equal(page.plans.length, 0);
  await p.selectOption('#exchange [name=scope]', 'all');
  assert.equal((await file(p)).uiPages.length, 5);
  await p.context().close();

  const m = await open(browser);
  await view(m, 'touch');
  await m.selectOption(change('addNode'), '道具栏');
  dialog(m, '打捞');
  await m.selectOption(change('sceneCommand'), 'new');
  await m.selectOption(change('node'), await m.getAttribute('[data-node]', 'data-node'));
  await m.click(action('style'));
  await m.fill('dialog[open] [name=x]', '276');
  await m.click('dialog[open] [value=ok]');
  await m.click('#btn-workspace');
  assert.equal((await file(m)).workspace, 'mapping');
  assert.match(await m.innerText('#exchange .io-warning'), /不含 1 处布局调整.*打捞/);
  await io(m, 'withLayouts');
  const ui = await file(m);
  assert.equal(ui.workspace, 'ui');
  assert.equal(ui.scope, 'uiPlans');
  const target = X.preview(blank(), ui);
  assert.deepEqual(target.problems, []);
  const U = window.UID;
  const game = target.result.uiDesign.gameScenes.find(g => g.name === '打捞');
  const context = U.context(target.result, {game:game.id});
  assert.equal(U.project(context, U.nodes(context)[0]).x, 276);
  await m.context().close();
  console.log('PASS backpack scope, whole UI option, omitted layout notice and transfer to a new project');
}
async function approval(browser) {
  const p = await open(browser);
  await activate(p, 'writing');
  await fromJson(p, sample('full.writing'));
  await activate(p, 'graph');
  await p.click('#btn-new-capsule');
  await edit(p, '#cap-title', '独立编辑');
  await fromJson(p, sample('minimal.graph'));
  await activate(p, 'writing');
  await writingView(p, 'review');
  await writingAction(p, 'approve');
  await confirm(p);
  const read = () => p.evaluate(() => K.projectView.get());
  const approved = (await read()).writing;
  assert.equal(approved.decisions.length, 1);
  for (const [command, count, renamed] of [['undo',1,true],['undo',1,false],['redo',1,true],['redo',2,true]]) {
    await p.click('#btn-' + command);
    const s = await read();
    assert.equal(s.items.length, count);
    assert.equal(s.items.some(i => i.title === '独立编辑'), renamed);
    assert.deepEqual(s.writing, approved);
  }
  await p.context().close();
  console.log('PASS approved book survives undo/redo of unrelated import and rename');
}
suite(async browser => {
  roundTrip();
  await lock(browser);
  await scope(browser);
  await approval(browser);
  assert.deepEqual(errors, []);
});

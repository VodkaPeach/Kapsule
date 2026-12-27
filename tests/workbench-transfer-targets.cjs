'use strict';
const {
  splitProject,
  suite,
  assert,
  activate,
  reload,
  saved,
  download,
  edit,
  ready
} = require('./support/split.cjs');
suite(async (browser) => {
  const { p, pane, beside, focus, cmd, pick, state, done } = await splitProject(browser, {
    viewport: { width: 2360, height: 990 }
  });
  await activate(p, 'graph');
  await beside('behavior');
  const st = await state(),
    action = st.items.find((r) => r.title === '游向声源'),
    item = st.items.find((r) => r.title === '氧气瓶');
  const source = pane('graph'),
    use = source.locator('[data-panel=use]');
  const card = (o) => p.locator(`.pool-capsule[data-item-id="${o.id}"]`);
  await cmd('fit');
  await pick('追踪');
  await card(action).click();
  await use.click();
  let after = await state();
  assert.equal(after.behavior.behaviorSteps.length, st.behavior.behaviorSteps.length + 1);
  assert.equal(after.behavior.behaviorSteps.at(-1).capsuleId, action.id);
  assert.equal(
    after.behavior.behaviorSteps.at(-1).stateId,
    st.behavior.states.find((o) => o.name === '追踪').id
  );
  await p.click('#btn-undo');
  await activate(p, 'mapping');
  await p.click('#mapping-tools [data-view=keyboard]');
  const key = p.locator('#device-drawing [data-key=A]').first();
  await use.dragTo(key);
  after = await state();
  assert.deepEqual(after.controls.plans[0].bindings.at(-1).base.targets, [action.id]);
  assert.equal(await focus(), 'mapping');
  await p.click('#btn-undo');
  await activate(p, 'ui');
  await card(item).click();
  await use.dragTo(p.locator('#ui-empty [data-ui=insert][data-id="地图"]'));
  const form = p.locator('dialog[open]');
  await form.locator('select[name=format]').waitFor();
  await form.locator('button[value=ok]').click();
  after = await state();
  const all = [...after.controls.plans, ...after.uiDesign.uiPlans].flatMap((plan) => plan.nodes || []);
  const node = all.find((n) => n.capsuleId === item.id);
  assert(node?.hud);
  assert.deepEqual(after.items, st.items);
  assert.equal(await focus(), 'ui');
  await p.click('#btn-undo');
  assert.deepEqual((await state()).uiDesign, st.uiDesign);
  assert.deepEqual((await state()).behavior, st.behavior);
  assert.deepEqual((await state()).controls, st.controls);
  console.log('PASS 选中状态关联动作、拖到键位生成绑定、拖到界面选择展示形式，一次撤销完整还原');
  await done();
});

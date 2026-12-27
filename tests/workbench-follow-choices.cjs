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
  const { p, pane, focus, state, beside, ld, done } = await splitProject(browser, {
    viewport: { width: 2240, height: 950 }
  });
  const start = await state();
  const fish = start.levelDesign.objects.find((o) => o.name === '巡游鱼 02');
  await activate(p, 'graph');
  await p.click(`.pool-capsule[data-item-id="${fish.capsuleId}"]`);
  await beside('level');
  await p.click(`.pool-capsule[data-item-id="${fish.capsuleId}"]`);
  await p.click('#ia-follow');
  const options = p.locator('#ia-follow-choose');
  assert.match(await options.innerText(), /3/);
  assert.equal((await ld.selected()).length, 0);
  await options.click();
  const select = p.locator('dialog[open] select[name=index]');
  const values = await select.locator('option').allTextContents();
  assert.equal(values.filter((v) => v.includes('巡游鱼')).length, 3);
  await select.selectOption({ index: values.findIndex((v) => v.includes('巡游鱼 02')) });
  await p.click('dialog[open] [value=ok]');
  assert.equal((await ld.selected())[0].id, fish.id);
  assert.equal(await focus(), 'graph');
  await p.click('#ia-follow');
  await p.click('#ia-close-split');
  await activate(p, 'ui');
  await p.click('#ui-stage [data-ui=example]');
  await p.waitForSelector('#ui-board [data-kind="地图"]');
  const st = await state();
  const owner = st.controls.plans[0];
  const control = owner.nodes.find((n) => !n.hud && n.type === '道具栏');
  await beside('mapping');
  await p.click('#mapping-tools [data-view=touch]');
  await p.selectOption('[data-change=node]', control.id);
  await p.click('#ia-follow');
  await p.waitForFunction(
    (id) =>
      document.querySelector('#ui-board [data-ui-node="' + id + '"]') &&
      document.querySelector('[data-pane=ui] .ia-object').innerText.includes('道具栏'),
    control.id
  );
  assert.equal(await focus(), 'mapping');
  assert.equal(await p.inputValue('[data-change=node]'), control.id);
  await p.click('#ia-follow');
  await p.locator('#ui-board [data-kind="地图"]').first().click();
  await p.click('#ia-follow');
  assert.equal(await p.inputValue('[data-change=node]'), control.id);
  assert.equal(await focus(), 'ui');
  assert.deepEqual(await state(), st);
  console.log('PASS 多个关卡实例先选位置，触屏控件按方案与控件身份联动，非操作控件不误跳，设计不变');
  await done();
});

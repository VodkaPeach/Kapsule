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
  const { p, pane, beside, state, done, focus } = await splitProject(browser, {
    viewport: { width: 2380, height: 1030 }
  });
  await activate(p, 'graph');
  await beside('progression');
  const st = await state();
  const r = st.economy.ecResources[0],
    cap = st.items.find((i) => i.id === r.capsuleId);
  const source = pane('graph'),
    use = () => source.locator('[data-panel=use]').click();
  await p.click(`.pool-capsule[data-item-id="${cap.id}"]`);
  await use();
  assert.equal(await focus(), 'progression');
  assert.equal((await state()).progression.growthItems.at(-1).capsuleId, cap.id);
  assert.equal((await state()).progression.growthItems.length, st.progression.growthItems.length + 1);
  assert.deepEqual((await state()).items, st.items);
  await p.click('#btn-undo');
  assert.deepEqual((await state()).progression, st.progression);
  await activate(p, 'cycle');
  const submit = () => p.locator('dialog[open] button[value=ok]').last().click();
  await use();
  await submit();
  assert.deepEqual((await state()).cycle.phases[0].capsules, [cap.id]);
  await p.click('#cycle-tools [data-cmd=add]');
  await p.locator('#cycle-board [data-port]').first().dragTo(p.locator('#cycle-board [data-phase]').nth(1));
  await p.waitForSelector('[data-flow]');
  await use();
  const values = await p.locator('dialog[open] [name=use] option').allTextContents();
  assert(values.some((v) => v.includes('流转媒介')));
  await p.selectOption('dialog[open] [name=use]', { index: values.findIndex((v) => v.includes('流转媒介')) });
  await submit();
  assert.equal(await focus(), 'cycle');
  assert.deepEqual((await state()).cycle.flows[0].media, [cap.id]);
  await p.click('#btn-undo');
  assert.deepEqual((await state()).cycle.flows[0].media, []);
  await activate(p, 'economy');
  await use();
  await p.selectOption('dialog[open] [name=use]', 'resource');
  await submit();
  assert.deepEqual((await state()).economy, st.economy);
  assert(await p.isVisible('#ec-right'));
  await use();
  await p.selectOption('dialog[open] [name=use]', 'stock');
  await submit();
  await p.click('#ec-form [type=submit]');
  const e = (await state()).economy;
  assert.equal(e.ecStocks.length, st.economy.ecStocks.length + 1);
  assert.equal(e.ecStocks.at(-1).resourceId, r.id);
  assert.deepEqual(e.ecResources, st.economy.ecResources);
  await p.click('#btn-undo');
  assert.deepEqual((await state()).economy, st.economy);
  assert.deepEqual((await state()).items, st.items);
  await done();
  console.log(
    'PASS 复用同一枚胶囊新增成长项、阶段引用和流转媒介，查看已有资源或创建库存，无重复定义，可一步撤销'
  );
});

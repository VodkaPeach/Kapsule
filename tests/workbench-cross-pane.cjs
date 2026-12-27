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
  const { p, ld, pane, beside, state, focus, done } = await splitProject(browser, {
    viewport: { width: 2320, height: 1020 },
    hasTouch: true
  });
  await activate(p, 'graph');
  await beside('level');
  const initial = await state();
  const cap = initial.items.find((i) => i.title === '氧气');
  const graph = pane('graph'),
    level = pane('level'),
    card = p.locator(`.pool-capsule[data-item-id="${cap.id}"]`);
  const use = (id) => pane(id).locator('[data-panel=use]');
  await card.scrollIntoViewIfNeeded();
  const before = await ld.point([44, 29]);
  await graph.locator('[data-panel=lock]').click();
  await ld.drag(
    await card.evaluate((el) => {
      const b = el.getBoundingClientRect();
      return [b.left + 31, b.top + b.height / 2];
    }),
    before,
    15
  );
  let result = await state();
  assert.equal(result.levelDesign.objects.length, initial.levelDesign.objects.length + 1);
  const placed = result.levelDesign.objects.at(-1);
  assert.equal(placed.capsuleId, cap.id);
  assert(Math.abs(placed.x - 44) < 1 && Math.abs(placed.y - 29) < 1);
  assert.equal(await focus(), 'level');
  assert.deepEqual(result.items, initial.items);
  assert.deepEqual(result.instances, initial.instances);
  assert.match(await p.getAttribute('#btn-undo', 'title'), /关卡设计.*放置/);
  await p.click('#btn-undo');
  assert.deepEqual((await state()).levelDesign, initial.levelDesign);
  await p.click('#btn-redo');
  await ld.click([52, 32]);
  const fish = (await ld.selected())[0];
  await use('level').tap();
  assert.equal((await state()).instances.length, 0);
  await graph.locator('[data-panel=lock]').click();
  await level.locator('[data-panel=lock]').click();
  await use('level').tap();
  result = await state();
  assert.equal(result.instances.length, 1);
  const copy = result.instances[0];
  assert.equal(copy.capsuleId, fish.capsuleId);
  assert.equal(copy.roleTag || '', '');
  assert.deepEqual(
    result.levelDesign.objects.find((o) => o.id === fish.id),
    fish
  );
  const node = p.locator(`.capsule-node[data-node-id="${copy.id}"]`);
  await node.waitFor();
  const center = (el) => {
    const b = el.getBoundingClientRect();
    return [b.left + b.width / 2, b.top + b.height / 2];
  };
  const target = await p.locator('#ld-board').evaluate(center);
  await ld.drag(await node.evaluate(center), target, 15);
  assert.deepEqual((await state()).instances, [copy]);
  assert.deepEqual((await state()).levelDesign, result.levelDesign);
  await level.locator('[data-panel=lock]').click();
  await ld.drag(await node.evaluate(center), target, 15);
  assert.deepEqual((await state()).instances, [copy]);
  assert.equal((await state()).levelDesign.objects.at(-1).capsuleId, fish.capsuleId);
  assert.equal((await state()).levelDesign.objects.length, result.levelDesign.objects.length + 1);
  await p.click('#btn-undo');
  assert.deepEqual((await state()).levelDesign, result.levelDesign);
  assert.deepEqual((await state()).instances, [copy]);
  console.log('PASS 胶囊库拖入关卡的实际落点、只读来源与拒收、触屏使用、画布实例跨栏保留原位，单步撤销');
  await done();
});

const { suite, open, assert, reload } = require('./support/level.cjs');
async function main(b) {
  const { page: p, cmd, sample, drag, state, point, click, ok, selected, done } = await open(b);
  await sample();
  const initial = await state(),
    fn = async () => (await state()).levelDesign;
  const area = async (name) => (await fn()).objects.find((o) => o.name === name);
  const cargo = await area('货舱');
  const view = async (name) => {
    await p.selectOption('#level-tools [data-bind=view]', name);
    await p.evaluate(() => editor.paint());
  };
  await view('topology');
  const origin = await point(cargo.node);
  await drag(origin, [origin[0] + 36, origin[1] - 18]);
  const moved = await area('货舱');
  assert.notDeepEqual(moved.node, cargo.node);
  assert.deepEqual({ ...moved, node: cargo.node }, cargo);
  await cmd('editArea', cargo.id);
  await p.fill('dialog[open] input[name=name]', '冷藏货舱');
  await ok();
  await cmd('passage', '', '#ld-options');
  const stern = await area('后甲板');
  await p.selectOption('dialog[open] [name=from]', cargo.id);
  await p.selectOption('dialog[open] [name=to]', stern.id);
  await p.selectOption('dialog[open] [name=direction]', 'one');
  await p.fill('dialog[open] [name=name]', '备用舷梯');
  await ok();
  const link = (await fn()).passages.at(-1);
  assert.equal(link.oneWay, true);
  assert.equal(link.to, stern.id);
  assert.equal(link.from, cargo.id);
  await cmd('arrange');
  assert.equal((await area('冷藏货舱')).x, cargo.x);
  await cmd('editArea', '', '#ld-options');
  await p.fill('dialog[open] [name=name]', '密室');
  await ok();
  const pending = await area('密室');
  assert.equal(pending.x, undefined);
  await cmd('locate', pending.id, '#ld-right');
  await click([37, 24]);
  assert(Number.isFinite((await area('密室')).x));
  await p.click('#btn-undo');
  assert.equal((await area('密室')).x, undefined);
  await p.click('#btn-redo');
  assert.equal(initial.items.length, (await state()).items.length);
  console.log(
    'PASS topology drag and arrange leave geometry intact, shared names, cross-floor passage, place draft and undo'
  );
  await cmd('manage');
  await cmd('create');
  await p.fill('dialog[open] [name=name]', '码头');
  await ok();
  await view('world');
  await cmd('addPortal', '', '#ld-options');
  await p.fill('dialog[open] [name=name]', '栈桥入口');
  const exit = (await fn()).portals.find((o) => o.name === '备用通道');
  await p.selectOption('dialog[open] [name=targetId]', exit.id);
  await ok();
  const portal = (await fn()).portals.at(-1);
  assert(portal.enabled && portal.returnable);
  assert.equal(portal.targetId, exit.id);
  await p.selectOption('#level-tools [name=level]', exit.levelId);
  assert((await fn()).levels.length === 2);
  const before = await state();
  await reload(p);
  await p.click('[data-area=level]');
  assert.deepEqual(await state(), before);
  await done();
  console.log('PASS world topology, directed entry switch settings and persisted connections');
}
suite(main).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

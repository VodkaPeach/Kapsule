const { open, suite, assert } = require('./support/progression.cjs');
async function layout(b) {
  const { page: p, state, cmd, form, ok, cancel, sample, point, drag, node, close } = await open(b);
  await sample();
  const n = node('基础工程学');
  await n.click();
  await cmd('lock', undefined, '#pg-right');
  const base = await state();
  await cmd('layout');
  const options = form().locator('select[name=direction]');
  for (const style of ['mesh', 'radial', 'right', 'down', 'free']) {
    await options.selectOption(style);
    assert.equal(await form().locator('.pg-mini rect').count(), 5);
    assert.deepEqual((await state()).progression, base.progression);
  }
  await cancel();
  await cmd('layout');
  await form().locator('[name=direction]').selectOption('down');
  await ok();
  const applied = await state();
  assert.deepEqual(applied.progression.growthItems[0], base.progression.growthItems[0]);
  assert.notDeepEqual(applied.progression.growthItems[1], base.progression.growthItems[1]);
  assert.deepEqual(applied.progression.growthConditions, base.progression.growthConditions);
  await p.click('#btn-undo');
  assert.deepEqual((await state()).progression, base.progression);
  await cmd('fit');
  const cutter = node('获得切割器'),
    tank = node('氧气瓶强化'),
    plan = node('解锁切割器图纸');
  await drag(await point(tank.locator('.pg-out')), await point(cutter));
  const end = await point(cutter.locator('.pg-in'));
  await p.keyboard.down('Shift');
  for (const r of [tank, plan]) {
    const from = await point(r.locator('.pg-out'));
    await p.mouse.click((from[0] + end[0]) / 2, (from[1] + end[1]) / 2);
  }
  await p.keyboard.up('Shift');
  await p.keyboard.press('g');
  await form().waitFor();
  assert.equal(await form().locator('[name=picked]:checked').count(), 2);
  await cmd('wrap');
  await ok();
  const grouped = (await state()).progression.growthConditions;
  assert.equal(grouped.filter((c) => c.parentId === grouped.at(-1).id).length, 2);
  await p.click('#btn-undo');
  await p.click('#btn-undo');
  assert.deepEqual((await state()).progression, base.progression);
  await node('解锁切割器图纸').click();
  await node('获得切割器').click({ modifiers: ['Shift'] });
  await cmd('copyOptions');
  await ok();
  const copied = await state(),
    d = copied.progression;
  const [draft, get] = d.growthItems.slice(-2);
  const path = (n) => d.growthPaths.find((x) => x.itemId === n.id);
  const parent = (n) => d.growthConditions.find((r) => r.pathId === path(n).id).targetId;
  assert.equal(parent(get), draft.id);
  assert.equal(parent(draft), d.growthItems[0].id);
  assert.equal(get.capsuleId, d.growthItems[2].capsuleId);
  await p.click('#btn-undo');
  assert.deepEqual((await state()).progression, base.progression);
  await p.selectOption('[data-field=graph]', { label: '潜水员技能树' });
  const one = node('打捞专精'),
    two = node('勘探专精');
  await one.waitFor();
  await cmd('fold', undefined, '.pg-zone-bar');
  await one.waitFor({ state: 'hidden' });
  assert.equal(await two.count(), 0);
  await cmd('fold', undefined, '.pg-zone-bar');
  await one.waitFor();
  const orig = await state();
  const start = await point('.pg-zone-bar [data-pg=zone]');
  await drag(start, [start[0] - 35, start[1] + 26]);
  const moved = await state();
  for (const n of orig.progression.growthItems.filter((n) => n.zoneId)) {
    const current = moved.progression.growthItems.find((m) => m.id === n.id);
    assert.notEqual(current.x, n.x);
  }
  assert.equal(await p.locator('dialog[open]').count(), 0);
  await p.click('#btn-undo');
  await one.click();
  await cmd('impact', undefined, '#pg-right');
  assert.match(await p.innerText('dialog[open]'), /最多取得 1 项/);
  await p.keyboard.press('Escape');
  await cmd('duplicate');
  await form().locator('[name=copyGroups]').check();
  await ok();
  const duplicate = await state(),
    out = duplicate.progression,
    clone = out.growthItems.at(-1);
  assert.equal(out.growthLimits.length, 2);
  assert.equal(clone.limitIds[0], out.growthLimits.at(-1).id);
  const group = out.growthConditions.findLast((c) => c.kind === 'group');
  assert.equal(out.growthConditions.filter((c) => c.parentId === group.id).length, 2);
  await p.click('#btn-undo');
  await cmd('navigate');
  await cmd('map', undefined, 'dialog[open]');
  await p.locator('.pg-overview').waitFor();
  await p.locator('.pg-overview').click();
  await cmd('navigate');
  await cmd('mark', undefined, 'dialog[open]');
  await form().locator('[name=name]').fill('专精位置');
  await ok();
  assert.equal((await state()).progression.growthBookmarks.at(-1).name, '专精位置');
  await cmd('navigate');
  await cmd('filter', undefined, 'dialog[open]');
  await form().locator('[name=cost]').fill('废金属');
  await ok();
  assert.equal(await p.locator('#pg-library [data-pg=jump]').count(), 3);
  await cmd('clearFilters');
  await p.locator('#pg-library [data-pg=jump]').filter({ hasText: '解锁切割器图纸' }).click();
  await cmd('navigate');
  await cmd('trace', 'down', 'dialog[open]');
  assert.match(await p.innerText('#pg-library'), /开放货舱探索/);
  await cmd('trace', 'clear');
  await close();
  console.log(
    'PASS reversible layout, locked card, partial branch copy, group references, zone drag and fold, minimap, saved positions, route and cross-graph filtering'
  );
}
async function touch(b) {
  const {
    page: p,
    at,
    sample,
    node,
    state,
    close
  } = await open(b, { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await sample();
  await p.selectOption('#progression-tools [data-field=graph]', { label: '潜水员技能树' });
  const tap = async (k, v, root) => at(k, v, root).tap();
  await node('打捞专精').tap();
  await tap('right', undefined, '#pg-status');
  await tap('groups', undefined, '#pg-right');
  await p.locator('[data-op]').selectOption('all');
  await p.tap('dialog[open] button[type=submit]');
  assert.equal((await state()).progression.growthConditions.find((c) => c.kind === 'group').operator, 'all');
  await tap('dismiss', undefined, '#pg-right');
  await tap('more', undefined, '#progression-tools');
  await tap('view', 'table', '.pg-more');
  await p.locator('.pg-sheet').waitFor();
  await tap('rowGraph', '0');
  await node('学会水下切割').waitFor();
  await close();
  console.log('PASS narrow touch group edits and table-to-graph selection');
}
suite(async (b) => {
  await layout(b);
  await touch(b);
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

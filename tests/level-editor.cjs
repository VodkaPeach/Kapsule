const { suite, open, assert, reload } = require('./support/level.cjs');
const fs = require('node:fs/promises');
const read = async (p, work) => {
  const wait = p.waitForEvent('download');
  await work();
  return fs.readFile(await (await wait).path());
};

async function basic(browser) {
  const {
    page: p,
    cmd,
    selected,
    state,
    sample,
    point,
    drag,
    field,
    click,
    prop,
    ok,
    done
  } = await open(browser);
  const initial = await state();
  assert.equal(initial.version, 10);
  await cmd('sample');
  await p.click('[data-io=close]');
  assert.deepEqual(await state(), initial);
  await sample();
  const original = await state(),
    fish = original.items.find((i) => i.title === '巡游鱼'),
    id = fish.id;
  const count = (s) => s.levelDesign.objects.filter((o) => o.kind === 'instance' && o.capsuleId === id).length;
  assert.equal(count(original), 3);
  assert.equal(original.snapshots.length, 1);
  const cap = p.locator('#ld-left [data-ld=cap][data-val="' + id + '"]');
  const pt = await point([26, 25]),
    b = await p.locator('#ld-board').boundingBox();
  await cap.dragTo(p.locator('#ld-board'), { targetPosition: { x: pt[0] - b.x, y: pt[1] - b.y } });
  assert.equal(count(await state()), 4);
  await cap.click();
  await click([35, 20]);
  assert.equal(count(await state()), 5);
  const target = (await selected())[0];
  assert.equal(target.capsuleId, id);
  await p.keyboard.press('Escape');
  assert.equal((await selected()).length, 1);
  await field('#ld-right [data-bind=attr]', '0.6');
  assert.equal((await selected())[0].attrs.移动速度, '0.6');
  await cmd('defaults');
  await p.locator('dialog[open] [name=v0]').fill('2');
  let prompt;
  p.once('dialog', async (d) => {
    prompt = d.message();
    await d.accept();
  });
  await ok();
  assert.match(prompt, /5 个关卡实例中，3 个会更新/);
  assert.equal((await state()).items.find((i) => i.id === id).attrs[0].value, '2');
  assert.equal((await selected())[0].attrs.移动速度, '0.6');
  await cmd('resetAttr', '移动速度');
  assert.deepEqual((await selected())[0].attrs, {});
  await p.click('#btn-undo');
  assert.equal((await selected())[0].attrs.移动速度, '0.6');
  await p.click('#btn-redo');
  const width = p.locator('#ld-right [data-bind=prop][data-key=w]');
  const height = p.locator('#ld-right [data-bind=prop][data-key=h]');
  await width.fill('3.75');
  await height.click();
  await p.waitForFunction(() => document.activeElement.dataset.key === 'h');
  await height.fill('2.5');
  await height.press('Tab');
  assert.equal((await selected())[0].h, 2.5);
  await prop('angle', 36);
  await prop('name', '关口守卫');
  assert.equal((await selected())[0].w, 3.75);
  assert.equal((await selected())[0].name, '关口守卫');
  assert.equal(await p.locator('[data-ld=inherit][data-val=x]').count(), 0);
  await cmd('inherit', 'w');
  await cmd('inherit', 'angle');
  await p.locator('#ld-board').focus();
  await p.keyboard.press('Control+d');
  const duplicate = (await selected())[0];
  assert.notEqual(duplicate.id, target.id);
  assert.equal(duplicate.capsuleId, id);
  await p.keyboard.press('Delete');
  assert.equal(count(await state()), 5);
  await p.keyboard.press('Control+z');
  assert.equal(count(await state()), 6);
  await p.keyboard.press('Control+Shift+z');
  assert.equal(count(await state()), 5);
  await click([target.x, target.y]);
  await p.keyboard.press('Control+c');
  assert.equal(await p.evaluate(() => editor.ui.clip), false);
  await p.selectOption('#level-tools [data-bind=floor]', { index: 1 });
  await p.locator('#ld-board').focus();
  await p.keyboard.press('Control+v');
  const other = (await selected())[0];
  assert.equal(other.floorId, original.levelDesign.floors[1].id);
  assert.equal(other.capsuleId, id);
  await p.mouse.click(...(await point([other.x, other.y])), { button: 'right' });
  await cmd('run', 'fork');
  assert.equal((await state()).items.length, original.items.length + 1);
  assert.notEqual((await selected())[0].capsuleId, id);
  await p.click('#btn-undo');
  assert.equal((await state()).items.length, original.items.length);
  assert.equal(count(await state()), 6);
  const updated = await state();
  for (const key of ['instances', 'edges', 'systems', 'cycle', 'controls'])
    assert.deepEqual(updated[key], original[key]);
  await reload(p);
  assert(await p.isVisible('#level-area'));
  assert.equal(await p.inputValue('#level-tools [data-bind=floor]'), other.floorId);
  assert.deepEqual(await state(), updated);
  console.log(
    'PASS drag, repeat, inherited speed and overrides, default impact, same-source and independent copies, cross-floor undo and reload'
  );
  const exported = JSON.parse(
    await read(p, async () => {
      await p.click('#btn-workspace');
      await p.click('[data-io=download]');
    })
  );
  assert.equal(exported.workspace, 'level');
  await p.click('[data-io=import]');
  const input = p.locator('#io-input');
  await input.fill(JSON.stringify(exported));
  await p.click('[data-io=check]');
  assert.match(await p.locator('#exchange').textContent(), /内容已是最新/);
  await p.click('[data-io=done]');
  const patch = {
    type: 'kapsule-workspace',
    workspace: 'level',
    version: 1,
    mode: 'delta',
    source: exported.source,
    delete: { objects: [target.id] }
  };
  const show = async () => {
    await p.click('#btn-workspace');
    await p.click('[data-io=import]');
    await input.fill(JSON.stringify(patch));
    await p.click('[data-io=check]');
  };
  await show();
  assert(await p.isDisabled('[data-io=apply]'));
  await p.click('[data-io=close]');
  assert.equal(count(await state()), 6);
  await show();
  await p.check('#exchange [name=confirmDelete]');
  await p.click('[data-io=apply]');
  await p.locator('#exchange').waitFor({ state: 'hidden' });
  assert.equal(count(await state()), 5);
  assert.equal((await state()).snapshots.length, 2);
  await p.click('#btn-undo');
  assert.equal(count(await state()), 6);
  await p.click('#btn-redo');
  assert.equal(count(await state()), 5);
  await p.click('#btn-undo');
  console.log(
    'PASS level UI export, duplicate preview, deletion confirmation, cancel, import snapshot and whole undo'
  );
  await p.selectOption('#level-tools [data-bind=floor]', target.floorId);
  await cmd('outputs');
  const svg = String(await read(p, () => cmd('file', 'svg')));
  assert(svg.includes('<svg') && svg.includes('关口守卫') && svg.includes('驾驶室'));
  await cmd('outputs');
  const png = await read(p, () => cmd('file', 'png'));
  assert.equal(png.subarray(1, 4).toString(), 'PNG');
  console.log('PASS SVG and PNG downloads');
  await done();
}
async function blank(browser) {
  const { page: p, cmd, selected, state, point, drag, field, click, ok, done } = await open(browser);
  await cmd('newLevel');
  await p.fill('dialog[open] [name=name]', '练习');
  await p.selectOption('dialog[open] [name=view]', 'side');
  await ok();
  const read = async () => (await state()).levelDesign;
  assert.equal((await read()).levels[0].view, 'side');
  const draw = async (key, a, b) => {
    await p.focus('#ld-board');
    await p.keyboard.press(key);
    await drag(await point(a), await point(b));
  };
  await draw('r', [-7, -4], [3, 2]);
  const rect = (await selected())[0];
  assert.equal(rect.kind, 'rect');
  assert.equal(rect.w, 10);
  await draw('o', [6, 4], [9, 6]);
  assert.equal((await selected())[0].kind, 'ellipse');
  await p.keyboard.press('p');
  for (const p of [
    [6, -4],
    [11, -3],
    [7, 0]
  ])
    await click(p);
  await p.keyboard.press('Enter');
  assert.equal((await selected())[0].points.length, 3);
  await cmd('vertices');
  await cmd('addVertex');
  assert.equal((await selected())[0].points.length, 4);
  await cmd('delVertex');
  assert.equal((await selected())[0].points.length, 3);
  await p.click('#ld-palette [title=墙体]');
  await drag(await point([-8, 5]), await point([2, 5]));
  assert((await selected())[0].blockSight);
  await p.keyboard.press('m');
  await click([-4, -7]);
  await click([1, -7]);
  assert.match(await p.evaluate(() => editor.ui.measure.label), /5 米/);
  await p.keyboard.press('Escape');
  await p.click('#ld-palette [title^=区域]');
  await drag(await point([-9, -6]), await point([4, 4]));
  const area = (await selected())[0];
  assert.equal(area.kind, 'area');
  await cmd('newItem');
  await p.fill('dialog[open] [name=title]', '锚');
  await ok();
  await click([-4, 1]);
  await p.keyboard.press('Escape');
  const item = (await selected())[0];
  assert.equal(item.areaId, area.id);
  await drag(await point([-6, -6]), await point([-5, -3]));
  const moved = (await read()).objects.find((o) => o.id === item.id);
  assert.equal(moved.y, 4);
  assert.equal(moved.areaId, area.id);
  await cmd('newFloor');
  await p.fill('dialog[open] [name=name]', '海面');
  await ok();
  assert.equal((await read()).floors.length, 2);
  await cmd('manage');
  await cmd('copy', null, '#ld-manage');
  await ok();
  assert.equal((await read()).levels.length, 2);
  await cmd('tab', 'layers');
  await cmd('newLayer');
  await ok();
  assert.equal((await read()).layers.length, 33);
  assert(await p.evaluate(() => !!KapsuleProjects.normalize(K.projectView.get())));
  console.log(
    'PASS side view, drawing, polygons, wall flags, measurement, region membership, move, floor, duplicate and layer management'
  );
  await done();
}
suite(async (b) => {
  await basic(b);
  await blank(b);
}).catch((err) => {
  console.error(err);
  process.exitCode = 1;
});

const { suite, open, assert } = require('./support/level.cjs');
const form = 'dialog[open] ';
const shot = async (p, name) => {
  if (process.env.LD_SHOTS) {
    await p.waitForTimeout(120);
    await p.screenshot({ path: process.env.LD_SHOTS + '/ld06-' + name + '.png' });
  }
};
async function checkMap(p) {
  const bounds = await p.locator('.ld-review').evaluate((root) => {
    const top = root.querySelector('.ld-diff-legend').getBoundingClientRect().top;
    return Array.from(root.querySelectorAll(':scope>svg,.ld-side-map>div>svg'), (s) => [
      top - s.getBoundingClientRect().bottom,
      getComputedStyle(s).overflow
    ]);
  });
  assert(
    bounds.length > 0 && bounds.every(([gap, clip]) => gap >= 0 && clip !== 'visible'),
    JSON.stringify(bounds)
  );
}
const apply = async (p) => {
  await p.click('[data-io=apply]');
  await p.locator('#exchange').waitFor({ state: 'hidden' });
};
const show = async (p, data) => {
  await p.fill('#io-input', JSON.stringify(data));
  await p.click('[data-io=check]');
};
async function scope(b) {
  const { page: p, sample, cmd, done, state } = await open(b);
  await sample();
  const d = (await state()).levelDesign;
  const cargo = d.objects.find((a) => a.name === '货舱'),
    fish = d.objects.find((a) => a.name === '巡游鱼 01'),
    secret = d.objects.find((a) => a.name === '驾驶室');
  await p.click('#btn-workspace');
  await p.click('[data-io=export]');
  await p.selectOption('#exchange [name=scope]', 'areas');
  await p.check('#exchange [name=ids][value="' + cargo.id + '"]');
  const file = async () => JSON.parse(await p.inputValue('#exchange textarea'));
  assert.equal((await file()).objects.length, 7);
  await shot(p, 'manifest');
  await p.selectOption('#exchange [name=deps]', 'extend');
  await p.selectOption('#exchange [name=extendId]', secret.id);
  assert((await file()).objects.some((r) => r.id === secret.id));
  await p.click('[data-less]');
  assert.equal((await file()).objects.length, 7);
  await p.uncheck('#exchange [name=fullRoutes]');
  assert.equal((await file()).routes.length, 0);
  await p.selectOption('#exchange [name=deps]', 'only');
  const only = await file();
  assert.equal(only.items.length, 0);
  await p.click('[data-io=close]');
  await p.click('#btn-workspace');
  await p.click('[data-io=import]');
  await show(p, only);
  await p.selectOption('[name=mode]', 'new');
  assert.match(await p.innerText('#exchange'), /等待关联/);
  await shot(p, 'links');
  await apply(p);
  assert.equal((await state()).exchange.levelPending.length, 1);
  await p.click('#btn-workspace');
  await p.click('[data-io=history]');
  await p.click('[data-io=resolve-0]');
  assert.match(await p.innerText('#exchange'), /外部引用/);
  await p.click('[data-io=close]');
  await done();
  console.log(
    'PASS scope manifest, manual extensions, external route, import with missing definitions and pending review'
  );
}
async function tasks(b) {
  const { page: p, sample, cmd, done, state } = await open(b);
  await sample();
  await p.evaluate(() => {
    editor.edit((d) => LD.copyLevel(d, d.levels[0], '另一艘船'), '第二关');
    editor.select([editor.sc.all.find((o) => o.name === '货舱').id], true);
    editor.render();
  });
  await cmd('levelTask', null, '#ld-right');
  const task = async () => JSON.parse((await p.inputValue(form + 'textarea')).split('本次任务数据').at(-1));
  assert.equal((await task()).data.objects.length, 7);
  await p.check('[name=taskRemove]');
  await p.fill(form + '[name=goal]', '靠近岩石留一条潜行路径');
  const { data, source } = await task();
  assert(data.objects.every((o) => !o.name?.includes('驾驶室')));
  const find = (title) => data.items.find((a) => a.title === title).id;
  const fish = data.objects.find((a) => a.capsuleId === find('巡游鱼')),
    boxes = data.objects.filter((a) => a.capsuleId === find('货箱')),
    rock = data.objects.find((a) => a.capsuleId === find('岩石'));
  await shot(p, 'task');
  const save = p.waitForEvent('download');
  await cmd('file', null, form);
  await save;
  await p.keyboard.press('Escape');
  await p.evaluate(
    (id) =>
      editor.edit((d) => {
        d.objects.find((r) => r.id === id).x = 28;
      }, '本地移动'),
    fish.id
  );
  const previous = await state();
  const proposal = {
    type: data.type,
    version: 1,
    workspace: 'level',
    scope: 'areas',
    mode: 'delta',
    source,
    objects: [
      { id: fish.id, x: 30, attrs: { 移动速度: '0.7' } },
      { id: boxes[0].id, angle: 20 },
      { id: rock.id, x: rock.x + 0.5 }
    ],
    placements: [
      {
        id: 'extra',
        mode: 'scatter',
        areaId: fish.areaId,
        count: 2,
        gap: 3,
        seed: 7,
        floorId: fish.floorId,
        layerId: boxes[0].layerId,
        capsuleId: find('氧气瓶')
      }
    ],
    delete: { objects: [boxes[1].id] }
  };
  const resume = async () => {
    await cmd('levelTask', null, '#ld-right');
    await cmd('resumeTask', null, form);
    assert.match(await p.innerText('#exchange'), /范围限制/);
  };
  await resume();
  const other = previous.levelDesign.objects.find((o) => o.name === fish.name && o.id !== fish.id);
  await show(p, { ...proposal, placements: [], objects: [{ id: other.id, x: 29 }] });
  assert.match(await p.innerText('#exchange'), /超出任务/);
  await p.click('[data-io=edit]');
  await show(p, proposal);
  await p.locator('[name=conflict-0]').waitFor();
  assert(await p.isDisabled('[data-io=apply]'));
  assert.match(await p.innerText('#exchange'), /放下 2/);
  await shot(p, 'overlay');
  await checkMap(p);
  await p.click('[data-review-view=side]');
  await p.locator('.ld-side-map>div>svg').first().waitFor();
  assert.equal(await p.locator('.ld-side-map>div>svg').count(), 2);
  await shot(p, 'side');
  await checkMap(p);
  assert.match(await p.innerText('.ld-side-map'), /外部提议/);
  await p.click('[data-review-view=list]');
  await p.locator('[data-review-view=list][aria-pressed=true]').waitFor();
  await p.selectOption('[name=reviewChange]', 'remove');
  await p.click('[data-io=omitAll]');
  await p.locator('.ld-excluded').waitFor();
  assert(!(await p.locator('[name=confirmDelete]').count()));
  await p.selectOption('[name=reviewChange]', '');
  await p.locator('.ld-diff-entry[data-kind=conflict]').waitFor();
  await p.uncheck('.ld-diff-entry[data-kind=conflict] [name=includeEntry]');
  await p.locator('[data-io=apply]:enabled').waitFor();
  await shot(p, 'list');
  await p.click('[data-io=close]');
  assert.deepEqual(await state(), previous);
  await resume();
  await show(p, proposal);
  await p.selectOption('[name=conflict-0]', 'remote');
  await p.locator('[name=confirmDelete]').waitFor();
  assert(await p.isDisabled('[data-io=apply]'));
  await p.check('[name=confirmDelete]');
  await apply(p);
  const changed = await state(),
    now = changed.levelDesign;
  assert.equal(now.objects.find((o) => o.id === fish.id).attrs.移动速度, '0.7');
  assert.equal(now.objects.find((o) => o.id === fish.id).x, 30);
  assert(!now.objects.some((o) => o.id === boxes[1].id));
  assert.equal(now.objects.length, previous.levelDesign.objects.length + 1);
  assert.deepEqual(changed.items, previous.items);
  assert.deepEqual(
    now.objects.find((o) => o.id === other.id),
    other
  );
  assert.equal(changed.snapshots.length, previous.snapshots.length + 1);
  await p.click('#btn-undo');
  assert.deepEqual((await state()).levelDesign, previous.levelDesign);
  await done();
  console.log(
    'PASS cargo task, active scope guard, stale move, assisted layout, map, side and list, skip, cancellation, explicit deletion, two levels, snapshot and one undo'
  );
}
async function touch(b) {
  const {
    page: p,
    cmd,
    sample,
    done,
    state
  } = await open(b, { hasTouch: true, viewport: { width: 390, height: 844 } });
  await sample();
  await p.evaluate(() => (document.documentElement.dataset.theme = 'dark'));
  const before = await state(),
    delta = await p.evaluate(() => LD.specialExamples.handoff().delta);
  await p.tap('#btn-workspace');
  await p.tap('[data-io=import]');
  const huge = structuredClone(delta);
  huge.placements[0].count = 4000;
  huge.placements[0].gap = 800;
  await show(p, huge);
  await p.tap('[data-io=cancelLayout]');
  await p.locator('#io-input').waitFor();
  assert.deepEqual(await state(), before);
  await show(p, delta);
  await p.locator('.ld-review').waitFor();
  await shot(p, 'touch');
  await checkMap(p);
  await p.tap('[data-review-view=side]');
  await p.locator('.ld-side-map').waitFor();
  await shot(p, 'side-touch');
  await checkMap(p);
  await p.tap('[data-review-view=list]');
  await p.selectOption('[name=reviewArea]', { index: 1 });
  await p.selectOption('[name=reviewKind]', 'objects/instance');
  await p.tap('[data-io=omitAll]');
  await p.locator('.ld-excluded').first().waitFor();
  await shot(p, 'reject-touch');
  assert(
    await p.evaluate(() =>
      [...document.querySelectorAll('#exchange,#exchange section,.ld-review')].every(
        (n) => n.scrollWidth - n.clientWidth < 3
      )
    )
  );
  await p.tap('[data-io=includeAll]');
  await p.locator('[name=confirmDelete]').waitFor();
  await p.tap('[data-io=close]');
  assert.deepEqual(await state(), before);
  await done();
  console.log(
    'PASS touch review, area and type filters, large candidate cancellation, narrow dark and no design changes'
  );
}
suite(async (b) => {
  await scope(b);
  await tasks(b);
  await touch(b);
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

const { suite, open, assert } = require('./support/level.cjs');
const { L } = require('./support/level-model.cjs');
const region = {
  kind: 'area',
  x: 3,
  y: -2,
  w: 31,
  h: 17,
  angle: 53,
  points: [
    [-0.5, -0.5],
    [0.5, -0.5],
    [0.5, 0.1],
    [0, 0.1],
    [0, 0.5],
    [-0.5, 0.5]
  ]
};
const opts = {
  mode: 'scatter',
  count: 16,
  gap: 3.5,
  region,
  seed: 'n1',
  scaleMin: 0.5,
  scaleMax: 1.5,
  rotMin: 20,
  rotMax: 120
};
const run = (o) => L.consume(L.layout(o));
const points = run(opts);
assert.equal(points.short, 0);
assert.deepEqual(run(opts), points);
assert.notDeepEqual(run({ ...opts, seed: 'n2' }), points);
for (const [i, a] of points.coords.entries()) {
  assert(L.hit(region, a.p) && a.angle >= 20 && a.angle <= 120 && a.scale >= 0.5 && a.scale <= 1.5);
  for (const b of points.coords.slice(0, i)) assert(L.dist(a.p, b.p) >= 3.5);
}
assert.equal(run({ ...opts, gap: 100 }).short, 15);
assert.equal(run({ ...opts, density: 10 }).size, Math.round(L.areaOf(L.vertices(region)) / 10));
const path = [
  [0, 0],
  [6, 0],
  [6, 4]
];
assert.deepEqual(
  run({ mode: 'along', points: path, count: 6 }).coords.map((r) => r.p),
  [
    [0, 0],
    [2, 0],
    [4, 0],
    [6, 0],
    [6, 2],
    [6, 4]
  ]
);
assert.deepEqual(
  run({ mode: 'brush', points: path, gap: 3 }).coords.map((r) => r.p),
  [
    [0, 0],
    [3, 0],
    [6, 0],
    [6, 3]
  ]
);
console.log('PASS seeded density, angle, scale, separation and shortfall, uniform path sampling');
suite(async (b) => {
  const { page: p, cmd, sample, selected, state, drag, point, click, ok, done } = await open(b);
  await sample();
  const initial = await state(),
    id = initial.items.find((i) => i.title === '巡游鱼').id;
  const tool = async (name) => {
    await cmd('cap', id, '#ld-left');
    await p.selectOption('#ld-options [name=tool]', name);
  };
  const cancel = async () => {
    await cmd('cancel', '', '#ld-options');
    assert.deepEqual(await state(), initial);
  };
  const input = (key, x) => p.fill('dialog[open] [name=' + key + ']', String(x));
  const preview = async () => {
    await p.waitForSelector('#ld-options [data-ld=applyLayout]');
    return p.evaluate(() => editor.ui.candidate.rows.map(({ id, ...o }) => o));
  };
  const scatter = async () => {
    await tool('scatter');
    await p.selectOption(
      'dialog[open] [name=area]',
      initial.levelDesign.objects.find((a) => a.name === '货舱').id
    );
    await input('count', 12);
    await input('scaleMax', 1.4);
    await input('seed', '534');
    await ok();
    return preview();
  };
  await tool('brush');
  await input('gap', 3);
  await ok();
  await drag(await point([21, 19]), await point([37, 19]), 12);
  assert((await preview()).length > 3);
  await cancel();
  await tool('array');
  await input('count', 5);
  await ok();
  await drag(await point([21, 18]), await point([32, 12]));
  assert.equal((await preview()).length, 5);
  await cancel();
  await tool('matrix');
  await input('cols', 5);
  await input('rows', 4);
  await ok();
  await click([24, 26]);
  assert.equal((await preview()).length, 20);
  await cancel();
  await tool('along');
  await ok();
  await click([21, 22]);
  await click([26, 26]);
  await click([32, 29]);
  await cmd('finish', '', '#ld-options');
  assert.equal((await preview()).length, 6);
  await cancel();
  const test = await scatter();
  assert.equal(test.length, 12);
  await cancel();
  assert.deepEqual(await scatter(), test);
  if (process.env.LD_SHOTS) await p.screenshot({ path: process.env.LD_SHOTS + '/scatter.png' });
  await cmd('applyLayout');
  assert.equal((await selected()).length, 12);
  const after = await state();
  assert.deepEqual(after.items, initial.items);
  await p.click('#btn-undo');
  assert.deepEqual((await state()).levelDesign, initial.levelDesign);
  await p.click('#btn-redo');
  assert.deepEqual((await state()).levelDesign, after.levelDesign);
  await tool('scatter');
  await input('count', 50000);
  await input('gap', 200);
  await ok();
  await p.waitForSelector('#ld-progress');
  await cmd('cancel', '', '#ld-options');
  await p.waitForFunction(() => !editor.ui.running && !editor.ui.candidate);
  assert.deepEqual((await state()).levelDesign, after.levelDesign);
  await done();
  console.log(
    'PASS brush, array, matrix, drawn path, seeded preview repeat, cancellation in progress and bulk undo'
  );
}).catch((err) => {
  console.error(err);
  process.exitCode = 1;
});

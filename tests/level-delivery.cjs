const { assert, L, P, ship } = require('./support/level-model.cjs');
const copy = structuredClone;
const sample = ship();
const options = (s) => ({ ...L.deliveryOptions(L.scene(s)), views: Object.keys(L.outputViews) });
const local = (kind, key) => sample.exchange.links.find((a) => a.kind === kind && a.key === key).id;
const hold = local('floors', 'hold'),
  fish = local('objects', 'fish-a'),
  species = local('items', 'fish');
{
  const s = copy(sample),
    d = s.levelDesign;
  L.copyLevel(d, d.levels[0], '不外发的设计');
  const other = d.levels.find((l) => l.id !== d.levels[0].id);
  const secret = '私有文件夹-43721';
  other.notes = secret;
  const top = d.objects.find((o) => o.floorId === d.floors[1].id);
  top.name = '顶部独有' + secret;
  s.items.push({ ...copy(s.items[0]), id: L.id(), title: secret });
  d.kits.push({ ...copy(d.kits[0]), id: L.id(), name: secret });
  d.levelMedia.push({ id: L.id(), name: secret });
  d.runs.push(L.consume(L.runCases(s, [d.cases[0]]))[0].run);
  const before = copy(s);
  const opt = options(s);
  const pkg = L.consume(L.prepareDelivery(s, opt));
  assert.equal(pkg.checks.length, 1);
  assert.equal(pkg.state.levelDesign.runs.length, 1);
  assert.equal(pkg.state.levelDesign.levels.length, 1);
  assert.equal(pkg.state.items.length, 10);
  assert(!pkg.state.exchange && !pkg.state.controls && !pkg.state.snapshots);
  const a = L.deliverySlice(s, L.deliveryOptions(L.scene(s), d.deliveries[0]));
  assert(!JSON.stringify(a).includes(secret));
  assert(!a.full.length && !a.state.levelDesign.runs.length);
  assert(a.state.levelDesign.objects.every((o) => o.floorId === hold));
  assert(!a.state.levelDesign.passages.some((r) => !a.state.levelDesign.objects.some((o) => o.id === r.to)));
  assert(a.issues.length);
  assert.throws(() => L.deliverySlice(s, { ...opt, layerIds: [] }), /图层/);
  assert.throws(() => L.deliverySlice(s, { ...opt, floorIds: [] }), /空间层/);
  assert.throws(() => L.deliverySlice(s, { ...opt, views: [] }), /视图/);
  const sub = copy(opt);
  sub.layerIds = sub.layerIds.filter((id) => id !== d.objects.find((o) => o.id === fish).layerId);
  const layers = L.deliverySlice(s, sub);
  assert(!layers.state.levelDesign.objects.some((a) => a.id === fish));
  assert(!layers.state.levelDesign.patrols.some((a) => a.objectId === fish));
  const many = L.deliveryOptions(L.scene(s), { levelIds: d.levels.map((a) => a.id) });
  const both = L.deliverySlice(s, many);
  assert.equal(both.state.levelDesign.levels.length, 2);
  assert.equal(both.full.length, 2);
  assert.deepEqual(s, before);
  const saved = L.capture(s, d.levels[0].id, '交付前');
  assert(saved.saved.deliveries?.some((a) => a.id === d.deliveries[0].id));
  assert.deepEqual(P.normalize(s).levelDesign.deliveries, d.deliveries);
  console.log(
    'PASS delivery presets, history, multi-level scope, floor/layer privacy, pruning, checks and immutable originals'
  );
}
{
  const s = copy(sample),
    d = s.levelDesign,
    card = s.items.find((a) => a.id === species);
  d.levels[0].meters = 0.25;
  d.levels[0].unit = '格';
  d.floors[0].height = -3;
  const o = d.objects.find((r) => r.id === fish);
  Object.assign(o, { angle: 45, flipX: true, w: 8, attrs: { 移动速度: '2.5' }, blockEnemy: true });
  const wall = d.objects.find((o) => o.kind === 'wall');
  wall.flipX = true;
  wall.angle = 12;
  const note = {
    id: 'markThis',
    kind: 'note',
    x: 5,
    y: 6,
    w: 3,
    h: 4,
    name: '不进入引擎的批注',
    layerId: o.layerId,
    floorId: o.floorId
  };
  d.objects.push(note);
  const opt = { ...options(s), engine: 'gOdOt', unit: 100 };
  const before = copy(s);
  const data = L.engineData(L.deliverySlice(s, opt));
  const level = data.levels[0],
    floor = level.floors[0],
    row = floor.objects.find((a) => a.id === fish);
  assert.equal(level.scale, 25);
  assert.equal(data.coordinates.unitsPerMeter, 100);
  assert.deepEqual(
    row.position,
    L.xy(o).map((v) => v * 25)
  );
  assert.equal(floor.height, -75);
  assert.equal(row.size[0], 200);
  assert.equal(row.rotation, 45);
  assert(row.flipX);
  assert.equal(row.ranges[0].radius, 325);
  assert.equal(row.resource, card.engineRefs[0].key);
  assert.equal(data.unmapped.length, 9);
  assert.equal(row.attributes[0].value, '2.5');
  assert.equal(row.overrides.attributes.移动速度, '2.5');
  assert.equal(data.definitions.find((a) => a.id === species).attributes[0].value, '1.5');
  assert.deepEqual(
    floor.objects.find((a) => a.id === wall.id).outline,
    L.vertices(L.effective(wall)).map((p) => p.map((v) => v * 25))
  );
  assert.equal(floor.objects.find((a) => a.id === wall.id).thickness, wall.thickness * 25);
  assert(floor.blockerIds.includes(fish) && floor.wallIds.includes(wall.id));
  assert.equal(level.routes[0].points[0].x, 25 * d.routes[0].points[0].x);
  assert.equal(level.generators[0].gap, 25 * d.generators[0].gap);
  assert.equal(level.players[0].modes[0].speed, 75);
  assert.equal(level.triggers.length, 4);
  const ids = new Set(level.floors.flatMap((f) => f.objects.map((a) => a.id)));
  for (const a of level.passages)
    for (const id of [a.from, a.to, a.doorId].filter(Boolean)) assert(ids.has(id));
  for (const a of level.patrols) {
    assert(ids.has(a.objectId));
    assert(level.routes.some((b) => b.id === a.routeId));
  }
  for (const a of level.triggers) if (a.event.objectId) assert(ids.has(a.event.objectId));
  for (const a of level.generators[0].pool) assert(level.prototypes.some((b) => b.capsuleId === a.ref));
  assert(
    !JSON.stringify(data).match(
      /不进入引擎的批注|deliv.+eries|"layerId"|"node"|\.pdf|"bookmarks"|"viewport"|Salvage\/PatrolFish/
    )
  );
  opt.engine = '';
  const any = L.engineData(L.deliverySlice(s, opt));
  assert.equal(any.unmapped.length, 9);
  assert(!any.unmapped.includes(species));
  assert.deepEqual(any.definitions.find((r) => r.id === species).resources, card.engineRefs);
  opt.engine = 'Unity';
  assert.equal(
    L.engineData(L.deliverySlice(s, opt)).definitions.find((a) => a.id === species).resource,
    card.engineRefs[1].key
  );
  assert.deepEqual(s, before);
  assert.throws(
    () =>
      L.assetRefs([
        { engine: 'Unity', key: 'a' },
        { engine: 'unity', key: 'b' }
      ]),
    /重复/
  );
  console.log(
    'PASS engine units, inherited range and override values, rotated wall, scaled patrol, generator references and per-engine mapping'
  );
}
{
  const s = copy(sample),
    d = s.levelDesign,
    opts = options(s);
  d.objects.find((o) => o.id === fish).notes = '=1+1';
  d.levels[0].notes = '多行\n换行 | <img src=x> [链接](url)';
  const run = L.consume(L.runCases(s, [d.cases[0]]))[0].run;
  d.runs.push(run);
  const pkg = L.consume(L.prepareDelivery(s, opts)),
    sheet = L.sheetTable(pkg);
  const csv = L.deliveryCSV(sheet),
    md = L.deliveryMarkdown(pkg);
  assert(csv.startsWith('\ufeff"类别"'));
  assert(csv.includes('"\'=1+1"'));
  assert(md.includes('84.87') && md.includes('暴露') && md.includes('强度') && md.includes('警报'));
  assert(md.includes('&lt;img') && !md.includes('<img'));
  const filter = copy(opts);
  for (const k of 'notes beats checks reports coords routes ranges'.split(' ')) filter.include[k] = false;
  const slim = L.consume(L.prepareDelivery(s, filter));
  assert(!slim.state.levelDesign.runs.length && !slim.state.levelDesign.journeys[0].beats);
  assert(!L.sheetTable(slim)[0].includes('X'));
  assert(!L.deliveryMarkdown(slim).match(/=1\+1|强度|暴露|检查|# 走查|路线点|img/));
  const task = L.taskPacket(L.scene(s), { task: 'enemy', scope: { scope: 'levels', ids: [d.levels[0].id] } });
  assert(!JSON.stringify(task.context.data).match(/res:\/\/|Salvage\/PatrolFish|=1\+1|<img/));
  console.log(
    'PASS CSV text cells, escaped Markdown, notes, beat/check/record flags and restricted AI context'
  );
}

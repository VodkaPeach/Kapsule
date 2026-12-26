const { assert, X, L, blank, ship, P } = require('./support/level-model.cjs');
const { minimal, delta } = L.specialExamples.handoff();
const s = ship(),
  d = s.levelDesign;
const local = (kind, key) => s.exchange.links.find((a) => a.kind === kind && a.key === key).id;
const cargo = local('objects', 'cargo'),
  fish = local('objects', 'fish-a'),
  other = local('objects', 'fish-c'),
  box = local('objects', 'box-1'),
  remove = local('objects', 'box-2');
const scope = { scope: 'areas', ids: [cargo] };
const patch = (g, part) => ({
  ...X.defaults,
  workspace: 'level',
  mode: 'delta',
  scope: 'areas',
  source: g.source,
  ...part
});
{
  const original = structuredClone(s);
  const a = X.preview(blank(), minimal);
  assert.equal(a.placementReport[0].placed, 3);
  assert(!X.preview(a.result, minimal).changed);
  const points = (state, raw) =>
    L.consume(L.layoutFile(state, raw))
      .file.objects.filter((o) => o.kind === 'instance')
      .map(L.xy);
  const tiny = { ...minimal, placements: [{ ...minimal.placements[0], gap: 200, count: 4 }] };
  const short = X.preview(blank(), tiny);
  assert.equal(short.placementReport[0].placed, 1);
  assert.equal(short.result.levelDesign.objects.filter((o) => !L.placed(o)).length, 3);
  const next = structuredClone(minimal);
  next.placements[0].seed++;
  assert.notDeepEqual(points(blank(), next), points(blank(), minimal));
  const d = structuredClone(minimal);
  d.objects.push({
    id: 'barrier',
    floorId: 'f',
    layerId: 'l',
    kind: 'wall',
    x: 5,
    y: 5,
    w: 10,
    h: 1,
    thickness: 0.4
  });
  d.routes = [
    {
      id: 'line',
      levelId: 'dock',
      floorId: 'f',
      name: '线',
      points: [
        { id: 'a', x: 0, y: 2 },
        { id: 'b', x: 9, y: 2 }
      ]
    }
  ];
  d.portals = [{ id: 'entry', levelId: 'dock', floorId: 'f', name: '入口', x: 5, y: 3 }];
  const choices = {
    near: { targetId: 'barrier', radius: 4 },
    entrance: { portalId: 'entry' },
    center: { avoid: false },
    wall: { targetId: 'barrier', face: true },
    path: { routeId: 'line' },
    scatter: {}
  };
  for (const [mode, opts] of Object.entries(choices)) {
    const rule = { ...minimal.placements[0], mode, count: 2, gap: 2, ...opts };
    d.placements = [rule];
    const p = points(blank(), d);
    assert.equal(p.length, 2);
    assert(p.every(L.point), mode + ' ' + JSON.stringify(p));
    assert(L.dist(...p) >= 2);
    assert.deepEqual(p, points(blank(), d));
    if (mode === 'center') assert.deepEqual(p[0], [4, 5]);
    if (mode === 'path') assert(p.every((a) => a[1] === 2));
    if (mode === 'near' || mode === 'entrance')
      assert(p.every((a) => L.dist(a, [5, mode === 'near' ? 5 : 3]) <= 4.00001));
    if (mode === 'wall') assert(p.every((a) => Math.abs(a[1] - 5) > 1.1));
    if (mode === 'scatter') assert(p.every((a) => Math.abs(a[1] - 5) > 1.1));
    assert(!X.preview(X.preview(blank(), d).result, d).changed);
  }
  const twice = X.preview(s, delta);
  assert(!X.preview(twice.result, delta).changed);
  assert.equal(twice.placementReport[0].placed, 2);
  const it = L.layoutFile(s, delta);
  assert(!it.next().done);
  it.return();
  assert(it.next().done);
  assert.deepEqual(s, original);
  const invalid = structuredClone(minimal);
  invalid.placements[0].count = 50001;
  assert.throws(() => X.preview(blank(), invalid), /50,000/);
  const dup = structuredClone(minimal);
  dup.placements.push(dup.placements[0]);
  assert.throws(() => X.parse(dup), /唯一/);
  console.log(
    'PASS six seeded placement modes, collision, gaps, exact coordinates, unplaced shortfall, cancel, limits and deterministic replay'
  );
}
{
  const before = structuredClone(s);
  const contexts = new Map();
  for (const task of Object.keys(L.levelTasks)) {
    const pack = L.taskPacket(L.scene(s), { task, scope, remove: true });
    assert(pack.text.includes('本次任务数据'));
    assert(pack.text.includes('可') || pack.text.includes('分析'));
    assert.deepEqual(
      JSON.parse(pack.text.split('本次任务数据').at(-1)),
      JSON.parse(JSON.stringify(pack.context))
    );
    if (task === 'cases') assert(pack.text.includes('当前范围缺少'));
    if (task !== 'analysis' && task !== 'cases') {
      const sample = JSON.parse(pack.text.split('本次任务数据')[0].trim().split('\n').at(-1));
      assert.equal(sample.source, pack.guard.source);
      assert.equal(sample.scope, pack.context.data.scope);
      assert.equal(sample.mode, task === 'create' ? 'full' : 'delta');
      L.guardInput(s, X.parse(sample), { guard: pack.guard });
      if (task === 'create')
        assert.equal(X.preview(s, sample, { guard: pack.guard }).result.levelDesign.levels.length, 2);
    }
    contexts.set(task, pack);
  }
  for (const task of Object.keys(L.levelTasks).filter((k) => k !== 'analysis')) {
    const pack = L.taskPacket(L.scene(s), { task });
    const sample = JSON.parse(pack.text.split('本次任务数据')[0].trim().split('\n').at(-1));
    const preview = X.preview(s, sample, { guard: pack.guard });
    assert(!preview.problems.length, task);
  }
  const { context, guard } = contexts.get('arrange');
  assert.equal(context.data.objects.length, 7);
  assert.equal(context.editable.objects.length, 7);
  assert(!context.data.objects.some((a) => a.id === other));
  assert(!context.data.runs && !context.data.versions && !context.data.reviews);
  const proposal = patch(guard, {
    objects: [
      { id: fish, x: 30, y: 23, attrs: { 移动速度: '0.7' } },
      { id: box, angle: 30 }
    ],
    delete: { objects: [remove] }
  });
  const preview = (state, changes, options = {}) =>
    X.preview(state, changes, { guard, review: true, ...options });
  const result = preview(s, proposal);
  assert.equal(result.counts.删除, 1);
  assert.equal(result.counts.更新, 2);
  assert.equal(result.review.rows.length, 3);
  assert.equal(result.result.levelDesign.objects.find((r) => r.id === fish).attrs.移动速度, '0.7');
  assert.deepEqual(result.result.items, s.items);
  assert.deepEqual(s, before);
  const changed = structuredClone(s);
  changed.levelDesign.objects.find((a) => a.id === fish).x = 31;
  const guarded = preview(changed, { ...proposal, baseline: {} });
  assert.equal(guarded.conflicts.length, 1);
  const key = guarded.conflicts[0].t;
  const choose = preview(changed, proposal, {
    reject: [X.token('objects', remove)],
    decisions: { [key]: 'remote' }
  });
  assert(!choose.problems.length);
  assert.equal(choose.counts.删除, 0);
  assert.equal(choose.result.levelDesign.objects.find((o) => o.id === fish).x, 30);
  const refuse = preview(changed, proposal, { reject: [X.token('objects', fish)] });
  assert(!refuse.problems.length);
  assert.equal(refuse.counts.更新, 1);
  const none = preview(s, proposal, { reject: result.review.rows.map((r) => r.key) });
  assert(!none.changed);
  assert.strictEqual(X.commitData(s, none), s);
  assert.throws(() => preview(s, patch(guard, { objects: [{ id: other, x: 30 }] })), /超出任务/);
  assert.throws(() => preview(s, patch(guard, { objects: [{ id: fish, x: 48, y: 12 }] })), /超出所选/);
  assert.throws(() => preview(s, patch(guard, { items: [{ id: 'fake', title: '不能新增' }] })), /保护/);
  assert.throws(
    () => preview(s, patch(guard, { objects: [{ id: fish, areaId: local('objects', 'engine') }] })),
    /未提供|所属|所选/
  );
  assert.throws(() => preview(s, { ...proposal, source: 'other' }), /来源/);
  assert.throws(
    () => preview(s, proposal, { guard: L.taskPacket(L.scene(s), { task: 'enemy', scope }).guard }),
    /删除/
  );
  const gen = d.generators.find((g) => g.areaId === cargo);
  assert.throws(() => preview(s, { ...proposal, scope: 'levels' }), /回传范围/);
  assert.throws(
    () =>
      preview(
        s,
        patch(guard, {
          objects: [
            { id: cargo, x: 89 },
            { id: fish, x: 89 }
          ]
        })
      ),
    /超出所选区域/
  );
  assert.throws(() => preview(s, patch(guard, { generators: [{ id: gen.id, x: 93 }] })), /超出所选区域/);
  assert.throws(
    () => preview(s, patch(guard, { generators: [{ id: gen.id, source: 'candidates', points: [[90, 10]] }] })),
    /候选点超出/
  );
  const normal = preview(
    s,
    patch(guard, {
      generators: [
        {
          id: gen.id,
          source: 'candidates',
          points: [
            [25, 20],
            [31, 29]
          ]
        }
      ]
    })
  );
  assert.equal(normal.counts.更新, 1);
  const rule = {
    ...delta.placements[0],
    mode: 'near',
    targetId: other,
    areaId: cargo,
    layerId: gen.layerId || d.objects.find((o) => o.id === box).layerId,
    floorId: gen.floorId,
    capsuleId: local('items', 'oxygen')
  };
  assert.throws(() => preview(s, patch(guard, { placements: [rule] })), /未提供/);
  const okRule = preview(s, patch(guard, { placements: [{ ...rule, targetId: fish }] }));
  assert.equal(okRule.placementReport[0].placed, 2);
  const fresh = contexts.get('create').guard;
  const next = {
    ...X.defaults,
    workspace: 'level',
    mode: 'full',
    source: fresh.source,
    scope: 'levels',
    levels: [{ id: 'new', name: '码头' }],
    objects: [{ id: 'fresh', kind: 'instance', capsuleId: local('items', 'fish'), x: 2, y: 8 }]
  };
  const birth = X.preview(s, next, { guard: fresh });
  assert.equal(birth.result.levelDesign.levels.length, 2);
  assert.deepEqual(birth.result.items, s.items);
  assert.deepEqual(s, before);
  console.log(
    'PASS task scope, local guard, stale base conflicts, reject individual moves and deletes, create with existing capsules and zero-change commit'
  );
}
{
  const staged = X.preview(blank(), minimal, { review: true });
  const parent = staged.review.rows.find((a) => a.k === 'items');
  const without = X.preview(blank(), minimal, { reject: [parent.key] });
  assert(without.review.automatic.size >= 3);
  assert.equal(without.result.levelDesign.objects.length, 1);
  const withDeltas = structuredClone(s);
  withDeltas.snapshots = [{ id: 's1', name: '修改前', time: 0, data: structuredClone(s) }];
  withDeltas.items.find((a) => a.id === local('items', 'fish')).engineRefs[0].key = 'res://different';
  withDeltas.levelDesign.deliveries[0].include.scale = false;
  const file = X.delta(withDeltas, 'level', { snapshot: 's1' });
  const updates = X.preview(s, file);
  const conflict = updates.conflicts.find((a) => a.override);
  assert(conflict);
  const applied = X.preview(s, file, { decisions: { [conflict.t]: 'remote' } });
  assert.equal(applied.result.levelDesign.deliveries[0].include.scale, false);
  assert.equal(
    applied.result.items.find((i) => i.id === local('items', 'fish')).engineRefs[0].key,
    'res://different'
  );
  assert(!X.preview(applied.result, file).changed);
  const old = structuredClone(s);
  delete old.levelDesign.deliveries;
  assert.deepEqual(P.normalize(old).levelDesign.deliveries, []);
  const bad = structuredClone(s);
  const refs = bad.items.find((a) => a.id === local('items', 'fish')).engineRefs;
  refs.push(refs[0]);
  assert.throws(() => P.normalize(bad), /资源标识/);
  console.log(
    'PASS omitted new dependencies, delivery and engine metadata sync, shared protection, repeat and legacy v7'
  );
}

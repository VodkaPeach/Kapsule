'use strict';
const { assert, P, old, blank } = require('./support/level-model.cjs');
const U = window.UID;
const screen = { w: 975, h: 450, left: 30, right: 18, top: 5, bottom: 5, cut: '开孔', round: 25, id: '长屏' };
const map = {
  id: 'map',
  hud: true,
  type: '地图',
  x: 875,
  y: 80,
  w: 120,
  h: 120,
  angle: 0,
  alpha: 1,
  hitW: 120,
  hitH: 120,
  font: 17,
  radius: 4,
  dx: 0,
  dy: 0,
  anchor: 2,
  ref: screen
};
const bar = {
  ...map,
  id: 'bar',
  hud: false,
  type: '道具栏',
  sectors: 4,
  overrides: { '975x450': { x: 142 } }
};
function legacy(v) {
  const a = old(v);
  if (v >= 7) a.levelDesign = window.LD.empty();
  a.items = [{ id: 'oxygen', title: '补氧', placed: false }];
  a.controls = {
    plans: ['left', 'right'].map((id, i) => ({
      id,
      name: id,
      scenes: [{ id: 'dive', name: '探索' }],
      screen,
      nodes: [bar, map],
      bindings: [
        {
          id: 'slot',
          platform: 'touch',
          scene: '',
          base: { targets: ['oxygen'], keys: ['bar/1'], trigger: '单击' },
          changes: { dive: null }
        }
      ],
      backgrounds: {
        dive: { id: 'sea', x: i, y: 0, left: 0, right: 0, top: 0, bottom: 0, scale: 1, alpha: 1 }
      }
    })),
    media: { sea: 'data:image/png;base64,AABB' }
  };
  return a;
}
for (let v = 2; v <= 11; v++) {
  const source = legacy(v);
  source.snapshots = [{ id: 'one', name: '潜水', data: legacy(v) }];
  const copy = structuredClone(source),
    data = P.normalize(source);
  assert.deepEqual(source, copy);
  for (const d of [data, data.snapshots[0].data]) {
    assert.equal(d.version, 12);
    assert.deepEqual(d.controls, copy.controls);
    assert.equal(d.uiDesign.uiPlans.length, 2);
    assert.equal(d.uiDesign.gameScenes.length, 2);
    const [first, second] = d.uiDesign.gameScenes;
    assert.notEqual(first.id, second.id);
    for (const [i, p] of d.controls.plans.entries()) {
      const game = U.forLocal(d, p.id, 'dive');
      const c = U.context(d, { plan: p.id, game: game.id });
      assert.equal(c.sheet.sourceId, p.id);
      assert.equal(c.scene, 'dive');
      assert.equal(U.background(c).x, i);
      assert.equal(U.nodes(c)[0], p.nodes[0]);
      assert.equal(U.nodes(c)[1], p.nodes[1]);
    }
    assert.deepEqual(P.normalize(d), d);
  }
}
assert.deepEqual(blank().uiDesign, U.empty());
assert.throws(() => P.normalize({ ...blank(), version: 13 }), /版本/);
assert.throws(() => P.normalize({ ...blank(), uiDesign: {} }), /游戏场景|界面/);

{
  const a = P.normalize(legacy(8));
  const [game, other] = a.uiDesign.gameScenes;
  const [p, q] = a.controls.plans;
  const [sheet] = a.uiDesign.uiPlans;
  a.uiDesign.uiDevices.push(
    { ...screen, id: 'phone', name: '设备甲' },
    { ...screen, id: 'phone2', name: '设备乙' }
  );
  const c = U.context(a, { plan: p.id, game: game.id, device: 'phone' });
  const [b, m] = U.nodes(c);
  const original = structuredClone(p.bindings);
  for (const [scope, w] of [
    ['scene', 100],
    ['pair', 90],
    ['device', 80],
    ['combo', 70]
  ]) {
    U.edit(c, m, { w }, scope);
    assert.equal(U.project(c, m).w, w);
  }
  U.edit(c, m, { alpha: 65 }, 'scene');
  assert.deepEqual(
    U.history(c, m, 'w').map((o) => o.value),
    [120, 100, 90, 80, 70]
  );
  assert.equal(U.mask(c, m, ['w'], 'base'), 'combo');
  U.clear(c, m, 'combo', 'w');
  assert.equal(U.project(c, m).w, 80);
  const right = U.context(a, { sheet: sheet.id, plan: q.id, game: game.id, device: 'phone2' });
  assert.equal(U.project(right, m).w, 100);
  assert.equal(U.project(right, m).alpha, 65);
  const otherScene = U.context(a, { sheet: sheet.id, plan: q.id, game: other.id, device: 'phone2' });
  assert.equal(U.project(otherScene, m).w, 120);
  U.edit(c, m, { w: 140, line: '#abc123' }, 'base');
  assert.equal(U.project(right, m).w, 100);
  assert.equal(U.project(right, m).line, '#abc123');
  U.clear(right, m, 'scene', 'w');
  assert.equal(U.project(right, m).w, 140);
  assert.equal(U.project(right, m).alpha, 65);
  assert.equal(U.project(c, b).x, 875);
  const native = U.context(a, { plan: p.id });
  assert.equal(U.project(native, b).x, 142);
  U.split(c);
  assert.equal(U.project(c, b).x, 142);
  U.edit(c, b, { x: 160 }, 'device');
  U.edit(c, b, { hidden: true }, 'scene');
  assert.equal(U.project(c, b).x, 160);
  assert.equal(U.project(c, b).hidden, true);
  assert.equal(U.project(native, b).x, 142);
  assert.ok(!U.project(native, b).hidden);
  assert.deepEqual(p.bindings, original);
  const progress = { ...m, id: 'progress' };
  U.add(c, progress, 'scene');
  assert.ok(U.visibleNodes(c).includes(progress));
  assert.ok(!U.visibleNodes(native).includes(progress));
  assert.deepEqual(P.normalize(a), a);
  const damaged = structuredClone(a);
  damaged.uiDesign.uiLayouts[0].values.keys = ['another-slot'];
  assert.throws(() => P.normalize(damaged), /覆盖/);
  const broken = structuredClone(a);
  broken.uiDesign.uiLayouts[0].nodeId = 'missing';
  assert.throws(() => P.normalize(broken), /引用/);
}

{
  const a = P.normalize(legacy(8));
  const [first, second] = a.uiDesign.gameScenes;
  const current = U.context(a, { game: second.id, plan: 'right' });
  const m = current.scheme.nodes[1];
  U.edit(current, m, { w: 90 }, 'scene');
  U.mergeGames(a, second, first);
  assert.equal(a.uiDesign.gameScenes.length, 1);
  assert.equal(U.forLocal(a, 'right', 'dive').id, first.id);
  assert.equal(U.forLocal(a, 'left', 'dive').id, first.id);
  const linked = U.context(a, { game: first.id, plan: 'right' });
  assert.equal(U.background(linked).x, 1);
  assert.equal(U.project(linked, m).w, 90);
  U.renameGame(a, first, '搜索');
  assert.deepEqual(
    a.controls.plans.map((p) => p.scenes[0].name),
    ['搜索', '搜索']
  );
  U.detachPlan(a, linked.scheme);
  a.controls.plans.pop();
  const detached = U.context(a, { sheet: linked.sheet.id, game: first.id });
  assert.equal(U.background(detached).x, 1);
  assert.equal(U.project(detached, m).w, 90);
  assert.equal(U.nodes(detached).filter((n) => n.hud).length, 1);
  m.capsuleId = 'oxygen';
  assert.equal(U.usage(a, new Set(['oxygen']))[0], m);
  assert.deepEqual(P.normalize(a), a);
  const next = U.link(a, first, a.controls.plans[0]);
  assert.equal(next, 'dive');
  const n = { ...m, id: 'container', type: '容器', w: 320, h: 260, x: 340, y: 250 };
  U.add(detached, n);
  U.parent(detached, m, n);
  const before = U.project(detached, m);
  U.edit(detached, n, { x: 420 });
  assert.equal(U.project(detached, m).x, before.x + 80);
  U.remove(detached, n);
  assert.equal(U.project(detached, m).x, before.x + 80);
  assert.deepEqual(P.normalize(a), a);
}
console.log('PASS UI-01 projects v2–v12, shared scenes, inheritance, legacy device split and parent anchors');

{
  const a = P.normalize(legacy(8));
  const [first, second] = a.uiDesign.gameScenes;
  const [p, q] = a.controls.plans;
  const c = U.context(a, { sheet: U.primary(a, q.id).id, plan: p.id, game: first.id });
  // One plan contributes the controls while another contributes the HUD.
  const compass = { ...map, id: 'compass', type: '罗盘' };
  const stick = { ...bar, id: 'stick', type: '圆形' };
  U.add(c, compass, 'pair');
  U.add(c, stick, 'pair');
  U.edit(c, compass, { w: 80 }, 'combo');
  const clone = { ...structuredClone(p), id: 'copy' };
  a.controls.plans.push(clone);
  U.copyPlan(a, p, clone);
  assert.deepEqual(P.normalize(a), a);
  const match = U.context(a, { sheet: c.sheet.id, plan: clone.id, game: first.id });
  assert(!U.visibleNodes(match).includes(compass));
  assert(U.visibleNodes(match).some((n) => n.id === stick.id));
  assert.equal(U.visibleNodes(c).filter((n) => n === compass).length, 1);
  const migrated = structuredClone(a);
  migrated.uiDesign.gameScenes = migrated.uiDesign.gameScenes.filter((g) => g.id !== second.id);
  assert.throws(() => P.normalize(migrated), /场景/);
  const invalid = structuredClone(a);
  invalid.uiDesign.uiPlans = invalid.uiDesign.uiPlans.filter((s) => s.sourceId !== clone.id);
  assert.throws(() => P.normalize(invalid), /配套/);
  const bad = structuredClone(a);
  bad.uiDesign.uiDevices.push({ ...screen, name: '重名', id: '16:9' });
  assert.throws(() => P.normalize(bad), /设备/);
}
{
  const a = P.normalize(legacy(8)),
    [first] = a.uiDesign.gameScenes;
  const c = U.context(a, { plan: 'left', game: first.id });
  const panel = { ...map, id: 'panel', type: '容器' };
  U.add(c, panel, 'scene');
  U.parent(c, U.find(c.owner.nodes, 'map'), panel);
  assert(!U.visibleNodes(U.context(a, { plan: 'left' })).some((n) => n.id === 'map'));
  assert(U.visibleNodes(c).some((n) => n.id === 'map'));
}
console.log('PASS mixed plan copy and scoped parent visibility, migration links and device IDs');

{
  const X = window.WorkspaceIO;
  const s = P.normalize(legacy(8));
  const sh = s.uiDesign.uiPlans[0], plan = s.controls.plans[0], game = s.uiDesign.gameScenes[0];
  const mark = (id,name,area,kind,owner,key) => ({id,group:'',name,target:{area,kind,owner,id:key}});
  s.workbench = {version:1,bookmarks:[
    mark('1','独立地图','ui','hud',sh.id,'map'),
    mark('2','独立栏位','mapping','controls',plan.id,'bar'),
    {id:'3',group:'',name:'画布位置',target:{area:'ui',kind:'uiPlans',id:sh.id},
      position:{x:21,y:37,z:0.5,game:game.id,plan:plan.id}},
    mark('4','配套控件','ui','control',plan.id,'bar'),
    mark('5','按键','mapping','bindings',plan.id,'slot')
  ]};
  s.items[0].groupId = s.groups.find(g=>g.fixedRole==='item').id;
  const sample = P.normalize(s);
  for (const w of ['mapping','ui']) {
    const data = X.exportData(sample,w,{sharedBookmarks:true,source:'workbench-tests'});
    const check = X.preview(blank(),data);
    assert.deepEqual(check.problems,[]);
    const dest = check.result, marks = dest.workbench.bookmarks;
    const sheet = dest.uiDesign.uiPlans[0], firstPlan = dest.controls.plans[0];
    if (w === 'ui') {
      assert.equal(marks.length,3);
      assert.equal(marks[0].target.owner,sheet.id);
      assert.equal(marks[1].position.game,dest.uiDesign.gameScenes[0].id);
      assert.equal(marks[1].position.plan,firstPlan.id);
      assert.equal(marks[2].target.owner,firstPlan.id);
    } else {
      assert.equal(marks.length,2);
      assert(marks.every(m=>m.target.owner===firstPlan.id));
    }
    assert(!X.preview(dest,data).changed);
  }
}
console.log('PASS 共享 HUD、操作和视角书签按方案身份重定位');

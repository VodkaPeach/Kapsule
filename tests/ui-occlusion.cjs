'use strict';
const { assert } = require('./support/level-model.cjs');
const { fixture } = require('./ui-scope.cjs');
const U = window.UID,
  { state } = fixture(),
  c = U.context(state),
  d = c.design;
const bag = U.createPage(c, '背包面板', 'panel', { priority: 20 }),
  alert = U.createPage(c, '缺氧告警', 'alert', { priority: 10 });
const make = (p, label, type, w, h, extra = {}) => {
  const n = {
    ...structuredClone(c.owner.nodes[0]),
    id: U.uid(),
    label,
    type,
    hud: true,
    w,
    h,
    x: 350,
    y: 240,
    alpha: 100,
    angle: 0,
    ...extra
  };
  if (p) n.pageId = p.id;
  (p || c.owner).nodes.push(n);
  return n;
};
const marker = make(null, '货箱', '目标标记', 100, 20);
const plate = make(bag, '底板', '矩形面板', 300, 200);
const title = make(bag, '随身背包', '文字', 120, 23);
const blocks = (top, bottom) =>
  U.inspect(c).some(
    (r) =>
      r.type === '遮挡' &&
      r.id === U.viewId(c, top) &&
      r.other === U.viewId(c, bottom) &&
      r.severity === '警告'
  );
c.settings.page = bag.id;
assert(!blocks(title, plate));
assert(!blocks(plate, marker));
plate.interaction = { focus: true };
assert(blocks(title, plate));
delete plate.interaction;
const accept = make(bag, '确认', '按钮', 128, 32, { interaction: { focus: true } });
assert(blocks(accept, title));
const urgent = make(alert, '请立即补氧', '提示', 190, 32);
c.settings.page = '';
c.settings.preview = { stack: [{ pageId: bag.id }, { pageId: alert.id }] };
assert(blocks(plate, urgent));
const player = U.startWalk(c, { startPageId: '' });
assert.deepEqual(
  U.openFrames(c).map((f) => f.pageId),
  U.openFrames(U.walkContext(c, player)).map((f) => f.pageId)
);
assert.deepEqual(
  player.stack.map((f) => f.pageId),
  ['', bag.id, alert.id]
);
alert.priority = 80;
assert(blocks(urgent, accept));
const action = make(null, '补氧', '圆形', 85, 85, { hud: false, hitW: 90, hitH: 90, dx: 0, dy: 0 });
bag.input = 'pass';
assert(blocks(plate, action));
bag.input = 'block';
assert(!blocks(plate, action));
bag.under = 'keep';
assert(blocks(plate, marker));
console.log(
  'PASS intentional panel backing and disabled lower content, still detect active button, instrument, stacked alert and pass-through input occlusion'
);

{
  const cut = { x: 30, y: 30, w: 140, h: 80 };
  const node = { x: 44, y: 106, w: 50, h: 16, clipBox: cut };
  assert.deepEqual(U.visibleBounds(node), [30, 98, 69, 110]);
  assert.equal(U.visibleBounds({ ...node, y: 130 }), undefined);
  assert.deepEqual(U.visibleBounds({ ...node, y: 130, angle: 90 }).map(Math.round), [36, 105, 52, 110]);
  assert.equal(U.visibleBounds({ ...node, clipBox: { ...cut, w: 0 } }), undefined);
  const synthetic = (id, x, y, props = {}) => {
    const n = { ...title, x, y, id, label: id, parentId: plate.id, ...props };
    return { a: { ...n, clipBox: cut }, n, id, i: 0 };
  };
  const items = [
    synthetic('首行', 60, 80),
    synthetic('底行', 50, 230, { overflow: true }),
    synthetic('下一行', 50, 230, { overflow: true })
  ];
  const report = U.inspect(c, items);
  assert.equal(report.filter((r) => r.type === '容器').length, 1);
  assert(report.some((r) => r.message.includes('2') && r.severity === '提示'));
  assert(!report.some((r) => r.type === '遮挡'));
  assert(U.inspect(c, [items[0], synthetic('叠放', 60, 80)]).some((r) => r.type === '遮挡'));
  console.log(
    'PASS clipping hides offscreen occlusion but checks partial and rotated bounds and groups grid overflows'
  );
}

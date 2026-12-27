'use strict';
const { X, P, blank, assert } = require('./support/level-model.cjs');
const U = window.UID;
function fixture() {
  const data = structuredClone(require('../docs/ai/examples/full.ui.json'));
  const preview = X.preview(blank(), data);
  assert.deepEqual(preview.problems, []);
  return preview.result;
}
{
  const project = fixture(),
    c = U.context(project);
  const meter = U.nodes(c).find((n) => n.type === '氧气条');
  const value = { ...meter, id: 'number', label: '剩余秒数', type: '数字', x: meter.x + 32, font: 18 };
  U.add(c, value);
  const instrument = U.defineComponent(c, [meter, value], '潜水仪表');
  const [dial, seconds] = U.placeComponent(c, instrument, { x: 330, y: 260 }, 'base');
  assert.equal(seconds.x - dial.x, 32);
  U.edit(c, seconds, { font: 13 });
  U.changePart(instrument, value.partId, { font: 22, line: '#fa8715' });
  assert.equal(U.project(c, value).font, 22);
  assert.equal(U.project(c, seconds).font, 13);
  assert.equal(U.project(c, seconds).line, '#fa8715');
  U.clear(c, seconds, 'base', 'font');
  assert.equal(U.project(c, seconds).font, 22);
  assert.equal(U.project(c, dial).capsuleId, meter.capsuleId);
  const restored = P.normalize(project);
  assert.equal(
    U.project(
      U.context(restored),
      U.nodes(U.context(restored)).find((n) => n.id === seconds.id)
    ).font,
    22
  );
  console.log('PASS combination component follows shared edits and restores just the local font');
}
module.exports = { fixture };

{
  const data = fixture(),
    c = U.context(data),
    g = data.uiDesign.gameScenes[1],
    work = U.context(data, { game: g.id });
  const meter = U.nodes(c).find((n) => n.type === '氧气条');
  const number = { ...meter, id: 'remaining', x: meter.x + 54, type: '数字', label: '秒数' };
  U.add(c, number);
  const def = U.defineComponent(c, [meter, number], '供气');
  const [second, time] = U.placeComponent(c, def, { x: 200, y: 300 });
  const danger = U.makeStyle(c, '危险', { color: '#ff0000', font: 19 });
  for (const n of [meter, second, time]) U.useStyle(n, danger);
  U.edit(c, time, { color: '#cc477d', font: 11 });
  assert.equal(U.styleUses(data, danger.id).length, 3);
  danger.values.color = '#ff7700';
  for (const n of [meter, second]) assert.equal(U.project(c, n).color, '#ff7700');
  assert.equal(U.project(c, time).color, '#cc477d');
  const theme = U.makeTheme(c, '高对比度', [{ styleId: danger.id, values: { color: '#ffff00', font: 21 } }]);
  c.sheet.themeId = theme.id;
  assert.equal(U.project(c, meter).color, '#ffff00');
  assert.equal(U.project(c, time).font, 11);
  U.clear(c, time, 'base', 'color');
  assert.equal(U.project(c, time).color, '#ffff00');
  const compact = U.makeVariant(def, '紧凑', [
    { partId: meter.partId, values: { w: 115 } },
    { partId: number.partId, omit: true }
  ]);
  assert(U.variantImpact(work, second, compact).some((v) => v.includes('秒数')));
  U.chooseVariant(work, second, compact.id, 'scene');
  assert.equal(U.project(work, second).w, 115);
  assert(U.project(work, time).hidden);
  assert(!U.project(c, time).hidden);
  U.chooseVariant(work, second, '', 'scene');
  assert.equal(U.project(work, time).font, 11);
  assert(!U.project(work, time).hidden);
  assert.equal(P.normalize(data).uiDesign.uiThemes.length, 1);
  console.log('PASS shared style, local overrides, theme and scene-specific compact variant');
}

{
  const seed = fixture(),
    c = U.context(seed),
    meter = U.nodes(c).find((n) => n.type === '氧气条');
  const def = U.defineComponent(c, [meter], '仪表'),
    style = U.makeStyle(c, '数字', { font: 27 });
  U.useStyle(meter, style);
  c.sheet.themeId = U.makeTheme(c, '日光', [{ styleId: style.id, values: { font: 34 } }]).id;
  const packet = X.exportData(seed, 'ui');
  assert.equal(packet.uiComponents.length, 1);
  const dest = blank();
  const preview = X.preview(dest, packet);
  assert.deepEqual(preview.problems, []);
  const result = X.commitData(dest, preview);
  const view = U.context(result),
    copy = U.nodes(view).find((n) => n.type === '氧气条');
  assert.equal(U.project(view, copy).font, 34);
  assert.equal(U.component(view, copy).name, def.name);
  assert(result.items.some((n) => n.id === U.partOf(view, copy).node.capsuleId));
  const invalid = structuredClone(packet);
  invalid.uiStyles[0].values.x = 300;
  assert.throws(() => X.preview(blank(), invalid), /样式/);
  console.log('PASS library, theme, nested capsule reference and guarded workspace transfer');
}

{
  const data = fixture(),
    c = U.context(data),
    sample = U.nodes(c).find((n) => n.type === '地图');
  const parent = {
    ...sample,
    type: '容器',
    id: 'pack',
    x: 340,
    y: 210,
    w: 620,
    h: 360,
    anchor: 4,
    scale: false,
    relative: 'screen'
  };
  delete parent.ref;
  U.add(c, parent);
  const slots = Array.from({ length: 30 }, (_, i) => ({
    ...parent,
    id: 'slot' + i,
    type: '图片',
    w: 84,
    h: 52,
    parentId: parent.id,
    relative: 'parent'
  }));
  for (const n of slots) U.add(c, n);
  parent.arrange = { mode: 'grid', cell: 90, gap: 10, padding: 10, align: 'center', clip: true };
  const first = U.project(c, slots[0]),
    next = U.project(c, slots[6]);
  assert.equal(first.x, next.x);
  assert.equal(next.y - first.y, 62);
  assert.equal(first.clipBox.w, 620);
  U.edit(c, parent, { w: 320, h: 180 });
  assert.equal(U.project(c, slots[3]).x, U.project(c, slots[0]).x);
  assert(U.project(c, slots[14]).overflow);
  const y = U.project(c, slots[4]).y;
  parent.arrange.scroll = 60;
  assert.equal(U.project(c, slots[4]).y, y - 60);
  parent.arrange = { mode: 'ring', gap: 2, padding: 4, align: 'center' };
  const p = U.project(c, slots[0]),
    q = U.project(c, slots[15]);
  assert(Math.abs(p.y + q.y - 2 * parent.y) < 0.001);
  assert(q.y > p.y);
  parent.arrange.mode = 'wrap';
  assert(U.project(c, slots[5]).y > U.project(c, slots[0]).y);
  assert.equal(P.normalize(data).uiDesign.uiPlans.length, data.uiDesign.uiPlans.length);
  console.log('PASS 30-slot responsive 6-to-3 grid, clip, overflow, scroll, ring and wrap');
}

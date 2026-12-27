'use strict';
const { assert, P, X, blank } = require('./support/level-model.cjs');
const { dive } = require('./ui-walk.cjs');
const U = window.UID;
const tween = [
  {
    at: 0,
    values: { x: 20, y: 10, alpha: 0, scale: 0.5, angle: 0, fill: 0, color: '#ff0000', number: 0, mask: 0 }
  },
  {
    at: 1,
    values: {
      x: 60,
      y: 50,
      alpha: 100,
      scale: 1.5,
      angle: 180,
      fill: 1,
      color: '#00ff00',
      number: 110,
      mask: 1
    }
  }
];
function setup() {
  const { c, state, pack, confirm, route } = dive();
  const motion = U.create(c.design.uiMotions, '滑入', { frames: tween, ease: 'linear' });
  const base = {
    group: 'menu',
    channel: 'motion',
    duration: 2,
    delay: 0.5,
    motionId: motion.id,
    targets: pack.nodes.slice(0, 3).map((n) => ({ pageId: pack.id, nodeId: n.id })),
    timing: 'stagger',
    step: 0.25
  };
  const rule = U.create(c.design.uiFeedback, '打开背包', {
    trigger: 'open',
    pageId: pack.id,
    tracks: [
      { ...base, id: 'icons', name: '图标', clock: 'ui' },
      {
        ...base,
        targets: [{ pageId: pack.id, nodeId: pack.nodes[3].id }],
        id: 'supply',
        name: '读数',
        clock: 'game'
      }
    ]
  });
  return { c, state, pack, confirm, route, motion, rule };
}
function run() {
  const { c, state, pack, motion, rule } = setup();
  const x = U.interpolate(tween, 0.5);
  assert.deepEqual(x, {
    x: 40,
    y: 30,
    alpha: 50,
    scale: 1,
    angle: 90,
    fill: 0.5,
    color: '#808000',
    number: 55,
    mask: 0.5
  });
  assert.equal(
    U.interpolate(
      [
        { at: 0, values: { x: 2 } },
        { at: 0.5, values: { color: '#ffffff' } },
        { at: 1, values: { x: 10 } }
      ],
      0.25
    ).x,
    4
  );
  assert.equal(U.trackEnd(rule.tracks[0]), 3);
  assert.equal(U.trackEnd({ ...rule.tracks[0], timing: 'serial' }), 6.5);
  assert.equal(U.trackEnd({ ...rule.tracks[0], timing: 'parallel' }), 2.5);
  pack.time = 'pause';
  const w = U.startWalk(c, { startPageId: pack.id });
  const step = (seconds) => U.walkStep(c, w, { type: 'tick', seconds });
  const icons = () => U.walkRows(c, w).filter((r) => r.n.pageId === pack.id);
  const row = icons()[0];
  assert.equal(row.a.alpha, 0);
  step(1.5);
  const list = icons();
  assert.equal(w.gameTime, 0);
  assert.equal(list[0].a.alpha, 45);
  assert.equal(list[0].a.angle, 90);
  assert.equal(list[0].a.mask, 0.5);
  assert.equal(list[1].a.alpha, 33.75);
  assert.equal(list[2].a.alpha, 22.5);
  assert.equal(list[3].a.alpha, 0);
  assert.equal(pack.nodes[0].angle, 0);
  U.walkUndo(w);
  assert.equal(icons()[0].a.alpha, 0);
  assert.equal(icons()[0].a.angle, 0);
  const doc = X.exportData(P.normalize(state), 'ui');
  const transfer = X.preview(blank(), doc);
  assert.deepEqual(transfer.problems, []);
  const d = transfer.result.uiDesign;
  assert.equal(d.uiFeedback[0].tracks[0].motionId, d.uiMotions[0].id);
  assert.equal(d.uiFeedback[0].tracks[0].targets[0].pageId, d.uiPages[0].id);
  const bad = structuredClone(state);
  bad.uiDesign.uiMotions[0].frames[1].at = -1;
  assert.throws(() => P.normalize(bad), /关键帧/);
  console.log(
    'PASS reusable motion, sparse keyframes, color and property interpolation, stagger, serial, parallel, separate clocks, rewind and exchange'
  );
}
if (require.main === module) run();
module.exports = { setup };

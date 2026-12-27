// Run by itself with KAPSULE_PROGRESSION_PERF=1. The browser schedules real frames
// on a disposable editor. Do not use the result as a gate in a parallel CI run.
const { suite, ready, assert } = require('./support/level.cjs');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
function observe() {
  let model;
  Object.defineProperty(window, 'PG', {
    get: () => model,
    set(v) {
      model = v;
      let modules;
      Object.defineProperty(v, 'modules', {
        get: () => modules,
        set(rows) {
          modules = rows;
          rows.push((e) => (window.growthEditor = e));
        }
      });
    }
  });
}
async function run(browser) {
  const p = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: Number(process.env.PG_DPR || 1)
  });
  const errors = [];
  p.on('pageerror', (e) => errors.push(String(e)));
  await p.addInitScript(observe);
  await p.goto(pathToFileURL(path.join(__dirname, '../index.html')).href);
  await ready(p);
  await p.click('[data-area=progression]');
  console.log(
    'Browser',
    browser.version(),
    await p.evaluate(() => [navigator.platform, innerWidth, innerHeight, devicePixelRatio])
  );
  const frames = Number(process.env.PG_FRAMES || 90);
  await p.evaluate(async (frames) => {
    const tick = () => new Promise(requestAnimationFrame);
    window.sampleFrames = async (action) => {
      const gaps = [],
        costs = [];
      let previous = await tick();
      for (let i = -10; i < frames; i++) {
        const now = performance.now();
        action(i);
        const cost = performance.now() - now;
        const t = await tick();
        if (i >= 0) {
          gaps.push(t - previous);
          costs.push(cost);
        }
        previous = t;
      }
      const pct = (a, p) =>
        +a
          .slice()
          .sort((x, y) => x - y)
          [Math.floor(a.length * p)].toFixed(2);
      return {
        fps: +((frames * 1000) / gaps.reduce((a, b) => a + b, 0)).toFixed(2),
        p95: pct(gaps, 0.95),
        worst: Math.max(...gaps).toFixed(1),
        over25: gaps.filter((t) => t > 25).length,
        action95: pct(costs, 0.95)
      };
    };
  }, frames);
  console.log('Idle editor', frames, await p.evaluate(() => sampleFrames(() => {})));
  for (const [items, relations] of [
    [100, 200],
    [1000, 3000],
    [5000, 15000]
  ]) {
    const build = await p.evaluate(
      ({ items, relations }) => {
        const e = growthEditor,
          a = K.projectView.get(),
          d = (a.progression = PG.empty());
        const g = PG.makeGraph(d, '沉船装备研究');
        const cols = Math.ceil(Math.sqrt(items));
        for (let i = 0; i < items; i++)
          PG.makeItem(d, g.id, '升级 ' + (i + 1), (i % cols) * 266, Math.floor(i / cols) * 164);
        for (let i = 0; i < relations; i++) {
          const j = i % items,
            offset = [1, cols, cols + 1][Math.floor(i / items)];
          // Include cross-row dependencies and local cycles, not a pile of disjoint nodes.
          const target = (j - offset + items) % items;
          d.growthConditions.push(
            PG.create('growthConditions', {
              kind: 'item',
              pathId: d.growthPaths[j].id,
              targetId: d.growthItems[target].id
            })
          );
        }
        PG.validate(a);
        const t = performance.now();
        e.reset();
        e.draw();
        e.fit(false);
        const setup = performance.now() - t;
        return {
          items: d.growthItems.length,
          relations: d.growthConditions.length,
          setup: +setup.toFixed(2),
          board: [e.board.clientWidth, e.board.clientHeight]
        };
      },
      { items, relations }
    );
    assert.equal(build.items, items);
    assert.equal(build.relations, relations);
    console.log('Build', JSON.stringify(build));
    for (const op of ['pan', 'zoom', 'select', 'drag', 'overview']) {
      const stats = await p.evaluate(async (op) => {
        const e = growthEditor,
          cols = Math.ceil(Math.sqrt(e.nodes.length)),
          tick = () => new Promise(requestAnimationFrame);
        e.focus([]);
        if (op === 'overview') e.fit(false);
        else e.setPose({ x: 54, y: 80, z: 0.93 });
        await tick();
        await tick();
        const start = e.pose(),
          target = e.nodes[cols + 1],
          overlay = e.paintOverlay;
        let paints = 0;
        e.paintOverlay = (...args) => {
          paints++;
          return overlay(...args);
        };
        const result = await sampleFrames((i) => {
          if (op === 'pan')
            e.setPose({
              ...start,
              x: start.x - 230 + 225 * Math.cos(i * 0.06),
              y: start.y - 132 + 121 * Math.sin(i * 0.07)
            });
          if (op === 'zoom') e.zoom((0.93 + 0.18 * Math.sin(i * 0.09)) / e.pose().z);
          if (op === 'select') e.focus([e.nodes[1 + (Math.abs(i) % 2) + (1 + (Math.abs(i) % 3)) * cols].id]);
          if (op === 'drag') {
            e.ui.dragged = new Map([
              [target.id, { x: target.x + 40 * Math.sin(i * 0.12), y: target.y + 30 * Math.cos(i * 0.09) }]
            ]);
            e.invalidate();
          }
          if (op === 'overview')
            e.setPose({
              x: start.x + 14 * Math.cos(i * 0.09),
              y: start.y + 11 * Math.sin(i * 0.07),
              z: start.z * (1 + 0.07 * Math.sin(i * 0.12))
            });
        });
        e.paintOverlay = overlay;
        e.ui.dragged = null;
        return {
          ...result,
          paints,
          selected: e.ui.selected.size,
          cards: document.querySelectorAll('.pg-node').length
        };
      }, op);
      assert(stats.paints >= frames, JSON.stringify(stats));
      assert.equal(stats.selected, op === 'select' ? 1 : 0);
      if (op !== 'overview') assert(stats.cards > 0);
      console.log(items, op, JSON.stringify(stats));
    }
  }
  assert.deepEqual(errors, []);
  await p.close();
}
if (process.env.KAPSULE_PROGRESSION_PERF === '1') suite(run);
else console.log('SKIP growth frame timing requires KAPSULE_PROGRESSION_PERF=1');

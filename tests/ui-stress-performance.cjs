'use strict';
// Exercises the production walk, SVG output and clipping path in a visible browser viewport.
const { chromium } = require('playwright');
const { open, errors } = require('./foundation.cjs');
const assert = require('node:assert/strict');
async function stress(p) {
  return p.evaluate(async () => {
    const U = UID,
      state = structuredClone(K.projectView.get());
    state.controls = K.initial();
    U.attach(state);
    const d = state.uiDesign,
      c = U.context(state, { input: 'touch', view: 'preview' });
    const size = (state.controls.plans[0].screen = { ...U.base, w: 1280, h: 720, id: '自定义' });
    const pack = U.createPage(c, '打捞背包', 'panel');
    const add = (page, type, label, x, y, w, h, extra = {}) => {
      const n = Object.assign(U.createNode(type, size, x, y), { pageId: page.id, w, h, label }, extra);
      U.add(c, n);
      return n;
    };
    const panel = add(pack, '容器', '物资', 640, 360, 840, 464, {
      arrange: { mode: 'grid', columns: 10, cell: 74, gap: 4, padding: 6, clip: true }
    });
    const slots = Array.from({ length: 500 }, (_, i) =>
      add(pack, '物品格', '物资 ' + (i + 1), 0, 0, 74, 52, {
        parentId: panel.id,
        relative: 'parent',
        font: 13
      })
    );
    const pages = [pack];
    for (const name of ['物品详情', '丢弃确认', '缺氧告警']) {
      const i = pages.length,
        page = U.createPage(c, name, i === 3 ? 'alert' : 'popup', { priority: i, time: 'pause' });
      pages.push(page);
      add(page, '矩形面板', name, 640, i === 3 ? 68 : 330, 390, 82);
      add(page, '文字', name, 640, i === 3 ? 68 : 330, 330, 44, {
        font: 20,
        interaction: i === 3 ? {} : { focus: true }
      });
    }
    const motion = U.create(d.uiMotions, '提示闪动', { frames: U.preset('pulse').frames });
    const tracks = slots
      .slice(0, 12)
      .map((n) => ({
        id: U.uid(),
        targets: [{ pageId: pack.id, nodeId: n.id }],
        name: n.label,
        channel: 'motion',
        duration: 10,
        clock: 'ui',
        delay: 0,
        motionId: motion.id
      }));
    U.create(d.uiFeedback, '格子反馈', { trigger: 'start', tracks });
    const test = U.create(d.uiPreviews, '多层告警', { stack: pages.map((p) => ({ pageId: p.id })) });
    c.settings.previewId = test.id;
    KapsuleProjects.normalize(state);
    const root = document.createElement('div');
    root.style.cssText = 'position:fixed;inset:0;z-index:9999;background:#122';
    document.body.append(root);
    const w = U.startWalk(c, {}),
      next = () => new Promise(requestAnimationFrame);
    const draw = () => {
      U.walkStep(c, w, { type: 'tick', seconds: 1 / 30 }, { history: false, record: false });
      const live = U.walkContext(c, w),
        fig = U.figure(live, { prefix: 'stress' });
      root.innerHTML = fig.svg;
      return fig;
    };
    const first = draw(),
      initial = first.rows.find((r) => r.n === slots[0]).a;
    panel.arrange.scroll = 2000;
    const scrolled = draw();
    const delta = initial.y - scrolled.rows.find((r) => r.n === slots[0]).a.y;
    panel.arrange.scroll = 0;
    const frames = [],
      paint = [];
    for (let i = 0; i < 6; i++) {
      draw();
      await next();
    }
    let last = await next();
    for (let i = 0; i < 45; i++) {
      const start = performance.now();
      draw();
      paint.push(performance.now() - start);
      const t = await next();
      frames.push(t - last);
      last = t;
    }
    const elapsed = (fn) => {
      const t = performance.now();
      const value = fn();
      return { value, ms: Math.round(performance.now() - t) };
    };
    const checks = elapsed(() => U.checkSituation(state, U.situations(c, {})[0]));
    const start = performance.now();
    const pkg = await U.buildDelivery(c, U.newDelivery(c));
    const duration = performance.now() - start;
    const rendered = root.querySelectorAll('[data-ui-node]').length;
    root.remove();
    const stat = (a) => ({
      mean: +(a.reduce((x, y) => x + y, 0) / a.length).toFixed(1),
      p95: +a.toSorted((x, y) => x - y)[Math.floor(0.95 * a.length)].toFixed(1)
    });
    return {
      slots: slots.length,
      pages: w.stack.length - 1,
      delta,
      tracks: U.feedbackFrame(U.walkContext(c, w)).motion.length,
      fps: +(1000 / stat(frames).mean).toFixed(1),
      frameMs: stat(frames),
      paintMs: stat(paint),
      rendered,
      rows: first.rows.length,
      clipped: scrolled.rows.filter((r) => r.a.overflow).length,
      checkMs: checks.ms,
      issues: checks.value.problems.length,
      deliveryMs: Math.round(duration),
      exported: pkg.frames[0]?.layers.length,
      focus: U.walkFrame(c, w).pageId === pages[2].id
    };
  });
}
async function run() {
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    const p = await open(browser);
    await p.setViewportSize({ width: 1440, height: 900 });
    const r = await stress(p);
    console.log('Chrome', browser.version(), JSON.stringify(r));
    assert.equal(r.slots, 500);
    assert.equal(r.pages, 4);
    assert.equal(r.delta, 2000);
    assert.equal(r.tracks, 12);
    assert(r.clipped > 390);
    assert(r.focus);
    assert.equal(r.rows, r.exported);
    assert(r.rendered > 70 && r.rendered < 125);
    assert(r.issues < 16);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
}
if (require.main === module)
  run().catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });

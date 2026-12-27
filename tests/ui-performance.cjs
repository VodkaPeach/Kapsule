// Use the real file reader, editor page selector and component instances. Set UI_SCENES=1 for the UI-01 baseline.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { open, errors, saved, upload } = require('./foundation.cjs');
const { enter, choose } = require('./ui-editor.cjs');
async function buildScenes(p, scenes, total) {
  const fixture = await p.evaluate(
    ([scenes, total]) => {
      const state = structuredClone(K.projectView.get());
      state.controls = K.initial();
      UID.attach(state);
      const design = state.uiDesign;
      const scheme = state.controls.plans[0];
      const screen = { ...UID.base, w: 1280, h: 720 };
      scheme.screen = { ...screen, id: '自定义' };
      const contexts = Array.from({ length: scenes }, (_, i) => {
        const g = { id: 'scene' + i, name: '场景 ' + (i + 1), links: [] };
        design.gameScenes.push(g);
        UID.link(state, g, scheme);
        return UID.context(state, { game: g.id });
      });
      for (let i = 0; i < total; i++) {
        const j = Math.floor(i / scenes);
        const n = UID.createNode(
          j % 4 === 0 ? '横条' : '数字',
          screen,
          90 + (j % 7) * 180,
          50 + Math.floor(j / 7) * 80
        );
        n.label = '生命值 ' + (i + 1);
        n.w = 134;
        UID.add(contexts[i % scenes], n, 'scene');
      }
      return state;
    },
    [scenes, total]
  );
  await upload(p, fixture);
  await p.waitForFunction((total) => K.projectView.get().uiDesign.uiLayouts.length === total, total);
  await enter(p);
  await choose(p, 'game', '场景 1');
  await saved(p);
  assert.equal(await p.locator('#ui-board [data-ui-node]').count(), Math.ceil(total / scenes));
}
async function buildPages(p, pages, total) {
  const fixture = await p.evaluate(
    ([pages, total]) => {
      const U = UID,
        state = structuredClone(K.projectView.get());
      state.controls = K.initial();
      U.attach(state);
      const screen = { ...U.base, w: 1280, h: 720, id: '自定义' };
      state.controls.plans[0].screen = screen;
      const c = U.context(state);
      const contexts = Array.from({ length: pages }, (_, i) => {
        const page = U.createPage(c, '游戏页面 ' + (i + 1), 'page');
        return U.context(state, { page: page.id });
      });
      const defs = {};
      for (let i = 0; i < total; i++) {
        const j = Math.floor(i / pages),
          ctx = contexts[i % pages];
        const type = j % 4 ? '数字' : '横条';
        const x = 90 + (j % 7) * 180,
          y = 50 + Math.floor(j / 7) * 80;
        if (!defs[type]) {
          const n = U.createNode(type, screen, x, y);
          n.w = 134;
          n.label = type === '数字' ? '物资数量' : '剩余氧气';
          U.add(ctx, n);
          defs[type] = U.defineComponent(ctx, [n], n.label);
        } else U.placeComponent(ctx, defs[type], { x, y });
      }
      KapsuleProjects.normalize(state);
      return state;
    },
    [pages, total]
  );
  await upload(p, fixture);
  await p.waitForFunction((pages) => K.projectView.get().uiDesign.uiPages.length === pages, pages);
  await enter(p);
  await choose(p, 'page', '游戏页面 1');
  await saved(p);
  assert.equal(await p.locator('#ui-board [data-ui-node]').count(), Math.ceil(total / pages));
  assert.equal(
    await p.evaluate(
      () =>
        new Set(K.projectView.get().uiDesign.uiPages.flatMap((g) => g.nodes.map((n) => n.placementId))).size
    ),
    total
  );
}
async function batch(p) {
  const result = await p.evaluate(async () => {
    const U = UID,
      state = K.projectView.get(),
      c = U.context(state);
    const page = c.design.uiPages.map((p) => p.id);
    const situations = U.situations(c, {
      page,
      input: ['touch', 'keyboard', 'gamepad'],
      device: ['16:9', '4:3']
    });
    const start = performance.now();
    let chunk = start,
      maxMs = 0,
      yields = 0,
      checked = 0;
    const waivers = new Map();
    for (const v of situations) {
      const check = U.checkSituation(state, v, 'all', null, waivers);
      if (!check.problems.some((p) => p.type === '条件' || p.type === '内容')) checked++;
      if (performance.now() - chunk >= 18 || checked === 1) {
        maxMs = Math.max(maxMs, performance.now() - chunk);
        yields++;
        await new Promise(requestAnimationFrame);
        chunk = performance.now();
      }
    }
    const ready = performance.now();
    const opt = U.newDelivery(c, { situations: U.situations(c, { page }), layout: 'resolved' });
    let progress = 0;
    const pkg = await U.buildDelivery(c, opt, () => progress++);
    const packed = performance.now(),
      runtime = U.engineData(pkg),
      size = new Blob([JSON.stringify(runtime)]).size;
    return {
      checked,
      yields,
      maxMs: Math.round(maxMs),
      batchMs: Math.round(ready - start),
      deliveryMs: Math.round(packed - ready),
      frames: pkg.frames.length,
      progress,
      sets: runtime.pageSets.length,
      pages: runtime.pageSets[0].pages.length,
      size,
      engineMs: Math.round(performance.now() - packed),
      layers: pkg.frames.reduce((n, r) => n + r.layers.length, 0)
    };
  });
  assert.equal(result.checked, 600);
  assert.equal(result.frames, 100);
  assert.equal(result.layers, 5000);
  assert.equal(result.sets, 1);
  assert.equal(result.pages, 101);
  assert(result.size < 20_000_000);
  assert(result.progress > 1 && result.yields > 1);
  console.log('Batch and preflight', JSON.stringify(result));
}
async function run() {
  const build = process.env.UI_SCENES ? buildScenes : buildPages;
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    console.log(
      'Chrome',
      browser.version(),
      '1440x900, ' +
        (process.env.UI_SCENES ? 'scenes / HUD nodes' : 'pages / component instances') +
        '. FPS and p95 frame time (ms).'
    );
    for (const [scenes, total] of [
      [5, 100],
      [30, 1000],
      [100, 5000]
    ]) {
      const p = await open(browser);
      p.setDefaultTimeout(30000);
      await p.setViewportSize({ width: 1440, height: 900 });
      await build(p, scenes, total);
      const stage = await p.locator('#ui-stage').boundingBox();
      await p.mouse.move(stage.x + stage.width / 2, stage.y + stage.height / 2);
      await p.mouse.down({ button: 'middle' });
      const result = await p.evaluate(async () => {
        const stage = document.querySelector('#ui-stage'),
          frame = document.querySelector('#ui-frame');
        const { x, y, width, height } = stage.getBoundingClientRect();
        const center = { clientX: x + width / 2, clientY: y + height / 2 };
        const step = () => new Promise(requestAnimationFrame);
        const measure = async (fn) => {
          const spans = [];
          for (let i = 0; i < 8; i++) {
            fn(i);
            await step();
          }
          let last = await step();
          for (let i = 0; i < 60; i++) {
            fn(i);
            const t = await step();
            spans.push(t - last);
            last = t;
          }
          spans.sort((a, b) => a - b);
          return { fps: +(60000 / spans.reduce((a, b) => a + b, 0)).toFixed(1), p95: +spans[56].toFixed(1) };
        };
        const idle = await measure(() => {});
        const start = frame.style.transform;
        const pan = await measure((i) =>
          stage.dispatchEvent(
            new PointerEvent('pointermove', {
              pointerId: 1,
              clientX: center.clientX + i,
              clientY: center.clientY + Math.sin(i / 6) * 35
            })
          )
        );
        if (start === frame.style.transform) throw Error('The pan gesture did not move the board');
        const zoom = await measure((i) =>
          stage.dispatchEvent(
            new WheelEvent('wheel', {
              ...center,
              deltaY: Math.cos(i / 8) * 12,
              cancelable: true
            })
          )
        );
        if (document.querySelector('#ui-zoom [data-ui=fit]').textContent === '100%')
          throw Error('Wheel did not zoom');
        const select = await measure((i) => {
          const row = document.querySelectorAll('#ui-left [data-ui=pick]')[i % 4];
          row.click();
          if (document.querySelector('#ui-outlines [data-ring]')?.dataset.ring !== row.dataset.id)
            throw Error('The selected node does not match its layer');
        });
        return { idle, pan, zoom, select };
      });
      await p.mouse.up({ button: 'middle' });
      console.log(scenes, total, JSON.stringify(result));
      if (!process.env.UI_SCENES && total === 5000) await batch(p);
      await p.context().close();
    }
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

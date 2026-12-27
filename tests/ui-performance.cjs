// UI-01 has scenes and HUD nodes. Pages and component instances arrive later.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { open, errors, saved, upload } = require('./foundation.cjs');
const { enter, choose } = require('./ui-editor.cjs');
async function build(p, scenes, total) {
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
async function run() {
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    console.log(
      'Chrome',
      browser.version(),
      '1440x900, HUD spread across scenes. FPS and p95 frame time (ms).'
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
      await p.context().close();
      console.log(scenes, total, JSON.stringify(result));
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

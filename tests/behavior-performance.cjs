// Opt-in timing evidence from a disposable browser context, separate from functional gates.
const { suite, open, assert } = require('./support/behavior.cjs');
async function main(browser) {
  const { p, done } = await open(browser, { viewport: { width: 1440, height: 900 } });
  p.setDefaultTimeout(120000);
  const info = await p.evaluate(async () => {
    const next = () => new Promise(requestAnimationFrame);
    for (let i = 0; i < 8; i++) await next();
    const start = await next();
    let end;
    for (let i = 0; i < 60; i++) end = await next();
    return {
      viewport: [innerWidth, innerHeight, devicePixelRatio],
      idleFps: Math.round(600000 / (end - start)) / 10
    };
  });
  console.log('browser', browser.version(), info);
  for (const [count, cols] of [
    [50, 10],
    [300, 20],
    [1500, 50]
  ]) {
    const results = await p.evaluate(
      async ({ count, cols }) => {
        const step = () => new Promise(requestAnimationFrame);
        const d = SB.empty(),
          plan = SB.plan(d, '验收 · 沉船外巡逻'),
          machine = plan.mainId;
        const sound = SB.input(d, plan.id, '听见异响'),
          notice = SB.input(d, plan.id, '发现玩家');
        for (let i = 0; i < count; i++) {
          const n = SB.state(d, machine, '巡逻 ' + (i + 1), (i % cols) * 340, Math.floor(i / cols) * 206);
          SB.step(d, n.id, 'during', '沿路线巡游');
        }
        for (const [i, n] of d.states.entries()) {
          const next = (i + 1) % cols ? i + 1 : i - 1,
            down = i + cols < count ? i + cols : i - cols;
          SB.transition(d, n, d.states[next], { eventId: sound.id });
          SB.transition(d, n, d.states[down], { eventId: notice.id });
        }
        const project = sb.host.get();
        project.behavior = d;
        SB.validate(project);
        sb.ui.poses.set(machine, { x: 450, y: 278, z: 1 });
        const begin = performance.now();
        sb.goto(plan.id, machine);
        sb.geo();
        const setup = Math.round(performance.now() - begin);
        await step();
        await step();
        const sample = async (fn, n = 60) => {
          const spans = [];
          for (let i = 0; i < 6; i++) {
            fn(i);
            await step();
          }
          let now = await step();
          for (let i = 0; i < n; i++) {
            fn(i);
            const t = await step();
            spans.push(t - now);
            now = t;
          }
          spans.sort((a, b) => a - b);
          return {
            fps: Math.round((10000 * n) / spans.reduce((a, b) => a + b, 0)) / 10,
            p95: Math.round(10 * spans[Math.floor(0.95 * n)]) / 10
          };
        };
        const set = (x, y, z) => sb.setPose({ x, y, z });
        const pan = await sample((i) => set(450 + i * 13, 278 + Math.sin(i * 0.1) * 140, 1));
        const zoom = await sample((i) => set(700, 355, 0.84 + 0.4 * Math.cos(i / 10)));
        set(435, 205, 0.8);
        await step();
        let misses = 0;
        const select = await sample((i) => {
          const node = d.states[(i % 3) + (Math.floor(i / 3) % 2) * cols];
          const hit = SB.hit(sb.geo(), [node.x + 65, node.y + 25], sb.pose().z);
          if (hit?.id !== node.id) misses++;
          sb.select([node.id]);
        });
        const drag = await sample((i) => {
          sb.drag = new Map([[d.states[cols + 1].id, { x: 340 + i * 2, y: 180 + i }]]);
          sb.invalidate();
        }, 30);
        sb.drag = null;
        sb.invalidate();
        await step();
        const before = performance.now();
        sb.actions.view('list');
        await step();
        await step();
        const table = Math.round(performance.now() - before);
        const size = document.querySelectorAll('#sb-table tbody tr').length;
        return {
          states: d.states.length,
          edges: d.transitions.length,
          setup,
          pan,
          zoom,
          select,
          misses,
          drag,
          table,
          size
        };
      },
      { count, cols }
    );
    console.log(JSON.stringify(results));
    assert.equal(results.states, count);
    assert.equal(results.edges, 2 * count);
    assert.equal(results.misses, 0);
    assert(results.size >= 10 && results.size <= 60);
  }
  await done();
}
if (process.env.KAPSULE_BEHAVIOR_PERF) suite(main);
else console.log('SKIP behavior timings · set KAPSULE_BEHAVIOR_PERF=1 to run');

// Non-gating timing evidence on the actual canvas, with generated disposable geometry.
// Run with KAPSULE_LEVEL_PERF=1 outside parallel test runs to compare frame delivery.
const { suite, open, assert } = require('./support/level.cjs');
async function main(b) {
  const { page: p, done } = await open(b);
  console.log('browser', b.version(), await p.evaluate(() => [innerWidth, innerHeight, devicePixelRatio]));
  for (const [instances, shapes, regions, layers, dynamic, rules] of [
    [100, 200, 10, 5, 5, 10],
    [1000, 2000, 50, 20, 30, 100],
    [5000, 10000, 200, 50, 100, 500]
  ]) {
    const result = await p.evaluate(
      async ({ instances, shapes, regions, layers, dynamic, rules }) => {
        const e = editor,
          s = K.projectView.get(),
          d = (s.levelDesign = LD.empty()),
          l = LD.addLevel(d, { name: '性能测试' }),
          f = d.floors[0];
        s.items = [
          {
            id: 'unit',
            title: '巡游鱼',
            attrs: [],
            tags: [],
            appearance: { glyph: 'fish', color: '#b63728', w: 2, h: 1.2, footprint: false }
          }
        ];
        d.layers = Array.from({ length: layers }, (_, i) => ({
          id: 'l' + i,
          name: '图层' + i,
          order: i,
          floorId: f.id
        }));
        const width = Math.ceil(Math.sqrt((instances + shapes) * 1.6));
        for (let i = 0; i < instances + shapes; i++)
          d.objects.push({
            id: 'n' + i,
            floorId: f.id,
            layerId: 'l' + (i % (layers - 1)),
            x: (i % width) * 4,
            y: Math.floor(i / width) * 4,
            ...(i % 3 === 0
              ? { kind: 'instance', capsuleId: 'unit' }
              : { kind: i % 2 ? 'rect' : 'ellipse', w: 2.4, h: 1.65, color: '#487291' })
          });
        for (let i = 0; i < regions; i++)
          d.objects.push({
            id: 'a' + i,
            kind: 'area',
            floorId: f.id,
            layerId: 'l' + (layers - 1),
            name: '区域' + i,
            x: (i % width) * 4,
            y: Math.floor(i / width) * 4,
            w: 12,
            h: 12
          });
        const added = LD.performanceExtras?.(s, d, dynamic, rules);
        const t = performance.now();
        e.draw();
        e.fit([]);
        const c = e.camera();
        const build = performance.now() - t;
        const tick = () => new Promise((resolve) => requestAnimationFrame(resolve));
        const times = [],
          paints = [],
          picks = [];
        let last = await tick();
        for (let i = -8; i < 72; i++) {
          const start = performance.now();
          e.setPose({
            x: c.x + 8 * Math.sin(i * 0.09),
            y: c.y + 5 * Math.cos(i * 0.07),
            z: c.z * (1.2 + 0.2 * Math.sin(i * 0.07))
          });
          const target = d.objects[3 * Math.floor(instances / 2) + 3 * (i % 7)];
          const hit = e.pick([target.x, target.y], e.camera(), false);
          if (i % 9 === 0 && hit) e.select([hit.id]);
          const before = performance.now();
          const now = await tick();
          if (i >= 0) {
            times.push(now - last);
            paints.push(performance.now() - before);
            picks.push(before - start);
          }
          last = now;
        }
        const percentile = (a, v) => LD.round(a.slice().sort((a, b) => a - b)[Math.floor(a.length * v)], 2);
        return {
          buildMs: LD.round(build, 1),
          total: d.objects.length,
          frames: times.length,
          fps: LD.round((1000 * times.length) / times.reduce((a, b) => a + b, 0), 1),
          medianMs: percentile(times, 0.5),
          p95Ms: percentile(times, 0.95),
          pickP95Ms: percentile(picks, 0.95),
          maxMs: Math.max(...times).toFixed(1),
          ...added
        };
      },
      { instances, shapes, regions, layers, dynamic, rules }
    );
    assert(result.total >= instances + shapes + regions);
    console.log(instances, JSON.stringify(result));
  }
  await done();
  console.log('PASS static level timing scenarios');
}
if (process.env.KAPSULE_LEVEL_PERF)
  suite(main).catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
else console.log('SKIP set KAPSULE_LEVEL_PERF=1 to measure level timing in isolation');

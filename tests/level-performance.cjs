// Non-gating timing evidence on the actual canvas, with generated disposable geometry.
// Run with KAPSULE_LEVEL_PERF=1 outside parallel test runs to compare frame delivery.
const { suite, open, assert } = require('./support/level.cjs');
async function main(b) {
  const { page: p, done } = await open(b);
  console.log('browser', b.version(), await p.evaluate(() => [innerWidth, innerHeight, devicePixelRatio]));
  // Separate browser/power throttling from the cost of drawing the editor.
  const empty = await p.context().newPage();
  const baseline = await empty.evaluate(async () => {
    const frame = () => new Promise(requestAnimationFrame);
    for (let i = 0; i < 8; i++) await frame();
    const start = await frame();
    let now;
    for (let i = 0; i < 72; i++) now = await frame();
    return Math.round(720000 / (now - start)) / 10;
  });
  await empty.close();
  await p.bringToFront();
  console.log('blank page FPS', baseline);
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
        for (let i = 0; i < dynamic; i++) {
          const o = d.objects[3 * Math.floor(((i + 0.5) * instances) / dynamic)];
          o.ranges = [{ id: 'eye', name: '视野', shape: 'sector', block: 'sight', arc: 90, radius: 9 }];
          const route = {
            id: 'r' + i,
            name: '路线 ' + i,
            levelId: l.id,
            floorId: f.id,
            speed: 2,
            mode: 'pingpong',
            points: [
              { id: 'a', x: o.x, y: o.y, wait: 0.2 },
              { id: 'b', x: o.x + 8, y: o.y + 4, wait: 0.6 }
            ]
          };
          d.routes.push(route);
          d.patrols.push({ id: 'p' + i, levelId: l.id, objectId: o.id, routeId: route.id, offset: i * 0.1 });
        }
        for (let i = 1; i < instances + shapes; i += 18) d.objects[i].blockSight = true;
        for (let i = 0; i < rules; i++) {
          d.triggers.push({
            id: 't' + i,
            name: '警报' + i,
            levelId: l.id,
            once: true,
            event:
              i % 10 ? { type: 'custom', key: '警报' + i } : { type: 'timer', seconds: ((i % 39) + 1) / 10 },
            responses: [{ type: 'state', key: '灯' + i, value: true }]
          });
        }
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
        e.select([]);
        e.openPreview();
        await tick();
        e.fit([]);
        const scrub = document.querySelector('#ld-bottom [name=scrub]');
        const playing = e.ui.preview.poses.size,
          frames = [];
        last = await tick();
        for (let i = -8; i < 72; i++) {
          scrub.value = String((i + 10) * 0.04);
          scrub.dispatchEvent(new Event('input'));
          const now = await tick();
          if (i >= 0) frames.push(now - last);
          last = now;
        }
        e.closeDock();
        e.startWalk('free');
        await tick();
        const walk = e.ui.walk.w,
          steps = [];
        last = await tick();
        for (let i = -8; i < 72; i++) {
          walk.advance(0.1);
          e.seekWalk(walk.cursor);
          const now = await tick();
          if (i >= 0) steps.push(now - last);
          last = now;
        }
        e.closeDock();
        return {
          rules: d.triggers.length,
          fired: walk.q.fired.size,
          walkFps: LD.round((1000 * steps.length) / steps.reduce((a, b) => a + b, 0), 1),
          walkP95Ms: percentile(steps, 0.95),
          playing,
          playbackFps: LD.round((1000 * frames.length) / frames.reduce((a, b) => a + b, 0), 1),
          playbackP95Ms: percentile(frames, 0.95),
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
    assert.equal(result.playing, dynamic);
    assert.equal(result.rules, rules);
    assert.equal(result.fired, Math.ceil(rules / 10));
    assert(result.total >= instances + shapes + regions);
    console.log(instances, JSON.stringify(result));
  }
  await done();
  console.log('PASS static, patrol, walking and timer scenarios');
}
if (process.env.KAPSULE_LEVEL_PERF)
  suite(main).catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
else console.log('SKIP set KAPSULE_LEVEL_PERF=1 to measure level timing in isolation');

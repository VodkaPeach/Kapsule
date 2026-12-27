'use strict';
const { suite, open, assert } = require('./support/behavior.cjs');
if (process.env.KAPSULE_BEHAVIOR_PERF)
  suite(async (browser) => {
    const { p, done } = await open(browser);
    p.setDefaultTimeout(90000);
    for (const [nodes, rows] of [
      [50, 30],
      [300, 200],
      [1500, 1000]
    ]) {
      const sample = await p.evaluate(
        async ({ nodes, rows }) => {
          const next = () => new Promise(requestAnimationFrame);
          const time = async (fn, n = 36) => {
            for (let i = 0; i < 4; i++) {
              fn(i);
              await next();
            }
            const start = await next();
            let at = start;
            for (let i = 0; i < n; i++) {
              fn(i);
              at = await next();
            }
            return Math.round((10000 * n) / (at - start)) / 10;
          };
          const d = SB.empty(),
            plan = SB.plan(d, '行为规模测量', 'tree'),
            mid = plan.mainId;
          const root = SB.node(d, mid, '搜索', 'selector');
          let parent;
          const leaves = [];
          for (let i = 1; i < nodes; i++) {
            if (i % 8 === 1) parent = SB.node(d, mid, '分区 ' + i, 'sequence', root.id);
            else leaves.push(SB.node(d, mid, '声源 ' + i, 'action', parent.id, { result: 'success' }));
          }
          const m = SB.machine(d, plan, '开门', 'rules'),
            x = SB.column(d, m.id, '序号', 'in', 'number'),
            y = SB.column(d, m.id, '处理', 'out', 'text');
          for (let i = 0; i < rows; i++) {
            const a = SB.rule(d, m.id, '处理 ' + i);
            SB.writeCell(d, a.id, x.id, { test: 'eq', literal: i });
            SB.writeCell(d, a.id, y.id, { test: 'eq', literal: '指令 ' + i });
          }
          const s = sb.host.get();
          s.behavior = d;
          SB.validate(s);
          const start = performance.now();
          sb.goto(plan.id, mid);
          await next();
          await next();
          const setup = Math.round(performance.now() - start);
          const box = () => document.querySelector('#sb-chart .sb-chart-scroll');
          const pan = await time((i) => {
            box().scrollLeft = i * 152;
          });
          const zoom = await time((i) => {
            sb.actions.chartZoom(i % 2 ? '1.25' : '0.8');
          });
          box().scrollLeft = 0;
          const select = await time((i) => sb.pickChart('behaviorNodes', leaves[i % 5].id));
          const t = performance.now();
          sb.goto(plan.id, m.id);
          await next();
          await next();
          const table = Math.round(performance.now() - t),
            visible = document.querySelectorAll('#sb-chart tbody tr').length;
          const scroll = await time((i) => {
            box().scrollTop = i * 21;
          });
          const pick = await time((i) => sb.pickChart('behaviorRows', d.behaviorRows[i % 10].id));
          const since = performance.now();
          let value;
          for (let i = 0; i < 20; i++)
            value = SB.decide(d, m.id, new Map([[x.id, rows - 1]])).results[0].outputs[0].value;
          const decision = Math.round(((performance.now() - since) * 10) / 20) / 10;
          return { nodes, rows, setup, pan, zoom, select, table, visible, scroll, pick, decision, value };
        },
        { nodes, rows }
      );
      console.log(JSON.stringify(sample));
      assert.equal(sample.value, '指令 ' + (rows - 1));
      assert(sample.visible <= 100);
    }
    await done();
  });
else console.log('SKIP chart timings · set KAPSULE_BEHAVIOR_PERF=1 to run');

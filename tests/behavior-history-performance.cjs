'use strict';
const { assert, blank, X } = require('./support/level-model.cjs');
const B = window.SB;
if (process.env.KAPSULE_BEHAVIOR_PERF) {
  for (const n of [5, 30, 100]) {
    const s = X.preview(blank(), B.testSample()).result,
      d = s.behavior;
    const draft = B.readScene(d, d.behaviorScenes.find((a) => a.order === 1).id);
    const [fish, player] = draft.objects;
    const signals = draft.signals.filter((a) => a.time <= 4 && !a.preset);
    draft.objects = [player];
    draft.signals = [];
    for (let i = 1; i < n; i++) {
      const id = 'watch-' + String(i).padStart(3, '0');
      draft.objects.push({ ...fish, id, name: '巡游鱼 ' + i, x: fish.x + i * 0.01 });
      draft.signals.push(...signals.map((a) => ({ ...a, id: a.id + '-' + i, receiverId: id })));
    }
    const begin = performance.now();
    const sim = new B.Simulation(s, draft, { defer: true }),
      h = new B.History(sim);
    sim.advance(4);
    assert(!sim.q.stop);
    assert.equal(sim.q.actors.length, n);
    const elapsed = performance.now() - begin;
    const at = sim.log.find((a) => a.kind === 'transition' && a.time === 2);
    assert(at);
    const clock = performance.now();
    const cursor = h.seek(at.op);
    assert.equal(cursor.q.time, 2);
    const seek = performance.now() - clock;
    const branch = h.resume();
    branch.advance(2);
    assert.deepEqual(branch.q, sim.q);
    assert.deepEqual(branch.log, sim.log);
    assert(
      branch.q.actors
        .filter((a) => a.id !== player.id)
        .every((o) => sim.map.states.get(o.runs[0].at).name === '追踪')
    );
    console.log(
      'PASS',
      n,
      'actors | 4s elapsed',
      Math.round(elapsed),
      'ms | rewind',
      Math.round(seek),
      'ms |',
      sim.q.op,
      'operations | identical future'
    );
  }
}

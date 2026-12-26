'use strict';
(() => {
  const L = window.LD;
  const statuses = { pass: '通过', fail: '未通过', pending: '待确认', skipped: '未验证' };
  function actual(a, v) {
    const rows = { item: v.items, area: v.visits, passage: v.passages, spawn: v.spawns }[a.type];
    if (rows) {
      const row = rows.find((r) => r.id === a.ref);
      return (a.type === 'item' ? row?.value : row?.count) ?? 0;
    }
    if (a.type === 'exit') return v.exitDefined ? v.exited : null;
    if (a.type === 'complete') return v.finished;
    if (a.type === 'goal') return v.goalDefined ? v.goals.some((g) => g.name === a.key) : null;
    if (a.type === 'resource' || a.type === 'state')
      return L.valueAt(a.type === 'state' ? v.states : v.resources, a.key);
    if (a.type === 'event') return v.log.filter((e) => e.type === 'rule' && e.ruleId === a.ref).length;
    return a.type === 'manual' ? null : v[a.type];
  }
  function evaluate(a, v, pending = false) {
    const value = actual(a, v);
    const predicate = ['exit', 'complete', 'goal'].includes(a.type);
    const wanted = predicate ? true : a.value;
    const cmp = predicate || a.type === 'state' ? 'eq' : a.cmp;
    const equal = typeof value === 'number' && typeof wanted === 'number' && Math.abs(value - wanted) < 1e-8;
    const matched = L.compare(equal ? wanted : value, cmp, wanted);
    const status =
      pending || a.type === 'manual' ? 'pending' : value == null ? 'skipped' : matched ? 'pass' : 'fail';
    return { expect: a, value, wanted, cmp, status };
  }
  // Use the live model, rules and plan. Never advance past a new manual decision using a historical answer.
  function* simulate(s, test, seed) {
    const base = {
      caseId: test.id,
      name: test.name,
      seed,
      playerId: test.playerId,
      journeyId: test.journeyId,
      checks: []
    };
    const skipped = (reason) => ({ ...base, status: 'skipped', reason });
    if (test.enabled === false || test.missing?.length)
      return skipped('已停用 · ' + (test.missing?.join('、') || '请先启用用例'));
    const d = s.levelDesign,
      model = d.players.find((a) => a.id === test.playerId),
      trip = d.journeys.find((a) => a.id === test.journeyId);
    if (!model || (test.journeyId && (!trip || trip.enabled === false)))
      return skipped('请先修复玩家模型或路线方案');
    const w = new L.Walk(s, { player: model, journey: trip, seed, setup: test.setup });
    const limit = test.limit || 300,
      q = w.q;
    let unfinished = false,
      interrupted = '';
    const progress = () => ({
      step: test.name + ' · ' + model.name + ' · 种子 ' + (String(seed) || '沿用生成器'),
      count: Math.floor(q.t),
      size: limit
    });
    if (test.commands?.length) {
      for (const [i, cmd] of test.commands.entries()) {
        if (q.block || q.pending) break;
        if (q.exited) {
          interrupted = '步骤尚未完成就已撤离';
          break;
        }
        if (cmd.type === 'answer') {
          interrupted = '当前设计未在此处要求判断';
          break;
        }
        if (q.t >= limit || w.frames.length > 12000) {
          unfinished = true;
          break;
        }
        if (['advance', 'wait', 'move'].includes(cmd.type)) {
          const input = cmd.type === 'advance' ? cmd : cmd.type === 'move' ? { dest: cmd.p } : {};
          const seconds = cmd.type === 'move' ? limit - q.t : cmd.seconds;
          if (input.auto && !w.canAuto) {
            interrupted = '方案已结束，不能继续自动推进';
            break;
          }
          for (const t of w.advanceSlices(seconds, input, cmd.until)) {
            if (t >= limit || w.frames.length > 12000) {
              unfinished = true;
              break;
            }
            yield progress();
          }
          if (unfinished || q.t > limit) {
            unfinished = true;
            break;
          }
        } else w.perform(cmd);
        if (i % 10 === 0) yield progress();
      }
    } else {
      // Match the live controller's 100 ms clock, including step and event boundaries.
      for (let n = 0; w.canAuto && q.t < limit - 1e-6; n++) {
        if (w.frames.length > 12000) {
          unfinished = true;
          break;
        }
        w.advance(Math.min(0.1, limit - q.t), { auto: true });
        if (n % 10 === 0) yield progress();
      }
      unfinished ||= w.canAuto && !q.block;
    }
    if (unfinished || q.t > limit) return skipped('到达时长或采样上限，结束步骤未验证');
    const run = L.recordRun(w, test.name + ' · ' + model.name),
      v = run.result;
    const pending = !!q.pending || v.log.some((e) => e.type === 'custom' || e.type === 'decision');
    const checks = test.expects.map((a) => evaluate(a, v, pending));
    const failure = q.block || interrupted || checks.some((r) => r.status === 'fail');
    const status = failure
      ? 'fail'
      : pending || checks.some((r) => r.status === 'pending')
        ? 'pending'
        : checks.some((r) => r.status === 'skipped')
          ? 'skipped'
          : 'pass';
    const reason =
      q.block ||
      interrupted ||
      v.pending ||
      (pending ? '含自定义说明，需人工判断' : status === 'skipped' ? '预期所需的数据未配置' : '');
    return { ...base, checks, status, reason, run };
  }
  function* runCases(s, tests, { seeds, onResult } = {}) {
    const rows = [];
    for (const test of tests) {
      for (const seed of test.seeds) {
        let row;
        if (seeds && !seeds.some((v) => String(v) === String(seed)))
          row = {
            caseId: test.id,
            name: test.name,
            playerId: test.playerId,
            seed,
            status: 'skipped',
            reason: '本次未选此种子',
            checks: []
          };
        else {
          try {
            row = yield* simulate(s, test, seed);
          } catch (err) {
            row = {
              caseId: test.id,
              name: test.name,
              playerId: test.playerId,
              seed,
              status: 'skipped',
              reason: err.message,
              checks: []
            };
          }
        }
        rows.push(row);
        onResult?.(row);
        yield { step: test.name, count: rows.length, size: tests.reduce((n, a) => n + a.seeds.length, 0) };
      }
    }
    return rows;
  }
  function caseFromRun(run, live = true) {
    const result = run.result;
    const commands = run.inputs.map(({ action }) => structuredClone(action));
    const link = (kind, id) => {
      const a = run.links?.find((x) => x.kind === kind && x.id === id);
      return a ? a.live : id;
    };
    const journeyId = link('journeys', run.journey?.id);
    const setup = structuredClone(run.setup || []);
    for (const row of setup) if (L.setupRefs[row.type]) row.ref = link(L.setupRefs[row.type], row.ref);
    for (const action of commands)
      if (L.commandRefs[action.type]) action.id = link(L.commandRefs[action.type], action.id);
    const expects = [];
    if (result.exited) expects.push({ id: L.id(), type: 'exit' });
    for (const g of result.goals) expects.push({ id: L.id(), type: 'goal', key: g.name });
    if (!expects.length)
      expects.push(
        journeyId && result.finished
          ? { id: L.id(), type: 'complete' }
          : { id: L.id(), type: 'manual', key: '核对实际走法' }
      );
    return {
      id: L.id(),
      levelId: run.levelId,
      name: run.name,
      playerId: link('players', run.model.id),
      seeds: [run.seed],
      setup,
      expects,
      ...(journeyId ? { journeyId } : {}),
      ...((!live || !run.journey?.id) && commands.length ? { commands } : {})
    };
  }
  Object.assign(L, { caseStatuses: statuses, evaluate, simulate, runCases, caseFromRun });
})();

'use strict';
(() => {
  const L = window.LD;
  const { issueRef: ref, xy, placed } = L;
  const categories = {
    space: '空间',
    topology: '拓扑',
    rules: '条件与事件',
    spawn: '生成',
    journey: '路线与目标'
  };
  const bases = { confirmed: '已确认', config: '指定配置', manual: '需判断' };
  const severities = { error: '错误', warning: '警告', info: '提示' };
  const reviewId = (r) => JSON.stringify([r.floorId, r.code, ...r.parts.map((a) => a.ref ?? a.token)]);
  function reviewFor(a, decision, notes = '', id = L.id()) {
    return {
      id,
      levelId: a.levelId,
      floorId: a.floorId,
      name: a.message,
      code: a.code,
      parts: a.parts.map((p) => ({ ...p })),
      decision,
      notes,
      time: Date.now(),
      evidence: a.detail
    };
  }
  function context(sc, opt) {
    const { s, d, level } = sc;
    const list = (k) => d[k].filter((a) => a.levelId === level.id);
    const floors = new Map(
      sc.floors.map((a) => [a.id, a.id === sc.floor.id ? sc : L.scene(s, level.id, a.id)])
    );
    const objects = new Map([...floors.values()].flatMap((f) => [...f.map]));
    const areas = [...objects.values()].filter((a) => a.kind === 'area'),
      players = list('players');
    const player = players.find((a) => a.id === opt.playerId) || players[0];
    const model = player && L.player(floors.get(player.floorId), player);
    const areaAt = (o) =>
      o?.areaId ||
      (o?.kind === 'area'
        ? o.id
        : placed(o || {}) &&
          areas
            .filter((a) => a.floorId === o.floorId && placed(a) && L.hit(a, xy(o)))
            .sort((a, b) => a.w * a.h - b.w * b.h)[0]?.id);
    const owner = (id) => areaAt(objects.get(id));
    const startArea = model && (model.areaId || owner(model.objectId) || areaAt(model));
    const at = (id) => {
      const o = objects.get(id);
      return o ? { floorId: o.floorId, objectId: o.id, ...(placed(o) ? { point: xy(o) } : {}) } : {};
    };
    const issues = new Map();
    function issue(category, code, keys, message, detail, extra = {}) {
      const parts = keys.map((a) => (typeof a === 'object' ? a : { token: String(a) }));
      const floor = floors.get(extra.floorId) || sc;
      const x = L.problem(
        floor,
        code,
        parts.map((a) => a.ref ?? a.token),
        message,
        detail,
        { basis: 'confirmed', ...extra, category, parts }
      );
      issues.set(x.id, x);
    }
    return {
      sc,
      d,
      level,
      objects,
      players,
      player,
      model,
      areas,
      owner,
      startArea,
      at,
      issues,
      issue,
      floors,
      list,
      paths: list('passages'),
      triggers: list('triggers'),
      ports: list('portals')
    };
  }
  function* spaceChecks(c, sc) {
    const { issue, model, paths, at } = c;
    const world = L.space(sc);
    const problems = yield* L.spatialChecks(sc, { world, checkGenerators: false });
    for (const a of problems) {
      const { code, message, detail, category, ...extra } = a;
      const keys = JSON.parse(a.id).slice(2),
        typed = keys.map((v, i) =>
          code !== 'blocked-route'
            ? ref('objects', v)
            : i === 0
              ? ref('routes', v)
              : i === 3
                ? ref('objects', v)
                : v
        );
      issue(category, code, typed, message, detail, {
        ...extra,
        basis: code === 'overlap' ? 'manual' : 'confirmed'
      });
    }
    if (!model) return;
    if (model.floorId === sc.floor.id) {
      const pos = xy(model),
        o = L.travelBlock(world, pos, pos, model, model.objectId);
      if (o)
        issue(
          'space',
          'player-blocked',
          [ref('players', model.id), o.id ? ref('objects', o.id) : 'boundary'],
          model.name + ' · 出生点受阻',
          '按玩家占地检测到「' + (o.name || sc.name(o)) + '」。',
          { ...at(o.id), floorId: sc.floor.id, point: pos, severity: 'error', basis: 'config' }
        );
    }
    for (const p of paths) {
      const door = sc.map.get(p.doorId);
      if (!door || !placed(door)) continue;
      const width = Math.max(door.w, door.h);
      const [x, y] = L.rotate(door.w > door.h ? [1, 0] : [0, 1], door.angle || 0);
      const body =
        model.shape === 'circle' ? Math.min(model.w, model.h) : Math.abs(x) * model.w + Math.abs(y) * model.h;
      if (width < body)
        issue(
          'space',
          'narrow',
          [ref('passages', p.id), ref('players', model.id)],
          p.name + ' · 通道可能过窄',
          '门的长边 ' +
            L.fmt(width) +
            '，' +
            model.name +
            ' 沿开口方向需要 ' +
            L.fmt(body) +
            ' ' +
            sc.level.unit +
            '。请核对实际净宽。',
          { ...at(door.id), passageId: p.id, basis: 'config' }
        );
    }
  }
  function* generatorChecks(c, sc, opt) {
    const { issue } = c,
      world = L.space(sc);
    for (const g of sc.d.generators.filter((a) => a.floorId === sc.floor.id && a.enabled !== false)) {
      const seed = opt.seed ?? g.seed ?? 0;
      const report = (code, title, detail, point = xy(g), more = {}) =>
        issue(
          'spawn',
          code,
          [ref('generators', g.id), String(seed), point.map((a) => L.fmt(a, 4)).join(',')],
          g.name + ' · ' + title,
          detail,
          { generatorId: g.id, point, floorId: g.floorId, basis: 'config', ...more }
        );
      const locations = g.source === 'candidates' ? g.points : g.source === 'point' || !g.source ? [xy(g)] : [];
      for (const [i, p] of locations.entries()) {
        if (i % 40 === 0) yield { count: i, size: locations.length, step: '核对生成候选' };
        const obstacle = L.blocked(world, p, p, 'enemy');
        if (obstacle)
          report('spawn-blocked', '生成点受阻', '点 ' + (i + 1) + ' 落在「' + sc.name(obstacle) + '」内。', p, {
            objectId: obstacle.id
          });
        const area = sc.map.get(g.areaId);
        if (
          (sc.level.boundary && !L.inPoly(p, sc.level.boundary)) ||
          (area && (!placed(area) || !L.hit(area, p))) ||
          g.skipAreas?.some((id) => placed(sc.map.get(id)) && L.hit(sc.map.get(id), p))
        )
          report(
            'invalid-candidate',
            '候选点不可用',
            '点 ' + (i + 1) + ' 不在可生成区域内，请核对边界和避让区域。',
            p
          );
      }
      const state = L.startGenerator(g, seed),
        previous = [];
      for (let i = 0; i < 3; i++) {
        const wave = yield* L.spawnWave(sc, g, state, { world, previous, time: state.next ?? 0 });
        if (wave.short) {
          const code = wave.reasons.includes('最小间距不足')
            ? 'spawn-gap'
            : wave.reasons.includes('无放回候选已用完')
              ? 'spawn-pool'
              : 'spawn-short';
          report(
            code,
            '第 ' + wave.wave + ' 波缺少 ' + wave.short + ' 组',
            '种子 ' +
              seed +
              '，请求 ' +
              wave.count +
              ' 组，放下 ' +
              wave.groups.length +
              ' 组。' +
              wave.reasons.join('、') +
              '。',
            xy(g),
            { severity: 'error' }
          );
          break;
        }
        for (const a of wave.groups) previous.push(a);
        if (!g.loop || state.next == null) break;
      }
    }
  }
  function* journeyChecks(c, opt) {
    const { issue, sc, players, triggers, at, objects } = c;
    const tests = [];
    for (const a of c.list('journeys')) {
      if (a.missing?.length)
        issue(
          'journey',
          'missing-plan',
          [ref('journeys', a.id)],
          a.name + ' · 步骤引用已失效',
          a.missing.join('、'),
          { journeyId: a.id, severity: 'error' }
        );
      if (a.enabled === false) continue;
      const playerId = opt.playerId || a.playerId || players[0]?.id;
      if (!playerId) {
        issue(
          'journey',
          'no-model',
          [ref('journeys', a.id)],
          a.name + ' · 未指定玩家模型',
          '请添加模型，再检查移动、资源和必经区域。',
          { journeyId: a.id, severity: 'info', basis: 'manual' }
        );
        continue;
      }
      tests.push({ id: a.id, journeyId: a.id, playerId, name: a.name, seeds: [opt.seed ?? ''], expects: [] });
    }
    if (opt.cases !== false)
      for (const test of c.list('cases')) {
        if (test.missing?.length)
          issue(
            'journey',
            'missing-test',
            [ref('cases', test.id)],
            test.name + ' · 用例引用已失效',
            test.missing.join('、'),
            { caseId: test.id, severity: 'error' }
          );
        if (test.enabled !== false) tests.push(test);
      }
    for (const test of tests) {
      const isCase = test.expects.length > 0;
      const model = players.find((a) => a.id === test.playerId);
      const rows = yield* L.runCases(sc.s, [test]);
      for (const row of rows) {
        const v = row.run?.result,
          last = v?.frames.at(-1);
        const info = (model?.name || '未选模型') + ' · 种子 ' + (String(row.seed) || '沿用生成器');
        const keys = [
          ref(isCase ? 'cases' : 'journeys', test.id),
          ref('players', test.playerId),
          String(row.seed)
        ];
        const target = {
          floorId: last?.floorId || model?.floorId,
          point: last?.p,
          journeyId: test.journeyId,
          caseId: isCase ? test.id : '',
          basis: 'config',
          severity: 'error'
        };
        const log = v?.log || [];
        const add = (code, title, msg, where, extra = {}, more = []) => {
          const loc = where ? { point: where.p, floorId: where.floorId } : {};
          if (loc.floorId && !c.floors.has(loc.floorId))
            Object.assign(loc, { floorId: sc.floor.id, point: undefined });
          issue('journey', code, [...keys, ...more], test.name + ' · ' + title, info + '。' + msg, {
            ...target,
            ...loc,
            ...extra
          });
        };
        if (v?.blocked || (!v && row.status === 'fail'))
          add(
            'plan-block',
            '路线受阻',
            row.reason,
            log.find((a) => a.type === 'blocked')
          );
        else if (row.status === 'pending' || row.status === 'skipped')
          add(
            'plan-pending',
            row.status === 'pending' ? '待确认' : '未验证',
            row.reason || '请人工复核步骤。',
            last,
            { severity: 'info', basis: 'manual' }
          );
        if (!v) continue;
        const empty = log.find((a) => a.type === 'empty' || (a.type === 'resource' && a.value <= 0));
        const low = v.resources.find((a) => a.value <= 0);
        if (low || empty)
          add('resource-low', '资源不足', empty?.text || low.name + ' 剩余 ' + L.fmt(low.value), empty || last);
        for (const e of log)
          if (e.type === 'condition') {
            const r = triggers.find((a) => a.id === e.ruleId);
            if (r && (r.required || r.responses.some((a) => a.type === 'escape' || a.type === 'goal')))
              add(
                'order',
                '操作次序可能冲突',
                e.text + '。核对前置物品、状态和资源。',
                e,
                { triggerId: r.id, severity: 'warning' },
                [ref('triggers', r.id)]
              );
          }
        for (const r of triggers)
          if (
            r.required &&
            r.enabled !== false &&
            !log.some((e) => e.type === 'rule' && e.ruleId === r.id) &&
            !v.pending
          ) {
            add(
              'required-missed',
              '未触发必需机关',
              r.name + ' 未在此走法中触发。',
              null,
              { ...at(r.event.objectId), triggerId: r.id },
              [ref('triggers', r.id)]
            );
          }
        for (const a of row.checks) {
          if (a.status !== 'fail') continue;
          const x = a.expect,
            o = objects.get(x.ref);
          const unit = ['time', 'safe', 'exposure', 'multi'].includes(x.type)
            ? ' 秒'
            : x.type === 'distance'
              ? ' 米'
              : '';
          const label = L.expectations[x.type] + (x.key ? ' · ' + x.key : o ? ' · ' + sc.name(o) : '');
          const point = x.type === 'exposure' ? v.frames.find((f) => f.exposure.length) : null;
          const code =
            x.type === 'spawn'
              ? 'spawn-goal'
              : x.type === 'area'
                ? 'area-missed'
                : x.type === 'resource'
                  ? 'reserve-low'
                  : 'case-failed';
          add(
            code,
            x.type === 'spawn' ? '必需生成目标缺失' : x.type === 'area' ? '必经区域未达成' : label + '未达预期',
            a.wanted === true
              ? '本次没有达成。'
              : '预期' +
                  L.comparisons[a.cmp] +
                  ' ' +
                  a.wanted +
                  unit +
                  '，实际 ' +
                  (typeof a.value === 'number' ? L.fmt(a.value, 2) : a.value) +
                  unit +
                  '。',
            point,
            o ? at(o.id) : {},
            [x.id]
          );
        }
      }
    }
  }
  function* levelChecks(sc, opt = {}) {
    const c = context(sc, opt);
    for (const f of c.floors.values()) yield* spaceChecks(c, f);
    yield { step: '检查通路与事件', count: 0, size: 2 };
    L.topologyChecks(c);
    yield* L.ruleChecks(c);
    for (const f of c.floors.values()) yield* generatorChecks(c, f, opt);
    yield* journeyChecks(c, opt);
    return [...c.issues.values()];
  }
  Object.assign(L, {
    levelChecks,
    reviewId,
    reviewFor,
    checkCategories: categories,
    checkBases: bases,
    severities
  });
})();

'use strict';
window.LD.readerModule(() => {
  const L = window.LD;
  const {
    register,
    hook,
    requireValid: check,
    requireList,
    fields,
    strings,
    flags,
    safeId,
    nonnegative,
    obj,
    point,
    num,
    remap
  } = L;
  const expectations = {
    exit: '成功撤离',
    complete: '完成步骤',
    goal: '达成目标',
    resource: '剩余资源',
    time: '总耗时',
    distance: '移动距离',
    exposure: '累计暴露',
    multi: '最长多重暴露',
    safe: '最长连续安全',
    danger: '危险区域经过次数',
    item: '持有物品',
    area: '进入区域次数',
    event: '触发次数',
    passage: '通行次数',
    spawn: '生成指定胶囊的数量',
    state: '最终状态',
    manual: '人工判断'
  };
  const expectationRefs = {
    item: 'items',
    spawn: 'items',
    area: 'objects',
    event: 'triggers',
    passage: 'passages'
  };
  const setupRefs = { item: 'items', passage: 'passages', door: 'objects' };
  const setupNames = { item: '持有物品', resource: '资源', state: '状态', passage: '通路', door: '门' };
  const commandRefs = { interact: 'objects', passage: 'passages', portal: 'portals' };
  const beatRefs = { objectId: 'objects', areaId: 'objects', routeId: 'routes', triggerId: 'triggers' };
  const testRefs = { playerId: 'players', journeyId: 'journeys' };
  const missing = (r) =>
    r.enabled === false && Array.isArray(r.missing) && r.missing.length && r.missing.every(safeId);
  function testRewrite(r, ref) {
    for (const [rows, refs, key] of [
      [r.setup, setupRefs, 'ref'],
      [r.expects, expectationRefs, 'ref'],
      [r.commands, commandRefs, 'id']
    ])
      for (const row of rows || [])
        if (Object.hasOwn(refs, row.type) && row[key]) row[key] = ref(refs[row.type], row[key]);
  }
  function validSetup(a, pending) {
    check(obj(a) && Object.hasOwn(setupNames, a.type), '初始配置类型无效');
    if (setupRefs[a.type]) check(pending || safeId(a.ref), '请指定初始配置的对象');
    else check(L.keyOK(a.key), '请填写初始配置的名称');
    if (a.type === 'state') check(L.scalar(a.value), '初始状态无效');
    else if (['door', 'passage'].includes(a.type))
      check(['open', 'closed', 'locked'].includes(a.value), '初始开关无效');
    else check(a.type === 'item' ? L.whole(a.value) : nonnegative(a.value), '请填写初始数量');
  }
  function validExpected(a, pending) {
    check(Object.hasOwn(expectations, a.type), '预期类型无效');
    if (expectationRefs[a.type]) check(pending || safeId(a.ref), '请指定预期对象');
    if (['goal', 'resource', 'state', 'manual'].includes(a.type))
      check(L.keyOK(a.key), '请填写预期的名称或判断标准');
    if (a.type === 'state') check(L.scalar(a.value), '请填写预期状态');
    else if (!['exit', 'complete', 'goal', 'manual'].includes(a.type))
      check(Object.hasOwn(L.comparisons, a.cmp) && num(a.value), '请指定预期的比较方式与数值');
    strings(a, 'key notes ref');
  }
  function validCommand(a, pending) {
    check(
      obj(a) &&
        [
          'advance',
          'interact',
          'passage',
          'portal',
          'answer',
          'mode',
          'turn',
          'signal',
          'wait',
          'move'
        ].includes(a.type),
      '记录的操作无效'
    );
    if (commandRefs[a.type] || a.type === 'mode') check(pending || safeId(a.id), '缺少操作目标');
    if (['advance', 'wait'].includes(a.type))
      check(nonnegative(a.seconds) && a.seconds <= 3600, '单次操作时长应在一小时内');
    if (a.type === 'move') check(point(a.p), '移动终点无效');
    if (a.type === 'signal') check(L.keyOK(a.key), '事件名无效');
    if (a.type === 'turn') check(num(a.angle), '朝向无效');
    if (a.type === 'answer')
      check(
        typeof a.value === 'boolean' ||
          L.whole(a.value) ||
          (typeof a.value === 'string' && /^(yes|no|[0-9]+)$/.test(a.value)),
        '选择无效'
      );
    flags(a, 'auto');
    fields(a, 'dir dest', point, '坐标无效');
    fields(a, 'horizon limit', (v) => nonnegative(v) && v <= 3600, '操作时间超出范围');
    fields(a, 'ticks', (v) => L.whole(v) && v <= 36001, '操作帧数无效');
    check(!a.internal, '操作不能标为内部调用');
  }
  register('cases', {
    label: '验证用例',
    logic: true,
    refs: testRefs,
    rewrite: testRewrite,
    optional: ['journeyId', 'commands', 'setup', 'notes', 'enabled', 'missing', 'limit'],
    verify(r, m) {
      const pending = missing(r);
      flags(r, 'enabled');
      strings(r, 'notes');
      check(pending || m.players.get(r.playerId)?.levelId === r.levelId, '请指定本关玩家模型');
      check(pending || r.commands?.length || r.journeyId, '请选择玩家路线方案或录制操作');
      if (r.journeyId) check(m.journeys.get(r.journeyId)?.levelId === r.levelId, '路线方案不在本关');
      if (r.commands) {
        check(Array.isArray(r.commands) && r.commands.length <= 10000, '请将录制内容拆成较短的用例');
        for (const a of r.commands) validCommand(a, pending);
        check(pending || r.journeyId || !r.commands.some((a) => a.auto), '自动推进需要路线方案');
      }
      fields(r, 'limit', (v) => L.positive(v) && v <= 3600, '最长时长为 3600 秒');
      check(
        Array.isArray(r.seeds) &&
          r.seeds.length &&
          r.seeds.length <= 128 &&
          r.seeds.every((a) => typeof a === 'string' || num(a)) &&
          new Set(r.seeds.map(String)).size === r.seeds.length,
        '请给出 1 至 128 个不同的种子'
      );
      if (r.setup) {
        requireList(r.setup, '初始配置');
        for (const a of r.setup) validSetup(a, pending);
      }
      requireList(r.expects, '预期');
      check(r.expects.length, '至少需要一项预期');
      for (const a of r.expects) {
        validExpected(a, pending);
        if (a.type === 'area' && a.ref) check(m.objects.get(a.ref)?.kind === 'area', '预期的区域无效');
      }
    }
  });
  // Rhythm annotations may point to a step or route point. These local IDs stay with the parent record.
  L.records.journeys.optional.push('beats', 'curve');
  hook(L, 'journeyRefs', (r, ref) => {
    for (const b of r.beats || []) {
      remap(b, beatRefs, ref.optional || ref);
      if (!b.routeId && ref.optional) delete b.pointId;
    }
  });
  hook(L, 'afterRouteChange', (d, r) => {
    for (const plan of d.journeys)
      for (const b of plan.beats || [])
        if (b.routeId === r.id && b.pointId && !r.points.some((p) => p.id === b.pointId)) delete b.pointId;
  });
  hook(L, 'journeyValid', (r, m) => {
    if (r.beats) {
      requireList(r.beats, '节奏表');
      for (const b of r.beats) {
        check(safeId(b.name), '请填写节奏段落名称');
        strings(b, 'play purpose stepId pointId objectId areaId triggerId routeId');
        fields(b, 'seconds', nonnegative, '预计时间不能为负');
        fields(b, 'intensity', (v) => nonnegative(v) && v <= 10, '强度应在 0 至 10 之间');
        if (b.areaId) check(m.objects.get(b.areaId)?.kind === 'area', '节奏表的区域无效');
        if (b.pointId && b.routeId)
          check(
            m.routes.get(b.routeId)?.points.some((a) => a.id === b.pointId),
            '节奏表引用的路线点不存在'
          );
        if (b.stepId)
          check(
            r.steps.some((a) => a.id === b.stepId),
            '节奏表引用的步骤不存在'
          );
      }
    }
    if (r.curve)
      check(
        Array.isArray(r.curve) &&
          r.curve.every(
            (p, i) => point(p) && p[0] >= 0 && p[1] >= 0 && p[1] <= 10 && (!i || p[0] > r.curve[i - 1][0])
          ),
        '预期曲线需要递增的秒数和 0 至 10 的强度'
      );
  });
  // Historical commands and names are immutable. Keep live links separately for conversion back to a case.
  function runLinks(r) {
    const links = new Map();
    const add = (kind, id) => {
      if (kind && id) links.set(kind + ':' + id, { kind, id, live: id });
    };
    add('players', r.model?.id);
    add('journeys', r.journey?.id);
    for (const a of r.setup || []) add(setupRefs[a.type], a.ref);
    for (const { action: a } of r.inputs || []) add(commandRefs[a?.type], a?.id);
    return [...links.values()];
  }
  L.runLinks = runLinks;
  register('runs', {
    label: '走查记录',
    history: true,
    optional: ['notes'],
    rewrite(r, ref) {
      for (const a of r.floors || []) if (a.live) a.live = (ref.maybe || ref)('floors', a.live) || '';
      for (const a of r.links || []) if (a.live) a.live = (ref.maybe || ref)(a.kind, a.live) || '';
    },
    verify(r) {
      check(
        Number.isFinite(r.time) &&
          obj(r.model) &&
          safeId(r.model.name) &&
          Array.isArray(r.inputs) &&
          obj(r.result),
        '走查记录缺少时间、模型、操作或结果'
      );
      check(
        r.journey == null || (obj(r.journey) && safeId(r.journey.name) && Array.isArray(r.journey.steps)),
        '走查记录的历史方案无效'
      );
      if (r.links)
        check(
          Array.isArray(r.links) &&
            r.links.every(
              (a) =>
                obj(a) &&
                ['players', 'journeys', 'items', 'objects', 'passages', 'portals'].includes(a.kind) &&
                safeId(a.id) &&
                (!a.live || safeId(a.live))
            ),
          '走查记录的对应关系无效'
        );
      for (const row of r.inputs) {
        check(obj(row) && nonnegative(row.at) && obj(row.action), '走查记录的操作或时刻无效');
        validCommand(row.action, false);
      }
      if (r.setup) {
        requireList(r.setup, '历史初始配置');
        for (const row of r.setup) validSetup(row, false);
      }
      requireList(r.floors, '记录的空间层');
      for (const f of r.floors) check(safeId(f.name) && (!f.live || safeId(f.live)), '记录的空间层无效');
      const v = r.result;
      check(
        Array.isArray(v.frames) &&
          v.frames.length &&
          v.frames.every(
            (a, i) =>
              obj(a) &&
              point(a.p) &&
              nonnegative(a.t) &&
              (!i || a.t >= v.frames[i - 1].t) &&
              safeId(a.floorId) &&
              Array.isArray(a.exposure) &&
              a.exposure.every(safeId) &&
              Array.isArray(a.resources) &&
              a.resources.every(num) &&
              num(a.distance)
          ),
        '走查记录的轨迹无效'
      );
      check(
        Array.isArray(v.log) &&
          v.log.every(
            (a) => obj(a) && point(a.p) && nonnegative(a.t) && typeof a.text === 'string' && safeId(a.type)
          ),
        '走查记录的事件无效'
      );
      check(
        ['items', 'resources', 'goals', 'visits', 'sensors', 'passages', 'states', 'spawns'].every(
          (k) => Array.isArray(v[k]) && v[k].every((a) => obj(a) && safeId(a.name))
        ),
        '走查记录的统计明细无效'
      );
      for (const key of ['time', 'moving', 'waiting', 'interacting', 'transit', 'distance'])
        check(nonnegative(v[key]), '走查记录的时间或距离无效');
      for (const key of ['exposure', 'entries', 'multi', 'safe', 'danger'])
        check(v[key] === null || nonnegative(v[key]), '走查记录的统计无效');
      if (r.journey?.beats)
        check(Array.isArray(r.journey.beats) && r.journey.beats.every(obj), '历史节奏表无效');
      if (r.journey?.curve)
        check(Array.isArray(r.journey.curve) && r.journey.curve.every(point), '历史曲线无效');
    }
  });
  register('reviews', {
    label: '检查处理',
    logic: true,
    refs: { floorId: 'floors' },
    optional: ['notes'],
    rewrite(r, ref) {
      for (const a of r.parts || []) if (a.kind && a.ref) a.ref = ref(a.kind, a.ref);
    },
    verify(r, m) {
      check(
        ['ignore', 'confirm'].includes(r.decision) &&
          Number.isFinite(r.time) &&
          safeId(r.code) &&
          m.floors.get(r.floorId)?.levelId === r.levelId,
        '处理记录无效'
      );
      strings(r, 'notes');
      check(
        Array.isArray(r.parts) &&
          r.parts.every(
            (a) =>
              obj(a) &&
              (a.kind
                ? [...L.collections, 'items'].includes(a.kind) &&
                  !['reviews', 'runs', 'versions'].includes(a.kind) &&
                  safeId(a.ref)
                : typeof a.token === 'string')
          ),
        '检查引用无效'
      );
    }
  });
  hook(L, 'cascade', (d, removed) => {
    for (const r of d.reviews)
      L.references('reviews', r, (k, id) => {
        if (removed[k]?.has(id)) removed.reviews.add(r.id);
      });
  });
  hook(L, 'detachExtra', (d, removed) => {
    for (const r of d.cases) {
      if (removed.cases?.has(r.id)) continue;
      const drop = (type, id) => {
        if (!removed[type]?.has(id)) return id;
        r.enabled = false;
        (r.missing ??= []).push(
          (L.records[type]?.label || { objects: '对象', items: '胶囊' }[type] || type) + ' · ' + id
        );
        return '';
      };
      remap(r, testRefs, drop);
      testRewrite(r, drop);
    }
    for (const run of d.runs) {
      for (const f of run.floors) if (removed.floors?.has(f.live)) f.live = '';
      for (const a of run.links || []) if (removed[a.kind]?.has(a.live)) a.live = '';
    }
  });
  // A case depends on terrain, collisions, events and generated entities even without explicit step IDs.
  hook(L, 'scopeExtra', ({ a, scope, ids, pick, opt }) => {
    if (scope !== 'cases' || opt.only) return;
    const levels = new Set(a.cases.filter((t) => ids.includes(t.id)).map((t) => t.levelId));
    const floors = new Set(a.floors.filter((f) => levels.has(f.levelId)).map((f) => f.id));
    for (const id of floors) pick('floors', id);
    for (const kind of ['layers', 'objects'])
      for (const row of a[kind]) if (floors.has(row.floorId)) pick(kind, row.id);
    for (const kind of ['passages', 'portals', 'triggers', 'routes', 'patrols', 'generators'])
      for (const row of a[kind]) if (levels.has(row.levelId)) pick(kind, row.id);
  });
  hook(L, 'promptRow', (stub, r, k) => {
    if (k === 'journeys' && r.beats) Object.assign(stub, { beats: r.beats, curve: r.curve });
    if (k === 'cases')
      Object.assign(stub, {
        playerId: r.playerId,
        journeyId: r.journeyId,
        seeds: r.seeds,
        setup: r.setup,
        commands: r.commands,
        expects: r.expects?.map(({ notes, ...v }) => v)
      });
  });
  Object.assign(L, { validSetup, expectations, expectationRefs, setupNames, setupRefs, commandRefs, beatRefs });
});

(() => {
  const L = window.LD;
  const exit = { id: 'leave', type: 'exit' };
  const oxygen = (value) => ({ id: 'reserve', type: 'resource', key: '氧气', cmp: 'gte', value });
  const makeBeat = () => ({
    id: 'return',
    name: '警报后撤离',
    play: '绕开封闭的进舱门',
    stepId: 's14',
    objectId: 'exit-a',
    purpose: '检验备用通道',
    seconds: 16,
    intensity: 8
  });
  L.hook(L, 'sampleExtra', (d) => {
    Object.assign(d.journeys[0], {
      beats: [
        {
          id: 'seek',
          name: '潜入驾驶室',
          areaId: 'bridge',
          stepId: 's5',
          play: '避开巡游鱼',
          seconds: 17,
          intensity: 4,
          purpose: '找到遗物'
        },
        {
          id: 'take',
          name: '拾取与封舱',
          triggerId: 'alarm',
          stepId: 's7',
          play: '拾取后等待警报',
          seconds: 4,
          intensity: 7,
          purpose: '观察进舱门状态'
        },
        makeBeat()
      ],
      curve: [
        [0, 1],
        [12, 4],
        [18, 3],
        [21, 9],
        [30, 7],
        [37, 2]
      ]
    });
    d.cases.push(
      {
        id: 'rescue',
        name: '带回遗物并保留氧气',
        levelId: 'wreck',
        playerId: 'salvager',
        journeyId: 'recover',
        seeds: ['7', '23'],
        expects: [{ id: 'goal', type: 'goal', key: '取得遗物' }, oxygen(60), { ...exit }]
      },
      {
        id: 'stealth',
        name: '轻装潜行',
        levelId: 'wreck',
        playerId: 'scout',
        journeyId: 'recover',
        seeds: ['7'],
        expects: [{ id: 'seen', type: 'exposure', cmp: 'lte', value: 2 }, { ...exit }]
      }
    );
  });
  L.specialExamples.analysis = () => {
    const minimal = L.specialExamples.events().minimal;
    minimal.source = 'case-pier';
    minimal.journeys[0].beats = [
      { id: 'finish', name: '取件', stepId: 'b', triggerId: 'pickup', seconds: 3, play: '拾取', intensity: 2 }
    ];
    minimal.cases = [
      {
        id: 'collect',
        name: '拿到零件并撤离',
        levelId: 'dock',
        playerId: 'diver',
        journeyId: 'run',
        seeds: ['42'],
        expects: [{ id: 'box-count', type: 'item', ref: 'box', cmp: 'gte', value: 1 }, { ...exit }]
      }
    ];
    const delta = {
      type: minimal.type,
      version: 1,
      workspace: 'level',
      source: 'kapsule-wreck',
      mode: 'delta',
      cases: [
        {
          id: 'rescue',
          seeds: ['7', '23', '41'],
          setup: [{ id: 'less', type: 'resource', key: '氧气', value: 90 }],
          expects: [{ ...exit }, oxygen(30)]
        }
      ],
      journeys: [
        {
          id: 'recover',
          curve: [
            [0, 1],
            [17, 3],
            [21, 8],
            [36, 4]
          ]
        }
      ]
    };
    return { minimal, delta };
  };
  L.aiRules +=
    ' 验证用例 cases 含 id、name、levelId、playerId、journeyId、seeds 和 expects。每项预期给独立 id 与 type（' +
    Object.keys(L.expectations).join('、') +
    '），命名值用 key，具体对象用 ref，数值用 cmp（eq/ne/gt/gte/lt/lte）和 value。setup 可指定资源、状态、物品、门与通路。方案的 beats 段落用 id、name、stepId、play、seconds、intensity、purpose，curve 为递增的 [秒,主观强度 0–10]。标明模型、种子和未经验证的假设。需要人工判断时使用 manual。保留原有 runs 和 reviews，不伪造走查结果、处理决定或主观感受。';
})();

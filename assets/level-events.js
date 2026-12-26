'use strict';
window.LD.readerModule(() => {
  const L = window.LD,
    {
      register,
      hook,
      remap,
      point,
      obj,
      requireValid: check,
      requireList,
      positive,
      num,
      whole,
      nonnegative,
      fields,
      flags,
      strings
    } = L;
  const events = {
    start: '关卡开始',
    enter: '进入区域',
    leave: '离开区域',
    stay: '在区域停留',
    interact: '交互',
    gain: '获得物品',
    lose: '失去物品',
    spawn: '对象生成',
    remove: '对象移除',
    arrival: '到达路线点',
    timer: '计时',
    state: '状态变化',
    custom: '自定义事件'
  };
  const conditions = {
    all: '全部满足 AND',
    any: '任一满足 OR',
    not: '取反 NOT',
    state: '状态',
    resource: '资源',
    attribute: '玩家属性',
    item: '持有物品',
    area: '所在区域',
    door: '门的开关',
    time: '已用时间',
    text: '文字条件'
  };
  const comparisons = { eq: '等于', ne: '不等于', gt: '大于', gte: '至少', lt: '小于', lte: '至多' };
  const responses = {
    enable: '启用',
    disable: '停用',
    show: '显示',
    hide: '隐藏',
    open: '开门',
    close: '关门',
    lock: '上锁',
    spawn: '生成一波',
    remove: '移除对象',
    state: '修改状态',
    resource: '修改资源',
    give: '获得物品',
    take: '消耗物品',
    emit: '发送事件',
    delay: '延迟后续响应',
    goal: '达成目标',
    escape: '撤离',
    manual: '人工推进',
    custom: '自定义说明'
  };
  const targets = {
    object: '具体对象',
    capsule: '同胶囊的所有实例',
    area: '区域内的实例',
    tag: '带标签的实例',
    participant: '事件参与者',
    passage: '通路',
    generator: '生成器',
    trigger: '触发器'
  };
  const targetTypes = {
    object: 'objects',
    area: 'objects',
    capsule: 'items',
    passage: 'passages',
    generator: 'generators',
    trigger: 'triggers'
  };
  const modes = {
    move: '移动至坐标',
    route: '沿已有路线',
    passage: '经过通路',
    portal: '切换关卡',
    interact: '交互',
    wait: '等待',
    choice: '分支选择',
    activate: '切换移动方式',
    custom: '人工推进'
  };
  const objectOps = new Set(['enable', 'disable', 'show', 'hide', 'open', 'close', 'lock', 'remove', 'spawn']);
  const named = (x) => typeof x === 'string' && !!x.trim();
  const keyOK = (x) => named(x) && !['__proto__', 'prototype', 'constructor'].includes(x);
  const scalar = (v) => num(v) || typeof v === 'boolean' || typeof v === 'string';
  const table = (a) => obj(a) && Object.entries(a).every(([k, v]) => keyOK(k) && scalar(v));
  const eventRefs = {
    objectId: 'objects',
    itemId: 'items',
    capsuleId: 'items',
    actionId: 'items',
    routeId: 'routes'
  };
  const stepRefs = { ...eventRefs, floorId: 'floors', passageId: 'passages', portalId: 'portals' };
  function visitCondition(condition, visit, depth = 0) {
    if (!condition) return;
    check(depth < 24 && obj(condition), '条件层次过深或格式无效');
    visit(condition);
    if (condition.args) {
      check(Array.isArray(condition.args), '组合条件需要子条件列表');
      for (const child of condition.args) {
        check(!!child, '条件不能为空');
        visitCondition(child, visit, depth + 1);
      }
    }
  }
  function visitRule(rule, ref) {
    if (rule.event) remap(rule.event, eventRefs, ref);
    visitCondition(rule.condition, (c) => remap(c, eventRefs, ref));
    for (const a of rule.responses || []) {
      remap(a, eventRefs, ref);
      if (a.target) {
        const t = a.target;
        if (t.ref && targetTypes[t.kind]) t.ref = ref(targetTypes[t.kind], t.ref);
        if (t.capsuleId) t.capsuleId = ref('items', t.capsuleId);
      }
    }
  }
  const missing = (r) =>
    r.enabled === false && Array.isArray(r.missing) && r.missing.length && r.missing.every(named);
  function inLevel(maps, r, kind, key) {
    const a = maps[kind]?.get(key);
    if (!a) return false;
    if (kind === 'items') return true;
    if (kind === 'levels') return key === r.levelId;
    if (kind === 'floors') return a.levelId === r.levelId;
    if (kind === 'objects') return maps.floors.get(a.floorId)?.levelId === r.levelId;
    return a.levelId === r.levelId;
  }
  function ruleValid(r, m) {
    const event = r.event;
    check(obj(event) && Object.hasOwn(events, event.type), '请选择有效的关卡事件');
    flags(r, 'enabled once required');
    fields(r, 'cooldown', nonnegative, '冷却不能为负数');
    if (r.node) check(point(r.node), '事件节点布局无效');
    check(Array.isArray(r.responses) && r.responses.length > 0, '请至少添加一条响应');
    const pending = missing(r);
    const need = (id, name) => check(pending || named(id), '请选择' + name);
    const area = (id) => {
      const o = m.objects.get(id);
      check(pending || o?.kind === 'area' || ['触发区域', '危险区域'].includes(o?.use), '请选择区域');
    };
    if (['enter', 'leave', 'stay'].includes(event.type)) area(event.objectId);
    if (event.type === 'interact' && !event.capsuleId) need(event.objectId, '交互对象');
    if (['gain', 'lose'].includes(event.type)) need(event.itemId, '道具');
    if (event.type === 'arrival') {
      need(event.routeId, '路线');
      if (event.pointId)
        check(
          pending || m.routes.get(event.routeId)?.points.some((p) => p.id === event.pointId),
          '找不到路线点'
        );
    }
    if (['state', 'custom'].includes(event.type)) check(keyOK(event.key), '请填写状态或事件名');
    if (['timer', 'stay'].includes(event.type)) check(nonnegative(event.seconds), '请填写非负秒数');
    fields(event, 'duration seconds', nonnegative, '时间不能为负数');
    fields(event, 'interval', positive, '重复间隔须大于零');
    strings(event, 'label key');
    visitCondition(r.condition, (c) => {
      check(Object.hasOwn(conditions, c.op), '条件类型无效');
      if (['all', 'any', 'not'].includes(c.op)) {
        check(
          Array.isArray(c.args) && c.args.length > 0 && (c.op !== 'not' || c.args.length === 1),
          '组合条件不能为空，NOT 只接受一条子条件'
        );
        return;
      }
      check(!c.args, '只有组合条件可以包含子条件');
      if (c.op === 'text') {
        check(named(c.text), '请填写需要确认的条件');
        return;
      }
      if (c.op === 'area') {
        area(c.objectId);
        return;
      }
      if (c.op === 'door') need(c.objectId, '门');
      if (c.op === 'item') need(c.itemId, '物品');
      if (['resource', 'attribute', 'state'].includes(c.op)) check(keyOK(c.key), '请填写条件属性名');
      check((!c.cmp || Object.hasOwn(comparisons, c.cmp)) && scalar(c.value), '比较条件需要比较方式与值');
    });
    for (const a of r.responses) {
      check(obj(a) && Object.hasOwn(responses, a.type), '关卡响应无效');
      if (objectOps.has(a.type)) {
        const t = a.target;
        check(obj(t) && Object.hasOwn(targets, t.kind), '请选择响应目标');
        if (targetTypes[t.kind]) need(t.ref, targets[t.kind]);
        if (t.kind === 'area') area(t.ref);
        if (t.kind === 'tag') check(keyOK(t.tag), '目标标签不能为空');
        if (a.type === 'spawn') check(t.kind === 'generator', '生成响应需要指定生成器');
        if (['trigger', 'generator'].includes(t.kind))
          check(['enable', 'disable', 'spawn'].includes(a.type), '该响应需要具体关卡对象');
        if (t.kind === 'passage')
          check(['enable', 'disable', 'open', 'close', 'lock'].includes(a.type), '通路只支持启停和开关');
      }
      if (a.type === 'delay') check(nonnegative(a.seconds), '延迟不能为负数');
      if (['emit', 'goal', 'state', 'resource'].includes(a.type)) check(keyOK(a.key), '请填写名称');
      if (['give', 'take'].includes(a.type)) {
        need(a.itemId, '物品');
        check(whole(a.count ?? 1) && a.count !== 0, '物品数量必须是正整数');
      }
      if (['state', 'resource'].includes(a.type)) {
        check(['set', 'add', 'toggle'].includes(a.mode || 'set'), '状态更新方式无效');
        if (a.mode !== 'toggle' && !a.formula) check(scalar(a.value), '请填写状态值');
        if (a.formula) check(named(a.formula) && a.formula.length <= 512, '公式为空或过长');
        if (a.type === 'resource')
          check(a.mode !== 'toggle' && (a.formula || num(a.value)), '资源量须为数值或公式');
      }
      if (['custom', 'manual'].includes(a.type)) check(named(a.text), '请填写自定义说明');
    }
    L.references('triggers', r, (kind, id) => check(inLevel(m, r, kind, id), '事件引用不在本关 · ' + id));
  }
  register('triggers', {
    label: '触发器',
    logic: true,
    optional: ['enabled', 'condition', 'node', 'notes', 'cooldown', 'once', 'required', 'missing'],
    rewrite: visitRule,
    verify: ruleValid
  });
  function modelRefs(r, ref) {
    for (const v of r.modes || []) if (v.actionId) v.actionId = ref('items', v.actionId);
    for (const x of r.inventory || []) if (x.itemId) x.itemId = ref('items', x.itemId);
    if (r.known) r.known = r.known.map((id) => ref('objects', id));
  }
  register('players', {
    label: '玩家模型',
    logic: true,
    refs: { floorId: 'floors', objectId: 'objects', areaId: 'objects', capsuleId: 'items' },
    optional:
      'capsuleId objectId areaId inventory states resources attributes known arc hearing screenW screenH notes'.split(
        ' '
      ),
    rewrite: modelRefs,
    verify(r, m) {
      check(m.floors.get(r.floorId)?.levelId === r.levelId && L.placed(r), '玩家起点需要空间层和坐标');
      if (r.objectId) check(m.objects.get(r.objectId)?.floorId === r.floorId, '起点对象不在本层');
      if (r.areaId)
        check(
          m.objects.get(r.areaId)?.floorId === r.floorId && m.objects.get(r.areaId)?.kind === 'area',
          '起始区域无效'
        );
      if (r.shape) check(['circle', 'rect', 'capsule'].includes(r.shape), '玩家占地轮廓无效');
      fields(r, 'w h sight reach arc screenW screenH', positive, '尺寸和范围须大于零');
      fields(r, 'hearing', nonnegative, '听觉距离不能为负');
      if (r.arc != null) check(r.arc <= 360, '视野角度不能大于 360°');
      requireList(r.modes, '移动方式');
      check(
        r.modes.length && r.modes.every((a) => named(a.name) && positive(a.speed)),
        '至少设置一种移动方式和正速度'
      );
      for (const k of ['states', 'attributes']) if (r[k]) check(table(r[k]), '请输入有效的属性名与基础值');
      check(
        !r.inventory ||
          (Array.isArray(r.inventory) &&
            r.inventory.every((a) => named(a.itemId) && whole(a.count) && a.count > 0)),
        '初始物品需指定胶囊和正整数数量'
      );
      const keys = new Set();
      check(!r.resources || Array.isArray(r.resources), '资源应为列表');
      for (const v of r.resources || []) {
        check(
          keyOK(v.key) && !keys.has(v.key) && num(v.amount) && nonnegative(v.rate ?? 0),
          '资源名不可重复，初始值和每秒消耗须为数值'
        );
        keys.add(v.key);
      }
      flags(r, 'remember showEnemies showItems showGoals hear screen');
      if (r.known)
        check(
          Array.isArray(r.known) && r.known.every((id) => inLevel(m, r, 'objects', id)),
          '已知对象不在本关'
        );
    }
  });
  register('journeys', {
    label: '玩家路线方案',
    logic: true,
    refs: { playerId: 'players' },
    optional: ['playerId', 'notes', 'enabled', 'missing'],
    rewrite(r, ref) {
      for (const a of r.steps || []) remap(a, stepRefs, ref);
      L.journeyRefs?.(r, ref);
    },
    verify(r, m) {
      requireList(r.steps, '方案步骤');
      check(r.steps.length, '请添加方案步骤');
      flags(r, 'enabled');
      const pending = missing(r);
      for (const a of r.steps) {
        check(Object.hasOwn(modes, a.type), '方案步骤无效');
        strings(a, 'notes label');
        fields(a, 'duration', nonnegative, '耗时不能为负');
        if (a.type === 'move') check(L.placed(a), '移动需要目标坐标');
        if (a.type === 'wait') check(nonnegative(a.seconds), '等待需要非负秒数');
        if (a.type === 'choice') {
          check(
            Array.isArray(a.options) &&
              a.options.length > 0 &&
              a.options.every((b) => named(b.label) && r.steps.some((v) => v.id === b.next)),
            '分支需要选项名称和有效的下一步'
          );
        }
        if (a.type === 'activate') check(named(a.mode), '请选择移动方式');
        if (a.type === 'custom') check(named(a.text), '请填写手动操作');
        const key = { route: 'routeId', interact: 'objectId', passage: 'passageId', portal: 'portalId' }[
          a.type
        ];
        if (key) check(pending || named(a[key]), '请指定' + modes[a.type] + '的目标');
        flags(a, 'reverse');
      }
      if (r.playerId) check(m.players.get(r.playerId)?.levelId === r.levelId, '玩家模型不在本关');
      L.journeyValid?.(r, m);
    }
  });
  hook(L, 'cascade', (d, removed) => {
    for (const r of d.players) if (removed.floors?.has(r.floorId)) removed.players.add(r.id);
  });
  // Keep the remaining instructions for repair. A disconnected target must never become an unfiltered rule.
  hook(L, 'detachExtra', (d, removed) => {
    for (const m of d.players) {
      if (removed.objects?.has(m.objectId)) delete m.objectId;
      if (removed.objects?.has(m.areaId)) delete m.areaId;
      if (removed.items?.has(m.capsuleId)) delete m.capsuleId;
      if (m.known) m.known = m.known.filter((id) => !removed.objects?.has(id));
      if (m.inventory) m.inventory = m.inventory.filter((v) => !removed.items?.has(v.itemId));
      for (const mode of m.modes) if (removed.items?.has(mode.actionId)) delete mode.actionId;
    }
    for (const k of ['triggers', 'journeys'])
      for (const r of d[k]) {
        if (removed[k]?.has(r.id)) continue;
        if (k === 'journeys' && removed.players?.has(r.playerId)) delete r.playerId;
        const detach = (type, key) => {
          if (!removed[type]?.has(key)) return key;
          r.enabled = false;
          (r.missing ??= []).push(
            (L.records[type]?.label || { items: '胶囊', objects: '对象', floors: '空间层' }[type] || type) +
              ' · ' +
              key
          );
          return '';
        };
        detach.optional = (type, key) => (removed[type]?.has(key) ? '' : key);
        L.records[k].rewrite(r, detach);
      }
  });
  hook(L, 'reconcile', (s) => {
    const d = s.levelDesign,
      refs = L.byId(d.objects);
    for (const m of d.players) {
      const start = refs.get(m.objectId);
      if (start && L.placed(start)) m.floorId = start.floorId;
      if (m.areaId && refs.get(m.areaId)?.floorId !== m.floorId) delete m.areaId;
    }
  });
  hook(L, 'afterRouteChange', (d, r) => {
    for (const a of d.triggers)
      if (a.event.routeId === r.id && a.event.pointId && !r.points.some((p) => p.id === a.event.pointId)) {
        a.enabled = false;
        a.missing = ['路线点 · ' + a.event.pointId];
      }
  });
  hook(L, 'scopeExtra', ({ a, scope, ids, pick, included }) => {
    if (['selection', 'areas', 'layers'].includes(scope))
      for (const t of a.triggers) if (included.has(t.event.objectId)) pick('triggers', t.id);
    if (scope === 'triggers') {
      const wanted = new Set(ids),
        signals = new Set();
      let changed = true;
      while (changed) {
        changed = false;
        for (const t of a.triggers) {
          if (!wanted.has(t.id) && !(t.event.type === 'custom' && signals.has(t.event.key))) continue;
          if (!wanted.has(t.id)) {
            wanted.add(t.id);
            changed = true;
          }
          pick('triggers', t.id);
          for (const a of t.responses)
            if (a.type === 'emit' && !signals.has(a.key)) {
              signals.add(a.key);
              changed = true;
            }
        }
      }
    }
  });
  hook(L, 'promptRow', (stub, row, k) => {
    if (k === 'triggers')
      Object.assign(stub, {
        event: row.event,
        condition: row.condition,
        responses: row.responses,
        once: row.once
      });
    if (k === 'players')
      for (const key of ['modes', 'resources', 'states', 'inventory', 'reach', 'sight'])
        if (row[key]) stub[key] = row[key];
    if (k === 'journeys')
      Object.assign(stub, { playerId: row.playerId, steps: row.steps.map(({ notes, ...v }) => v) });
  });
  Object.assign(L, {
    events,
    conditions,
    comparisons,
    responses,
    targets,
    targetTypes,
    steps: modes,
    objectOps,
    visitRule,
    visitCondition,
    inLevel,
    keyOK,
    scalar,
    table
  });
});

(() => {
  const L = window.LD;
  const target = (ref) => ({ kind: 'object', ref });
  const item = { op: 'item', itemId: 'chest', cmp: 'gte', value: 1 };
  const signal = { type: 'custom', key: '警报' };
  const warning = [
    { type: 'state', key: '警报', value: true },
    { type: 'delay', seconds: 2 },
    { type: 'close', target: target('door-a') }
  ];
  const diver = {
    name: '打捞员',
    w: 0.8,
    h: 0.8,
    shape: 'circle',
    sight: 15,
    arc: 135,
    reach: 2.5,
    hearing: 9,
    remember: true,
    screenW: 32,
    screenH: 22,
    modes: [
      { id: 'swim', name: '巡游', speed: 3 },
      { id: 'rush', name: '加速', speed: 5 }
    ],
    states: { 警报: false },
    attributes: { 负重: 0 },
    resources: [{ key: '氧气', amount: 120, rate: 1 }]
  };
  const route = () => {
    const move = (x, y) => ({ type: 'move', x, y, floorId: 'hold' });
    return [
      move(17, 23.75),
      move(22, 23.75),
      move(22, 17.6),
      move(39.8, 16.75),
      move(43, 16.75),
      move(50, 18),
      { type: 'interact', objectId: 'secret' },
      { type: 'wait', seconds: 2.5 },
      move(43, 16.75),
      move(39.7, 16.75),
      move(39.7, 30.75),
      move(43, 30.75),
      move(55, 30.75),
      move(60, 26),
      { type: 'interact', objectId: 'exit-a' }
    ].map((a, i) => ({ ...a, id: 's' + i }));
  };
  L.hook(L, 'sampleExtra', (d) => {
    d.objects.find((o) => o.id === 'exit-a').areaId = 'engine';
    d.portals[0].areaId = 'engine';
    const rule = (id, name, event, responses, condition, node) => ({
      id,
      name,
      event,
      responses,
      levelId: 'wreck',
      once: true,
      enabled: true,
      ...(condition ? { condition } : {}),
      node
    });
    d.triggers.push(
      rule(
        'salvage',
        '打捞驾驶室遗物',
        { type: 'interact', objectId: 'secret', label: '拾取遗物', duration: 1 },
        [
          { type: 'give', itemId: 'chest', count: 1 },
          { type: 'hide', target: target('secret') },
          { type: 'goal', key: '取得遗物' },
          { type: 'emit', key: '警报' }
        ],
        { op: 'not', args: [{ ...item }] },
        [0, 0]
      ),
      rule('alarm', '警报封舱', { ...signal }, structuredClone(warning), { ...item }, [18, 0]),
      rule(
        'leave',
        '备用通道撤离',
        { type: 'interact', objectId: 'exit-a', label: '从备用通道撤离' },
        [{ type: 'escape' }],
        { op: 'all', args: [{ ...item }, { op: 'resource', key: '氧气', cmp: 'gt', value: 0 }] },
        [0, 10]
      ),
      rule(
        'air',
        '补充氧气',
        { type: 'interact', objectId: 'bottle-a', label: '补充氧气', duration: 1 },
        [
          { type: 'resource', key: '氧气', mode: 'add', value: 30 },
          { type: 'remove', target: target('bottle-a') }
        ],
        null,
        [0, 20]
      )
    );
    const model = {
      ...structuredClone(diver),
      id: 'salvager',
      levelId: 'wreck',
      floorId: 'hold',
      x: 8,
      y: 24,
      areaId: 'entrance',
      objectId: 'diver-a',
      capsuleId: 'diver',
      known: ['secret', 'exit-a']
    };
    d.players.push(model, {
      ...structuredClone(model),
      id: 'scout',
      name: '轻装侦察员',
      sight: 18,
      w: 0.6,
      h: 0.6,
      resources: [{ key: '氧气', amount: 60, rate: 1.2 }],
      modes: [
        { id: 'swim', name: '巡游', speed: 4 },
        { id: 'rush', name: '加速', speed: 6 }
      ]
    });
    d.journeys.push({
      id: 'recover',
      name: '驾驶室取物与撤离',
      levelId: 'wreck',
      playerId: model.id,
      steps: route()
    });
  });
  const base = { type: 'kapsule-workspace', version: 1, workspace: 'level' };
  L.specialExamples.events = () => ({
    minimal: {
      ...base,
      source: 'event-pier',
      levels: [{ id: 'dock', name: '码头' }],
      floors: [{ id: 'top', name: '栈桥', levelId: 'dock' }],
      items: [{ id: 'box', title: '零件箱' }],
      objects: [{ id: 'box-a', kind: 'instance', capsuleId: 'box', x: 5, y: 1 }],
      triggers: [
        {
          id: 'pickup',
          levelId: 'dock',
          name: '收取零件',
          once: true,
          event: { type: 'interact', objectId: 'box-a', label: '拿零件' },
          responses: [{ type: 'give', itemId: 'box', count: 1 }, { type: 'escape' }]
        }
      ],
      players: [
        {
          id: 'diver',
          levelId: 'dock',
          floorId: 'top',
          name: '见习打捞员',
          x: 1,
          y: 1,
          modes: [{ id: 'swim', name: '游动', speed: 2 }]
        }
      ],
      journeys: [
        {
          id: 'run',
          name: '取零件',
          levelId: 'dock',
          playerId: 'diver',
          steps: [
            { id: 'a', type: 'move', x: 5, y: 1 },
            { id: 'b', type: 'interact', objectId: 'box-a' }
          ]
        }
      ]
    },
    delta: {
      ...base,
      source: 'kapsule-wreck',
      mode: 'delta',
      triggers: [
        {
          id: 'alarm',
          responses: structuredClone(warning).map((a) => (a.type === 'delay' ? { ...a, seconds: 4 } : a))
        }
      ],
      players: [{ id: 'scout', reach: 3 }],
      journeys: [{ id: 'recover', steps: route().map((a) => (a.type === 'wait' ? { ...a, seconds: 4.5 } : a)) }]
    }
  });
  L.aiRules +=
    ' triggers 用 id、name、levelId、event、condition、responses 组成。event.type 可用 ' +
    Object.keys(L.events).join('、') +
    '。condition.op 可用 ' +
    Object.keys(L.conditions).join('、') +
    '，组合条件嵌套 args。响应 type 可用 ' +
    Object.keys(L.responses).join('、') +
    '，target.kind 可用 ' +
    Object.keys(L.targets).join('、') +
    '，默认 object，ref 指向具体实例。玩家 players 含起点 floorId、x、y、移动 modes、初始资源 resources。玩家方案 journeys 用 playerId 和 steps，步骤给独立 id，type 取 ' +
    Object.keys(L.steps).join('、') +
    '。不要写入临时走查状态。';
})();

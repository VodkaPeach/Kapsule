'use strict';
window.PG.module(function progressionWalkDesign() {
  const P = window.PG,
    { check, valid } = P;
  const outcomes = { success: '成功撤离', death: '死亡', abandon: '主动放弃' };
  const policies = {
    first: '首次取得',
    each: '每次取得',
    run: '每局首次取得',
    condition: '满足条件可再次领取'
  };
  const openings = {
    balance: '资源余额',
    holding: '装备数量',
    ability: '携带能力',
    grantItem: '成长项等级',
    xp: '累计经验',
    rank: '体系等级',
    discount: '折扣后支付比例',
    ...P.keys,
    playerLevel: '玩家等级',
    experience: '玩家经验'
  };
  const operations = {
    take: '取得成长项',
    sync: '检查自动取得',
    gainXp: '增加经验',
    advance: '直接升级',
    switch: '切换模拟对象',
    start: '开始新局',
    end: '结束本局',
    respec: '洗点',
    swap: '改选路线',
    reset: '周期重置',
    ...openings,
    remove: '移除成长项',
    event: '局内事件'
  };
  const settlementTargets = {
    all: '全部',
    graph: '成长图',
    item: '成长项',
    track: '等级体系',
    balance: '资源',
    holding: '装备',
    ability: '能力',
    effect: '成长效果'
  };
  const sources = { brought: '出发带入', earned: '局内获得', spent: '局内消耗' };
  const settlementModes = {
    keep: '全部保留',
    drop: '全部清除',
    ratio: '按比例保留',
    fixed: '保留固定数量',
    convert: '按数量转换为资源',
    effect: '执行一次指定效果'
  };
  const scopes = {
    level: '退回一级',
    item: '整项',
    branch: '该项及下游分支',
    graph: '整张成长图',
    actor: '指定角色',
    object: '指定装备',
    all: '全部进度'
  };
  const gates = { free: '免费', deny: '禁止', fee: '支付费用', require: '满足前置条件' };
  const depend = { block: '阻止并列出依赖', cascade: '连带退回', keep: '保留后续项' };
  const refunds = { full: '全额退还', ratio: '按比例退还', fixed: '固定数额', none: '不退款' };
  const retain = ['', 'permanent', 'settle', 'outcome', 'run'];
  const walkKinds = [];
  function register(k, label, make = () => ({}), owner) {
    P.register(k, label, make, owner);
    walkKinds.push(k);
    P.optionalFields[k] = ['pending'];
  }
  register('growthSubjects', '模拟对象', () => ({ kind: 'actor', capsuleId: '' }));
  register('growthProfiles', '走查起点', () => ({ actorId: '', objectId: '', startRun: false, members: [] }));
  register('growthSeeds', '初始配置', () => ({ scope: 'base', amount: 1 }), ['profileId', 'growthProfiles']);
  register('growthOutcomes', '自定义结局');
  register('growthRetentions', '资源保留规则', () => ({ kind: 'balance', retention: 'outcome' }));
  register('growthSettlements', '结算规则', () => ({
    outcome: 'success',
    source: 'earned',
    target: 'all',
    mode: 'keep',
    amount: 100
  }));
  register('growthRespecs', '洗点规则', () => ({
    gate: 'free',
    depend: 'block',
    refund: 'full',
    amount: 100,
    fee: 0
  }));
  register('growthRefunds', '分资源退款', () => ({ refund: 'ratio', amount: 100 }), [
    'respecId',
    'growthRespecs'
  ]);
  register('growthResets', '周期重置', () => ({ scope: 'all', keepIds: [], amount: 0 }));
  register('growthPlans', '走查方案', () => ({ profileId: '' }));
  register('growthSteps', '走查步骤', () => ({ amount: 1 }), ['planId', 'growthPlans']);
  register('growthRuns', '走查记录');
  register('growthCases', '成长验证用例', () => ({
    graphId: '',
    category: '',
    planId: '',
    runId: '',
    profileIds: []
  }));
  register('growthChecks', '成长预期', () => ({ step: -1, compare: 'eq', value: 1 }), [
    'caseId',
    'growthCases'
  ]);
  register('growthReviews', '成长检查处理记录', () => ({ status: 'confirmed', notes: '' }));
  const targets = {
    take: 'growthPaths',
    grantItem: 'growthItems',
    remove: 'growthItems',
    discount: 'growthItems',
    xp: 'growthTracks',
    rank: 'growthTracks',
    gainXp: 'growthTracks',
    advance: 'growthTracks',
    switch: 'growthSubjects',
    reset: 'growthResets',
    swap: 'growthItems',
    item: 'growthItems',
    track: 'growthTracks',
    effect: 'growthEffects',
    graph: 'growthGraphs',
    level: 'growthItems',
    branch: 'growthItems',
    actor: 'growthSubjects',
    object: 'growthSubjects'
  };
  function walkTarget(k, r) {
    let type;
    if (['growthSubjects', 'growthRetentions', 'growthRefunds'].includes(k))
      return k !== 'growthSubjects' || r.capsuleId || r.pending ? ['capsuleId', 'items'] : null;
    if (k === 'growthRespecs' && r.gate === 'fee') return ['capsuleId', 'items'];
    if (k === 'growthChecks') {
      const target = {
        obtained: 'growthItems',
        level: 'growthItems',
        route: 'growthItems',
        path: 'growthPaths',
        limit: 'growthLimits',
        rewards: 'growthEffects',
        rank: 'growthTracks',
        xp: 'growthTracks',
        trackRewards: 'growthTracks'
      };
      if (Object.hasOwn(target, r.kind)) return ['targetId', target[r.kind]];
      if (['balance', 'holding', 'ability'].includes(r.kind)) return ['capsuleId', 'items'];
    }
    if (k === 'growthSettlements') type = r.target;
    if (k === 'growthResets') type = r.scope;
    if (k === 'growthSeeds' || k === 'growthSteps') type = r.kind === 'respec' ? r.scope || 'level' : r.kind;
    if (['balance', 'holding', 'ability'].includes(type)) return ['capsuleId', 'items'];
    if (Object.hasOwn(targets, type)) return ['targetId', targets[type]];
  }
  const original = P.otherTarget,
    translate = P.translateExtra;
  P.otherTarget = (k, r) => (walkKinds.includes(k) ? walkTarget(k, r) : original(k, r));
  const secondary = {
    growthProfiles: { actorId: 'growthSubjects', objectId: 'growthSubjects', members: 'growthSubjects' },
    growthSeeds: { subjectId: 'growthSubjects' },
    growthSteps: {
      subjectId: 'growthSubjects',
      ruleId: 'growthRespecs',
      pathId: 'growthPaths',
      profileId: 'growthProfiles',
      outcome: 'growthOutcomes'
    },
    growthSettlements: { outcome: 'growthOutcomes', effectId: 'growthEffects' },
    growthRespecs: { requirePathId: 'growthPaths' },
    growthResets: {
      keepIds: 'growthItems',
      requirePathId: 'growthPaths',
      effectId: 'growthEffects',
      convertId: 'growthEffects'
    },
    growthCases: {
      graphId: 'growthGraphs',
      planId: 'growthPlans',
      runId: 'growthRuns',
      profileIds: 'growthProfiles'
    },
    growthChecks: { outcome: 'growthOutcomes', pathId: 'growthPaths' },
    growthPlans: { profileId: 'growthProfiles' },
    growthEffects: { requirePathId: 'growthPaths' }
  };
  for (const [k, refs] of Object.entries(secondary))
    P.optionalFields[k].push(
      ...Object.keys(refs).filter((f) => !['members', 'keepIds', 'outcome'].includes(f))
    );
  for (const k of ['growthSteps', 'growthSeeds'])
    P.optionalFields[k].push(
      'amount',
      'key',
      'value',
      'operation',
      'capsuleId',
      'targetId',
      'scope',
      'retention'
    );
  P.optionalFields.growthChecks.push(
    'pendingPath',
    'targetId',
    'capsuleId',
    'key',
    'outcome',
    'level',
    'high'
  );
  P.optionalFields.growthItems.push('required');
  P.optionalFields.growthGraphs = ['retention'];
  P.optionalFields.growthEffects.push('policy', 'retention', 'pendingGate');
  for (const k of ['growthResets', 'growthSettlements', 'growthRespecs'])
    P.optionalFields[k].push('targetId', 'capsuleId');
  P.translateExtra = (k, r, ref, full) => {
    translate(k, r, ref, full);
    for (const [field, kind] of Object.entries(secondary[k] || {})) {
      if (!r[field] || (field === 'outcome' && Object.hasOwn(outcomes, r[field]))) continue;
      r[field] = Array.isArray(r[field]) ? r[field].map((key) => ref(kind, key)) : ref(kind, r[field]);
    }
    if (k === 'growthRuns' && Array.isArray(r.bindings))
      for (const b of r.bindings) {
        if (!b.id) continue;
        try {
          b.id = ref(b.kind, b.id) || '';
        } catch {
          b.id = '';
        }
      }
  };
  P.indexers.push((a) => {
    a.checks = P.group(a.d.growthChecks, 'caseId');
    a.seeds = P.group(a.d.growthSeeds, 'profileId');
    a.steps = P.group(a.d.growthSteps, 'planId');
    a.refunds = P.group(a.d.growthRefunds, 'respecId');
    a.outcome = (id) => (Object.hasOwn(outcomes, id) ? outcomes[id] : a.growthOutcomes.get(id)?.name);
    a.subjectName = (id) =>
      a.growthSubjects.get(id)?.name ||
      { '@actor': '默认角色', '@object': '默认装备', '@global': '全局共享' }[id] ||
      '未知对象';
  });
  const percent = (v) => Number.isFinite(v) && v >= 0 && v <= 100;
  function checkAction(a, r, seed = false) {
    check(Object.hasOwn(seed ? openings : operations, r.kind), '未识别的走查操作');
    if (seed)
      check(
        ['base', 'run', 'carry'].includes(r.scope) &&
          (r.scope !== 'carry' || ['balance', 'holding', 'ability'].includes(r.kind)),
        '初始配置阶段无效'
      );
    if (r.kind in P.keys || r.kind === 'event') check(valid(r.key), '请填写状态或事件名称');
    if (P.booleans.includes(r.kind) || r.kind === 'ability')
      check(typeof r.value === 'boolean', '请明确状态是否满足');
    if (r.kind === 'enum') check(valid(r.value), '请填写枚举值');
    if (
      [
        'attribute',
        'number',
        'balance',
        'holding',
        'counter',
        'experience',
        'playerLevel',
        'grantItem',
        'xp',
        'rank',
        'gainXp',
        'advance',
        'discount'
      ].includes(r.kind)
    ) {
      check(
        Number.isFinite(r.amount) && (['attribute', 'number'].includes(r.kind) || r.amount >= 0),
        '初始数值或操作数量无效'
      );
      if (['grantItem', 'rank', 'playerLevel', 'advance'].includes(r.kind))
        check(Number.isSafeInteger(r.amount), '等级须为整数');
      if (r.kind === 'discount') check(percent(r.amount), '折扣后支付比例须为 0 到 100');
    }
    if (r.operation) check(['set', 'add', 'sub'].includes(r.operation), '增减方式无效');
    if (r.kind === 'respec') check(Object.hasOwn(scopes, r.scope || 'level'), '洗点范围无效');
    if (r.kind === 'swap') check(valid(r.pathId), '请指定改选途径');
    if (r.kind === 'end') check(!!a.outcome(r.outcome), '请指定有效的结局');
    if (r.subjectId && !r.pending) {
      const target = r.kind === 'grantItem' ? a.growthItems.get(r.targetId) : a.growthTracks.get(r.targetId);
      const owner = r.kind === 'grantItem' && target ? P.config(a, target).owner : target?.owner;
      check(a.growthSubjects.get(r.subjectId)?.kind === owner, '初始进度的归属与模拟对象不匹配');
    }
  }
  function walkRefs(k, r) {
    const list = [];
    for (const [field, kind] of Object.entries(secondary[k] || {})) {
      const value = r[field];
      if (!value || (field === 'outcome' && Object.hasOwn(outcomes, value))) continue;
      for (const key of Array.isArray(value) ? value : [value]) list.push({ field, kind, key });
    }
    return list;
  }
  function walkReferences(a, k, id) {
    const rows = [];
    for (const key of Object.keys(secondary))
      for (const r of a.d[key])
        if (walkRefs(key, r).some((t) => t.kind === k && t.key === id)) rows.push({ k: key, r });
    return rows;
  }
  function walkRemoval(a, removed) {
    const all = P.dependents(a.d, { ...removed }),
      pending = [],
      blockers = [];
    for (const k of [...walkKinds, 'growthEffects'])
      for (const r of a.d[k]) {
        if (all[k]?.has(r.id)) continue;
        const t = walkTarget(k, r);
        if (t && all[t[1]]?.has(r[t[0]])) {
          const [key, kind] = t;
          pending.push({ k, r, key, kind });
        }
        for (const { key, kind, field } of walkRefs(k, r))
          if (all[kind]?.has(key)) {
            if (k === 'growthChecks' && field === 'pathId') {
              pending.push({ k, r, key: field, kind, pendingField: 'pendingPath' });
              continue;
            }
            const owner = P.owners[k],
              label = r.name || (owner && a.caption(owner[1], r[owner[0]])) || '';
            blockers.push(
              [P.labels[k], label, '仍引用', P.labels[kind], a.caption(kind, key)].filter(Boolean).join(' · ')
            );
          }
      }
    return { pending, blockers, warning: blockers.length ? '请先调整引用。' + blockers.join('，') : '' };
  }
  function validateWalk(s, a) {
    const d = a.d;
    for (const k of [...walkKinds, 'growthEffects', 'growthGraphs'])
      for (const r of d[k]) {
        if (
          [
            'growthSubjects',
            'growthProfiles',
            'growthOutcomes',
            'growthRespecs',
            'growthResets',
            'growthPlans',
            'growthRuns',
            'growthCases'
          ].includes(k)
        )
          check(valid(r.name), P.labels[k] + '需要名称');
        if (r.retention !== undefined) check(retain.includes(r.retention), '保留方式无效');
        for (const ref of walkRefs(k, r))
          check(
            a[ref.kind].has(ref.key),
            (r.name || P.labels[k]) + ' 引用了缺失的' + P.labels[ref.kind] + '，请先修改引用'
          );
        if (r.requirePathId) check(!a.growthPaths.get(r.requirePathId)?.at, '条件请引用常规途径');
      }
    for (const r of d.growthSubjects)
      check(
        ['actor', 'object'].includes(r.kind) && !['@global', '@actor', '@object'].includes(r.id),
        '请选择角色或装备'
      );
    for (const r of d.growthOutcomes) check(!Object.hasOwn(outcomes, r.id), '结局标识与内置结局重复');
    for (const r of d.growthProfiles) {
      check(
        typeof r.startRun === 'boolean' &&
          Array.isArray(r.members) &&
          r.members.length === new Set(r.members).size,
        '出发成员无效'
      );
      for (const kind of ['actor', 'object'])
        if (r[kind + 'Id'])
          check(a.growthSubjects.get(r[kind + 'Id'])?.kind === kind, '起点的角色或装备无效');
    }
    for (const r of d.growthSeeds) checkAction(a, r, true);
    for (const r of d.growthSteps) checkAction(a, r);
    const unique = new Set();
    function distinct(...fields) {
      const token = JSON.stringify(fields);
      check(!unique.has(token), '同一对象和范围只能配置一条规则');
      unique.add(token);
    }
    for (const r of d.growthEffects) {
      check(!r.policy || Object.hasOwn(policies, r.policy), '奖励领取方式无效');
      if (r.pendingGate)
        check(
          !r.requirePathId &&
            valid(r.pendingGate.source) &&
            valid(r.pendingGate.key) &&
            valid(r.pendingGate.name),
          '再次领取条件的待解析引用无效'
        );
      if (r.policy === 'condition') check(valid(r.requirePathId) || r.pendingGate, '再次领取需要指定条件');
    }
    for (const r of d.growthRetentions) {
      check(['balance', 'holding', 'ability'].includes(r.kind) && !!r.retention, '请指定保留对象与方式');
      if (!r.pending) distinct('retention', r.kind, r.capsuleId);
    }
    for (const r of d.growthSettlements) {
      check(
        a.outcome(r.outcome) &&
          Object.hasOwn(sources, r.source) &&
          Object.hasOwn(settlementTargets, r.target) &&
          Object.hasOwn(settlementModes, r.mode),
        '结局、结算来源、对象或保留方式无效'
      );
      check(
        Number.isFinite(r.amount) && r.amount >= 0 && (r.mode !== 'ratio' || percent(r.amount)),
        '请核对结算数量与比例'
      );
      if (!r.pending) distinct('settle', r.outcome, r.source, r.target, r.targetId || r.capsuleId || '');
      if (r.mode === 'convert')
        check(a.growthEffects.get(r.effectId)?.kind === 'resource', '转换需要指定资源奖励');
      if (r.mode === 'effect') check(valid(r.effectId), '请指定结算效果');
    }
    for (const r of d.growthRespecs) {
      check(
        Object.hasOwn(gates, r.gate) &&
          Object.hasOwn(depend, r.depend) &&
          Number.isFinite(r.fee) &&
          r.fee >= 0,
        '洗点条件或费用无效'
      );
      if (r.gate === 'require') check(valid(r.requirePathId), '洗点需要指定条件');
    }
    for (const r of [...d.growthRespecs, ...d.growthRefunds]) {
      check(
        Object.hasOwn(refunds, r.refund) &&
          Number.isFinite(r.amount) &&
          r.amount >= 0 &&
          (r.refund !== 'ratio' || percent(r.amount)),
        '请核对退款规则和比例'
      );
      if (r.respecId && !r.pending) distinct('refund', r.respecId, r.capsuleId);
    }
    for (const r of d.growthResets) {
      check(
        Object.hasOwn(scopes, r.scope) &&
          Array.isArray(r.keepIds) &&
          Number.isFinite(r.amount) &&
          r.amount >= 0,
        '重置范围、保留清单或转换比例无效'
      );
      if (r.convertId)
        check(a.growthEffects.get(r.convertId)?.kind === 'resource', '进度转换需要指定资源奖励');
    }
    for (const r of d.growthRuns) P.validateRun(r);
  }
  P.validators.push(validateWalk);
  Object.assign(P, {
    outcomes,
    policies,
    openings,
    operations,
    settlementTargets,
    sources,
    settlementModes,
    scopes,
    gates,
    depend,
    refunds,
    walkKinds,
    walkTarget,
    walkRefs,
    walkReferences,
    walkRemoval,
    checkAction
  });
});

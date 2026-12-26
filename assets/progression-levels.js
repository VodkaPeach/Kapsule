'use strict';
window.PG.module(function progressionLevels() {
  const P = window.PG,
    { check, valid } = P;
  const upgrades = { once: '一次性取得', finite: '有限等级', unlimited: '无限等级', repeat: '重复取得' };
  const holders = { global: '全局共享', actor: '指定角色', object: '指定对象' };
  const overflows = { stop: '停止积累', store: '继续储存', convert: '转换为奖励' };
  const categories = { paths: '取得途径', conditions: '前置条件', costs: '资源成本', effects: '成长效果' };
  const configKeys = ['upgrade', 'maxLevel', 'owner', 'retention', 'stack'];
  const configDefaults = () => ({
    upgrade: 'once',
    maxLevel: 10,
    owner: 'global',
    retention: '',
    stack: 'replace'
  });
  const bindings = ['growthCosts', 'growthEffects', 'growthTracks', 'growthRewards'];
  const safe = (n) => Number.isSafeInteger(n) && n >= 0;
  const own = (m, k) => (Object.hasOwn(m || {}, k) ? m[k] : undefined);
  P.register('growthTracks', '等级体系', () => ({
    owner: 'global',
    start: 1,
    max: 10,
    mode: 'experience',
    xpName: '经验',
    curveId: '',
    amount: 100,
    continuous: true,
    overflow: 'stop',
    rate: 1,
    overflowId: '',
    retention: ''
  }));
  P.register('growthRewards', '升级奖励', () => ({ at: 0, amount: 1, curveId: '' }), [
    'trackId',
    'growthTracks'
  ]);
  P.register('growthShared', '共享成长规则', configDefaults);
  P.register('growthTiers', '成长等级', () => ({ breakpoint: false, custom: [], notes: '' }), [
    'itemId',
    'growthItems'
  ]);
  P.conditions.rank = '体系等级';
  Object.assign(P.effects, { experience: '获得经验', advance: '提升体系等级' });
  const other = P.otherTarget;
  P.otherTarget = (k, r) => {
    if (
      (k === 'growthConditions' && r.kind === 'rank') ||
      (k === 'growthEffects' && ['experience', 'advance'].includes(r.kind))
    )
      return ['targetId', 'growthTracks'];
    if (k === 'growthRewards') return ['capsuleId', 'items'];
    if (k === 'growthTracks' && (r.overflowId || r.pending)) return ['overflowId', 'items'];
    return other(k, r);
  };
  const trans = P.translateExtra,
    exp = P.exportExtra;
  P.translateExtra = (k, r, ref, full) => {
    trans(k, r, ref, full);
    if (k === 'growthItems' && r.ruleId) r.ruleId = ref('growthShared', r.ruleId);
    if (bindings.includes(k) && r.curveId) r.curveId = ref('growthCurves', r.curveId);
  };
  P.exportExtra = (a, scope, ids, opt, s, out) => {
    exp(a, scope, ids, opt, s, out);
    if (scope === 'all') return;
    const rules = new Set(out.growthItems.map((n) => n.ruleId));
    const tracks = new Set(
      [
        ...out.growthConditions.filter((c) => c.kind === 'rank'),
        ...out.growthEffects.filter((r) => ['experience', 'advance'].includes(r.kind))
      ].map((r) => r.targetId)
    );
    out.growthShared = a.growthShared.filter((r) => rules.has(r.id));
    out.growthTracks = a.growthTracks.filter((r) => tracks.has(r.id));
    out.growthRewards = a.growthRewards.filter((r) => tracks.has(r.trackId));
    const curves = new Set(bindings.flatMap((k) => out[k].map((r) => r.curveId)));
    out.growthCurves = a.growthCurves.filter((r) => curves.has(r.id));
  };
  P.optionalFields.growthItems.push('ruleId', ...configKeys.filter((k) => k !== 'retention'));
  P.optionalFields.growthTracks = ['pending'];
  P.optionalFields.growthRewards = ['pending'];
  P.optionalFields.growthCurves = ['markers', 'formula', 'values', 'points', 'segments', 'min', 'max'];
  for (const k of bindings) (P.optionalFields[k] ??= []).push('curveId', 'parameters', 'overrides', 'unit');
  P.indexers.push((a) => {
    const d = a.d;
    a.rawPaths = a.paths;
    a.rawCosts = a.costs;
    a.rawConditions = a.conditions;
    a.rawEffects = a.effects;
    a.paths = P.group(
      d.growthPaths.filter((r) => r.purpose !== 'active' && !r.at),
      'itemId'
    );
    a.conditions = P.group(
      d.growthConditions.filter((r) => !r.at),
      'pathId'
    );
    a.costs = P.group(
      d.growthCosts.filter((r) => !r.at),
      'pathId'
    );
    a.effects = P.group(
      d.growthEffects.filter((r) => !r.at),
      'itemId'
    );
    a.roots = P.group(
      d.growthConditions.filter((r) => !r.at && !r.parentId),
      'pathId'
    );
    a.rewards = P.group(d.growthRewards, 'trackId');
    a.tiers = P.group(d.growthTiers, 'itemId');
    a.tier = (id, level) => a.tiers(id).find((r) => r.level === level);
    const curves = new Map();
    for (const k of bindings)
      for (const r of d[k])
        if (r.curveId) {
          if (!curves.has(r.curveId)) curves.set(r.curveId, []);
          curves.get(r.curveId).push({ k, r, item: a.owner(k, r) });
        }
    a.curveUsers = (id) => curves.get(id) || [];
    a.ruleUsers = P.group(d.growthItems, 'ruleId');
  });
  function config(a, n) {
    const c = { ...configDefaults(), ...a.growthShared.get(n.ruleId) };
    for (const key of configKeys) if (Object.hasOwn(n, key)) c[key] = n[key];
    return c;
  }
  function ceiling(c) {
    return c.upgrade === 'once' ? 1 : c.upgrade === 'finite' ? c.maxLevel : Infinity;
  }
  function validateConfig(c) {
    check(Object.hasOwn(holders, c.owner) && Object.hasOwn(upgrades, c.upgrade), '进度归属或升级模式无效');
    check(['', 'run', 'permanent', 'settle', 'outcome'].includes(c.retention), '保留规则无效');
    check(safe(c.maxLevel) && c.maxLevel > 0, '等级上限须为正整数');
    check(['replace', 'accumulate'].includes(c.stack), '已取得等级的叠加方式无效');
  }
  P.validators.push((s, a) => {
    const d = a.d;
    for (const rule of d.growthShared) {
      check(valid(rule.name), '请填写共享规则名称');
      validateConfig(rule);
    }
    for (const n of d.growthItems) {
      if (n.ruleId) check(a.growthShared.has(n.ruleId), n.name + ' 缺少共享规则');
      validateConfig(config(a, n));
      const seen = new Set();
      for (const t of a.tiers(n.id)) {
        check(safe(t.level) && t.level > 0 && !seen.has(t.level), '成长等级应大于零且不能重复');
        check(
          Array.isArray(t.custom) &&
            t.custom.every((k) => Object.hasOwn(categories, k)) &&
            typeof t.breakpoint === 'boolean',
          '等级覆盖无效'
        );
        if (t.custom.includes('paths'))
          check(
            a.rawPaths(n.id).some((p) => p.at === t.level),
            '单独配置的等级至少保留一条途径'
          );
        seen.add(t.level);
      }
    }
    for (const [key, k] of Object.entries({
      paths: 'growthPaths',
      conditions: 'growthConditions',
      costs: 'growthCosts',
      effects: 'growthEffects'
    })) {
      for (const r of d[k])
        if (Object.hasOwn(r, 'at')) {
          check(safe(r.at) && r.at > 0 && r.purpose !== 'active', '指定等级无效或持续条件不支持逐级配置');
          const n = a.owner(k, r),
            tier = a.tier(n.id, r.at);
          check(
            tier &&
              (tier.custom.includes(key) ||
                (['conditions', 'costs'].includes(key) && tier.custom.includes('paths'))),
            n.name + ' 的 ' + r.at + ' 级缺少覆盖设置'
          );
          if (r.pathId) {
            const path = a.growthPaths.get(r.pathId);
            check(path.purpose !== 'active' && (!path.at || path.at === r.at), '取得途径和规则的等级不同');
          }
        }
    }
    for (const k of ['growthConditions', 'growthCosts'])
      for (const r of d[k]) {
        const path = a.growthPaths.get(r.pathId);
        check(!path.at || path.at === r.at, '单独配置的途径及内容须在同一级');
      }
    for (const r of d.growthConditions) {
      if (r.kind === 'rank') check(safe(r.amount), '等级体系的前置等级无效');
      if (r.parentId)
        check((r.at || 0) === (a.growthConditions.get(r.parentId)?.at || 0), '条件组不能跨等级');
    }
    for (const r of d.growthTracks) {
      check(
        valid(r.name) &&
          valid(r.xpName) &&
          safe(r.start) &&
          safe(r.max) &&
          ['', 'run', 'permanent', 'settle', 'outcome'].includes(r.retention) &&
          (!r.max || r.max >= r.start),
        '等级体系名称、经验类型或范围无效'
      );
      check(
        Object.hasOwn(holders, r.owner) &&
          Object.hasOwn(overflows, r.overflow) &&
          ['experience', 'direct'].includes(r.mode) &&
          typeof r.continuous === 'boolean',
        '经验与溢出方式无效'
      );
      check(
        Number.isFinite(r.amount) && r.amount > 0 && Number.isFinite(r.rate) && r.rate > 0,
        '经验与转换倍率必须为正数'
      );
      if (r.overflow === 'convert') check(r.overflowId || r.pending, '请选择满级后的转换资源');
    }
    for (const r of d.growthRewards)
      check(safe(r.at) && Number.isFinite(r.amount) && r.amount > 0, '升级奖励或发放等级无效');
    for (const k of bindings)
      for (const r of d[k]) {
        if (r.curveId) check(a.growthCurves.has(r.curveId), P.labels[k] + ' 找不到所用曲线');
        if (r.unit != null) check(typeof r.unit === 'string', '单位应为文字');
        if (r.parameters)
          check(
            typeof r.parameters === 'object' &&
              !Array.isArray(r.parameters) &&
              Object.entries(r.parameters).every(
                ([key, v]) =>
                  (['base', 'step', 'rate', 'exponent'].includes(key) && Number.isFinite(v)) ||
                  (key === 'params' &&
                    v &&
                    typeof v === 'object' &&
                    !Array.isArray(v) &&
                    Object.values(v).every(Number.isFinite))
              ),
            '独立参数无效'
          );
        if (r.overrides) check(P.validOverride(r.overrides), '单级数值覆盖无效');
      }
  });
  function point(a, r, level, vars = {}, expectedUnit = '') {
    if (!r.curveId) {
      const v = own(r.overrides, level) ?? (r.kind === 'stat' ? r.value : r.amount);
      if (!Number.isFinite(v)) throw Error('缺少计算数值');
      P.unitCheck(r.unit, expectedUnit);
      return {
        raw: v,
        value: v,
        level,
        source: own(r.overrides, level) !== undefined ? '单级独立值' : '固定值',
        unit: r.unit || expectedUnit
      };
    }
    const curve = a.growthCurves.get(r.curveId);
    P.unitCheck(curve?.unit, r.unit || expectedUnit);
    P.unitCheck(r.unit, expectedUnit);
    return P.curvePoint(curve, level, r, vars);
  }
  function resolved(a, r, level, vars = {}) {
    if (!r.curveId && !r.overrides && !r.unit) return r;
    const unit = r.capsuleId ? P.resourceUnit(a.items.get(r.capsuleId)) : '';
    const value = point(a, r, level, vars, unit).value;
    if (['advance', 'raise'].includes(r.kind) && !Number.isSafeInteger(value))
      throw Error('等级增量应为整数');
    if (r.kind !== 'stat' && value < 0) throw Error('第 ' + level + ' 级的成本或奖励不能为负数');
    return {
      ...r,
      unit: r.unit || a.growthCurves.get(r.curveId)?.unit || unit,
      [r.kind === 'stat' ? 'value' : 'amount']: value
    };
  }
  function atLevel(base, id, level, opt = {}) {
    const root = base.root || base,
      t = root.tier(id, level),
      custom = new Set(t?.custom);
    const a = Object.create(root);
    a.root = root;
    a.at = level;
    a.subject = id;
    a.override = t;
    const pathOverride = custom.has('paths');
    const matchPath = (pid) =>
      root.growthPaths.get(pid)?.itemId === id && root.growthPaths.get(pid)?.purpose !== 'active';
    const resolve = (rows) => (opt.design ? rows : rows.map((r) => resolved(root, r, level, opt.variables)));
    a.paths = (key) =>
      key === id && pathOverride ? root.rawPaths(key).filter((p) => p.at === level) : root.paths(key);
    a.conditions = (pid) =>
      !matchPath(pid)
        ? root.conditions(pid)
        : pathOverride || custom.has('conditions')
          ? root.rawConditions(pid).filter((r) => r.at === level)
          : root.conditions(pid);
    a.roots = (pid) => a.conditions(pid).filter((r) => !r.parentId);
    a.costs = (pid) =>
      !matchPath(pid)
        ? root.costs(pid)
        : resolve(
            pathOverride || custom.has('costs')
              ? root.rawCosts(pid).filter((r) => r.at === level)
              : root.costs(pid)
          );
    a.effects = (key) =>
      key !== id
        ? root.effects(key)
        : resolve(
            custom.has('effects') ? root.rawEffects(id).filter((r) => r.at === level) : root.effects(id)
          );
    return a;
  }
  Object.assign(P, {
    upgrades,
    holders,
    overflows,
    categories,
    configKeys,
    config,
    ceiling,
    point,
    resolved,
    atLevel,
    bindings
  });

  // Materialize only the chosen categories. Unchecked categories keep following the baseline.
  function setTier(d, id, level, custom = [], meta = {}) {
    check(safe(level) && level >= 1, '等级必须为正整数');
    const base = P.index(d),
      old = base.tier(id, level),
      opts = new Set(custom);
    if (opts.has('paths')) {
      opts.add('conditions');
      opts.add('costs');
    }
    const before = atLevel(base, id, level, { design: true });
    const prior = new Set(old?.custom);
    const changedPaths = opts.has('paths') !== prior.has('paths');
    const source = before.paths(id);
    const oldPaths = new Set(base.rawPaths(id).map((p) => p.id));
    const remove = (k) =>
      (d[k] = d[k].filter((r) => r.at !== level || (r.itemId ? r.itemId !== id : !oldPaths.has(r.pathId))));
    const destinations = new Map();
    if (changedPaths) {
      remove('growthPaths');
      if (opts.has('paths')) {
        for (const r of source) {
          const next = { ...structuredClone(r), id: P.id(), at: level };
          d.growthPaths.push(next);
          destinations.set(r.id, next.id);
        }
      } else {
        const paths = base.paths(id);
        source.forEach((p, i) => destinations.set(p.id, paths[i]?.id));
      }
    }
    for (const [cat, k] of Object.entries({
      conditions: 'growthConditions',
      costs: 'growthCosts',
      effects: 'growthEffects'
    })) {
      const rebase = cat !== 'effects' && changedPaths;
      if (!rebase && prior.has(cat) === opts.has(cat)) continue;
      remove(k);
      if (!opts.has(cat)) continue;
      const records = cat === 'effects' ? before.effects(id) : source.flatMap((p) => before[cat](p.id));
      const ids = new Map(records.map((r) => [r.id, P.id()]));
      for (const r of records) {
        const next = { ...structuredClone(r), id: ids.get(r.id), at: level };
        if (next.parentId) next.parentId = ids.get(r.parentId);
        if (rebase) {
          next.pathId = destinations.get(r.pathId);
          if (!next.pathId) throw Error('单级途径数量不同，请同时恢复前置和成本');
        }
        d[k].push(next);
      }
    }
    d.growthTiers = d.growthTiers.filter((t) => t !== old);
    const tier = { ...(old || P.create('growthTiers', { itemId: id, level })), ...meta, custom: [...opts] };
    if (tier.breakpoint || opts.size || tier.notes) d.growthTiers.push(tier);
    return tier;
  }
  function nextExperience(a, r, target, vars) {
    const value = point(a, r, target, vars, r.xpName).value;
    if (!(value > 0)) throw Error(r.name + ' · ' + target + ' 级所需经验必须为正数');
    return value;
  }
  function startTrack(r) {
    return { level: r.start, total: 0, current: 0, claim: [], overflow: 0 };
  }
  function advance(a, r, prev, amount, opt = {}) {
    const state = structuredClone(prev || startTrack(r));
    check(Number.isFinite(amount) && amount >= 0, '经验或等级须为非负数');
    const direct = !!opt.direct || r.mode === 'direct';
    if (direct) check(safe(amount), '直接提升的等级须为整数');
    const rewards = [],
      up = [],
      cap = r.max || Infinity;
    const give = (c, level, kind) => {
      if (c.pending || !c.capsuleId) throw Error('升级奖励的资源待解析');
      const amount = point(a, c, level, opt.variables, P.resourceUnit(a.items.get(c.capsuleId))).value;
      if (amount < 0) throw Error('升级奖励不能为负数');
      rewards.push({ id: c.capsuleId, level, amount, kind });
    };
    if (!direct) {
      state.current = P.precise(state.current + amount, { precision: 12 });
      state.total = P.precise(state.total + amount, { precision: 12 });
    }
    for (let i = 0; state.level < cap; i++) {
      if (i >= 10000) throw Error('单次提升超过 10000 级，请分次检查');
      if (direct) {
        if (i >= amount) break;
      } else {
        const cost = nextExperience(a, r, state.level + 1, opt.variables);
        if (state.current < cost) break;
        state.current = P.precise(state.current - cost, { precision: 10 });
      }
      state.level++;
      up.push(state.level);
      for (const c of a.rewards(r.id)) {
        if (c.at && c.at !== state.level) continue;
        const key = JSON.stringify([c.id, state.level]);
        if (state.claim.includes(key)) continue;
        state.claim.push(key);
        give(c, state.level, 'upgrade');
      }
      if (!direct && r.continuous === false && !opt.force) break;
    }
    const extra = state.level === cap ? state.current : 0;
    if (extra > 0 && r.overflow !== 'store') {
      if (r.overflow === 'convert')
        give(
          { capsuleId: r.overflowId, amount: extra * r.rate, pending: r.pending },
          state.level,
          'overflow'
        );
      state.overflow = P.precise(state.overflow + extra, { precision: 12 });
      state.total = P.precise(state.total - extra, { precision: 12 });
      state.current = 0;
    }
    const needed =
      state.level === cap || r.mode === 'direct' ? 0 : nextExperience(a, r, state.level + 1, opt.variables);
    return { state, rewards, up, needed, extra };
  }
  function users(a, curveId, next) {
    const old = a.growthCurves.get(curveId);
    return a.curveUsers(curveId).map(({ k, r, item }) => {
      const label = item ? item.name : r.name || a.caption('growthTracks', r.trackId);
      const impact = {
        k,
        r,
        item,
        label,
        changes: [],
        protected: [],
        errors: [],
        unit: old.unit !== next.unit ? [old.unit, next.unit] : null
      };
      const expected =
        r.unit ||
        (k === 'growthTracks'
          ? r.xpName
          : k === 'growthRewards' || k === 'growthCosts'
            ? P.resourceUnit(a.items.get(r.capsuleId))
            : r.kind === 'stat'
              ? { percent: '%', multiply: '倍' }[r.statOp] || a.stats.get(r.key)?.unit
              : '');
      try {
        P.unitCheck(next.unit, expected);
      } catch (err) {
        impact.errors.push(err.message);
      }
      const cfg = item && config(a, item),
        track = k === 'growthTracks' ? r : a.growthTracks.get(r.trackId),
        cap = cfg ? ceiling(cfg) : track?.max || Infinity;
      const first = Math.min(old.start, next.start),
        last = Math.min(cap, Math.max(old.start + old.count - 1, next.start + next.count - 1));
      const levels = new Set();
      for (const c of [old, next])
        for (let level = c.start; level <= Math.min(c.start + c.count - 1, last); level++) levels.add(level);
      for (const level of levels) {
        if (level < first || (track && level <= track.start) || (r.at && level !== r.at)) continue;
        try {
          const base = P.curvePoint(old, level),
            proposed = P.curvePoint(next, level);
          const tier = item && a.tier(item.id, level);
          const replaced =
            !r.at &&
            tier &&
            ((k === 'growthCosts' && (tier.custom.includes('costs') || tier.custom.includes('paths'))) ||
              (k === 'growthEffects' && tier.custom.includes('effects')));
          const from = P.curvePoint(old, level, r),
            to = P.curvePoint(next, level, r);
          if (!replaced && from.value !== to.value)
            impact.changes.push({ level, from: from.value, to: to.value });
          else if (
            base.value !== proposed.value &&
            (replaced || own(r.overrides, level) !== undefined || r.parameters)
          )
            impact.protected.push(level);
        } catch (err) {
          impact.errors.push(err.message);
        }
      }
      return impact;
    });
  }
  Object.assign(P, { setTier, nextExperience, startTrack, advance, curveImpact: users });
});

'use strict';
window.PG.module(function progressionEffects() {
  const P = window.PG,
    { check, valid } = P;
  const statOps = {
    set: '直接设值',
    add: '固定增减',
    percent: '百分比加算',
    multiply: '独立乘算',
    lower: '下限',
    upper: '上限'
  };
  const orders = {
    normal: '固定值 → 百分比 → 独立乘算',
    bonusFirst: '百分比 → 固定值 → 独立乘算',
    fixedLast: '百分比 → 独立乘算 → 固定值'
  };
  P.register('growthStats', '属性叠加规则', () => ({
    base: 0,
    unit: '',
    capsuleId: '',
    attrKey: '',
    order: 'normal',
    precision: 6,
    display: 2,
    round: 'nearest'
  }));
  const other = P.otherTarget;
  P.otherTarget = (k, r) => {
    if (k === 'growthStats' && (r.capsuleId || r.pending)) return ['capsuleId', 'items'];
    return other(k, r);
  };
  const existing = P.exportExtra;
  P.exportExtra = (a, scope, ids, opt, s, out) => {
    existing(a, scope, ids, opt, s, out);
    if (scope === 'all') return;
    const names = new Set(
      [...out.growthEffects, ...out.growthConditions]
        .filter((r) => ['stat', 'attribute'].includes(r.kind))
        .map((r) => r.key)
    );
    out.growthStats = a.growthStats.filter((r) => names.has(r.name));
  };
  P.optionalFields.growthEffects.push('statOp', 'priority', 'stack');
  P.optionalFields.growthStats = ['pending', 'min', 'max'];
  P.indexers.push((a) => {
    a.stats = new Map(a.d.growthStats.map((s) => [s.name, s]));
  });
  P.validators.push((s, a) => {
    check(a.stats.size === a.d.growthStats.length, '同一属性只能有一套计算顺序');
    for (const r of a.d.growthStats) {
      check(
        valid(r.name) &&
          Number.isFinite(r.base) &&
          Object.hasOwn(orders, r.order) &&
          typeof r.unit === 'string' &&
          typeof r.attrKey === 'string',
        '请核对属性名、单位和计算顺序'
      );
      check(
        Number.isSafeInteger(r.display) &&
          r.display >= 0 &&
          r.display <= 12 &&
          [r.min, r.max].every((v) => v == null || Number.isFinite(v)),
        '属性显示精度或范围无效'
      );
      P.precise(r.base, r);
    }
    for (const r of a.d.growthEffects) {
      if (r.kind === 'stat') {
        check(!r.statOp || Object.hasOwn(statOps, r.statOp), '属性增益类型无效');
        check(!r.stack || ['replace', 'accumulate'].includes(r.stack), '等级增益叠加方式无效');
        check(r.priority == null || Number.isSafeInteger(r.priority), '设值优先级必须为整数');
      }
      if (['advance', 'experience'].includes(r.kind))
        check(
          Number.isFinite(r.amount) && r.amount > 0 && (r.kind !== 'advance' || Number.isInteger(r.amount)),
          '经验或直接提升数值无效'
        );
    }
  });
  function stackValue(base, mods, rule = {}) {
    let value = base;
    const lines = [{ action: '基础值', value, source: rule.source || rule.name || '基础属性' }];
    const group = P.group(
      mods.map((r) => ({ ...r, op: r.statOp || 'add' })),
      'op'
    );
    const describe = (list) =>
      list
        .map(
          (m) =>
            (m.source || m.key || '修正') +
            ' · ' +
            (m.op === 'add' && m.value >= 0 ? '+' : '') +
            m.value +
            ({ percent: '%', multiply: '倍' }[m.op] || m.unit || rule.unit || '')
        )
        .join('、');
    const log = (action, list, v) => {
      if (!Number.isFinite(v)) throw Error('属性数值无效 · ' + action);
      value = P.precise(v, { precision: 12 });
      lines.push({ action, source: describe(list), value });
    };
    for (const r of mods) {
      if (!Number.isFinite(r.value)) throw Error('数值无效 · ' + (r.source || r.key));
      P.unitCheck(r.unit, { percent: '%', multiply: '倍' }[r.statOp] || rule.unit, r.source || r.key);
    }
    const sets = group('set').sort((a, b) => (b.priority || 0) - (a.priority || 0));
    if (sets.length) {
      const candidates = sets.filter((m) => (m.priority || 0) === (sets[0].priority || 0));
      if (new Set(candidates.map((m) => m.value)).size > 1)
        return {
          lines,
          value: null,
          conflict: candidates,
          error: '同优先级的直接设值冲突 · ' + describe(candidates)
        };
      log('直接设值 · 优先级 ' + (sets[0].priority || 0), candidates, sets[0].value);
    }
    const order = { bonusFirst: ['percent', 'add', 'multiply'], fixedLast: ['percent', 'multiply', 'add'] }[
      rule.order
    ] || ['add', 'percent', 'multiply'];
    for (const key of order) {
      const list = group(key);
      if (!list.length) continue;
      const sum = list.reduce((v, r) => v + r.value, 0);
      if (key === 'add') log('固定增减', list, value + sum);
      if (key === 'percent')
        log('同类加算 × ' + P.fmt(1 + sum / 100, { display: 8 }), list, value * (1 + sum / 100));
      if (key === 'multiply') for (const r of list) log('独立乘算 × ' + r.value, [r], value * r.value);
    }
    const low = Math.max(rule.min ?? -Infinity, ...group('lower').map((r) => r.value));
    const high = Math.min(rule.max ?? Infinity, ...group('upper').map((r) => r.value));
    if (low > high) throw Error('增益的下限超过上限');
    if (Number.isFinite(low)) log('下限 ' + low, group('lower'), Math.max(value, low));
    if (Number.isFinite(high)) log('上限 ' + high, group('upper'), Math.min(value, high));
    const final = P.precise(value, rule);
    if (final !== value)
      lines.push({
        action: P.rounds[rule.round || 'nearest'],
        source: '计算精度 ' + (rule.precision ?? 6) + ' 位',
        value: final
      });
    return { value: final, lines };
  }
  function statBase(a, rule, instance = {}) {
    if (rule.pending) throw Error('基础属性胶囊待解析 · ' + rule.pending.name);
    if (!rule.capsuleId) return rule;
    const item = a.items.get(rule.capsuleId),
      key = rule.attrKey || rule.name;
    const { attrs, units, errors } = P.baseAttributes(item, instance);
    if (!Object.hasOwn(attrs, key))
      throw Error(errors.find((t) => t.startsWith(key + ' ·')) || '找不到数值属性「' + key + '」');
    P.unitCheck(units[key], rule.unit, item.title);
    return { ...rule, base: attrs[key], unit: rule.unit || units[key], source: item.title + ' · ' + key };
  }
  function liveEffects(a, n, level, facts = {}) {
    if (!(level > 0)) return [];
    const active = a.activePath(n.id);
    if (active && P.evaluatePath(a, active, facts.guardFacts || facts).state !== true) return [];
    const cfg = P.config(a, n),
      list = [];
    if (level > 10000 && cfg.stack === 'accumulate') throw Error('累计效果超过 10000 级，请缩小范围');
    const latest = P.atLevel(a, n.id, level, { variables: facts.variables }).effects(n.id);
    const sum =
      cfg.stack === 'accumulate' ||
      a.rawEffects(n.id).some((r) => r.stack === 'accumulate' && (!r.at || r.at <= level));
    if (sum && level > 10000) throw Error('累计效果超过 10000 级，请缩小范围');
    for (let l = sum ? 1 : level; l <= level; l++) {
      const effects =
        l === level ? latest : P.atLevel(a, n.id, l, { variables: facts.variables }).effects(n.id);
      for (const r of effects) {
        if (r.duration !== 'while' || (l < level && (r.stack || cfg.stack) !== 'accumulate')) continue;
        list.push({ ...r, source: n.name + ' · ' + l + ' 级', level: l });
      }
    }
    return list;
  }
  function computeStats(a, facts = {}, extra = []) {
    const effects = [...extra],
      results = new Map(),
      errors = [];
    for (const n of a.d.growthItems)
      if (facts.levels?.[n.id] > 0) {
        try {
          effects.push(...liveEffects(a, n, facts.levels[n.id], facts));
        } catch (err) {
          errors.push(n.name + ' · ' + err.message);
        }
      }
    const mods = P.group(
      effects.filter((r) => r.kind === 'stat'),
      'key'
    );
    const keys = new Set([...a.stats.keys(), ...effects.filter((r) => r.kind === 'stat').map((r) => r.key)]);
    const attributes = { ...facts.attributes };
    for (const key of keys) {
      try {
        const rule = statBase(a, a.stats.get(key) || { name: key, base: 0 });
        const base = Object.hasOwn(facts.attributes || {}, key) ? facts.attributes[key] : rule.base;
        const out = stackValue(base, mods(key), rule);
        results.set(key, { ...out, rule });
        if (out.error) errors.push(key + ' · ' + out.error);
        else attributes[key] = out.value;
      } catch (err) {
        errors.push(key + ' · ' + err.message);
      }
    }
    return { attributes, results, errors, effects };
  }
  function rewardsAt(a, n, level, claimed = [], options = {}) {
    const awards = [],
      keys = [];
    const effects = P.atLevel(a, n.id, level, { variables: options.variables }).effects(n.id);
    const cfg = P.config(a, n);
    for (const r of effects) {
      if (r.duration === 'while') continue;
      const policy = r.policy || (cfg.upgrade === 'repeat' ? 'each' : 'first');
      const key = JSON.stringify([
        options.subject || '',
        n.id,
        r.id,
        cfg.upgrade === 'repeat' ? 0 : level,
        policy === 'run' ? options.run || 0 : 0
      ]);
      if (policy !== 'each' && claimed.includes(key)) {
        if (policy !== 'condition' || !options.eligible?.(r)) continue;
      }
      awards.push(r);
      if (policy !== 'each' && !claimed.includes(key)) keys.push(key);
    }
    return { awards, keys };
  }
  Object.assign(P, { statOps, orders, statBase, liveEffects, computeStats, stackValue, rewardsAt });
});

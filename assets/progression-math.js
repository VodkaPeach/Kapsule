'use strict';
window.PG.module(function progressionMath() {
  const P = window.PG;
  const curveKinds = {
    linear: '线性增长',
    geometric: '等比增长',
    power: '幂函数',
    exponential: '指数增长',
    logarithm: '对数增长',
    sigmoid: 'S 形增长',
    formula: '自定义公式',
    table: '逐级填表',
    keys: '关键点',
    segments: '分段曲线'
  };
  const interpolation = { linear: '线性插值', step: '保持前值', smooth: '平滑插值' };
  const rounds = { nearest: '四舍五入', ceil: '向上取整', floor: '向下取整' };
  const math = {
    min: Math.min,
    max: Math.max,
    sqrt: Math.sqrt,
    abs: Math.abs,
    pow: Math.pow,
    exp: Math.exp,
    log: Math.log,
    round: Math.round,
    floor: Math.floor,
    ceil: Math.ceil
  };
  const { check, valid } = P,
    finite = Number.isFinite;
  const number = (n) => {
    if (!finite(n)) throw Error('计算结果不是有限数值');
    return n;
  };
  const own = (r, k) => (Object.hasOwn(r || {}, k) ? r[k] : undefined);
  // Resolve only explicitly supported functions, then hand arithmetic to the existing level evaluator.
  function formula(source, variables = {}) {
    if (typeof source !== 'string' || source.length > 512) throw Error('公式为空或超过 512 个字符');
    const computed = new Map();
    const evalPart = (part) =>
      window.LD.arithmetic(part, (k) => {
        const value = computed.get(k) ?? own(variables, k);
        if (!finite(value)) throw Error('缺少公式变量「' + k + '」');
        return value;
      });
    let input = source;
    for (let count = 0; count < 64; count++) {
      const call = /(?<![\p{L}\p{N}_])([a-z]+)\s*\(/gu;
      let match, inner;
      while ((match = call.exec(input))) inner = match;
      if (!inner) return evalPart(input);
      const fn = inner[1];
      if (!Object.hasOwn(math, fn)) throw Error('不支持的函数「' + fn + '」');
      const from = inner.index + inner[0].indexOf(fn),
        start = inner.index + inner[0].length;
      let i = start,
        begin = start,
        depth = 0;
      const args = [];
      for (; i < input.length; i++) {
        const token = input[i];
        if (token === '(') depth++;
        if (token === ')' && depth === 0) break;
        if (token === ')') depth--;
        if (token === ',' && !depth) {
          args.push(evalPart(input.slice(begin, i)));
          begin = i + 1;
        }
      }
      if (i === input.length) throw Error('缺少右括号');
      args.push(evalPart(input.slice(begin, i)));
      if (fn === 'pow' ? args.length !== 2 : !['min', 'max'].includes(fn) && args.length !== 1)
        throw Error(fn + ' 的参数个数不正确');
      let name = '@结果' + count;
      while (source.includes('[' + name + ']')) name += 'x';
      computed.set(name, number(math[fn](...args)));
      input = input.slice(0, from) + '[' + name + ']' + input.slice(i + 1);
    }
    throw Error('公式嵌套过深');
  }
  function precise(value, settings = {}) {
    const { precision = 6, round = 'nearest', min, max } = settings;
    if (!Number.isInteger(precision) || precision < 0 || precision > 12 || !Object.hasOwn(rounds, round))
      throw Error('计算精度或取整方式无效');
    if (finite(min) && finite(max) && min > max) throw Error('最小值不能超过最大值');
    const f = 10 ** precision;
    const raw = number(value) * f;
    if (Math.abs(raw) > Number.MAX_SAFE_INTEGER)
      return Math.max(min ?? -Infinity, Math.min(max ?? Infinity, value));
    const adjusted =
      Math.abs(raw - Math.round(raw)) <= Number.EPSILON * Math.max(1, Math.abs(raw)) * 2
        ? Math.round(raw)
        : raw;
    const result =
      (round === 'nearest'
        ? Math.sign(adjusted) *
          Math.round(Math.abs(adjusted) + Math.min(1e-9, Number.EPSILON * Math.abs(adjusted)))
        : Math[round](adjusted)) / f;
    return number(Math.max(min ?? -Infinity, Math.min(max ?? Infinity, result)));
  }
  function fmt(value, settings = {}) {
    if (value == null || !finite(value)) return '—';
    return value.toLocaleString('zh-CN', {
      useGrouping: false,
      maximumFractionDigits: settings.display ?? 3
    });
  }
  function unitCheck(unit, expected, where = '') {
    if (unit && expected && unit !== expected)
      throw Error(where + '单位不一致，要求「' + expected + '」，实际「' + unit + '」');
  }
  const unitAttribute = (item) => item?.attrs?.find((a) => a.key === '计量单位' || a.key === '单位');
  const resourceUnit = (item) => unitAttribute(item)?.value || '';
  function* attributeKeys(value) {
    for (const match of String(value).matchAll(/\[([^\]\r\n]+)\]|[\p{L}_][\p{L}\p{N}_]*/gu)) {
      const k = match[1] || match[0];
      if (!match[1] && Object.hasOwn(math, k)) continue;
      yield k;
    }
  }
  function baseAttributes(item, instance = {}) {
    const attrs = {},
      units = {},
      errors = [],
      byName = new Map((item?.attrs || []).map((a) => [a.key, a]));
    const visiting = new Set();
    const read = (key) => {
      if (Object.hasOwn(attrs, key)) return attrs[key];
      const row = byName.get(key);
      if (!row) throw Error('缺少公式变量「' + key + '」');
      if (visiting.has(key)) throw Error('属性相互引用「' + key + '」');
      visiting.add(key);
      try {
        const value = window.LD.attrValue(instance, row);
        let v;
        if (row.type === 'formula') {
          const vars = {};
          for (const k of attributeKeys(value)) {
            if (!valid(k)) throw Error('属性名称无效');
            vars[k] = read(k);
          }
          v = formula(value, vars);
        } else {
          if (!['integer', 'decimal', 'quantity'].includes(row.type) || String(value).trim() === '')
            throw Error('「' + key + '」缺少数值属性');
          v = number(Number(value));
        }
        if (valid(key)) {
          attrs[key] = v;
          units[key] = row.unit || '';
        }
        return v;
      } finally {
        visiting.delete(key);
      }
    };
    for (const r of byName.values())
      if (['integer', 'decimal', 'quantity', 'formula'].includes(r.type)) {
        try {
          read(r.key);
        } catch (error) {
          errors.push(r.key + ' · ' + error.message);
        }
      }
    return { attrs, units, errors };
  }
  const defaults = () => ({
    kind: 'linear',
    start: 1,
    count: 10,
    base: 5,
    step: 2,
    rate: 1.1,
    exponent: 2,
    unit: '',
    precision: 6,
    display: 2,
    round: 'nearest',
    params: {},
    overrides: {},
    interpolation: 'linear'
  });
  P.register('growthCurves', '成长曲线', defaults);
  function interpolate(points, level, method = 'linear') {
    if (!points?.length) throw Error('尚未添加关键点');
    const end = points.findIndex((p) => p.level >= level);
    if (end < 0) return points.at(-1).value;
    const b = points[end];
    if (!end || b.level === level) return b.value;
    const a = points[end - 1],
      t = (level - a.level) / (b.level - a.level);
    if (method === 'step') return a.value;
    return a.value + (b.value - a.value) * (method === 'smooth' ? t * t * (3 - 2 * t) : t);
  }
  function raw(curve, level, variables = {}) {
    const { base = 0, step = 1, rate = 1.1, exponent = 2, start = 1, count = 10 } = curve;
    const i = level - start;
    switch (curve.kind) {
      case 'linear':
        return base + step * i;
      case 'geometric':
        return base * rate ** i;
      case 'power':
        return base + step * i ** exponent;
      case 'exponential':
        return base + step * (Math.exp(rate * i) - 1);
      case 'logarithm':
        return base + step * Math.log1p(i * rate);
      case 'sigmoid':
        return base + step / (1 + Math.exp(-rate * (i - (count - 1) / 2)));
      case 'formula':
        return formula(curve.formula, {
          ...variables,
          ...curve.params,
          level,
          等级: level,
          i,
          base,
          step,
          rate,
          exponent
        });
      case 'table':
        if (!finite(curve.values?.[i])) throw Error('缺少逐级数值');
        return curve.values[i];
      case 'keys':
        return interpolate(curve.points, level, curve.interpolation);
      case 'segments': {
        const segment = curve.segments?.find((r) => r.from <= level && level <= r.to);
        if (!segment) throw Error('该级没有对应分段');
        if (
          !['linear', 'geometric', 'power', 'exponential', 'logarithm', 'sigmoid', 'formula'].includes(
            segment.kind
          )
        )
          throw Error('无效的分段类型');
        return raw(
          { ...curve, ...segment, start: segment.from, count: segment.to - segment.from + 1 },
          level,
          variables
        );
      }
      default:
        throw Error('未知曲线类型');
    }
  }
  function curvePoint(curve, level, patch = {}, variables = {}) {
    if (!curve) throw Error('找不到引用的成长曲线');
    if (!Number.isSafeInteger(level) || level < 0) throw Error('等级需要非负整数');
    const local = own(patch.overrides, level),
      shared = own(curve.overrides, level);
    const settings = {
      ...curve,
      ...patch.parameters,
      params: { ...curve.params, ...patch.parameters?.params }
    };
    let source = Object.keys(patch.parameters || {}).length ? '独立参数' : curveKinds[curve.kind];
    try {
      let value;
      if (local !== undefined) {
        value = local;
        source = '单级独立值';
      } else if (shared !== undefined) {
        value = shared;
        source = '曲线单级值';
      } else value = raw(settings, level, variables);
      return { level, raw: number(value), value: precise(value, settings), source, unit: curve.unit };
    } catch (err) {
      throw Error((curve.name || '成长曲线') + ' · ' + level + ' 级 · ' + err.message);
    }
  }
  function series(curve, opt = {}) {
    const { from = curve.start, count = curve.count, income = 0, patch = {}, variables = {}, benefit } = opt;
    if (!Number.isInteger(count) || count < 1 || count > 10000) throw Error('每次预览 1 至 10000 级');
    const result = [];
    let sum = 0,
      prev = null,
      oldGain = null;
    for (let i = 0; i < count; i++) {
      const level = from + i;
      try {
        const r = curvePoint(curve, level, patch, variables);
        sum = sum === null ? null : precise(sum + r.value, { precision: 12 });
        const delta = prev === null ? null : precise(r.value - prev, { precision: 12 });
        const rate = prev ? delta / Math.abs(prev) : null;
        const reward = benefit ? curvePoint(benefit, level, {}, variables).value : r.value;
        const marginal = oldGain === null ? null : reward - oldGain;
        result.push({
          ...r,
          sum,
          delta,
          rate,
          marginal,
          efficiency: r.value ? (marginal === null ? null : marginal / r.value) : null,
          runs: income > 0 && sum !== null ? Math.ceil(sum / income) : null,
          anomaly: (rate !== null && Math.abs(rate) > 0.5) || r.value < 0 || (prev !== null && r.value < prev)
        });
        prev = r.value;
        oldGain = reward;
      } catch (error) {
        result.push({ level, error: error.message });
        sum = prev = oldGain = null;
      }
    }
    return result;
  }
  const dataMap = (map) =>
    map && typeof map === 'object' && !Array.isArray(map) && Object.values(map).every(finite);
  const validOverride = (map) =>
    dataMap(map) && Object.keys(map).every((v) => /^(?:0|[1-9]\d*)$/.test(v) && Number.isSafeInteger(+v));
  function validateCurve(r) {
    check(valid(r.name) && Object.hasOwn(curveKinds, r.kind), '请填写曲线名称和类型');
    check(
      Number.isSafeInteger(r.start) &&
        r.start >= 0 &&
        Number.isSafeInteger(r.count) &&
        Number.isSafeInteger(r.start + r.count) &&
        r.count >= 1 &&
        r.count <= 10000,
      '曲线等级范围无效'
    );
    check(
      [r.base, r.step, r.rate, r.exponent].every(finite) && dataMap(r.params) && validOverride(r.overrides),
      '曲线参数或单级覆盖无效'
    );
    check(
      typeof r.unit === 'string' &&
        Number.isInteger(r.display) &&
        r.display >= 0 &&
        r.display <= 12 &&
        Object.hasOwn(interpolation, r.interpolation),
      '曲线单位、显示精度或插值无效'
    );
    check(
      [r.min, r.max].every((x) => x == null || finite(x)),
      '请检查曲线上下限'
    );
    precise(0, r);
    if (r.markers !== undefined)
      check(
        r.markers &&
          typeof r.markers === 'object' &&
          !Array.isArray(r.markers) &&
          Object.entries(r.markers).every(([k, v]) => /^(0|[1-9]\d*)$/.test(k) && valid(v)),
        '关键解锁需提供等级和名称'
      );
    if (r.kind === 'keys')
      check(
        Array.isArray(r.points) &&
          r.points.length &&
          r.points.every(
            (p, i) =>
              Number.isSafeInteger(p.level) &&
              p.level >= 0 &&
              finite(p.value) &&
              (!i || p.level > r.points[i - 1].level)
          ),
        '关键点需按等级递增且不重复'
      );
    if (r.kind === 'table')
      check(Array.isArray(r.values) && r.values.length > 0 && r.values.every(finite), '逐级数值无效');
    if (r.kind === 'formula') check(valid(r.formula) && r.formula.length <= 512, '请填写数学公式');
    if (r.kind === 'segments')
      check(
        Array.isArray(r.segments) &&
          r.segments.length &&
          r.segments.every(
            (r, i, all) =>
              Number.isSafeInteger(r.from) &&
              Number.isSafeInteger(r.to) &&
              r.from >= 0 &&
              r.from <= r.to &&
              (!i || all[i - 1].to < r.from) &&
              ['linear', 'geometric', 'power', 'exponential', 'logarithm', 'sigmoid', 'formula'].includes(
                r.kind
              ) &&
              ['base', 'step', 'rate', 'exponent'].every((k) => !(k in r) || finite(r[k])) &&
              (r.kind !== 'formula' || valid(r.formula))
          ),
        '曲线分段无效或重叠'
      );
  }
  P.validators.push((s, a) => {
    for (const r of a.d.growthCurves) validateCurve(r);
  });
  Object.assign(P, {
    curveKinds,
    interpolation,
    rounds,
    formula,
    fmt,
    precise,
    unitCheck,
    resourceUnit,
    unitAttribute,
    attributeKeys,
    baseAttributes,
    curvePoint,
    series,
    validOverride,
    validateCurve
  });
});

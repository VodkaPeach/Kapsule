'use strict';
(() => {
  const E = window.EC,
    { register, token, check } = E;
  const uid = () => window.WorkspaceIO.uid();
  const targets = {
    definitionId: 'ecDefinitions',
    bindingId: 'ecBindings',
    cellId: 'ecCells',
    columnId: 'ecColumns',
    pointId: 'ecPoints',
    curveId: 'ecCurves',
    stockId: 'ecStocks'
  };
  const targetFields = {
    definitionId: ['value', 'formula'],
    bindingId: ['value'],
    cellId: ['value', 'formula'],
    columnId: ['formula'],
    pointId: ['amount', 'at', 'inX', 'inY', 'outX', 'outY'],
    curveId: ['formula', 'lower', 'upper', 'fallback'],
    stockId: ['initial', 'capacity', 'minimum', 'price']
  };
  const targetKey = (r) => Object.keys(targets).find((k) => r[k]);
  const fieldOf = (r) => r.field || 'value';
  const paired = (key, field) =>
    ['definitionId', 'cellId'].includes(key) && ['value', 'formula'].includes(field);
  const identifier = (r) => {
    const k = targetKey(r),
      field = fieldOf(r);
    return JSON.stringify([k, r[k], paired(k, field) ? 'value' : field]);
  };
  const label = (m, r) => {
    const k = targetKey(r);
    return E.display(m, targets[k], m[targets[k]]?.get(r[k]));
  };
  const hasOne = (r, req) => req(Object.keys(targets).filter((k) => r[k]).length === 1, '请指定唯一调整对象');
  const planModes = { auto: '自动重跑', idle: '停止调整后重跑', manual: '手动重跑' };
  register('ecPlans', '数值方案', 'name', {
    name: 'text',
    description: 'text',
    rerun: Object.keys(planModes)
  });
  register(
    'ecAdjustments',
    '方案调整',
    'planId field',
    {
      planId: '@ecPlans',
      ...Object.fromEntries(Object.entries(targets).map(([key, k]) => [key, '@' + k])),
      field: [...new Set(Object.values(targetFields).flat())],
      value: 'value',
      formula: 'expr',
      itemId: '@items',
      beforeValue: 'value',
      beforeFormula: 'expr',
      beforeItemId: '@items'
    },
    {
      display: label,
      usesCapsules: true,
      checkRow(r, req) {
        hasOne(r, req);
        req(targetFields[targetKey(r)].includes(r.field), '调整字段不适用于此对象');
        req(
          [r.itemId, r.value, r.formula].filter((v) => v !== undefined).length === 1,
          '请填写一个新值或公式'
        );
        if (r.field === 'formula') req(r.formula !== undefined, '缺少新公式');
        else if (r.stockId)
          req(r.formula !== undefined || Number.isFinite(r.value), '库存调整需要数量或公式');
        else if (r.field !== 'value') req(Number.isFinite(r.value), '此处须填写数值');
        else req(r.formula === undefined, '调整公式时请指定 formula');
      },
      checkLinks(r, m, req) {
        if (r.pointId)
          req(
            m.ecCurves.get(m.ecPoints.get(r.pointId).curveId).origin !== 'reference',
            '参考曲线只能用于对照'
          );
        if (r.curveId) req(m.ecCurves.get(r.curveId).origin !== 'reference', '不能调整参考曲线');
        if (r.field === 'value') {
          const def = r.definitionId
            ? m.ecDefinitions.get(r.definitionId)
            : r.bindingId
              ? m.ecDefinitions.get(m.ecBindings.get(r.bindingId).definitionId)
              : E.definition(m, m.ecColumns.get(m.ecCells.get(r.cellId).columnId));
          req((def.type === 'capsule') === !!r.itemId, '胶囊引用使用 itemId');
        }
      }
    }
  );
  register(
    'ecPins',
    '调参项',
    'planId',
    {
      planId: '@ecPlans',
      definitionId: '@ecDefinitions',
      bindingId: '@ecBindings',
      group: 'text',
      lower: 'number',
      upper: 'number',
      step: 'positive',
      locked: 'bool',
      linkId: '@ecDefinitions',
      ratio: 'number'
    },
    {
      display: label,
      checkRow(r, req) {
        hasOne(r, req);
        req(r.lower === undefined || r.upper === undefined || r.lower <= r.upper, '调参下限不能高于上限');
        req(!r.linkId || r.linkId !== r.definitionId, '不能联动自身');
      }
    }
  );
  E.checkDesign.push((s) => {
    for (const k of ['ecAdjustments', 'ecPins']) {
      const seen = new Set();
      for (const r of s.economy[k]) {
        const key = token(r.planId, identifier(r));
        check(!seen.has(key), E.labels[k] + '重复');
        seen.add(key);
      }
    }
  });
  const stored = (v) => (Array.isArray(v) ? v.join('~') : String(v));
  function attribute(s, b) {
    const attrs = s.items.find((a) => a.id === b.capsuleId)?.attrs.filter((a) => a.key === b.key);
    check(attrs?.length === 1, '找不到唯一属性 · ' + b.key);
    const obj =
      b.objectId && s.levelDesign.objects.find((a) => a.id === b.objectId && a.capsuleId === b.capsuleId);
    check(!b.objectId || obj, '关卡实例已失效');
    return { attr: attrs[0], obj };
  }
  function setAttribute(s, b, value, restore = false) {
    const { attr, obj } = attribute(s, b);
    check(
      window.LD.safeId?.(b.key) ?? !['__proto__', 'prototype', 'constructor'].includes(b.key),
      '属性名无效'
    );
    if (obj) {
      if (restore) delete (obj.attrs || {})[b.key];
      else (obj.attrs ??= {})[b.key] = stored(value);
    } else attr.value = restore ? '' : stored(value);
  }
  function baseline(s, m, r) {
    const k = targetKey(r),
      a = m[targets[k]]?.get(r[k]),
      f = fieldOf(r);
    check(a, '调整对象已删除');
    let value = a[f],
      formula;
    if (k === 'bindingId') {
      const { attr, obj } = attribute(s, a);
      value = obj ? window.LD.attrValue(obj, attr) : attr.value;
    } else if (paired(k, f) || f === 'formula') {
      value = a.value ?? a.itemId;
      formula = a.formula;
    } else if (k === 'stockId' && typeof value === 'string') {
      formula = value;
      value = undefined;
    }
    const result = {};
    if (value !== undefined) result[r.itemId ? 'beforeItemId' : 'beforeValue'] = value;
    if (formula !== undefined) result.beforeFormula = formula;
    return result;
  }
  const oldState = (r) =>
    Object.fromEntries(
      ['beforeValue', 'beforeFormula', 'beforeItemId']
        .filter((k) => Object.hasOwn(r, k))
        .map((k) => [k, r[k]])
    );
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  function adjust(s, planId, change, id = uid, reset = false) {
    const d = s.economy,
      all = d.ecAdjustments;
    const row = { planId, field: 'value', ...change };
    const i = all.findIndex((r) => r.planId === planId && identifier(r) === identifier(row));
    const base = i >= 0 && !reset ? oldState(all[i]) : baseline(s, E.byId(s), row);
    const next = { id: all[i]?.id || id(), ...row, ...base };
    E.validateRow('ecAdjustments', next);
    if (i < 0) all.push(next);
    else all[i] = next;
    return next;
  }
  function write(target, r) {
    const k = targetKey(r),
      field = fieldOf(r);
    if (paired(k, field)) {
      delete target.value;
      delete target.itemId;
      delete target.formula;
      delete target.original;
    }
    if (r.itemId && k === 'cellId') target.itemId = r.itemId;
    else target[field] = structuredClone(r.itemId ?? r.formula ?? r.value);
  }
  function planProject(s, id, changes = s.economy.ecAdjustments) {
    const d = { ...s.economy },
      result = { ...s, economy: d };
    check(
      d.ecPlans.some((p) => p.id === id),
      '数值方案已删除'
    );
    const touched = new Map(),
      prefer = new Set();
    for (const r of changes) {
      if (r.planId !== id) continue;
      const key = targetKey(r),
        k = targets[key];
      if (!touched.has(k)) {
        d[k] = d[k].slice();
        touched.set(k, new Map(d[k].map((a, i) => [a.id, i])));
      }
      const i = touched.get(k).get(r[key]);
      check(i !== undefined, '调整对象已失效');
      if (k === 'ecBindings') {
        if (result.items === s.items) result.items = structuredClone(s.items);
        if (d[k][i].objectId && result.levelDesign === s.levelDesign)
          result.levelDesign = structuredClone(s.levelDesign);
        setAttribute(result, d[k][i], r.itemId ?? r.value);
      } else {
        const next = { ...d[k][i] };
        write(next, r);
        d[k][i] = next;
      }
      if (r.definitionId || r.bindingId) prefer.add(token(r.definitionId, r.bindingId));
    }
    if (prefer.size)
      d.ecOverrides = d.ecOverrides.filter((o) => !prefer.has(token(o.definitionId, o.bindingId)));
    return result;
  }
  function planDiff(s, id, m = E.byId(s)) {
    const reverse = E.valueUsers(s.economy);
    return s.economy.ecAdjustments
      .filter((r) => r.planId === id)
      .map((r) => {
        const key = targetKey(r),
          k = targets[key],
          current = baseline(s, m, r);
        const users = E.dependents(s.economy, k, r[key], true, reverse).filter(
          ([kind, a]) => kind !== 'ecPins' && !(kind === 'ecAdjustments' && a.planId === id)
        );
        return {
          r,
          k,
          key,
          name: label(m, r),
          current,
          previous: oldState(r),
          conflict: !same(current, oldState(r)),
          users
        };
      });
  }
  function applyPlan(s, id, selected) {
    const changes = planDiff(s, id).filter((a) => selected.has(a.r.id));
    check(changes.length && changes.length === selected.size, '请重新选择有效的调整项');
    check(!changes.some((a) => a.conflict), '基础设计已变化，请先核对差异并更新基准');
    const m = E.byId(s);
    for (const { r, key, k } of changes) {
      const a = m[k].get(r[key]);
      if (r.bindingId) setAttribute(s, a, r.itemId ?? r.value);
      else write(a, r);
    }
    s.economy.ecAdjustments = s.economy.ecAdjustments.filter((a) => !selected.has(a.id));
    E.validate(s);
  }
  function tune(s, pin, raw, id = uid) {
    const sc = E.scene(s, null, pin.planId, true),
      c = E.context(sc);
    const seen = new Set(),
      pending = [];
    function add(p, v) {
      check(!p.locked, '调参项已锁定 · ' + label(sc.m, p));
      check(!seen.has(p.id), '参数联动形成循环');
      seen.add(p.id);
      const key = p.definitionId ? 'def:' + p.definitionId : 'attr:' + p.bindingId;
      const def = sc.entry(key).def,
        value = c.readTyped(def, v);
      if (typeof value === 'number') {
        check(value >= (p.lower ?? -Infinity) && value <= (p.upper ?? Infinity), '超出调参范围');
        if (p.step) {
          const n = (value - (p.lower ?? 0)) / p.step;
          check(Math.abs(n - Math.round(n)) < 1e-8, '请按步长 ' + p.step + ' 调整');
        }
      }
      pending.push({ [targetKey(p)]: p[targetKey(p)], [def.type === 'capsule' ? 'itemId' : 'value']: value });
      if (p.linkId) {
        check(typeof value === 'number', '联动项须为数值');
        const link = sc.d.ecPins.find((r) => r.planId === pin.planId && r.definitionId === p.linkId);
        check(link, '请先固定联动参数');
        add(link, cleanProduct(value, p.ratio ?? 1));
      }
    }
    add(pin, raw);
    for (const a of pending) adjust(s, pin.planId, a, id);
  }
  const cleanProduct = (x, y) => E.clean(x * y);
  function duplicatePlan(d, id, name, next = uid) {
    const source = d.ecPlans.find((a) => a.id === id),
      planId = next();
    check(source, '请选择方案');
    d.ecPlans.push({ ...source, id: planId, name });
    for (const k of ['ecAdjustments', 'ecPins'])
      for (const a of d[k].filter((a) => a.planId === id))
        d[k].push({ ...structuredClone(a), id: next(), planId });
    return planId;
  }
  Object.assign(E, {
    targets,
    targetFields,
    targetKey,
    planModes,
    identifier,
    stored,
    setAttribute,
    adjust,
    planProject,
    planDiff,
    applyPlan,
    tune,
    duplicatePlan
  });
})();

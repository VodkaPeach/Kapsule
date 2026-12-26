'use strict';
(() => {
  const P = window.PG;
  const { esc, btn, ib, heading, input, select, row, note, memo, form, pairs } = P.ui;
  const numeric = (k, label, value, min = '', max = '', integer = false) =>
    input(
      k,
      label,
      value ?? '',
      'number',
      '',
      (min !== '' ? ' min="' + min + '"' : '') +
        (max !== '' ? ' max="' + max + '"' : '') +
        ' required step="' +
        (integer ? 1 : 'any') +
        '"'
    );
  const optional = (k, label, value) => input(k, label, value ?? '', 'number', '', 'step="any"');
  const chunks = (s) =>
    String(s)
      .split(/\r?\n/)
      .map((t) => t.trim())
      .filter(Boolean);
  function readMap(text, kind = 'params') {
    const out = {};
    for (const line of chunks(text)) {
      const parts = line.split(/\s*[=＝\t:：,，]\s*|\s+/);
      const [key, val] = parts;
      if (parts.length !== 2 || !P.valid(key) || !val || !Number.isFinite(+val) || Object.hasOwn(out, key))
        throw Error('检查数字或重复名称 · ' + line);
      if (kind === 'levels' && (!/^(0|[1-9]\d*)$/.test(key) || !Number.isSafeInteger(+key)))
        throw Error('等级应为非负整数 · ' + key);
      if (
        kind === 'parameters' &&
        !['base', 'step', 'rate', 'exponent'].includes(key) &&
        !/^params\..+/.test(key)
      )
        throw Error('只能覆盖 base、step、rate、exponent 或 params.变量名');
      out[key] = +val;
    }
    return out;
  }
  const mapText = (obj) =>
    Object.entries(obj || {})
      .map(([k, v]) => k + ' = ' + v)
      .join('\n');
  function constraints(c) {
    return (
      row(
        input('unit', '单位', c.unit || ''),
        select('round', '取整方式', Object.entries(P.rounds), c.round)
      ) +
      row(
        numeric('precision', '计算小数位', c.precision, 0, 12, true),
        numeric('display', '显示小数位', c.display, 0, 12, true)
      ) +
      row(optional('min', '最小值', c.min), optional('max', '最大值', c.max))
    );
  }
  function readLimits(v, c) {
    Object.assign(c, { unit: v.unit.trim(), precision: +v.precision, display: +v.display, round: v.round });
    for (const k of ['min', 'max'])
      if (v[k] !== '') c[k] = +v[k];
      else delete c[k];
    P.precise(0, c);
    return c;
  }
  function binding(d, r, includeUnit = true) {
    const { params, ...rest } = r.parameters || {};
    const local = {
      ...rest,
      ...Object.fromEntries(Object.entries(params || {}).map(([k, v]) => ['params.' + k, v]))
    };
    return (
      select('curveId', '数值来源', [['', '固定值'], ...pairs(d.growthCurves)], r.curveId || '') +
      (includeUnit ? input('unit', '单位（可留空）', r.unit || '') : '') +
      '<details class="pg-local" ' +
      (r.overrides || r.parameters ? 'open' : '') +
      '><summary>覆盖参数或单级值</summary>' +
      memo('parameters', '独立参数 · 每行如 base = 12 或 params.系数 = 2', mapText(local), 2) +
      memo('overrides', '单级独立值 · 每行填等级和数值，如 5 = 20', mapText(r.overrides), 2) +
      note('独立值优先于曲线。清空对应行即可恢复继承。') +
      '</details>'
    );
  }
  function readBinding(v, r) {
    if (v.curveId === undefined) return r;
    const parameters = readMap(v.parameters, 'parameters'),
      overrides = readMap(v.overrides, 'levels');
    if (v.curveId) r.curveId = v.curveId;
    else delete r.curveId;
    if (v.unit?.trim()) r.unit = v.unit.trim();
    else delete r.unit;
    const custom = Object.keys(parameters);
    if (custom.length) {
      if (!v.curveId) throw Error('使用独立参数时请选择曲线');
      for (const k of custom)
        if (k.startsWith('params.')) {
          const name = k.slice(7);
          if (!P.valid(name)) throw Error('请检查参数名');
          (parameters.params ??= {})[name] = parameters[k];
          delete parameters[k];
        }
      r.parameters = parameters;
    } else delete r.parameters;
    if (Object.keys(overrides).length) r.overrides = overrides;
    else delete r.overrides;
    return r;
  }
  function calculation(result) {
    return (
      '<ol class="pg-calc">' +
      result.lines
        .map(
          (t) =>
            ' <li><span><b>' +
            esc(t.action) +
            '</b>' +
            note(t.source) +
            '</span><strong>' +
            esc(P.fmt(t.value, result.rule) + (result.rule?.unit || '')) +
            '</strong></li>'
        )
        .join('') +
      '</ol>' +
      (result.error ? note(result.error, 'pg-warning') : '')
    );
  }
  Object.assign(P.ui, {
    numeric,
    optional,
    chunks,
    readMap,
    mapText,
    constraints,
    readLimits,
    binding,
    readBinding,
    calculation
  });
  P.modules.push((e) => {
    const { ui, actions } = e;
    function revise(fn, touch = true) {
      const d = structuredClone(e.d);
      try {
        const result = fn(d, P.index({ ...e.s, progression: d }));
        if (typeof result === 'string') return result;
        P.validate({ ...e.s, progression: d });
      } catch (err) {
        return err.message;
      }
      const graph = d.growthGraphs.find((g) => g.id === ui.graphId);
      if (graph && touch) graph.updated = Date.now();
      if (!e.edit((data) => Object.assign(data, d), false)) return '请先完成当前操作';
    }
    function saveDefinition(k, r) {
      return revise((d) => {
        const index = d[k].findIndex((t) => t.id === r.id);
        if (index < 0) d[k].push(r);
        else d[k][index] = r;
      }, !P.walkKinds.includes(k));
    }
    function removeDefinition(k, r) {
      let users = [];
      const a = e.a;
      if (k === 'growthCurves')
        users = a
          .curveUsers(r.id)
          .map(({ r, item }) => item?.name || r.name || a.caption('growthTracks', r.trackId));
      if (k === 'growthShared') users = a.ruleUsers(r.id).map((t) => t.name);
      if (k === 'growthStats')
        users = e.d.growthEffects
          .filter((t) => t.kind === 'stat' && t.key === r.name)
          .map((t) => a.caption('growthItems', t.itemId));
      const removing = P.dependents(e.d, { [k]: new Set([r.id]) }),
        impact = P.removal(e.s, removing);
      if (users.length)
        return P.ui.dialog(
          '仍在使用「' + r.name + '」',
          note('先让以下使用方改用其他定义或独立配置。') + users.map((name) => note(name)).join('')
        );
      return form(
        '移除' + P.labels[k],
        note(
          '将移除「' +
            (r.name || a.caption('items', r.capsuleId) || P.labels[k]) +
            '」' +
            (k === 'growthTracks' ? '和 ' + a.rewards(r.id).length + ' 项升级奖励' : '') +
            '。'
        ) + impact.lines.map((s) => note(s, 'pg-warning')).join(''),
        () =>
          revise((d) => {
            P.removal({ ...e.s, progression: d }, removing).apply();
            P.removeRows(d, removing);
          }, !P.walkKinds.includes(k)),
        '确认移除'
      );
    }
    Object.assign(e, { revise, saveDefinition, removeDefinition });
    const domains = [
      ['growthTracks', 'track'],
      ['growthCurves', 'curveView'],
      ['growthShared', 'shared'],
      ['growthStats', 'stat']
    ];
    e.tabs.levels = '等级';
    e.tabContent.levels = (root, matches) => {
      root.innerHTML =
        domains
          .map(
            ([k, cmd]) =>
              heading(P.labels[k], ib(cmd === 'curveView' ? 'curveEdit' : cmd, '新增' + P.labels[k], 'add')) +
              e.d[k]
                .filter((r) => matches(r.name, P.labels[k]))
                .map(
                  (r) =>
                    `<button type="button" class="pg-source" data-pg="${cmd}" data-value="${esc(r.id)}" aria-pressed="${ui.view === 'curves' && k === 'growthCurves' && r.id === ui.curve}"><span class="pg-cut">${esc(r.name)}</span></button>`
                )
                .join('')
          )
          .join('') + btn('statTest', '试算属性叠加', 'sliders', '', 'pg-wide');
    };
    actions.levels = () => {
      actions.tab('levels');
      e.host.reveal('left');
    };
    const baseFields = e.ruleFields,
      read = e.readRule,
      mount = e.mountRule,
      extra = e.extraEffectText;
    const canBind = (k, kind) =>
      k === 'growthCosts' ||
      (k === 'growthEffects' &&
        ['grant', 'resource', 'stat', 'raise', 'advance', 'experience'].includes(kind));
    e.ruleFields = (k, kind, original) => {
      const r = k === 'growthCosts' || original?.kind === kind ? original || {} : {};
      let html = baseFields(k, kind, original);
      if (kind === 'stat')
        html +=
          row(
            select('statOp', '计算方式', Object.entries(P.statOps), r.statOp || 'add'),
            numeric('priority', '设值优先级', r.priority || 0, '', '', true)
          ) +
          select(
            'stack',
            '升级时',
            [
              ['', '随成长项'],
              ['replace', '替换低级效果'],
              ['accumulate', '逐级累加']
            ],
            r.stack || ''
          );
      if (canBind(k, kind)) html += binding(e.d, r);
      return html;
    };
    e.mountRule = (f, k, kind) => {
      mount(f, k, kind);
      if (!f.elements.curveId) return;
      const box = f.elements.curveId;
      const update = () => {
        const value = kind === 'stat' ? f.elements.factValue : f.elements.amount;
        if (value) value.closest('label').hidden = !!box.value;
        const cfg = e.a.growthCurves.get(box.value);
        if (cfg && value && !value.value) value.value = '1';
      };
      box.onchange = update;
      update();
      if (kind === 'stat') {
        const op = f.elements.statOp;
        const change = () => {
          f.elements.priority.closest('label').hidden = op.value !== 'set';
        };
        op.onchange = () => {
          change();
          f.elements.unit.value =
            { multiply: '倍', percent: '%' }[op.value] || e.a.stats.get(f.elements.factKey.value)?.unit || '';
        };
        change();
      }
    };
    e.readRule = (k, r, v, data, original) => {
      const error = read(k, r, v, data, original);
      if (error) return error;
      if (r.kind === 'stat') {
        r.statOp = v.statOp;
        if (v.statOp === 'set') r.priority = +v.priority;
        if (v.stack) r.stack = v.stack;
      }
      try {
        readBinding(v, r);
        if (r.kind === 'stat')
          P.unitCheck(r.unit, { percent: '%', multiply: '倍' }[r.statOp] || e.a.stats.get(r.key)?.unit);
        if (r.capsuleId) P.unitCheck(r.unit, P.resourceUnit(e.a.items.get(r.capsuleId)));
        if (r.curveId) {
          const t = e.a.growthCurves.get(r.curveId);
          const expected = r.capsuleId
            ? P.resourceUnit(e.a.items.get(r.capsuleId))
            : r.kind === 'stat'
              ? { percent: '%', multiply: '倍' }[r.statOp] || e.a.stats.get(r.key)?.unit
              : '';
          const base = P.point(e.a, r, e.a.at || t.start, {}, expected);
          if (r.kind === 'stat') r.value = base.value;
          else if (base.value < 0) return '数值不能为负数';
          else if (base.value > 0) {
            if (['raise', 'advance'].includes(r.kind) && !Number.isInteger(base.value))
              return '等级增量应为整数';
            r.amount = base.value;
          }
        }
      } catch (err) {
        return err.message;
      }
    };
    e.atValue = (r, level) => {
      try {
        return P.resolved(e.a, r, level || r.at || e.a.at || 1, ui.variables);
      } catch (err) {
        return { ...r, error: err.message };
      }
    };
    e.extraEffectText = (r, level) => {
      r = e.atValue(r, level);
      if (r.error) return r.error;
      const prefix = r.duration === 'while' ? '持续 · ' : '';
      if (['advance', 'experience'].includes(r.kind))
        return (
          prefix +
          P.effects[r.kind] +
          ' · ' +
          e.targetTitle('growthEffects', r) +
          ' +' +
          r.amount +
          (r.kind === 'advance' ? ' 级' : '')
        );
      if (r.kind === 'stat') {
        const op = r.statOp || 'add',
          suffix = r.unit || { percent: '%', multiply: '倍' }[op] || e.a.stats.get(r.key)?.unit || '';
        const before = {
          set: '设为 ',
          add: r.value >= 0 ? '+' : '',
          percent: r.value >= 0 ? '+' : '',
          multiply: '× ',
          lower: '≥ ',
          upper: '≤ '
        }[op];
        return prefix + r.key + ' ' + before + P.fmt(r.value, e.a.growthCurves.get(r.curveId)) + suffix;
      }
      return extra(r);
    };
    e.bindingLine = (k, r) => {
      if (!r.curveId && !r.overrides) return '';
      const level = r.at || e.a.at || 1;
      try {
        const value = P.point(
          e.a,
          r,
          level,
          ui.variables,
          r.capsuleId ? P.resourceUnit(e.a.items.get(r.capsuleId)) : ''
        );
        return (
          note(
            level +
              ' 级 · ' +
              value.source +
              ' · ' +
              P.fmt(value.value, e.a.growthCurves.get(r.curveId)) +
              (value.unit || '')
          ) +
          (r.curveId
            ? btn('curveView', e.a.caption('growthCurves', r.curveId), 'link', r.curveId, 'pg-wide pg-flat')
            : '')
        );
      } catch (err) {
        return note(err.message, 'pg-warning');
      }
    };
  });
})();

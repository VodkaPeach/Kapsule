'use strict';
(() => {
  const P = window.PG;
  const { check, btn, row, numeric, form, note } = P.ui;
  const at = (a, n, l) => (l ? P.atLevel(a, n.id, l, { design: true }) : a);
  const record = (a, n, p, level, ordinal) => ({ a, n, p, level, ordinal, costs: a.costs(p.id) });
  const target = (root, r) => {
    const a = at(root, r.n, r.level);
    const paths = a.paths(r.n.id);
    const p = paths.find((t) => t.id === r.p.id) || paths[r.ordinal] || paths[0];
    return record(a, a.growthItems.get(r.n.id), p, r.level, r.ordinal);
  };
  function narrow(r, category) {
    if (!r.level || r.a.override?.custom.includes(category)) return;
    const root = r.a.root;
    P.setTier(root.d, r.n.id, r.level, [...(r.a.override?.custom || []), category]);
    const a = P.index(root.d);
    a.items = root.items;
    const next = target(a, r);
    Object.assign(r, next);
  }
  P.modules.push((e) => {
    const { ui, fields, actions, sheetColumns: columns } = e;
    const conf = () => ui.sheet;
    e.sheetTools.push(
      () =>
        check('expandLevels', '逐级', !!conf().levels) +
        (conf().levels
          ? btn('levelRange', (conf().from || 1) + '–' + (conf().to || 100) + ' 级', 'sliders')
          : '')
    );
    fields.expandLevels = (on) => {
      Object.assign(conf(), { levels: on, page: 0, checked: new Set(), sort: '' });
      e.focus([]);
    };
    actions.levelRange = () => {
      const c = conf();
      form(
        '显示等级区间',
        row(
          numeric('from', '起始级', c.from || 1, 1, '', true),
          numeric('to', '结束级', c.to || 100, 1, '', true)
        ) + note('每次最多展开 1000 级。有限等级会在上限处停止。'),
        (v) => {
          if (+v.from > +v.to || +v.to - +v.from >= 1000) return '请选择连续的 1 至 1000 级';
          Object.assign(c, { from: +v.from, to: +v.to, page: 0, checked: new Set() });
          e.focus([]);
        },
        '查看区间'
      );
    };
    e.sheetExpansions.push((r) => {
      const c = conf();
      if (!c.levels) return [r];
      const { a, n } = r,
        cfg = P.config(a, n);
      if (cfg.upgrade === 'once') return [r];
      if (c.expanded && a.paths(n.id)[0].id !== r.p.id) return [];
      const rows = [];
      for (let l = c.from || 1; l <= Math.min(c.to || 100, P.ceiling(cfg)); l++) {
        const scope = at(a, n, l),
          paths = scope.paths(n.id);
        const shown = c.expanded ? paths : [paths.find((p) => p.id === r.p.id) || paths[0]];
        for (const p of shown) rows.push(record(scope, n, p, l, paths.indexOf(p)));
      }
      return rows;
    });
    columns.level = {
      name: '等级',
      read: (r) => (r.level ? r.level + ' 级' + (r.a.override?.breakpoint ? ' ◆' : '') : '一次'),
      edit: (r) => (r.level ? actions.tierEdit(r.level) : actions.upgrade(r.n.id))
    };
    columns.amount.read = (r) => {
      if (!r.costs.length) return '';
      const c = e.atValue(r.costs[0], r.level || 1);
      return c.error ? '' : c.amount;
    };
    columns.effects.read = (r) =>
      r.a
        .effects(r.n.id)
        .map((t) => e.effectText(t, r.level || 1))
        .join('、') || '无';
    columns.conditions.read = (r) => P.summary(r.a, r.p.id);
    columns.retention.read = (r) => P.config(r.a, r.n).retention;
    e.sheetWarning = (r, k) => {
      if (k === 'amount') {
        const c = r.costs[0];
        if (c?.curveId || c?.overrides)
          return r.level
            ? '仅覆盖本级数值，保留所用曲线和其他等级。'
            : '改为固定成本，移除本项的曲线和单级数值覆盖。已独立配置的等级不变。';
        if (r.level) return '仅调整本级，保留默认成本。';
      }
      if (r.level && ['path', 'mode'].includes(k)) return '单独配置本级途径、前置和成本。';
      if (r.level) return '此字段属于成长项，所有等级均会更新。';
      if (k === 'retention' && r.n.ruleId) return '为当前成长项单独指定保留规则。';
      return '';
    };
    e.draftSheetRow = (a, r) => {
      if (!r.level) return;
      const base = a.rebuild ? P.index({ ...e.s, progression: a.d }) : a;
      const row = target(base, r);
      row.origin = a;
      return row;
    };
    e.setSheetCell = (r, k, value) => {
      if (r.level && ['path', 'mode'].includes(k)) {
        narrow(r, 'paths');
        r.origin.rebuild = true;
      }
      if (k !== 'amount') return false;
      if (!Number.isFinite(+value) || +value <= 0) throw Error('成本需大于零');
      const c = r.costs[0];
      if (!c) throw Error('请先指定要消耗的资源');
      if (r.level) {
        if (c.at && !c.curveId && !c.overrides) c.amount = +value;
        else (c.overrides ??= {})[r.level] = +value;
      } else {
        c.amount = +value;
        delete c.overrides;
        delete c.curveId;
        delete c.parameters;
      }
      return true;
    };
    e.batchTiers = (targets, k, v, preview) => {
      const d = structuredClone(e.d),
        root = e.a.root || e.a;
      const src = root.growthPaths.get(v.source);
      if (!src) return '请选择参考途径';
      const cat = { growthConditions: 'conditions', growthEffects: 'effects', growthCosts: 'costs' }[k];
      const key = cat === 'effects' ? 'itemId' : 'pathId';
      const read = (r) => (cat === 'effects' ? r.a.effects(r.n.id) : r.a[cat](r.p.id));
      const explain = (r) =>
        (cat === 'conditions'
          ? P.summary(r.a, r.p.id)
          : read(r)
              .map((t) =>
                cat === 'effects' ? e.effectText(t, r.level || 1) : e.costText(t, r.n.id, r.level || 1)
              )
              .join('、')) || '无';
      const template = read({ a: root, p: src, n: root.growthItems.get(src.itemId) });
      const changes = [],
        seen = new Set();
      try {
        let a = P.index({ ...e.s, progression: d });
        for (const r of targets) {
          const uid = JSON.stringify([cat === 'effects' ? r.n.id : r.p.id, r.level]);
          if (seen.has(uid) || (!r.level && (r.p === src || (cat === 'effects' && r.n.id === src.itemId))))
            continue;
          seen.add(uid);
          const dst = target(a, r);
          if (r.level && !dst.a.override?.custom.includes(cat)) {
            narrow(dst, cat);
            a = P.index({ ...e.s, progression: d });
          }
          const before = new Set(read(dst).map((t) => t.id));
          if (!v.append) d[k] = d[k].filter((t) => !before.has(t.id));
          const ids = new Map(template.map((x) => [x.id, P.id()]));
          for (const t of template) {
            const next = {
              ...structuredClone(t),
              id: ids.get(t.id),
              [key]: cat === 'effects' ? r.n.id : dst.p.id
            };
            if (next.parentId) next.parentId = ids.get(next.parentId);
            if (r.level) next.at = r.level;
            d[k].push(next);
          }
          changes.push([
            r.n.name + (r.level ? ' · ' + r.level + ' 级' : '') + ' / ' + dst.p.name,
            explain(r),
            r,
            (v.append ? '追加' : '替换') +
              P.labels[k] +
              (r.level ? '，仅作用于本级。' : '，各级已有独立规则保留。')
          ]);
        }
        a = P.index({ ...e.s, progression: d });
        for (const row of changes) row[2] = explain(target(a, row[2]));
        return preview(d, changes, '确认批量调整');
      } catch (err) {
        return err.message;
      }
    };
  });
})();

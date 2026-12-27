'use strict';
(() => {
  const P = window.PG,
    { check, valid } = P;
  const formats = {
    html: '离线交互稿 · HTML',
    svg: '矢量图 · SVG',
    png: '位图 · PNG',
    pdf: '分页图纸 · PDF',
    md: '设计文档 · Markdown',
    csv: '数据表 · CSV',
    xlsx: '工作簿 · XLSX',
    json: '可编辑成长设计 · JSON',
    engine: '引擎数据 · JSON'
  };
  const scopes = Object.fromEntries(
    [
      'all',
      'growthGraphs',
      'growthBranches',
      'growthZones',
      'growthItems',
      'growthRange',
      'growthTracks',
      'growthCurves'
    ].map((k) => [k, P.exchangeScopes[k]])
  );
  const switches = {
    legend: '图例',
    costs: '成本',
    effects: '效果',
    includeNotes: '备注与说明',
    checks: '检查结果',
    report: '走查报告'
  };
  const densities = { compact: '紧凑', standard: '标准', detail: '详细' };
  const levels = { all: '逐级展开', marks: '首尾与关键等级', first: '只显示首级' };
  const folds = { open: '展开全部分区', saved: '按保存的分区折叠', closed: '折叠全部分区' };
  const values = { formula: '保留公式与参数', levels: '展开为逐级数值' };
  function defaults() {
    return {
      format: 'html',
      scope: 'all',
      ids: [],
      rangeKind: 'growthItems',
      from: 1,
      to: 100,
      density: 'standard',
      levels: 'all',
      fold: 'open',
      foldedIds: [],
      values: 'formula',
      legend: true,
      costs: true,
      effects: true,
      includeNotes: false,
      checks: false,
      report: false
    };
  }
  const labels = {
    name: '交付名称',
    format: '文件格式',
    scope: '交付范围',
    ids: '选定对象',
    rangeKind: '逐级对象',
    from: '起始等级',
    to: '截止等级',
    density: '信息密度',
    levels: '等级显示',
    fold: '分区显示',
    foldedIds: '折叠分区',
    values: '曲线交付方式',
    ...switches
  };
  const terms = {
    format: formats,
    scope: scopes,
    density: densities,
    levels,
    fold: folds,
    values,
    rangeKind: P.labels
  };
  P.register('growthPresets', '成长交付设置', defaults);
  P.optionalFields.growthPresets = [];
  P.exchangeScopes.growthPresets = '成长交付设置';
  const validList = (v) => Array.isArray(v) && v.every(valid) && new Set(v).size === v.length;
  function validate(r) {
    check(valid(r.name), '请填写交付名称');
    for (const [field, options] of Object.entries({
      format: formats,
      scope: scopes,
      density: densities,
      levels,
      fold: folds,
      values
    }))
      check(Object.hasOwn(options, r[field]), '交付设置的 ' + field + ' 无效');
    check(
      P.rangeKinds.includes(r.rangeKind) && validList(r.ids) && validList(r.foldedIds),
      '交付范围包含重复或无效标识'
    );
    check(r.scope === 'all' ? !r.ids.length : r.ids.length, '请选择要交付的内容');
    check(
      Number.isSafeInteger(r.from) && Number.isSafeInteger(r.to) && r.from >= 0 && r.to >= r.from,
      '请填写递增的非负整数等级'
    );
    check(
      Object.keys(switches).every((k) => typeof r[k] === 'boolean'),
      '交付内容开关应为布尔值'
    );
  }
  P.validators.push((s, a) => a.d.growthPresets.forEach(validate));
  const prev = P.translateExtra;
  P.translateExtra = (k, r, ref, full) => {
    prev(k, r, ref, full);
    if (k !== 'growthPresets') return;
    const kind = P.scopeKind(full.scope, full);
    // Stale presets remain editable. A vanished target must never widen the selection to all.
    for (const [field, type] of [
      ['ids', kind],
      ['foldedIds', 'growthZones']
    ]) {
      if (!Object.hasOwn(r, field)) continue;
      check(validList(r[field]) && (!r[field].length || P.collections.includes(type)), '交付范围无效');
      r[field] = r[field].map((id) => (ref.maybe ? ref.maybe(type, id) || id : ref(type, id)));
    }
  };
  function options(s, raw) {
    const opt = { ...defaults(), name: s.meta.title || '成长与解锁', ...raw };
    validate(opt);
    const kind = P.scopeKind(opt.scope, opt);
    if (kind !== 'all') {
      const ids = new Set(s.progression[kind].map((r) => r.id));
      check(
        opt.ids.every((id) => ids.has(id)),
        '原范围中有对象已删除，请重新选择交付范围'
      );
    }
    return opt;
  }
  function editable(s, raw) {
    const opt = options(s, raw),
      X = window.WorkspaceIO;
    return X.exportData(s, 'progression', {
      scope: opt.scope,
      ids: opt.ids,
      rangeKind: opt.rangeKind,
      from: opt.from,
      to: opt.to,
      source: s.exchange?.source || X.currentSource()
    });
  }
  Object.assign(P, {
    deliveryLabels: labels,
    deliveryTerms: terms,
    deliveryFormats: formats,
    deliveryScopes: scopes,
    deliverySwitches: switches,
    deliveryDensities: densities,
    deliveryLevels: levels,
    deliveryFolds: folds,
    deliveryValues: values,
    deliveryOptions: options,
    editableGrowth: editable
  });
})();

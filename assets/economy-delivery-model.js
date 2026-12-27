'use strict';
(() => {
  const E = window.EC,
    { check, token } = E;
  const deliveryFormats = {
    workspace: '工作区 JSON',
    engine: '引擎数据 JSON',
    html: '离线 HTML',
    md: 'Markdown',
    pdf: '打印 / PDF',
    svg: '矢量图 SVG',
    png: '位图 PNG',
    csv: 'CSV',
    tsv: 'TSV',
    xlsx: '工作簿 XLSX',
    analysis: '分析资料 JSON',
    archive: '工程包'
  };
  const deliveryImages = { model: '经济模型', curve: '数值曲线', stat: '统计图' };
  const publicKinds = E.collections.slice();
  const deliveryKey = (r) => (r.columnId ? token('region', [r.id, r.columnId]) : token(r.kind, r.id));
  const deliveryItem = (key) => {
    const [kind, id] = JSON.parse(key);
    return kind === 'region' ? { kind: 'ecRows', id: id[0], columnId: id[1] } : { kind, id };
  };
  function validSelection(rows, validId) {
    return (
      Array.isArray(rows) &&
      rows.every(
        (r) =>
          r &&
          [...publicKinds, 'items'].includes(r.kind) &&
          validId(r.id) &&
          Object.keys(r).every((k) => ['id', 'kind', 'columnId'].includes(k)) &&
          (r.columnId === undefined || (r.kind === 'ecRows' && validId(r.columnId)))
      ) &&
      new Set(rows.map(deliveryKey)).size === rows.length
    );
  }
  E.register(
    'ecDeliveries',
    '数值交付配置',
    'name format scope',
    {
      name: 'text',
      format: Object.keys(deliveryFormats),
      scope: ['all', 'selection'],
      picks: 'selection',
      exclude: 'selection',
      dependencies: ['auto', 'picked'],
      includeNotes: 'bool',
      examples: 'bool',
      metrics: 'list',
      engine: 'text',
      samples: 'text',
      values: ['rules', 'sampled'],
      segments: 'count',
      tolerance: 'number',
      figure: Object.keys(deliveryImages),
      detail: 'bool',
      checks: 'bool',
      modelIdForReport: 'id',
      planIdForReport: 'id',
      tableIdForReport: 'id',
      curveIdForReport: 'id',
      batchIdForReport: 'id'
    },
    {
      checkRow(r, req) {
        req(
          r.scope === 'selection' ? r.picks?.length : !r.picks?.length && !r.exclude?.length,
          '请核对交付内容与范围'
        );
        req(!r.picks?.some((a) => a.kind === 'items'), '胶囊按所选设计引用，不能单独选为数值对象');
        req((r.tolerance ?? 0) >= 0, '允许误差不能为负');
        req((r.segments ?? 1) > 0 && (r.segments ?? 1) <= 100000, '曲线采样段数应在 1 到 100,000 之间');
        req(!r.metrics || r.metrics.every((k) => Object.hasOwn(E.metrics, k)), '请重新选择统计指标');
        req(r.format !== 'archive' || r.scope === 'all', '工程包始终包含完整工程');
      }
    }
  );
  const deliveryFields = {
    modelIdForReport: 'ecModels',
    planIdForReport: 'ecPlans',
    tableIdForReport: 'ecTables',
    curveIdForReport: 'ecCurves',
    batchIdForReport: 'ecBatches'
  };
  // Saved output settings do not own their targets. A stale selection must never expand to the full project.
  function translateDelivery(row, ref) {
    for (const field of ['picks', 'exclude'])
      if (row[field])
        row[field] = row[field].map((r) => ({
          kind: r.kind,
          id: ref(r.kind, r.id),
          ...(r.columnId ? { columnId: ref('ecColumns', r.columnId) } : {})
        }));
    for (const [field, k] of Object.entries(deliveryFields)) if (row[field]) row[field] = ref(k, row[field]);
  }
  const deliveryDefaults = () => ({
    format: 'html',
    name: '数值交付',
    scope: 'all',
    picks: [],
    exclude: [],
    dependencies: 'auto',
    includeNotes: false,
    examples: true,
    metrics: ['profit', 'wallet', 'expense', 'exitRate', 'interrupted'],
    engine: '',
    samples: '',
    values: 'sampled',
    segments: 40,
    figure: 'model',
    checks: true,
    detail: false
  });
  const historyOnly = (c) =>
    c.format === 'analysis' || (['png', 'svg'].includes(c.format) && c.figure === 'stat');
  function deliveryOptions(s, raw = {}) {
    const config = { ...deliveryDefaults(), ...raw };
    E.validateRow('ecDeliveries', { id: 'preview', ...config });
    const m = E.byId(s);
    for (const r of [...config.picks, ...config.exclude]) {
      const row = m[r.kind].get(r.id);
      check(
        row && (!r.columnId || m.ecColumns.get(r.columnId)?.tableId === row.tableId),
        '原交付范围中的对象已移除，请重新选择'
      );
    }
    for (const [field, k] of Object.entries(deliveryFields))
      if (config[field]) check(m[k].has(config[field]), E.labels[k] + '已移除，请重新选择');
    return config;
  }
  function deliveryReferences(data) {
    const links = new Map(),
      X = window.WorkspaceIO;
    for (const kind of ['ecModels', 'ecBindings', 'ecRows', 'ecScenarios', 'ecRules', 'ecStrategies']) {
      for (const r of data[kind] || []) {
        if (
          !r.objectId &&
          !r.edgeIds?.length &&
          !r.scaleLevelId &&
          !r.routeCaseId &&
          !r.routeRunId &&
          !r.behaviorPlanId
        )
          continue;
        X.translateEconomyContext({ ...r }, (k, id) => {
          links.set(token(k, id), { kind: k, id, name: X.labels[k] || k });
          return id;
        });
      }
    }
    return [...links.values()];
  }
  function deliveryDesign(s, raw) {
    const opt = deliveryOptions(s, raw),
      X = window.WorkspaceIO;
    const source = s.exchange?.source || X.currentSource?.();
    return X.exportData(s, 'economy', {
      scope: opt.scope,
      ids: opt.picks.map(deliveryKey),
      dependencies: opt.dependencies,
      exclude: opt.exclude.map(deliveryKey),
      source
    });
  }
  Object.assign(E, {
    historyOnly,
    deliveryDefaults,
    deliveryFormats,
    deliveryImages,
    deliveryKey,
    deliveryItem,
    deliveryFields,
    publicKinds,
    validSelection,
    translateDelivery,
    deliveryOptions,
    deliveryReferences,
    deliveryDesign
  });
})();

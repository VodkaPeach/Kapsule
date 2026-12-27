'use strict';
(() => {
  const E = window.EC,
    B = E.labUI,
    U = E.experimentUI,
    X = window.WorkspaceIO,
    { esc } = K;
  const { button, header, note, line, details, label, input, select } = B;
  const clean = (k) => 'data-key="' + k + '"';
  const choice = (cfg, k, title, options) =>
    label(title, select('deliverySetting', title, options, cfg[k] || '', clean(k)));
  const field = (cfg, k, title, attr = '') =>
    B.field(
      k,
      title,
      cfg[k] ?? '',
      'aria-label="' + esc(title) + '" data-lab-field="deliverySetting" ' + clean(k) + ' ' + attr
    );
  const check = (cfg, k, title) =>
    '<label class="ec-check"><input type="checkbox" data-lab-field="deliverySetting" ' +
    clean(k) +
    (cfg[k] ? ' checked' : '') +
    '>' +
    esc(title) +
    '</label>';
  const warn = (text) => '<p class="ec-warn" role="alert">' + esc(text) + '</p>';
  const key = E.deliveryKey;
  const dataKinds = ['items', ...E.collections];
  const type = (k) => (k === 'items' ? '胶囊' : E.labels[k] || k);
  const outputTables = ['csv', 'tsv', 'xlsx'],
    pictures = ['png', 'svg'],
    reports = ['pdf', 'md', 'html'];
  const picksRecords = (c) =>
    reports.includes(c.format) ||
    c.format === 'analysis' ||
    (pictures.includes(c.format) && c.figure === 'stat') ||
    (outputTables.includes(c.format) && !c.tableIdForReport);
  const usesDesign = (c) => c.format !== 'archive' && !E.historyOnly(c);
  const status = (s) =>
    '<div class="ec-delivery-status" role="status">' +
    (s.busy
      ? esc(s.progress || '正在生成文件…') + button('delivery-cancel', '取消生成', '', 'ec-link')
      : s.error
        ? warn(s.error)
        : s.message
          ? note(s.message)
          : '') +
    '</div>';
  const sample = () => button('delivery-example', '沉船交付示例');
  const name = (v, r) => {
    const m = v.sc.m,
      a = m[r.kind]?.get(r.id);
    if (!a) return '原对象已移除';
    const base = E.display(m, r.kind, a);
    const row = r.kind === 'ecCells' ? m.ecRows.get(a.rowId) : a;
    const prefix = m.ecTables.get(row?.tableId)?.name || m.ecModels.get(a.modelId)?.name;
    return (
      (prefix ? prefix + ' · ' : '') +
      base +
      (r.columnId ? ' · ' + (m.ecColumns.get(r.columnId)?.name || '列已移除') : '')
    );
  };
  function settings(v, st) {
    const c = st.cfg,
      { format: f } = c,
      sheet = outputTables.includes(f),
      graphic = pictures.includes(f),
      book = reports.includes(f),
      engine = f === 'engine';
    function target(key, caption, blank) {
      const k = E.deliveryFields[key],
        rows = k === 'ecBatches' ? v.d[k] : st.design?.[k] || v.d[k];
      if (!rows.length && !c[key]) return '';
      const pairs = B.blank(B.pairs(rows), blank);
      if (c[key] && !rows.some((r) => r.id === c[key])) pairs.push([c[key], '已移除或在范围外']);
      return choice(c, key, caption, pairs);
    }
    let html = field(c, 'name', '配置与文件名', 'maxlength="140"');
    if (graphic) html += choice(c, 'figure', '图纸内容', E.deliveryImages);
    if (engine)
      html +=
        field(c, 'engine', '目标引擎', 'placeholder="留空带上全部引擎对应"') +
        choice(c, 'values', '计算方式', { sampled: '保留规则并展开静态值', rules: '只交付计算规则' });
    if (sheet) html += target('tableIdForReport', '表格内容', '汇总配置和所选结果');
    if (graphic && c.figure === 'curve') html += target('curveIdForReport', '数值曲线', '范围内第一条曲线');
    if (usesDesign(c) && f !== 'workspace') {
      html += target('planIdForReport', '数值方案', '基础设计');
      if (
        !(graphic && c.figure === 'curve') &&
        (graphic ||
          c.modelIdForReport ||
          st.design?.ecOverrides.length ||
          st.design?.ecModels.some((m) => m.scaleLevelId))
      )
        html += target(
          'modelIdForReport',
          graphic ? '经济模型' : '属性与公式的计算情境',
          graphic ? '范围内第一个模型' : '共享基础值'
        );
      if (
        st.design?.ecCurves.length &&
        (!engine || c.values === 'sampled') &&
        (!graphic || c.figure === 'curve') &&
        (!sheet || !c.tableIdForReport)
      )
        html += field(c, 'segments', '曲线采样段数', 'type="number" min="1" max="100000"');
      if (book || engine || (sheet && !c.tableIdForReport))
        html += check(c, 'examples', engine ? '随附验证样例' : '包含单局推演示例');
      if (book || engine) html += check(c, 'includeNotes', '附上设计备注');
      if (engine && c.examples)
        html += field(
          { ...c, tolerance: c.tolerance ?? 1e-9 },
          'tolerance',
          '读数允许误差',
          'type="number" step="any" min="0"'
        );
    }
    if (picksRecords(c)) {
      html += target('batchIdForReport', '批量记录筛选', '全部独立实验');
      html +=
        field(c, 'samples', '样本或组合编号', 'placeholder="例如 2,4，留空只给摘要"') +
        check(c, 'detail', '附上所选样本的完整流水') +
        check(c, 'checks', '附上验证与经济检查');
      html += details(
        '统计指标 · ' + c.metrics.length,
        Object.entries(E.metrics)
          .map(
            ([k, title]) =>
              '<label class="ec-check"><input type="checkbox" data-lab-field="deliveryMetric" value="' +
              esc(k) +
              '"' +
              (c.metrics.includes(k) ? ' checked' : '') +
              '>' +
              esc(title) +
              '</label>'
          )
          .join('')
      );
    }
    const save =
      button('delivery-save', '保存配置', '', 'ec-primary') +
      (c.id ? button('delivery-save-as', '另存配置') : '');
    html +=
      '<div class="ec-error" role="alert"></div>' +
      line(save) +
      (c.id
        ? line(
            button('delivery-revert', '恢复已保存的设置', '', 'ec-link') +
              button('delivery-delete', '删除配置', '', 'ec-link')
          )
        : '');
    return { title: '交付设置', html: '<div class="ec-delivery-settings">' + html + '</div>' };
  }
  const pageSize = 32;
  function page(st, key, items, render) {
    const total = items.length,
      max = Math.ceil(total / pageSize) - 1,
      i = Math.max(0, Math.min(st.pages[key] || 0, max));
    return (
      items
        .slice(i * pageSize, (i + 1) * pageSize)
        .map(render)
        .join('') +
      (max > 0
        ? line(
            button('delivery-page', '上一页', i - 1, '', clean(key) + (i ? '' : ' disabled')) +
              esc(i + 1 + ' / ' + (max + 1)) +
              button('delivery-page', '下一页', i + 1, '', clean(key) + (i === max ? ' disabled' : ''))
          )
        : '')
    );
  }
  const row = (title, sub, action = '') =>
    '<div class="ec-delivery-row"><div><strong>' +
    esc(title) +
    '</strong>' +
    (sub ? '<span>' + esc(sub) + '</span>' : '') +
    '</div>' +
    action +
    '</div>';
  const toggle = (act, caption, r) => button(act, caption, key(r), 'ec-link');
  function picker(v, st) {
    const c = st.cfg,
      selected = new Set(c.picks.map(key)),
      k = st.kind;
    const options = E.publicKinds
      .filter((x) => v.d[x].length)
      .map((x) => [x, type(x) + ' · ' + v.d[x].length]);
    const q = st.filter.trim().toLowerCase(),
      rows = v.d[k].filter((a) => !q || name(v, { kind: k, id: a.id }).toLowerCase().includes(q));
    return (
      '<section class="ec-delivery-picker">' +
      header('添加到选区', button('delivery-picker', '完成')) +
      '<div class="ec-duo">' +
      select('deliveryKind', '对象类型', options, k) +
      input('deliveryFilter', '按名称查找', st.filter, 'type="search"') +
      '</div>' +
      (rows.length
        ? page(st, 'picker', rows, (a) => {
            const r = { kind: k, id: a.id };
            return row(
              name(v, r),
              '',
              selected.has(key(r)) ? toggle('delivery-remove', '移除', r) : toggle('delivery-add', '添加', r)
            );
          })
        : note('没有匹配的对象。')) +
      '</section>'
    );
  }
  function manifest(v, st) {
    const data = st.design,
      c = st.cfg;
    if (!data) return '';
    const external = data.ecScope?.external || [],
      links = E.deliveryReferences(data);
    const kinds = dataKinds.filter(
        (k) =>
          data[k]?.length &&
          (k !== 'ecDeliveries' || c.format === 'workspace') &&
          (c.format !== 'engine' || !['ecNodes', 'ecZones'].includes(k))
      ),
      count = kinds.reduce((n, k) => n + data[k].length, 0);
    const facts = U.facts([
      ['经济模型', data.ecModels.length],
      ['数值定义', data.ecDefinitions.length],
      ['随附胶囊', data.items.length],
      ['外部引用', external.length + links.length]
    ]);
    let html = facts;
    html += external.length
      ? warn('以下内容需原工程支持。工作区 JSON 可保留引用，补齐后再生成计算结果。') +
        page(st, 'external', external, (r) =>
          row(
            r.name,
            type(r.kind),
            c.exclude.some((a) => key(a) === key(r))
              ? toggle('delivery-restore', '恢复随附', r)
              : r.kind !== 'items'
                ? toggle('delivery-add', '加入选区', r)
                : ''
          )
        )
      : note(
          data.ecModels.length
            ? '已随附数值工作区内的计算依赖。'
            : '已随附数值工作区内的计算依赖。范围内没有独立经济模型。'
        );
    if (links.length) {
      const caption =
        c.format === 'workspace'
          ? '工作区 JSON 只带标识，换工程后请核对对应关系。'
          : c.format === 'engine'
            ? '引擎数据带上必要的外部读数。其他工作区的设计仍保留在原工程中。'
            : '报告按本工程的外部输入计算。';
      html += details(
        '关联其他工作区 · ' + links.length,
        note(caption) + page(st, 'context', links, (a) => row(a.name, a.id))
      );
    }
    if (c.exclude.length)
      html += details(
        '已排除 · ' + c.exclude.length,
        page(st, 'exclude', c.exclude, (r) =>
          row(name(v, r), type(r.kind), toggle('delivery-restore', '取消排除', r))
        )
      );
    if (st.list && kinds.length) {
      const current = kinds.includes(st.list) ? st.list : kinds[0],
        chosen = new Set(data.ecScope?.focus?.[current]);
      html += select(
        'deliveryList',
        '核对随附对象',
        kinds.map((k) => [k, type(k) + ' · ' + data[k].length]),
        current
      );
      html += page(st, 'manifest', data[current], (a) => {
        const r = { kind: current, id: a.id },
          focused = chosen.has(r.id);
        return row(
          name(v, r),
          focused ? '已选' : '',
          !focused && c.scope === 'selection' ? toggle('delivery-exclude', '排除', r) : ''
        );
      });
    } else if (count)
      html +=
        '<p class="ec-note">' +
        esc(
          kinds
            .filter((k) => !['items', 'ecDefinitions', 'ecModels'].includes(k))
            .map((k) => type(k) + ' ' + data[k].length)
            .join('　')
        ) +
        '</p>';
    return U.section(
      '随附内容 · ' + count,
      count ? button('delivery-list', st.list ? '收起明细' : '逐项查看', '', 'ec-link') : '',
      html,
      'ec-delivery-manifest'
    );
  }
  function records(st) {
    const selected = new Set(st.selected);
    const title = '历史记录 · 已选 ' + selected.size;
    const list = st.history?.filter(
      (r) => !st.cfg.batchIdForReport || r.engine !== 'experiments' || r.subject === st.cfg.batchIdForReport
    );
    const intro = note('按原设计和种子复查。保存配置时只记住筛选条件。');
    const action = button('delivery-refresh', '刷新', '', 'ec-link');
    const html = st.recordError
      ? warn(st.recordError)
      : !list
        ? note('正在读取本机记录…')
        : list.length
          ? page(st, 'history', list, (m) => {
              const category =
                m.kind === 'checkpoint'
                  ? '推演存档'
                  : { studies: '参数实验', comparisons: '候选试算', experiments: '批量实验' }[m.engine] ||
                    '实验';
              const sub = [
                category,
                new Date(m.time).toLocaleString('zh-CN'),
                m.kind === 'task' ? m.done + ' / ' + m.total + ' 次' : '',
                E.records.format(m.bytes)
              ]
                .filter(Boolean)
                .join(' · ');
              return row(
                m.name,
                sub,
                button(
                  'delivery-attach',
                  selected.has(m.id) ? '取消随附' : '随附',
                  m.id,
                  '',
                  'aria-pressed="' + selected.has(m.id) + '"'
                )
              );
            })
          : note('还没有匹配的记录。请先在连续推演中存档，或运行一次实验。');
    return U.section(title, action, intro + html, 'ec-delivery-records');
  }
  function scope(v, st) {
    const c = st.cfg;
    let html = '';
    if (usesDesign(c)) {
      const last =
        st.previous.length && c.scope === 'selection'
          ? button('delivery-previous', '添加上个选区 · ' + st.previous.length)
          : '';
      html +=
        '<section class="ec-delivery-scope">' +
        '<div class="ec-duo">' +
        choice(c, 'scope', '交付范围', { all: '整个数值工作区', selection: '组合选区' }) +
        (c.scope === 'selection'
          ? choice(c, 'dependencies', '依赖处理', { auto: '随附计算依赖', picked: '只带所选内容' })
          : '') +
        '</div>';
      if (c.scope === 'selection') {
        html += line(
          button('delivery-picker', '添加对象') +
            last +
            (c.picks.length ? button('delivery-clear', '清空选区', '', 'ec-link') : '')
        );
        html += page(st, 'picks', c.picks, (r) =>
          row(name(v, r), r.columnId ? '单元格' : type(r.kind), toggle('delivery-remove', '移除', r))
        );
      }
      if (c.format === 'workspace')
        html +=
          note('保留编辑所需的属性、备注和来源。组合选区只能合并。') +
          line(button('delivery-json', '比较快照或上次同步'));
      html += '</section>';
      if (st.picking && c.scope === 'selection') html += picker(v, st);
      if (st.problem) html += warn(st.problem);
      html += manifest(v, st);
    } else if (c.format === 'archive') {
      html += U.section(
        '完整工程',
        '',
        note(
          '包含所有工作区、胶囊、备注、素材和 ' +
            (v.s.snapshots || []).length +
            ' 个工程快照。浏览器中的推演记录可在「批量实验」或「参数实验」单独归档。'
        )
      );
    }
    if (picksRecords(c)) html += records(st);
    return html;
  }
  const heading = (st) =>
    '<div class="ec-delivery-title"><h2>' +
    esc(st.cfg.name || '未命名交付') +
    '</h2>' +
    button('delivery-settings', '设置', '', 'ec-mobile') +
    '</div><div class="ec-delivery-output">' +
    choice(st.cfg, 'format', '文件格式', E.deliveryFormats) +
    (st.busy ? '' : button('delivery-download', '下载文件', '', 'ec-primary')) +
    '</div>' +
    status(st);
  E.deliveryUI = {
    sample,
    settings,
    scope,
    heading,
    usesDesign,
    picksRecords,
    warn,
    page,
    name,
    row,
    status
  };
})();

'use strict';
(() => {
  const E = window.EC,
    B = E.labUI,
    D = E.deliveryUI,
    U = E.experimentUI,
    { esc } = K;
  const { line, button, details, note, nav, label, select, header } = B;
  const { warn, page, row } = D;
  const qty = (v, u = '') =>
    v == null ? '—' : typeof v === 'number' && !Number.isInteger(v) ? String(v) + u : E.reportValue(v, u);
  const resultNames = { fixed: '固定输入', seeded: '指定种子', statistical: '统计标准' };
  const pre = (raw) => {
    const s = typeof raw === 'string' ? raw : JSON.stringify(raw, null, 2),
      n = 70000;
    return (
      (s.length > n ? note('预览显示前 ' + n.toLocaleString('zh-CN') + ' 字，下载文件包含全部内容。') : '') +
      '<pre class="ec-delivery-raw" tabindex="0">' +
      esc(s.slice(0, n)) +
      '</pre>'
    );
  };
  function receipt(c) {
    const facts = c.readings?.find((r) => r.key === 'net');
    const detail = c.steps?.flatMap((step) =>
      step.receipts.map((r) =>
        [
          step.step + ' · ' + step.name,
          qty(r.raw, r.unit),
          E.roundingText(r),
          (r.later
            ? '待结算 '
            : r.unitRounded != null
              ? qty(r.unitRaw) + ' → ' + qty(r.unitRounded) + ' × ' + qty(r.units) + ' = '
              : '') + qty(r.total, r.unit)
        ].map(esc)
      )
    );
    const top = c.kind === 'seeded' ? note('种子 ' + c.seed + ' · 样本 ' + c.sample) : '';
    return (
      '<div class="ec-delivery-receipt">' +
      row(
        c.name,
        resultNames[c.kind],
        facts ? '<strong>' + esc(qty(facts.expected, facts.unit)) + '</strong>' : ''
      ) +
      top +
      (detail?.length ? U.table(['步骤', '取整前', '取整规则', '预期金额'], detail) : '') +
      (c.readings
        ? details(
            '核对读数 · ' + c.readings.length,
            U.table(
              ['读数', '预期结果', '允许误差'],
              c.readings.map((r) => [esc(r.name), esc(qty(r.expected, r.unit)), esc(String(r.tolerance))])
            )
          )
        : note(U.testText(c.criterion))) +
      '</div>'
    );
  }
  function enginePreview(st, file) {
    const checks = file.verification?.cases || [];
    const out = U.facts([
      ['经济模型', file.config.ecModels.length],
      ['验证样例', checks.length],
      ['动态规则与读数', file.dynamic.length],
      ['未验证', file.unverified.length]
    ]);
    const title = file.engine ? file.engine + ' 资源对应' : '胶囊资源对应';
    const links = page(st, 'mappings', file.capsules, (r) =>
      row(
        r.name,
        file.engine
          ? r.resource || '未对应'
          : r.resources.map((a) => a.engine + ' · ' + a.key).join('，') || '未对应',
        button('delivery-map', '设置', r.id, 'ec-link')
      )
    );
    const section = (name, rows, tag) =>
      rows.length
        ? details(
            name + ' · ' + rows.length,
            page(st, tag, rows, (r) => row(r.name, r.reason))
          )
        : '';
    return (
      '<section class="ec-delivery-engine">' +
      out +
      (file.unverified.length
        ? warn('有 ' + file.unverified.length + ' 项无法验证，未将缺失读数写成零。')
        : '') +
      section('未验证内容', file.unverified, 'failures') +
      '</section>' +
      (checks.length
        ? U.section(
            '验证样例',
            button('delivery-tab', '核对实际结果', 'compare', 'ec-link'),
            page(st, 'receipt', checks, receipt),
            'ec-delivery-cases'
          )
        : note('没有随附验证样例。')) +
      U.section(
        title,
        '',
        note('未对应 ' + file.unmapped.length + ' 个。资源标识与关卡设计共用。') + links,
        'ec-delivery-maps'
      ) +
      section('运行时计算', file.dynamic, 'dynamic') +
      details('查看引擎数据 JSON', pre(file))
    );
  }
  function sourceButton(r) {
    if (r.rowId && r.columnId)
      return button(
        'delivery-cell',
        '查看单元格',
        r.rowId,
        'ec-link',
        'data-column="' + esc(r.columnId) + '"'
      );
    if (r.definitionId) return nav('ecDefinitions', r.definitionId, '查看定义');
    if (r.bindingId) return nav('ecBindings', r.bindingId, '查看属性');
    if (r.ruleId) return nav('ecRules', r.ruleId, '查看操作');
    if (r.stockId) return nav('ecStocks', r.stockId, '查看库存');
    if (r.caseId) return nav('ecCases', r.caseId, '查看用例');
    if (r.curveId) return nav('ecCurves', r.curveId, '查看曲线');
    return r.modelId ? nav('ecModels', r.modelId, '查看模型') : '';
  }
  function compare(st, file) {
    if (!file?.verification?.cases.length)
      return U.section(
        '核对开发端实际结果',
        '',
        note('先选择引擎数据 JSON，在设置里随附验证样例。') + line(button('delivery-engine', '准备引擎数据'))
      );
    const title = '核对 ' + file.verification.cases.length + ' 个样例';
    const upload =
      '<label class="ec-btn ec-delivery-upload">读取结果文件<input type="file" data-lab-field="deliveryFile" accept=".json,application/json"></label>';
    const entry = U.section(
      title,
      button('delivery-template', '下载回填模板', '', 'ec-link'),
      note('将引擎实际读数填入模板，缺失值保留 null。统计用例填写原始观测值。核对不会修改设计。') +
        label(
          '开发端结果 JSON',
          '<textarea data-lab-field="deliveryText" spellcheck="false" autocapitalize="off" placeholder="粘贴结果或选择本机 JSON">' +
            esc(st.raw) +
            '</textarea>'
        ) +
        line(upload + button('delivery-compare', '逐项核对', '', 'ec-primary')) +
        (st.compareError ? warn(st.compareError) : ''),
      'ec-delivery-input'
    );
    const p = st.comparison;
    if (!p || p.revision !== file.verification.revision) return entry;
    const total = U.facts([
      ['一致', p.passed],
      ['不一致', p.failed],
      ['未验证', p.unverified]
    ]);
    const rows = p.rows.filter((r) => !st.filterResults || r.status === st.filterResults);
    const cells = page(st, 'diffs', rows, (r) => {
      const action = sourceButton(r);
      const summary =
        r.reason + ' · 允许误差 ' + r.tolerance + (r.proof ? ' · 有效 ' + r.proof.count + ' 次' : '');
      return (
        '<div class="ec-delivery-diff" data-verdict="' +
        r.status +
        '">' +
        row(r.name, summary, action) +
        '<div><b>' +
        E.deliveryOutcomes[r.status] +
        '</b>' +
        [
          '预期 ' + qty(r.expected, r.unit),
          '实际 ' + qty(r.actual, r.unit),
          '差值 ' + (r.delta > 0 ? '+' : '') + qty(r.delta, r.unit)
        ]
          .map((n) => '<span>' + esc(n) + '</span>')
          .join('') +
        '</div></div>'
      );
    });
    return (
      entry +
      U.section(
        '核对结果',
        button('delivery-verdict', '下载差异清单', '', 'ec-link'),
        total +
          select('deliveryVerdict', '结果筛选', { '': '全部读数', ...E.deliveryOutcomes }, st.filterResults) +
          cells,
        'ec-delivery-verdict'
      )
    );
  }
  function preview(v, st) {
    const c = st.cfg,
      f = c.format,
      data = st.preview;
    if (st.tab === 'compare' && f !== 'engine') return compare(st);
    if (st.problem) return warn(st.problem) + line(button('delivery-tab', '调整范围', 'scope'));
    if (f === 'archive') return D.scope(v, st);
    if (!data)
      return st.busy
        ? ''
        : note('选择需要的内容后重新预览。') + line(button('delivery-tab', '生成预览', st.tab));
    if (st.tab === 'compare') return compare(st, data);
    if (f === 'engine') return enginePreview(st, data);
    if (f === 'html') return '<div role="region" aria-label="离线报告预览" class="ec-delivery-reader"></div>';
    if (['pdf', 'png', 'svg'].includes(f)) {
      const i = Math.max(0, Math.min(data.length - 1, st.pages.figure || 0));
      const tools = line(
        button('delivery-page', '上一页', i - 1, '', 'data-key="figure"' + (i ? '' : ' disabled')) +
          esc(i + 1 + ' / ' + data.length) +
          button(
            'delivery-page',
            '下一页',
            i + 1,
            '',
            'data-key="figure"' + (i === data.length - 1 ? ' disabled' : '')
          )
      );
      return U.section(
        f === 'pdf' ? '分页文档' : '图纸',
        tools,
        '<div class="ec-delivery-picture">' +
          K.output.svg([data[i]], 1800) +
          '</div>' +
          note(f === 'png' && data.length > 1 ? '下载 ZIP，每页单独保存为 PNG。' : '可以滚动查看整张图纸。')
      );
    }
    if (['csv', 'tsv', 'xlsx'].includes(f))
      return (
        note('共 ' + (data.length - 1) + ' 行，预览前 50 行。') +
        U.table(
          data[0],
          data.slice(1, 51).map((r) => r.map(esc))
        )
      );
    return pre(data);
  }
  function prepare(v, st, records) {
    const c = E.deliveryOptions(v.s, st.cfg),
      f = c.format;
    if (f === 'archive') return;
    if (f === 'analysis') return E.analysisBundle(records, c);
    if (f === 'workspace') return st.design;
    if (f === 'engine') return E.engineDelivery(v.s, c, st.design);
    const book = E.deliveryReport(v.s, c, records, st.design);
    if (f === 'html') return E.readerData(book);
    if (f === 'md') return E.deliveryMarkdown(book);
    if (f === 'pdf') return E.documentPlates(book);
    if (['png', 'svg'].includes(f)) return E.deliveryPlates(book, c);
    return E.deliverySheet(book, c.tableIdForReport);
  }
  function mapping(v, st, id) {
    const a = v.sc.m.items.get(id);
    if (!a) return { title: '资源对应', html: note('此胶囊已移除') };
    const engine = st.cfg.engine.trim() || a.engineRefs?.[0]?.engine || '';
    return {
      title: '对应引擎资源',
      html:
        header(a.title) +
        note('这会更新工程中所有引用此胶囊的设计。其他引擎的对应保持原样。') +
        B.submit(
          'deliveryMapping',
          B.field('engine', '引擎名称', engine, 'required data-lab-field="deliveryEngine"') +
            B.field(
              'key',
              '外部资源标识',
              window.LD.engineKey(a, engine),
              'placeholder="留空将移除该引擎的对应"'
            ) +
            (a.engineRefs?.length ? note(a.engineRefs.map((r) => r.engine + ' · ' + r.key).join('，')) : '') +
            B.check('shared', '更新此共享胶囊的资源对应', false),
          '保存对应'
        )
    };
  }
  Object.assign(D, { preview, prepare, mapping });
})();

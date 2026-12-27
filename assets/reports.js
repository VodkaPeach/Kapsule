'use strict';
(() => {
  const { esc, button, output, platforms, archive } = K;
  const sections = ['未映射', '冲突与检查', '平台差异', '操作组合', '手指分布', '预期热力', '忽略记录'];
  const headers = [
    '类别',
    '控制方案',
    '场景',
    '平台',
    '设备',
    '胶囊',
    '胶囊 ID',
    '状态',
    '映射要求',
    '映射 ID',
    '映射目标',
    '输入结构',
    '输入位',
    '触发方式',
    '时长（秒）',
    '间隔（秒）',
    '条件引用',
    '条件文字',
    '优先级',
    '同键判定',
    '来源',
    '预期频率',
    '手指',
    '说明',
    '处理',
    '理由'
  ];
  function collect(opts) {
    const list = output.selectedPorts(opts),
      rows = [];
    for (const c of output.contexts(opts)) {
      const add = (category, p, id, rest) => {
        const item = c.item(id);
        rows.push({
          类别: category,
          控制方案: c.scheme.name,
          场景: K.sceneName(c.scheme, c.scene),
          平台: platforms[p] || '',
          设备: p ? output.caption(c, p) : '',
          胶囊: item?.title || '',
          '胶囊 ID': id || '',
          ...rest
        });
      };
      const include = (key) => opts['section' + key];
      const items = K.ordered(c);
      for (const it of items) {
        const id = it.id,
          requirement = K.requirement(c, id);
        for (const p of list) {
          const { rows: matches, status } = K.cell(c, id, p);
          const intent = { 状态: status, 映射要求: requirement.status };
          if (!matches.length && include(0)) add(sections[0], p, id, intent);
          for (const r of matches)
            add('映射', p, id, {
              ...intent,
              '映射 ID': r.id,
              映射目标: K.describe(c, r),
              输入结构: r.mode || '单输入',
              输入位: K.position(c, r),
              触发方式: [r.trigger, r.custom].filter(Boolean).join(' · '),
              '时长（秒）': r.duration,
              '间隔（秒）': r.interval,
              条件引用: r.refs?.map(c.title).join(' 且 '),
              条件文字: r.condition,
              优先级: r.priority,
              同键判定: r.policy || '互斥动作',
              来源: r.source
            });
        }
        if (include(2))
          add(sections[2], '', id, {
            说明: list
              .map((p) => {
                const cell = K.cell(c, id, p);
                return (
                  platforms[p] +
                  ' ' +
                  cell.status +
                  ' ' +
                  cell.rows.map((r) => K.position(c, r) + ' / ' + r.source).join('、')
                );
              })
              .join(' | ')
          });
      }
      if (include(1) || include(6))
        for (const r of K.checks(c)) {
          const i = r.resolution === '忽略' ? 6 : 1;
          if (include(i) && list.includes(r.platform))
            add(sections[i], r.platform, r.id, {
              状态: r.level,
              输入位: K.label(c, r.platform, r.key),
              说明: r.reason + ' · ' + r.advice,
              处理: r.resolution || '待处理',
              理由: r.note
            });
        }
      if (include(3))
        for (const g of K.combinations(c))
          if (list.includes(g.platform))
            add(sections[3], g.platform, '', {
              映射目标: g.name,
              输入位: g.inputs.join(' / '),
              说明: g.risks.join('、') || '未发现占用'
            });
      if (include(4) || include(5))
        for (const r of K.loads(c))
          if (list.includes(r.platform)) {
            const attrs = { '映射 ID': r.id, 输入位: K.label(c, r.platform, r.key), 手指: r.finger };
            if (include(4)) add(sections[4], r.platform, r.targets[0], attrs);
            if (include(5))
              add(sections[5], r.platform, r.targets[0], {
                ...attrs,
                预期频率: K.frequencies[r.frequency],
                说明:
                  '设计预设 · 距离 ' +
                  (r.distance ?? '—') +
                  ' · 输入位数 ' +
                  r.complexity +
                  (r.stick ? ' · 摇杆' : '')
              });
          }
    }
    return rows;
  }
  function columnName(index) {
    let name = '';
    for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) name = String.fromCharCode(65 + ((n - 1) % 26)) + name;
    return name;
  }
  function xlsx(table, sheetName = '操作说明') {
    const ns = 'http://schemas.openxmlformats.org';
    const types = ns + '/package/2006/content-types',
      rels = ns + '/package/2006/relationships',
      doc = ns + '/officeDocument/2006/relationships',
      main = ns + '/spreadsheetml/2006/main';
    const xml = table
      .map(
        (row, i) =>
          '<row r="' +
          (i + 1) +
          '">' +
          row
            .map(
              (value, j) =>
                Number.isFinite(value) ? '<c r="' + columnName(j) + (i + 1) + '" t="n"><v>' + value + '</v></c>' :
                '<c r="' +
                columnName(j) +
                (i + 1) +
                '" t="inlineStr"><is><t xml:space="preserve">' +
                esc(value)
                  .replace(/\r/g, '&#13;')
                  .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '') +
                '</t></is></c>'
            )
            .join('') +
          '</row>'
      )
      .join('');
    return archive.zip({
      '[Content_Types].xml': `<Types xmlns="${types}"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`,
      '_rels/.rels': `<Relationships xmlns="${rels}"><Relationship Id="rId1" Type="${doc}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
      'xl/workbook.xml': `<workbook xmlns="${main}" xmlns:r="${doc}"><sheets><sheet name="${esc(sheetName)}" sheetId="1" r:id="rId1"/></sheets></workbook>`,
      'xl/_rels/workbook.xml.rels': `<Relationships xmlns="${rels}"><Relationship Id="rId1" Type="${doc}/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`,
      'xl/worksheets/sheet1.xml': `<worksheet xmlns="${main}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" state="frozen"/></sheetView></sheetViews><cols><col min="1" max="26" width="22" customWidth="1"/></cols><sheetData>${xml}</sheetData><autoFilter ref="A1:${columnName(table[0].length - 1)}${table.length}"/></worksheet>`
    });
  }
  function report(opts) {
    const rows = collect(opts),
      table = [headers, ...rows.map((row) => headers.map((k) => String(row[k] ?? '')))];
    const name = K.ctx.state.meta.title + '-操作说明.';
    const file = (ext, body, type) =>
      archive.download(name + ext, new Blob([body], { type: type + ';charset=utf-8' }));
    if (opts.format === 'XLSX') return archive.download(name + 'xlsx', xlsx(table));
    if (opts.format === 'JSON')
      return file(
        'json',
        JSON.stringify({ type: 'kapsule-mapping-report', version: 1, rows }, null, 2),
        'application/json'
      );
    if (opts.format === 'CSV')
      return file(
        'csv',
        '\ufeff' + table.map((r) => r.map((v) => '"' + v.replaceAll('"', '""') + '"').join(',')).join('\r\n'),
        'text/csv'
      );
    const md = table.map(
      (r) =>
        '| ' + r.map((v) => esc(v).replaceAll('|', '&#124;').replace(/\r?\n/g, '<br>')).join(' | ') + ' |'
    );
    md.splice(1, 0, '|' + headers.map(() => '---').join('|') + '|');
    file('md', '# 操作说明\n\n' + md.join('\n'), 'text/markdown');
  }
  K.actions.report = () => {
    const f = output.watch(
      K.form(
        '映射表与检查报告',
        output.fields(K.ctx, true, false) +
          K.choice('format', '格式', ['Markdown', 'CSV', 'XLSX', 'JSON']) +
          '<small>操作数据不含可恢复的工程与素材。预期频率为设计预设。CSV 建议按文本导入。</small><div class="form-grid">' +
          sections
            .map(
              (name, i) =>
                '<label><input type="checkbox" checked name="section' + i + '">' + name + '</label>'
            )
            .join('') +
          '</div>',
        (d) => {
          try {
            report(d);
          } catch (e) {
            return e.message;
          }
        },
        [['export', '导出']]
      )
    );
  };
  K.panels.push(() =>
    K.$('#checks .map-row').insertAdjacentHTML('beforeend', button('report', '表格与报告'))
  );
  Object.assign(output, { collect, xlsx, columnName });
})();

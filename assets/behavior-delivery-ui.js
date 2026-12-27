'use strict';
(() => {
  const B = window.SB,
    { select, check, row, btn, primary, note, field, fill, section, heading } = B;
  const hints = {
    html: '单个 HTML 文件。浏览器可断网打开，原工程只读。',
    json: '交给开发读取，保留稳定标识和执行次序。需要回到编辑器合并时，请使用「导出 JSON」。',
    csv: '按章节排列的 UTF-8 表格，保留对象标识。',
    xlsx: '按章节排列的工作簿。公式保存为可阅读的文字。',
    md: '包括目录、图表说明、规则、依赖与待实现清单。',
    pdf: '自动生成目录、图表和分页说明，所有页面内嵌为图片。',
    png: '每页一张 PNG。多页时自动打包为 ZIP。',
    svg: '单个可缩放的矢量文件，按图表从上到下排列。'
  };
  const list = (key, items, ids, caption = (a) => a.name) =>
    '<div class="sb-delivery-list">' +
    items.map((r) => check(key, caption(r), !ids || ids.includes(r.id), r.id)).join('') +
    '</div>';
  function deliver(e,format) {
    const s = e.s,
      design = e.d;
    const selection = [...(e.view ? e.v.ids : e.ui.ids)];
    const scopes = [
      ['behaviorPlans', '选择方案'],
      ['all', '全部方案'],
      ['machines', '选择图表']
    ];
    if (selection.length) scopes.push(['selection', '当前选区 · ' + selection.length + ' 项']);
    const o = {
      ...B.deliveryDefaults,
      ...(format ? {format} : {}),
      ids: [e.plan.id],
      name: '',
      source: window.WorkspaceIO.currentSource(),
      theme: document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light',
      appendix: false
    };
    const d = B.dialog(
      '交付行为设计',
      '<div class="sb-delivery-columns"><div data-config></div><div data-preview></div></div><div role="alert"></div><div data-submit></div>',
      'ld-wide sb-delivery'
    );
    const $ = (q) => d.querySelector(q),
      body = $('.ld-content');
    let slice,
      previewId = e.machine?.id,
      busy = false,
      serial = 0;
    const picked = (key) => [...d.querySelectorAll('[name="' + key + '"]:checked')].map((t) => t.dataset.key);
    const remember = new Set();
    const group = (k, title, content, open = false) => section(title, content, remember.has(k) || open, k);
    const selected = () =>
      o.scope === 'all' ? design.behaviorPlans.map((p) => p.id) : o.scope === 'behaviorPlans' ? o.ids : [];
    const objectName = (r) => (B.find(design.behaviorPlans, r.planId)?.name || '') + ' / ' + r.name;
    const planGroups = () => design.behaviorPlans.map((p) => ({ id: p.id, name: p.name }));
    function choices() {
      const full = ['all', 'behaviorPlans'].includes(o.scope),
        html = o.format === 'html',
        image = ['png', 'svg'].includes(o.format),
        table = ['csv', 'xlsx'].includes(o.format);
      const live = html && full && o.mode === 'interactive',
        body = full && (!image || o.appendix);
      const rows = (k) => design[k].filter((r) => selected().includes(r.planId));
      const scenes = rows('behaviorScenes'),
        cases = rows('behaviorCases').filter((r) => !o.sceneIds || o.sceneIds.includes(r.sceneId));
      const mode =
        html && full
          ? select(
              'mode',
              '离线版本',
              [
                ['design', '设计浏览'],
                ['interactive', '交互推演']
              ],
              o.mode
            )
          : '';
      const include = (k, label) => check(k, label, o[k]);
      const charts = design.machines.map((m) => ({ name: objectName(m), id: m.id }));
      let htmlText =
        select('format', '导出格式', Object.entries(B.deliveryFormats), o.format) +
        mode +
        note(hints[o.format]) +
        select('scope', '交付范围', scopes, o.scope) +
        (o.scope === 'behaviorPlans'
          ? group(
              'plans',
              '随附方案 · ' + o.ids.length + ' / ' + design.behaviorPlans.length,
              list('ids', planGroups(), o.ids),
              true
            )
          : o.scope === 'machines'
            ? group(
                'charts',
                '随附图表 · ' + o.ids.length + ' / ' + charts.length,
                list('ids', charts, o.ids),
                true
              )
            : '');
      if (full)
        htmlText += select(
          'independent',
          '派生方案',
          [
            ['false', '保留继承与覆盖'],
            ['true', '合并为生效内容']
          ],
          String(o.independent)
        );
      if (!table && o.format !== 'json')
        htmlText += row(
          ...(o.format === 'md'
            ? []
            : [
                select(
                  'theme',
                  '主题',
                  [
                    ['light', '浅色'],
                    ['dark', '深色']
                  ],
                  o.theme
                )
              ]),
          select(
            'density',
            '信息密度',
            [
              ['small', '紧凑'],
              ['normal', '标准'],
              ['detail', '详细']
            ],
            o.density
          )
        );
      if (image || o.format === 'pdf')
        htmlText += select(
          'width',
          '宽度（像素）',
          ['1200', '1800', '2700', '3600'].map((v) => [v, v]),
          String(o.width)
        );
      if (image) htmlText += include('appendix', '附带说明与报告页');
      htmlText += group(
        'sections',
        '附带内容',
        row(include('notes', '备注'), include('capsules', '关联胶囊'), include('parameters', '参数与变量')) +
          (!image || o.appendix
            ? row(
                include('checks', '检查报告'),
                body ? include('levels', '关卡依赖') : '',
                body ? include('verification', '用例与验证报告') : '',
                body && rows('behaviorRecords').length ? include('history', '回看记录') : ''
              )
            : '') +
          note('省略图片、整工程快照和本机任务。关卡只列引用，不带地图。'),
        true
      );
      if (body && scenes.length)
        htmlText += group('scenes', '测试场景', list('sceneIds', scenes, o.sceneIds), live);
      if (body && o.verification && cases.length)
        htmlText += group('cases', '随附用例', list('caseIds', cases, o.caseIds));
      if (body && o.verification && rows('behaviorResults').length)
        htmlText += group('reports', '已保存的验证报告', list('resultIds', rows('behaviorResults'), o.resultIds));
      if (body && o.history && rows('behaviorRecords').length)
        htmlText += group(
          'history',
          '已保存的推演记录',
          list('recordIds', rows('behaviorRecords'), o.recordIds),
          true
        );
      if (live && slice && o.parameters) {
        const inputs = slice.behavior.behaviorInputs.filter((i) => slice.simulation.plans.includes(i.planId));
        const events = inputs.filter((i) => i.kind === 'event'),
          params = inputs.filter(B.adjustable);
        if (events.length)
          htmlText += group(
            'event',
            '允许注入的事件 · ' + slice.simulation.events.length,
            list('events', events, o.events, objectName)
          );
        if (params.length)
          htmlText += group(
            'params',
            '允许临时调整 · ' + slice.simulation.parameters.length,
            list('parametersAllowed', params, o.parametersAllowed, objectName)
          );
      }
      return (
        htmlText + field('name', '文件名称', o.name, 'text', '', 'maxlength="100" placeholder="默认使用方案名"')
      );
    }
    function preview() {
      const target = $('[data-preview]');
      if (!slice) {
        target.innerHTML = note('选择内容后可预览交付范围。');
        return;
      }
      const a = slice,
        b = a.behavior,
        html = o.format === 'html',
        live = html && o.mode === 'interactive';
      const charts = b.machines;
      const m = B.find(charts, previewId) || charts[0];
      previewId = m?.id;
      const graph = m && B.diagram(a, m);
      const canvas = graph
        ? '<svg role="img" aria-label="交付图表预览" viewBox="' +
          [graph.box.x, graph.box.y, graph.box.w, graph.box.h].join(' ') +
          '" style="background:' +
          B.plate.themes[o.theme].bg +
          '">' +
          graph.body +
          '</svg>'
        : note('所选范围没有可绘制的图表。');
      const lines = [b.behaviorPlans.length + ' 份方案', charts.length + ' 张图表', a.items.length + ' 枚胶囊'];
      if (live)
        lines.push(a.simulation.scenes.length + ' 个可启动场景', a.simulation.cases.length + ' 个可运行用例');
      if (a.records.length) lines.push(a.records.length + ' 份推演记录');
      if (a.reports.length) lines.push(a.reports.length + ' 份验证报告');
      const deps = b.behaviorPlans.filter((r) => !a.roots.includes(r.id));
      const picks = deps.length ? note('随附的依赖方案 · ' + deps.map((r) => r.name).join('、')) : '';
      const count = a.tasks.length;
      const output = html
        ? a.simulation.scenes.length
          ? '交互推演版 · HTML'
          : '设计浏览版 · HTML'
        : o.format === 'json'
          ? '通用行为数据'
          : o.format.toUpperCase();
      const graphView = graph
        ? select(
            'previewId',
            '查看图表',
            charts.map((c) => [c.id, objectName(c)]),
            m.id
          ) +
          canvas +
          note(graph.type + ' · ' + graph.caption)
        : canvas;
      target.innerHTML =
        heading(output) +
        note(lines.join(' · ')) +
        picks +
        graphView +
        a.notices.map(note).join('') +
        (count
          ? group('todo', '待实现与待接入 · ' + count, a.tasks.map((t) => note(t.reason)).join(''))
          : note('所选范围内没有待接入项。')) +
        (o.checks && a.checks.length
          ? group(
              'issues',
              '检查报告 · ' + a.checks.length,
              a.checks.map((c) => note(c.level + ' · ' + c.message)).join('')
            )
          : '');
    }
    function draw() {
      const previous = body.scrollTop;
      for (const el of d.querySelectorAll('details[open]')) remember.add(el.dataset.sbPart);
      let error = '';
      try {
        const image = ['png', 'svg'].includes(o.format) && !o.appendix;
        slice = B.deliverySlice(s, {
          ...o,
          mode: o.scope === 'all' || o.scope === 'behaviorPlans' ? o.mode : 'design',
          ...(image ? { sceneIds: [], history: false, verification: false, checks: false, levels: false } : {})
        });
      } catch (e) {
        slice = null;
        error = e.message;
      }
      $('[data-config]').innerHTML = choices();
      preview();
      $('[role=alert]').textContent = error;
      $('[data-submit]').innerHTML = row(
        note('在本机生成，原工程保持不变。'),
        fill,
        primary('download', '下载交付文件', 'download')
      );
      $('[data-sb=download]').disabled = !slice;
      body.scrollTop = previous;
    }
    d.onchange = (ev) => {
      const t = ev.target,
        k = t.name;
      if (!k || busy) return;
      if (k === 'previewId') {
        previewId = t.value;
        preview();
        return;
      }
      if (k === 'name') {
        o.name = t.value;
        return;
      }
      if (['ids', 'events', 'parametersAllowed', 'sceneIds', 'caseIds', 'resultIds', 'recordIds'].includes(k))
        o[k] = picked(k);
      else o[k] = k === 'independent' ? t.value === 'true' : t.type === 'checkbox' ? t.checked : t.value;
      if (k === 'scope') {
        o.ids =
          o.scope === 'behaviorPlans'
            ? [e.plan.id]
            : o.scope === 'machines'
              ? [e.machine?.id].filter(Boolean)
              : o.scope === 'selection'
                ? selection
                : [];
        if (!['behaviorPlans', 'all'].includes(o.scope)) o.mode = 'design';
      }
      if (['scope', 'ids'].includes(k))
        for (const key of ['events', 'parametersAllowed', 'sceneIds', 'caseIds', 'recordIds', 'resultIds'])
          delete o[key];
      if (k === 'sceneIds') delete o.caseIds;
      draw();
    };
    d.oninput = (ev) => {
      if (ev.target.name === 'name') o.name = ev.target.value;
    };
    d.onclick = async (ev) => {
      const cmd = ev.target.closest('[data-sb]')?.dataset.sb;
      if (cmd === 'cancelExport') {
        serial++;
        return;
      }
      if (cmd !== 'download' || busy || !slice) return;
      const ticket = ++serial;
      busy = true;
      $('[role=alert]').textContent = '';
      $('.sb-delivery-columns').inert = true;
      $('[data-submit]').innerHTML = row(
        '<span role="status" data-progress></span>',
        fill,
        btn('cancelExport', '取消导出', 'close')
      );
      const progress = (title, value, total) => {
        $('[data-progress]').textContent = title + ' · ' + value + ' / ' + total;
      };
      try {
        const name = o.name.trim() || slice.name;
        const result = await B.renderDelivery({ ...slice, name }, o, progress, () => ticket === serial && d.open);
        if (ticket !== serial || !d.open) return;
        K.archive.download(result.name, result.blob);
        $('[data-submit]').innerHTML = row(
          note('已请求下载 ' + result.name),
          fill,
          btn('download', '再次下载', 'download')
        );
      } catch (err) {
        if (!d.open) return;
        draw();
        $('[role=alert]').textContent = err.message;
      } finally {
        busy = false;
        $('.sb-delivery-columns').inert = false;
      }
    };
    draw();
  }
  B.modules.push((e) => {
    B.deliverFromProject = format => deliver(e,format);
    e.actions.deliver = () => deliver(e);
  });
})();

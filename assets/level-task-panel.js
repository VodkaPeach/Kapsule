'use strict';
(() => {
  const L = window.LD,
    { esc } = K;
  const { btn, primary, select, dialog, row, note, hook } = L;
  function install(e) {
    const { ui, actions } = e;
    function task(kind) {
      const X = window.WorkspaceIO;
      const issues = ui.report ? e.filterIssues(ui.report.issues) : [],
        results = [];
      for (const t of e.sc.d.cases)
        if (t.levelId === ui.levelId && ui.caseResults?.get(t.id)?.sc === e.sc) {
          for (const r of ui.caseResults.get(t.id).rows)
            results.push({
              caseId: t.id,
              seed: r.seed,
              status: r.status,
              reason: r.reason,
              actual: r.checks.map((a) => ({ id: a.expect.id, value: a.value, status: a.status }))
            });
        }
      const options = Object.entries(L.levelTasks).map(([id, v]) => [id, v.name]);
      const root = dialog(
        '关卡 AI 任务',
        row(
          select('task', '任务', options, kind),
          L.field('goal', '补充要求', '', 'text', 'placeholder="可留空"')
        ) +
          note(
            e.sc.level.name +
              ' · ' +
              issues.length +
              ' 条当前检查结果，' +
              results.length +
              ' 次用例结果。包含本关设计和必要定义，省略图片、走查记录、备注和快照。'
          ) +
          '<label class="ld-task-output">任务内容<textarea readonly spellcheck="false"></textarea></label>' +
          note('仅在本机生成。检查内容后，再自行交给外部 Agent。') +
          '<div class="ld-row ld-wrap">' +
          primary('copy', '复制任务', 'copy') +
          btn('file', '下载文本', 'download') +
          btn('apply', '粘贴返回内容', 'json') +
          '</div>',
        'ld-task-window'
      );
      const area = root.querySelector('textarea');
      const build = () => {
        const { model, trip } = e.chooseRun();
        area.value = L.makeTask(e.sc, {
          task: root.querySelector('[name=task]').value,
          goal: root.querySelector('[name=goal]').value,
          source: X.currentSource(),
          issues,
          results,
          playerId: ui.checkOptions?.playerId || model?.id,
          journeyId: trip?.id,
          seed: ui.checkOptions?.seed
        });
      };
      build();
      root.querySelector('select').onchange = build;
      root.querySelector('input').oninput = build;
      area.oncopy = () => X.rememberSource();
      L.bind(
        root,
        {
          copy: async () => {
            X.rememberSource();
            try {
              await navigator.clipboard.writeText(area.value);
              e.toast('任务已复制');
            } catch {
              area.focus();
              area.select();
              e.toast('内容已选中，请手动复制');
            }
          },
          file: () => {
            X.rememberSource();
            K.archive.download('关卡任务.txt', new Blob([area.value], { type: 'text/plain;charset=utf-8' }));
          },
          apply: () => {
            root.close();
            X.openImport();
          }
        },
        {}
      );
    }
    actions.levelTask = task;
    e.analysisTask = () => btn('levelTask', 'AI 分析与修复', 'json', 'analysis');
    e.caseTask = () => btn('levelTask', 'AI 生成用例', 'json', 'cases');
  }
  hook(
    L,
    'previewExtra',
    (c) => {
      const d = c.result.levelDesign,
        rows = [];
      for (const r of d.journeys)
        if (c.included.journeys.has(r.id) && (r.beats || r.curve))
          rows.push(
            r.name + ' · 节奏表 ' + (r.beats?.length || 0) + ' 段，主观曲线 ' + (r.curve?.length || 0) + ' 点'
          );
      for (const a of d.cases)
        if (c.included.cases.has(a.id))
          rows.push(
            a.name +
              ' · ' +
              (d.players.find((p) => p.id === a.playerId)?.name || '未指定模型') +
              ' · 种子 ' +
              a.seeds.map(L.seedText).join('、') +
              ' · ' +
              a.expects
                .map(
                  (v) =>
                    L.expectations[v.type] +
                    (v.key ? ' ' + v.key : '') +
                    (v.cmp ? ' ' + L.comparisons[v.cmp] + ' ' + v.value : '')
                )
                .join('，') +
              (a.enabled === false ? ' · 已停用' : '')
          );
      for (const r of d.runs)
        if (c.included.runs.has(r.id))
          rows.push(r.name + ' · 历史记录 · ' + r.model.name + ' · ' + L.fmt(r.result.time, 2) + ' 秒');
      for (const r of d.reviews)
        if (c.included.reviews.has(r.id))
          rows.push(r.name + ' · ' + (r.decision === 'ignore' ? '忽略' : '确认'));
      return rows.length
        ? '<details class="ld-plan-preview" open><summary>验证与节奏 · ' +
            rows.length +
            '</summary><ul>' +
            rows.map((a) => '<li>' + esc(a) + '</li>').join('') +
            '</ul></details>'
        : '';
    },
    'html'
  );
  L.modules.push(install);
})();

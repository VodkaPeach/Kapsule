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
      const sc = e.sc,
        a = X.rows(sc.s),
        records = sc.level ? e.walkRecords() : [],
        picked = e.picked().map((r) => r.id);
      a.areas = a.objects.filter((o) => o.kind === 'area');
      const options = Object.entries(L.levelTasks)
        .filter(([k]) => sc.level || k === 'create')
        .map(([id, v]) => [id, v.name]);
      const primaryTask = ['analysis', 'repair', 'cases'].includes(kind);
      const key =
        kind ||
        (!sc.level
          ? 'create'
          : picked.length === 1 && sc.raw.get(picked[0])?.kind === 'area'
            ? 'arrange'
            : 'custom');
      const root = dialog(
        '关卡 AI 任务',
        row(
          select('task', '任务', options, key),
          L.field('goal', '补充要求', '', 'text', 'placeholder="可留空"')
        ) +
          (ui.lastTask && ui.lastTask.source === X.currentSource()
            ? row(
                btn('resumeTask', '导入上次任务结果', 'json'),
                note(L.levelTasks[ui.lastTask.task].name + ' · 更多记录见工程 AI 任务')
              )
            : '') +
          '<div class="ld-task-scope io-list"></div>' +
          '<div class="ld-row ld-task-context">' +
          X.ui.box('includeNotes', '附带设计意图与备注') +
          X.ui.box('includeEngineRefs', '附带外部资源标识') +
          select(
            'walkRunId',
            '附带走查摘要',
            [
              ['', records.length ? '不附带' : '本关暂无走查记录'],
              ...records.map(({ run, label }) => [run.id, label])
            ],
            ''
          ) +
          '</div><div class="ld-task-manifest"></div>' +
          '<label class="ld-task-output">任务内容<textarea readonly spellcheck="false"></textarea></label>' +
          '<p class="ld-note ld-task-hint"></p>' +
          '<div class="ld-row ld-wrap ld-task-actions">' +
          primary('copy', '复制任务', 'copy') +
          btn('file', '下载文本', 'download') +
          btn('apply', '粘贴返回内容', 'json') +
          '</div>',
        'ld-task-window'
      );
      const $ = (s) => root.querySelector(s),
        area = $('textarea'),
        content = $('.ld-task-scope'),
        walk = $('[name=walkRunId]'),
        hint = $('.ld-task-hint'),
        summary = $('.ld-task-manifest');
      walk.disabled = !records.length;
      const scopeOptions = [
        ['levels', '本关'],
        ['areas', '指定区域'],
        ['selection', '当前选区'],
        ['floors', '空间层'],
        ['layers', '图层'],
        ['routes', '路线'],
        ['generators', '生成器'],
        ['triggers', '事件链'],
        ['players', '玩家模型'],
        ['journeys', '路线方案'],
        ['cases', '验证用例'],
        ['all', '关卡工作区']
      ];
      const initial =
        primaryTask || !picked.length
          ? 'levels'
          : picked.length === 1 && sc.raw.get(picked[0])?.kind === 'area'
            ? 'areas'
            : 'selection';
      const scope = { scope: initial, ids: initial === 'levels' ? [sc.level?.id] : picked };
      const task = () => $('[name=task]').value;
      const floors = new Set(sc.floors.map((f) => f.id));
      const listFor = (k) =>
        k === 'floors'
          ? sc.floors
          : (a[k] || []).filter((r) => (r.floorId ? floors.has(r.floorId) : r.levelId === ui.levelId));
      let packet,
        remove = false,
        items = new Set(a.items.map((i) => i.id));
      function build() {
        const { model, trip } = sc.level ? e.chooseRun() : {};
        const includeNotes = $('[name=includeNotes]').checked,
          includeEngineRefs = $('[name=includeEngineRefs]').checked;
        hint.textContent = '';
        try {
          packet = L.taskPacket(sc, {
            task: task(),
            scope,
            remove,
            includeNotes,
            includeEngineRefs,
            walkRun: records.find(({ run }) => run.id === walk.value)?.run,
            goal: $('[name=goal]').value,
            source: X.currentSource(),
            issues,
            results,
            playerId: ui.checkOptions?.playerId || model?.id,
            journeyId: trip?.id,
            seed: ui.checkOptions?.seed,
            itemIds: [...items]
          });
          area.value = packet.text;
          const data = packet.context;
          const omitted = ['图片', '快照'];
          if (!includeNotes) omitted.push('备注与说明');
          if (!includeEngineRefs) omitted.push('外部资源标识');
          if (!data.walkSummary) omitted.push('走查记录');
          hint.textContent =
            '在本机生成，核对后自行交给外部 AI。省略' +
            omitted.join('、') +
            '。' +
            (data.walkSummary ? '走查记录「' + data.walkSummary.name + '」仅附摘要。' : '');
          const needsModel =
            task() === 'cases' && (!data.data.players?.length || !data.data.journeys?.length);
          summary.innerHTML =
            L.scopeUI.manifest(data.data) +
            (needsModel ? note('生成用例需要玩家模型与方案。可将范围改为本关，或手动添加依赖。') : '') +
            note(
              (data.allowed.length
                ? '可修改 · ' + data.allowed.map((k) => X.labels[k]).join('、')
                : '仅分析，返回文字') +
                '。' +
                (data.issues.length ? '检查 ' + data.issues.length + ' 条。' : '') +
                (data.results.length ? '用例结果 ' + data.results.length + ' 条。' : '') +
                '共享胶囊只读。'
            );
        } catch (err) {
          packet = null;
          area.value = '';
          summary.innerHTML = note(err.message);
        }
        for (const b of root.querySelectorAll('[data-ld=copy],[data-ld=file],[data-ld=apply]'))
          b.disabled = !packet;
        $('[data-ld=apply]').hidden = task() === 'analysis';
      }
      function draw() {
        const type = task(),
          k = scope.scope;
        walk.closest('label').hidden = type === 'create';
        if (type === 'create') {
          walk.value = '';
          content.innerHTML =
            '<details class="ld-manifest"><summary>可复用的胶囊 · ' +
            items.size +
            ' / ' +
            a.items.length +
            '</summary>' +
            '<div class="io-row">' +
            btn('allItems', '全选') +
            btn('noItems', '清空') +
            '</div><div class="io-grid ld-task-items">' +
            a.items.map((o) => X.ui.box('taskItem', o.title, items.has(o.id), o.id)).join('') +
            '</div></details>';
        } else {
          const choose = !['all', 'selection', 'levels'].includes(k);
          const list = choose ? listFor(k) : [],
            maps = {};
          content.innerHTML =
            row(
              select('taskScope', '范围', scopeOptions, k),
              choose
                ? select(
                    'target',
                    X.scopeNames[k],
                    list.length
                      ? list.map((r) => [r.id, L.scopeUI.title(a, k, r, maps)])
                      : [['', '暂无可选内容']],
                    scope.ids[0] || ''
                  )
                : note(
                    k === 'selection'
                      ? '已选 ' + picked.length + ' 项'
                      : k === 'all'
                        ? '包含工程内全部关卡'
                        : sc.level.name
                  )
            ) +
            L.scopeUI.options(a, scope) +
            (L.levelTasks[type].change.includes('objects')
              ? X.ui.box('taskRemove', '允许提出移除对象，导入前逐项确认', remove)
              : '');
        }
        build();
      }
      root.addEventListener('change', (ev) => {
        const el = ev.target,
          k = el.name;
        if (k === 'task') {
          remove = false;
        } else if (k === 'taskScope') {
          L.scopeUI.clear(scope);
          scope.scope = el.value;
          const id = listFor(el.value)[0]?.id;
          scope.ids =
            el.value === 'selection'
              ? picked
              : el.value === 'levels'
                ? [ui.levelId]
                : el.value === 'all' || !id
                  ? []
                  : [id];
        } else if (['includeNotes', 'includeEngineRefs', 'walkRunId'].includes(k)) return build();
        else if (k === 'target') scope.ids = [el.value];
        else if (k === 'taskRemove') {
          remove = el.checked;
          return build();
        } else if (k === 'taskItem') {
          if (el.checked) items.add(el.value);
          else items.delete(el.value);
          content.querySelector('summary').textContent =
            '可复用的胶囊 · ' + items.size + ' / ' + a.items.length;
          return build();
        } else if (!L.scopeUI.change(scope, el)) return;
        draw();
      });
      content.onclick = (ev) => {
        const b = ev.target.closest('[data-less]');
        if (b) {
          scope.extend.splice(+b.dataset.less, 1);
          draw();
        }
      };
      $('[name=goal]').oninput = build;
      const remember = () => {
        if (!packet) return;
        X.rememberSource();
        const saved=K.taskJournal.level(packet,$('[name=goal]').value);
        if (packet.guard.permitted.length) ui.lastTask = packet.guard;
        return saved;
      };
      area.oncopy = remember;
      const selectAll = (v) => {
        items = new Set(v ? a.items.map((i) => i.id) : []);
        draw();
        content.querySelector('details').open = true;
      };
      L.bind(
        root,
        {
          allItems: () => selectAll(true),
          noItems: () => selectAll(false),
          copy: async () => {
            remember();
            try {
              await navigator.clipboard.writeText(area.value);
              e.toast('任务已复制');
            } catch {
              area.focus();
              area.select();
              e.toast('内容已选中，请手动复制');
            }
          },
          resumeTask: () => {
            root.close();
            X.openImport({ guard: ui.lastTask });
          },
          file: async () => {
            const text = area.value;
            await remember();
            K.archive.download('关卡任务.txt', new Blob([text], { type: 'text/plain;charset=utf-8' }));
          },
          apply: () => {
            remember();
            root.close();
            X.openImport({ guard: packet.guard });
          }
        },
        {}
      );
      draw();
    }
    L.openTask = task;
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

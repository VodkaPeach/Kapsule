'use strict';
(() => {
  const P = window.PG,
    X = window.WorkspaceIO;
  const { esc, btn, ib, row, heading, note, input, select, check, memo, dialog, bind, form } = P.ui;
  const scopes = P.kitScopes.filter((k) => k !== 'selection');
  async function lookupTask(id, source) {
    const task = await P.shelf('tasks', 'get', id);
    P.check(task && task.source === source && (!task.project || task.project === X.currentProject()), '此浏览器找不到本工程的原任务，请回到生成任务的工程审阅。');
    return task;
  }
  P.lookupTask = lookupTask;
  P.modules.push((e) => {
    P.openTask = e.actions.task = () => {
      const d = dialog('成长 AI 任务', '', 'pg-growth-task');
      const root = d.querySelector('.pg-content');
      const a = e.a.root || e.a;
      const source = X.currentSource(), project = X.currentProject();
      let history = [],
        selected,
        failed = '';
      function alert(message) {
        const box = root.querySelector('[role=alert]');
        if (box) box.textContent = message;
      }
      const taskSelect = () =>
        history.length
          ? select(
              'history',
              '本机任务记录',
              [['', '准备新任务'], ...history.map((t) => [t.id, t.name + ' · ' + t.request.slice(0, 36)])],
              selected?.id || ''
            )
          : '';
      function setup() {
        selected = null;
        const kind = e.d.growthTracks.some((t) => t.mode === 'experience')
          ? 'xp'
          : e.graph
            ? 'branch'
            : 'graph';
        root.innerHTML =
          '<div class="pg-row pg-wrap">' +
          taskSelect() +
          btn('doc', '查看 AI 规范', 'book') +
          '</div>' +
          '<form class="pg-task-builder">' +
          select(
            'kind',
            '任务',
            Object.entries(P.taskKinds).map(([k, t]) => [k, t.name]),
            kind
          ) +
          '<div data-scope></div><div data-objects></div><div data-permission></div>' +
          memo('request', '具体要求', '', 3) +
          note('只在本机准备文本与记录。复制或下载后，自行交给 AI。任务范围以本机记录为准。') +
          '<div role="alert" class="pg-warning">' +
          esc(failed) +
          '</div><div class="pg-row"><button class="pg-btn pg-primary" type="submit">生成任务</button></div></form>';
        const f = root.querySelector('form'),
          els = f.elements,
          box = (k) => f.querySelector('[data-' + k + ']');
        function scope() {
          const k = els.kind.value,
            preset = P.taskKinds[k];
          const dynamic = !['graph', 'xp', 'branch', 'curve', 'upgrades', 'inspect'].includes(k);
          const list = scopes.filter((s) => s !== 'growthVersions' && s !== 'growthTemplates');
          if (k === 'settlement') list.unshift('all');
          box('scope').innerHTML = dynamic
            ? select(
                'scope',
                '操作范围',
                list.map((s) => [s, P.exchangeScopes[s]]),
                preset.scope
              )
            : '';
          if (k === 'settlement' && !a.d.growthSettlements.length) els.scope.value = 'all';
          if (k === 'xp') {
            box('permission').innerHTML =
              '<div class="pg-row">' +
              input('from', '从哪一级', 20, 'number', '', 'required min="1" step="1"') +
              input('to', '到哪一级', 50, 'number', '', 'required min="1" step="1"') +
              '</div>' +
              note('仅允许修改所选体系的逐级经验需求。升级奖励、其他等级与共享曲线只读。');
          } else if (k === 'inspect') {
            box('permission').innerHTML = note('只请求路线分析报告，不接受修改。');
          } else {
            box('permission').innerHTML =
              '<details><summary>允许修改的字段与新增内容</summary>' +
              (preset.edit.length
                ? heading('已有对象的字段') +
                  '<div class="pg-permissions">' +
                  [...new Set(preset.edit)]
                    .map((key) => check('fields', P.taskFields[key] || key, k !== 'custom', key))
                    .join('') +
                  '</div>'
                : '') +
              (preset.create?.length
                ? heading('允许新增') +
                  '<div class="pg-permissions">' +
                  preset.create.map((key) => check('create', P.labels[key], k !== 'custom', key)).join('') +
                  '</div>'
                : '') +
              '</details>';
          }
          targets();
        }
        function targets() {
          const kind = els.kind.value,
            scope = els.scope?.value || P.taskKinds[kind].scope;
          if (scope === 'all') {
            box('objects').innerHTML = note(
              kind === 'graph'
                ? '可新建成长图和图内内容。已有成长图和胶囊只读。'
                : '可使用工作区内的规则和依赖。'
            );
            return;
          }
          const k = P.scopeKind(scope),
            rows = e.d[k].filter((r) => kind !== 'xp' || r.mode === 'experience');
          const ids = k === 'growthItems' ? [...e.ui.selected] : k === 'growthGraphs' ? [e.ui.graphId] : [];
          if (!ids.length && rows.length) ids.push(rows[0].id);
          box('objects').innerHTML =
            kind === 'xp'
              ? select(
                  'track',
                  '等级体系',
                  rows.map((r) => [r.id, r.name]),
                  ids[0] || ''
                )
              : heading(P.exchangeScopes[scope]) +
                '<div class="pg-picks">' +
                rows.map((r) => check('ids', P.scopeLabel(a, k, r), ids.includes(r.id), r.id)).join('') +
                '</div>';
          if (!rows.length)
            box('objects').innerHTML = note('请先创建' + P.labels[k] + '，或选择其他任务。', 'pg-warning');
        }
        els.kind.onchange = scope;
        box('scope').onchange = targets;
        scope();
        f.onsubmit = async (ev) => {
          ev.preventDefault();
          const values = new FormData(f),
            v = Object.fromEntries(values);
          try {
            const { record, text } = P.authorTask(e.s, {
              kind: v.kind,
              request: v.request,
              source,
              scope: v.scope,
              fields: v.kind === 'xp' ? undefined : values.getAll('fields'),
              create: values.getAll('create'),
              ids: v.track ? [v.track] : values.getAll('ids'),
              from: +v.from,
              to: +v.to
            });
            const task = { ...record, text, project };
            f.querySelector('[type=submit]').disabled = true;
            await P.shelf('tasks', 'put', task);
            history.unshift(task);
            if (d.open) show(task);
          } catch (err) {
            alert(err.message);
            f.querySelector('[type=submit]').disabled = false;
          }
        };
      }
      function show(task) {
        selected = task;
        root.innerHTML =
          taskSelect() +
          heading(task.name, ib('eraseTask', '移除任务记录', 'remove')) +
          note(task.request) +
          (task.kind === 'xp'
            ? note(
                '允许修改 ' + task.from + '–' + task.to + ' 级经验需求。其他等级、奖励和共享曲线默认拒绝。'
              )
            : note('只接受任务中列出的范围。越界修改会单独列出。')) +
          '<label class="pg-field"><span>交给 AI 的任务文本</span><textarea readonly rows="11" spellcheck="false">' +
          esc(task.text) +
          '</textarea></label>' +
          '<div class="pg-row pg-wrap">' +
          btn('copyTask', '复制任务', 'copy') +
          btn('downloadTask', '下载任务', 'download') +
          btn('freshTask', '新任务', 'add') +
          '</div>' +
          (task.kind === 'inspect'
            ? note('比较报告后，可另建修改任务。')
            : heading('收到回复后', btn('receive', '审阅回传', 'download', '', 'pg-primary'))) +
          '<div role="alert" class="pg-warning"></div>';
        root.scrollTop = 0;
      }
      bind(
        root,
        {
          doc: () => {
            d.close();
            e.actions.ai();
          },
          freshTask: setup,
          copyTask: async () => {
            const field = root.querySelector('textarea');
            try {
              await navigator.clipboard.writeText(field.value);
              alert('已复制任务');
            } catch {
              field.focus();
              field.select();
              alert('已选中任务文本，请手动复制。');
            }
          },
          downloadTask: () =>
            K.archive.download(
              selected.name + ' · 成长任务.txt',
              new Blob([selected.text], { type: 'text/plain;charset=utf-8' })
            ),
          receive: async () => {
            try {
              const t = await lookupTask(selected.id, X.currentSource());
              if (d.open) {
                d.close();
                X.openImport({ growthTask: t });
              }
            } catch (err) {
              alert(err.message);
            }
          },
          eraseTask: () =>
            form(
              '移除本机任务',
              note('移除后无法再核对这项任务的回传。已写入的成长设计会保留。'),
              () => {
                const id = selected.id;
                P.shelf('tasks', 'delete', id).then(
                  () => {
                    history = history.filter((t) => t.id !== id);
                    setup();
                  },
                  (err) => alert(err.message)
                );
              },
              '移除'
            )
        },
        {
          history: (id) => {
            const task = history.find((t) => t.id === id);
            if (task) show(task);
            else setup();
          }
        }
      );
      root.innerHTML = note('正在读取本机任务…');
      P.shelf('tasks')
        .then(
          (entries) => {
            history = entries.filter((t) => t.source === source && (!t.project || t.project === project)).sort((a, b) => b.time - a.time);
          },
          (err) => {
            failed = '本机任务记录不可用 · ' + err.message;
          }
        )
        .finally(() => {
          if (d.open) setup();
        });
    };
  });
})();

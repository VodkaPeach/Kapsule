'use strict';
(() => {
  const U = window.UID,
    X = window.WorkspaceIO,
    { esc, field, choice } = K;
  const { decide, button, line, grid, checkBox, bind } = U;
  const modes = Object.entries(U.taskKinds);
  const date = (time) => new Date(time).toLocaleString();
  const buttons = (k, title, items, selected = []) =>
    '<fieldset class="ui-pickset"><legend>' +
    esc(title) +
    '</legend>' +
    items.map(([id, name]) => checkBox(k, name, selected.includes(id), id)).join('') +
    '</fieldset>';
  const dom = (key, title) =>
    '<button type="button" class="text-btn" data-ui-io="' + key + '">' + esc(title) + '</button>';
  const visible = (node, on) => {
    node.hidden = !on;
    for (const el of node.querySelectorAll('input,select,textarea')) el.disabled = !on;
  };
  U.layoutTarget = (state, id) => {
    const r = U.find(state.uiDesign.uiLayouts, id);
    if (!r) return;
    const owner = r.kind === 'page' ? r.pageId : r.kind === 'hud' ? r.uiId : r.planId;
    for (const t of K.eachTarget(state, 'ui')) {
      if (t.kind !== r.kind || t.id !== r.nodeId || t.owner !== owner) continue;
      return {
        ...t,
        sheet: r.uiId || t.sheet,
        plan: r.planId || t.plan,
        game: r.gameId,
        device: r.deviceId,
        layout: r
      };
    }
  };
  U.editors.push((E) => {
    const { host, s } = E;
    const key = () => 'tasks/' + host.project();
    async function lookup(id, source) {
      const owner = host.project();
      const [items, progress] = await Promise.all([U.shelf(key()), K.taskJournal.read(owner, 'ui', id)]);
      const data = items.find((v) => v.id === id);
      U.check(
        owner === host.project() && data && data.record.source === source && data.record.status === 'open',
        '未找到本工程的界面任务。请回到创建任务的设备和工程。'
      );
      if (['applied', 'partial'].includes(progress?.status)) return { ...data.record, readOnly: true };
      U.check(!progress || ['open', 'review'].includes(progress.status), '本机任务已结束，请重新生成任务');
      return data.record;
    }
    U.lookupTask = lookup;
    function newTask(kind = 'edit') {
      const c = E.c,
        d = c.design;
      const initial = s.page
        ? 'uiPages'
        : s.view === 'flow'
          ? 'uiFlows'
          : s.view === 'feedback'
            ? 'uiFeedback'
            : 'uiPlans';
      const scope = d[initial].length ? initial : 'uiPlans';
      const opts = U.scopeOptions(c, true);
      const title = kind === 'fix' ? '修复当前画面的检查问题' : '';
      const f = decide(
        '新建界面任务',
        '<div class="ui-shelf ui-audit-builder">' +
          grid(choice('kind', '任务类型', modes, kind), field('name', '任务名称', title)) +
          U.note('goal', '希望改哪里，哪些内容需要保留', title) +
          '<div data-existing class="ui-copy-form">' +
          grid(
            choice('scope', '任务范围', opts, scope),
            choice('uiInclude', '可读取的内容', Object.entries(U.packages), 'linked')
          ) +
          '<div data-chosen>' +
          U.picks(c, scope) +
          '</div><div data-nodes></div>' +
          buttons('categories', '可修改的部分', Object.entries(U.categories), ['visual']) +
          '<details><summary>共享定义与只读资料</summary><div class="ui-copy-form"><div data-more></div>' +
          checkBox('shared', '允许修改共用控件和勾选的共享定义，将影响其他界面') +
          checkBox('bindings', '附带输入绑定供参考') +
          checkBox('capsules', '附带所用胶囊的属性供参考') +
          checkBox('remove', '允许删除可修改的对象和图层') +
          '</div></details></div>' +
          '<div data-create></div>' +
          line('图片、声音与字体文件不会放入任务。确认范围后在本机保存，复制或下载任务再自行发送。') +
          '</div>',
        (data, cmd, fd) => {
          const params = {
            ...data,
            source: X.currentSource(),
            shared: !!data.shared,
            remove: !!data.remove,
            bindings: !!data.bindings,
            capsules: !!data.capsules
          };
          for (const k of ['ids', 'categories', 'create', 'nodeIds', 'modify']) params[k] = fd.getAll(k);
          if (data.kind !== 'new' && data.scope !== 'all' && !params.ids.length) return '至少选择一项内容';
          params.targets = params.nodeIds;
          params.nodeIds = params.targets.map((v) => JSON.parse(v)[2]);
          const task = U.makeTask(c, params),
            item = {
              record: { ...task.record, project: host.project() },
              prompt: task.prompt,
              id: task.record.id,
              time: task.record.created
            };
          const group = key();
          X.rememberSource();
          U.shelf(group, 'put', item).then(() => {
            if (key() === group) prompt(item);
          });
        },
        '保存并核对任务'
      );
      const q = (k) => f.querySelector('[data-' + k + ']');
      function renderWhere() {
        const fd = new FormData(f),
          scope = f.elements.scope.value,
          ids = fd.getAll('ids');
        const list = scope === 'uiPlans' || scope === 'uiPages';
        const scenes = [['', '通用及所有场景'], ...U.names(d.gameScenes)];
        const context =
          scope === 'uiPlans'
            ? U.context(c.state, { sheet: ids[0], plan: U.find(d.uiPlans, ids[0])?.recommendedId })
            : c;
        const nodes =
          ids.length === 1 && list
            ? scope === 'uiPlans'
              ? U.nodes(context)
              : U.find(d.uiPages, ids[0]).nodes
            : [];
        const target = (v) => U.layerTarget(context, v);
        const selected = nodes.filter((v) => s.selected.includes(U.viewId(c, v))).map(target);
        q('nodes').innerHTML = list
          ? '<div class="ui-copy-form">' +
            choice('game', '可调整的场景', scenes, s.game || '') +
            (nodes.length
              ? buttons(
                  'nodeIds',
                  '指定图层，留空表示全部',
                  nodes.map((v) => [target(v), (v.hud ? '' : '控件 · ') + (v.label || v.type)]),
                  selected
                )
              : '') +
            line('指定场景后仅允许该场景的布局覆盖，共用按钮的通用位置保持不变。') +
            '</div>'
          : '';
        q('more').innerHTML = '';
        if (ids.length && scope !== 'all') {
          const payload = X.exportData(c.state, 'ui', {
            scope,
            ids,
            uiInclude: f.elements.uiInclude.value,
            light: true
          });
          const defs = [
            'uiStyles',
            'uiThemes',
            'uiDisplays',
            'uiCopyLinks',
            'uiWorlds',
            'uiComponents',
            'uiMotions'
          ].flatMap((k) =>
            k === scope ? [] : payload[k].map((v) => [X.token(k, v.id), X.labels[k] + ' · ' + v.name])
          );
          if (defs.length) q('more').innerHTML = buttons('modify', '可改的依赖', defs);
        }
      }
      function change() {
        const fresh = f.elements.kind.value === 'new';
        visible(q('existing'), !fresh);
        if (!fresh) renderWhere();
        const create = fresh
          ? ['uiPlans', 'uiPages', 'uiFlows', 'uiRoutes', 'uiComponents', 'uiStyles']
          : ['uiLayouts'];
        q('create').innerHTML =
          '<details ' +
          (fresh ? 'open' : '') +
          '><summary>可新增的内容</summary>' +
          buttons(
            'create',
            '对象类型',
            U.additions.map((k) => [k, X.labels[k]]),
            create
          ) +
          '</details>';
      }
      f.addEventListener('change', (e) => {
        const k = e.target.name;
        if (k === 'kind') change();
        if (k === 'scope') q('chosen').innerHTML = U.picks(c, e.target.value);
        if (['scope', 'ids', 'uiInclude'].includes(k)) renderWhere();
      });
      change();
    }
    function prompt(item) {
      const t = item.record;
      const f = decide(
        '核对任务 · ' + t.name,
        '<div class="ui-shelf">' +
          U.shelfNotice(key()) +
          line(
            U.taskKinds[t.kind] +
              ' · ' +
              t.read.length +
              ' 项可读 · ' +
              t.write.length +
              ' 项可改 · ' +
              t.create.length +
              ' 类可新增 · ' +
              (t.remove ? '允许范围内删除' : '不允许删除')
          ) +
          '<textarea data-prompt aria-label="界面任务内容" readonly>' +
          esc(item.prompt) +
          '</textarea>' +
          '<div class="ui-language-actions">' +
          dom('copy', '复制任务') +
          dom('download', '下载任务') +
          (item.closed
            ? line(K.taskJournal.labels[item.closed])
            : dom('return', '核对回传') + dom('compare', '并排比较候选')) +
          '</div><output></output></div>',
        null,
        '完成'
      );
      f.addEventListener('click', async (e) => {
        const key = e.target.closest('[data-ui-io]')?.dataset.uiIo;
        if (key === 'download') U.downloadFile(t.name + '.txt', item.prompt, 'text/plain;charset=utf-8');
        if (key === 'copy') {
          const output = f.querySelector('output');
          try {
            await navigator.clipboard.writeText(item.prompt);
            output.textContent = '已复制任务';
          } catch {
            f.querySelector('textarea').select();
            output.textContent = '已选中，请手动复制';
          }
        }
        if (['return', 'compare'].includes(key)) {
          f.parentElement.close();
          if (key === 'return') X.openImport({ uiTask: t });
          else compare(t);
        }
      });
    }
    function compare(t) {
      const input = (key) =>
        '<div class="ui-copy-form">' +
        U.note(key, '候选 ' + key.toUpperCase() + ' 的回传 JSON', '') +
        dom(key, '选择文件') +
        '</div>';
      const f = decide(
        '比较候选 · ' + t.name,
        '<div class="ui-shelf ui-rich-review">' +
          line(t.goal) +
          '<div class="ui-compare-grid">' +
          input('a') +
          input('b') +
          '</div></div>',
        (d) => {
          const data = [d.a, d.b].map((text) =>
            JSON.parse(text.trim().replace(/^```(?:json)?\s*|\s*```$/g, ''))
          );
          const result = data.map((doc) =>
            X.preview(host.get(), doc, { uiTask: t, source: X.currentSource() })
          );
          compareResults(t, data, result);
        },
        '预览两版'
      );
      f.onclick = (e) => {
        const id = e.target.closest('[data-ui-io]')?.dataset.uiIo;
        if (id) U.uploadJSON((data) => (f.elements[id].value = JSON.stringify(data, null, 2)), host.toast);
      };
    }
    function compareResults(t, data, results) {
      const contexts = results.map((c) => {
        const s = { ...t.view, view: 'preview' };
        if (t.kind === 'new') {
          s.sheet = c.result.uiDesign.uiPlans.find((v) => c.included.uiPlans.has(v.id))?.id;
          s.page = c.result.uiDesign.uiPages.find((v) => c.included.uiPages.has(v.id))?.id;
        }
        return U.context(c.result, s);
      });
      const text = results
        .map(
          (c, i) =>
            '<div><b>候选 ' +
            (i ? 'B' : 'A') +
            '</b> · ' +
            c.uiReview.rows.filter((v) => v.take).length +
            ' 项待接收 · 已排除 ' +
            c.denied.length +
            ' 项 · ' +
            c.conflicts.length +
            ' 项冲突' +
            (c.denied.length ? U.line(c.denied.join('、')) : '') +
            '</div>'
        )
        .join('');
      const f = decide(
        '并排比较 · ' + t.name,
        '<div class="ui-shelf ui-rich-review">' +
          U.revisionPair(...contexts, { before: '候选 A', after: '候选 B' }) +
          '<div class="ui-compare-grid">' +
          text +
          '</div>' +
          line('选定一版后逐项审阅，确认导入前不修改工程。') +
          '</div>',
        (d, k) => X.openData(data[k === 'a' ? 0 : 1], { uiTask: t }),
        [
          ['a', '审阅 A'],
          ['b', '审阅 B']
        ]
      );
      U.bindRevisionPair(f, ...contexts);
    }
    async function tasks() {
      const group = key(),
        owner = host.project();
      const [stored, journal] = await Promise.all([U.shelf(group), K.taskJournal.list(owner)]);
      if (group !== key()) return;
      const statuses = new Map(journal.filter((r) => r.area === 'ui').map((r) => [r.id, r.status]));
      const items = stored.map((item) => {
        const status = statuses.get(item.id) || 'open';
        return { ...item, status, closed: ['open', 'review'].includes(status) ? '' : status };
      });
      const list = items
        .map(({ record: t, status, closed }, i) =>
          U.entryRow(
            t.name,
            U.taskKinds[t.kind] + ' · ' + K.taskJournal.labels[status] + ' · ' + date(t.created),
            button('taskText', '内容', i) +
              (closed ? '' : button('taskReply', '回传', i) + button('taskPair', '比较', i)) +
              button('taskDelete', '删除', i)
          )
        )
        .join('');
      Object.assign(E.actions, {
        taskText: (i) => prompt(items[i]),
        taskReply: (i) => X.openImport({ uiTask: items[i].record }),
        taskPair: (i) => compare(items[i].record),
        taskDelete: (i) =>
          decide(
            '删除本机任务',
            line('删除「' + items[i].record.name + '」后，无法再按原任务核对回传。已接收的修改保持不变。'),
            () =>
              Promise.all([
                U.shelf(group, 'delete', items[i]),
                K.taskJournal.remove(owner, 'ui', items[i].id)
              ]).then(() => {
                if (group === key()) tasks();
              }),
            '删除'
          )
      });
      bind(
        decide(
          '界面 AI 任务',
          '<div class="ui-shelf">' +
            U.shelfNotice(group) +
            line('任务保留在这台设备和当前工程中。只有自行复制或下载后才会交给外部协作者。') +
            '<div class="ui-language-actions">' +
            modes.map(([id, title]) => button('newTask', title, id)).join('') +
            '</div>' +
            '<div class="ui-copy-form">' +
            (list || line('创建任务后，在这里核对回传的画面与交互。')) +
            '</div></div>',
          null,
          '完成'
        ),
        E
      );
    }
    U.openTask = () => newTask(E.c.design.uiPlans.length ? 'edit' : 'new');
    Object.assign(E.actions, { uiTasks: tasks, newTask });
  });
})();

'use strict';
(() => {
  const P = window.PG,
    X = window.WorkspaceIO;
  const { esc, btn, ib, row, heading, note, input, memo, form, select, check, pairs, bind, dialog } = P.ui;
  const tabs = { growthTemplates: '工程模板', personal: '个人模板', growthVersions: '成长图快照' };
  const when = (time) =>
    new Date(time).toLocaleString('zh-CN', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  const short = (value) =>
    value == null ? '—' : typeof value === 'object' ? JSON.stringify(value) : String(value);
  const summary = (entry) =>
    [P.exchangeScopes[entry.file.scope], entry.file.growthItems?.length + ' 项', when(entry.created)]
      .filter((v) => v !== 'undefined 项')
      .join(' · ');
  function diffHtml(differences) {
    if (!differences.length) return note('当前图和快照一致。');
    const counts = {};
    for (const r of differences) counts[r.action] = (counts[r.action] || 0) + 1;
    return (
      heading('从快照到当前图') +
      note(
        Object.entries(counts)
          .map(([k, n]) => k + ' ' + n)
          .join(' · ')
      ) +
      '<div class="pg-saved-diff">' +
      differences
        .map((r) => {
          const label = [r.action, X.labels[r.k], r.name, ...r.fields.map((f) => P.fieldLabel(r.k, f))].join(
            ' · '
          );
          return (
            '<details><summary>' +
            esc(label) +
            '</summary>' +
            (r.fields.length ? r.fields : [''])
              .map((f) => {
                const from = f ? r.from?.[f] : r.from,
                  to = f ? r.to?.[f] : r.to;
                return (
                  '<div>' +
                  esc(P.fieldLabel(r.k, f)) +
                  '</div><div class="pg-saved-pair"><code>' +
                  esc(short(from)) +
                  '</code><code>' +
                  esc(short(to)) +
                  '</code></div>'
                );
              })
              .join('') +
            '</details>'
          );
        })
        .join('') +
      '</div>'
    );
  }
  P.modules.push((e) => {
    const { ui, actions } = e;
    const source = () => X.currentSource();
    const commit = (plan) => {
      if (
        !e.edit((d, s) => {
          s.groups = plan.state.groups;
          s.items = plan.state.items;
          s.progression = plan.state.progression;
        }, false)
      )
        return false;
      if (plan.graphId) {
        ui.view = 'graph';
        ui.poses.delete(plan.graphId);
        e.open(plan.graphId, plan.selected);
      }
      return true;
    };
    e.newGraphTemplates = () =>
      e.d.growthTemplates
        .filter((t) => P.graphScopes.includes(t.file.scope) && t.file.growthGraphs.length === 1)
        .map((t) => [t.id, '工程模板 · ' + t.name]);
    e.applyGraphTemplate = (id, props, done) => {
      try {
        const t = e.a.growthTemplates.get(id);
        if (!t) return '请选择已有的工程模板';
        const plan = P.libraryPlan(e.s, t, { props });
        if (!commit(plan)) return '请先结束当前操作';
        done();
        if (plan.warnings.length) e.hint(plan.warnings.join('。'));
      } catch (err) {
        return err.message;
      }
    };
    function shelf(initial = 'growthTemplates', preferred = '') {
      const d = dialog('模板与快照', '', 'pg-shelf'),
        root = d.querySelector('.pg-content');
      const tabsBox = document.createElement('div');
      tabsBox.className = 'pg-verify-tabs';
      root.before(tabsBox);
      let tab = initial || 'growthTemplates',
        selected = '',
        personal = [],
        error = '',
        running = false;
      const version = () => tab === 'growthVersions',
        isPersonal = () => tab === 'personal';
      const list = () => (isPersonal() ? personal : e.d[tab]);
      const get = () => list().find((t) => t.id === selected);
      const store = async (method, value) => {
        running = true;
        error = '';
        try {
          if (method) await P.shelf('personal', method, value);
          personal = await P.shelf('personal');
          if (method === 'put') selected = value.id;
        } catch (err) {
          error = '无法使用本机模板库 · ' + err.message;
        }
        running = false;
        if (d.open) render();
      };
      function show(next) {
        tab = next;
        selected = '';
        error = '';
        if (isPersonal()) store();
        render();
      }
      function render() {
        const entries = [...list()].sort((x, y) => y.created - x.created);
        if (preferred && entries.some(t => t.id === preferred)) {
          selected = preferred;
          preferred = '';
        }
        if (!get())
          selected = entries.find((t) => P.versionGraph(t) === ui.graphId)?.id || entries[0]?.id || '';
        const active = get();
        tabsBox.innerHTML = Object.entries(tabs)
          .map(([k, v]) => btn('shelfTab', v, '', k, 'pg-flat', '', 'aria-pressed="' + (tab === k) + '"'))
          .join('');
        const add = version() ? '保存本图快照' : isPersonal() ? '保存个人模板' : '保存工程模板';
        root.innerHTML =
          heading(
            tabs[tab] + ' · ' + entries.length,
            btn('capture', add, 'add', '', 'pg-primary', '', version() && !e.graph ? 'disabled' : '')
          ) +
          (error
            ? note(error, 'pg-warning')
            : isPersonal()
              ? note('保存在此浏览器。跨工程使用时，逐一对应胶囊或新建。')
              : version()
                ? note('保存单图和当时的共享定义。恢复时保留当前胶囊，先备份本图。')
                : note('工程模板随工程保存。创建副本后，可以单独调整新图或沿用共享规则。')) +
          (!active
            ? note(
                running
                  ? '正在读取…'
                  : version()
                    ? '还没有快照。先打开成长图，保存一份当前设计。'
                    : '还没有模板。可以保存整张图、选定分支、等级体系或验证用例。'
              )
            : '<div class="pg-shelf-split"><div class="pg-shelf-list">' +
              entries
                .map(
                  (t) =>
                    `<button type="button" data-pg="pickArchive" data-value="${esc(t.id)}" aria-pressed="${t.id === selected}"><b>${esc(t.name)}</b><small>${esc(summary(t))}</small></button>`
                )
                .join('') +
              '</div><div class="pg-shelf-detail"></div></div>');
        if (!active) return;
        try {
          const f = active.file,
            a = P.index({ ...P.empty(), ...f }),
            origin = e.a.growthGraphs.get(P.versionGraph(active));
          const diff = version() && origin ? P.snapshotDiff(e.s, active) : [];
          const capChanges = diff.filter((r) => r.k === 'items');
          const details = root.querySelector('.pg-shelf-detail');
          const counts = P.collections
            .filter((k) => f[k]?.length)
            .map((k) => P.labels[k] + ' ' + f[k].length);
          details.innerHTML =
            heading(active.name, ib('eraseArchive', '删除' + (version() ? '快照' : '模板'), 'remove')) +
            (active.description ? note(active.description) : '') +
            (version()
              ? note(origin ? '当前成长图 · ' + origin.name : '来源成长图已不在当前工程，可以根据快照新建。')
              : note(counts.join(' · '))) +
            (f.growthGraphs?.length ? P.miniature(a, f.growthGraphs[0].id) : '') +
            '<div class="pg-row pg-wrap">' +
            (version()
              ? (origin ? btn('restoreArchive', '恢复本图', 'back', '', 'pg-primary') : '') +
                btn('useArchive', '据此新建', 'add')
              : btn('useArchive', '使用模板', 'add', '', 'pg-primary') +
                (isPersonal() ? '' : btn('keepPersonal', '存为个人模板', 'copy'))) +
            (isPersonal() ? '' : btn('exportArchive', '导出 JSON', 'json')) +
            '</div>' +
            (capChanges.length
              ? note(
                  '保留当前胶囊。与快照有差异的胶囊 · ' + capChanges.map((r) => r.name).join('、'),
                  'pg-warning'
                )
              : '') +
            (version() && origin ? diffHtml(diff) : '');
        } catch (err) {
          root.querySelector('.pg-shelf-detail').innerHTML =
            note(err.message, 'pg-warning') + btn('eraseArchive', '移除记录');
        }
      }
      function save() {
        const scope = version()
          ? 'growthGraphs'
          : ui.selected.size
            ? 'selection'
            : e.graph
              ? 'growthGraphs'
              : P.kitScopes.find((k) => e.d[P.scopeKind(k)].length) || 'growthGraphs';
        const a = e.a.root || e.a;
        const title = e.graph?.name || '成长设计';
        const f = form(
          version() ? '保存成长图快照' : '保存' + tabs[tab],
          (version()
            ? note(title + ' · ' + e.nodes.length + ' 项')
            : select(
                'scope',
                '保存内容',
                P.kitScopes.map((k) => [k, P.exchangeScopes[k]]),
                scope
              ) + '<div class="pg-kit-select"></div>') +
            input(
              'name',
              version() ? '快照名' : '模板名',
              title + (version() ? ' · 调整前' : ''),
              'text',
              '',
              'required'
            ) +
            memo('description', '说明', '', 2),
          (v, _, data) => {
            try {
              const ids = version()
                ? [ui.graphId]
                : v.scope === 'selection'
                  ? [...ui.selected]
                  : data.getAll('chosen');
              const t = P.capture(e.s, {
                name: v.name,
                description: v.description,
                version: version(),
                scope: v.scope || scope,
                ids,
                source: source()
              });
              if (isPersonal()) {
                store('put', t);
                return;
              }
              if (!e.edit((design) => design[tab].push(t), false)) return '请先结束当前操作';
              selected = t.id;
              render();
            } catch (err) {
              return err.message;
            }
          },
          '保存'
        );
        if (version()) return;
        function choices() {
          const scope = f.elements.scope.value,
            k = P.scopeKind(scope),
            rows = e.d[k];
          const ids =
            k === 'growthItems' ? [...ui.selected] : k === 'growthGraphs' ? [ui.graphId] : [rows[0]?.id];
          const content =
            scope === 'selection'
              ? note('当前选中 ' + ui.selected.size + ' 个成长项。')
              : rows.length
                ? '<div class="pg-picks">' +
                  rows.map((r) => check('chosen', P.scopeLabel(a, k, r), ids.includes(r.id), r.id)).join('') +
                  '</div>'
                : note('请先创建' + P.labels[k]);
          f.querySelector('.pg-kit-select').innerHTML = content;
        }
        choices();
        f.elements.scope.onchange = choices;
      }

      function use(restore = false) {
        const entry = get(),
          file = entry.file;
        const foreign = isPersonal() && file.source !== source();
        const graph = P.graphScopes.includes(file.scope);
        const canInsert = graph && !version() && file.growthGraphs?.length === 1;
        const items = file.items || [];
        const needMap =
          foreign || (!version() && items.some((r) => !e.a.items.has(P.binding(entry)('items', r.id))));
        let html = restore
          ? note(
              '恢复「' +
                e.a.growthGraphs.get(P.versionGraph(entry)).name +
                '」前会保存一份备份。共享胶囊沿用当前内容。'
            )
          : graph
            ? (canInsert
                ? select('graphId', '放置位置', [['', '新建成长图'], ...pairs(e.d.growthGraphs)], '')
                : '') +
              (file.growthGraphs?.length === 1
                ? input('name', '新成长图名称', entry.name)
                : note('将新建 ' + file.growthGraphs?.length + ' 张成长图。'))
            : '';
        if (graph && !version() && !foreign)
          html += check('independent', '复制为独立曲线、等级体系和成长规则');
        if (['growthSettlements', 'growthRetentions'].includes(file.scope))
          html += check('replaceRule', '替换相同对象和范围的已有规则');
        if (needMap && items.length) {
          html +=
            heading('对应胶囊', btn('allNew', '全部新建', 'add')) +
            note('只复用明确选择的胶囊，保留当前属性。');
          for (const [i, r] of items.entries()) {
            const candidates = e.s.items.filter(
              (v) => X.role(v, e.s.groups) === X.role(r, file.groups || [])
            );
            html += select(
              'cap' + i,
              r.title,
              [
                ['', '请选择对应胶囊'],
                ['@new', '新建独立胶囊'],
                ...candidates.map((v) => [
                  v.id,
                  [e.a.caption('groups', v.groupId), v.title, v.id.slice(-5)].filter(Boolean).join(' / ')
                ])
              ],
              foreign ? '' : P.binding(entry)('items', r.id)
            );
          }
        }
        const opt = { restore, version: version(), source: source(), foreign };
        const f = form(
          restore ? '恢复到快照' : version() ? '从快照新建' : '使用「' + entry.name + '」',
          html + '<div data-preview></div>',
          () => {
            const plan = update();
            if (!plan) return '请先处理上方提示';
            if (!commit(plan)) return '请先结束当前操作';
            d.close();
            e.toast(restore ? '已恢复并保存恢复前快照' : version() ? '已根据快照新建成长图' : '已使用模板');
          },
          restore ? '备份并恢复' : version() ? '新建成长图' : '确认使用'
        );
        function update() {
          const v = Object.fromEntries(new FormData(f)),
            preview = f.querySelector('[data-preview]');
          const name = f.querySelector('[name=name]')?.closest('label');
          if (name) name.hidden = !!v.graphId;
          const submit = f.querySelector('[type=submit]');
          try {
            const capsules = needMap ? Object.fromEntries(items.map((r, i) => [r.id, v['cap' + i]])) : {};
            if (needMap && items.some((r) => !capsules[r.id]))
              throw Error('请为每个胶囊选择对应对象或新建。');
            const plan = P.libraryPlan(e.s, entry, {
              ...opt,
              name: v.name?.trim(),
              independent: v.independent,
              graphId: v.graphId,
              capsules,
              replaceRule: v.replaceRule
            });
            const counts = P.collections
              .filter((k) => plan.inserted[k].length)
              .map((k) => P.labels[k] + ' ' + plan.inserted[k].length);
            preview.innerHTML =
              note(counts.join(' · ') || '该规则已经存在。') +
              plan.warnings.map((t) => note(t, 'pg-warning')).join('');
            submit.disabled = !counts.length;
            return counts.length ? plan : null;
          } catch (err) {
            submit.disabled = true;
            preview.innerHTML = note(err.message, 'pg-warning');
          }
        }
        bind(f, {
          allNew: () => {
            for (const [i] of items.entries()) f.elements['cap' + i].value = '@new';
            update();
          }
        });
        f.onchange = () => update();
        update();
      }
      bind(tabsBox, { shelfTab: show });
      bind(root, {
        capture: save,
        pickArchive: (id) => {
          selected = id;
          render();
        },
        useArchive: () => use(),
        restoreArchive: () => use(true),
        exportArchive: () => {
          d.close();
          X.openProgression({ scope: tab, ids: [selected] });
        },
        keepPersonal: () => {
          const entry = structuredClone(get());
          entry.id = P.id();
          entry.created = Date.now();
          tab = 'personal';
          store('put', entry);
        },
        eraseArchive: () =>
          form(
            '删除' + (version() ? '快照' : '模板'),
            note('删除「' + get().name + '」？已创建的内容会保留。'),
            () => {
              if (isPersonal()) store('delete', selected);
              else if (
                e.edit((design) => {
                  design[tab] = design[tab].filter((t) => t.id !== selected);
                }, false)
              )
                render();
            },
            '删除'
          )
      });
      show(tab);
    }
    P.openShelf = shelf;
    actions.shelf = shelf;
  });
})();

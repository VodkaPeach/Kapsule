'use strict';
(() => {
  const U = window.UID,
    X = window.WorkspaceIO;
  const { esc, choice, field } = K,
    { decide, line, grid, button, B, part, bind, checkBox } = U;
  const memory = new Map(),
    unavailable = new Set();
  let database;
  // Large personal templates and task prompts stay out of localStorage and out of project snapshots.
  function store() {
    return (database ??= new Promise((resolve, reject) => {
      const request = indexedDB.open('KapsuleInterfaceLibrary', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('entries', { keyPath: 'key' });
      request.onerror = () => reject(request.error);
      request.onsuccess = () => resolve(request.result);
    }));
  }
  async function shelf(group, operation = 'get', item) {
    try {
      if (unavailable.has(group)) throw Error('当前页面临时保存');
      const db = await store();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction('entries', operation === 'get' ? 'readonly' : 'readwrite');
        const dbs = tx.objectStore('entries');
        if (operation === 'put') dbs.put({ key: group + '/' + item.id, value: item });
        if (operation === 'delete') dbs.delete(group + '/' + item.id);
        const result = dbs.getAll(IDBKeyRange.bound(group + '/', group + '/\uffff'));
        tx.oncomplete = () => {
          const rows = result.result.map((v) => v.value).sort((a, b) => b.time - a.time);
          memory.set(group, rows);
          resolve(rows);
        };
        tx.onabort = () => reject(tx.error);
      });
    } catch {
      unavailable.add(group);
      let rows = memory.get(group) || [];
      if (item) rows = rows.filter((v) => v.id !== item.id);
      if (operation === 'put') rows.unshift(item);
      memory.set(group, rows);
      return rows;
    }
  }
  const notice = (group) =>
    unavailable.has(group) ? line('本机存储不可用，新内容只能保留到当前页面关闭。请先下载备份。') : '';
  function download(name, content, mime = 'application/json') {
    const blob = content instanceof Blob ? content : new Blob([content], { type: mime });
    const a = document.createElement('a');
    a.download = name.replace(/[\\/:*?"<>|]/g, '-');
    a.href = URL.createObjectURL(blob);
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  }
  function upload(callback, onError) {
    const el = document.createElement('input');
    el.type = 'file';
    el.accept = '.json,application/json';
    el.onchange = async () => {
      try {
        if (el.files?.[0]) await callback(JSON.parse(await el.files[0].text()));
      } catch (e) {
        onError(e.message);
      }
    };
    el.click();
  }
  const initial = (c, k) =>
    ({
      uiPlans: c.sheet?.id,
      uiPages: c.settings.page,
      uiFlows: c.settings.flowId,
      uiFeedback: c.settings.feedbackId
    })[k] || c.design[k]?.[0]?.id;
  function picks(c, scope, ids = []) {
    if (scope === 'all') return line('包括本工程的全部界面内容，请先核对范围。');
    const yes = ids.length ? ids : [initial(c, scope)];
    return (
      '<fieldset class="ui-pickset"><legend>选择内容</legend>' +
      (c.design[scope].map((v) => checkBox('ids', v.name, yes.includes(v.id), v.id)).join('') ||
        line('暂无可选内容。')) +
      '</fieldset>'
    );
  }
  function options(c, all = false) {
    return Object.entries(U.exchangeScopes).filter(([key]) => (key === 'all' ? all : c.design[key]?.length));
  }
  function entryRow(title, info, actions) {
    return (
      '<div class="ui-copy-slot"><div>' +
      esc(title) +
      '<small>' +
      esc(info) +
      '</small></div><div>' +
      actions +
      '</div></div>'
    );
  }
  function attach(E) {
    const { commit, host, s } = E;
    const saveVersion = () =>
      U.named(
        '保存方案快照',
        E.c.sheet.name + ' · ' + new Date().toLocaleDateString(),
        (name) => {
          commit((c) => U.saveVersion(c, name));
          host.toast('已保存方案快照');
        },
        line('保存当前界面方案与预览条件。恢复时保留共用控件和已有素材。')
      );
    function versions() {
      const entries = E.c.design.versions || [];
      const rows = entries
        .map((v) => {
          const owner = U.find(E.c.design.uiPlans, v.data.uiScope.ids[0]);
          return entryRow(
            v.name,
            (owner?.name || '原方案已删除') + ' · ' + new Date(v.time).toLocaleString(),
            button('compareVersion', '对比', v.id) +
              button('fromVersion', '从此新建', v.id) +
              button('dropVersion', '删除', v.id)
          );
        })
        .join('');
      bind(
        decide(
          '界面方案快照',
          '<div class="ui-shelf"><div class="ui-language-actions">' +
            button('saveVersion', '保存当前方案') +
            '</div><div class="ui-copy-form">' +
            (rows || line('还没有快照。可在修改地图、图层或配色前保存一版。')) +
            '</div></div>',
          null,
          '完成'
        ),
        E
      );
    }
    const version = (id) => U.find(E.c.design.versions, id);
    function dropVersion(id) {
      const v = version(id);
      decide(
        '删除方案快照',
        line('删除「' + v.name + '」？已创建的界面方案不受影响。'),
        () => commit((c) => (c.design.versions = c.design.versions.filter((r) => r.id !== id))),
        '删除'
      );
    }
    function compare(id) {
      const v = version(id),
        state = E.c.state,
        old = U.versionContext(state, v);
      const current = U.find(E.c.design.uiPlans, old.sheet.id);
      const diffs = U.compareVersion(state, v);
      U.describeChanges(diffs, X.rows(state), X.rows(old.state));
      const report = diffs
        .map(
          (r) =>
            '<div class="ui-change-row"><div>' +
            U.changeSummary(r) +
            '</div><span>' +
            esc(r.protected ? '保留当前' : U.categories[r.category]) +
            '</span></div>'
        )
        .join('');
      const f = bind(
        decide(
          '对比方案 · ' + v.name,
          '<div class="ui-rich-review">' +
            (current
              ? U.sceneOptions(old.state, old.settings)
              : line('原方案已删除，可以从这份快照新建独立方案。')) +
            '<div data-comparison></div>' +
            line(
              '下方按快照到当前的顺序比较。恢复前自动备份当前方案。共享控件、操作绑定、胶囊、素材和共用样式保留当前内容。'
            ) +
            '<div class="ui-language-actions">' +
            button('fromVersion', '从快照新建', id) +
            button('versions', '所有快照') +
            '<strong>' +
            diffs.length +
            ' 项差异</strong></div>' +
            (report ? '<div class="ui-change-list">' + report + '</div>' : '') +
            '</div>',
          () => {
            if (!current) return;
            const next = U.restoreVersion(state, v);
            commit((c, live) => {
              Object.assign(live, next);
              s.sheet = old.sheet.id;
              s.selected = [];
              s.page = '';
            });
            host.toast('已恢复「' + v.name + '」，恢复前的版本可在快照中找到');
          },
          current ? '备份并恢复' : []
        ),
        E
      );
      const preview = f.querySelector('[data-comparison]'),
        view = {};
      const settings = { ...old.settings };
      const show = () => {
        const a = U.context(old.state, { ...settings }),
          b = current ? U.context(state, { ...settings, preview: undefined }) : null;
        preview.innerHTML = U.revisionPair(a, b, { before: '快照', after: '目前设计' });
        U.bindRevisionPair(preview, a, b, view);
      };
      f.addEventListener('change', (e) => {
        const key = e.target.dataset.sceneKey;
        if (!key) return;
        settings[key] = e.target.value;
        if (key === 'previewId') delete settings.preview;
        show();
      });
      show();
    }
    function saveTemplate() {
      const c = E.c,
        k = s.page
          ? 'uiPages'
          : s.view === 'flow'
            ? 'uiFlows'
            : s.view === 'feedback'
              ? 'uiFeedback'
              : 'uiPlans';
      const scope = c.design[k].length ? k : 'uiPlans',
        v = U.find(c.design[scope], initial(c, scope));
      const f = decide(
        '保存界面模板',
        '<div class="ui-shelf ui-audit-builder">' +
          field('name', '模板名称', v?.name || '') +
          grid(
            choice('scope', '保存范围', options(c), scope),
            choice(
              'group',
              '保存位置',
              [
                ['project', '工程模板'],
                ['local', '个人模板 · 本机跨工程']
              ],
              'project'
            )
          ) +
          '<div data-choose>' +
          picks(c, scope) +
          '</div>' +
          choice(
            'uiInclude',
            '随附内容',
            Object.entries(U.packages).filter(([k]) => k !== 'only'),
            'linked'
          ) +
          checkBox('light', '只保存素材引用，不携带文件') +
          line(
            '创建出的页面和流程可以单独修改。工程模板复用当前胶囊、样式与素材，个人模板在创建时匹配依赖。'
          ) +
          '</div>',
        (d, cmd, fd) => {
          const ids = fd.getAll('ids');
          if (!ids.length) return '请选择要保存的内容';
          const entry = U.libraryEntry(c, {
            name: d.name,
            scope: d.scope,
            uiInclude: d.uiInclude,
            light: !!d.light,
            ids
          });
          if (d.group === 'local')
            shelf('templates', 'put', entry).then(() =>
              host.toast(unavailable.has('templates') ? '未能持久保存，请先下载模板' : '已存入个人模板')
            );
          else {
            commit((c) => (c.design.templates ??= []).unshift(entry));
            host.toast('已存入工程模板');
          }
        },
        '保存模板'
      );
      f.elements.scope.onchange = () => {
        const k = f.elements.scope.value;
        f.querySelector('[data-choose]').innerHTML = picks(c, k);
        f.elements.name.value = U.find(c.design[k], initial(c, k))?.name || '';
      };
    }
    async function templates() {
      const project = host.project();
      const local = await shelf('templates');
      if (project !== host.project()) return;
      const items = [
        ...(E.c.design.templates || []).map((entry) => ({ entry, local: true })),
        ...local.map((entry) => ({ entry, local: false }))
      ];
      const rows = items
        .map(({ entry: v, local }, i) =>
          entryRow(
            v.name,
            (local ? '工程' : '个人') +
              ' · ' +
              U.exchangeScopes[v.data.scope] +
              ' × ' +
              v.data.uiScope.ids.length,
            button('useTemplate', '创建', i) +
              button('exportTemplate', '下载', i) +
              button('dropTemplate', '删除', i)
          )
        )
        .join('');
      E.actions.useTemplate = (i) => use(items[i].entry, items[i].local);
      E.actions.exportTemplate = (i) => {
        const e = items[i].entry;
        download(e.name + '.ui-template.json', JSON.stringify(e, null, 2));
      };
      E.actions.dropTemplate = (i) => {
        const { entry: v, local: inProject } = items[i];
        decide(
          '删除界面模板',
          line('删除「' + v.name + '」？已创建的页面保持不变。'),
          () => {
            if (inProject)
              commit((c) => (c.design.templates = c.design.templates.filter((o) => o.id !== v.id)));
            else shelf('templates', 'delete', v).then(templates);
          },
          '删除'
        );
      };
      bind(
        decide(
          '界面模板',
          '<div class="ui-shelf">' +
            notice('templates') +
            '<div class="ui-language-actions">' +
            button('saveTemplate', '保存新模板') +
            button('loadTemplate', '导入个人模板') +
            '</div><div class="ui-copy-form">' +
            (rows || line('可以先保存一套背包页面或整条教学流程。')) +
            '</div></div>',
          null,
          '完成'
        ),
        E
      );
    }
    function loadTemplate() {
      upload(async (entry) => {
        U.check(
          U.validEntry(entry) && entry.type === 'kapsule-ui-template' && entry.version === 1,
          '请选择界面模板文件'
        );
        X.parse(entry.data);
        U.templateOptions(E.c.state, entry);
        entry.id = U.uid();
        entry.time = Date.now();
        await shelf('templates', 'put', entry);
        templates();
      }, host.toast);
    }
    function use(entry, inProject) {
      const c = E.c;
      const choices = U.templateOptions(c.state, entry, inProject);
      const lines = choices
        .map((v, i) =>
          choice(
            'match' + i,
            esc(X.labels[v.k] + ' · ' + v.name),
            [
              ['@new', '新建副本'],
              ...v.choices.map((o) => [o.id, X.name(o) + (o.id === v.suggested ? ' · 同名' : '')])
            ],
            v.selected
          )
        )
        .join('');
      const count = entry.data.uiScope.ids.length;
      const f = decide(
        '从「' + entry.name + '」创建',
        '<div class="ui-shelf">' +
          field('name', '新内容名称', entry.name + ' · 副本') +
          line(
            X.labels[entry.data.scope] +
              ' × ' +
              count +
              '。副本可独立修改。复用的样式和素材与原设计保持同步。'
          ) +
          (lines
            ? '<details ' +
              (inProject ? '' : 'open') +
              '><summary>匹配依赖 · ' +
              choices.length +
              ' 项</summary><div class="ui-compare-options">' +
              lines +
              '</div></details>'
            : '') +
          '<div data-forecast></div></div>',
        (d) => {
          if (!d.name.trim()) return '请填写名称';
          const out = build();
          const id = out.focus[0];
          commit((c, live) => {
            Object.assign(live, out.state);
            s.selected = [];
            if (out.scope === 'uiPlans') {
              s.sheet = id;
              s.page = '';
            }
            if (out.scope === 'uiPages') {
              s.page = id;
              s.tab = 'layers';
            }
            if (out.scope === 'uiFlows') {
              s.flowId = id;
              s.flowPick = '';
            }
            if (out.scope === 'uiFeedback') s.feedbackId = id;
            if (out.scope === 'uiComponents') s.tab = 'pieces';
          });
          if (out.scope === 'uiFlows') E.changeView('flow');
          if (['uiPages', 'uiPlans'].includes(out.scope)) E.changeView('canvas');
          if (out.scope === 'uiFeedback') E.changeView('feedback');
          host.toast('已创建「' + d.name.trim() + '」');
        },
        '创建'
      );
      function build() {
        const matches = Object.fromEntries(choices.map((v, i) => [v.key, f.elements['match' + i].value]));
        return U.applyTemplate(c.state, entry, { local: inProject, matches, name: f.elements.name.value });
      }
      const countPreview = () => {
        const preview = f.querySelector('[data-forecast]');
        try {
          const v = build();
          preview.innerHTML = line('将新增 ' + v.counts.新增 + ' 项，已有内容不变。');
        } catch (e) {
          preview.innerHTML = line(e.message);
        }
      };
      f.onchange = countPreview;
      countPreview();
    }
    U.openTemplate = use;
    U.openVersion = compare;
    Object.assign(E.actions, {
      versions,
      saveVersion,
      dropVersion,
      compareVersion: compare,
      fromVersion: (id) => use(version(id), true),
      templates,
      saveTemplate,
      loadTemplate
    });
    E.extend('pieces', () =>
      part('界面模板', B('templates', 'layers', '从模板创建') + B('saveTemplate', 'plus', '存为模板'))
    );
    E.extend('assets', () =>
      part(
        '版本与协作',
        B('versions', 'cases', '方案快照') +
          B('templates', 'layers', '界面模板') +
          B('uiTasks', 'json', 'AI 任务')
      )
    );
  }
  Object.assign(U, {
    shelf,
    shelfNotice: notice,
    downloadFile: download,
    uploadJSON: upload,
    picks,
    scopeOptions: options,
    entryRow
  });
  U.editors.push(attach);
})();

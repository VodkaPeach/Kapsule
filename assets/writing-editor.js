'use strict';
(() => {
  const G = window.GW;
  const { btn, tabs, esc, title, read, store, actions, dialog, input, stamp } = G.ui;
  const views = { library: '文案表', write: '写作', usage: '使用位置', review: '审核台' };
  // Do not open a writing or decision form from a read-only reference. The host also checks every commit.
  const editActions = new Set([
    'new', 'edit', 'new-usage', 'edit-usage', 'context', 'copy', 'restore-draft', 'edit-approve',
    'approve', 'return', 'reject', 'keep', 'comment', 'withdraw', 'confirm', 'restore', 'confirm-many',
    'batch-choice', 'fill', 'remove', 'paste', 'replace', 'import', 'sample',
    'new-chapter', 'insert-line', 'save-text', 'send-page', 'new-folder', 'move-folder', 'archive', 'unarchive'
  ]);
  const fresh = () => ({
    view: 'library',
    id: '',
    usage: '',
    revision: '',
    query: {},
    page: 0,
    sort: '',
    desc: false,
    detail: 'context',
    scroll: 0,
    fold: [],
    columnSet: '日常写作',
    language: '',
    variant: 'default'
  });
  function createEditor(host) {
    const nodes = Object.fromEntries(
      ['area', 'main', 'left', 'right', 'tools', 'stage', 'actions', 'foot', 'bottom'].map((k) => [
        k,
        document.getElementById('writing-' + k)
      ])
    );
    const { area, left, right, tools, stage, foot, bottom } = nodes;
    let project = '',
      activeView = '',
      saveTimer;
    const s = fresh(),
      handlers = {},
      selected = new Set();
    const c = {
      ...nodes,
      s,
      host,
      handlers,
      selected,
      views: { ...views },
      draw,
      change,
      go,
      choose,
      remember,
      dispatch,
      filter,
      askName,
      get p() {
        return host.get();
      },
      get w() {
        return host.get().writing;
      },
      get idx() {
        return G.index(host.get().writing);
      },
      get e() {
        return this.idx.entries.get(s.id);
      },
      get r() {
        return this.idx.revisions.get(s.revision);
      },
      get u() {
        return this.idx.usages.get(s.usage);
      },
      get lang() {
        return s.language || this.w.language;
      },
      get by() {
        return read('by', '');
      },
      get narrow() {
        return area.clientWidth <= 960;
      },
      latest: (key = s.id) => c.idx.newest(key, c.lang, s.variant),
      formal: (key = s.id) => c.idx.formal(key, c.lang, s.variant),
      toast: host.toast,
      showSide: (side) => host.reveal(side)
    };
    function key() {
      return 'position.' + project;
    }
    function remember() {
      if (!project) return;
      clearTimeout(saveTimer);
      s.scroll = stage.scrollTop;
      s.left = left.scrollTop;
      s.right = right.scrollTop;
      store(key(), capture(true));
    }
    function capture(forDisk = false) {
      const state = { ...s, scroll: stage.scrollTop, sideScroll: stage.scrollLeft };
      for (const plugin of G.plugins) plugin.capture?.(c, state, forDisk);
      return structuredClone(state);
    }
    function restore(point) {
      if (!point || typeof point !== 'object') return;
      Object.assign(s, point);
      if (!G.views[s.view]) s.view = 'library';
      for (const plugin of G.plugins) plugin.restore?.(c, point);
      activeView = '';
    }
    function reset() {
      clearTimeout(saveTimer);
      project = host.project();
      selected.clear();
      for (const k of Object.keys(s)) delete s[k];
      Object.assign(s, fresh());
      for (const plugin of G.plugins) plugin.reset?.(c);
      restore(read(key(), null));
      activeView = '';
    }
    function change(mutate, message, repaint = true) {
      const p = host.get();
      const next = G.change(p, mutate);
      host.commit(next);
      if (message) host.toast(message);
      if (repaint) draw();
      return next;
    }
    function choose(k, revision = '', usage = '') {
      if (k !== s.id) {
        right.scrollTop = 0;
        if (!(s.detail === 'references' && s.pins?.length) && (s.detail !== 'preview' || !s.previewPin))
          s.detail = 'context';
        s.previewRevision = '';
      }
      if (
        k !== s.id &&
        s.variant !== 'default' &&
        !c.idx.newest(k, c.lang, s.variant) &&
        !G.related?.(c.idx, 'variants', k).some((v) => v.key === s.variant)
      )
        s.variant = 'default';
      s.id = k || '';
      s.revision = revision || '';
      s.usage = usage || '';
    }
    function go(view, k, revision = '', usage = '') {
      c.endEdit?.();
      if (k !== undefined) choose(k, revision, usage);
      if (s.view !== view) {
        s.page = 0;
        s.scroll = 0;
        s.sideScroll = 0;
      }
      s.view = view;
      host.dismiss();
      draw();
    }
    function filter(query, view = 'library') {
      s.query = { ...query };
      s.page = 0;
      s.scroll = 0;
      activeView = '';
      c.resetQueue?.();
      if (view === 'review') choose('');
      go(view);
    }
    function askName(action, initial, fn) {
      dialog({
        title: action,
        content: input('name', '名称', initial, 'required maxlength="200"'),
        save(data) {
          G.check(data.name.trim(), '请填写名称');
          fn(data.name.trim());
        }
      });
    }
    function dispatch(action, k = '', ev, el) {
      if (editActions.has(action) && !K.canEdit('writing')) return;
      try {
        const result = handlers[action]?.(k, ev, el);
        if (action === 'row') protectActions(right);
        if (result?.catch) result.catch((e) => host.toast(e.message));
      } catch (e) {
        host.toast(e.message);
      }
    }
    function click(ev) {
      const el = ev.target.closest('[data-gw]');
      if (!el || el.disabled) return;
      if (
        el.tagName !== 'BUTTON' &&
        ev.target.closest('input,textarea,select,label,button,a,[contenteditable]')
      )
        return;
      dispatch(el.dataset.gw, el.dataset.key, ev, el);
    }
    for (const node of [area, tools]) node.addEventListener('click', click);
    for (const node of [left, right, stage])
      node.addEventListener(
        'scroll',
        () => {
          if (!area.hidden) {
            clearTimeout(saveTimer);
            saveTimer = setTimeout(remember, 200);
          }
        },
        { passive: true }
      );
    function showActiveTab() {
      if (area.hidden || !tools.clientWidth) return;
      const tab = tools.querySelector('[aria-pressed=true]');
      if (tab) {
        const rect = tab.getBoundingClientRect(),
          frame = tools.getBoundingClientRect();
        if (rect.right > frame.right) tools.scrollLeft += rect.right - frame.right;
        if (rect.left < frame.left) tools.scrollLeft += rect.left - frame.left;
      }
    }
    new ResizeObserver(showActiveTab).observe(tools);
    function protectActions(root) {
      if (!host.locked()) return;
      for (const button of root.querySelectorAll('button[data-gw]'))
        if (editActions.has(button.dataset.gw)) button.disabled = true;
    }
    function draw() {
      if (area.hidden) return;
      if (project !== host.project()) reset();
      const pos =
        activeView === s.view
          ? [stage.scrollTop, stage.scrollLeft, left.scrollTop, right.scrollTop]
          : [s.scroll, s.sideScroll, s.left, s.right];
      if (!G.views[s.view] || G.views[s.view].visible?.(c) === false) s.view = 'library';
      if (s.language && G.activeLanguages && !G.activeLanguages(c).some((v) => v.id === s.language))
        s.language = '';
      if (s.id && !c.e) choose('');
      if (s.revision && !c.r) s.revision = '';
      if (s.usage && !c.u) s.usage = '';
      for (const k of selected) if (!c.idx.entries.has(k)) selected.delete(k);
      activeView = s.view;
      area.dataset.view = s.view;
      const views = Object.fromEntries(
        Object.entries(c.views).filter(([id]) => G.views[id] && G.views[id].visible?.(c) !== false)
      );
      tools.innerHTML = tabs('view', views, s.view);
      showActiveTab();
      const view = G.views[s.view];
      const result = view.render(c);
      nodes.actions.innerHTML = result.toolbar || '';
      stage.innerHTML = result.body;
      left.innerHTML = view.sidebar?.(c) || G.sidebar(c);
      right.innerHTML = G.inspector(c);
      bottom.innerHTML = result.bottom || '';
      bottom.hidden = !result.bottom;
      foot.innerHTML =
        `<span>${esc(host.locked() ? '只读参考' : result.foot || '')}</span>` +
        actions(
          c.e ? btn('aside', '详情', 'right', 'gw-mobile') : '',
          ...G.plugins.map((plugin) => plugin.foot?.(c) || ''),
          btn('signature', c.by ? '审阅者 · ' + c.by : '设置署名')
        );
      view.bind?.(c);
      for (const plugin of G.plugins) plugin.draw?.(c);
      protectActions(area);
      stage.scrollTop = pos[0] || 0;
      stage.scrollLeft = pos[1] || 0;
      left.scrollTop = pos[2] || 0;
      right.scrollTop = pos[3] || 0;
      remember();
    }
    function locate(target, from) {
      const { id, kind } = target;
      const r = kind === 'revisions' && c.idx.revisions.get(id),
        u = kind === 'usages' && c.idx.usages.get(id),
        e = kind === 'entries' && c.idx.entries.get(id);
      if (!r && !u && !e) return false;
      c.resetQueue?.();
      s.query = {};
      s.page = 0;
      if (r) {
        s.reviewList = false;
        go('review', r.entryId, r.id);
      } else if (u) go('usage', u.entryId, '', u.id);
      else go('library', e.id);
      c.focusRow?.(id, kind);
      return true;
    }
    function leave() {
      if (!project) return;
      c.endEdit?.();
      for (const plugin of G.plugins) plugin.leave?.(c);
      remember();
      activeView = '';
    }
    function imported(ctx) {
      if (c.resumeQueue?.(ctx)) {
        for (const plugin of G.plugins) plugin.imported?.(c, ctx);
        return;
      }
      const item = ctx.rows.find((v) => v.selected && v.kind === 'texts');
      s.query = {};
      c.resetQueue?.();
      s.page = 0;
      if (item) {
        const r = c.idx.all(item.entryId).at(-1);
        s.view = 'review';
        choose(item.entryId, r?.id);
      } else {
        s.view = 'library';
        choose(ctx.rows.find((v) => v.selected)?.entryId);
      }
      for (const plugin of G.plugins) plugin.imported?.(c, ctx);
    }
    Object.assign(handlers, {
      view: (k) => go(k),
      aside: host.reveal,
      signature: () =>
        askName('本机审阅者署名', c.by, (name) => {
          store('by', name);
          draw();
        }),
      home: () => filter({}),
      sample: () => window.WorkspaceIO.openData(G.sample()),
      export: () => window.WorkspaceIO.openWriting(),
      import: () => window.WorkspaceIO.openImport(),
      locate: (k) => host.locate(k),
      detail: (k) => {
        s.detail = k;
        draw();
      },
      review: (k) => {
        const r = c.idx.revisions.get(k);
        if (r) go('review', r.entryId, k);
      },
      choose: (k) => {
        choose(k);
        draw();
      },
      usage: (k) => {
        const u = c.idx.usages.get(k);
        if (u) go('usage', u.entryId, '', u.id);
      }
    });
    for (const plugin of G.plugins) plugin.setup?.(c);
    window.addEventListener(
      'keydown',
      (ev) => {
        if (
          area.hidden ||
          !K.acceptsKey('writing', ev) ||
          ev.isComposing ||
          ev.keyCode === 229 ||
          ev.defaultPrevented ||
          document.querySelector('dialog[open]') ||
          document.querySelector('#app').inert
        )
          return;
        for (const plugin of G.plugins) if (plugin.key?.(c, ev)) return;
      },
      true
    );
    matchMedia('(max-width: 960px)').addEventListener('change', () => {
      if (!area.hidden && !c.endEdit) draw();
    });
    window.addEventListener('pagehide', () => {
      if (!area.hidden) leave();
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && !area.hidden) remember();
    });
    return {
      draw,
      reset,
      leave,
      locate,
      capture,
      restore,
      openFile: G.openFile,
      imported,
      current() {
        const revision = s.view === 'review' && !s.reviewList && c.r;
        const usage = s.view === 'usage' && c.u;
        const entry = c.idx.entries.get(revision?.entryId || usage?.entryId || s.id);
        if (!usage && (!entry || entry.deleted)) return;
        const kind = revision ? 'revisions' : usage ? 'usages' : 'entries';
        const name = usage?.name || entry?.title || '未命名条目';
        return K.paneObject(kind, revision || usage || entry, [usage?.owner, ...(entry?.refs || [])], {
          name: revision ? name + ' · V' + revision.number : name,
          entryId: entry?.id
        });
      },
      useCapsule(ref) {
        const capsule = c.p.items.find(r => r.id === ref);
        if (!capsule) return;
        const entry = c.e;
        const options = [
          ['find', '查找关联文案'],
          ['new', '新建关联文案']
        ];
        if (entry && !entry.deleted && !entry.archived && !entry.refs.includes(ref))
          options.push(['entry', '关联当前条目 · ' + (entry.title || '未命名条目')]);
        const current = c.w;
        K.form(
          '在文案策划中使用「' + capsule.title + '」',
          K.choice('use', '用途', options, 'find'),
          ({ use }) => {
            if (c.w !== current || !c.p.items.some(r => r.id === ref)) return '工程已变化，请重新选择';
            if (use === 'find') return filter({ ref });
            if (!K.canEdit('writing')) return;
            c.editEntry(use === 'entry' ? entry.id : '', { placeRef: ref, details: true });
          },
          [['ok', '继续']]
        );
      },
      fromCapsule(ref) {
        choose('');
        s.view = 'library';
        s.query = { ref };
        s.page = 0;
      },
      selection: () => (selected.size ? [...selected] : s.id ? [s.id] : [])
    };
  }
  G.createEditor = createEditor;
})();

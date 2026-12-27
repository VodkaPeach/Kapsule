'use strict';
(() => {
  const E = window.EC,
    { esc, options } = K,
    { uid } = window.WorkspaceIO,
    F = E.forms,
    U = E.ui;
  const button = (act, title, id = '', cls = '', more = '') =>
    '<button type="button" class="ec-btn ' +
    cls +
    '" data-lab="' +
    act +
    '" data-id="' +
    esc(id) +
    '" ' +
    more +
    '>' +
    esc(title) +
    '</button>';
  const select = (act, title, pairs, value, extra = '') =>
    '<select data-lab-field="' +
    act +
    '" title="' +
    esc(title) +
    '" aria-label="' +
    esc(title) +
    '" ' +
    extra +
    '>' +
    options(Array.isArray(pairs) ? pairs : Object.entries(pairs), value) +
    '</select>';
  const line = (html) => '<div class="ec-actions">' + html + '</div>';
  const toolrow = (html) => '<div class="ec-lab-tools">' + html + '</div>';
  const header = (title, controls = '') =>
    '<div class="ec-head"><h3>' + esc(title) + '</h3><span class="ec-fill"></span>' + controls + '</div>';
  const submit = (key, html, caption = '保存修改', cancel = true) =>
    '<form data-lab-form="' +
    key +
    '" autocomplete="off">' +
    html +
    '<div class="ec-error" role="alert"></div>' +
    line(
      '<button type="submit" class="ec-btn ec-primary">' +
        esc(caption) +
        '</button>' +
        (cancel ? button('close', '取消') : '')
    ) +
    '</form>';
  const strip = (html) => '<div class="ec-inspect">' + html + '</div>';
  const empty = (title, note, actions = '') =>
    '<section class="ec-lab-empty"><h2>' +
    esc(title) +
    '</h2>' +
    F.note(note) +
    line(actions + button('sample', '水深与装备示例')) +
    '</section>';
  const input = (act, title, val = '', extra = '') =>
    '<input data-lab-field="' +
    act +
    '" aria-label="' +
    esc(title) +
    '" placeholder="' +
    esc(title) +
    '" value="' +
    esc(val) +
    '" ' +
    extra +
    '>';
  const nav = (k, id, title, cls = 'ec-link') => button('locate', title, id, cls, 'data-k="' + esc(k) + '"');
  const raw = (data, key) => String(data.get(key) ?? '').trim();
  const optional = (object, data, keys, numeric = false) => {
    for (const key of keys.split(' ')) {
      if (!data.has(key)) continue;
      const value = raw(data, key);
      if (value) object[key] = numeric ? Number(value) : value;
      else delete object[key];
    }
    return object;
  };
  const enums = { ecTables: '数值表', ecCurves: '曲线', ecPlans: '调参', deps: '依赖' };
  const kinds = {
    ecTables: '数值表',
    ecCurves: '数值曲线',
    ecPlans: '数值方案',
    ecQueries: '查表规则',
    ecTemplates: '属性模板',
    ecSubjects: '情境取值'
  };
  const rowFor = (v, k, id) => v.sc.m[k]?.get(id);
  const parts = [],
    families = {},
    desks = {};
  E.labUI = {
    ...F,
    ...U,
    button,
    select,
    line,
    header,
    submit,
    strip,
    empty,
    input,
    nav,
    raw,
    optional,
    toolrow,
    uid,
    field: F.input,
    choose: F.pick,
    parts,
    families,
    desks,
    enums,
    kinds
  };
  E.createLab = (api) => {
    const {
      v,
      host,
      left,
      right,
      bar,
      area,
      content,
      tools,
      stage,
      narrow,
      showInspector,
      render,
      pause,
      pick,
      discard,
      save,
      guard
    } = api;
    const initial = () => ({
      ids: {},
      panel: null,
      search: '',
      deps: null,
      side: [],
      widths: [1, 1, 1],
      layoutName: '',
      layoutMenu: false,
      choices: [],
      contexts: new Map()
    });
    const state = initial(),
      views = {},
      panels = {},
      actions = {},
      fields = {},
      forms = {},
      hooks = [],
      keyboard = [];
    const active = () => Object.hasOwn(enums, v.view);
    function invalidate() {
      state.panel = null;
      state.contexts.clear();
      for (const h of hooks) h.invalidate?.();
    }
    function reset() {
      invalidate();
      Object.assign(state, initial());
      for (const h of hooks) h.reset?.();
    }
    let modified = null;
    area.addEventListener('input', event => {
      const form = event.target.closest('form[data-lab-form]');
      if (form && event.target.type !== 'search') modified = form;
    });
    function canLeave() {
      return !modified?.isConnected || !active() ||
        confirm('当前数值工具还有未提交的表单。离开会放弃本次输入，确定离开？');
    }
    function suspend() {
      modified = null;
      invalidate();
      for (const h of hooks) h.suspend?.();
    }
    function sync() {
      if (!active()) return;
      if (state.data !== v.d) {
        state.contexts.clear();
        state.data = v.d;
      }
      for (const k of Object.keys(kinds)) if (!rowFor(v, k, state.ids[k])) state.ids[k] = v.d[k]?.[0]?.id;
      for (const h of hooks) h.sync?.();
    }
    function id(k = v.view) {
      return ['flow', 'ledger'].includes(k) || desks[k]?.model ? v.modelId : state.ids[k];
    }
    function current(k = v.view) {
      return rowFor(v, k, id(k));
    }
    function data(k, key) {
      return rowFor(v, k, key);
    }
    function context(model = v.modelId, planId) {
      const key = E.token(model, planId);
      if (!state.contexts.has(key)) {
        const sc = planId || model !== v.modelId ? E.scene(v.s, model, planId) : v.sc;
        state.contexts.set(key, E.context(sc));
      }
      return state.contexts.get(key);
    }
    E.openRun = record => {
      const single = record.kind === 'checkpoint', batch = record.engine === 'experiments';
      go(single ? 'simulation' : batch ? 'experiments' : 'studies');
      const action = single ? 'sim-resume' : batch ? 'batch-result' : 'study-result';
      return actions[action](record.id);
    };
    function go(view, key) {
      pause();
      if (view === 'flow' && !v.sc.model && v.d.ecDefinitions.length) view = 'values';
      if (key && desks[view]?.model && key !== v.modelId) {
        api.changeModel(key);
      } else if (key) state.ids[view] = key;
      if (v.view !== view || key) {
        for (const h of hooks) h.switch?.(view, key);
        state.panel = null;
        state.layoutMenu = false;
        v.view = view;
        v.connect = null;
        content.scrollTo(0, 0);
      }
      host.dismiss();
      render(true);
    }
    function open(panel, options = {}) {
      state.panel = panel ? { name: panel, ...options } : null;
      showInspector(true);
      if (panel) {
        host.reveal('right');
        right.querySelector('[autofocus]')?.focus({ preventScroll: true });
      } else host.dismiss();
    }
    const close = () => open(null);
    function commit(fn, message, settings = {}) {
      const old = state.panel;
      state.panel = null;
      try {
        save(fn, null, { message, ...settings });
      } catch (e) {
        state.panel = old;
        throw e;
      }
      host.dismiss();
    }
    function locate(k, key, trace = false) {
      const row = data(k, key);
      if (!row) return host.toast('原对象已删除');
      if (trace) {
        state.deps = { k, id: key };
        go('deps');
        return;
      }
      if (!E.schema[k]?.extended) {
        pick(k, key);
        return;
      }
      if (k === 'ecTables' || k === 'ecPlans' || k === 'ecCurves') {
        go(k, key);
        return;
      }
      if (k === 'ecQueries' || k === 'ecTemplates' || k === 'ecSubjects') {
        go('ecTables', row.tableId);
        open(k, { key });
        return;
      }
      for (const h of hooks) if (h.locate?.(k, key, row)) return;
      state.deps = { k, id: key };
      go('deps');
    }
    function imported(c, model) {
      const k =
        Object.keys(kinds).find((k) => c.included[k]?.size) ||
        Object.keys(desks).find((k) => desks[k].matches?.(c));
      if (!k) return false;
      if (model) v.modelId = model.id;
      for (const kind of Object.keys(kinds))
        if (c.included[kind]?.size) state.ids[kind] = [...c.included[kind]][0];
      v.view = Object.hasOwn(enums, c.d.scope) ? c.d.scope : Object.hasOwn(enums, k) ? k : 'ecTables';
      state.panel = null;
      for (const h of hooks) h.imported?.(c, model);
      host.dismiss();
      return true;
    }
    function navigation() {
      return U.select('ecDesk', { flow: '经济模型', ...enums }, active() ? v.view : 'flow', '数值工具');
    }
    function commonTools() {
      for (const h of hooks) {
        const tools = h.tools?.();
        if (tools) return tools;
      }
      return (
        (v.d.ecModels.length ? select('model', '计算使用的模型', F.pairs(v.d.ecModels), v.modelId) : '') +
        button('new', '新建表', 'ecTables') +
        button('new', '新建曲线', 'ecCurves') +
        button('new', '新建方案', 'ecPlans') +
        '<span class="ec-fill"></span>' +
        button('snapshot', '数值快照') +
        button('sample', '水深与装备示例')
      );
    }
    function toolsHtml() {
      return (
        '<span class="ec-wide ec-desk-actions" data-desk="' +
        esc(v.view) +
        '">' +
        commonTools() +
        '</span>' +
        button('more-tools', '工具', '', 'ec-mobile')
      );
    }
    panels['more-tools'] = () => ({ title: '数值工具', html: line(commonTools()) });
    actions['more-tools'] = () => open('more-tools');
    function library() {
      for (const h of hooks) if (h.library?.()) return;
      const list = left.querySelector('#ec-list'),
        y = list?.scrollTop || 0;
      if (!left.querySelector('[data-lab-field=library]'))
        left.innerHTML =
          '<div class="ec-search">' +
          input('library', '搜索表、曲线和方案', state.search, 'type="search"') +
          '</div><div id="ec-list"></div>';
      const q = state.search.trim().toLocaleLowerCase();
      left.querySelector('#ec-list').innerHTML = Object.entries(kinds)
        .map(([k, title]) => {
          const rows = v.d[k].filter((r) => !q || r.name.toLocaleLowerCase().includes(q));
          const buttons = rows
            .slice(0, 120)
            .map((r) => {
              const on = id(k) === r.id && (k === v.view || state.panel?.name === k);
              return nav(k, r.id, r.name, 'ec-row' + (on ? ' ec-lab-current' : ''));
            })
            .join('');
          return (
            '<section class="ec-lab-list">' +
            header(
              title + ' · ' + rows.length,
              button('new', '＋', k, 'ec-icon', 'title="新建' + title + '" aria-label="新建' + title + '"')
            ) +
            buttons +
            (rows.length > 120 ? F.note('显示前 120 项，请用名称搜索。') : '') +
            '</section>'
          );
        })
        .join('');
      left.querySelector('#ec-list').scrollTop = y;
    }
    function inspector() {
      if (!active() || v.edit) return null;
      const p = state.panel;
      const detail = panels[p?.name || v.view]?.(p || {}) || {
        title: '数值来源',
        html: F.note('选择要查看的单元格或控制点。')
      };
      return (
        header(detail.title, button('close', '收起', '', p ? 'ec-link' : 'ec-link ec-mobile')) +
        strip(detail.html)
      );
    }
    const extraNames = { ...enums, flow: '模型', ledger: '单局结算' };
    function paneOptions(view) {
      return ['flow', 'ledger'].includes(view) || desks[view]?.model ? v.d.ecModels : v.d[view] || [];
    }
    function companion(p, index) {
      const rows = paneOptions(p.view);
      const key = rows.some((a) => a.id === p.id) && p.locked ? p.id : id(p.view) || rows[0]?.id;
      const body = views[p.view]?.(key, true, index) || F.note('请选择对象。');
      return (
        toolrow(
          select('sideView', '分屏内容', extraNames, p.view, 'data-pane="' + index + '"') +
            (rows.length
              ? select('sideId', '分屏对象', F.pairs(rows), key, 'data-pane="' + index + '"')
              : '') +
            button('lock', p.locked ? '已锁定' : '跟随', index, '', 'aria-pressed="' + !!p.locked + '"') +
            button('focus', '主视图', index)
        ) +
        '<div class="ec-companion">' +
        body +
        '</div>'
      );
    }
    function center() {
      const saved = [...content.querySelectorAll('[data-keep]')].map((a) => [
        a.dataset.keep,
        a.scrollLeft,
        a.scrollTop
      ]);
      bar.innerHTML =
        (desks[v.view]?.bar?.(v) ??
          '<div class="ec-tabs">' +
            Object.entries(enums)
              .filter(([k]) => (families[k] || 'numeric') === (families[v.view] || 'numeric'))
              .map(([k, title]) => button('go', title, k, '', 'aria-pressed="' + (k === v.view) + '"'))
              .join('') +
            '</div>') +
        '<span class="ec-fill"></span>' +
        button('layout', '分屏', '', 'ec-wide') +
        button('home', '返回模型', '', 'ec-link');
      const extra = narrow() && !K.isPaired?.('economy') ? [] : state.side;
      const panes = [views[v.view]?.(id()) || '', ...extra.map((p, i) => companion(p, i))];
      const split = extra.length > 0;
      content.innerHTML =
        '<div class="ec-layout' +
        (split ? ' ec-split' : '') +
        '">' +
        panes
          .map(
            (html, i) =>
              (i
                ? '<div role="separator" aria-label="调整分屏比例" tabindex="0" class="ec-pane-handle" data-handle="' +
                  i +
                  '"></div>'
                : '') +
              '<section class="ec-pane" data-position="' +
              i +
              '" style="flex-grow:' +
              Number(state.widths[i]) +
              '">' +
              html +
              '</section>'
          )
          .join('') +
        '</div>';
      for (const el of content.querySelectorAll('[data-keep]')) {
        const pos = saved.find(([k]) => k === el.dataset.keep);
        if (pos) el.scrollTo(pos[1], pos[2]);
      }
      for (const h of hooks) h.mounted?.();
    }
    function partial() {
      for (const [i, p] of state.side.entries()) {
        const el = content.querySelector('[data-position="' + (i + 1) + '"]');
        if (el) el.innerHTML = companion(p, i);
      }
    }
    function redraw() {
      sync();
      library();
      center();
      showInspector();
    }
    function selection() {
      if (v.view === 'ecTables')
        return L.grid.selected().map((a) => E.token('region', [a.rowId, a.columnId]));
      if (v.view === 'delivery') return L.deliverySelection();
      const [k, key] =
        {
          simulation: ['ecScenarios', v.sim?.scenario],
          studies: ['ecStudies', v.study?.id],
          experiments: ['ecBatches', v.batch?.batch],
          workshop: ['ecModels', v.modelId],
          deps: [state.deps?.k, state.deps?.id]
        }[v.view] ||
        (active()
          ? [v.view, id()]
          : v.sel?.nodeId
            ? ['ecNodes', v.sel.nodeId]
            : v.sel
              ? [v.sel.k, v.sel.id]
              : ['ecModels', v.modelId]);
      return E.collections.includes(k) && v.sc?.m[k]?.has(key) ? [E.token(k, key)] : [];
    }
    const L = {
      ...api,
      selection,
      state,
      active,
      go,
      open,
      close,
      locate,
      commit,
      id,
      current,
      data,
      context,
      views,
      panels,
      actions,
      fields,
      forms,
      hooks,
      keyboard,
      redraw,
      partial,
      center,
      library
    };
    for (const part of parts) part(L);
    Object.assign(actions, {
      home: () => {
        if (discard()) go('flow');
      },
      go: (key) => {
        if (discard()) go(key);
      },
      close,
      locate: (key, el) => locate(el.dataset.k, key),
      new: (k) => open(k, { fresh: true }),
      sample: () => host.importData(E.labSample()),
      snapshot: () => {
        const name = prompt('数值快照名称', '水深与装备 · ' + new Date().toLocaleString());
        if (name?.trim()) {
          host.snapshot('数值快照 · ' + name.trim());
          host.toast('已保存到工程历史快照，包含当前数值与共享来源');
        }
      },
      inspect: () => {
        showInspector();
        host.reveal('right');
      },
      settings: (k) => open(k, { key: id(k) }),
      remove: (key, el) => {
        const k = el.dataset.k,
          r = data(k, key);
        if (!r || !confirm('删除' + E.labels[k] + '「' + E.display(v.sc.m, k, r) + '」及其从属内容？'))
          return;
        commit((s) => E.removeObject(s, k, key), '已删除' + E.labels[k]);
      },
      copy: (k) => {
        const source = current(k),
          title = prompt('副本名称', source.name + ' 副本');
        if (!title?.trim()) return;
        commit((s, d) => {
          state.ids[k] = E.duplicateObject(d, k, source.id, title.trim());
        }, '已复制' + E.labels[k]);
      },
      trace: (key, el) => locate(el.dataset.k, key, true),
      layout: () => open('layout'),
      split: (n) => {
        state.side = Array.from(
          { length: +n - 1 },
          (_, i) => state.side[i] || { view: i ? 'ecPlans' : v.view === 'ecCurves' ? 'ecTables' : 'ecCurves' }
        );
        state.widths = [1, 1, 1];
        close();
        center();
      },
      lock: (index) => {
        const p = state.side[index];
        p.locked = !p.locked;
        p.id = p.locked ? id(p.view) || paneOptions(p.view)[0]?.id : null;
        center();
      },
      focus: (index) => {
        const p = state.side[index],
          old = { view: v.view, id: id(), locked: true },
          target = p.locked ? p.id : id(p.view);
        if (['flow', 'ledger'].includes(p.view)) {
          if (!target) return host.toast('请先创建模型');
          if (p.view === 'flow') pick('ecModels', target);
          else {
            v.modelId = target;
            v.view = 'ledger';
            api.host.dismiss();
            api.refresh();
          }
          return;
        }
        state.side[index] = old;
        go(p.view, target);
      },
      'save-layout': () => {
        const name = prompt('布局名称', '批量调参');
        if (!name?.trim()) return;
        const list = layouts().filter((a) => a.name !== name.trim());
        list.unshift({ name: name.trim(), view: v.view, side: state.side, widths: state.widths });
        localStorage.setItem('kapsule.ec.layouts', JSON.stringify(list.slice(0, 30)));
        open('layout');
      },
      'use-layout': (index) => {
        const item = layouts()[index];
        if (!item) return;
        state.side = item.side;
        state.widths = item.widths;
        close();
        go(item.view);
      }
    });
    function layouts() {
      try {
        return JSON.parse(localStorage.getItem('kapsule.ec.layouts') || '[]').filter(
          (r) =>
            r &&
            Object.hasOwn(enums, r.view) &&
            Array.isArray(r.side) &&
            r.side.length <= 2 &&
            r.side.every((p) => p && Object.hasOwn(extraNames, p.view)) &&
            Array.isArray(r.widths) &&
            r.widths.every(Number.isFinite)
        );
      } catch {
        return [];
      }
    }
    panels.layout = () => ({
      title: '分屏布局',
      html:
        line(
          [1, 2, 3]
            .map((n) =>
              button('split', n + ' 个视图', n, '', 'aria-pressed="' + (state.side.length === n - 1) + '"')
            )
            .join('')
        ) +
        F.note('拖动分隔线调整比例。锁定右侧视图后，主视图的选择不会替换它。') +
        button('save-layout', '保存当前布局') +
        layouts()
          .map((r, i) => button('use-layout', r.name, i))
          .join('')
    });
    Object.assign(fields, {
      library: (el) => {
        state.search = el.value;
        library();
      },
      model: (el) => {
        v.modelId = el.value;
        api.refresh();
      },
      sideView: (el) => {
        state.side[+el.dataset.pane] = { view: el.value };
        center();
      },
      sideId: (el) => {
        Object.assign(state.side[+el.dataset.pane], { id: el.value, locked: true });
        center();
      }
    });
    function adjust(handle, delta) {
      const i = +handle.dataset.handle,
        prev = handle.previousElementSibling,
        next = handle.nextElementSibling;
      const row = getComputedStyle(handle.parentElement).flexDirection === 'row',
        size = (el) => (row ? el.offsetWidth : el.offsetHeight);
      const left = size(prev),
        total = left + size(next);
      const sum = state.widths[i] + state.widths[i - 1],
        n = Math.max(0.15, Math.min(0.85, (left + delta) / total)) * sum;
      state.widths[i - 1] = n;
      state.widths[i] = sum - n;
      prev.style.flexGrow = n;
      next.style.flexGrow = sum - n;
    }
    content.addEventListener('pointerdown', (e) => {
      const handle = e.target.closest('[data-handle]');
      if (!handle) return;
      e.preventDefault();
      handle.setPointerCapture(e.pointerId);
      const key = getComputedStyle(handle.parentElement).flexDirection === 'row' ? 'clientX' : 'clientY';
      let origin = e[key];
      handle.onpointermove = (ev) => {
        adjust(handle, ev[key] - origin);
        origin = ev[key];
      };
      handle.onlostpointercapture = () => {
        handle.onpointermove = null;
      };
    });
    function keydown(e) {
      if (e.defaultPrevented) return true;
      if (e.target.matches('[data-handle]') && e.key.startsWith('Arrow')) {
        e.preventDefault();
        adjust(e.target, ['ArrowDown', 'ArrowRight'].includes(e.key) ? 20 : -20);
        return true;
      }
      if (keyboard.some((h) => h(e))) return true;
      if (e.key === 'Escape' && state.panel) {
        close();
        return true;
      }
      return false;
    }
    const invoke = (fn) =>
      guard(() => {
        const result = fn();
        if (result?.then)
          result.catch((e) =>
            guard(() => {
              throw e;
            })
          );
      });
    for (const root of [area, tools]) {
      root.addEventListener('click', (e) => {
        const el = e.target.closest('[data-lab]');
        if (!el) return;
        e.preventDefault();
        invoke(() => actions[el.dataset.lab]?.(el.dataset.id, el, e));
      });
      for (const type of ['input', 'change'])
        root.addEventListener(type, (e) => {
          const el = e.target;
          if (!el.dataset.labField || e.isComposing) return;
          if (type === 'input' && el.tagName === 'SELECT') return;
          if (type === 'change' && el.type === 'search') return;
          invoke(() => fields[el.dataset.labField]?.(el, e));
        });
    }
    area.addEventListener('submit', (e) => {
      const form = e.target,
        key = form.dataset.labForm;
      if (!key) return;
      e.preventDefault();
      invoke(() => forms[key](new FormData(form), form, e.submitter));
    });
    matchMedia('(max-width:960px)').addEventListener('change', () => {
      if (!area.hidden && active()) center();
    });
    return {
      reset,
      invalidate,
      active,
      go,
      sync,
      ...K.scene(state, 'ids deps widths layoutName', 'search'),
      canLeave,
      suspend,
      library,
      inspector,
      center,
      locate,
      imported,
      navigation,
      selection,
      tools: toolsHtml,
      keydown
    };
  };
})();

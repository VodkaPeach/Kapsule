'use strict';
(() => {
  const U = window.UID,
    { $, esc } = K;
  U.mappingFor = (c) =>
    K.context(c.state, {
      ...c.settings,
      plan: c.scheme?.id,
      sheet: c.sheet?.id,
      scene: c.scene,
      model: c.settings.model || K.ui.model || 'Xbox'
    });
  U.describeInput = (m, r) => r.keys.map((k) => K.label(m, r.platform, k)).join(' + ');
  U.editors.push((E) => {
    const { s, draw } = E;
    const views = new Map(),
      handlers = new Map();
    const on = (key, fn) => handlers.set(key, [...(handlers.get(key) || []), fn]);
    const dispatch = (key, ...args) => {
      for (const fn of handlers.get(key) || []) if (fn(...args) === true) return true;
      return false;
    };
    const addView = (id, title, icon, order, mode = {}) => views.set(id, { id, title, icon, order, ...mode });
    const current = () => views.get(s.view);
    const changeView = (id) => {
      if (!views.has(id) || s.view === id) return;
      E.cancel?.();
      dispatch('stop');
      current()?.leave?.(id);
      const prev = s.view;
      Object.assign(s, { view: id, pending: null, mode: 'select', multi: false });
      current()?.enter?.(prev);
      E.host.dismiss();
      dispatch('view', prev, id);
      draw();
      for (const panel of ['#ui-left', '#ui-right']) $(panel).scrollTop = 0;
    };
    const renderViews = () => {
      E.area.dataset.view = s.view;
      const html = Array.from(views.values())
        .filter((v) => !v.parent)
        .sort((a, b) => a.order - b.order)
        .map((v) => U.B('view', v.icon, v.title, v.id, v.title, (current()?.parent || s.view) === v.id))
        .join('');
      $('#ui-views').innerHTML = html + '<span class="ui-gap"></span>' + E.section('viewHeader');
      const bench = $('#ui-workbench');
      const body = E.section('bench-' + s.view);
      bench.hidden = !body;
      bench.innerHTML = body;
    };
    addView('canvas', '界面画布', 'screen', 1);
    Object.assign(E, {
      on,
      dispatch,
      addView,
      renderViews,
      changeView,
      hideTabs: () => current()?.hideTabs,
      beforeContext: (state) => dispatch('before', state),
      afterPaint: () => dispatch('paint'),
      stopPlayback: () => dispatch('stop'),
      onKey: (e) => dispatch('key', e),
      eventStart: (e) => {
        if (dispatch('pointer', e)) return true;
        if (!s.player && s.view !== 'canvas') {
          const key = e.target.closest('[data-ui-node]')?.dataset.uiNode;
          if (key && !e.target.closest('button')) {
            e.preventDefault();
            E.show([key]);
          }
          return true;
        }
      }
    });
    E.actions.view = changeView;
  });
})();

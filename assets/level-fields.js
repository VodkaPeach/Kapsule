'use strict';
(() => {
  const L = window.LD,
    { esc } = K;
  const { row, btn, ib, select, field, check, note, form, number, textarea } = L;
  const mapsFor = (sc) =>
    Object.fromEntries([...L.collections, 'items', 'groups'].map((k) => [k, L.byId(sc.d[k] || sc.s[k])]));
  function choices(sc) {
    const m = mapsFor(sc),
      levelId = sc.level.id;
    const level = (k) => [...m[k].values()].filter((o) => L.inLevel(m, { levelId }, k, o.id));
    const objects = level('objects');
    const names = new Map();
    for (const o of objects) names.set(sc.name(o), (names.get(sc.name(o)) || 0) + 1);
    const option = (o) => [
      o.id,
      sc.name(o) +
        (names.get(sc.name(o)) > 1
          ? ' · ' +
            m.floors.get(o.floorId).name +
            (L.placed(o) ? ' (' + L.fmt(o.x) + ', ' + L.fmt(o.y) + ')' : ' · 待布置')
          : '')
    ];
    return {
      m,
      level,
      option,
      objects: objects.map(option),
      areas: objects
        .filter((o) => o.kind === 'area' || o.use === '触发区域' || o.use === '危险区域')
        .map(option),
      items: sc.s.items.map((o) => [o.id, o.title]),
      floors: L.pairs(sc.floors),
      ...Object.fromEntries(
        ['players', 'journeys', 'triggers', 'passages', 'routes', 'generators', 'portals'].map((k) => [
          k,
          L.pairs(level(k))
        ])
      )
    };
  }
  function readPath(o, path) {
    if (!path) return o;
    for (const k of path.split('.')) {
      if (o == null || !Object.hasOwn(o, k)) return;
      o = o[k];
    }
    return o;
  }
  function writePath(o, path, value) {
    const keys = path.split('.'),
      last = keys.pop();
    if (!keys.concat(last).every((k) => /^[a-zA-Z0-9_]+$/.test(k) && L.keyOK(k))) throw Error('字段名无效');
    for (const k of keys) {
      if (!Object.hasOwn(o, k)) throw Error('字段不存在');
      o = o[k];
    }
    if (value === undefined) delete o[last];
    else o[last] = value;
  }
  // Inputs address a private draft. Redraw only when a discriminator changes the fields below it.
  function editDraft(
    title,
    initial,
    render,
    submit,
    { buttons = '保存', changed, action, cls = 'ld-rule-dialog' } = {}
  ) {
    const draft = structuredClone(initial);
    const get = (k) => readPath(draft, k),
      set = (k, v) => writePath(draft, k, v);
    let f;
    const selectors = new Set(),
      typed = new Set();
    const api = {
      draft,
      get,
      set,
      text: (k, label, extra = '') => field(k, label, get(k) ?? '', 'text', extra),
      value: (k, label) => {
        typed.add(k);
        return field(k, label, get(k) ?? '', 'text', 'required');
      },
      num: (k, label, extra = '') => number(k, label, get(k) ?? '', extra),
      area: (k, label) => textarea(k, label, get(k)),
      flag: (k, label) => check(k, label, !!get(k)),
      pick: (k, label, list, refresh = false) => {
        if (refresh) selectors.add(k);
        const choices = Array.isArray(list) ? list : Object.entries(list);
        return select(k, label, choices, get(k) ?? '');
      },
      actions: (key, label = '移除') => ib('removeRow', 'remove', label, key, 'danger'),
      order: (key) =>
        row(
          ib('earlier', 'up', '上移', key),
          ib('later', 'down', '下移', key),
          ib('removeRow', 'remove', '移除', key, 'danger')
        )
    };
    function draw() {
      const host = f.querySelector('.ld-draft'),
        scroll = host.parentElement.scrollTop;
      const states = new Map([...host.querySelectorAll('[data-part]')].map((el) => [el.dataset.part, el.open]));
      selectors.clear();
      typed.clear();
      host.innerHTML = render(api);
      for (const el of host.querySelectorAll('[data-part]'))
        if (states.has(el.dataset.part)) el.open = states.get(el.dataset.part);
      for (const el of host.querySelectorAll('input[type=checkbox][data-bind]')) el.name = el.dataset.bind;
      host.parentElement.scrollTop = scroll;
    }
    function read(el) {
      if (!el.name) return;
      let value =
        el.type === 'checkbox'
          ? el.checked
          : el.type === 'number'
            ? el.value === ''
              ? undefined
              : el.valueAsNumber
            : el.value;
      if (typed.has(el.name)) value = L.scalarInput(value);
      set(el.name, value);
    }
    f = form(
      title,
      '<div class="ld-draft"></div>',
      (_, command) => {
        try {
          for (const el of f.querySelectorAll('.ld-draft :is(select,textarea,input):enabled')) read(el);
          return submit(structuredClone(draft), command);
        } catch (err) {
          return err.message;
        }
      },
      buttons
    );
    f.closest('dialog').classList.add(cls);
    f.addEventListener('input', (ev) => {
      const el = ev.target;
      if (el.matches('input:not([type=checkbox]),textarea') && !el.validity.badInput) read(el);
    });
    f.addEventListener('change', (ev) => {
      const el = ev.target;
      if (!el.name) return;
      read(el);
      if (selectors.has(el.name)) {
        changed?.(el.name, el.value, api);
        draw();
      }
    });
    f.addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-ld]');
      if (!b || b.disabled) return;
      const { ld, val } = b.dataset;
      if (['removeRow', 'earlier', 'later'].includes(ld)) {
        const path = val.split('.'),
          i = +path.pop(),
          list = get(path.join('.')),
          j = i + (ld === 'earlier' ? -1 : 1);
        if (ld === 'removeRow') list.splice(i, 1);
        else if (list[j] != null) [list[i], list[j]] = [list[j], list[i]];
      } else action?.(ld, val, api);
      draw();
      if (ld.startsWith('add'))
        f.querySelector('[data-ld="' + ld + '"][data-val="' + CSS.escape(val) + '"]')?.scrollIntoView({
          block: 'nearest'
        });
    });
    draw();
    return f;
  }
  function putRecord(e, kind, old, next, toast) {
    const maps = mapsFor(e.sc);
    maps[kind].set(next.id, next);
    L.records[kind].verify(next, maps, e.sc.s);
    L.references(kind, next, (k, id) => L.requireValid(maps[k]?.has(id), '找不到引用 · ' + id));
    e.edit(
      (d) => {
        if (old) d[kind][d[kind].indexOf(old)] = next;
        else d[kind].push(next);
      },
      toast || '已保存「' + next.name + '」'
    );
  }
  const block = (title, body) =>
    '<fieldset class="ld-form-group"><legend>' + esc(title) + '</legend>' + body + '</fieldset>';
  const item = (i, content, controls = '') =>
    '<div class="ld-form-item"><span class="ld-ordinal">' +
    (i + 1) +
    '</span><div>' +
    content +
    '</div>' +
    controls +
    '</div>';
  const optional = (a, label = '不指定') => [['', label], ...a];
  Object.assign(L, { mapsFor, choices, readPath, writePath, editDraft, putRecord, block, item, optional });
})();

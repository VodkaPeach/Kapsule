'use strict';
(() => {
  const S = K.search;
  const pause = () => window.scheduler?.yield ? scheduler.yield() : new Promise(resolve => setTimeout(resolve, 0));
  const slice = 9;
  const board = { area: 'graph', kind: 'board', id: 'graph', name: '关系画布', path: '', label: '观察位置', refs: [] };
  // The catalog lives only in this page. A changed design discards both the text cache and the reference map.
  K.createCatalog = ({ getState, revision, name, active, entries, bookmarks }) => {
    let current, visits = 0;
    const recent = new Map();
    const areas = [...entries.keys()];
    const kind = t => `${t.area}/${t.kind}/${t.label}`;
    function valid(c) {
      return current === c && c.state === getState() && c.revision === revision();
    }
    async function build(c) {
      const start = performance.now();
      let until = start + slice;
      for (const target of K.eachTarget(c.state)) {
        const doc = S.document(target, name(target.area));
        doc.key = K.addressKey(target);
        doc.type = kind(target);
        c.kinds.set(doc.type, target);
        c.documents.push(doc);
        c.positions.set(doc.key, target);
        for (const id of target.refs) {
          if (!c.references.has(id)) c.references.set(id, []);
          c.references.get(id).push(K.referenceTarget(target, id));
        }
        if (c.documents.length % 128 === 0 && performance.now() > until) {
          await pause();
          if (!valid(c)) return;
          until = performance.now() + slice;
        }
      }
      c.duration = performance.now() - start;
      return c;
    }
    function prepare() {
      if (!current || !valid(current)) {
        const c = current = {
          state: getState(), revision: revision(), documents: [], kinds: new Map(),
          positions: new Map([[K.addressKey(board), board]]), references: new Map()
        };
        c.ready = build(c).catch(error => {
          if (current === c) current = undefined;
          throw error;
        });
      }
      return current.ready;
    }
    function marks(c) {
      const list = [];
      for (const mark of bookmarks.all()) {
        const t = c.positions.get(K.addressKey(mark.target));
        if (!t) continue;
        const doc = S.document({
          ...t, name: mark.name, row: null, path: [mark.group, t.name].filter(Boolean).join(' / '),
          label: mark.shared ? '共享书签' : '个人书签', mark: mark.id, position: mark.position
        }, name(t.area));
        doc.key = K.addressKey(t);
        list.push(doc);
      }
      return list;
    }
    async function find(words, options, cancelled) {
      let c = await prepare();
      while ((!c || !valid(c)) && !cancelled()) c = await prepare();
      if (cancelled()) return;
      const list = [], capsules = new Map();
      const { area, type, full, grouped } = options;
      const here = active();
      const typeFilter = type && !type.startsWith('@');
      let until = performance.now() + slice;
      function consider(doc, order) {
        const t = doc.target;
        if ((area && area !== t.area) || (typeFilter && doc.type !== type)) return;
        if (type === '@bookmark' && !t.bookmark && !t.mark) return;
        if (type === '@object' && (t.bookmark || t.mark)) return;
        const result = S.match(doc, words, full);
        if (!result) return;
        if (t.kind === 'items' && !t.mark) capsules.set(t.id, doc.name);
        // An inherited name belongs under its capsule. A custom name or a filtered instance stays reachable.
        else if (!t.mark && !typeFilter && !area && t.row?.capsuleId &&
                 doc.name === capsules.get(t.row.capsuleId) && result.rank < 3) return;
        result.target = t;
        result.order = order;
        result.recent = recent.get(doc.key) || 0;
        result.group = areas.indexOf(t.area);
        list.push(result);
      }
      for (let i = 0; i < c.documents.length; i++) {
        consider(c.documents[i], i);
        if (i % 256 === 0 && performance.now() > until) {
          await pause();
          if (cancelled()) return;
          if (!valid(c)) return find(words, options, cancelled);
          until = performance.now() + slice;
        }
      }
      for (const doc of marks(c)) consider(doc, c.documents.length + list.length);
      list.sort(S.compare(here, grouped));
      return { catalog: c, list };
    }
    function remember(t) {
      if (!t?.id) return;
      const k = K.addressKey(t);
      recent.delete(k);
      recent.set(k, ++visits);
      if (recent.size > 200) recent.delete(recent.keys().next().value);
    }
    function reset() {
      current = undefined;
      recent.clear();
      visits = 0;
    }
    return { prepare, find, reset, remember, valid };
  };
})();

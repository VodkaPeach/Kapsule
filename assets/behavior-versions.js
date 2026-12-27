'use strict';
window.SB.readerModule(() => {
  const B = window.SB;
  const blueprintKinds = [...B.historyKinds, 'behaviorBindings'];
  // A version is a closed document with its own identifiers. It contains no other versions or project history.
  function blueprint(s, id) {
    const d = s.behavior;
    if (!B.find(d.behaviorPlans, id)) throw Error('请先选择方案');
    const ids = new Set([id]),
      data = { root: id, items: [], groups: [] },
      rows = Object.fromEntries(blueprintKinds.map((k) => [k, []]));
    for (const p of ids) {
      const part = B.family(d, p, blueprintKinds);
      for (const k of blueprintKinds) rows[k].push(...structuredClone(part[k]));
      for (const related of B.relatedPlans(d, part)) ids.add(related);
    }
    const items = new Set();
    for (const k of blueprintKinds) {
      data[k] = rows[k];
      for (const r of rows[k]) {
        if (r.capsuleId) items.add(r.capsuleId);
        if (r.targetCapsuleId) items.add(r.targetCapsuleId);
        if (k === 'behaviorInputs' && r.kind === 'capsule' && r.value) items.add(r.value);
      }
    }
    const lookup = B.byId(s.items);
    for (const id of items)
      for (const attr of lookup.get(id)?.attrs || [])
        if (attr.type === 'capsule' && attr.value) items.add(attr.value);
    window.WorkspaceIO.dependencies(data, s, items, 'behavior');
    data.groups = structuredClone(data.groups);
    for (const cap of data.items) {
      const ranges = lookup.get(cap.id)?.appearance?.ranges;
      if (ranges?.length) cap.appearance = { ranges: structuredClone(ranges) };
    }
    return data;
  }
  function validBlueprint(data) {
    if (
      !B.object(data) ||
      !B.types.id(data.root) ||
      Object.keys(data).some((k) => !['root', 'items', 'groups', ...blueprintKinds].includes(k))
    )
      return false;
    for (const k of ['items', 'groups', ...blueprintKinds]) {
      if (!Array.isArray(data[k] || [])) return false;
      const seen = new Set();
      for (const r of data[k] || []) {
        if (!B.types.id(r?.id) || seen.has(r.id)) return false;
        seen.add(r.id);
        if (k === 'items') {
          if (
            !B.types.name(r.title) ||
            !Array.isArray(r.attrs || []) ||
            (r.appearance && Object.keys(r.appearance).some((f) => f !== 'ranges'))
          )
            return false;
        } else if (k === 'groups') {
          if (!B.types.name(r.name)) return false;
        } else B.validateRow(k, r);
      }
    }
    return !!data.behaviorPlans?.some((p) => p.id === data.root);
  }
  const expandBlueprint = (data) => ({ ...B.empty(), groups: [], items: [], ...structuredClone(data) });
  B.types.blueprint = validBlueprint;
  B.config(
    'behaviorVersions',
    '方案快照',
    { time: 'seconds', data: 'blueprint', backup: 'boolean' },
    ['time', 'data'],
    {},
    false
  );
  function saveVersion(s, id, name, notes = '', backup = false) {
    return B.addConfig(s.behavior, 'behaviorVersions', id, name, {
      notes,
      time: Date.now(),
      backup,
      data: blueprint(s, id)
    });
  }
  function dependenciesOf(s, data) {
    return data.items.map((a) => {
      const now = B.find(s.items, a.id);
      const fields = ['title', 'attrs', 'tags', 'groupId'].filter((k) => !B.equal(a[k], now?.[k]));
      if (!B.equal(a.appearance?.ranges, now?.appearance?.ranges)) fields.push('ranges');
      return { item: a, now, fields, missing: !now };
    });
  }
  const layout = new Set([
    'x',
    'y',
    'w',
    'h',
    'bends',
    'curve',
    'locked',
    'collapsed',
    'expanded',
    'zoom',
    ...B.layoutKeys
  ]);
  const presentation = new Set(['notes', 'description', 'color', 'caption', 'favorite', 'folder', 'tags']);
  function differenceGroups(before, after) {
    const result = [];
    for (const c of B.differences(before, after)) {
      if (!c.from || !c.to) {
        result.push({ ...c, category: '结构' });
        continue;
      }
      const fields = [...c.fields, ...['baseId', 'ownFields'].filter((k) => !B.equal(c.from[k], c.to[k]))];
      const sets = new Map();
      for (const key of fields) {
        const group =
          layout.has(key) && !B.sceneKinds.includes(c.k) && !B.testKinds.includes(c.k)
            ? '布局'
            : presentation.has(key)
              ? '说明'
              : key === 'order'
                ? '执行顺序'
                : key === 'baseId' || key === 'ownFields'
                  ? '继承与覆盖'
                  : B.references[c.k]?.[key]
                    ? '引用'
                    : '逻辑';
        if (!sets.has(group)) sets.set(group, []);
        sets.get(group).push(key);
      }
      for (const [category, fields] of sets) result.push({ ...c, category, fields });
    }
    return result;
  }
  function versionDiff(s, v) {
    const past = expandBlueprint(v.data);
    return {
      changes: differenceGroups(
        B.family(past, past.root, B.historyKinds),
        B.family(s.behavior, v.planId, B.historyKinds)
      ),
      dependencies: dependenciesOf(s, past)
    };
  }
  function mapCapsules(s, data, links, existing) {
    const groups = new Map(),
      mapping = new Map(),
      pending = [];
    s.groups = s.groups.slice();
    for (const item of data.items) {
      const key = links.has(item.id) ? links.get(item.id) : existing ? item.id : null;
      const match = key && B.find(s.items, key);
      if (match) {
        mapping.set(item.id, match.id);
        continue;
      }
      const copy = structuredClone(item);
      copy.id = B.id();
      mapping.set(item.id, copy.id);
      const group = B.find(data.groups, item.groupId);
      if (group) {
        if (!groups.has(group.id)) {
          let related = s.groups.find((g) =>
            group.fixedRole ? g.fixedRole === group.fixedRole : !g.fixedRole && g.name === group.name
          );
          if (!related) {
            related = { ...structuredClone(group), id: B.id() };
            s.groups.push(related);
          }
          groups.set(group.id, related.id);
        }
        copy.groupId = groups.get(group.id);
      } else copy.groupId = null;
      pending.push(copy);
    }
    for (const item of pending)
      for (const a of item.attrs || [])
        if (a.type === 'capsule' && a.value) {
          if (!mapping.has(a.value)) throw Error('胶囊属性缺少依赖 · ' + a.key);
          a.value = mapping.get(a.value);
        }
    s.items = [...s.items, ...pending];
    return mapping;
  }
  function insertBlueprint(s, raw, opt = {}) {
    if (!validBlueprint(raw)) throw Error('方案内容无效');
    const data = expandBlueprint(raw),
      d = s.behavior;
    const mapped = mapCapsules(s, data, opt.links || new Map(), !!opt.existing);
    const source = {};
    for (const k of blueprintKinds) {
      source[k] = data[k].map((r) =>
        B.translate(k, r, (kind, key) => (kind === 'items' ? mapped.get(key) || key : key))
      );
      if (k === 'behaviorBindings')
        source[k] = source[k].filter(
          (b) => !d.behaviorBindings.some((a) => B.subjectKey(a) === B.subjectKey(b)) || !opt.skipBindings
        );
    }
    const resolve = B.cloneRows(d, source, (k, r) => {
      if (k === 'behaviorBindings' && d[k].some((b) => B.subjectKey(b) === B.subjectKey(r) && b.primary))
        r.primary = false;
    });
    const p = B.find(d.behaviorPlans, resolve('behaviorPlans', data.root));
    p.name = opt.name || p.name + ' 副本';
    B.restoreDefaults(d);
    return p;
  }
  function restoreVersion(s, v, opt = {}) {
    if (opt.copy) return insertBlueprint(s, v.data, { ...opt, existing: true });
    const d = s.behavior,
      p = B.find(d.behaviorPlans, v.planId);
    if (!p) throw Error('当前方案不存在');
    const data = expandBlueprint(v.data);
    const backup = saveVersion(s, p.id, '恢复前 · ' + p.name, '恢复自「' + v.name + '」', true);
    const map = mapCapsules(s, data, opt.links || new Map(), true);
    const current = B.family(d, p.id, B.historyKinds),
      history = B.family(data, data.root, B.historyKinds);
    const ids = Object.fromEntries(B.historyKinds.map((k) => [k, new Map()]));
    const removed = {};
    const related = B.find(d.behaviorPlans, history.behaviorPlans[0].baseId);
    const parent = related && !opt.independent ? B.family(d, related.id) : null;
    for (const k of B.historyKinds) {
      const keep = new Set(current[k].map((r) => r.id)),
        occupied = new Set(d[k].filter((r) => !keep.has(r.id)).map((r) => r.id));
      for (const r of history[k])
        ids[k].set(r.id, k === 'behaviorPlans' ? p.id : occupied.has(r.id) ? B.id() : r.id);
      removed[k] = new Set([...keep].filter((key) => !ids[k].has(key)));
    }
    const resolve = (k, id, field) =>
      field === 'baseId' ? id : k === 'items' ? map.get(id) || id : ids[k]?.get(id) || id;
    for (const k of B.historyKinds) {
      const before = new Set(current[k].map((r) => r.id));
      d[k] = d[k].filter((r) => !before.has(r.id));
      for (const a of history[k]) {
        const row = B.translate(k, a, resolve);
        row.id = resolve(k, row.id);
        if (!parent || (row.baseId && !B.find(parent[k], row.baseId))) B.detachRow(row);
        d[k].push(row);
      }
    }
    removed.behaviorPlans.clear();
    B.remove(d, removed);
    B.reconcile(s);
    return { plan: B.find(d.behaviorPlans, p.id), backup };
  }
  // Remap only live identities. Deleted historical rows keep their original identity and materialize on restore.
  function mapVersion(data, convert) {
    const out = expandBlueprint(data);
    out.root = convert('behaviorPlans', data.root);
    for (const k of blueprintKinds)
      for (const a of out[k]) {
        a.id = convert(k, a.id);
        B.translate(k, a, convert);
      }
    for (const g of out.groups) g.id = convert('groups', g.id);
    for (const a of out.items) {
      a.id = convert('items', a.id);
      if (a.groupId) a.groupId = convert('groups', a.groupId);
      for (const f of a.attrs || []) if (f.type === 'capsule' && f.value) f.value = convert('items', f.value);
    }
    return Object.fromEntries(['root', 'groups', 'items', ...blueprintKinds].map((k) => [k, out[k]]));
  }
  Object.assign(B, {
    blueprintKinds,
    blueprint,
    expandBlueprint,
    saveVersion,
    dependenciesOf,
    differenceGroups,
    versionDiff,
    insertBlueprint,
    restoreVersion,
    mapVersion
  });
});
(() => {
  const B = window.SB,
    { blueprint } = B;
  const prefix = 'kapsule.behavior.library.';
  function personal() {
    const list = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key?.startsWith(prefix)) continue;
      try {
        const row = JSON.parse(localStorage.getItem(key));
        if (key === prefix + row.id && B.types.blueprint(row.data)) list.push(row);
      } catch {}
    }
    return list.sort((a, b) => b.time - a.time);
  }
  function keepPersonal(s, planId, name, notes = '', id = B.id()) {
    const row = { id, name, notes, time: Date.now(), data: blueprint(s, planId) };
    localStorage.setItem(prefix + id, JSON.stringify(row));
    return row;
  }
  const removePersonal = (id) => localStorage.removeItem(prefix + id);
  Object.assign(B, { personal, keepPersonal, removePersonal });
})();

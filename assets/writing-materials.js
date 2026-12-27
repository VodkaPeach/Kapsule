'use strict';
// Material belongs to an entry even when it references another entry. Import cannot move it across scopes.
(() => {
  const G = window.GW,
    { check, plain, valid } = G;
  const tables = new WeakMap();
  function related(idx, collection, entryId) {
    if (!tables.has(idx)) tables.set(idx, new Map());
    const data = tables.get(idx);
    if (!data.has(collection)) {
      const map = new Map();
      for (const v of idx[collection].values()) {
        if (!map.has(v.entryId)) map.set(v.entryId, []);
        map.get(v.entryId).push(v);
      }
      data.set(collection, map);
    }
    return data.get(collection).get(entryId) || [];
  }
  function invalidateRelated(idx, name) {
    tables.get(idx)?.delete(name);
  }
  function material(
    name,
    label,
    {
      normalize,
      known = () => '',
      reason = () => '',
      copy = (v) => ({ ...v, id: G.id(name) }),
      share = (v) => v,
      receive = (v) => v,
      save
    }
  ) {
    G.collections.push(name);
    const write = (t, v) => {
      const row = normalize({ ...v, id: v.id || G.id(name) });
      check(
        !!t.idx.entries.get(row.entryId) && !t.idx.entries.get(row.entryId).archived,
        '资料所属条目不存在或已归档'
      );
      check(
        !t.idx[name].has(row.id) || t.idx[name].get(row.id).entryId === row.entryId,
        '资料标识属于其他条目'
      );
      const conflict = known(row, t.idx);
      check(!conflict, conflict);
      return save ? save(t, row) : t.write(name, row);
    };
    G.features.push({
      validate(p) {
        const idx = G.index(p.writing);
        for (const row of p.writing[name]) {
          check(valid(row.entryId) && idx.entries.has(row.entryId), '无效的' + label + '归属');
          const normalized = normalize(row);
          check(
            window.WorkspaceIO.canonical(normalized) === window.WorkspaceIO.canonical(row),
            '无效的' + label + '字段'
          );
          const conflict = known(row, idx);
          check(!conflict, conflict);
        }
      },
      fork(t, src, dest) {
        if (copy) for (const v of related(t.idx, name, src)) write(t, { ...copy(v), entryId: dest });
      },
      removeEntry(t, id) {
        for (const v of related(t.idx, name, id)) t.remove(name, v.id);
      }
    });
    G.adapters.set(name, {
      export: (p, scope, active, opt) =>
        p.writing[name]
          .filter((v) => active.has(v.entryId))
          .map((v) => share(v, p, opt))
          .filter(Boolean),
      preview({ t, row, add, d, opt, mapped }) {
        const old = t.idx[name].get(row.value.id);
        check(
          plain(row.value) &&
            valid(row.value.id) &&
            row.id === name + '/' + row.value.id &&
            row.entryId === row.value.entryId,
          '无效的' + label + '标识或归属'
        );
        const incoming = normalize(receive(row.value, t, { mapped, d, opt, old }));
        if (
          old &&
          window.WorkspaceIO.canonical(share(old, t.project, opt)) ===
            window.WorkspaceIO.canonical(share(incoming, t.project, opt))
        )
          return;
        const block =
          !t.idx.entries.has(incoming.entryId) || t.idx.entries.get(incoming.entryId).archived
            ? '所属条目未接收或已归档'
            : old && old.entryId !== incoming.entryId
              ? '标识已分配给其他条目'
              : known(incoming, t.idx) || reason(incoming, t, { mapped, d, opt, old });
        add('materials', row, old, incoming, () => write(t, incoming), {
          conflict: !!old,
          reason: block,
          label
        });
      }
    });
    return write;
  }
  function fields(row, defaults) {
    check(plain(row), '资料应为对象');
    const obj = {};
    for (const [k, v] of Object.entries(defaults)) {
      const value = row[k] ?? v;
      check(
        typeof value === typeof v &&
          (typeof v !== 'number' || Number.isFinite(value)) &&
          (!Array.isArray(v) || Array.isArray(value)),
        '字段格式错误 · ' + k
      );
      obj[k] = value;
    }
    return obj;
  }
  Object.assign(G, { material, related, invalidateRelated, recordFields: fields });
})();

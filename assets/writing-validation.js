'use strict';
(() => {
  const G = window.GW;
  const { plain, valid, check } = G;
  const fields = (row, names, type = 'string') => names.split(' ').every((k) => typeof row[k] === type);
  const list = (a) => Array.isArray(a) && a.every(valid) && new Set(a).size === a.length;
  function validateEntry(e, p, items) {
    check(
      valid(e.id) &&
        fields(e, 'title folder category purpose speaker listener tone context reference') &&
        fields(e, 'favorite archived', 'boolean') &&
        list(e.refs) &&
        list(e.tags) &&
        [e.limit, e.duration].every((n) => Number.isFinite(n) && n >= 0),
      '条目资料无效'
    );
    check(
      e.refs.every((k) => (items ? items.has(k) : p.items.some((o) => o.id === k))),
      '关联胶囊不存在'
    );
    check(!e.deleted || e.archived, '已移除的条目不能继续使用');
  }
  function validateUsage(u, idx, p, items) {
    check(
      valid(u.name) &&
        valid(u.stamp) &&
        fields(u, 'entryId condition owner') &&
        fields(u, 'archived required', 'boolean'),
      '使用位置资料不完整'
    );
    check(
      !u.owner || (items ? items.has(u.owner) : p.items.some((o) => o.id === u.owner)),
      '使用位置关联的胶囊不存在'
    );
    check(
      !u.entryId || (idx.entries.has(u.entryId) && (u.archived || !idx.entries.get(u.entryId).archived)),
      '使用位置指向无效文案'
    );
  }
  function validateRevision(r, idx, w, prior = idx.revisions) {
    check(
      idx.entries.has(r.entryId) &&
        valid(r.id) &&
        valid(r.lang) &&
        valid(r.variant) &&
        valid(r.at) &&
        fields(r, 'text source baseId author batchId origin group') &&
        list(r.parents) &&
        Object.hasOwn(G.sources, r.source) &&
        typeof r.ai === 'boolean' &&
        (r.state === 'pending' || (r.state === 'draft' && ['human', 'edit'].includes(r.source))),
      '稿件版本或来源无效'
    );
    check(!r.batchId || idx.batches.has(r.batchId), '稿件批次不存在');
    check(
      (!r.baseId || r.parents.includes(r.baseId)) && r.parents.every((k) => prior.has(k)),
      '改稿来源缺失或顺序有误'
    );
  }
  function validate(p) {
    const w = p.writing,
      items = new Set(p.items.map((o) => o.id)),
      folders = new Set();
    for (const f of w.folders) {
      check(
        typeof f.path === 'string' && f.path && f.path === G.path(f.path) && !folders.has(f.path),
        '目录无效或重复'
      );
      folders.add(f.path);
    }
    for (const f of w.filters)
      check(
        valid(f.name) && plain(f.query) && Object.values(f.query).every((v) => typeof v === 'string'),
        '常用筛选无效'
      );
    for (const b of w.batches) check(valid(b.name) && valid(b.at), '批次说明无效');
    for (const e of w.entries) {
      validateEntry(e, p, items);
      check(!e.folder || folders.has(e.folder), '条目目录不存在');
    }
    const idx = {
      entries: new Map(w.entries.map((e) => [e.id, e])),
      batches: new Set(w.batches.map((e) => e.id))
    };
    for (const u of w.usages) validateUsage(u, idx, p, items);
    const prior = new Set(),
      count = new Map();
    for (const r of w.revisions) {
      validateRevision(r, idx, w, prior);
      prior.add(r.id);
      count.set(r.entryId, (count.get(r.entryId) || 0) + 1);
      check(r.number === count.get(r.entryId), '版本序号不连续');
    }
    G.build(w, true);
  }
  function usage(p, owners) {
    const w = p.writing;
    const hit =
      w?.entries.find((e) => e.refs.some((k) => owners.has(k))) || w?.usages.find((u) => owners.has(u.owner));
    if (hit) return '文案策划 · ' + (hit.title || hit.name || '未命名文案');
  }
  // An attribute or action is a dependency even when the entry has no explicit capsule links.
  // Keep its identity after deletion so a missing input cannot silently fall back to a sample.
  function variableUses(w) {
    const byEntry = new Map();
    for (const v of w.variables || []) {
      const id = v.timing === 'attribute' ? v.object : ['key', 'action'].includes(v.type) ? v.action : '';
      if (!id) continue;
      if (!byEntry.has(v.entryId)) byEntry.set(v.entryId, []);
      byEntry.get(v.entryId).push({
        id, label: '变量「' + v.name + '」' + (v.timing === 'attribute' ? ' / 属性「' + v.field + '」' : ' / 操作映射')
      });
    }
    for (const u of w.usages) {
      const uses = byEntry.get(u.entryId);
      if (!u.archived && uses) for (const use of uses) (use.places ??= []).push(u.name);
    }
    return byEntry;
  }
  G.detach = (p, owners) =>
    G.change(p, (t) => {
      for (const e of p.writing.entries)
        if (e.refs.some((k) => owners.has(k)))
          t.entry({ id: e.id, refs: e.refs.filter((k) => !owners.has(k)) });
      for (const u of p.writing.usages) if (owners.has(u.owner)) t.usage({ id: u.id, owner: '' });
    });
  G.features.push({ validate });
  Object.assign(G, { fields, list, validateEntry, validateUsage, validateRevision, usage, variableUses });
})();

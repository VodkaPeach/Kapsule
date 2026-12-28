'use strict';
(() => {
  const W = window.KapsuleWorkbench = {};
  const text = value => typeof value === 'string' && !!value.trim();
  const fields = (row, allowed) => row && typeof row === 'object' && !Array.isArray(row) &&
    Object.keys(row).every(k => allowed.includes(k));
  function check(ok, label) {
    if (!ok) throw new Error(label + '格式无效');
  }
  function records(rows, label, validate) {
    check(Array.isArray(rows), label);
    const ids = new Set();
    for (const r of rows) {
      check(text(r?.id) && !ids.has(r.id), label);
      ids.add(r.id);
      validate(r, label);
    }
  }
  // A missing object is recoverable. A bookmark must never include the rest of the user's editor session.
  W.validateBookmarks = rows => records(rows, '共享书签', (r, label) => {
    check(fields(r, ['id','name','group','target','position']) && text(r.name) && r.name.length <= 160 &&
      typeof r.group === 'string' && r.group.length <= 80, label);
    const t = r.target, p = r.position;
    check(fields(t, ['area','kind','id','owner']) && [t.area,t.kind,t.id].every(text) &&
      (!Object.hasOwn(t, 'owner') || text(t.owner)), label);
    if (Object.hasOwn(r, 'position')) {
      check(fields(p, ['x','y','z','view','game','plan','device','rotated']) &&
        [p.x,p.y,p.z].every(Number.isFinite) && p.z > 0, label);
      if ('view' in p) check(t.area === 'mapping' && ['overview','touch','keyboard','gamepad'].includes(p.view), label);
      for (const k of ['game','plan','device']) if (k in p) check(t.area === 'ui' && text(p[k]), label);
      if ('rotated' in p) check(t.area === 'ui' && typeof p.rotated === 'boolean', label);
    }
  });
  W.validate = w => {
    check(fields(w, ['version','bookmarks','images']) && w.version === 1, '工作台数据');
    if ('bookmarks' in w) W.validateBookmarks(w.bookmarks);
    if ('images' in w) {
      const ids = new Set();
      records(w.images, '工程图片', (r,label) => {
        check(fields(r,['id','name','category','links','data']) && text(r.name) && typeof r.category === 'string',label);
        check(Array.isArray(r.links) && (r.links.length || r.data), label);
        if ('data' in r) check(typeof r.data === 'string' && /^data:image\/(png|jpeg|webp);base64,[a-zA-Z0-9+/]+=*$/.test(r.data),label);
        const spaces = new Set();
        for (const a of r.links) {
          check(fields(a,['space','id']) && ['level','controls'].includes(a.space) && text(a.id) &&
            !['__proto__','constructor','prototype'].includes(a.id),label);
          const key = a.space + ':' + a.id;
          check(!ids.has(key) && !spaces.has(a.space),label);
          ids.add(key);
          spaces.add(a.space);
        }
      });
    }
  };

  W.data = s => s.workbench ??= { version: 1 };

  // Nested controls retain local IDs. Only their containing plan/sheet participates in exchange matching.
  const nested = new Map([
    ['mapping/scenes', ['plans','scenes']], ['mapping/bindings', ['plans','bindings']],
    ['mapping/controls', ['plans','nodes']], ['ui/control', ['plans','nodes']], ['ui/hud',['uiPlans','nodes']],
    ['ui/page',['uiPages','nodes']]
  ]);
  // Screen presets are portable names. Only project-owned devices need a matching record.
  function* viewReferences(p) {
    if (p?.game) yield ['game', 'gameScenes'];
    if (p?.plan) yield ['plan', 'plans'];
    if (p?.device && !Object.hasOwn(window.UID.presets, p.device)) yield ['device', 'uiDevices'];
  }
  function membership(w, scope, part) {
    const X = window.WorkspaceIO, maps = new Map();
    const get = (kind, id) => {
      if (!maps.has(kind)) maps.set(kind, new Map((part[kind] || []).map(r => [r.id, r])));
      return maps.get(kind).get(id);
    };
    return ({ target: t, position: p }) => {
      if (t.area !== w) return false;
      for (const [key, k] of viewReferences(p)) if (!get(k, p[key])) return false;
      if (t.kind === 'board') return w === 'graph' && scope === 'all' && t.id === 'graph' && !t.owner;
      const container = nested.get(w + '/' + t.kind);
      if (!container) return !t.owner && X.allowed[w].includes(t.kind) && !!get(t.kind, t.id);
      const [kind, field] = container;
      let root = get(kind, t.owner);
      if (kind === 'uiPlans' && root?.sourceId) root = get('plans', root.sourceId);
      return !!root?.[field]?.some(n => n.id === t.id && (field !== 'nodes' || !!n.hud === (t.kind === 'hud' || t.kind === 'page')));
    };
  }
  W.forExport = (s, w, scope, part) => (s.workbench?.bookmarks || []).filter(membership(w, scope, part));
  W.checkScope = d => {
    const rows = d.sharedBookmarks;
    W.validateBookmarks(rows);
    check(d.mode === 'full' && !d.taskId && !d.uiTaskId && !d.growthTaskId && rows.every(membership(d.workspace,d.scope,d)),
      '共享书签的交换范围或目标');
  };
  W.merge = ctx => {
    const { d, m, opt, s, included, out, warnings } = ctx;
    const X = window.WorkspaceIO, seen = new Map((s.workbench?.bookmarks || []).map(r => [r.id, r]));
    const contains = membership(d.workspace, d.scope, out);
    const resolve = (k, id) => {
      const to = m.resolve(k, id);
      return included[k]?.has(to) ? to : null;
    };
    for (const row of d.sharedBookmarks) {
      const mark = X.copy(row), t = mark.target, p = mark.position;
      const container = nested.get(t.area + '/' + t.kind);
      if (container) t.owner = resolve(container[0], t.owner);
      else if (t.kind !== 'board') t.id = resolve(t.kind, t.id);
      for (const [key, k] of viewReferences(p)) p[key] = resolve(k, p[key]);
      if (!contains(mark) || (p && Object.values(p).includes(null))) {
        warnings.push(`未导入「${row.name}」书签，所选内容未包含目标`);
        continue;
      }
      if (opt.copy) mark.id = X.uid();
      const prev = seen.get(mark.id);
      if (prev) {
        if (X.canonical(prev) !== X.canonical(mark)) warnings.push(`保留本地书签「${prev.name}」，未覆盖同一标识的内容`);
        continue;
      }
      (W.data(s).bookmarks ??= []).push(mark);
      seen.set(mark.id, mark);
      ctx.sharedAdded = (ctx.sharedAdded || 0) + 1;
    }
  };

})();

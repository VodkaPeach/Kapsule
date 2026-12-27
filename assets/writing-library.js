'use strict';
(() => {
  const G = window.GW;
  const { check, valid, id } = G;
  const categories = [
    '系统与界面',
    '操作提示',
    '状态告警',
    '物品与技能',
    '成长与经济',
    '任务',
    '角色与对话',
    '世界观与叙事',
    '字幕与配音',
    '教学',
    '环境文字'
  ];
  const sources = {
    human: '人工原创',
    edit: '人工修订',
    ai: 'AI 生成',
    rewrite: 'AI 改写',
    external: '外部导入',
    engine: '游戏工程回收',
    unknown: '未知来源'
  };
  const labels = {
    draft: '草稿',
    pending: '待审核',
    returned: '需修改',
    approved: '已批准',
    rejected: '已否决',
    withdrawn: '已撤销',
    closed: '已结束'
  };
  const actions = {
    submit: '提交审核',
    comment: '补充意见',
    approve: '批准',
    reject: '否决',
    return: '退回修改',
    keep: '保留原稿',
    close: '结束比选',
    withdraw: '撤销批准',
    restore: '恢复正式稿',
    confirm: '确认使用位置'
  };
  const effects = {
    submit: 'pending',
    approve: 'approved',
    reject: 'rejected',
    return: 'returned',
    keep: 'closed',
    close: 'closed',
    withdraw: 'withdrawn',
    restore: 'approved'
  };
  const strings = (list = []) => [...new Set(list.map((s) => s.trim()).filter(Boolean))];
  const path = (s) =>
    s
      .split('/')
      .map((v) => v.trim())
      .filter(Boolean)
      .join('/');
  const push = (m, k, v) => {
    if (!m.has(k)) m.set(k, []);
    m.get(k).push(v);
  };
  const slot = (entryId, lang, variant = 'default') => [entryId, lang, variant].join('\n');
  const track = (r) => slot(r.entryId, r.lang, r.variant);
  const cache = new WeakMap();
  // Books are immutable after a transaction. Indexes belong to a single book, never to a project ID.
  function build(w, validate = false) {
    const m = Object.fromEntries(G.collections.map((name) => [name, new Map(w[name].map((v) => [v.id, v]))]));
    const perEntry = new Map(),
      places = new Map(),
      history = new Map(),
      versions = new Map(),
      decisions = new Map(),
      ai = new Set(),
      statuses = new Map(),
      latest = new Map(),
      official = new Map(),
      confirmations = new Map(),
      approvals = new Map();
    const status = (r) => statuses.get(r.id) || r.state;
    const formal = (entryId, lang = w.language, variant = 'default') =>
      official.get(slot(entryId, lang, variant));
    function revision(r) {
      push(perEntry, r.entryId, r);
      push(versions, track(r), r);
      latest.set(track(r), r);
      if (r.source === 'ai' || r.source === 'rewrite' || r.ai || r.parents.some((k) => ai.has(k)))
        ai.add(r.id);
    }
    function decision(d) {
      const r = m.revisions.get(d.revisionId);
      if (validate) G.validateDecision(d, r, status(r), r && official.get(track(r)));
      const key = track(r);
      if (effects[d.action]) statuses.set(r.id, effects[d.action]);
      if (['restore', 'approve'].includes(d.action) || (d.action === 'withdraw' && official.get(key) === r)) {
        if (d.action === 'withdraw') {
          official.delete(key);
          approvals.delete(key);
        } else {
          official.set(key, r);
          approvals.set(key, d);
        }
      }
      for (const u of d.positions)
        if (u.confirmed)
          confirmations.set(slot(u.id, r.lang, r.variant), u.stamp + '\n' + approvals.get(key).id);
      push(history, r.id, d);
      push(decisions, r.entryId, d);
    }
    for (const u of w.usages) if (u.entryId && !u.archived) push(places, u.entryId, u);
    for (const r of w.revisions) revision(r);
    for (const d of w.decisions) decision(d);
    return Object.assign(m, {
      places,
      latest,
      official,
      approvals,
      perEntry,
      history,
      decisions,
      versions,
      revision,
      decision,
      status,
      formal,
      hasAI: (r) => ai.has(r.id),
      positions: (id) => places.get(id) || [],
      all: (id) => perEntry.get(id) || [],
      newest: (id, lang = w.language, variant = 'default') => latest.get(slot(id, lang, variant)),
      confirmed: (u, r) =>
        !!r &&
        official.get(track(r)) === r &&
        confirmations.get(slot(u.id, r.lang, r.variant)) === u.stamp + '\n' + approvals.get(track(r))?.id
    });
  }
  function index(w) {
    if (!cache.has(w)) cache.set(w, build(w));
    return cache.get(w);
  }
  function transaction(p) {
    const w = { ...p.writing },
      project = { ...p, writing: w };
    const idx = build(w),
      changed = new Set(),
      touched = new Map();
    const now = new Date().toISOString();
    function write(name, row) {
      const map = idx[name];
      check(map && valid(row.id), '缺少有效标识');
      if (!changed.has(name)) {
        w[name] = w[name].slice();
        changed.add(name);
      }
      if (map.has(row.id)) {
        check(!['decisions', 'revisions'].includes(name), '历史记录不可覆盖');
        if (!touched.has(name)) touched.set(name, new Map(w[name].map((v, i) => [v.id, i])));
        w[name][touched.get(name).get(row.id)] = row;
      } else {
        touched.get(name)?.set(row.id, w[name].length);
        w[name].push(row);
      }
      map.set(row.id, row);
      G.invalidateRelated?.(idx, name);
      return row;
    }
    function remove(name, k) {
      check(!['decisions', 'revisions'].includes(name), '历史记录不可删除');
      for (const feature of G.features) feature.remove?.(t, name, k);
      idx[name].delete(k);
      G.invalidateRelated?.(idx, name);
      w[name] = w[name].filter((v) => v.id !== k);
      changed.add(name);
      touched.delete(name);
    }
    const t = { w, project, idx, write, remove, now };
    function folder(name) {
      const parts = path(name).split('/');
      let current = '';
      for (const part of parts) {
        if (!part) continue;
        current = path(current + '/' + part);
        if (!w.folders.some((f) => f.path === current)) write('folders', { id: id('folder'), path: current });
      }
      return current;
    }
    function entry(raw = {}) {
      const old = idx.entries.get(raw.id);
      const e = {
        id: id('text'),
        title: '',
        category: '',
        folder: '',
        tags: [],
        refs: [],
        favorite: false,
        archived: false,
        purpose: '',
        speaker: '',
        listener: '',
        tone: '',
        limit: 0,
        duration: 0,
        context: '',
        reference: '',
        ...old,
        ...raw
      };
      e.title = e.title.trim();
      e.category = e.category.trim();
      e.tags = strings(e.tags);
      e.refs = strings(e.refs);
      e.folder = folder(e.folder);
      check(!e.archived || !idx.positions(e.id).length, '请先替换或解除这些位置的关联');
      G.validateEntry(e, project);
      // Changing the speaker or intent can change the rules for an already approved line.
      if (
        old &&
        ['speaker', 'listener', 'tone', 'category', 'purpose', 'context', 'limit', 'duration'].some(
          (k) => old[k] !== e[k]
        )
      ) {
        for (const u of [...idx.positions(e.id)]) usage({ id: u.id });
      }
      return write('entries', e);
    }
    function usage(raw) {
      const old = idx.usages.get(raw.id);
      const u = {
        id: id('use'),
        entryId: '',
        name: '',
        condition: '',
        required: true,
        archived: false,
        owner: '',
        ...old,
        ...raw,
        stamp: id('place')
      };
      u.name = u.name.trim();
      G.validateUsage(u, idx, project);
      if (old?.entryId)
        idx.places.set(
          old.entryId,
          idx.positions(old.entryId).filter((v) => v.id !== old.id)
        );
      if (u.entryId && !u.archived) push(idx.places, u.entryId, u);
      return write('usages', u);
    }
    function revise(entryId, text, options = {}) {
      const e = idx.entries.get(entryId);
      check(e && !e.archived, '未找到可编辑的文案条目');
      const lang = options.lang || w.language,
        variant = options.variant || 'default';
      const last = idx.newest(entryId, lang, variant),
        baseId = options.baseId ?? last?.id ?? '';
      const source = options.source || (baseId ? 'edit' : 'human');
      const parents = strings([baseId, ...(options.parents || [])]);
      const r = {
        id: options.id || id('rev'),
        entryId,
        lang,
        variant,
        number: idx.all(entryId).length + 1,
        text,
        parents,
        baseId,
        author: options.author || '',
        source,
        at: now,
        batchId: options.batchId || '',
        state:
          !options.submit && ['human', 'edit'].includes(source) && (!last || options.draft)
            ? 'draft'
            : 'pending',
        ai: !!options.ai,
        origin: options.origin || '',
        group: options.group || ''
      };
      for (const feature of G.features) feature.revise?.(t, r, options);
      check(!idx.revisions.has(r.id), '版本标识重复');
      G.validateRevision(r, idx, w);
      write('revisions', r);
      idx.revision(r);
      return r;
    }
    function fork(entryId, positionIds, text, opts = {}) {
      const src = idx.entries.get(entryId);
      check(src && !src.archived, '未找到共享条目');
      const row = entry({
        ...src,
        id: id('text'),
        title: opts.title ?? src.title + ' · 副本',
        favorite: false
      });
      for (const f of G.features) f.fork?.(t, entryId, row.id);
      for (const k of positionIds) {
        const u = idx.usages.get(k);
        check(u && !u.archived && u.entryId === entryId, '共享范围已变化，请重新核对');
        usage({ id: k, entryId: row.id });
      }
      const parent = opts.baseId || idx.formal(entryId)?.id || idx.newest(entryId)?.id;
      if (text != null) revise(row.id, text, { ...opts, baseId: parent, submit: true });
      return row;
    }
    function archive(entryId, replacement = '', deleted = false) {
      const affected = [...idx.positions(entryId)];
      check(idx.entries.has(entryId) && replacement !== entryId, '请更换替代文案');
      check(!affected.length || replacement, '仍有使用位置，请先替换或解除关联');
      for (const u of affected) usage({ id: u.id, entryId: replacement });
      const historic = idx.all(entryId).length > 0;
      if (deleted && !historic) {
        for (const f of G.features) f.removeEntry?.(t, entryId);
        remove('entries', entryId);
      } else entry({ id: entryId, archived: true, deleted: !!deleted });
    }
    Object.assign(t, {
      entry,
      folder,
      usage,
      revise,
      fork,
      archive,
      review: (...args) => G.review(t, ...args),
      confirm: (k, r, opts) => G.review(t, r, 'confirm', { ...opts, positions: [k] })
    });
    return t;
  }
  function change(project, mutate) {
    const t = transaction(project);
    mutate(t);
    return t.w;
  }
  Object.assign(G, {
    categories,
    sources,
    labels,
    actions,
    effects,
    strings,
    path,
    slot,
    track,
    build,
    index,
    transaction,
    change
  });
})();

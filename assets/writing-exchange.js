'use strict';
(() => {
  const G = window.GW;
  const { valid, plain, check, id } = G;
  const names = { entries: '条目', usages: '使用位置', texts: '稿件', materials: '相关资料' };
  const entryKeys =
    'id title category folder tags refs purpose speaker listener tone limit duration context reference'.split(
      ' '
    );
  const usageKeys = 'id name condition required owner entryId'.split(' ');
  const textKeys = 'id entryId text lang variant source author baseId parents ai group translationOf'.split(
    ' '
  );
  const pick = (row, keys) =>
    Object.fromEntries(keys.filter((k) => Object.hasOwn(row, k)).map((k) => [k, row[k]]));
  const token = (kind, key) => kind + '/' + key;
  const adapters = new Map();
  const hash = (row) => window.WorkspaceIO.fingerprint(row);
  function bookmarkFilter(d) {
    const rows = new Map();
    for (const [k, values] of [
      ['entries', d.entries],
      ['usages', d.usages],
      ['revisions', d.texts]
    ])
      rows.set(k, new Map(values.map((v) => [v.id, v])));
    return ({ target: t, position }) => {
      const v = rows.get(t.kind)?.get(t.id);
      return (
        !position &&
        t.area === 'writing' &&
        !!v &&
        (t.kind === 'revisions' ? t.owner === v.entryId : !t.owner)
      );
    };
  }
  function parseFile(d) {
    const keys = [
      'type',
      'version',
      'workspace',
      'mode',
      'scope',
      'source',
      'name',
      'ids',
      'language',
      'batch',
      'baseline',
      'delete',
      'decisions',
      'taskId',
      'task',
      'feedback',
      'sharedBookmarks',
      ...Object.keys(names)
    ];
    for (const k of Object.keys(d)) check(keys.includes(k), '不支持的交换范围 · ' + k);
    check(!d.language || valid(d.language), '原文语言无效');
    check(!d.taskId || valid(d.taskId), '任务标识无效');
    if (d.feedback !== undefined) {
      check(Array.isArray(d.feedback), '反馈格式无效');
      check(!d.feedback.length || G.acceptFeedback, '缺少审校建议模块，无法接收');
    }
    check(!d.batch || (plain(d.batch) && valid(d.batch.name)), '批次名称无效');
    check(!d.baseline || plain(d.baseline), '缺少有效比较基准');
    check(
      !d.delete ||
        (plain(d.delete) &&
          Object.entries(d.delete).every(([key, v]) => Object.hasOwn(names, key) && G.list(v))),
      '删除建议无效'
    );
    if (d.scope === 'selection') check(G.list(d.ids) && d.ids.length, '请指定文案范围');
    const selected = new Set(d.ids);
    for (const k of Object.keys(names)) {
      d[k] ??= [];
      check(Array.isArray(d[k]), names[k] + '须为数组');
      const ids = new Set();
      for (const row of d[k]) {
        check(plain(row) && valid(row.id) && !ids.has(row.id), names[k] + '标识无效或重复');
        ids.add(row.id);
        if (k === 'texts')
          check(
            valid(row.entryId) &&
              typeof row.text === 'string' &&
              (!row.lang || valid(row.lang)) &&
              (!row.translationOf || valid(row.translationOf)) &&
              (!row.variant || valid(row.variant)) &&
              (!row.parents || G.list(row.parents)),
            '稿件缺少条目、正文或有效语言'
          );
        if (k === 'usages') check(valid(row.name) && (!row.entryId || valid(row.entryId)), '使用位置无效');
        if (k === 'entries')
          check(
            ['tags', 'refs'].every((key) => !Object.hasOwn(row, key) || G.list(row[key])),
            '文案标签或关联对象无效'
          );
        if (k === 'materials') check(adapters.has(row.kind) && plain(row.value), '不支持的文案资料');
        if (d.scope === 'selection')
          check(selected.has(k === 'entries' ? row.id : row.entryId), '内容超出所选条目范围');
      }
    }
    if (d.sharedBookmarks !== undefined) {
      check(d.mode === 'full' && !d.taskId && window.KapsuleWorkbench, '共享书签仅支持完整范围文件');
      window.KapsuleWorkbench.validateBookmarks(d.sharedBookmarks);
      check(d.sharedBookmarks.every(bookmarkFilter(d)), '共享书签超出文案范围');
    }
    return d;
  }
  function exportFile(p, opt = {}) {
    const w = p.writing,
      idx = G.index(w),
      scope = opt.scope || 'all';
    const ids = new Set(opt.ids || []);
    check(scope === 'all' || ids.size, '请先在文案表选择条目');
    const selected = (k) => scope === 'all' || ids.has(k);
    const entries = w.entries.filter((e) => !e.archived && selected(e.id)).map((e) => pick(e, entryKeys));
    const active = new Set(entries.map((e) => e.id));
    const usages = w.usages
      .filter((u) => !u.archived && (active.has(u.entryId) || (!u.entryId && scope === 'all')))
      .map((u) => pick(u, usageKeys));
    const texts = w.revisions
      .filter((r) => active.has(r.entryId))
      .map((r) => ({ ...pick(r, textKeys), ai: idx.hasAI(r) }));
    const materials = [];
    for (const [kind, adapter] of adapters)
      for (const v of adapter.export(p, scope, active, opt))
        materials.push({ kind, id: kind + '/' + v.id, entryId: v.entryId || '', value: v });
    const d = {
      ...window.WorkspaceIO.defaults,
      workspace: 'writing',
      name: p.meta.title,
      language: w.language,
      source: p.exchange?.source || opt.source,
      mode: 'full',
      scope,
      ...(scope === 'all' ? {} : { ids: [...ids] }),
      entries,
      usages,
      texts,
      materials,
      baseline: {}
    };
    for (const k of Object.keys(names)) for (const row of d[k]) d.baseline[token(k, row.id)] = hash(row);
    if (opt.sharedBookmarks && p.workbench?.bookmarks?.length) {
      const marks = p.workbench.bookmarks.filter(bookmarkFilter(d));
      if (marks.length) d.sharedBookmarks = marks;
    }
    return structuredClone(d);
  }
  function deltaFile(p, opt) {
    const before = p.snapshots?.find((s) => s.id === opt.snapshot)?.data;
    const links =
      p.exchange?.links?.filter((v) => v.workspace === 'writing' && v.source === opt.origin) || [];
    check(before || links.length, '请选择可用的历史快照或同步来源');
    const file = exportFile(p, opt);
    const old = before ? exportFile(before, opt) : { baseline: {} };
    if (!before) {
      for (const k of Object.keys(names)) old[k] = [];
      const ids = new Set(opt.ids || []);
      for (const link of links) {
        const k = link.kind.slice('writing.'.length);
        if (!Object.hasOwn(names, k) || (file.scope === 'selection' && !ids.has(link.base.entryId))) continue;
        old[k].push({ id: link.id });
        old.baseline[token(k, link.id)] = link.base.digest;
      }
    }
    file.mode = 'delta';
    delete file.sharedBookmarks;
    file.delete = {};
    for (const k of Object.keys(names)) {
      const keep = new Set(file[k].map((v) => v.id));
      file[k] = file[k].filter((row) => old.baseline[token(k, row.id)] !== hash(row));
      const removed = old[k].filter((row) => !keep.has(row.id)).map((row) => row.id);
      if (removed.length) file.delete[k] = removed;
    }
    file.baseline = old.baseline;
    return file;
  }
  function preview(p, d, opt) {
    const stages = compare(p, d, opt);
    let step;
    do {
      step = stages.next();
    } while (!step.done);
    return step.value;
  }
  // Each row yields once, including blocked suggestions and duplicates.
  function comparisonCount(d) {
    const lists = [
      ...Object.keys(names).map((k) => d[k]),
      d.feedback,
      d.sharedBookmarks,
      ...Object.values(d.delete || {})
    ];
    return lists.reduce((n, rows) => n + (rows?.length || 0), 0);
  }
  // Both synchronous callers and the cancellable browser preview run this same isolated transaction.
  function* compare(p, d, opt = {}) {
    check(!opt.mode || opt.mode === 'merge', '文案文件仅允许按预览合并。恢复审核记录请另开受信任备份');
    const X = window.WorkspaceIO;
    const t = G.transaction(p),
      { idx, w } = t;
    const rows = [],
      problems = [],
      skipped = new Set(opt.skip),
      accept = new Set(opt.accept);
    const source = d.source || '来源未注明',
      capsules = new Set(p.items.map((o) => o.id));
    const mapped = new Map(),
      origins = new Map(w.revisions.filter((r) => r.origin).map((r) => [r.origin, r]));
    const refs = (a) => a.filter((v) => capsules.has(v));
    check(!d.taskId || G.authorize, '缺少本机任务授权，请从原设备的 AI 任务接收');
    const allow = G.authorize?.(p, d, opt);
    let batch;
    function ensureBatch() {
      if (!batch) {
        batch = {
          id: id('batch'),
          name: d.batch?.name || d.name?.trim().slice(0, 200) || '外部改稿',
          source,
          at: t.now
        };
        G.describeBatch?.(batch, d, opt);
        t.write('batches', batch);
      }
      return batch;
    }
    function add(
      k,
      row,
      before,
      after,
      apply,
      { conflict = false, reason = '', message = '', label, required = false } = {}
    ) {
      const key = token(k, row.id);
      const forbidden = allow?.(k, row);
      const blocked = forbidden || reason || '';
      const selected = !blocked && !skipped.has(key) && (!conflict || accept.has(key));
      const line = {
        key,
        kind: k,
        id: row.id,
        entryId: k === 'entries' ? row.id : row.entryId,
        before,
        after,
        label: label || names[k],
        conflict,
        blocked,
        message,
        selected,
        required
      };
      if (opt.rightFor && !blocked) line.right = opt.rightFor(row);
      rows.push(line);
      if (selected) apply();
      return line;
    }
    for (const raw of d.entries) {
      yield;
      const e = pick(raw, entryKeys),
        old = idx.entries.get(e.id);
      if (old && hash(pick(old, Object.keys(e))) === hash(e)) continue;
      const missing = (e.refs || []).filter((k) => !capsules.has(k));
      const conflict = !!old || !!missing.length;
      const message = missing.length ? '未找到胶囊 ' + missing.join('、') + '。选中将略过缺少的关联' : '';
      const data = {
        ...e,
        ...(missing.length ? { refs: G.strings([...(old?.refs || []), ...refs(e.refs)]) } : {})
      };
      add(
        'entries',
        e,
        old && pick(old, Object.keys(e)),
        e,
        () => {
          t.entry(data);
          if (old) for (const u of [...idx.positions(e.id)]) t.usage({ id: u.id });
        },
        { conflict, message, reason: old?.archived ? '条目已归档' : '' }
      );
    }
    for (const raw of d.usages) {
      yield;
      const u = pick(raw, usageKeys),
        old = idx.usages.get(u.id);
      if (old && hash(pick(old, Object.keys(u))) === hash(u)) continue;
      const missing = !!u.owner && !capsules.has(u.owner);
      const reason =
        old && d.scope === 'selection' && !d.ids.includes(old.entryId)
          ? '原使用位置不在选区内'
          : u.entryId && !idx.entries.has(u.entryId)
            ? '请先接收关联条目'
            : old?.archived
              ? '位置已停用'
              : '';
      add(
        'usages',
        u,
        old && pick(old, Object.keys(u)),
        u,
        () => t.usage({ ...u, ...(missing ? { owner: old?.owner || '' } : {}) }),
        { conflict: !!old || missing, reason, message: missing ? '缺少对应胶囊，选中将略过该关联' : '' }
      );
    }
    for (const raw of d.texts) {
      yield;
      const row = pick(raw, textKeys),
        e = idx.entries.get(row.entryId) || G.incomingTarget?.(t, row, opt);
      const lang = row.lang || d.language || w.language,
        variant = row.variant || 'default';
      const original = idx.revisions.get(row.id);
      const same =
        original?.entryId === row.entryId && original.lang === lang && original.variant === variant;
      const origin = JSON.stringify([source, row.id, row.entryId, lang, variant, hash(row.text)]);
      if ((same && original.text === row.text) || origins.has(origin)) {
        mapped.set(row.id, same && original.text === row.text ? original.id : origins.get(origin).id);
        continue;
      }
      const latest = idx.newest(row.entryId, lang, variant);
      const lookup = (k) => mapped.get(k) || (idx.revisions.has(k) ? k : '');
      const parent = G.authorizedBase?.(opt, row) ?? (same ? row.id : lookup(row.baseId));
      const baseId = parent || latest?.id || '';
      const formal = idx.formal(row.entryId, lang, variant);
      const reason = !e
        ? '请先接收对应条目'
        : e.archived
          ? '条目已归档'
          : !row.text.trim()
            ? '正文为空'
            : G.incomingReason?.(t, d, row, opt);
      const originalSource = G.originalSource?.(t, row, opt, lookup, parent, lang, variant);
      const primary = idx.formal(row.entryId, w.language, variant);
      const late = originalSource
        ? primary && primary.id !== originalSource.id
        : parent && formal && formal.id !== parent;
      const ai = !!(d.taskId || opt.ai || row.ai || ['ai', 'rewrite'].includes(row.source));
      const label = late ? '依据旧稿' : latest ? '改稿' : '新稿';
      const line = add(
        'texts',
        row,
        formal?.text ?? latest?.text,
        row.text,
        () => {
          G.incomingTarget?.(t, row, opt, true);
          const r = t.revise(row.entryId, row.text, {
            ...G.incomingOptions?.(t, d, row, opt),
            id: !original ? row.id : id('rev'),
            origin,
            translationOf: originalSource?.id || '',
            lang,
            variant,
            baseId,
            parents: opt.grant ? [] : (row.parents || []).map(lookup).filter(Boolean),
            group: opt.grant ? opt.grant.id : row.group || '',
            source: ai ? (baseId ? 'rewrite' : 'ai') : opt.engine ? 'engine' : 'external',
            ai,
            author: typeof row.author === 'string' ? row.author : '',
            batchId: ensureBatch().id
          });
          mapped.set(row.id, r.id);
          origins.set(origin, r);
        },
        {
          label,
          reason,
          message: late
            ? '回传所依据的版本已变更，当前正式稿保持不变'
            : row.baseId && !parent
              ? '未能对应原稿，保留外部来源并另建待审稿'
              : ''
        }
      );
      if (late) {
        line.base = originalSource?.text ?? idx.revisions.get(parent)?.text;
        if (originalSource) line.currentSource = primary.text;
      }
      line.title = e?.title;
      if (line.selected) line.targetId = mapped.get(row.id);
    }
    // A time track can refer to a take in the same file, in either file order.
    const materials = d.materials.filter((m) => m.kind !== 'captionTracks');
    for (const m of d.materials) if (m.kind === 'captionTracks') materials.push(m);
    for (const row of materials) {
      yield;
      adapters.get(row.kind).preview({ t, d, opt, row, add, mapped, ensureBatch });
    }
    for (const [k, list] of Object.entries(d.delete || {}))
      for (const key of list) {
        yield;
        add(k, { id: key }, key, '建议删除', () => {}, {
          reason: '请在库内检查引用后手动处理。导入不会删除文案或历史'
        });
      }
    if (d.feedback?.length) yield* G.acceptFeedback({ t, d, opt, add, ensureBatch });
    const bookmarks = [];
    if (d.sharedBookmarks?.length) {
      const existing = new Map((p.workbench?.bookmarks || []).map((x) => [x.id, x]));
      const ignored = new Set(rows.filter((v) => !v.selected).map((v) => v.key));
      for (const mark of d.sharedBookmarks) {
        yield;
        const next = structuredClone(mark),
          target = next.target;
        const kind = target.kind === 'revisions' ? 'texts' : target.kind;
        const skippedTarget = ignored.has(token(kind, target.id));
        if (kind === 'texts') target.id = mapped.get(target.id);
        const old = existing.get(mark.id);
        if (old && X.canonical(old) === X.canonical(next)) continue;
        const reason = old
          ? '保留同一标识的本地书签'
          : skippedTarget || !target.id || !idx[target.kind].has(target.id)
            ? '对应目标未接收'
            : '';
        add('bookmarks', mark, old, next, () => bookmarks.push(next), {
          label: '共享书签 · ' + mark.name,
          reason
        });
      }
    }
    const accepted = rows.filter((row) => row.selected);
    const counts = {
      接收: accepted.length,
      待审核: accepted.filter((v) => v.kind === 'texts').length,
      自动批准: 0,
      未接收: rows.length - accepted.length
    };
    const { snapshots, ...base } = p;
    const result = {
      ...base,
      writing: w,
      exchange: structuredClone(
        p.exchange || { source: opt.targetSource || X.uid(), links: [], pending: [], records: [] }
      )
    };
    if (bookmarks.length)
      result.workbench = {
        version: 1,
        ...p.workbench,
        bookmarks: [...(p.workbench?.bookmarks || []), ...bookmarks]
      };
    if (accepted.length) {
      G.validate(result);
      if (d.source) {
        const links = (result.exchange.links ??= []);
        const records = new Map(
          links
            .filter((v) => v.workspace === 'writing' && v.source === source)
            .map((v) => [token(v.kind, v.id), v])
        );
        const exported = exportFile(result);
        const materialRows = new Map(exported.materials.map((v) => [v.id, v]));
        for (const v of accepted) {
          if (v.kind === 'bookmarks') continue;
          const key = v.kind === 'texts' ? mapped.get(v.id) : v.id;
          const digest = exported.baseline[token(v.kind, key)];
          if (!digest) continue;
          const kind = 'writing.' + v.kind,
            base = { digest, entryId: v.entryId || materialRows.get(v.id)?.entryId || '' };
          const previous = records.get(token(kind, key));
          if (previous) previous.base = base;
          else links.push({ workspace: 'writing', source, kind, id: key, key: v.id, base });
        }
      }
    }
    return { d, opt, rows, counts, problems, result, changed: !!accepted.length };
  }
  const fileCounts = (d) =>
    Object.keys(names)
      .filter((k) => d[k].length)
      .map((k) => names[k] + ' ' + d[k].length);
  const sample = () => ({
    type: 'kapsule-workspace',
    version: 1,
    workspace: 'writing',
    source: 'ship-log',
    mode: 'full',
    scope: 'all',
    name: '沉船打捞 · 氧气',
    entries: [
      {
        id: 'oxygen',
        title: '低氧告警',
        category: '状态告警',
        folder: '生存/氧气',
        tags: ['紧急', 'HUD'],
        limit: 14,
        purpose: '提醒潜水员撤离',
        context: '附近无补给站'
      }
    ],
    usages: [
      { id: 'explore-low', name: '探索 HUD', condition: '氧气低于 15%', entryId: 'oxygen', required: true }
    ],
    texts: [{ id: 'oxygen-v1', entryId: 'oxygen', source: 'ai', text: '氧气不足，请尽快返回。' }]
  });
  function prompt(state, source) {
    return [
      '仅返回 kapsule-workspace v1 的 writing JSON。先查同用途的正式稿，以稳定标识登记具体使用位置。缺稿时登记必需性、触发条件和用途。新增稿标为 ai，改稿标为 rewrite 并给出 baseId。请勿代人批准、确认位置、解除阻断、改变审核要求或改写胶囊。开发测试须标明未批准。正式接入仅用经人工批准并确认适用的具体版本。',
      '字幕、配音仅提交授权范围内的正文和制作建议。字幕片段合起来须与指定台本一致，表演说明与台词分开。请勿附加录音二进制、试听结论、采用决定或时间轴核对记录。',
      '示例',
      JSON.stringify(sample()),
      ...(state
        ? [
            '当前工程可引用标识',
            JSON.stringify({
              source,
              entries: state.writing.entries
                .filter((e) => !e.archived)
                .map((e) => ({
                  id: e.id,
                  title: e.title,
                  revision: G.index(state.writing).formal(e.id)?.id
                })),
              capsules: state.items.map(({ id, title }) => ({ id, title }))
            })
          ]
        : [])
    ].join('\n');
  }
  Object.assign(G, {
    parseFile,
    exportFile,
    deltaFile,
    preview,
    compare,
    comparisonCount,
    adapters,
    fileCounts,
    sample,
    prompt
  });
})();

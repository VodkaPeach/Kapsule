'use strict';
(() => {
  const G = window.GW,
    { valid, check, plain, recordFields: fields, id } = G;
  const kinds = {
    style: '整体风格',
    term: '游戏术语',
    voice: '角色语言',
    world: '世界观设定',
    document: '背景文档',
    system: '系统提示',
    format: '格式规范',
    ban: '禁用表达',
    example: '写作范例'
  };
  const statuses = { confirmed: '已确定', proposed: '暂定', retired: '已废弃', disputed: '有争议' };
  const intentions = {
    honest: '如实表达认知',
    hide: '有意隐瞒',
    lie: '故意说谎',
    guess: '猜测',
    quote: '转述'
  };
  const canonical = (v) => window.WorkspaceIO.canonical(v);
  const arrays = [
    'aliases',
    'historic',
    'avoid',
    'banned',
    'phrases',
    'clues',
    'contradicts',
    'capsules',
    'levels',
    'related',
    'representative'
  ];
  const keys =
    'id name subject meaning full short example notes speaker category scene emotion stage language audience identity experience traits culture address before after lesson secret'.split(
      ' '
    );
  const base = {
    ...Object.fromEntries(keys.map((k) => [k, ''])),
    kind: 'style',
    status: 'confirmed',
    hard: false,
    enabled: true,
    limit: 0
  };
  const strings = (a) => {
    check(Array.isArray(a) && a.every(valid), '规范资料需使用非空文字列表');
    return G.strings(a);
  };
  function parseStandard(v) {
    const row = fields(v, base);
    check(
      valid(row.id) &&
        valid(row.name) &&
        Object.hasOwn(kinds, row.kind) &&
        Object.hasOwn(statuses, row.status),
      '规范需要名称和类型'
    );
    if (row.kind === 'voice') row.speaker ||= row.name;
    check(Number.isInteger(row.limit) && row.limit >= 0, '字数要求应为非负整数');
    for (const k of arrays) row[k] = strings(v[k] || []);
    check(Array.isArray(v.disclosure || []) && Array.isArray(v.knowledge || []), '知情或揭露范围应为列表');
    row.disclosure = (v.disclosure || []).map((a) =>
      fields(a, { stage: '', scene: '', condition: '', public: '', reveal: false })
    );
    row.knowledge = (v.knowledge || []).map((a) => {
      const x = fields(a, { speaker: '', stage: '', belief: '', knows: false });
      check(valid(x.speaker), '请填写知情者');
      return x;
    });
    check(
      new Set(row.disclosure.map((a) => canonical([a.stage, a.scene, a.condition]))).size ===
        row.disclosure.length,
      '同一揭露条件只能有一条记录'
    );
    check(
      new Set(row.knowledge.map((a) => canonical([a.speaker, a.stage]))).size === row.knowledge.length,
      '同一角色和阶段只能有一份认知'
    );
    if (row.kind === 'term') check(!row.banned.includes(row.name), '术语不能同时是禁用词');
    return row;
  }
  G.collections.push('standards', 'editions', 'waivers', 'wording', 'standardOffers');
  function standard(t, v, { by, reason } = {}) {
    const old = t.idx.standards.get(v.id);
    const raw = parseStandard({ ...old, ...v, id: v.id || id('rule') });
    check(valid(by) && typeof reason === 'string' && reason.trim(), '请署名并注明修订原因');
    if (old && raw.kind === 'term' && old.name !== raw.name)
      raw.historic = G.strings([...raw.historic, old.name]).filter((v) => v !== raw.name);
    if (old && canonical(parseStandard(old)) === canonical(raw)) return old;
    const stamp = id('edition'),
      number = (old?.number || 0) + 1;
    const row = { ...raw, stamp, number };
    t.write('editions', { id: stamp, ruleId: row.id, number, reason, by, at: t.now, value: raw });
    return t.write('standards', row);
  }
  const normalize = (v) => {
    const row = fields(v, {
      id: '',
      entryId: '',
      scene: '',
      stage: '',
      emotion: '',
      condition: '',
      intent: 'honest',
      links: []
    });
    check(Object.hasOwn(intentions, row.intent), '表达意图无效');
    row.links = strings(row.links);
    return row;
  };
  const setContext = G.material('writingContexts', '剧情与规范语境', {
    normalize,
    known: (v, idx) =>
      G.related(idx, 'writingContexts', v.entryId).some((x) => x.id !== v.id) ? '已有另一条语境记录' : '',
    copy: (a) => ({ ...a, id: id('context') }),
    save(t, row) {
      const old = t.idx.writingContexts.get(row.id);
      if (old && canonical(old) === canonical(row)) return old;
      for (const u of [...t.idx.positions(row.entryId)]) t.usage({ id: u.id });
      return t.write('writingContexts', row);
    }
  });
  const contextOf = (idx, k) =>
    G.related(idx, 'writingContexts', k)[0] || {
      stage: '',
      scene: '',
      emotion: '',
      condition: '',
      intent: 'honest',
      links: []
    };
  function writingContext(t, v) {
    const old = contextOf(t.idx, v.entryId);
    return setContext(t, { ...old, ...v, id: old.id || v.id || v.entryId });
  }
  function waive(t, ruleId, entryId, { by, note, revoke = false } = {}) {
    const rule = t.idx.standards.get(ruleId);
    check(
      rule && t.idx.entries.has(entryId) && valid(by) && note?.trim(),
      '请选择规范和条目，署名并说明例外原因'
    );
    return t.write('waivers', {
      id: id('exception'),
      ruleId,
      stamp: rule.stamp,
      entryId,
      by,
      note,
      at: t.now,
      revoke: !!revoke
    });
  }
  function keepWording(t, ruleId, k, { by, note } = {}) {
    const v = t.idx.standards.get(ruleId),
      r = t.idx.revisions.get(k);
    check(v && r && valid(by) && note?.trim(), '请署名并说明保留原文的原因');
    check(
      !G.issues(t.project, r, t.idx).some((a) => a.ruleId === ruleId && a.level === 'block'),
      '硬性要求需先修正或在规则上授权例外'
    );
    return t.write('wording', {
      id: id('keep'),
      entryId: r.entryId,
      revisionId: k,
      ruleId,
      stamp: v.stamp,
      by,
      note,
      at: t.now
    });
  }
  function chooseExample(t, k, { name, original, reason, by, related = [] } = {}) {
    const r = t.idx.revisions.get(k),
      old = t.idx.revisions.get(original ?? r?.baseId);
    check(r && t.idx.status(r) === 'approved', '只能选用已批准的范例');
    check(!old || old.entryId === r.entryId, '请选择同一条文案的对照稿');
    return standard(
      t,
      {
        name,
        kind: 'example',
        before: old?.text || '',
        after: r.text,
        lesson: reason,
        representative: [k],
        related,
        category: t.idx.entries.get(r.entryId).category,
        language: r.lang
      },
      { by, reason }
    );
  }
  const terms = (v) =>
    G.strings(
      [
        v.name,
        v.full,
        v.short,
        ...v.aliases,
        ...v.historic,
        ...v.avoid,
        ...v.banned,
        ...v.clues,
        ...v.contradicts
      ].filter(Boolean)
    );
  function impact(p, v, idx = G.index(p.writing)) {
    const current = idx.standards.get(v.id),
      words = G.strings([...terms(v), ...(current ? terms(current) : [])]);
    const same = !!current && canonical(parseStandard(current)) === canonical(parseStandard(v));
    const out = [];
    for (const [slot, latest] of idx.latest) {
      const formal = idx.official.get(slot);
      for (const r of new Set([formal, latest])) {
        if (!r || (!G.active(idx, r) && r !== formal)) continue;
        const e = idx.entries.get(r.entryId);
        if (e.archived) continue;
        const ctx = contextOf(idx, e.id);
        const direct =
          ctx.links.includes(v.id) ||
          v.representative.includes(r.id) ||
          v.capsules.some((k) => e.refs.includes(k));
        const hit = words.find((x) => r.text.includes(x));
        const scope = G.priority(v, e, ctx, r);
        if (!direct && !hit && !(scope >= 0 && !['term', 'world', 'document', 'example'].includes(v.kind)))
          continue;
        const approval = idx.approvals.get(slot);
        if (same && G.related(idx, 'wording', e.id).some((a) => a.stamp === v.stamp && a.revisionId === r.id))
          continue;
        const reviewed = same && r === formal && approval?.standards?.some((a) => a.stamp === v.stamp);
        out.push({
          entryId: e.id,
          revisionId: r.id,
          direct,
          hit,
          reviewed,
          formal: r === formal,
          text: r.text
        });
      }
    }
    return out.sort((a, b) => Number(b.direct) - Number(a.direct));
  }
  function replaceWording(text, from, to) {
    if (!from) return text;
    const escape = (text) => text.replaceAll('{', '{{').replaceAll('}', '}}');
    return G.tokens(text)
      .map((t) => (t.name ? '{' + t.name + '}' : t.invalid || escape(t.literal.replaceAll(from, () => to))))
      .join('');
  }
  function applyTerms(t, k, revisionIds, { from, by } = {}) {
    const v = t.idx.standards.get(k);
    check(v?.kind === 'term' && valid(from) && v.name !== from && valid(by), '请选择新旧术语并署名');
    const done = new Set(),
      rows = [];
    for (const id of new Set(revisionIds)) {
      const r = t.idx.revisions.get(id);
      check(r && r.text.includes(from) && !done.has(G.track(r)), '请对照可替换的稿件，每种表达只选一个版本');
      check(
        G.working(t.idx, r.entryId, r.lang, r.variant) === r ||
          t.idx.formal(r.entryId, r.lang, r.variant) === r,
        '改稿基准已过期'
      );
      const text = replaceWording(r.text, from, v.name);
      check(text !== r.text, '占位符内的变量名不会被替换');
      rows.push(
        t.revise(r.entryId, text, {
          lang: r.lang,
          variant: r.variant,
          baseId: r.id,
          author: by,
          submit: true
        })
      );
      done.add(G.track(r));
    }
    return rows;
  }
  G.features.push({
    validate(p) {
      const idx = G.index(p.writing),
        latest = new Map();
      for (const a of p.writing.editions) {
        check(
          valid(a.by) &&
            valid(a.at) &&
            typeof a.reason === 'string' &&
            a.reason.trim() &&
            plain(a.value) &&
            a.value.id === a.ruleId &&
            a.number === (latest.get(a.ruleId)?.number || 0) + 1,
          '规范修订历史不连续'
        );
        check(canonical(parseStandard(a.value)) === canonical(a.value), '规范字段无效');
        latest.set(a.ruleId, a);
      }
      check(latest.size === idx.standards.size, '缺少规范资料');
      for (const v of idx.standards.values()) {
        const a = latest.get(v.id);
        check(
          a &&
            v.stamp === a.id &&
            v.number === a.number &&
            canonical(parseStandard(v)) === canonical(a.value),
          '规范版本与历史不一致'
        );
      }
      for (const row of [...p.writing.waivers, ...p.writing.wording]) {
        check(
          idx.editions.get(row.stamp)?.ruleId === row.ruleId &&
            valid(row.by) &&
            typeof row.note === 'string' &&
            row.note.trim() &&
            valid(row.entryId) &&
            (!row.revisionId || idx.revisions.get(row.revisionId)?.entryId === row.entryId),
          '规则例外或保留理由无效'
        );
      }
      for (const d of p.writing.decisions)
        if (d.standards !== undefined)
          check(
            Array.isArray(d.standards) &&
              d.standards.every(
                (v) =>
                  idx.editions.get(v.stamp)?.ruleId === v.id && idx.editions.get(v.stamp).number === v.number
              ),
            '审阅依据缺失'
          );
    },
    permanent: (a, b) => ['waivers', 'wording'].some((k) => b[k].length > a[k].length)
  });
  Object.assign(G, {
    standardKinds: kinds,
    standardStates: statuses,
    intentions,
    standard,
    parseStandard,
    writingContext,
    contextOf,
    waive,
    keepWording,
    chooseExample,
    impact,
    applyTerms,
    replaceWording,
    termWords: terms
  });
})();

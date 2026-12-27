'use strict';
(() => {
  const G = window.GW,
    { check, valid, id } = G;
  G.collections.push('alignments', 'originalUses', 'bilingual');
  const states = {
    current: '原文一致',
    source: '缺少原文',
    missing: '缺少翻译基准',
    punctuation: '原文标点已更新',
    wording: '原文措辞已更新',
    meaning: '原文指令或条件已更新',
    variables: '原文变量已更新'
  };
  const same = (w, r, ref) =>
    !!ref &&
    r.entryId === ref.entryId &&
    r.variant === ref.variant &&
    ref.lang === w.language &&
    r.lang !== w.language;
  const primary = (w, idx, r) =>
    idx.formal(r.entryId, w.language, r.variant) || G.working(idx, r.entryId, w.language, r.variant);
  const trim = (s) => s.normalize('NFC').replace(/[\p{P}\p{Z}\s]/gu, '');
  const symbols = (s) =>
    JSON.stringify(
      G.tokens(s)
        .filter((t) => t.name)
        .map((t) => t.name)
        .sort()
    );
  function reason(l, r) {
    if (!r) return 'source';
    if (!l) return 'missing';
    if (l.id === r.id) return 'current';
    if (symbols(l.text) !== symbols(r.text)) return 'variables';
    if (trim(l.text) === trim(r.text) && !/[<>=+\-%％−]/.test(l.text + r.text)) return 'punctuation';
    if (
      /[\d<=>±％%]|按键|撤离|前往|禁止|允许|补给|立即|返回|不能|长按|松开|release|return|press|must|hold|go to|evacuate/i.test(
        l.text + ' ' + r.text
      )
    )
      return 'meaning';
    return 'wording';
  }
  function translationState(p, r, idx = G.index(p.writing)) {
    if (!r || r.lang === p.writing.language) return null;
    const review = G.related(idx, 'alignments', r.entryId).findLast((a) => a.revisionId === r.id);
    const basis = idx.revisions.get(review?.sourceId || r.translationOf),
      source = primary(p.writing, idx, r);
    const kind = reason(basis, source);
    return {
      review,
      basis,
      source,
      kind,
      label: states[kind],
      stale: kind !== 'current',
      provisional: !!source && idx.status(source) !== 'approved'
    };
  }
  function align(t, k, { by, note, seen, sourceId } = {}) {
    const r = t.idx.revisions.get(k),
      state = translationState(t.project, r, t.idx);
    check(
      state?.source && sourceId === state.source.id && state.stale && seen === G.seen(t.project, k, t.idx),
      '原文或译文已更新，请重新核对'
    );
    check(valid(by) && typeof note === 'string' && note.trim(), '请署名并说明沿用理由');
    const other = G.issues(t.project, r, t.idx).find((a) => a.level === 'block' && !a.translation);
    check(!other, other?.message);
    return t.write('alignments', {
      id: id('carry'),
      entryId: r.entryId,
      revisionId: k,
      sourceId,
      by,
      note,
      at: t.now
    });
  }
  function originalUse(t, usageId, lang, { by, note, sourceId, seen, revoke = false } = {}) {
    const u = t.idx.usages.get(usageId),
      variant = t.idx.destinations.get(usageId)?.variant || 'default';
    const r = u && t.idx.formal(u.entryId, t.w.language, variant);
    check(
      r &&
        r.id === sourceId &&
        lang !== r.lang &&
        t.idx.confirmed(u, r) &&
        G.seen(t.project, r.id, t.idx) === seen,
      '请先核对原文和使用位置'
    );
    check(valid(lang) && valid(by) && note?.trim(), '请填写语言、署名和原文保留理由');
    let revision = t.idx.formal(u.entryId, lang, variant);
    if (!revoke && (revision?.text !== r.text || translationState(t.project, revision, t.idx)?.stale)) {
      const pending = G.working(t.idx, u.entryId, lang, variant);
      revision =
        pending?.text === r.text && !translationState(t.project, pending, t.idx)?.stale
          ? pending
          : t.revise(u.entryId, r.text, { baseId: r.id, lang, variant, submit: true, author: by });
    }
    return t.write('originalUses', {
      id: id('verbatim'),
      entryId: r.entryId,
      usageId,
      stamp: u.stamp,
      sourceId: r.id,
      lang,
      variant,
      revisionId: revision?.id || '',
      by,
      note,
      revoke: !!revoke,
      at: t.now
    });
  }
  function exception(idx, u, r, state) {
    const a = G.related(idx, 'originalUses', r.entryId).findLast(
      (a) => a.lang === r.lang && a.usageId === u.id && a.variant === r.variant
    );
    return a?.stamp === u.stamp && a.sourceId === state.source?.id && a.revisionId === r.id && !a.revoke
      ? a
      : null;
  }
  function revise(t, r, opts) {
    if (r.lang === t.w.language) return;
    const prev = t.idx.revisions.get(r.baseId);
    const earlier =
      prev?.entryId === r.entryId && prev.variant === r.variant && prev.lang === r.lang
        ? translationState(t.project, prev, t.idx)?.basis
        : null;
    const ref =
      opts.translationOf != null
        ? t.idx.revisions.get(opts.translationOf)
        : same(t.w, r, prev)
          ? prev
          : earlier || (!['human', 'edit'].includes(r.source) ? null : primary(t.w, t.idx, r));
    if (same(t.w, r, ref)) {
      r.translationOf = ref.id;
      r.parents = G.strings([...r.parents, ref.id]);
    }
  }
  function originalSource(t, row, opt, lookup, parent, lang, variant) {
    if (lang === t.w.language) return null;
    const previous = t.idx.revisions.get(parent);
    const key = opt.grant ? parent : row.translationOf ? lookup(row.translationOf) : parent;
    const ref = t.idx.revisions.get(key);
    const r = { entryId: row.entryId, lang, variant };
    const direct = same(t.w, r, ref) ? ref : null;
    const inherited =
      previous?.entryId === r.entryId && previous.lang === lang && previous.variant === variant
        ? translationState(t.project, previous, t.idx)?.basis
        : null;
    return direct || (!opt.grant && row.translationOf ? null : inherited);
  }
  function validate(p) {
    const w = p.writing,
      idx = G.index(w);
    const checkPair = (r, k) =>
      check(r && same(w, r, idx.revisions.get(k)), '译文与原文条目、语言或表达版本不符');
    for (const r of w.revisions)
      if (r.translationOf) {
        checkPair(r, r.translationOf);
        check(r.parents.includes(r.translationOf), '译文来源缺失');
      }
    for (const d of w.decisions)
      if (d.translationOf) checkPair(idx.revisions.get(d.revisionId), d.translationOf);
    for (const a of [...w.alignments, ...w.originalUses, ...w.bilingual]) {
      const r = idx.revisions.get(a.revisionId);
      check(
        valid(a.by) &&
          valid(a.at) &&
          typeof a.note === 'string' &&
          a.note.trim() &&
          idx.revisions.get(a.sourceId)?.entryId === a.entryId,
        '翻译复核信息无效'
      );
      if (!a.revoke || r) checkPair(r, a.sourceId);
    }
    for (const a of w.originalUses)
      check(
        valid(a.stamp) &&
          valid(a.usageId) &&
          valid(a.lang) &&
          valid(a.variant) &&
          typeof a.revoke === 'boolean',
        '原文保留记录无效'
      );
  }
  G.features.push({
    revise,
    validate,
    permanent: (a, b) => ['alignments', 'originalUses', 'bilingual'].some((k) => b[k].length > a[k].length),
    issues(p, r, idx, out) {
      const state = translationState(p, r, idx);
      if (!state) return;
      if (state.stale)
        out.push({
          topic: 'translation',
          translation: true,
          level: 'block',
          message: state.label + '，请对照原文后改稿或确认沿用'
        });
      else if (state.provisional) out.push({ level: 'warn', message: '翻译依据仍是原文工作稿' });
    },
    seen(p, r, idx) {
      const state = translationState(p, r, idx);
      if (state) return [state.source?.id, state.review?.id, state.basis?.id];
    },
    review(t, r, d) {
      const a = translationState(t.project, r, t.idx);
      if (a?.basis) d.translationOf = a.basis.id;
    },
    gap(p, u, r, idx) {
      const state = translationState(p, r, idx);
      if (!state) return;
      if (state.provisional) return '译文所据原文尚未批准';
      if (state.source?.text === r.text && !exception(idx, u, r, state))
        return '译文与原文相同，请确认此位置允许保留原文';
    },
    delivery({ p, row, r, idx, item, evidence }) {
      const state = translationState(p, r, idx);
      if (!state) return;
      if (state.review) evidence.push(state.review.id);
      const note = exception(idx, row.usage, r, state);
      if (note) {
        item.originalLanguage = p.writing.language;
        evidence.push(note.id);
      }
    }
  });
  Object.assign(G, {
    translationState,
    align,
    originalSource,
    originalUse,
    originalException: exception,
    translationStates: states
  });
})();

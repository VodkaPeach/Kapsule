'use strict';
(() => {
  const G = window.GW,
    { check, valid } = G;
  function translationTerm(p, idx, r, rule) {
    if (
      rule.kind !== 'term' ||
      !rule.related.length ||
      rule.language !== r.lang ||
      r.lang === p.writing.language
    )
      return;
    const source = G.translationState(p, r, idx)?.source;
    if (!source) return;
    return rule.related
      .map((k) => idx.standards.get(k))
      .find(
        (v) =>
          v?.kind === 'term' &&
          G.priority(v, idx.entries.get(r.entryId), G.contextOf(idx, r.entryId), source) >= 0 &&
          [v.name, ...v.aliases, v.full, v.short].some((w) => w && source.text.includes(w))
      );
  }
  function pair(p, r, idx) {
    if (!r || idx.official.get(G.track(r)) !== r || idx.entries.get(r.entryId).archived) return;
    const state = G.translationState(p, r, idx);
    if (!state || state.stale || state.provisional || G.issues(p, r, idx).some((a) => a.level === 'block'))
      return;
    return state.basis;
  }
  function bilingual(t, k, { by, note } = {}) {
    const r = t.idx.revisions.get(k),
      source = pair(t.project, r, t.idx);
    check(source && valid(by) && note?.trim(), '请选择原文和译文均已批准的范例，署名并写明理由');
    return t.write('bilingual', {
      id: G.id('pair'),
      entryId: r.entryId,
      revisionId: k,
      sourceId: source.id,
      by,
      note,
      at: t.now
    });
  }
  // The Dice score is a suggestion for humans only, never an identity or authorization.
  function bigrams(text) {
    const v = [
      ...text
        .normalize('NFC')
        .toLowerCase()
        .replace(/[\p{Z}\p{P}\s]/gu, '')
    ].slice(0, 2000);
    if (v.length < 2) return new Set(v);
    return new Set(v.slice(1).map((s, i) => v[i] + s));
  }
  function score(words, other) {
    const v = bigrams(other);
    let hits = 0;
    for (const key of words) if (v.has(key)) hits++;
    return Math.min(0.99, (2 * hits) / (words.size + v.size || 1));
  }
  function translationMemory(p, source, lang, { limit = 12 } = {}) {
    const idx = G.index(p.writing),
      rows = [];
    if (!source || source.lang !== p.writing.language || !source.text.trim()) return rows;
    const words = bigrams(source.text);
    for (const r of idx.official.values()) {
      if (r.lang !== lang || r.variant !== source.variant || r.entryId === source.entryId) continue;
      const candidate = idx.formal(r.entryId, p.writing.language, r.variant);
      if (!candidate) continue;
      const strength = candidate.text === source.text ? 1 : score(words, candidate.text);
      if (strength < 0.46 || !pair(p, r, idx)) continue;
      const example = G.related(idx, 'bilingual', r.entryId).findLast(
        (a) => a.revisionId === r.id && a.sourceId === candidate.id
      );
      rows.push({
        source: candidate,
        revision: r,
        positions: idx.positions(r.entryId),
        score: strength,
        example
      });
    }
    return rows
      .sort((a, b) => b.score - a.score || Number(!!b.example) - Number(!!a.example))
      .slice(0, limit);
  }
  function useMemory(t, sourceId, key, { by } = {}) {
    const source = t.idx.revisions.get(sourceId),
      r = t.idx.revisions.get(key);
    check(
      source &&
        source.lang === t.w.language &&
        r &&
        pair(t.project, r, t.idx) &&
        source.entryId !== r.entryId &&
        valid(by),
      '原文或翻译记忆已变化，请重新核对并署名'
    );
    const text = G.transferTokens?.(t.idx, r, source) || r.text;
    return t.revise(source.entryId, text, {
      lang: r.lang,
      variant: source.variant,
      translationOf: sourceId,
      baseId: sourceId,
      parents: [r.id],
      submit: true,
      author: by
    });
  }
  function pairReferences(p, lang) {
    const idx = G.index(p.writing),
      list = [];
    for (const a of p.writing.bilingual) {
      const r = idx.revisions.get(a.revisionId);
      if (r?.lang !== lang) continue;
      const source = pair(p, r, idx);
      if (!source || source.id !== a.sourceId) continue;
      list.push({
        name: '双语范例 · ' + source.text.slice(0, 44) + ' · ' + lang,
        selected: false,
        value: { id: a.id, stamp: source.id, part: 'pair' },
        data: { source: source.text, target: r.text, lang }
      });
    }
    return list;
  }
  Object.assign(G, { pairReferences, translationTerm, bilingual, translationMemory, useMemory });
})();

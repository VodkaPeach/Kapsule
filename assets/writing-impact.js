'use strict';
(() => {
  const G = window.GW;
  const labels = {
    candidate: '待审改稿',
    translation: '译文',
    expression: '表达版本',
    captions: '字幕',
    voice: '录音',
    preview: '预览用例'
  };
  // Only an approved standard version can invalidate already released material.
  function master(p, r, idx = G.index(p.writing)) {
    const main = idx.formal(r.entryId, p.writing.language);
    const local = idx.formal(r.entryId, r.lang);
    return JSON.stringify([main?.id || '', local?.id || '']);
  }
  function changed(p, r, idx, u) {
    if (r.variant === 'default' || idx.official.get(G.track(r)) !== r) return false;
    const approved = idx.approvals.get(G.track(r));
    const review =
      u &&
      idx.history
        .get(r.id)
        ?.findLast(
          (d) =>
            d.action === 'confirm' &&
            d.approvalId === approved.id &&
            d.positions.some((a) => a.id === u.id && a.stamp === u.stamp && a.confirmed)
        );
    const last = review || approved;
    return last.standardBasis !== undefined && master(p, r, idx) !== last.standardBasis;
  }
  function productionImpact(p, entryId, idx = G.index(p.writing)) {
    const w = p.writing,
      rows = [];
    const add = (kind, r, message, extra = {}) =>
      rows.push({
        kind,
        label: labels[kind],
        message,
        entryId: r.entryId,
        lang: r.lang,
        variant: r.variant,
        revisionId: r.id,
        ...extra
      });
    const active = (r) => (!entryId || r.entryId === entryId) && !idx.entries.get(r.entryId).archived;
    const revisions = entryId ? idx.all(entryId) : w.revisions;
    for (const r of revisions) {
      if (!active(r)) continue;
      if (G.active(idx, r) && idx.latest.get(G.track(r)) === r)
        add(
          'candidate',
          r,
          G.labels[idx.status(r)] + (idx.official.has(G.track(r)) ? ' · 旧批准版仍保留' : ' · 尚无正式稿')
        );
      if (idx.official.get(G.track(r)) !== r) continue;
      const translation = G.translationState(p, r, idx);
      if (translation?.stale) add('translation', r, translation.label + '，对照后改稿或确认沿用');
      if (r.variant !== 'default') {
        const positions = idx
          .positions(r.entryId)
          .filter((u) => idx.destinations.get(u.id)?.variant === r.variant);
        if (positions.length ? positions.some((u) => changed(p, r, idx, u)) : changed(p, r, idx))
          add('expression', r, '标准版已变化，请重新核对该表达和使用位置');
      }
      const media = idx
        .positions(r.entryId)
        .filter((u) => u.required && (idx.destinations.get(u.id)?.variant || 'default') === r.variant)
        .flatMap((u) => {
          const m = idx.destinations.get(u.id)?.media;
          return m && G.supportsLanguage(w, r.lang, m, idx) ? [G.mediaType(m)] : [];
        });
      if (media.includes('captions') || G.mediaChannel(idx, 'captionTracks', r)) {
        const a = G.captionStatus(p, r, idx);
        if (!a.ok || a.pending) add('captions', r, a.message);
      }
      if (media.includes('voice') || G.mediaChannel(idx, 'voicePlans', r) || G.voiceTakes(idx, r).length) {
        const a = G.voiceStatus(p, r, idx);
        if (!a.ok) add('voice', r, a.message + ' · 核对实际台词，必要时重录');
      }
    }
    for (const test of entryId ? G.related(idx, 'previewCases', entryId) : w.previewCases) {
      if (!active(test)) continue;
      const state = G.caseState(p, test),
        r =
          idx.formal(test.entryId, test.lang, test.variant) ||
          idx.newest(test.entryId, test.lang, test.variant);
      if (r && state !== '通过') add('preview', r, test.name + ' · ' + state, { caseId: test.id });
    }
    return rows;
  }
  G.features.push({
    seen(p, r, idx) {
      if (r.variant !== 'default') return master(p, r, idx);
    },
    review(t, r, d) {
      if (r.variant !== 'default' && ['approve', 'restore', 'confirm'].includes(d.action))
        d.standardBasis = master(t.project, r, t.idx);
    },
    gap(p, u, r, idx) {
      if (changed(p, r, idx, u)) return '标准版已变化，请核对该表达和位置';
    },
    issues(p, r, idx, out) {
      if (
        changed(p, r, idx) &&
        idx
          .positions(r.entryId)
          .some((u) => idx.destinations.get(u.id)?.variant === r.variant && changed(p, r, idx, u))
      )
        out.push({ level: 'warn', message: '标准版已更新，当前表达需要按位置复核' });
    }
  });
  Object.assign(G, { productionImpact, masterBasis: master });
})();

'use strict';
// A UI suggestion and a caption embedded in artwork are presentation evidence only.
// Never copy either one into a revision or into the material selected for an AI task.
(() => {
  const G = window.GW;
  const { esc, stamp } = G.ui;
  function related(c, entryId, r) {
    const design = c.p.uiDesign,
      U = window.UID;
    if (!design || !U?.embeddedStatus) return '';
    const notes = [];
    const matching = (ref) => {
      const u = c.idx.usages.get(ref.usageId);
      if ((u ? u.entryId : ref.entryId) !== entryId || u?.archived) return false;
      if (!r) return true;
      return (ref.variant || 'default') === r.variant || ref.shortVariant === r.variant;
    };
    let uses;
    for (const link of design.uiCopyLinks) {
      if (!matching(link) || (!link.limit && !link.feedback)) continue;
      uses ??= U.copyUsage(c.p);
      if (!uses.has(link.id)) continue;
      const usage = c.idx.usages.get(link.usageId);
      const info = [link.name, usage?.name].filter(Boolean);
      const limit = link.limit ? ' · <span>建议不超过 ' + esc(link.limit) + ' 字</span>' : '';
      notes.push(
        '<div><small>' +
          esc(info.join(' · ')) +
          limit +
          '</small>' +
          (link.feedback ? '<p>' + esc(link.feedback) + '</p>' : '') +
          '</div>'
      );
    }
    for (const asset of design.uiAssets)
      for (const ref of asset.copyRefs || []) {
        if (!matching(ref) || (r && ref.lang !== r.lang)) continue;
        const data = U.embeddedStatus({ state: c.p }, ref);
        const actual =
          data.actual?.entryId === entryId &&
          data.actual.lang === ref.lang &&
          data.actual.variant === (ref.variant || 'default') &&
          data.actual;
        const info = [asset.name, ref.where, ref.lang, actual && stamp(actual)].filter(Boolean);
        notes.push(
          '<div><small>' +
            esc(info.join(' · ')) +
            '</small><p class="' +
            (data.stale || !actual ? 'gw-warn' : 'gw-muted') +
            '">' +
            esc(actual ? data.status : '素材所用版本待核实') +
            '</p></div>'
        );
      }
    if (!notes.length) return '';
    const rest =
      notes.length > 3
        ? '<details><summary>另外 ' +
          (notes.length - 3) +
          ' 处</summary>' +
          notes.slice(3).join('') +
          '</details>'
        : '';
    return (
      '<div class="gw-interface ' +
      (r ? 'gw-feedback' : 'gw-section') +
      '"><h3>界面试排与素材</h3>' +
      notes.slice(0, 3).join('') +
      rest +
      '</div>'
    );
  }
  G.plugins.push({
    beforeReview: (c, r) => related(c, r.entryId, r),
    detail: (c, e) => (c.s.view === 'review' ? '' : related(c, e.id))
  });
})();

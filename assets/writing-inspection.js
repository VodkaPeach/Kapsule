'use strict';
(() => {
  const G = window.GW,
    { btn, esc, badge, actions, empty, title, options, stamp } = G.ui;
  const ranges = {
    all: '全库当前稿',
    formal: '只查正式稿',
    pending: '只查待审稿',
    selection: '表格所选条目'
  };
  function inspectionRows(c) {
    const idx = c.idx;
    const scope = c.s.inspectScope || 'all';
    if (scope === 'pending')
      return c.w.revisions.filter((r) => idx.status(r) === 'pending' && !idx.entries.get(r.entryId).archived);
    const rows = scope === 'formal' ? idx.official.values() : idx.latest.values();
    return Array.from(rows, (r) =>
      scope === 'formal' ? r : G.working(idx, r.entryId, r.lang, r.variant)
    ).filter(
      (r) => r && !idx.entries.get(r.entryId).archived && (scope !== 'selection' || c.selected.has(r.entryId))
    );
  }
  async function inspect(c) {
    const rows = inspectionRows(c),
      list = [],
      seen = new Map(),
      p = c.p,
      w = c.w;
    G.check(rows.length, '当前范围没有可检查的稿件');
    const topics = c.s.checkTopic ? [c.s.checkTopic] : Object.keys(G.topics);
    if (
      !(await G.processRows('本机文案审校', rows, (r) => list.push(...G.reviewCopies(p, [r], topics, seen))))
    )
      return;
    G.check(w === c.w, '正文已变化，请重新检查');
    c.lastInspection = { w, total: rows.length, list };
    c.s.page = 0;
    c.draw();
  }
  function inspectView(c) {
    const s = c.s,
      results = c.lastInspection;
    const extra = `<div class="gw-bar"><select name="checkTopic" aria-label="审校方向">${options([['', '综合审校'], ...Object.entries(G.topics)], s.checkTopic)}</select><select name="inspectScope" aria-label="检查范围">${options(Object.entries(ranges), s.inspectScope)}</select>${btn('run-inspection', '本机检查', '', 'gw-primary')}${btn('inspect-task', '准备 AI 审校')}</div>`;
    if (!results || results.w !== c.w)
      return {
        extra,
        body: empty(
          results ? '资料已变动，请重新检查' : '选择审校方向和范围',
          '本机按明示规则和文字线索定位。语气、剧透和机制合理性由人判断。'
        )
      };
    const list = results.list;
    return {
      extra,
      body: !list.length
        ? empty('本机未找到匹配问题', '已检查 ' + results.total + ' 份。仍需人工核对语境。')
        : `<section class="gw-collection">${G.page(c, list)
            .map((item) => {
              const r = c.idx.revisions.get(item.revisionId);
              const quote =
                item.start >= 0
                  ? esc(r.text.slice(Math.max(0, item.start - 24), item.start)) +
                    '<mark>' +
                    esc(item.quote) +
                    '</mark>' +
                    esc(r.text.slice(item.end, item.end + 24))
                  : esc(r.text.slice(0, 130));
              return `<article class="gw-history"><h3>${esc(title(c.idx.entries.get(item.entryId), c.idx))} · ${stamp(r)}　${badge(G.topics[item.topic])}</h3><p class="gw-prose">${quote}</p>
    <p class="gw-${item.level}">${esc(item.message)}</p><small>${esc(item.basis)} · ${esc(item.confidence)}${item.start >= 0 ? ' · 第 ' + ([...r.text.slice(0, item.start)].length + 1) + ' 字' : ''}</small>
    <p>${esc(item.suggestion)}</p>${actions(btn('check-revision', '查看原稿', r.id), btn('edit', '改稿', r.entryId), item.ruleId ? btn('inspect-rule', '查看规范', item.ruleId) : '')}</article>`;
            })
            .join('')}</section>`,
      bottom: G.pager(c, list),
      foot: '检查 ' + results.total + ' 份 · ' + list.length + ' 处待核对'
    };
  }
  G.plugins.push({
    setup(c) {
      c.handlers['run-inspection'] = () => inspect(c);
      c.handlers['inspect-rule'] = (id) => {
        c.s.ruleGroup = '';
        c.s.ruleQuery = '';
        c.dispatch('standard', id);
      };
      c.actions.addEventListener('change', (e) => {
        const k = e.target.name;
        if (['checkTopic', 'inspectScope'].includes(k)) {
          c.s[k] = e.target.value;
          c.lastInspection = null;
          c.s.page = 0;
          c.draw();
        }
      });
    },
    reset(c) {
      c.lastInspection = null;
    }
  });
  Object.assign(G, { inspectView, inspectionRows });
})();

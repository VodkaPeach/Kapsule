'use strict';
(() => {
  const G = window.GW;
  const { check, valid, id, index, track } = G;
  function issues(p, r, idx = index(p.writing)) {
    const e = idx.entries.get(r.entryId),
      out = [];
    if (!r.text.trim()) out.push({ level: 'block', message: '正文为空' });
    if (!e || e.archived) out.push({ level: 'block', message: '条目已归档' });
    if (e?.limit && [...r.text].length > e.limit)
      out.push({ level: 'warn', message: '超出建议长度 ' + e.limit + ' 字' });
    if (e?.refs.length && e.refs.some((k) => !p.items.some((v) => v.id === k)))
      out.push({ level: 'block', message: '关联胶囊已失效' });
    const official = idx.official.get(track(r));
    if (
      official &&
      official !== r &&
      r.baseId &&
      r.baseId !== official.id &&
      idx.revisions.get(r.baseId)?.entryId === r.entryId
    )
      out.push({ level: 'info', message: '改稿基准与当前正式稿不同' });
    for (const f of G.features) f.issues?.(p, r, idx, out);
    return out;
  }
  function seen(p, k, idx = index(p.writing)) {
    const r = idx.revisions.get(k);
    check(r, '版本不存在，请重新核对');
    const e = idx.entries.get(r.entryId),
      { favorite, folder, ...context } = e;
    return JSON.stringify([
      r,
      context,
      idx.latest.get(track(r))?.id,
      idx.approvals.get(track(r))?.id,
      idx.status(r),
      idx.positions(e.id).map((u) => [u.id, u.stamp]),
      issues(p, r, idx),
      G.features.map((f) => f.seen?.(p, r, idx))
    ]);
  }
  function validateDecision(d, r, status, current) {
    check(
      r &&
        d.entryId === r.entryId &&
        valid(d.by) &&
        valid(d.at) &&
        typeof d.note === 'string' &&
        Array.isArray(d.positions) &&
        d.text === r.text &&
        d.batchId === r.batchId &&
        Object.hasOwn(G.actions, d.action),
      '审核记录与版本不符'
    );
    const active = ['draft', 'pending', 'returned'].includes(status);
    const permitted = {
      submit: status === 'draft',
      comment: active,
      approve: active,
      return: active,
      reject: active,
      keep: active && !!current,
      close: active,
      withdraw: status === 'approved',
      restore: status === 'approved' && current !== r,
      confirm: current === r
    };
    check(permitted[d.action], '当前状态不能执行此决定，请核对批准记录');
    if (['return', 'withdraw'].includes(d.action)) check(d.note.trim(), '请填写修改意见或撤销原因');
    const ids = new Set();
    for (const u of d.positions) {
      check(
        u &&
          valid(u.id) &&
          !ids.has(u.id) &&
          valid(u.stamp) &&
          valid(u.name) &&
          typeof u.confirmed === 'boolean',
        '使用位置确认记录无效'
      );
      ids.add(u.id);
      check(!u.confirmed || ['approve', 'restore', 'confirm'].includes(d.action), '该决定不能确认使用位置');
    }
    if (d.action === 'confirm')
      check(
        d.positions.some((u) => u.confirmed),
        '请先选择要确认的使用位置'
      );
  }
  function review(t, k, action, { by, seen: token, note = '', positions = [], ...opts } = {}) {
    const { idx, project: p, now } = t,
      r = idx.revisions.get(k);
    check(valid(by), '请填写本机审阅者署名');
    check(r && token === seen(p, k, idx), '版本或语境已变化，请重新核对');
    const locations = idx.positions(r.entryId);
    const selected = new Set(positions);
    check(
      positions.every((u) => locations.some((row) => row.id === u)),
      '使用位置已变化，请重新核对'
    );
    const d = {
      id: id('decision'),
      entryId: r.entryId,
      revisionId: k,
      batchId: r.batchId,
      text: r.text,
      by: by.trim(),
      action,
      at: now,
      note: note.trim(),
      positions: locations.map((u) => ({
        id: u.id,
        name: u.name,
        stamp: u.stamp,
        condition: u.condition,
        confirmed: selected.has(u.id)
      }))
    };
    validateDecision(d, r, idx.status(r), idx.official.get(track(r)));
    if (['approve', 'restore', 'confirm'].includes(action)) {
      const list = issues(p, r, idx),
        block = list.find((v) => v.level === 'block');
      check(!block, block?.message);
      d.warnings = list.filter((v) => v.level === 'warn').map((v) => v.message);
      check(!d.warnings.length || d.note, '请在审核意见中写明接受警告的理由');
    }
    for (const f of G.features) f.review?.(t, r, d, opts);
    t.write('decisions', d);
    idx.decision(d);
    for (const f of G.features) f.afterReview?.(t, r, d, opts);
    return d;
  }
  function gap(
    p,
    u,
    idx = index(p.writing),
    lang = p.writing.language,
    variant = idx.destinations?.get(u.id)?.variant || 'default'
  ) {
    if (u.archived) return '';
    if (
      !u.entryId ||
      (!idx.newest(u.entryId, lang, variant)?.text.trim() && !idx.formal(u.entryId, lang, variant))
    )
      return lang === p.writing.language ? '待撰写' : '尚未翻译';
    const r = idx.formal(u.entryId, lang, variant);
    if (!r) return '尚无正式稿';
    if (!idx.confirmed(u, r)) return '使用位置待确认';
    const block = issues(p, r, idx).find((v) => v.level === 'block');
    if (block) return block.message;
    for (const f of G.features) {
      const reason = f.gap?.(p, u, r, idx);
      if (reason) return reason;
    }
    return '';
  }
  function gaps(p, positions = p.writing.usages, lang, variant) {
    const idx = index(p.writing),
      out = [];
    for (const u of positions)
      if (u.required && !u.archived) {
        const reason = gap(p, u, idx, lang, variant);
        if (reason) out.push({ usageId: u.id, entryId: u.entryId, name: u.name, reason });
      }
    return out;
  }
  Object.assign(G, { seen, review, issues, validateDecision, gap, gaps });
})();

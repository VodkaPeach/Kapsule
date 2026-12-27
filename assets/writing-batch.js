'use strict';
(() => {
  const G = window.GW;
  const { check, index, track, seen, issues, valid } = G;
  const active = (idx, r) => ['pending', 'draft', 'returned'].includes(idx.status(r));
  function describeBatch(b, d, opt) {
    const task = opt.grant || {},
      supplied = d.batch || {};
    b.name = task.name || b.name;
    b.goal = task.goal || supplied.goal || '';
    b.taskId = task.id || '';
    b.range =
      task.rights?.map((r) => ({ entryId: r.entryId, lang: r.lang, variant: r.variant, baseId: r.baseId })) ||
      d.ids ||
      [];
    b.references = task.referenceNames || [];
    for (const key of ['agent', 'model', 'generatedAt'])
      b[key] = typeof supplied[key] === 'string' ? supplied[key] : '';
  }
  function batchSummary(w, key) {
    const idx = index(w);
    const result = {
      total: 0,
      pending: 0,
      returned: 0,
      rejected: 0,
      approved: 0,
      closed: 0,
      withdrawn: 0,
      draft: 0
    };
    for (const r of w.revisions)
      if (r.batchId === key) {
        result.total++;
        result[idx.status(r)]++;
      }
    return result;
  }
  // A list may change while the human reads it. These tokens stay on this page only.
  function reviewSet() {
    const checked = new Map(),
      selected = new Set();
    function mark(p, k, token) {
      const idx = index(p.writing),
        r = idx.revisions.get(k);
      check(r && active(idx, r) && G.seen(p, k) === token, '版本或语境已变化，请重新核对');
      checked.set(k, token);
    }
    function unmark(k) {
      checked.delete(k);
      selected.delete(k);
    }
    function choose(ids, on) {
      for (const k of ids)
        if (!on) selected.delete(k);
        else if (checked.has(k)) selected.add(k);
    }
    function assess(p, action, records) {
      const idx = index(p.writing),
        ready = [],
        skipped = [],
        slotCounts = new Map();
      check(['approve', 'return', 'reject', 'comment'].includes(action), '不支持的批量决定');
      for (const row of records) {
        const r = idx.revisions.get(row.id);
        if (r) slotCounts.set(track(r), (slotCounts.get(track(r)) || 0) + 1);
      }
      for (const row of records) {
        const { id, token } = row,
          r = idx.revisions.get(id);
        let reason = '';
        if (!selected.has(id) || checked.get(id) !== token) reason = '未核对或已取消选择';
        else if (!r || !active(idx, r) || seen(p, id) !== token) reason = '版本或语境已变化，请重新核对';
        else if (action === 'approve' && slotCounts.get(track(r)) > 1)
          reason = '同一条目有多个候选，请先择一';
        const checks = r ? issues(p, r) : [];
        const block = checks.find((v) => v.level === 'block');
        if (!reason && action === 'approve' && block) reason = block.message;
        if (reason) skipped.push({ id, reason });
        else
          ready.push({
            id,
            token,
            revision: r,
            positions: idx.positions(r.entryId),
            warnings: checks.filter((v) => v.level === 'warn')
          });
      }
      return { action, ready, skipped };
    }
    function plan(p, action) {
      return assess(
        p,
        action,
        [...selected].map((id) => ({ id, token: checked.get(id) }))
      );
    }
    function apply(p, preview, { by, note = '', comments = {}, examples = '', spans = {}, positions = {} }) {
      check(valid(by), '请填写审阅者署名');
      const { action } = preview,
        now = assess(p, action, preview.ready);
      const skipped = [...preview.skipped, ...now.skipped],
        done = [];
      if (['return', 'comment'].includes(action)) check(note.trim(), '请填写共同意见');
      if (action === 'approve' && now.ready.some((v) => v.warnings.length))
        check(note.trim(), '请写明接受警告的理由');
      const t = G.transaction(p);
      for (const v of now.ready) {
        const notes = [note, comments[v.id], spans[v.id] ? '标注「' + spans[v.id] + '」' : '', examples]
          .filter(Boolean)
          .join('\n');
        if (!active(t.idx, v.revision) || seen(t.project, v.id, t.idx) !== v.token) {
          skipped.push({ id: v.id, reason: '核对后已变化' });
          continue;
        }
        t.review(v.id, action, { by, note: notes, positions: positions[v.id] || [], seen: v.token });
        done.push(v.id);
      }
      for (const k of [...done, ...skipped.map((v) => v.id)]) unmark(k);
      return { writing: done.length ? t.w : p.writing, done, skipped };
    }
    return {
      checked,
      selected,
      mark,
      unmark,
      choose,
      plan,
      apply,
      clear() {
        checked.clear();
        selected.clear();
      }
    };
  }
  // Only alternatives in the same comparison, language and rendering are retired.
  function afterReview(t, r, d, opts) {
    if (d.action !== 'approve' || !r.group || opts.keepPeers) return;
    const peers = t.idx.versions.get(track(r));
    for (const other of peers)
      if (other !== r && other.group === r.group && active(t.idx, other))
        t.review(other.id, 'close', {
          by: d.by,
          note: '本次比选采用 V' + r.number,
          seen: seen(t.project, other.id, t.idx)
        });
  }
  function synthesize(t, keys, text, author) {
    const rows = keys.map((k) => t.idx.revisions.get(k)),
      first = rows[0];
    check(
      rows.length >= 2 && rows.every((r) => r && track(r) === track(first)),
      '请选择同一条目、语言和表达的候选稿'
    );
    check(text.trim(), '请填写合成正文');
    return t.revise(first.entryId, text, {
      lang: first.lang,
      variant: first.variant,
      baseId: first.id,
      parents: keys,
      author,
      group: first.group,
      submit: true
    });
  }
  Object.assign(G, { reviewSet, describeBatch, batchSummary, synthesize, active });
  G.features.push({ afterReview });
})();

'use strict';
(() => {
  const G = window.GW;
  const {
    esc,
    btn,
    box,
    badge,
    actions,
    dialog,
    title,
    input,
    select,
    area,
    grid,
    values,
    stamp,
    status,
    tabs,
    empty,
    when,
    revName,
    store
  } = G.ui;
  function checkList(c, r) {
    const list = G.issues(c.p, r);
    return list.length
      ? list
          .map(
            (v) =>
              `<p class="gw-${v.level}">${esc({ block: '阻断', warn: '警告', info: '提示' }[v.level])} · ${esc(v.message)}</p>`
          )
          .join('')
      : '<p class="gw-ok">未发现正文阻断项</p>';
  }
  function diff(from = '', to = '') {
    const a = [...from],
      b = [...to];
    let start = 0,
      end = 0;
    while (start < a.length && a[start] === b[start]) start++;
    while (end < Math.min(a.length, b.length) - start && a.at(-end - 1) === b.at(-end - 1)) end++;
    const part = (v, i, j) => esc(v.slice(i, j).join(''));
    const before = part(a, start, a.length - end),
      after = part(b, start, b.length - end);
    return (
      part(a, 0, start) +
      (before ? ' <del>' + before + '</del>' : '') +
      (after ? '<ins>' + after + '</ins>' : '') +
      part(b, b.length - end)
    );
  }
  function queue(c) {
    const { w, idx, s } = c,
      q = s.query;
    return w.revisions.filter((r) => {
      const e = idx.entries.get(r.entryId);
      if (
        e.archived ||
        (q.batch && q.batch !== r.batchId) ||
        (q.ai && !idx.hasAI(r)) ||
        (q.lang && r.lang !== q.lang)
      )
        return false;
      if (q.status ? idx.status(r) !== q.status : !['pending', 'draft', 'returned'].includes(idx.status(r)))
        return false;
      if (
        q.text &&
        ![r.text, e.title, e.folder].some((v) => v.toLocaleLowerCase().includes(q.text.toLocaleLowerCase()))
      )
        return false;
      return true;
    });
  }
  function reviewContent(c, r) {
    const { idx } = c,
      e = idx.entries.get(r.entryId),
      official = idx.official.get(G.track(r)),
      base = idx.revisions.get(r.baseId),
      batch = idx.batches.get(r.batchId);
    const before = official === r ? base : official || base,
      prior = idx.history.get(r.id) || [];
    const current = idx.status(r),
      active = ['pending', 'draft', 'returned'].includes(current);
    const line = (name, v) =>
      `<section><h4>${esc(name)}　${stamp(v)}</h4><div class="gw-prose">${esc(v?.text || '—')}</div></section>`;
    const compare = before && base && base.id !== before.id && base !== r;
    const meta = [
      revName(idx, r),
      !official && '尚无正式稿',
      r.lang,
      r.variant === 'default'
        ? ''
        : G.related(idx, 'variants', r.entryId).find((v) => v.key === r.variant)?.name || r.variant,
      G.sources[r.source],
      r.author,
      batch?.name,
      when(r.at)
    ].filter(Boolean);
    const disabled = G.issues(c.p, r).some((issue) => issue.level === 'block');
    const approve = active
      ? actions(
          btn('approve', '批准 ' + stamp(r), r.id, 'gw-primary', disabled ? 'disabled' : ''),
          btn('edit-approve', '编辑后批准…', r.id),
          btn('return', '退回修改', r.id),
          btn('reject', '否决', r.id, 'gw-danger'),
          official ? btn('keep', '保留原稿', r.id) : '',
          btn('skip', '跳过', r.id)
        )
      : '';
    return `<section class="gw-paper"><div class="gw-heading"><h2>${esc(title(e, idx))}</h2>${btn('detail-open', '版本历史', e.id)}</div>
      <p class="gw-meta">${esc(meta.join(' · '))}</p>
      ${prior.length ? `<details class="gw-prior"><summary>${esc(G.actions[prior.at(-1).action])} · ${esc(prior.at(-1).note || prior.at(-1).by)}</summary>${prior.map((d) => `<p>${esc([when(d.at), d.by, G.actions[d.action], d.note].join(' · '))}</p>`).join('')}</details>` : ''}
      ${G.plugins.map((p) => p.beforeReview?.(c, r) || '').join('')}
      <div class="gw-comparison">${compare ? line('改稿基准', base) : ''}${before ? line(before === official ? '当前正式稿' : '改稿基准', before) : ''}${line(official === r ? '当前正式稿' : '审阅正文', r)}</div>
      ${before ? `<details ${c.s.hideDiff ? '' : 'open'} class="gw-inline"><summary>行内差异</summary><div class="gw-prose">${diff(before.text, r.text)}</div></details>` : ''}
      <div class="gw-review-notes"><h3>用在哪里 · ${idx.positions(e.id).length} 处</h3>${
        idx
          .positions(e.id)
          .map((u) => `<p>${esc(u.name)}　${esc(u.condition)} ${badge(u.required ? '必需' : '可选')}</p>`)
          .join('') || '<p>尚未关联使用位置。</p>'
      }${G.details(c, e)}</div>
      ${checkList(c, r)}${G.plugins.map((p) => p.reviewTools?.(c, r) || '').join('')}
      <div class="gw-decisions">${approve || actions(btn('restore-draft', '另建草稿', r.id), current === 'approved' ? btn('withdraw', '撤销批准', r.id, 'gw-danger') : '', current === 'approved' && official !== r ? btn('restore', '恢复正式稿', r.id) : '', c.currentQueue.length ? btn('next', '下一份') : '')}</div>
      </section>`;
  }
  function render(c) {
    const { s, idx } = c,
      q = s.query;
    const list = c.reviewQueue?.() || queue(c);
    let r = c.r;
    if (s.reviewList) return G.renderReviewList(c, list);
    if (!r) r = list.find((r) => r.entryId === s.id) || list[0];
    if (r) {
      c.choose(r.entryId, r.id);
      c.currentReview = { id: r.id, seen: G.seen(c.p, r.id) };
    } else c.currentReview = null;
    const i = list.findIndex((v) => v.id === r?.id);
    c.currentQueue = list;
    c.observeRevision?.(r);
    const options = [['', '全部未完成'], ...Object.entries(G.labels)];
    const progress = i < 0 && r ? esc(revName(idx, r)) : i < 0 ? '当前清单为空' : `${i + 1} / ${list.length}`;
    const pager = list.length
      ? `${btn('previous', '上一份')}<span>${progress}</span>${btn('next', '下一份')}`
      : `<small>${progress}</small>`;
    const toolbar = `<div class="gw-heading">${btn('aside', '目录', 'left', 'gw-mobile')}<h2>审核台</h2>${pager}<span class="gw-spacer"></span>${btn('import', '导入改稿')}</div>
      <div class="gw-bar"><input type="search" name="search" placeholder="搜索稿件" aria-label="搜索稿件" value="${esc(q.text)}"><select name="review-status" aria-label="审核进度">${G.ui.options(options, q.status || '')}</select>${q.batch || q.ai ? btn('todo', '清除条件', 'pending') : ''}${G.reviewActions?.(c) || ''}</div>`;
    const start = Math.max(0, Math.min(Math.max(0, list.length - 32), i - 5));
    const strip = list
      .slice(start, start + 32)
      .map(
        (v) =>
          `<button type="button" ${G.ui.attrs('open-review', v.id)} aria-pressed="${r === v}">${esc(title(idx.entries.get(v.entryId), idx))}<small>${esc(stamp(v) + ' · ' + status(idx, v))}</small></button>`
      )
      .join('');
    return {
      toolbar,
      body:
        (strip ? `<nav class="gw-strip" aria-label="审核队列">${strip}</nav>` : '') +
        (r
          ? reviewContent(c, r)
          : empty('当前清单已审完', '可以切换审核进度查看已处理的版本。', btn('home', '返回文案表'))),
      foot: r ? '核对 ' + stamp(r) + ' · ' + (idx.hasAI(r) ? '有 AI 参与' : '') : '没有正在审阅的版本'
    };
  }
  function step(c, dir = 1, exclude = false) {
    const list = c.currentQueue || [],
      index = list.findIndex((r) => r.id === c.s.revision);
    const order = c.nextReview?.(list, index, dir, exclude);
    if (order !== undefined) {
      c.stage.scrollTop = 0;
      c.go('review', order?.entryId || '', order?.id || '');
      return;
    }
    const next =
      list.length && (list.length > 1 || !exclude) ? list[(index + dir + list.length) % list.length] : null;
    c.stage.scrollTop = 0;
    c.go('review', next?.entryId || '', next?.id || '');
  }

  function decide(c, k, action, only = '') {
    const { idx } = c,
      r = idx.revisions.get(k);
    G.check(r, '请先选择要核对的版本');
    const e = idx.entries.get(r.entryId),
      label = G.actions[action];
    const approve = ['approve', 'confirm', 'restore'].includes(action);
    const positions = idx.positions(e.id).filter((u) => !only || u.id === only);
    const seen = c.s.view === 'review' && c.currentReview?.id === k ? c.currentReview.seen : G.seen(c.p, k);
    const warnings = G.issues(c.p, r).filter((v) => v.level === 'warn');
    const reason = ['return', 'withdraw'].includes(action) || (approve && !!warnings.length);
    const preface =
      action === 'withdraw'
        ? '将保留原决定并追加撤销记录。撤销当前批准后须另行指定正式稿。'
        : action === 'restore'
          ? '恢复此批准版后，请重新确认适用位置。'
          : action === 'keep'
            ? '结束这份改稿的审阅，当前正式稿保持不变。'
            : '';
    dialog({
      title: label + ' ' + stamp(r) + ' · ' + title(e, idx),
      explicit: true,
      content:
        `<div class="gw-prose gw-final">${esc(r.text)}</div>${preface ? `<p>${esc(preface)}</p>` : ''}${approve ? checkList(c, r) : ''}` +
        (approve && positions.length
          ? `<fieldset><legend>${action === 'confirm' ? '确认适用' : '同时确认适用的位置'}</legend><div class="gw-options">${positions.map((u) => box('positions', [u.name, u.condition].filter(Boolean).join(' · '), u.id, only === u.id)).join('')}</div></fieldset>`
          : '') +
        input('by', '本机审阅者署名', c.by, 'required maxlength="100" autocomplete="off"') +
        area(
          'note',
          action === 'return'
            ? '修改意见'
            : action === 'withdraw'
              ? '撤销原因'
              : approve && warnings.length
                ? '接受警告的理由'
                : '审核意见',
          '',
          reason ? 'required rows="3"' : 'rows="2"'
        ) +
        (G.decisionFields?.(c, r, action) || ''),
      submit: label + ' ' + stamp(r),
      save(data, form) {
        const options = {
          by: data.by,
          note: data.note,
          positions: values(form, 'positions'),
          seen,
          ...G.decisionOptions?.(c, r, action, form)
        };
        c.change((t) => t.review(k, action, options), label + ' · ' + stamp(r), false);
        store('by', data.by.trim());
        if (
          c.s.view === 'review' &&
          ['approve', 'reject', 'keep', 'return'].includes(action) &&
          c.autoNext !== false
        )
          step(c, 1, true);
        else c.draw();
      }
    });
  }
  function setup(c) {
    const h = c.handlers;
    c.actions.addEventListener('change', (ev) => {
      if (ev.target.name === 'review-status') c.filter({ ...c.s.query, status: ev.target.value }, 'review');
    });
    for (const action of ['approve', 'withdraw', 'restore', 'return', 'keep', 'reject'])
      h[action] = (k) => decide(c, k, action);
    Object.assign(h, {
      confirm: (k) => {
        const u = c.idx.usages.get(k);
        decide(c, c.formal(u.entryId)?.id, 'confirm', k);
      },
      'edit-approve': (k) => {
        const r = c.idx.revisions.get(k),
          token = G.seen(c.p, k);
        let next;
        dialog({
          title: '编辑后批准 · ' + stamp(r),
          content:
            area('text', '修改后的正文', r.text, 'required rows="6"') +
            '<p>先保存为独立候选稿，再核对最终正文。原稿会保留。</p>',
          submit: '保存并核对',
          save(data) {
            G.check(data.text.trim() && data.text !== r.text, '请先修改正文');
            G.check(token === G.seen(c.p, k), '原稿已变化，请重新核对');
            c.change(
              (t) => {
                next = t.revise(r.entryId, data.text, {
                  lang: r.lang,
                  variant: r.variant,
                  baseId: k,
                  author: c.by,
                  submit: true,
                  group: r.group
                });
              },
              '',
              false
            );
            c.go('review', r.entryId, next.id);
          },
          close(result) {
            if (result === 'saved' && next) decide(c, next.id, 'approve');
          }
        });
      },
      'detail-open': () => {
        c.s.detail = 'history';
        c.draw();
        c.host.reveal('right');
      },
      'open-review': (k) => {
        c.stage.scrollTop = 0;
        h.review(k);
      },
      next: () => step(c),
      previous: () => step(c, -1),
      skip: () => step(c)
    });
  }
  G.plugins.push({
    setup,
    key(c, ev) {
      if (
        c.s.view !== 'review' ||
        ev.target.closest('textarea,select,input,[contenteditable]') ||
        ev.metaKey ||
        ev.ctrlKey ||
        ev.altKey
      )
        return false;
      const action = { ArrowRight: 'next', ArrowLeft: 'previous' }[ev.key];
      if (action) {
        ev.preventDefault();
        c.dispatch(action);
        return true;
      }
    }
  });
  G.views.review = {
    render,
    bind(c) {
      const active = c.stage.querySelector('.gw-strip [aria-pressed=true]');
      if (active)
        active.parentElement.scrollLeft = Math.max(
          0,
          active.offsetLeft - active.parentElement.clientWidth / 2
        );
    }
  };
  Object.assign(G, { diff, queue, decide, checkList, reviewContent });
})();

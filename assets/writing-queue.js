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
    options,
    values,
    stamp,
    status,
    tabs,
    empty,
    when,
    revName,
    read,
    store
  } = G.ui;
  const queues = {
    priority: '交付阻断优先',
    important: '重要提示',
    ai: 'AI 新稿',
    issues: '存在问题',
    recheck: '需要复核',
    all: '全部稿件'
  };
  const queueKey = (c) => 'queue.' + c.host.project();
  const visible = (c) =>
    G.queue(c).filter((r) => {
      const name = c.s.query.scene;
      return !name || c.idx.positions(r.entryId).some((u) => u.name.includes(name));
    });
  function rank(c, r) {
    const positions = c.idx.positions(r.entryId);
    if (positions.some((u) => u.required && G.gap(c.p, u, c.idx, r.lang, r.variant))) return 0;
    if (/提示|警告|告警|告知|操作|警示/.test(c.idx.entries.get(r.entryId).category)) return 1;
    return 2;
  }
  function dynamic(c) {
    const current = c.s.query.queue || 'priority';
    const rows = visible(c);
    switch (current) {
      case 'priority':
        return rows
          .map((r) => [rank(c, r), r])
          .sort((a, b) => a[0] - b[0])
          .map((v) => v[1]);
      case 'important':
        return rows.filter((r) => rank(c, r) <= 1);
      case 'ai':
        return rows.filter((r) => c.idx.hasAI(r) && c.idx.status(r) === 'pending');
      case 'issues':
        return rows.filter((r) => G.issues(c.p, r).length);
      case 'recheck':
        return c.w.revisions.filter(
          (r) =>
            c.idx.official.get(G.track(r)) === r &&
            (c.idx.positions(r.entryId).some((u) => !c.idx.confirmed(u, r)) ||
              G.issues(c.p, r).some((v) => v.level !== 'info'))
        );
      default:
        return rows;
    }
  }
  function start(c, list) {
    G.check(list.length, '没有可连续审阅的稿件');
    c.run = { ids: list.map((r) => r.id), query: { ...c.s.query }, at: c.w.revisions.length };
    c.runIds = new Set(c.run.ids);
    if (!store(queueKey(c), c.run)) c.toast('连续审阅队列只在当前页面保留');
  }
  function end(c) {
    c.run = null;
    c.runIds = null;
    store(queueKey(c), null);
  }
  function sequence(c) {
    if (!c.run) return dynamic(c);
    const q = c.s.query;
    return c.run.ids
      .map((k) => c.idx.revisions.get(k))
      .filter(
        (r) =>
          r &&
          (!q.text ||
            [r.text, c.idx.entries.get(r.entryId)?.title].some((v) =>
              v?.toLowerCase().includes(q.text.toLowerCase())
            )) &&
          (!q.status || q.status === c.run.query.status || c.idx.status(r) === q.status)
      );
  }
  function summary(c) {
    const checked = c.reviewSet.checked,
      chosen = c.reviewSet.selected,
      visible = new Set(c.currentQueue.map((r) => r.id));
    let hidden = 0;
    for (const k of chosen) if (!visible.has(k)) hidden++;
    const incoming = c.run ? Math.max(0, c.w.revisions.length - c.run.at) : 0;
    return `<div class="gw-bar gw-review-bar">${c.run ? btn('unlock-queue', '结束连续审阅' + (incoming ? ' · 另有 ' + incoming + ' 份新稿' : '')) : btn('lock-queue', '连续审阅')}
      ${btn('queue-filter', queues[c.s.query.queue || 'priority'])}
      ${btn('toggle-list', c.s.reviewList ? '逐条审阅' : '列表核对')}
      ${btn('batch-view', '批次')}${btn('shortcut-setup', '快捷键')}
      ${c.s.reviewList ? btn('pick-reviewed', '勾选已核对的稿件') : ''}
      ${checked.size ? `<span>已核对 ${checked.size} · 已勾选 ${chosen.size}${hidden ? '（隐藏 ' + hidden + ' 份）' : ''}</span>` : ''}
      ${chosen.size ? btn('bulk-review', '批量处理 ' + chosen.size, '', 'gw-primary') : ''}
      ${checked.size ? btn('clear-review', '清除核对') : ''}</div>`;
  }
  function reviewActions(c) {
    return (
      btn('toggle-list', c.s.reviewList ? '逐条审阅' : '列表核对') +
      btn('queue-tools', '队列与批次') +
      btn('ai-task', 'AI 任务')
    );
  }
  function reviewButtons(c, r) {
    if (!G.active(c.idx, r)) return '';
    const marked = c.reviewSet.checked.has(r.id),
      chosen = c.reviewSet.selected.has(r.id);
    const stale = marked && c.reviewSet.checked.get(r.id) !== G.seen(c.p, r.id);
    return actions(
      btn(
        'mark',
        stale ? '重新核对' : marked ? '已核对' : '标为已核对',
        r.id,
        '',
        `aria-pressed="${marked && !stale}"`
      ),
      box('review-pick', '勾选', r.id, chosen, !marked || stale ? 'disabled' : ''),
      stale ? badge('核对后已变化', 'gw-warn') : ''
    );
  }
  function renderReviewList(c, list) {
    c.currentQueue = list;
    c.currentReview = null;
    c.visibleTokens = new Map();
    const page = G.page(c, list),
      q = c.s.query;
    const toolbar = `<div class="gw-heading">${btn('aside', '目录', 'left', 'gw-mobile')}<h2>列表核对 <small>${list.length}</small></h2>${btn('import', '导入改稿')}${btn('ai-task', 'AI 任务')}</div>
      <div class="gw-bar"><input type="search" name="search" placeholder="搜索稿件" aria-label="搜索稿件" value="${esc(q.text)}">${summary(c)}</div>`;
    const body = page.length
      ? `<div class="gw-list-audit">${page
          .map((r) => {
            const e = c.idx.entries.get(r.entryId),
              formal = c.idx.official.get(G.track(r));
            c.visibleTokens.set(r.id, G.seen(c.p, r.id));
            return `<article data-revision="${esc(r.id)}"><header>${btn('one-review', title(e, c.idx), r.id)}${badge(stamp(r) + ' · ' + status(c.idx, r))}${badge(G.sources[r.source])}</header>
        <div class="gw-list-copy">${formal ? `<p>正式稿 · ${esc(formal.text)}</p>` : ''}<div class="gw-prose">${esc(r.text)}</div><small>${esc(
          c.idx
            .positions(e.id)
            .map((u) => [u.name, u.condition].join(' '))
            .join('、')
        )}</small>
        ${G.checkList(c, r)}</div>${reviewButtons(c, r)}</article>`;
          })
          .join('')}${G.pager(c, list)}</div>`
      : empty('没有匹配的稿件', '切换审核队列或调整筛选条件。', btn('queue-filter', '更换队列'));
    return { toolbar, body, foot: '查看、核对和勾选均不会批准正文' };
  }

  function chooseQueue(c) {
    const q = c.s.query;
    dialog({
      title: '审核队列',
      content: grid(
        select('queue', '优先处理', Object.entries(queues), q.queue),
        select('status', '进度', [['', '全部未完成'], ...Object.entries(G.labels)], q.status),
        select('batch', '批次', [['', '全部批次'], ...c.w.batches.map((b) => [b.id, b.name])], q.batch),
        input('scene', '使用场景', q.scene),
        box('ai', '仅有 AI 参与的版本', '1', !!q.ai),
        box('lock', '固定次序连续审阅', '1', true)
      ),
      submit: '进入队列',
      save(data) {
        const lock = data.lock;
        delete data.lock;
        end(c);
        c.filter(data, 'review');
        if (lock && c.currentQueue.length) {
          start(c, c.currentQueue);
          c.draw();
        }
      }
    });
  }
  function batches(c) {
    const rows = c.w.batches.slice().reverse();
    dialog({
      title: '改稿批次',
      content:
        rows
          .map((b) => {
            const stats = G.batchSummary(c.w, b.id);
            return `<article class="gw-history">
        <h3>${esc(b.name)}</h3><p>${esc([b.goal, b.source, b.agent, b.model, b.generatedAt || when(b.at)].filter(Boolean).join(' · '))}</p>
        <p>共 ${stats.total} 份　待审 ${stats.pending}　已批准 ${stats.approved}　需修改 ${stats.returned}　已否决 ${stats.rejected}　已结束 ${stats.closed}</p>
        ${b.feedback?.length ? `<details><summary>审校建议 · ${b.feedback.length}</summary>${b.feedback.map((f) => `<p>${btn('read-feedback', title(c.idx.entries.get(f.entryId), c.idx), f.revisionId)}　${esc(f.message)}</p>`).join('')}</details>` : ''}
        ${actions(btn('batch', '继续审阅', b.id), stats.returned ? btn('revise-batch', '准备返修 ' + stats.returned, b.id) : '')}
        <details><summary>任务范围与参考资料</summary><p>${esc((b.range || []).map((v) => (typeof v === 'string' ? v : v.entryId)).join('、') || '收到的稿件')}</p><p>${esc((b.references || []).join('、'))}</p></details></article>`;
          })
          .join('') || empty('尚无导入或批量改稿记录'),
      submit: '',
      cancel: '关闭',
      setup(form, el) {
        form.addEventListener('click', (ev) => {
          const { gw, key } = ev.target.closest('button')?.dataset || {};
          if (gw === 'batch') {
            el.close();
            c.handlers.batch(key);
          }
          if (gw === 'read-feedback' && key) {
            el.close();
            c.handlers.review(key);
          }
          if (gw === 'revise-batch') {
            el.close();
            c.prepareTask?.(
              'revision',
              c.w.revisions.filter((r) => r.batchId === key && c.idx.status(r) === 'returned')
            );
          }
        });
      }
    });
  }
  function batchPreview(c, action) {
    const plan = c.reviewSet.plan(c.p, action);
    const rows = plan.ready,
      skips = plan.skipped;
    const selected = c.reviewSet.selected;
    const skippedName = (k) => {
      const r = c.idx.revisions.get(k);
      return r ? title(c.idx.entries.get(r.entryId), c.idx) + ' ' + stamp(r) : '原版本已移除';
    };
    G.check(selected.size, '请先勾选已核对的版本');
    const hasWarnings = rows.some((v) => v.warnings.length);
    const content =
      `<p>将${G.actions[action]} <b>${rows.length}</b> 份。${skips.length} 份不符合条件。</p>` +
      (skips.length
        ? `<details open><summary>不参与本次处理</summary>${skips.map((v) => `<p>${esc(skippedName(v.id))} · ${esc(v.reason)}</p>`).join('')}</details>`
        : '') +
      grid(
        input('by', '本机审阅者署名', c.by, 'required maxlength="100"'),
        area(
          'note',
          hasWarnings && action === 'approve' ? '共同意见和接受警告的理由' : '共同审核意见',
          '',
          'rows="2"'
        ),
        action === 'return' ? area('examples', '合格范例与适用规范', '', 'rows="2"') : ''
      ) +
      rows
        .map(({ revision: r, positions, warnings }, i) => {
          const note =
            action === 'return' || action === 'comment'
              ? grid(input('extra-' + i, '单独意见'), input('span-' + i, '标注的原文片段'))
              : '';
          return `<article class="gw-history" data-bulk-id="${esc(r.id)}"><h3>${i + 1}. ${esc(title(c.idx.entries.get(r.entryId), c.idx))} · ${stamp(r)} · ${esc(r.lang)}</h3><p class="gw-prose">${esc(r.text)}</p>
          ${positions.map((u) => (action === 'approve' ? box('uses-' + i, [u.name, u.condition].filter(Boolean).join(' · '), u.id) : badge(u.name))).join(' ')}
          ${warnings.map((v) => `<p class="gw-warning">${esc(v.message)}</p>`).join('')}${note}</article>`;
        })
        .join('');
    dialog({
      title: '批量' + G.actions[action],
      content,
      explicit: true,
      wide: true,
      submit: rows.length ? '确认' + G.actions[action] + ' ' + rows.length + ' 份' : '',
      save(data, form) {
        const comments = Object.create(null),
          spans = Object.create(null),
          positions = Object.create(null);
        rows.forEach(({ id, revision: r }, i) => {
          comments[id] = data['extra-' + i] || '';
          spans[id] = data['span-' + i] || '';
          G.check(!spans[id] || r.text.includes(spans[id]), '第 ' + (i + 1) + ' 条的标注不在原文中');
          positions[id] = values(form, 'uses-' + i);
        });
        const result = c.reviewSet.apply(c.p, plan, { ...data, comments, spans, positions });
        if (result.done.length) c.host.commit(result.writing);
        store('by', data.by);
        c.draw();
        if (result.skipped.length)
          dialog({
            title: '有 ' + result.skipped.length + ' 份需要重新核对',
            content:
              `<p>本次已处理 ${result.done.length} 份。</p>` +
              result.skipped.map((v) => `<p>${esc(skippedName(v.id))} · ${esc(v.reason)}</p>`).join(''),
            submit: '',
            cancel: '知道了'
          });
        else c.toast('已' + G.actions[action] + ' ' + result.done.length + ' 份');
      },
      setup(form) {
        form.addEventListener('mouseup', (ev) => {
          const node = ev.target.closest('[data-bulk-id] .gw-prose');
          if (!node) return;
          const field = node.closest('article').querySelector('[name^=span-]'),
            text = window.getSelection()?.toString();
          if (field && text) field.value = text;
        });
      }
    });
  }
  function comparison(c, key) {
    const r = c.idx.revisions.get(key),
      peers = c.idx.versions.get(G.track(r)).filter((v) => G.active(c.idx, v));
    const content =
      `<div class="gw-comparison">${peers.map((v) => `<section><h4>${box('sources', stamp(v) + ' · ' + G.sources[v.source], v.id, v === r)}</h4><div class="gw-prose">${esc(v.text)}</div>${btn('adopt', '审阅 ' + stamp(v), v.id)}</section>`).join('')}</div>` +
      area('text', '手动合成新稿', r.text, 'rows="5"');
    dialog({
      title: '比较候选稿',
      content,
      wide: true,
      submit: '保存合成稿并送审',
      save(data, form) {
        let next;
        c.change(
          (t) => {
            next = G.synthesize(t, values(form, 'sources'), data.text, c.by);
          },
          '',
          false
        );
        c.go('review', next.entryId, next.id);
      },
      setup(form, el) {
        form.addEventListener('click', (ev) => {
          if (ev.target.dataset.gw === 'adopt') {
            el.close();
            c.handlers.review(ev.target.dataset.key);
          }
        });
      }
    });
  }
  const shortcuts = {
    next: ['下一份', 'j'],
    previous: ['上一份', 'k'],
    edit: ['编辑候选', 'e'],
    mark: ['核对', ' '],
    diff: ['差异', 'd'],
    preview: ['预览', 'p'],
    skip: ['跳过', 's'],
    approve: ['批准当前版本', 'Mod+Enter']
  };
  const bindings = () =>
    read('keys', Object.fromEntries(Object.entries(shortcuts).map(([k, v]) => [k, v[1]])));
  function keySetup() {
    const map = bindings();
    const keyNames = [
      ['', '关闭'],
      ['Mod+Enter', 'Ctrl / ⌘ + Enter'],
      [' ', '空格'],
      ...'abcdefghijklmnopqrstuvwxyz'.split('').map((x) => [x, x.toUpperCase()])
    ];
    dialog({
      title: '逐条审核快捷键',
      content:
        grid(...Object.entries(shortcuts).map(([k, [name]]) => select(k, name, keyNames, map[k]))) +
        '<p>批准只打开当前完整版本的确认窗口。编辑文字或输入法组字期间不执行快捷键。</p>',
      save(data) {
        const keys = Object.values(data).filter(Boolean);
        G.check(keys.length === new Set(keys).size, '同一个按键仅能绑定一个操作');
        store('keys', data);
      }
    });
  }

  function setup(c) {
    const h = c.handlers,
      s = c.s;
    c.reviewSet = G.reviewSet();
    c.reviewQueue = () => sequence(c);
    c.reviewSubset = (items, lang) => {
      G.check(items.length, '请先选择需要审核的译文');
      c.reviewSet.clear();
      s.query = { lang };
      s.reviewList = true;
      s.queue = 'all';
      start(c, items);
      c.go('review', items[0].entryId, items[0].id);
    };
    c.resetQueue = () => {
      if (c.run) end(c);
    };
    c.observeRevision = (r) => {
      if (c.run && r && c.runIds.has(r.id)) c.cursor = r.id;
    };
    c.resumeQueue = () => {
      if (!c.run) return false;
      const r =
        c.idx.revisions.get(c.cursor) || c.idx.revisions.get(s.revision) || c.idx.revisions.get(c.run.ids[0]);
      s.view = 'review';
      if (r) c.choose(r.entryId, r.id);
      return true;
    };
    c.nextReview = (list, index, dir, exclude) => {
      if (!list.length) return;
      if (!c.run && list.length > 1) start(c, list);
      if (!c.run) return;
      for (let offset = 1; offset <= list.length; offset++) {
        const r = list[(index + dir * offset + list.length) % list.length];
        if (!exclude || (r.id !== s.revision && G.active(c.idx, r) && c.idx.status(r) !== 'returned'))
          return r;
      }
      if (exclude) {
        end(c);
        return null;
      }
    };
    c.stage.addEventListener('change', (ev) => {
      if (ev.target.name === 'review-pick') {
        const k = ev.target.value;
        if (c.reviewSet.checked.get(k) !== G.seen(c.p, k)) {
          c.reviewSet.unmark(k);
          c.toast('版本已变化，请重新核对');
        } else c.reviewSet.choose([k], ev.target.checked);
        c.draw();
      }
    });
    const one = h.review;
    h.review = (k) => {
      s.reviewList = false;
      one(k);
    };
    Object.assign(h, {
      'one-review': (k) => {
        s.reviewList = false;
        c.go('review', c.idx.revisions.get(k).entryId, k);
      },
      'toggle-list': () => {
        s.reviewList = !s.reviewList;
        s.page = 0;
        c.stage.scrollTop = 0;
        c.draw();
      },
      'lock-queue': () => {
        start(c, c.currentQueue);
        c.draw();
      },
      'unlock-queue': () => {
        end(c);
        c.draw();
      },
      'queue-filter': () => chooseQueue(c),
      'batch-view': () => batches(c),
      'queue-tools': () => {
        dialog({
          title: '审核队列与批次',
          content: summary(c) + actions(btn('shortcut-setup', '调整快捷键')),
          submit: '',
          cancel: '返回',
          setup(form, el) {
            form.addEventListener('click', (ev) => {
              const k = ev.target.closest('button')?.dataset.gw;
              if (k && k !== 'cancel') {
                el.close();
                c.dispatch(k);
              }
            });
          }
        });
      },
      'compare-candidates': (k) => comparison(c, k),
      mark: (k) => {
        const set = c.reviewSet,
          seen = s.reviewList ? c.visibleTokens?.get(k) : c.currentReview?.seen;
        if (set.checked.has(k) && set.checked.get(k) === seen) set.unmark(k);
        else set.mark(c.p, k, seen);
        c.draw();
      },
      'pick-reviewed': () => {
        c.reviewSet.choose(
          c.currentQueue.map((r) => r.id),
          true
        );
        c.draw();
      },
      'clear-review': () => {
        c.reviewSet.clear();
        c.draw();
      },
      'bulk-review': () =>
        dialog({
          title: '批量处理 ' + c.reviewSet.selected.size + ' 份',
          content: actions(
            ...['approve', 'return', 'reject', 'comment'].map((k) => btn('batch-choice', G.actions[k], k))
          ),
          submit: '',
          setup(form, el) {
            form.addEventListener('click', (ev) => {
              if (ev.target.dataset.gw === 'batch-choice') {
                el.close();
                batchPreview(c, ev.target.dataset.key);
              }
            });
          }
        }),
      'shortcut-setup': keySetup
    });
  }
  function reset(c) {
    if (c.queueProject !== c.host.project()) {
      c.reviewSet.clear();
      c.queueProject = c.host.project();
      c.cursor = '';
    }
    const stored = read(queueKey(c), null);
    c.run = Array.isArray(stored?.ids) ? stored : null;
    c.runIds = new Set(c.run?.ids);
  }
  function reviewTools(c, r) {
    const peers = c.idx.versions.get(G.track(r))?.filter((v) => G.active(c.idx, v)) || [];
    const old = c.idx.history
      .get(r.baseId)
      ?.filter((d) => d.action === 'return')
      .at(-1);
    return (
      (old ? `<p>原稿返修要求 · ${esc(old.note)}</p>` : '') +
      actions(
        reviewButtons(c, r),
        peers.length >= 2 ? btn('compare-candidates', '比较 ' + peers.length + ' 份候选', r.id) : '',
        c.reviewSet.selected.size ? btn('bulk-review', '批量处理 ' + c.reviewSet.selected.size) : '',
        c.run
          ? btn(
              'unlock-queue',
              '结束连续审阅' +
                (c.w.revisions.length > c.run.at
                  ? ' · 另有 ' + (c.w.revisions.length - c.run.at) + ' 份新稿'
                  : '')
            )
          : btn('lock-queue', '连续审阅')
      )
    );
  }
  function key(c, ev) {
    if (
      c.s.view !== 'review' ||
      c.s.reviewList ||
      !c.r ||
      ev.target.closest('input,select,textarea,[contenteditable]') ||
      ev.altKey ||
      ev.shiftKey ||
      ev.repeat
    )
      return false;
    const pressed = ev.ctrlKey || ev.metaKey ? (ev.key === 'Enter' ? 'Mod+Enter' : '') : ev.key.toLowerCase();
    const action = pressed && Object.entries(bindings()).find(([, v]) => v === pressed)?.[0];
    if (!action) return false;
    if (ev.key === ' ' && ev.target.closest('button')) return false;
    ev.preventDefault();
    if (action === 'diff') {
      c.s.hideDiff = !c.s.hideDiff;
      c.draw();
    } else if (action === 'preview') {
      if (c.handlers['toggle-preview']) c.dispatch('toggle-preview');
      else
        dialog({
          title: '玩家文字 · 未经实机核验',
          content: `<div class="gw-prose">${esc(c.r.text)}</div>`,
          submit: ''
        });
    } else if (action === 'edit') c.editEntry(c.r.entryId, { baseId: c.r.id });
    else if (action === 'approve') {
      if (c.currentReview?.id === c.r.id && c.stage.querySelector('.gw-paper [data-gw=approve]:enabled'))
        c.dispatch('approve', c.r.id);
    } else c.dispatch(action, c.r.id);
    return true;
  }
  G.plugins.push({
    setup,
    key,
    reset,
    reviewTools,
    sidebar: (c) => (c.w.batches.length ? actions(btn('batch-view', '全部批次 · ' + c.w.batches.length)) : '')
  });
  Object.assign(G, { reviewActions, renderReviewList });
})();

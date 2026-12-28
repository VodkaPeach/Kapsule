'use strict';
(() => {
  const G = window.GW;
  const { esc, btn, box, dialog, actions, empty } = G.ui;
  function feedbackRow(v) {
    const r = v.revision,
      note = v.feedback;
    const label = [v.label, v.title, G.ui.stamp(r), r?.lang, r?.variant !== 'default' && r?.variant]
      .filter(Boolean)
      .join(' · ');
    const fields = [
      ['引用片段', note.quote],
      ['问题', note.message],
      ['依据', note.basis],
      ['建议', note.suggestion]
    ];
    return `<article class="gw-change ${v.blocked ? 'gw-blocked' : ''}">${box('receive', label, v.key, v.selected, v.blocked ? 'disabled' : '')}
      ${v.blocked ? `<p>${esc(v.blocked)}</p>` : ''}
      <div class="gw-change-pair gw-note-fields">${fields
        .filter(([, text]) => text)
        .map(([name, text]) => `<div>${name}<pre>${esc(text)}</pre></div>`)
        .join('')}</div></article>`;
  }
  function previewUI(s, d, edit) {
    const { host, page, body, notice, dialog, at, error } = s;
    const owner = host.state(),
      rev = host.revision(),
      opt = { ...s.options, mode: 'merge', targetSource: host.source() };
    if (opt.expectedTask || d.taskId) {
      opt.targetProject = host.writingProject();
      opt.grant = G.lookupGrant(opt.targetProject, d.taskId);
      G.verifyGrant(d, opt, owner);
    }
    const accept = new Set(),
      skip = new Set();
    let start = 0,
      ctx,
      filter = '',
      limit = 40;
    const count = G.comparisonCount(d);
    async function compare(restore) {
      try {
        const steps = G.compare(owner, d, opt);
        // compare pauses before each row. Start it once so the counter only includes actual changes.
        let outcome = steps.next();
        const complete = await G.processSteps('核对文案改动', count, () => {
          outcome = steps.next();
        });
        if (!dialog.open || !body.isConnected) return;
        if (!complete) {
          edit();
          return;
        }
        G.check(outcome.done && host.state() === owner && host.revision() === rev, '工程已变化，请重新核对');
        ctx = outcome.value;
        render();
        body.scrollTop = restore;
      } catch (e) {
        if (dialog.open && body.isConnected) {
          edit();
          error(e);
        }
      }
    }
    function refresh() {
      opt.accept = [...accept];
      opt.skip = [...skip];
      if (count > 480 && G.processSteps) {
        const restore = body.scrollTop;
        page('<p>正在比对文件与当前工程…</p>', '');
        return compare(restore);
      }
      ctx = G.preview(owner, d, opt);
      render();
    }
    let recorded = false;
    function render() {
      const lock = host.importLock(d.workspace, opt);
      if (!lock && opt.grant && !recorded && !ctx.problems.length) {
        const g = opt.grant;
        K.taskJournal.write(g.owner, 'writing', g.id, { ...G.taskInfo(g), status: 'review' });
        recorded = true;
      }
      const rows = ctx.rows.filter(
        (v) =>
          !filter ||
          (filter === 'conflict' && (v.blocked || v.conflict)) ||
          (filter === 'texts' && v.kind === 'texts')
      );
      if (start >= rows.length) start = 0;
      const X = window.WorkspaceIO;
      const describe = (value) =>
        typeof value === 'object' ? JSON.stringify(value, null, 2) : (value ?? '');
      const row = (v) =>
        v.feedback
          ? feedbackRow(v)
          : `<article class="gw-change ${v.blocked ? 'gw-blocked' : ''}">${box('receive', v.label + ' · ' + (v.title || v.id), v.key, v.selected, v.blocked ? 'disabled' : '')}${v.conflict ? '<strong>需选择是否采用外部资料</strong>' : ''}${v.message || v.blocked ? `<p>${esc(v.blocked || v.message)}</p>` : ''}
          ${v.currentSource != null ? `<div class="gw-change-pair"><div>翻译依据<pre>${esc(v.base)}</pre></div><div>当前原文<pre>${esc(v.currentSource)}</pre></div></div>` : ''}
          ${v.base != null && v.currentSource == null ? `<div>改稿基准<pre>${esc(v.base)}</pre></div>` : ''}
          <div class="gw-change-pair">${v.before != null ? `<div>当前内容<pre>${esc(describe(v.before))}</pre></div>` : ''}<div>文件内容<pre>${esc(describe(v.after))}</pre></div></div></article>`;
      const all = ctx.rows.length,
        counts = ctx.counts;
      const onlyNotes = counts.接收 && ctx.rows.every((v) => !v.selected || v.kind === 'feedback');
      const summary = onlyNotes ? `${counts.接收} 条审校建议` : `${counts.接收} 项改动`;
      const effect = onlyNotes
        ? '正文和审核记录保持不变。'
        : (counts.待审核 ? `${counts.待审核} 份稿件进入待审核。` : '') +
          '文件里的批准、署名和位置确认不能代替本地审核。';
      page(
        `<div class="gw-import"><h3>文案改动 · ${esc(d.name || d.source || '外部文件')}</h3>
        ${lock ? '<p class="io-warning" role="status">' + esc(lock) + '</p>' : ''}
        <p>将接收 ${summary}。${effect}</p>
        ${G.taskSummary?.(d, opt, ctx) || ''}
        ${actions(btn('filter', '全部 ' + all), btn('filter', '稿件', 'texts'), btn('filter', '冲突与越界', 'conflict'), btn('choose-all', '选中可直接接收的改动'), btn('clear-all', '全部取消'))}
        ${rows.length ? `<p>${start + 1}–${Math.min(rows.length, start + limit)} / ${rows.length}</p>` : empty(all ? '该筛选下没有改动' : '没有新改动', '未改变原有文案与审核记录。')}
        ${rows
          .slice(start, start + limit)
          .map(row)
          .join('')}</div>`,
        (start ? X.ui.button('earlier', '上一页') : '') +
          (start + limit < rows.length ? X.ui.button('later', '下一页') : '') +
          X.ui.button('edit', '返回文件') +
          X.ui.button('apply', '接收所选改动', true)
      );
      at('apply').disabled = !!lock || !ctx.changed || !!ctx.problems.length;
      at('edit').onclick = edit;
      if (at('earlier'))
        at('earlier').onclick = () => {
          start -= limit;
          render();
        };
      if (at('later'))
        at('later').onclick = () => {
          start += limit;
          render();
        };
      const safe = () => {
        try {
          refresh();
        } catch (e) {
          error(e);
          at('apply').disabled = true;
        }
      };
      body.onclick = (ev) => {
        const b = ev.target.closest('[data-gw]');
        if (!b) return;
        if (b.dataset.gw === 'filter') {
          filter = b.dataset.key;
          start = 0;
          render();
          return;
        }
        if (b.dataset.gw === 'clear-all') {
          accept.clear();
          for (const v of ctx.rows) skip.add(v.key);
          safe();
        }
        if (b.dataset.gw === 'choose-all') {
          skip.clear();
          safe();
        }
      };
      body.onchange = (ev) => {
        if (ev.target.name !== 'receive') return;
        const { value, checked } = ev.target,
          pos = body.scrollTop;
        (checked ? accept : skip).add(value);
        (checked ? skip : accept).delete(value);
        safe();
        body.scrollTop = pos;
      };
      at('apply').onclick = async () => {
        dialog.inert = true;
        try {
          G.verifyGrant?.(d, opt, owner);
          await host.apply(ctx, owner, rev);
          dialog.close();
          host.toast?.('已接收 ' + summary + (counts.待审核 ? `，${counts.待审核} 份稿件待审核` : ''));
        } catch (e) {
          error(e);
        } finally {
          dialog.inert = false;
        }
      };
      if (ctx.problems.length) notice.textContent = ctx.problems.join(' · ');
      if (host.temporary()) notice.textContent = '当前为临时会话，请先另存工程。';
    }
    refresh();
  }
  const hasLibrary = (raw) =>
    [raw, ...(Array.isArray(raw?.snapshots) ? raw.snapshots.map((v) => v?.data) : [])].some(
      (p) => p?.writing && Object.values(p.writing).some((v) => Array.isArray(v) && v.length)
    );
  function openFile(raw, file) {
    return new Promise((resolve) => {
      let mode = '';
      dialog({
        title: '这份工程包含文案审核记录',
        content: `<p>${esc(file)}</p><p>只有恢复自己信任的备份才会沿用文件中的决定。接收他人改稿时，当前工程的正式稿和审核历史保持不变。</p>
        ${actions(btn('read', '查阅外部历史'), btn('merge', '对照并接收文案…', '', 'gw-primary'), btn('trust', '恢复受信任的备份'))}`,
        submit: '',
        setup(form, el, fail) {
          form.addEventListener('click', (ev) => {
            const action = ev.target.closest('button')?.dataset.gw;
            try {
              if (action === 'read') {
                const books = [raw, ...(raw.snapshots || []).map((v) => v.data)].filter((p) => p?.writing);
                dialog({
                  title: '外部工程 · 只读',
                  content:
                    `<p>仅查阅对方记录。以下决定未加入当前工程。</p>` +
                    books
                      .map(
                        (p, i) =>
                          `<details ${i ? '' : 'open'}><summary>${esc(p.meta?.title)} · ${i ? '历史快照' : '当前设计'}</summary>${p.writing.revisions
                            .map(
                              (r) =>
                                `<article class="gw-history"><b>${esc(r.entryId)} · V${esc(r.number)}</b><p>${esc(r.text)}</p>${p.writing.decisions
                                  .filter((d) => d.revisionId === r.id)
                                  .map(
                                    (d) =>
                                      `<small>${esc(d.by)} · ${esc(G.actions[d.action])}　${esc(d.note)}</small>`
                                  )
                                  .join('')}</article>`
                            )
                            .join('')}</details>`
                      )
                      .join(''),
                  submit: '',
                  cancel: '返回'
                });
                return;
              }
              if (action === 'merge') {
                const external = structuredClone(raw);
                for (const book of [external, ...(external.snapshots || []).map((v) => v.data)])
                  if (book.writing) book.writing.decisions = [];
                const data = window.KapsuleProjects.normalize(external);
                const packet = G.exportFile(data);
                el.close();
                window.WorkspaceIO.openData(packet);
              }
              if (action === 'trust') {
                mode = action;
                el.close();
              }
            } catch (e) {
              fail(e);
            }
          });
        },
        close() {
          resolve(mode === 'trust');
        }
      });
    });
  }
  Object.assign(G, { previewUI, hasLibrary, openFile });
})();

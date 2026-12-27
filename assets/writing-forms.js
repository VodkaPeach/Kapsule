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
    buffer,
    options,
    when
  } = G.ui;
  const capsuleOptions = (c) => c.p.items.map((o) => [o.id, o.title]);
  const entries = (c) => c.w.entries.filter((e) => !e.archived).map((e) => [e.id, title(e, c.idx)]);
  const tags = (s) => s.split(/[,，、#\s]+/).filter(Boolean);
  function conflict(c, r) {
    if (r.entryId && !c.idx.entries.has(r.entryId)) return '条目已移除';
    if (r.entryId && c.idx.entries.get(r.entryId).archived) return '条目已归档';
    if (r.entryId && r.latest !== (c.idx.newest(r.entryId, r.lang, r.variant)?.id || '')) return '已有新版本';
    if (r.entryId && r.meta && r.meta !== window.WorkspaceIO.fingerprint(c.idx.entries.get(r.entryId)))
      return '条目资料已变化';
    return G.production?.conflict(c, r) || '';
  }
  function contextFields(c, e) {
    const folders = c.w.folders.map((v) => v.path);
    const categories = G.strings([...G.categories, ...c.w.entries.map((v) => v.category)]);
    return grid(
      input('category', '分类', e.category, 'list="gw-categories" placeholder="可自定义"') +
        `<datalist id="gw-categories">${options(categories)}</datalist>`,
      input('folder', '目录', e.folder, 'list="gw-folders" placeholder="系统提示/生存/氧气"') +
        `<datalist id="gw-folders">${options(folders)}</datalist>`,
      input('tags', '标签', (e.tags || []).join('、'), 'placeholder="用顿号分隔"'),
      input('purpose', '信息目的', e.purpose, 'placeholder="玩家读完应做什么"'),
      input('speaker', '表达者', e.speaker),
      input('listener', '接收者', e.listener),
      input('tone', '语气', e.tone),
      input('limit', '建议字数上限', e.limit || '', 'type="number" step="1" min="0"'),
      input('duration', '展示秒数', e.duration || '', 'type="number" min="0" step="any"'),
      input('reference', '参考资料', e.reference),
      area('context', '上下文和禁止表达', e.context, 'rows="3"'),
      c.p.items.length
        ? `<fieldset class="gw-wide"><legend>关联胶囊</legend><input type="search" data-find-ref placeholder="搜索胶囊" aria-label="搜索胶囊"><div class="gw-options">${capsuleOptions(
            c
          )
            .map(([k, n]) => box('refs', n, k, e.refs?.includes(k)))
            .join('')}</div></fieldset>`
        : '<p class="gw-wide">工程中还没有胶囊。可先写正文，稍后再关联。</p>'
    );
  }
  function metadata(data, form) {
    const { title, category, folder, purpose, speaker, listener, tone, context, reference } = data;
    return {
      title,
      category,
      folder,
      purpose,
      speaker,
      listener,
      tone,
      context,
      reference,
      tags: tags(data.tags),
      refs: values(form, 'refs'),
      limit: Number(data.limit),
      duration: Number(data.duration)
    };
  }
  function editEntry(c, key = '', opts = {}) {
    const { idx, host } = c;
    const old = idx.entries.get(key),
      copy = opts.copy && idx.entries.get(opts.copy);
    const r = idx.revisions.get(opts.baseId) || G.candidate(c, old || {}) || c.formal(key) || c.latest(key);
    const e =
      old ||
      (copy
        ? { ...copy, title: copy.title + ' · 副本' }
        : {
            folder: c.s.query.folder || '',
            category: c.s.query.category || '',
            refs: opts.ref ? [opts.ref] : []
          });
    const text = opts.text ?? r?.text ?? '';
    const positions = key ? idx.positions(key) : [];
    const owner = opts.usageId && idx.usages.get(opts.usageId);
    const shared = positions.length > 1;
    const lang = opts.lang || r?.lang || c.lang,
      variant = opts.variant || r?.variant || c.s.variant;
    const meta = {
      entryId: key,
      latest: idx.newest(key, lang, variant)?.id || '',
      lang,
      variant,
      baseId: r?.id || '',
      title: e.title || '新文案',
      usageId: opts.usageId || '',
      copy: opts.copy || '',
      meta: old ? window.WorkspaceIO.fingerprint(old) : ''
    };
    const channel = [key || 'new', opts.usageId || '', opts.copy || '', lang, variant].join('\n');
    const legacy = host.drafts.get('writing.' + channel);
    const draftKey = !meta.baseId || legacy?.baseId === meta.baseId ? channel : channel + '\n' + meta.baseId;
    const buf = buffer(draftKey, host, meta);
    const draft = host.drafts.get('writing.' + draftKey);
    if (opts.placeRef && draft)
      return host.toast('这里有未提交的文案，请先在本地编辑草稿中处理后再关联');
    if (draft && conflict(c, draft)) {
      host.drafts.show();
      return;
    }
    let pendingText = '',
      submitReview = false;
    const content =
      (buf.saved ? '<p class="gw-warning">已恢复本机未提交的内容。</p>' : '') +
      (owner ? `<p>使用位置　<strong>${esc(owner.name)}</strong>　${esc(owner.condition)}</p>` : '') +
      input('title', '内部标题', e.title, 'placeholder="可留空，用正文首行检索"') +
      area(
        'text',
        r ? '正文 · 基于 ' + stamp(r) : '正文',
        text,
        'rows="5" placeholder="写下玩家会看到或听到的内容"'
      ) +
      (old ? G.tokenBar?.(c, key) || '' : '') +
      (positions.length
        ? `<fieldset><legend>影响 ${positions.length} 个位置</legend>
       ${
         shared
           ? select(
               'scope',
               '修改范围',
               [
                 ['shared', '修改共享文案'],
                 ['fork', '仅修改勾选的位置，独立送审']
               ],
               opts.fork ? 'fork' : 'shared'
             )
           : ''
       }
       <div class="gw-options">${positions.map((u) => (shared ? box('positions', u.name, u.id, opts.usageId === u.id) : esc(u.name))).join('')}</div></fieldset>`
        : '') +
      `<details ${opts.details ? 'open' : ''}><summary>分类、关联胶囊与写作语境</summary>${contextFields(c, e)}</details>` +
      (!old && !owner
        ? grid(
            input('place', '同时登记使用位置', '', 'placeholder="可选，例如探索 HUD"'),
            input('condition', '出现条件', '', 'placeholder="氧气低于 15%"')
          )
        : '');
    dialog({
      title: old ? '编辑文案' : copy ? '复制为独立条目' : '新建文案',
      content,
      submit: old ? '保存修改' : '保存草稿',
      other: btn('send', '保存并送审') + btn('discard', '放弃草稿', '', 'gw-danger'),
      cancel: '暂存离开',
      setup(form, el) {
        const field = form.elements.text;
        const helper = form.querySelector('[data-find-ref]');
        if (helper)
          helper.oninput = () => {
            for (const row of form.querySelectorAll('[name=refs]'))
              row.closest('label').hidden = !row.parentNode.innerText
                .toLocaleLowerCase()
                .includes(helper.value.toLocaleLowerCase());
          };
        buf.restore(form);
        if (opts.placeRef) {
          const ref = [...form.querySelectorAll('[name=refs]')].find(el => el.value === opts.placeRef);
          if (ref) ref.checked = true;
        }
        if (old) G.bindTokenBar?.(c, form, key, { ...r, entryId: key, lang, variant });
        if (!buf.saved) field.focus();
        const capture = () => buf.capture(form);
        form.addEventListener('input', capture);
        field.addEventListener('select', capture);
        field.addEventListener('scroll', () => {
          if (host.drafts.get('writing.' + draftKey)) capture();
        });
        form.querySelector('[data-gw=send]').onclick = () => {
          submitReview = true;
          form.requestSubmit();
          submitReview = false;
        };
        form.querySelector('[data-gw=discard]').onclick = () => {
          buf.clear();
          el.close('discard');
        };
        form.addEventListener('keydown', (ev) => {
          if ((ev.metaKey || ev.ctrlKey) && ev.key === 'Enter' && !ev.isComposing) {
            ev.preventDefault();
            form.requestSubmit();
          }
        });
      },
      save(data, form) {
        G.check(!conflict(c, meta), '原稿已变化，请先对照本机草稿');
        const next = metadata(data, form);
        G.check(next.title.trim() || data.text.trim(), '请先填写内部标题或正文');
        G.check(!submitReview || data.text.trim(), '请填写送审正文');
        let entry, revision;
        const submit = submitReview || !!copy;
        c.change(
          (t) => {
            if (data.scope === 'fork') {
              const places = values(form, 'positions');
              G.check(places.length, '请选择需要独立文案的位置');
              entry = t.fork(key, places, data.text, {
                baseId: r?.id,
                lang,
                variant,
                author: c.by,
                title: next.title
              });
              t.entry({ ...next, id: entry.id });
              revision = t.idx.newest(entry.id, lang, variant);
            } else {
              entry = t.entry({ ...next, ...(old ? { id: key } : {}) });
              if (copy) for (const f of G.features) f.fork?.(t, copy.id, entry.id);
              if ((data.text !== r?.text && !!(data.text || r)) || copy || opts.restore) {
                revision = t.revise(entry.id, data.text, {
                  lang,
                  variant,
                  author: c.by,
                  baseId: r?.id,
                  submit,
                  draft: !!opts.restore && !submitReview
                });
              } else if (submitReview && r && idx.status(r) === 'draft') {
                revision = r;
                t.review(r.id, 'submit', { by: c.by || '本机作者', seen: G.seen(t.project, r.id, t.idx) });
              }
            }
            if (data.place?.trim())
              t.usage({ name: data.place, condition: data.condition, entryId: entry.id });
            if (owner && !owner.entryId) t.usage({ id: owner.id, entryId: entry.id });
          },
          revision ? '版本已保存' : '文案已保存',
          false
        );
        buf.clear();
        pendingText = entry.id;
        c.choose(entry.id, revision?.id || '', owner?.id);
        if (submitReview && revision) {
          c.resetQueue?.();
          c.s.query = {};
          c.go('review', entry.id, revision.id);
        } else {
          if (!old && c.s.view === 'library' && !G.search(c, c.e, c.s.query)) c.s.query = {};
          c.draw();
          c.focusRow(entry.id);
        }
      },
      close(result) {
        if (!pendingText && result !== 'discard') host.drafts.flush();
      }
    });
  }

  function editUsage(c, k = '', entryId = '') {
    const u = c.idx.usages.get(k) || { entryId, required: true };
    dialog({
      title: k ? '编辑使用位置' : '登记使用位置',
      content:
        grid(
          input(
            'name',
            '玩家在哪里看到或听到',
            u.name,
            'required maxlength="256" placeholder="例如探索 HUD"'
          ),
          input('condition', '出现条件', u.condition, 'placeholder="氧气低于 15%"'),
          select('entryId', '使用的文案', [['', '稍后补写或关联'], ...entries(c)], u.entryId),
          select('owner', '关联胶囊', [['', '暂不关联'], ...capsuleOptions(c)], u.owner),
          box('required', '正式交付时必需', '1', u.required)
        ) + (k ? '<p>改变使用语境后，此位置需要重新确认。其他位置维持原有记录。</p>' : ''),
      save(data) {
        const patch = { ...data, required: !!data.required };
        if (k && Object.keys(patch).every((key) => patch[key] === u[key])) return;
        let saved;
        c.change(
          (t) => {
            saved = t.usage({ ...patch, ...(k ? { id: k } : {}) });
          },
          '已登记使用位置',
          false
        );
        c.s.query = {};
        c.go('usage', saved.entryId, '', saved.id);
      }
    });
  }
  function archive(c, k, remove) {
    const e = c.idx.entries.get(k),
      positions = c.idx.positions(k);
    dialog({
      title: (remove ? '移除' : '归档') + '「' + title(e, c.idx) + '」',
      explicit: true,
      content:
        (positions.length
          ? `<p>已用于 ${positions.length} 处。请先指定替代文案并重新确认使用。</p>
        <ul>${positions.map((u) => `<li>${esc(u.name)}　${esc(u.condition)}</li>`).join('')}</ul>` +
            select(
              'entry',
              '替代文案',
              [['', '请选择'], ...entries(c).filter(([id]) => id !== k)],
              '',
              'required'
            )
          : '') +
        `<p>${remove ? '从文案库移除。已有版本和审核证据仍保留在工程历史中。' : '可从已归档列表恢复。'}</p>`,
      submit: positions.length ? '替换并继续' : remove ? '移除' : '归档',
      save(data) {
        c.change((t) => t.archive(k, data.entry, remove), '', false);
        c.choose('');
        c.draw();
      }
    });
  }
  function positionList(c, e) {
    if (!e) return '';
    const list = c.idx.positions(e.id);
    return `<div class="gw-section"><h3>使用位置 · ${list.length}${btn('add-position', '＋', e.id, '', 'aria-label="添加使用位置"')}</h3>${
      list
        .map((u) => {
          const reason = G.gap(c.p, u, c.idx, c.lang, c.s.variant);
          return `<button class="gw-location" ${G.ui.attrs('usage', u.id)}><span>${esc(u.name)}</span><small>${esc(reason || '已确认')}${u.required ? '' : ' · 可选'}</small></button>`;
        })
        .join('') || '<p>尚未指定玩家看到或听到这句话的位置。</p>'
    }</div>`;
  }
  const descriptions = {
    purpose: '信息目的',
    speaker: '表达者',
    listener: '接收者',
    tone: '语气',
    context: '语境与限制',
    reference: '参考资料',
    limit: '建议字数',
    duration: '展示秒数'
  };
  function details(c, e) {
    if (!e) return '';
    return (
      `<dl class="gw-facts">${Object.entries(descriptions)
        .filter(([k]) => e[k])
        .map(([k, n]) => `<dt>${n}</dt><dd>${esc(e[k])}</dd>`)
        .join('')}</dl>` +
      (e.refs.length
        ? `<h4>关联胶囊 · 内部策划名</h4>${actions(...e.refs.map((k) => btn('locate', c.p.items.find((o) => o.id === k)?.title || k, k)))}`
        : '')
    );
  }
  function history(c, e) {
    return (
      c.idx
        .all(e.id)
        .slice()
        .reverse()
        .map((r) => {
          const log = c.idx.history.get(r.id) || [];
          return `<article class="gw-history">${btn('review', G.ui.revName(c.idx, r), r.id)}<small>${esc(G.sources[r.source])} · ${esc(r.author || '未署名')} · ${esc(r.lang)}</small>
        <p>${esc(r.text)}</p><small>${esc(when(r.at))}</small>
        ${r.parents.length ? actions('依据', ...r.parents.map((k) => btn('review', stamp(c.idx.revisions.get(k)), k))) : ''}
        ${log
          .map(
            (d) =>
              `<div><b>${esc(G.actions[d.action])}</b>　${esc(d.by)}<small>${esc(when(d.at))}</small>${d.note ? `<p>${esc(d.note)}</p>` : ''}${d.positions
                .filter((u) => u.confirmed)
                .map((u) => badge(u.name))
                .join('')}${G.decisionHistory?.(c, d) || ''}</div>`
          )
          .join('')}
        ${e.archived ? '' : actions(btn('restore-draft', '另建草稿', r.id), c.idx.status(r) === 'approved' ? btn('withdraw', '撤销批准', r.id, 'gw-danger') : '', c.idx.status(r) === 'approved' && c.idx.official.get(G.track(r)) !== r ? btn('restore', '恢复正式稿', r.id) : '')}</article>`;
        })
        .join('') || '<p>尚无版本。</p>'
    );
  }
  function inspector(c) {
    const { s, e, idx } = c,
      override = G.views[s.view].inspector?.(c);
    if (override != null) return override;
    if (!e)
      return empty(
        '文案详情',
        c.u ? '可以为此处写新稿或关联现有文案。' : '选择文案，查看使用位置、写作语境和版本历史。',
        c.u ? btn('edit-usage', '关联文案', c.u.id) : ''
      );
    const formal = c.formal(),
      candidate = G.candidate(c, e),
      r = c.r || candidate || formal || c.latest();
    const out = `<div class="gw-section gw-key"><h3>${esc(title(e, idx))}${btn('favorite', e.favorite ? '★' : '☆', e.id, 'gw-star', 'aria-label="收藏条目"')}</h3>
      <small>${esc([e.folder, e.category, ...e.tags.map((v) => '#' + v)].filter(Boolean).join(' · '))}</small>
      ${e.archived ? btn('unarchive', '恢复条目', e.id) : actions(btn('edit', '编辑', e.id), r ? btn('review', '审阅 ' + stamp(r), r.id, 'gw-primary') : '', btn('copy', '复制', e.id))}
      </div><nav class="gw-tabs">${tabs('detail', { context: '详情', history: '版本 ' + idx.all(e.id).length, checks: '检查', preview: '预览' }, s.detail)}</nav>`;
    if (s.detail === 'references' && G.referencePanel) return out + G.referencePanel(c);
    if (s.detail === 'preview' && G.livePanel) return out + G.livePanel(c);
    if (s.detail === 'history') return out + history(c, e);
    if (s.detail === 'checks')
      return (
        out +
        `<div class="gw-section">${r ? G.checkList(c, r) : '<p>请先补写正文。</p>'}${G.plugins.map((p) => p.checks?.(c, e) || '').join('')}</div>`
      );
    return (
      out +
      `<div class="gw-section"><h3>正式稿 ${stamp(formal)}</h3><p class="gw-body">${esc(formal?.text || '尚无正式稿')}</p>
      ${candidate ? `<h3>${status(idx, candidate)} · ${stamp(candidate)}</h3><p class="gw-body">${esc(candidate.text)}</p>` : ''}</div>` +
      positionList(c, e) +
      `<div class="gw-section"><h3>写作语境 ${btn('context', '编辑', e.id)}</h3>${details(c, e)}</div>` +
      G.plugins.map((p) => p.detail?.(c, e) || '').join('') +
      `<div class="gw-section"><h3>稳定标识</h3><code>${esc(e.id)}</code>${actions(btn('archive', '归档', e.id), btn('remove', '移除', e.id, 'gw-danger'))}</div>`
    );
  }
  function usageView(c) {
    const { s, idx, w } = c,
      q = s.query;
    const list = w.usages
      .filter(
        (u) =>
          !u.archived &&
          (!q.entry || q.entry === u.entryId) &&
          (!q.text ||
            [u.name, u.condition, idx.entries.get(u.entryId)?.title].some((t) => t?.includes(q.text)))
      )
      .map((u) => ({ u, gap: G.gap(c.p, u, idx, c.lang) }))
      .filter((v) =>
        q.todo === 'gap' ? v.gap && v.u.required : q.todo === 'missing' ? v.gap === '待撰写' : true
      );
    const rows = G.page(c, list);
    return {
      toolbar:
        `<div class="gw-heading">${btn('aside', '目录', 'left', 'gw-mobile')}<h2>使用位置 <small>${list.length}</small></h2><span class="gw-spacer"></span>${btn('confirm-many', '批量确认')}${btn('new-usage', '＋ 登记位置', '', 'gw-primary')}</div>` +
        `<div class="gw-bar"><input name="search" type="search" aria-label="搜索使用位置" value="${esc(q.text)}" placeholder="搜索位置或触发条件">${btn('every-use', '全部')}${btn('todo', '待撰写', 'missing')}${btn('todo', '必需位置缺口', 'gap')}</div>`,
      body: rows.length
        ? `<div class="gw-usages">${rows
            .map(({ u, gap }) => {
              const e = idx.entries.get(u.entryId),
                formal = c.formal(u.entryId),
                latest = c.latest(u.entryId);
              return `<article ${G.ui.attrs('select-usage', u.id)} aria-selected="${s.usage === u.id}"><div><h3>${esc(u.name)}　${badge(u.required ? '必需' : '可选')}${badge(gap || '已确认', gap && u.required ? 'gw-warn' : 'gw-ok')}</h3><p>${esc(u.condition)}</p></div>
          <div>${e ? btn('positions', title(e, idx), e.id) : ''}<p class="gw-body">${esc(formal?.text || latest?.text || '')}</p></div>
          ${actions(
            !latest
              ? btn('fill', '补写', u.id, 'gw-primary')
              : !formal
                ? btn('review', '审稿', latest.id, 'gw-primary')
                : gap
                  ? btn('confirm', '确认使用', u.id, 'gw-primary')
                  : '',
            btn('edit-usage', e ? '编辑位置' : '关联文案', u.id),
            e ? btn('unlink', '解除关联', u.id) : '',
            e && idx.positions(e.id).length > 1 ? btn('fork', '仅改此处', u.id) : '',
            btn('retire-use', '停用', u.id, 'gw-danger')
          )}</article>`;
            })
            .join('')}${G.pager(c, list)}</div>`
        : empty('没有匹配的位置', '可以先规划界面、场景或角色需要的文字。', btn('new-usage', '登记位置')),
      foot: '必需位置须有正式稿并确认适用。可选位置允许留空。'
    };
  }

  function setup(c) {
    c.editEntry = (key, opts) => editEntry(c, key, opts);
    c.host.drafts.register('writing', {
      name: '文案策划',
      conflict: (r) => conflict(c, r),
      resume(r) {
        c.host.switchTo('writing');
        if (G.production?.resume(c, r)) return;
        if (r.mode === 'translation' && G.resumeTranslation?.(c, r)) return;
        if (r.mode && G.resumeText?.(c, r)) return;
        editEntry(c, r.entryId, {
          baseId: r.baseId,
          copy: r.copy,
          usageId: r.usageId,
          lang: r.lang,
          variant: r.variant
        });
      },
      discard(r) {
        G.discardText?.(c, r);
      }
    });
    const h = c.handlers;
    function deactivate(k, retire = false) {
      const u = c.idx.usages.get(k);
      dialog({
        title: (retire ? '停用位置' : '解除关联') + ' · ' + u.name,
        content: retire
          ? '<p>此位置将退出必需位置清单。库中的文案和其他引用保持原样。</p>'
          : '<p>此位置将回到待撰写清单。文案库仍保留正文和其他引用。</p>',
        explicit: true,
        submit: retire ? '停用' : '解除关联',
        save() {
          c.change((t) => t.usage({ id: k, entryId: '', archived: retire }), '', false);
          c.filter({}, 'usage');
        }
      });
    }
    Object.assign(h, {
      new: () => editEntry(c, '', { ref: c.s.query.ref }),
      edit: (k) => editEntry(c, k),
      context: (k) => editEntry(c, k, { details: true }),
      copy: (k) => editEntry(c, '', { copy: k, baseId: (c.formal(k) || c.latest(k))?.id }),
      'restore-draft': (k) => {
        const r = c.idx.revisions.get(k);
        editEntry(c, r.entryId, { restore: true, baseId: k });
      },
      'confirm-many': () => {
        const q = c.s.query;
        const rows = c.w.usages.filter(
          (u) =>
            !u.archived &&
            (!q.entry || q.entry === u.entryId) &&
            (!q.text ||
              [u.name, u.condition, c.idx.entries.get(u.entryId)?.title].some((t) => t?.includes(q.text))) &&
            q.todo !== 'missing' &&
            (q.todo !== 'gap' || u.required) &&
            c.formal(u.entryId) &&
            !c.idx.confirmed(u, c.formal(u.entryId))
        );
        G.check(rows.length, '当前范围没有待确认的正式稿');
        const tokens = new Map(rows.map((u) => [u.id, G.seen(c.p, c.formal(u.entryId).id)]));
        dialog({
          title: '确认所选使用位置',
          explicit: true,
          content:
            rows
              .map((u) => {
                const r = c.formal(u.entryId);
                return `<div class="gw-history">${box('uses', u.name + ' · ' + u.condition, u.id)}<p>${stamp(r)}　${esc(r.text)}</p>${G.checkList(c, r)}</div>`;
              })
              .join('') +
            input('by', '本机审阅者署名', c.by, 'required') +
            area('note', '核对意见或接受警告的理由', '', 'rows="2"'),
          submit: '确认所选位置',
          save(data, form) {
            const selected = values(form, 'uses');
            G.check(selected.length, '请勾选已核对的位置');
            c.change(
              (t) => {
                for (const id of selected) {
                  const u = c.idx.usages.get(id);
                  t.confirm(id, c.formal(u.entryId).id, {
                    by: data.by,
                    seen: tokens.get(id),
                    note: data.note
                  });
                }
              },
              '已确认 ' + selected.length + ' 个位置'
            );
            G.ui.store('by', data.by);
          }
        });
      },
      'new-usage': () => editUsage(c),
      'add-position': (k) => editUsage(c, '', k),
      'edit-usage': (k) => editUsage(c, k),
      positions: (k) => {
        c.choose(k);
        c.filter({ entry: k }, 'usage');
      },
      'every-use': () => c.filter({}, 'usage'),
      'select-usage': (k) => {
        const u = c.idx.usages.get(k);
        c.choose(u.entryId, '', u.id);
        c.draw();
        if (c.narrow) c.host.reveal('right');
      },
      unlink: (k) => deactivate(k),
      'retire-use': (k) => deactivate(k, true),
      fill: (k) => editEntry(c, c.idx.usages.get(k).entryId, { usageId: k }),
      fork: (k) => editEntry(c, c.idx.usages.get(k).entryId, { usageId: k, fork: true }),
      archive: (k) => archive(c, k, false),
      remove: (k) => archive(c, k, true),
      unarchive: (k) => c.change((t) => t.entry({ id: k, archived: false }))
    });
  }
  G.views.usage = { render: usageView };
  G.plugins.push({ setup });
  Object.assign(G, { inspector, details, positionList, contextFields, conflict });
})();

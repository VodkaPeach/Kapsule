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
    empty,
    when,
    read,
    store
  } = G.ui;
  const localKey = (owner) => 'grants.' + owner;
  const tasks = (owner) => {
    const rows = read(localKey(owner), []);
    return Array.isArray(rows)
      ? rows.filter((r) => r?.owner === owner && r.id && Array.isArray(r.rights))
      : [];
  };
  const lookupGrant = (owner, key) => tasks(owner).find((r) => r.id === key);
  function verifyGrant(d, opt) {
    if (!d.taskId && !opt.expectedTask) return;
    const stored = lookupGrant(opt.targetProject, d.taskId);
    G.check(
      stored &&
        opt.grant &&
        JSON.stringify(stored) === JSON.stringify(opt.grant) &&
        (!opt.expectedTask || opt.expectedTask === stored.id),
      '本机没有相符的任务授权。请在发出任务的设备和原工程中核对回传'
    );
  }
  const taskInfo = (g) => ({ id: g.id, name: g.name, kind: g.type, time: Date.parse(g.at) });
  // The journal can show a past request. Only the live, project-local grant admits a return.
  function taskRecords(owner, history) {
    const live = new Map(tasks(owner).map((g) => [g.id, g]));
    const rows = [];
    for (const item of history) {
      if (item.area !== 'writing' || !item.kind) continue;
      const grant = live.get(item.id);
      const status = !grant && ['open', 'review'].includes(item.status) ? 'cancelled' : item.status;
      rows.push([{ ...item, status }, grant]);
      live.delete(item.id);
    }
    for (const grant of live.values()) rows.push([taskInfo(grant), grant]);
    return rows;
  }
  function stopGrant(owner, key) {
    const remaining = key && tasks(owner).filter((g) => g.id !== key);
    G.check(store(localKey(owner), remaining?.length ? remaining : null), '未能停止接收，请检查本机存储');
  }
  function receive(c, key) {
    const grant = lookupGrant(c.host.project(), key);
    G.check(grant, '本机授权已撤回，请重新发出任务');
    if (grant.type === 'scan') {
      c.s.deliveryTab = 'findings';
      c.go('delivery');
      return G.verifyTools.scanFile(c, key);
    }
    window.WorkspaceIO.openImport({ expectedTask: key });
  }
  function receipt(ctx) {
    const { grant } = ctx.opt;
    const idx = G.index(ctx.result.writing),
      changed = [],
      accepted = new Set();
    for (const v of ctx.rows) {
      if (!v.selected) continue;
      const target = idx.revisions.get(v.targetId);
      const name = title(idx.entries.get(v.entryId), idx);
      accepted.add(v.right);
      changed.push({
        k: target ? 'revisions' : 'entries',
        id: target?.id || v.entryId,
        title: target ? name + ' · ' + stamp(target) : name,
        action: v.kind === 'feedback' ? '审校建议' : target?.baseId ? '改稿' : '新稿'
      });
    }
    const partial = ctx.counts.未接收 > 0 || accepted.size < grant.rights.length;
    return K.taskJournal.finish(grant.owner, 'writing', grant.id, changed, partial);
  }
  function remember(grant, raw) {
    const key = localKey(grant.owner),
      entries = tasks(grant.owner);
    G.check(
      store(key, [grant, ...entries.filter((r) => r.id !== grant.id)]),
      '任务授权未保存，请腾出本机存储空间再试'
    );
    return K.taskJournal.write(grant.owner, 'writing', grant.id, taskInfo(grant), {
      text: raw,
      guard: grant
    });
  }
  function preview(c, request, editor) {
    const { grant, packet } = G.prepare(c.p, c.host.project(), request);
    taskPacket(c, packet, grant, editor);
  }
  function taskPacket(c, packet, grant, editor) {
    const raw = JSON.stringify(packet, null, 2);
    dialog({
      title: '核对外发资料 · ' + grant.name,
      close(result) {
        if (editor) {
          editor.inert = false;
          if (result === 'saved') editor.close('saved');
        }
      },
      wide: true,
      content:
        `<p>共 ${grant.paths?.length ?? grant.rights.length} 个目标。以下是复制或下载时的完整内容。工作台不会自动发送给 AI。</p>` +
        area('packet', '任务文件', raw, 'rows="14" readonly spellcheck="false"'),
      other: btn('copy-request', '复制任务'),
      submit: '下载任务 JSON',
      cancel: '返回',
      explicit: true,
      setup(form, el, fail) {
        if (editor) editor.inert = true;
        const field = form.elements.packet;
        field.oncopy = (ev) => {
          try {
            remember(grant, raw);
          } catch (e) {
            ev.preventDefault();
            fail(e);
          }
        };
        form.querySelector('[data-gw=copy-request]').onclick = async () => {
          try {
            const saved = remember(grant, raw);
            try {
              await Promise.all([navigator.clipboard.writeText(raw), saved]);
              el.close('saved');
              c.toast('已复制任务并在本机登记范围');
            } catch {
              field.focus();
              field.select();
              fail(Error('已选中任务内容，请手动复制'));
            }
          } catch (e) {
            fail(e);
          }
        };
      },
      async save() {
        await remember(grant, raw);
        c.host.download(grant.name + '-文案任务.json', raw, 'application/json');
        c.toast('已记录本机授权，回传请在当前工程导入');
      }
    });
  }
  function taskForm(c, type = 'rewrite', revisions) {
    const { s, w, idx } = c;
    const chosen = c.selected.size ? [...c.selected] : s.id ? [s.id] : [];
    const selected =
      c.s.view === 'review' && c.reviewSet.selected.size
        ? [...c.reviewSet.selected].map((k) => idx.revisions.get(k))
        : null;
    const rows = (
      revisions ||
      selected ||
      (s.view === 'review' && c.r ? [c.r] : chosen.map((k) => c.latest(k)))
    ).filter(Boolean);
    const blanks = w.usages.filter((u) => !u.archived && (!u.entryId || !idx.newest(u.entryId)));
    const scope = rows.length ? 'review' : chosen.length ? 'chosen' : blanks.length ? 'missing' : 'filtered';
    const choices = [
      ['review', '指定稿件 · ' + rows.length],
      ['chosen', '选中条目 · ' + chosen.length],
      ['filtered', '文案表当前筛选 · ' + G.entries(c).length],
      ['missing', '待撰写位置 · ' + blanks.length]
    ];
    let refs = [];
    const languageOptions = G.taskLanguages?.(c) || [];
    const screens = Object.entries(G.taskTypes).filter(
      ([id]) => id !== 'translate' || languageOptions.length
    );
    const rightHint = rows
      .slice(0, 10)
      .map((r) => title(idx.entries.get(r.entryId), idx) + ' ' + stamp(r))
      .join('、');
    dialog({
      title: '准备 AI 任务',
      wide: true,
      content:
        grid(
          input('name', '任务名称', '', 'required maxlength="180"'),
          select('type', '任务', screens, type),
          select('scope', '可改范围', choices, scope),
          languageOptions.length ? select('lang', '译入语言', languageOptions, c.lang) : '',
          area('goal', '目标和要求', '', 'rows="3" placeholder="例如减少形容词，保持设备说明书的语气"'),
          box('allowText', '审校同时允许另提改稿'),
          box('includeContext', '附带条目的上下文与禁止表达', '1', true)
        ) +
        (rightHint ? `<p>指定稿件　${esc(rightHint)}${rows.length > 10 ? ' 等' : ''}</p>` : '') +
        (blanks.length
          ? `<details><summary>选择待撰写位置</summary><div class="gw-options">${blanks.map((u) => box('usages', u.name, u.id, !s.usage || u.id === s.usage)).join('')}</div></details>`
          : '') +
        '<div data-rule-options></div>' +
        '<p>授权只留在此设备的当前工程。先核对外发资料，再复制或下载。</p>',
      submit: '预览实际内容',
      other: btn('grants', '已发任务'),
      setup(form, el) {
        form.querySelector('[data-gw=grants]').onclick = () => {
          el.close();
          history(c);
        };
        const kind = form.elements.type,
          grant = form.elements.allowText,
          name = form.elements.namedItem('name');
        let suggested = '';
        function sync() {
          grant.disabled = kind.value !== 'inspect';
          if (grant.disabled) grant.checked = false;
          const scope = form.elements.scope.value;
          if (name.value === suggested) {
            const target =
              scope === 'review' && rightHint
                ? rightHint.slice(0, 36)
                : form.elements.scope.selectedOptions[0].text;
            suggested = G.taskTypes[kind.value] + ' · ' + target;
            name.value = suggested;
          }
          const current =
            scope === 'review'
              ? rows
              : scope === 'missing'
                ? []
                : (scope === 'filtered' ? G.entries(c).map((e) => e.id) : chosen)
                    .map((k) => c.idx.newest(k, c.lang, c.s.variant))
                    .filter(Boolean);
          refs = G.referenceOptions?.(c, current, kind.value, form.elements.lang?.value) || [];
          const restricted = refs.some((v) => v.restricted);
          form.querySelector('[data-rule-options]').innerHTML =
            (kind.value === 'inspect'
              ? '<fieldset><legend>审校方向 · 留空做综合审校</legend><div class="gw-options">' +
                Object.entries(G.topics)
                  .map(([k, n]) => box('topics', n, k, c.s.checkTopic === k))
                  .join('') +
                '</div></fieldset>'
              : '') +
            (refs.length
              ? `<fieldset><legend>只读参考资料</legend><div class="gw-options">${refs.map((r, i) => box('refs', r.name, i, r.selected, r.restricted ? 'data-reading-secret' : '')).join('')}</div>${restricted ? box('allowSecrets', '授权本次审校读取勾选的内部真相') : ' '}</fieldset>`
              : '');
        }
        form.elements.scope.onchange = sync;
        if (form.elements.lang) form.elements.lang.onchange = sync;
        kind.onchange = sync;
        sync();
      },
      save(data, form) {
        const reference = values(form, 'refs').map((i) => refs[+i]);
        const request = {
          ...data,
          includeContext: !!data.includeContext,
          allowSecrets: !!data.allowSecrets,
          topics: values(form, 'topics'),
          sourceLang: data.type === 'translate' ? c.w.language : c.lang,
          variant: c.s.variant,
          allowText: !!data.allowText,
          references: reference.map((v) => v.value),
          referenceNames: reference.map((v) => v.name)
        };
        if (data.scope === 'review') request.revisions = rows.map((r) => r.id);
        if (data.scope === 'missing') request.usages = values(form, 'usages');
        if (data.scope === 'filtered')
          request.entries = G.entries(c)
            .filter((e) => !e.archived)
            .map((e) => e.id);
        if (data.scope === 'chosen') request.entries = chosen;
        preview(c, request, form.closest('dialog'));
        return false;
      }
    });
  }
  function history(c) {
    const owner = c.host.project(),
      list = tasks(owner);
    dialog({
      title: '本机已发任务',
      content:
        list
          .map(
            (
              q
            ) => `<article class="gw-history"><h3>${esc(q.name)}</h3><p>${esc(when(q.at))} · ${q.paths?.length ?? q.rights.length} 项 · ${esc(q.goal)}</p>
      ${actions(btn('reply', '核对回传', q.id, 'gw-primary'), btn('revoke', '停止接收', q.id))}</article>`
          )
          .join('') || empty('本机没有已发任务', '从「AI 任务」预览并复制或下载后建立授权。'),
      submit: '',
      cancel: '关闭',
      setup(form, el, fail) {
        form.onclick = (ev) => {
          const { gw, key } = ev.target.closest('button')?.dataset || {};
          if (gw === 'reply') {
            if (!lookupGrant(owner, key)) return fail(Error('本机授权已撤回，请重新发出任务'));
            el.close();
            receive(c, key);
          }
          if (gw === 'revoke' && confirm('停止接收这项任务的回传？已接收的稿件和审核记录会保留。')) {
            try {
              stopGrant(owner, key);
            } catch (e) {
              return fail(e);
            }
            K.taskJournal.write(owner, 'writing', key, { status: 'cancelled' });
            el.close();
            history(c);
          }
        };
      }
    });
  }
  function taskSummary(d, opt, ctx) {
    if (!opt.grant) return '';
    const rights = opt.grant.rights;
    const returned = new Set(ctx.rows.filter((v) => v.right).map((v) => v.right));
    return `<p>本机任务 · ${esc(opt.grant.name)}　授权 ${rights.length} 项 · 本次可接收 ${returned.size} 项。${returned.size < rights.length ? '未回传的需求保留。' : ''}</p>`;
  }
  function notes(c, r) {
    const list = c.w.batches.flatMap((b) =>
      (b.feedback || []).filter((n) => n.entryId === r.entryId && n.revisionId === r.id)
    );
    return list.length
      ? `<div class="gw-feedback"><h3>审校建议 · ${stamp(r)}</h3>${list
          .map(
            (n) => `<div><strong>${esc(n.message)}</strong>
      ${n.quote ? `<p>原文「${esc(n.quote)}」</p>` : ''}
      ${n.basis ? `<p>依据　${esc(n.basis)}</p>` : ''}
      ${n.suggestion ? `<p>建议　${esc(n.suggestion)}</p>` : ''}
      ${n.confidence ? `<small>可信程度　${esc(n.confidence)}</small>` : ''}</div>`
          )
          .join('')}</div>`
      : '';
  }
  G.plugins.push({
    beforeReview: notes,
    setup(c) {
      c.prepareTask = (type, revisions) => taskForm(c, type, revisions);
      G.openTask = () => taskForm(c, c.s.view === 'usage' ? 'draft' : 'rewrite');
      G.receiveTask = (key) => receive(c, key);
      Object.assign(c.handlers, {
        'inspect-task': () => taskForm(c, 'inspect', G.inspectionRows(c)),
        'ai-task': G.openTask,
        'ai-history': () => history(c)
      });
    },
    sidebar: () =>
      `<div class="gw-section"><h3>AI 协作</h3>${actions(btn('ai-task', 'AI 任务'), btn('ai-history', '已发任务'))}</div>`
  });
  Object.assign(G, {
    lookupGrant,
    verifyGrant,
    taskSummary,
    taskPacket,
    taskRecords,
    stopGrant,
    receipt,
    taskInfo
  });
})();

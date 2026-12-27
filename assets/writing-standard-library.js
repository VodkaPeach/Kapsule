'use strict';
(() => {
  const G = window.GW;
  const {
    btn,
    esc,
    box,
    badge,
    title,
    actions,
    tabs,
    dialog,
    empty,
    input,
    area,
    select,
    values,
    stamp,
    when,
    grid
  } = G.ui;
  const kind = (v) => G.standardKinds[v.kind];
  const byName = (c, id) => c.idx.standards.get(id)?.name || '未找到规范';
  const rule = (c) => c.idx.standards.get(c.s.ruleId);
  const state = (v) => (!v.enabled ? '已停用' : G.standardStates[v.status]);
  const selected = (c) => new Set(c.ruleRevisionIds || []);
  const paragraph = (name, value) =>
    value ? `<div class="gw-definition"><small>${esc(name)}</small><p>${esc(value)}</p></div>` : '';
  const buttons = (v) =>
    actions(
      btn('edit-standard', '修订', v.id),
      btn('pin-rule', '固定到写作', v.id),
      btn('rule-history', '修订历史', v.id)
    );
  function showRule(c, v, privateData = true) {
    const labels = {
      full: '全称',
      short: '缩写',
      aliases: '允许别名',
      historic: '历史名称',
      identity: '身份',
      experience: '经历',
      traits: '性格与习惯',
      culture: '文化背景',
      address: '称呼',
      phrases: '推荐或常用表达',
      avoid: '不推荐',
      banned: '禁用',
      before: '原稿',
      after: '定稿',
      lesson: '修改理由',
      example: '写作范例',
      contradicts: '与事实冲突的说法',
      clues: '揭露关键词'
    };
    const publicRows = v.disclosure.map((a) =>
      paragraph(
        [a.stage, a.scene, a.condition, a.reveal ? '允许揭露' : '限定披露'].filter(Boolean).join(' · '),
        a.public || '未填写公开内容'
      )
    );
    const secretRows = v.knowledge.map((a) =>
      paragraph(
        [a.stage, a.speaker, a.knows ? '知情' : '不知情'].filter(Boolean).join(' · '),
        a.belief || '没有记录信念'
      )
    );
    const used = [v.category, v.speaker, v.audience, v.stage, v.scene, v.emotion, v.language]
      .filter(Boolean)
      .join(' · ');
    return `<article class="gw-rule-text"><small>${esc(kind(v))}　${esc(state(v))}${v.number ? '　R' + v.number : ''}</small><h3>${esc(v.name)}</h3>
   ${paragraph('适用范围', used || '工程通用')}${paragraph('主题', v.subject)}${paragraph('内容', v.meaning)}
   ${Object.entries(labels)
     .map(([k, n]) => paragraph(n, Array.isArray(v[k]) ? v[k].join('、') : v[k]))
     .join('')}
   ${v.hard ? badge('硬性约束', 'warn') : ''}${v.limit ? badge('最多 ' + v.limit + ' 字') : ''}
   ${publicRows.join('')}${privateData ? paragraph('内部真相', v.secret) + secretRows.join('') + paragraph('私人备注', v.notes) : ''}
   ${paragraph('关联资料', v.related.map((k) => byName(c, k)).join('、'))}
   ${paragraph('关联关卡', v.levels.map((k) => c.p.levelDesign.levels.find((a) => a.id === k)?.name || '关卡已失效').join('、'))}
   ${paragraph('关联胶囊', v.capsules.map((k) => c.p.items.find((a) => a.id === k)?.title || '胶囊已失效').join('、'))}
   ${v.representative
     .map((k) => {
       const r = c.idx.revisions.get(k);
       return paragraph(
         r && c.idx.status(r) === 'approved' ? '已批准范例' : '未核验或不再适用',
         r?.text || '未找到原稿'
       );
     })
     .join('')}</article>`;
  }
  function sidebar(c) {
    const { s, w } = c;
    const item = (k, n, count) =>
      `<button type="button" class="gw-item" data-gw="rule-group" data-key="${k}" aria-pressed="${(s.ruleGroup || '') === k}"><span>${esc(n)}</span><small>${count}</small></button>`;
    return `<div class="gw-section"><h3>工程规范库</h3>${item('', '全部资料', w.standards.length)}${Object.entries(
      G.standardKinds
    )
      .map(([k, n]) => item(k, n, w.standards.filter((v) => v.kind === k).length))
      .join(
        ''
      )}</div><div class="gw-section"><h3>写作参考</h3>${btn('references', '已固定 ' + (s.pins || []).length + ' 份')}</div>`;
  }
  function inspector(c) {
    const v = rule(c);
    if (!v) return empty('规范详情', '选一份资料，查看要求与适用语境。');
    const waived = c.w.waivers.filter((x) => x.ruleId === v.id && x.stamp === v.stamp);
    return `<div class="gw-section">${buttons(v)}${showRule(c, v)}
   ${actions(btn('rule-tab', '查看影响', 'impact'), btn('waiver', '条目例外', v.id))}
   ${waived.map((a) => paragraph((a.revoke ? '取消例外' : '授权例外') + ' · ' + a.by, (c.idx.entries.get(a.entryId)?.title || a.entryId) + ' · ' + a.note)).join('')}
  </div>`;
  }
  function catalog(c) {
    const s = c.s,
      q = s.ruleQuery?.toLocaleLowerCase();
    const rows = c.w.standards.filter(
      (v) =>
        (!s.ruleGroup || s.ruleGroup === v.kind) &&
        (!q ||
          [v.name, v.meaning, v.subject, v.speaker, ...G.termWords(v)]
            .join(' ')
            .toLocaleLowerCase()
            .includes(q))
    );
    if (!rows.some((v) => v.id === s.ruleId)) s.ruleId = rows[0]?.id || '';
    const items = G.page(c, rows);
    return {
      extra: `<div class="gw-bar">${input('ruleQuery', '查找规范', s.ruleQuery || '', 'type="search" placeholder="名称、别名、设定或表达者"')}${btn('find-standard', '查找')}${btn('clear-standard', '清除')}</div>`,
      body: rows.length
        ? `<div class="gw-rule-list">${items.map((v) => `<button type="button" data-gw="standard" data-key="${esc(v.id)}" aria-current="${s.ruleId === v.id}"><span><b>${esc(v.name)}</b>${v.hard ? badge('硬性', 'warn') : ''}<small>${esc(kind(v))} · R${v.number} · ${esc(state(v))}</small></span><span>${esc((v.meaning || v.identity || v.after || v.example || v.banned.join('、') || '暂无说明').slice(0, 170))}</span></button>`).join('')}</div>`
        : empty(
            q ? '未找到相关资料' : '此处还没有规范',
            q ? '可以改用别名或关键词查找。' : '在需要时建立术语、写作风格、角色和剧情设定。',
            btn('new-standard', '新建规范')
          ),
      bottom: G.pager(c, rows),
      foot: rows.length + ' 份资料'
    };
  }
  function impacts(c) {
    const v = rule(c);
    if (!v)
      return {
        body: empty(
          '先选择需要复核的规范',
          '在规范库选择术语或设定。',
          btn('rule-tab', '打开规范库', 'library')
        )
      };
    const rows = G.impact(c.p, v);
    const current = c.s.ruleImpact || 'all',
      list = rows.filter(
        (a) =>
          current === 'all' ||
          (current === 'direct' ? a.direct : current === 'possible' ? !a.direct : !a.reviewed)
      );
    const ids = selected(c);
    return {
      extra: `<div class="gw-bar">${tabs('impact-filter', { all: '全部 ' + rows.length, direct: '明确关联', possible: '可能影响', pending: '尚未复核' }, current)}${v.kind === 'term' ? btn('term-edit', '批量改稿 ' + ids.size) : ''}</div>`,
      body: `<section class="gw-collection"><h2>${esc(v.name)} · R${v.number}</h2>${
        list.length
          ? box(
              'impact-all',
              '选择本页',
              '1',
              G.page(c, list).every((a) => ids.has(a.revisionId))
            )
          : '<p>没有需要复核的文案。</p>'
      }
    ${G.page(c, list)
      .map(
        (
          a
        ) => `<article class="gw-history">${box('impact-row', title(c.idx.entries.get(a.entryId), c.idx) + ' · ' + stamp(c.idx.revisions.get(a.revisionId)), a.revisionId, ids.has(a.revisionId))}${badge(a.direct ? '明确关联' : '可能影响')} ${badge(a.formal ? '正式稿' : '工作稿')} ${a.reviewed ? badge('已按本版审阅') : ''}
      <p class="gw-prose">${esc(a.text)}</p>${actions(btn('check-revision', '查看原稿', a.revisionId), btn('keep-wording', '保留原文', a.revisionId), btn('waiver', '授权例外', v.id, '', `data-entry="${esc(a.entryId)}"`))}</article>`
      )
      .join('')}</section>`,
      bottom: G.pager(c, list),
      foot: list.length + ' 份文案 · 已选 ' + ids.size + ' 份'
    };
  }
  function offers(c) {
    const rows = c.w.standardOffers.filter((o) => o.state === 'pending');
    return {
      body: rows.length
        ? `<div class="gw-collection">${G.page(c, rows)
            .map(
              (o) =>
                `<article class="gw-history">${showRule(c, o.value)}<small>${esc(o.source || '外部建议')} · ${when(o.at)}</small>${actions(btn('adopt', '核对后采用', o.id, 'gw-primary'), btn('ignore-rule', '忽略', o.id))}</article>`
            )
            .join('')}</div>`
        : empty('没有待核对的规范建议', '从文案 JSON 接收的建议，会留在这里等待你单独决定。'),
      bottom: G.pager(c, rows),
      foot: rows.length + ' 项待核对'
    };
  }
  function render(c) {
    const tab = c.s.ruleTab || 'library';
    const detail =
      { library: catalog, impact: impacts, inspection: G.inspectView, offers }[tab]?.(c) || catalog(c);
    const awaiting = c.w.standardOffers.filter((v) => v.state === 'pending').length;
    return {
      ...detail,
      toolbar:
        `<div class="gw-heading">${btn('aside', '分类', 'left', 'gw-mobile')}<h2>写作规范</h2><span class="gw-spacer"></span>${btn('new-standard', '＋ 新建规范', '', 'gw-primary')}</div><div class="gw-bar">${tabs('rule-tab', { library: '规范库', impact: '复核清单', inspection: '专项审校', offers: '外部建议' + (awaiting ? ' ' + awaiting : '') }, tab)}</div>` +
        (detail.extra || '')
    };
  }

  function reasonDialog(c, name, detail, change, { action = '记录', extra = '' } = {}) {
    dialog({
      title: name,
      content:
        detail +
        extra +
        input('by', '署名', c.by, 'required') +
        area('note', '原因', '', 'required rows="2"'),
      submit: action,
      explicit: true,
      save(d) {
        c.change((t) => change(t, d), '已记录');
      }
    });
  }
  function editTerms(c) {
    const ids = [...selected(c)],
      v = rule(c);
    G.check(ids.length && v?.kind === 'term', '请先勾选需要修改的稿件');
    const choices = G.strings([...v.historic, ...v.avoid, ...v.banned, ...v.aliases]).filter(
      (x) => x !== v.name
    );
    const mark = ids.map((k) => c.idx.revisions.get(k));
    dialog({
      title: '批量生成术语改稿',
      wide: true,
      content:
        grid(
          input('from', '旧称', choices[0] || '', 'required list="gw-old-terms"') +
            `<datalist id="gw-old-terms">${G.ui.options(choices)}</datalist>`,
          input('to', '改为', v.name, 'readonly'),
          input('by', '改稿人', c.by, 'required')
        ) + '<p>只生成待审稿，原批准版继续使用。</p><div data-term-changes></div>',
      submit: '生成待审稿',
      explicit: true,
      setup(form) {
        const show = () => {
          const from = form.elements.from.value,
            items = mark.filter((r) => r && G.replaceWording(r.text, from, v.name) !== r.text);
          form.querySelector('[data-term-changes]').innerHTML =
            `<h3>可替换 ${items.length} 份，略过 ${ids.length - items.length} 份</h3>` +
            items
              .slice(0, 80)
              .map(
                (r) =>
                  `<p class="gw-prose">${esc(r.text)} → ${esc(G.replaceWording(r.text, from, v.name))}</p>`
              )
              .join('');
        };
        form.elements.from.oninput = show;
        show();
      },
      save(data) {
        const keys = mark
          .filter((r) => r && G.replaceWording(r.text, data.from, v.name) !== r.text)
          .map((r) => r.id);
        G.check(keys.length, '没有匹配的稿件');
        c.change((t) => G.applyTerms(t, v.id, keys, data), '已生成 ' + keys.length + ' 份待审稿', false);
        c.ruleRevisionIds = [];
        c.draw();
      }
    });
  }
  function chooseOffer(c, k, reject) {
    const row = c.idx.standardOffers.get(k),
      old = c.idx.standards.get(row.value.id);
    reasonDialog(
      c,
      reject ? '忽略规范建议' : '核对规范建议',
      (old ? '<h3>本地版本</h3>' + showRule(c, old) : '') + '<h3>收到的建议</h3>' + showRule(c, row.value),
      (t, d) => G.adopt(t, k, { by: d.by, reason: d.note, reject }),
      { action: reject ? '忽略' : '采用为新版本' }
    );
  }
  function history(c, k) {
    const rows = c.w.editions.filter((a) => a.ruleId === k).reverse();
    dialog({
      title: byName(c, k) + ' · 修订历史',
      content: rows
        .map(
          (a) =>
            `<details class="gw-history"><summary>R${a.number} · ${esc(a.by)} · ${when(a.at)}</summary><p>${esc(a.reason)}</p>${showRule(c, a.value)}</details>`
        )
        .join(''),
      cancel: '关闭',
      submit: ''
    });
  }
  function setup(c) {
    c.views.standards = '写作规范';
    function set(key, tab = 'library') {
      c.s.ruleId = key;
      c.s.ruleTab = tab;
      c.s.page = 0;
      c.ruleRevisionIds = [];
      c.draw();
    }
    const { s } = c;
    Object.assign(c.handlers, {
      standard: (k) => {
        set(k);
        if (c.narrow) c.host.reveal('right');
      },
      'rule-group': (group) => {
        s.ruleGroup = group;
        s.ruleQuery = '';
        set('');
        c.host.dismiss();
      },
      'rule-tab': (tab) => {
        set(s.ruleId, tab);
        c.host.dismiss();
      },
      'find-standard': () => {
        s.ruleQuery = c.actions.querySelector('[name=ruleQuery]').value;
        set('');
      },
      'clear-standard': () => {
        s.ruleQuery = '';
        set('');
      },
      'rule-history': (k) => history(c, k),
      'term-edit': () => editTerms(c),
      'impact-filter': (k) => {
        s.ruleImpact = k;
        set(s.ruleId, 'impact');
      },
      'keep-wording': (k) =>
        reasonDialog(c, '保留原文', paragraph(rule(c).name, c.idx.revisions.get(k).text), (t, d) =>
          G.keepWording(t, s.ruleId, k, d)
        ),
      adopt: (k) => chooseOffer(c, k, false),
      'ignore-rule': (k) => chooseOffer(c, k, true),
      'check-revision': (k) => {
        const r = c.idx.revisions.get(k);
        c.go('review', r.entryId, k);
      },
      waiver: (k, ev, el) => {
        const a = c.idx.standards.get(k);
        const entries = c.w.entries.filter((e) => !e.archived).map((e) => [e.id, title(e, c.idx)]);
        G.check(entries.length, '请先建立文案条目');
        reasonDialog(
          c,
          '授权条目例外',
          paragraph(a.name + ' · R' + a.number, '只适用于指定条目和本版规范。规范修订后需重新核对。'),
          (t, d) => G.waive(t, k, d.entryId, { ...d, revoke: !!d.revoke }),
          {
            action: '记录决定',
            extra:
              select(
                'entryId',
                '仅此条目',
                [['', '请选择'], ...entries],
                el?.dataset.entry || s.id,
                'required'
              ) + box('revoke', '取消该条目此前获得的例外')
          }
        );
      }
    });
    c.actions.addEventListener('keydown', (e) => {
      if (e.target.name === 'ruleQuery' && e.key === 'Enter' && !e.isComposing) c.dispatch('find-standard');
    });
    c.stage.addEventListener('change', (e) => {
      if (!['impact-row', 'impact-all'].includes(e.target.name)) return;
      const ids = selected(c);
      for (const x of e.target.name === 'impact-all'
        ? c.stage.querySelectorAll('[name=impact-row]')
        : [e.target])
        if (e.target.checked) ids.add(x.value);
        else ids.delete(x.value);
      c.ruleRevisionIds = [...ids];
      c.draw();
    });
  }
  G.views.standards = { render, inspector, sidebar };
  G.plugins.push({
    setup,
    reset(c) {
      c.ruleRevisionIds = [];
    }
  });
  Object.assign(G, { showRule, reasonDialog });
})();

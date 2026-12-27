'use strict';
(() => {
  const G = window.GW;
  const {
    esc,
    btn,
    select,
    input,
    area,
    actions,
    box,
    grid,
    options,
    dialog,
    stamp,
    status,
    title,
    empty,
    badge,
    buffer
  } = G.ui;
  const states = {
    all: '全部进度',
    missing: '未翻译',
    pending: '待审核',
    stale: '原文已更新',
    issues: '存在问题',
    approved: '已批准',
    gaps: '交付缺口'
  };
  const name = G.languageName;
  const source = (c, id, variant = c.s.variant) =>
    c.idx.formal(id, c.w.language, variant) || G.working(c.idx, id, c.w.language, variant);
  const translation = (c, id, lang = c.lang, variant = c.s.variant) => G.working(c.idx, id, lang, variant);
  function localRows(c) {
    const rows = [],
      s = c.s,
      idx = c.idx,
      lang = c.lang,
      q = s.localFilter || {};
    for (const e of c.w.entries) {
      if (e.archived) continue;
      const id = e.id,
        main = source(c, id),
        tr = translation(c, id);
      if (s.variant !== 'default' && !main && !tr) continue;
      if (
        (q.speaker && e.speaker !== q.speaker) ||
        (q.folder && e.folder !== q.folder) ||
        (q.batch && tr?.batchId !== q.batch && main?.batchId !== q.batch)
      )
        continue;
      const ctx = G.contextOf(idx, id);
      const positions = idx.positions(id);
      if (
        q.scene &&
        ![ctx.scene, ctx.stage, ...positions.flatMap((u) => [u.name, u.condition])].some((x) =>
          x.includes(q.scene)
        )
      )
        continue;
      if (
        q.text &&
        ![e.title, tr?.text, main?.text].some((x) =>
          x?.toLocaleLowerCase().includes(q.text.toLocaleLowerCase())
        )
      )
        continue;
      const state = G.translationState(c.p, tr, idx);
      const needs = positions.filter((u) => {
        const dest = idx.destinations.get(u.id);
        return (
          u.required &&
          (dest?.variant || 'default') === s.variant &&
          G.supportsLanguage(c.w, lang, dest?.media || '界面', idx)
        );
      });
      const official = idx.formal(id, lang, s.variant);
      const gaps = needs.filter((u) => G.gap(c.p, u, idx, lang, s.variant));
      const issues = tr ? G.issues(c.p, tr, idx).filter((a) => a.level !== 'info') : [];
      rows.push({
        e,
        id,
        main,
        tr,
        state,
        official,
        issues,
        gaps,
        flags: {
          all: true,
          missing: !tr || !tr.text.trim(),
          pending: tr && ['draft', 'pending', 'returned'].includes(idx.status(tr)),
          stale: !!state?.stale || !!G.translationState(c.p, official, idx)?.stale,
          issues: !!issues.length,
          approved: !!official,
          gaps: !!gaps.length
        }
      });
    }
    return rows;
  }
  function filter(c) {
    const cur = c.s.localFilter || {},
      all = c.w.entries;
    const choices = (key) => [['', '全部'], ...G.strings(all.map((e) => e[key]).filter(Boolean))];
    dialog({
      title: '筛选译文',
      content: grid(
        input('text', '搜索标题、原文或译文', cur.text),
        input('scene', '场景、章节或位置', cur.scene),
        select('speaker', '表达者', choices('speaker'), cur.speaker),
        select('folder', '目录', choices('folder'), cur.folder),
        select('batch', '批次', [['', '全部'], ...c.w.batches.map((v) => [v.id, v.name])], cur.batch)
      ),
      submit: '查看',
      save(v) {
        c.s.localFilter = v;
        c.s.page = 0;
        c.draw();
      }
    });
  }
  function text(c, r, lang) {
    if (!r) return '<span class="gw-dim">尚未填写</span>';
    const dir = G.languageStyle(c.w, lang, c.idx).dir;
    return `<p class="gw-body" lang="${esc(lang)}" dir="${dir}">${esc(r.text)}</p>`;
  }
  function render(c) {
    const { s, w, idx } = c;
    const langs = G.translationLanguages(c);
    if (!langs.some((a) => a.id === c.lang)) s.language = langs[0].id;
    if (!s.localShow) s.localShow = 'all';
    const rows = localRows(c),
      list = rows.filter((v) => v.flags[s.localShow]);
    const visible = G.page(c, list);
    const current = visible.find((a) => a.id === s.id) || visible[0];
    if (current) c.choose(current.id, current.tr?.id);
    else c.choose('');
    c.translationRows = list;
    const picked = c.localPick;
    const active = list.filter((v) => picked.has(v.id));
    const count = (k) => rows.filter((v) => v.flags[k]).length;
    const variants = new Map([['default', '标准版'], ...w.variants.map((v) => [v.key, v.name])]);
    if (!variants.has(s.variant)) variants.set(s.variant, s.variant);
    const filtered = Object.values(s.localFilter || {}).some(Boolean);
    const toolbar = `<div class="gw-heading">${btn('aside', '语言', 'left', 'gw-mobile')}<h2>本地化</h2><span class="gw-spacer"></span>${btn('translate-task', 'AI 翻译' + (active.length ? ' ' + active.length : ''))}${btn('review-translations', '审核译文', '', 'gw-primary')}</div>
  <div class="gw-bar"><select name="localLanguage" aria-label="译入语言">${options(
    langs.map((a) => [a.id, a.name]),
    c.lang
  )}</select>
   ${variants.size > 1 ? `<select name="localVariant" aria-label="表达版本">${options([...variants], s.variant)}</select>` : ''}
   <select name="localShow" aria-label="翻译进度">${options(
     Object.entries(states).map(([k, label]) => [k, label + ' ' + count(k)]),
     s.localShow
   )}</select>
   ${btn('translation-filter', '筛选')}${filtered ? btn('locale-clear', '清除条件') : ''}
   <span class="gw-spacer"></span>${btn('language-settings', '管理语言')}</div>`;
    const body = !list.length
      ? empty(
          '当前范围没有文案',
          rows.length ? '试试其他翻译进度。' : '先在文案表中写下原文，也可以清除筛选条件。',
          actions(btn('locale-clear', '全部进度'), btn('home', '文案表'))
        )
      : `<div class="gw-locale-head">${box('localPage', name(c, w.language), '1', !!visible.length && visible.every((v) => picked.has(v.id)))}<span>${esc(name(c, c.lang))}</span></div>` +
        visible
          .map(
            (a) => `<article class="gw-local-line" aria-current="${a.id === c.s.id}">
   <div>${box('localPick', title(a.e, idx), a.id, picked.has(a.id))}${text(c, a.main, w.language)}
   <small>${esc([stamp(a.main), a.e.speaker, a.e.folder].filter(Boolean).join(' · '))}</small></div>
   <div>${actions(btn('local-row', a.tr ? stamp(a.tr) + ' · ' + status(idx, a.tr) : '未翻译', a.id, 'gw-row-link'), a.state?.stale ? badge(a.state.label, 'gw-warn') : a.issues.length ? badge(a.issues.length + ' 处问题', 'gw-warn') : '')}
   ${text(c, a.tr, c.lang)}${actions(btn('local-edit', a.tr ? '并排编辑' : '写译文', a.id), a.tr ? btn('review', '审阅', a.tr.id) : '', btn('locale-preview', '预览', a.id), a.gaps.length ? badge('缺口 ' + a.gaps.length, 'gw-warn') : '')}</div></article>`
          )
          .join('') +
        G.pager(c, list);
    return {
      toolbar,
      body,
      foot:
        '共 ' +
        rows.length +
        ' 条 · 已批 ' +
        count('approved') +
        ' · 待审 ' +
        count('pending') +
        ' · 缺口 ' +
        rows.reduce((n, r) => n + r.gaps.length, 0)
    };
  }
  function comparison(c, r) {
    const state = G.translationState(c.p, r, c.idx);
    if (!state) return '';
    const { source, basis, review } = state;
    const before = c.idx.revisions.get(r.translationOf);
    return `<div class="gw-section"><h3>原文对照　${esc(state.label)}</h3>
   ${basis && state.stale ? `<small>译自 ${stamp(basis)} · 当前 ${stamp(source)}</small><p class="gw-body">${G.diff(basis.text, source?.text)}</p>` : ''}
   ${source ? `<small>${stamp(source)} · ${status(c.idx, source)}</small>${text(c, source, source.lang)}` : '<p>请先补齐同一表达版本的原文。</p>'}
   ${state.stale && source ? btn('carry', basis ? '确认沿用' : '核对翻译基准', r.id) : ''}
   ${review ? `<p>最初依据 ${stamp(before) || '未指定'} · 沿用至 ${stamp(basis)}<br>${esc(review.by)} · ${esc(review.note)}</p>` : ''}</div>`;
  }
  function sidebar(c) {
    return `<div class="gw-section"><h3>译入语言</h3>${G.translationLanguages(c)
      .map((a) => btn('set-translation', a.name, a.id, 'gw-location', `aria-pressed="${a.id === c.lang}"`))
      .join('')}</div>
   <div class="gw-section"><h3>对照与审核</h3>${Object.entries(states)
     .map(([k, label]) =>
       btn('local-status', label, k, 'gw-location', `aria-pressed="${c.s.localShow === k}"`)
     )
     .join('')}</div>`;
  }
  function inspector(c) {
    if (!c.e) return empty('译文详情', '选择文案查看原文与其他语言。');
    if (c.s.detail === 'preview') return actions(btn('detail', '返回对照', 'context')) + G.livePanel(c);
    const { w, idx, s } = c,
      main = source(c, s.id),
      tr = translation(c, s.id);
    const list = G.languages(w).filter((v) => v.id !== w.language);
    const memory = main ? G.translationMemory(c.p, main, c.lang, { limit: 5 }) : [];
    const all = G.related(idx, 'variables', s.id);
    return (
      `<div class="gw-section"><h3>${esc(title(c.e, idx))}</h3>${actions(btn('local-edit', '并排编辑', s.id), tr && idx.formal(s.id, c.lang, s.variant) === tr ? btn('add-pair', '选为双语范例', tr.id) : '')}</div>` +
      comparison(c, tr) +
      `<div class="gw-section"><h3>各语言版本</h3>${list
        .map((v) => {
          const r = translation(c, s.id, v.id);
          return `<div class="gw-locale-item"><small>${esc(v.name)} · ${r ? stamp(r) + ' · ' + status(idx, r) : G.localeStages[v.stage]}</small>${text(c, r, v.id)}</div>`;
        })
        .join('')}</div>` +
      (all.length
        ? `<div class="gw-section"><h3>变量与语法</h3>${actions(...all.map((v) => btn('language-form', '{' + v.name + '}', v.id)))}</div>`
        : '') +
      (tr ? `<div class="gw-section">${G.checkList(c, tr)}</div>` : '') +
      (memory.length
        ? `<div class="gw-section"><h3>翻译记忆</h3>${memory
            .map(
              (
                m
              ) => `<article class="gw-history"><small>${m.score === 1 ? '完全匹配' : '近似 ' + Math.round(m.score * 100) + '%'}${m.example ? ' · 双语范例' : ''}</small>
    <p>${m.score === 1 ? esc(m.source.text) : G.diff(m.source.text, main.text)}</p>${text(c, m.revision, c.lang)}<small>${esc(m.positions.map((v) => v.name).join('、') || '未指定使用位置')}</small>${m.example ? `<p>${esc(m.example.note)}</p>` : ''}${btn('use-memory', '引用为待审稿', m.revision.id)}</article>`
            )
            .join('')}</div>`
        : '') +
      `<div class="gw-section"><h3>使用位置</h3>${
        idx
          .positions(s.id)
          .map((u) => {
            const d = idx.destinations.get(u.id),
              v = d?.variant || 'default';
            if (v !== s.variant) return '';
            const covered = G.supportsLanguage(w, c.lang, d?.media || '界面', idx);
            const a = tr && G.originalException(idx, u, tr, G.translationState(c.p, tr));
            return `<p>${esc(u.name)} · ${esc(covered ? G.gap(c.p, u, idx, c.lang, v) || '已确认' : '不在此语言范围')}</p>${covered && main ? btn(a ? 'cancel-original' : 'use-original', a ? '撤销保留' : '允许此处保留原文', u.id) : ''}`;
          })
          .join('') || '<p>尚无使用位置。</p>'
      }</div>`
    );
  }

  function edit(c, k, lang = c.lang, variant = c.s.variant) {
    const e = c.idx.entries.get(k),
      main = source(c, k, variant),
      tr = translation(c, k, lang, variant);
    G.check(e && !e.archived && lang !== c.w.language, '请先选择译入语言和可编辑条目');
    const record = {
      mode: 'translation',
      entryId: k,
      title: title(e, c.idx) + ' · ' + name(c, lang),
      lang,
      variant,
      latest: c.idx.newest(k, lang, variant)?.id || '',
      original: main?.id || '',
      baseId: tr?.id || ''
    };
    const key = 'pair.' + JSON.stringify([k, lang, variant]);
    const buf = buffer(key, c.host, record),
      previous = c.host.drafts.get('writing.' + key);
    const stale = previous && (previous.original !== record.original || previous.latest !== record.latest);
    const side = (key, code, r) =>
      area(
        key,
        name(c, code) + ' · ' + (r ? stamp(r) + ' ' + status(c.idx, r) : '未填写'),
        r?.text || '',
        `rows="7" lang="${esc(code)}" dir="${G.languageStyle(c.w, code).dir}"`,
        ''
      );
    const vars = G.tokenMap(c.idx, { entryId: k, lang });
    const tokens = G.related(c.idx, 'variables', k).map((v) => {
      const form = vars.get(v.name)?.locale;
      const key = form?.alias || v.name,
        grammar = form?.grammar;
      return (
        btn('token', '{' + key + '}', key) +
        (grammar
          ? btn(
              'token',
              G.grammars[grammar],
              key +
                '|' +
                grammar +
                '|' +
                G.grammarKeys(grammar, lang, form.choices)
                  .map((k) => k + ':文字')
                  .join('|')
            )
          : '')
      );
    });
    dialog({
      title: record.title,
      wide: true,
      submit: '保存为待审稿',
      focus: '[name=target]',
      content:
        (e.context ? `<p>${esc(e.context)}</p>` : '') +
        (stale
          ? `<div class="gw-history"><h3>本机草稿的依据已变化</h3>${text(c, main, c.w.language)}${text(c, tr, lang)}${box('reconciled', '我已对照现有版本，以本次编辑内容另建待审稿')}</div>`
          : '') +
        grid(side('original', c.w.language, main), side('target', lang, tr)) +
        (tokens.length ? actions('插入译文变量', ...tokens) : '') +
        '<p>只保存有改动的语言。原文与译文同时修改时，译文会记录本次新原文为依据。</p>' +
        (buf.saved ? '<p>已恢复本机暂存内容。</p>' : ''),
      other: btn('discard-pair', '放弃暂存'),
      setup(form, el) {
        buf.restore(form);
        if (stale) form.elements.reconciled.checked = false;
        form.oninput = () => buf.capture(form);
        form.addEventListener('click', (ev) => {
          const b = ev.target.closest('[data-gw]');
          if (b?.dataset.gw === 'discard-pair') {
            buf.clear();
            el.close();
          }
          if (b?.dataset.gw === 'token') {
            const f = form.elements.target;
            f.setRangeText('{' + b.dataset.key + '}', f.selectionStart, f.selectionEnd, 'end');
            f.focus();
            buf.capture(form);
          }
        });
      },
      close() {
        c.host.drafts.flush();
      },
      save(d) {
        G.check(!stale || d.reconciled, '请核对当前版本和本机草稿');
        G.check(
          record.original === (source(c, k, variant)?.id || '') &&
            record.latest === (c.idx.newest(k, lang, variant)?.id || ''),
          '原文或译文已变化，请重新对照'
        );
        const changed = d.original !== (main?.text || ''),
          translated = d.target !== (tr?.text || '');
        G.check(d.original.trim() && (!translated || d.target.trim()), '请填写原文和需要改动的译文');
        if (!changed && !translated) {
          buf.clear();
          return;
        }
        c.change(
          (t) => {
            const src = changed
              ? t.revise(k, d.original, {
                  lang: t.w.language,
                  variant,
                  baseId: main?.id,
                  submit: true,
                  author: c.by
                })
              : main;
            if (translated)
              t.revise(k, d.target, {
                lang,
                variant,
                baseId: tr?.id || src.id,
                translationOf: src.id,
                submit: true,
                author: c.by
              });
          },
          '改稿已进入待审核',
          false
        );
        buf.clear();
        c.choose(k);
        c.draw();
      }
    });
  }
  function setup(c) {
    const s = c.s;
    c.views.localization = '本地化';
    const reset = () => {
      s.page = 0;
      c.stage.scrollTop = 0;
      c.localPick.clear();
      c.host.dismiss();
      c.draw();
    };
    const open = (k, preview = false) => {
      const r = translation(c, k);
      c.choose(k, r?.id);
      s.detail = preview ? 'preview' : 'context';
      s.previewRevision = '';
      c.draw();
      if (c.narrow) c.showSide('right');
    };
    const chosen = () => {
      const list = c.translationRows;
      const selected = list.filter((v) => c.localPick.has(v.id));
      G.check(!c.localPick.size || selected.length, '已选条目不在当前筛选范围，请重新选择');
      return selected.length ? selected : list;
    };
    function verbatim(k, revoke = false) {
      const r = source(c, s.id),
        lang = c.lang,
        u = c.idx.usages.get(k);
      G.check(r && c.idx.confirmed(u, r), '请先确认原文在这个位置的适用性');
      const seen = G.seen(c.p, r.id);
      G.reasonDialog(
        c,
        revoke ? '撤销原文保留许可' : '允许此处保留原文',
        `<p>${esc(name(c, lang) + ' · ' + u.name)}</p>${text(c, r, r.lang)}` +
          (revoke ? '' : '<p>限此版本和位置。缺少相同译文时创建待审稿，仍需人工批准。</p>'),
        (t, d) => G.originalUse(t, k, lang, { ...d, revoke, seen, sourceId: r.id }),
        { action: revoke ? '撤销许可' : '记录许可' }
      );
    }
    Object.assign(c.handlers, {
      'set-translation': (k) => {
        s.language = k;
        reset();
      },
      'local-status': (k) => {
        s.localShow = k;
        reset();
      },
      'locale-clear': () => {
        s.localShow = 'all';
        s.localFilter = {};
        reset();
      },
      'translation-filter': () => filter(c),
      'local-edit': (k) => edit(c, k),
      'local-row': (k) => open(k),
      'locale-preview': (k) => open(k, true),
      'translate-entry': (k) => {
        G.check(G.translationLanguages(c).length, '请先在语言设置中启用译入语言');
        s.localShow = 'all';
        s.localFilter = {};
        s.page = 0;
        c.go('localization', k);
        const i = c.translationRows.findIndex((v) => v.id === k);
        if (i >= 0) {
          s.page = Math.floor(i / G.page(c, c.translationRows).length);
          c.choose(k);
          c.draw();
        }
      },
      'translate-task': () => {
        const rows = chosen(),
          targets = (c.localPick.size ? rows : rows.filter((v) => v.id === s.id))
            .map((v) => v.main)
            .filter(Boolean);
        G.check(targets.length, '请选择已有原文的条目');
        c.prepareTask('translate', targets);
      },
      'review-translations': () =>
        c.reviewSubset(
          chosen()
            .filter((a) => a.flags.pending)
            .map((v) => v.tr),
          c.lang
        ),
      carry: (key) => {
        const r = c.idx.revisions.get(key),
          a = G.translationState(c.p, r),
          seen = G.seen(c.p, key);
        G.check(a?.source && a.stale, '请重新选择原文已更新的译文');
        G.reasonDialog(
          c,
          '核对当前原文与译文',
          `<h3>原文 ${stamp(a.source)}</h3><p class="gw-body">${G.diff(a.basis?.text, a.source.text)}</p><h3>${esc(name(c, r.lang))} ${stamp(r)}</h3>${text(c, r, r.lang)}<p>只更新翻译基准，保持本版审核状态。</p>`,
          (t, d) => G.align(t, key, { ...d, sourceId: a.source.id, seen }),
          { action: '确认沿用' }
        );
      },
      'use-memory': (k) => {
        const entryId = s.id,
          r = c.idx.revisions.get(k),
          src = source(c, entryId);
        dialog({
          title: '使用翻译记忆',
          content:
            text(c, src, src.lang) +
            text(c, r, r.lang) +
            '<p>请核对新语境。保存后仍需审阅。</p>' +
            input('by', '署名', c.by, 'required'),
          submit: '生成待审稿',
          save(d) {
            c.change((t) => G.useMemory(t, src.id, k, d), '已加入待审核');
          }
        });
      },
      'add-pair': (k) => {
        const r = c.idx.revisions.get(k),
          a = G.translationState(c.p, r);
        G.reasonDialog(
          c,
          '选为双语范例',
          text(c, a?.source, c.w.language) + text(c, r, r.lang),
          (t, d) => G.bilingual(t, k, d),
          { action: '选入范例' }
        );
      },
      'use-original': (k) => verbatim(k),
      'cancel-original': (k) => verbatim(k, true)
    });
    c.actions.addEventListener('change', (ev) => {
      if (s.view !== 'localization') return;
      const { name, value } = ev.target;
      if (name === 'localShow') s.localShow = value;
      else if (name === 'localLanguage') s.language = value;
      else if (name === 'localVariant') s.variant = value;
      else return;
      reset();
    });
    c.stage.addEventListener('change', (ev) => {
      if (s.view !== 'localization' || !['localPick', 'localPage'].includes(ev.target.name)) return;
      const els = ev.target.name === 'localPage' ? c.stage.querySelectorAll('[name=localPick]') : [ev.target];
      for (const el of els)
        if (ev.target.checked) c.localPick.add(el.value);
        else c.localPick.delete(el.value);
      c.draw();
    });
  }
  G.views.localization = { render, inspector, sidebar, visible: (c) => !!G.translationLanguages(c).length };
  G.plugins.push({
    setup,
    reset(c) {
      c.localPick = new Set();
    },
    beforeReview: comparison
  });
  G.resumeTranslation = (c, d) => {
    edit(c, d.entryId, d.lang, d.variant);
    return true;
  };
})();

'use strict';
(() => {
  const G = window.GW,
    { check } = G;
  const { esc, btn, actions, attrs, tabs, empty, options, stamp, revName, title, badge } = G.ui;
  const stages = { list: '制作清单', captions: '字幕时间轴', voice: '配音制作', impact: '改稿影响' };
  const fields = { captions: 'captionTracks', voice: 'voicePlans' };
  const expected = (idx, r, mode) => G.mediaChannel(idx, fields[mode], r);
  const player = (idx, v) =>
    !v
      ? ''
      : G.missingAudio(idx, v)
        ? actions(badge('本地素材缺失', 'gw-warn'), btn('relink-take', '重新关联', v.id))
        : v.mediaId
          ? `<audio controls preload="metadata" data-media="${esc(v.mediaId)}" aria-label="试听 ${esc(v.fileName)}"></audio>`
          : `<small>外部录音 · ${esc(v.fileName)}</small>`;
  function loadPlayer(root, idx) {
    for (const audio of root.querySelectorAll('audio[data-media]'))
      audio.src = idx.audioFiles.get(audio.dataset.media).data;
  }
  function conflict(c, d) {
    if (!Object.hasOwn(fields, d.mode)) return '';
    const r = c.idx.revisions.get(d.baseId);
    if (!r) return '台本已移除';
    return d.production !== WorkspaceIO.fingerprint(expected(c.idx, r, d.mode) || null)
      ? '制作资料已变化'
      : '';
  }
  function draft(c, r, mode) {
    const key = mode + '.' + r.id;
    const meta = {
      mode,
      entryId: r.entryId,
      title: title(c.e, c.idx) + ' · ' + stages[mode],
      lang: r.lang,
      variant: r.variant,
      baseId: r.id,
      latest: c.idx.newest(r.entryId, r.lang, r.variant)?.id || '',
      production: WorkspaceIO.fingerprint(expected(c.idx, r, mode) || null)
    };
    const saved = c.host.drafts.get('writing.' + key);
    if (saved && (conflict(c, saved) || saved.latest !== meta.latest)) {
      c.host.drafts.show();
      return;
    }
    return G.ui.buffer(key, c.host, meta);
  }
  function select(c, r) {
    check(
      r && c.idx.entries.has(r.entryId) && !c.idx.entries.get(r.entryId).archived,
      '请先选择可编辑的正文'
    );
    c.s.language = r.lang;
    c.s.variant = r.variant;
    c.choose(r.entryId, r.id);
  }
  function open(c, r, tab = 'captions') {
    select(c, r);
    c.s.production = tab;
    c.s.page = 0;
    c.go('production');
    c.stage.scrollTop = 0;
  }
  function resume(c, d) {
    if (!Object.hasOwn(fields, d.mode)) return false;
    open(c, c.idx.revisions.get(d.baseId), d.mode);
    c.dispatch(d.mode === 'captions' ? 'edit-track' : 'voice-script');
    return true;
  }
  function expression(idx, r) {
    return r.variant === 'default'
      ? '标准版'
      : G.related(idx, 'variants', r.entryId).find((v) => v.key === r.variant)?.name || r.variant;
  }
  const descriptor = (c, r) =>
    [G.languageName(c, r.lang), expression(c.idx, r), revName(c.idx, r)].join(' · ');
  function details(c, r) {
    const a = expected(c.idx, r, 'captions'),
      b = expected(c.idx, r, 'voice');
    const list = c.idx.positions(r.entryId).map((u) => [u, c.idx.destinations.get(u.id)]);
    const media = list
      .filter(([, d]) => (d?.variant || 'default') === r.variant)
      .map(([, d]) => G.mediaType(d?.media || ''));
    const hasTrack = !!a || media.includes('captions');
    const hasVoice = !!b || media.includes('voice') || !!G.voiceTakes(c.idx, r).length;
    return { a, b, hasTrack, hasVoice };
  }
  function subtitle(c, r) {
    const e = c.idx.entries.get(r.entryId),
      { a, b, hasVoice, hasTrack } = details(c, r);
    const current = c.idx.formal(r.entryId, r.lang, r.variant) || r;
    const timing = hasTrack && G.captionStatus(c.p, current, c.idx);
    const state = hasVoice && G.voiceStatus(c.p, current, c.idx);
    return `<article class="gw-job"><div><button type="button" class="gw-job-title" ${attrs('open-channel', r.id)}>${esc(title(e, c.idx))}</button>
     <small>${esc(descriptor(c, r))}</small><p dir="auto">${esc(r.text.slice(0, 160))}${r.text.length > 160 ? '…' : ''}</p></div>
     <div>${actions(btn('open-channel', '字幕' + (a ? ' · ' + a.cues.length + ' 段' : ''), r.id), btn('open-voice', '配音' + (state ? ' · ' + state.label : ''), r.id))}
     ${timing ? badge(timing.message, timing.ok && !timing.pending ? 'gw-ok' : 'gw-warn') : ''}
     ${b ? `<small>${esc([b.character, b.actor].filter(Boolean).join(' · '))}</small>` : ''}</div></article>`;
  }
  function channels(c) {
    const rows = [],
      { s, idx } = c,
      query = (s.prodQuery || '').trim().toLocaleLowerCase();
    for (const group of idx.versions.values()) {
      const seed = group.at(-1),
        e = idx.entries.get(seed.entryId);
      if (e.archived || (s.prodLanguage && seed.lang !== s.prodLanguage)) continue;
      const r = G.working(idx, e.id, seed.lang, seed.variant);
      const row = details(c, r);
      if ((s.prodType === 'voice' && !row.hasVoice) || (s.prodType === 'captions' && !row.hasTrack)) continue;
      if (s.prodType === 'review') {
        const current = idx.formal(e.id, r.lang, r.variant) || r;
        const timing = row.hasTrack && G.captionStatus(c.p, current, idx);
        const unresolved = row.hasVoice && !G.voiceStatus(c.p, current, idx).ok;
        if (!unresolved && !(timing && (!timing.ok || timing.pending))) continue;
      }
      if (
        query &&
        ![
          e.title,
          e.speaker,
          e.folder,
          r.text,
          row.a?.name,
          row.b?.character,
          row.b?.actor,
          ...G.voiceTakes(idx, r).flatMap((v) => [v.fileName, v.actor])
        ].some((x) => x?.toLocaleLowerCase().includes(query))
      )
        continue;
      rows.push(r);
    }
    return rows;
  }
  function list(c) {
    const { s } = c,
      rows = channels(c);
    const lang = [['', '所有语言'], ...G.languages(c.w).map((v) => [v.id, v.name])];
    const kinds = [
      ['', '全部正文'],
      ['captions', '有字幕任务'],
      ['voice', '有配音任务'],
      ['review', '待核对制作资料']
    ];
    const toolbar = `<div class="gw-bar"><input aria-label="查找台词" type="search" name="prodQuery" value="${esc(s.prodQuery)}" placeholder="查找台词、角色、录音">
  <select name="prodLanguage" aria-label="制作语言">${options(lang, s.prodLanguage)}</select>
  <select name="prodType" aria-label="制作范围">${options(kinds, s.prodType)}</select>
  ${btn('subtitle-import', '导入字幕')}${btn('new', '新建文案')}</div>`;
    const exportTools = c.w.voicePlans.length
      ? actions('配音制作表', btn('production-sheet', 'CSV', 'csv'), btn('production-sheet', 'Excel', 'xlsx'))
      : '';
    return {
      toolbar,
      body:
        `<div class="gw-heading"><h2>台词与录音 <small>${rows.length}</small></h2><span class="gw-spacer"></span>${exportTools}</div>` +
        (rows.length
          ? G.page(c, rows)
              .map((r) => subtitle(c, r))
              .join('') + G.pager(c, rows)
          : empty(
              '未找到台词',
              '选择已有文案来编排字幕或登记录音，也可导入 SRT 或 VTT。',
              btn('subtitle-import', '导入字幕')
            )),
      foot: rows.length + ' 份正文 · 每种语言和表达分别制作'
    };
  }
  function impact(c) {
    const rows = G.productionImpact(c.p, c.s.impactHere && c.e ? c.e.id : '', c.idx);
    const filter = c.e ? btn('impact-scope', c.s.impactHere ? '查看整个工程' : '只看当前条目') : '';
    return {
      body:
        `<div class="gw-heading"><h2>需要核对的内容 <small>${rows.length}</small></h2>${filter}</div>` +
        (rows.length
          ? G.page(c, rows)
              .map((a) => {
                const r = c.idx.revisions.get(a.revisionId);
                return `<article class="gw-job"><div><h3>${esc(title(c.idx.entries.get(a.entryId), c.idx))}　${badge(a.label, 'gw-warn')}</h3><small>${esc(descriptor(c, r))}</small><p>${esc(a.message)}</p></div>
    ${actions(a.caseId ? btn('case-open', '查看用例', a.caseId) : btn('check-impact', '核对' + a.label, a.revisionId, '', `data-type="${esc(a.kind)}"`))}</article>`;
              })
              .join('') + G.pager(c, rows)
          : empty('没有待复核的改稿', '工程接入和交付缺口请到交付检查中核对。')),
      foot: c.s.impactHere && c.e ? title(c.e, c.idx) : '整个工程'
    };
  }
  function workspace(c) {
    const { idx, r, s, e } = c;
    const revisions = idx.all(e.id).slice().reverse();
    const choices = revisions.map((v) => [v.id, descriptor(c, v)]);
    const toolbar = `<div class="gw-bar"><select aria-label="台本版本" name="prodScript">${options(choices, r.id)}</select>
   ${btn('edit-script', '修改正文', r.id)}${btn('review', '审阅正文', r.id)}${btn('expression', '独立表达')}</div>`;
    const heading = `<header class="gw-script"><h2>${esc(title(e, idx))} ${badge(revName(idx, r))}</h2>
    <p dir="auto" class="gw-body">${esc(r.text)}</p></header>`;
    return {
      toolbar,
      body: heading + (s.production === 'voice' ? G.listening(c, r) : G.timeline(c, r)),
      foot: descriptor(c, r)
    };
  }
  function render(c) {
    const { s, r, e } = c;
    if (
      !Object.hasOwn(stages, s.production) ||
      (fields[s.production] && (!e || !r || r.entryId !== e.id || e.archived))
    )
      s.production = 'list';
    const main = s.production === 'list' ? list(c) : s.production === 'impact' ? impact(c) : workspace(c);
    const links = e && !e.archived && c.latest() ? stages : { list: stages.list, impact: stages.impact };
    main.toolbar =
      `<nav class="gw-bar gw-stage-nav">${tabs('production-tab', links, s.production)}</nav>` +
      (main.toolbar || '');
    return main;
  }
  function bind(c) {
    const { s } = c;
    for (const el of c.actions.querySelectorAll('select'))
      el.onchange = () => {
        if (el.name === 'prodScript') return open(c, c.idx.revisions.get(el.value), s.production);
        s[el.name] = el.value;
        s.page = 0;
        c.draw();
        c.stage.scrollTop = 0;
      };
    const search = c.actions.querySelector('input[name=prodQuery]');
    if (search) {
      const apply = (ev) => {
        if (ev?.isComposing || s.prodQuery === search.value) return;
        const pos = search.selectionStart;
        s.prodQuery = search.value;
        s.page = 0;
        c.draw();
        c.stage.scrollTop = 0;
        const next = c.actions.querySelector('[name=prodQuery]');
        next?.focus();
        next?.setSelectionRange(pos, pos);
      };
      search.onkeydown = (ev) => {
        if (ev.key === 'Enter' && !ev.isComposing) apply();
      };
      search.oninput = apply;
      search.oncompositionend = apply;
    }
    loadPlayer(c.stage, c.idx);
    G.bindTimeline?.(c);
  }
  function checkImpact(c, key, kind) {
    const r = c.idx.revisions.get(key);
    if (fields[kind]) return open(c, r, kind);
    select(c, r);
    if (kind === 'translation') return c.go('localization', r.entryId, r.id);
    if (kind === 'expression') {
      c.s.detail = 'context';
      c.go('library');
      c.showSide('right');
      return;
    }
    c.dispatch('review', key);
  }
  function setup(c) {
    c.views.production = '字幕与配音';
    Object.assign(c.handlers, {
      'production-tab': (key) => {
        if (fields[key]) return open(c, c.r || G.working(c.idx, c.e?.id, c.lang, c.s.variant), key);
        c.s.production = key;
        c.s.page = 0;
        c.draw();
        c.stage.scrollTop = 0;
      },
      'edit-script': (key) => {
        const r = c.idx.revisions.get(key);
        c.editEntry(r.entryId, { baseId: r.id, lang: r.lang, variant: r.variant });
      },
      'open-channel': (key) => open(c, c.idx.revisions.get(key)),
      'open-voice': (key) => open(c, c.idx.revisions.get(key), 'voice'),
      'impact-scope': () => {
        c.s.impactHere = !c.s.impactHere;
        c.s.page = 0;
        c.draw();
      },
      'check-impact': (key, ev, el) => checkImpact(c, key, el.dataset.type),
      'production-scope': (k) => G.verifyTools.editDestination(c, k)
    });
  }
  G.views.production = { render, bind };
  G.plugins.push({
    setup,
    detail(c, e) {
      if (e.archived || !c.latest()) return '';
      const r = c.r || G.working(c.idx, e.id, c.lang, c.s.variant);
      const links = c.idx
        .positions(e.id)
        .map((u) =>
          btn('production-scope', u.name + ' · ' + (c.idx.destinations.get(u.id)?.media || '设置媒介'), u.id)
        );
      return `<div class="gw-section"><h3>字幕与配音</h3>${actions(btn('open-channel', '编排字幕', r.id), btn('open-voice', '配音制作', r.id))}${links.length ? actions(...links) : ''}</div>`;
    }
  });
  G.production = { open, expected, draft, resume, conflict, loadPlayer, player, channels, descriptor };
})();

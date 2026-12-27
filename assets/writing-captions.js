'use strict';
(() => {
  const G = window.GW,
    { id, check, valid } = G;
  const digest = (v) => window.WorkspaceIO.fingerprint(v);
  const channel = (idx, collection, r) =>
    G.related(idx, collection, r.entryId).find((a) => a.lang === r.lang && a.variant === r.variant);
  const targets = (r, a) =>
    r && a.revisionId === r.id && r.entryId === a.entryId && a.lang === r.lang && a.variant === r.variant;
  const mediaType = (m) =>
    /字幕|captions?|subtitles?/iu.test(m)
      ? 'captions'
      : /配音|语音|录音|旁白|voice|dubbing/iu.test(m)
        ? 'voice'
        : '';
  function mediaBasis(p, idx, r) {
    const e = idx.entries.get(r.entryId);
    return digest([
      r.id,
      idx.formal(e.id, r.lang, r.variant)?.id || '',
      idx.formal(e.id, r.lang)?.id || '',
      idx.formal(e.id, p.writing.language)?.id || '',
      G.translationState(p, r, idx)?.source?.id || '',
      e.speaker,
      e.listener,
      e.purpose,
      e.context,
      e.tone,
      G.contextOf(idx, e.id),
      G.related(idx, 'variants', e.id).find((v) => v.key === r.variant),
      idx
        .positions(e.id)
        .filter((u) => (idx.destinations.get(u.id)?.variant || 'default') === r.variant)
        .map((u) => [u.id, u.stamp])
        .sort(),
      G.dynamicProof(p, r, idx)
    ]);
  }
  function channelConflict(idx, name, a) {
    const old = idx[name].get(a.id);
    if (old && (a.lang !== old.lang || a.variant !== old.variant))
      return '不能把现有制作资料改成另一种语言或表达版本';
    const prior = channel(idx, name, a);
    if (prior && a.id !== prior.id) return '该语种和表达已有制作资料，请对照本地版本';
    if (!targets(idx.revisions.get(a.revisionId), a)) return '请先接收同一条目、语言和表达的台本';
    return '';
  }
  const receive = (v, t, { mapped }) => ({ ...v, revisionId: mapped.get(v.revisionId) || v.revisionId });
  const defaults = {
    id: '',
    entryId: '',
    name: '',
    revisionId: '',
    lang: '',
    variant: 'default',
    minimumGap: 80,
    rate: 10,
    takeId: '',
    cues: []
  };
  function normal(raw) {
    const v = G.recordFields(raw, defaults);
    check(
      valid(v.name) &&
        valid(v.revisionId) &&
        valid(v.lang) &&
        valid(v.variant) &&
        (!v.takeId || valid(v.takeId)),
      '字幕缺少名称、语种或台本版本'
    );
    check(
      Number.isInteger(v.minimumGap) && v.minimumGap >= 0 && v.rate > 0 && v.rate <= 1000,
      '请检查字幕间隔和阅读速度'
    );
    v.cues = G.readCues(v.cues);
    return v;
  }
  function validTrack(idx, a) {
    const r = idx.revisions.get(a.revisionId);
    if (!targets(r, a) || G.scriptText(a.cues) !== r.text)
      return '字幕内容与指定台本不一致，请同时接收正文改稿';
    if (a.takeId && idx.takes?.get(a.takeId)?.entryId !== a.entryId) return '请先关联同一台词的候选录音';
    return '';
  }
  const save = G.material('captionTracks', '字幕时间轴', {
    normalize: normal,
    receive,
    copy: null,
    known: (v, idx) => channelConflict(idx, 'captionTracks', v) || validTrack(idx, v)
  });
  G.collections.push('captionChecks');
  function captionTrack(t, raw, { by = '', origin = 'edit' } = {}) {
    const r = t.idx.revisions.get(raw.revisionId);
    check(r && r.entryId === raw.entryId, '请先为字幕选择对应台本');
    const old = channel(t.idx, 'captionTracks', r);
    const v = normal({
      ...old,
      ...raw,
      lang: r.lang,
      variant: r.variant,
      id: raw.id || old?.id || id('timeline')
    });
    const text = G.scriptText(v.cues);
    if (text !== r.text) {
      const next = t.revise(r.entryId, text, {
        lang: r.lang,
        variant: r.variant,
        baseId: r.id,
        source: origin,
        submit: true,
        author: by
      });
      v.revisionId = next.id;
    }
    return save(t, v);
  }
  function captionSeen(p, track, idx = G.index(p.writing)) {
    const r = idx.revisions.get(track.revisionId);
    check(r, '字幕台本不存在');
    const last = G.related(idx, 'captionChecks', r.entryId).findLast((a) => a.trackId === track.id);
    return JSON.stringify([track, mediaBasis(p, idx, r), G.seen(p, r.id, idx), last?.id]);
  }
  function signCaptions(t, k, { by, seen, note = '', revoke = false } = {}) {
    const a = t.idx.captionTracks.get(k);
    check(a && seen === captionSeen(t.project, a, t.idx), '台本或时间轴已变化，请重新核对');
    const r = t.idx.revisions.get(a.revisionId);
    check(valid(by) && typeof note === 'string', '请填写字幕核对人署名');
    const issues = G.captionIssues(a);
    if (!revoke) {
      check(t.idx.formal(a.entryId, a.lang, a.variant) === r, '请先批准对应字幕正文');
      const block = [...issues, ...G.issues(t.project, r, t.idx)].find((v) => v.level === 'block');
      check(!block, block?.message);
    }
    check((!revoke && !issues.length) || note.trim(), '请说明撤回或接受间隔、阅读速度提示的理由');
    return t.write('captionChecks', {
      id: id('timing'),
      entryId: a.entryId,
      trackId: k,
      revisionId: a.revisionId,
      by,
      note,
      revoke: !!revoke,
      at: t.now,
      basis: mediaBasis(t.project, t.idx, r),
      value: a
    });
  }
  function captionStatus(p, r, idx = G.index(p.writing)) {
    const track = channel(idx, 'captionTracks', r);
    if (!track) return { message: '尚未编排字幕时间轴' };
    const last = G.related(idx, 'captionChecks', r.entryId).findLast((a) => a.trackId === track.id);
    const ok = !!last && !last.revoke && last.revisionId === r.id && last.basis === mediaBasis(p, idx, r);
    const pending = !!last && digest(last.value) !== digest(track);
    return {
      track,
      last,
      pending,
      ok,
      message: ok
        ? pending
          ? '沿用已核对时间轴，另有改动'
          : '时间轴已核对'
        : last && !last.revoke
          ? '台本或语境已更新，请复核字幕'
          : '字幕时间轴待人工核对'
    };
  }
  function subtitleDocument(p, raw, { entryId, name, lang = p.writing.language, variant = 'default' } = {}) {
    const idx = G.index(p.writing),
      cues = G.parseSubtitles(raw),
      text = G.scriptText(cues);
    const marker = digest([name, lang, variant]);
    const k = entryId || 'subtitle-' + marker;
    const current = channel(idx, 'captionTracks', { entryId: k, lang, variant });
    const base = idx.revisions.get(current?.revisionId) || G.working(idx, k, lang, variant);
    const revisionId = base?.text === text ? base.id : 'line-' + digest([k, lang, variant, text]);
    const key = current?.id || 'track-' + digest([k, lang, variant]);
    const value = { ...current, id: key, entryId: k, revisionId, name, lang, variant, cues };
    return {
      type: 'kapsule-workspace',
      version: 1,
      workspace: 'writing',
      name,
      source: 'subtitles',
      mode: 'delta',
      scope: 'selection',
      ids: [k],
      entries: idx.entries.has(k) ? [] : [{ id: k, title: name, category: '字幕与配音' }],
      texts:
        revisionId === base?.id
          ? []
          : [{ id: revisionId, entryId: k, lang, variant, text, baseId: base?.id || '', source: 'external' }],
      materials: [{ kind: 'captionTracks', id: 'captionTracks/' + key, entryId: k, value }]
    };
  }
  G.features.push({
    validate(p) {
      const idx = G.index(p.writing);
      for (const a of p.writing.captionChecks) {
        const v = normal(a.value);
        check(
          valid(a.by) &&
            valid(a.at) &&
            typeof a.note === 'string' &&
            typeof a.revoke === 'boolean' &&
            v.id === a.trackId &&
            v.entryId === a.entryId &&
            v.revisionId === a.revisionId &&
            valid(a.basis) &&
            !validTrack(idx, v),
          '字幕核对记录无效'
        );
      }
    },
    permanent: (a, b) => b.captionChecks.length > a.captionChecks.length,
    delivery({ p, idx, row, plan, r, item, evidence, add, issue, cautions }) {
      const kind = mediaType(row.destination.media || plan.media);
      if (kind !== 'captions') return;
      const status = captionStatus(p, r, idx);
      if (!status.ok) {
        add(issue('captions', status.message));
        return;
      }
      if (status.pending) cautions.push(issue('captions', status.message));
      evidence.push(status.last.id);
      item.captions = status.last.value.cues.map(
        ({ start, end, speaker, role, kind, text, accessible, simultaneous }) => ({
          start,
          end,
          speaker,
          role,
          kind,
          text,
          accessible,
          simultaneous
        })
      );
    }
  });
  Object.assign(G, {
    mediaType,
    mediaBasis,
    mediaChannel: channel,
    channelConflict,
    mediaReceive: receive,
    captionTrack,
    captionSeen,
    signCaptions,
    captionStatus,
    subtitleDocument
  });
})();

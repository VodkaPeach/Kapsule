'use strict';
(() => {
  const G = window.GW,
    { valid, check, id } = G;
  const sources = { human: '真人录制', ai: 'AI 合成', stock: '既有素材', other: '其他来源' };
  const actions = {
    queue: '送试听',
    note: '记录试听意见',
    redo: '要求重录',
    adopt: '试听后采用',
    retain: '复核后沿用',
    withdraw: '撤回采用'
  };
  const canonical = (v) => window.WorkspaceIO.canonical(v);
  const same = (a, r) => a && r && a.entryId === r.entryId && a.lang === r.lang && a.variant === r.variant;
  const planDefaults = {
    id: '',
    entryId: '',
    revisionId: '',
    lang: '',
    variant: 'default',
    character: '',
    actor: '',
    emotion: '',
    pace: '',
    pronunciation: '',
    direction: '',
    pauses: '',
    emphasis: '',
    expected: 0
  };
  function normalizePlan(v) {
    const a = G.recordFields(v, planDefaults);
    check(
      valid(a.character) && Number.isInteger(a.expected) && a.expected >= 0 && a.expected < 360000000,
      '请填写角色和有效的预计时长'
    );
    return a;
  }
  const savePlan = G.material('voicePlans', '配音台本', {
    normalize: normalizePlan,
    copy: null,
    receive: G.mediaReceive,
    known: (a, idx) => G.channelConflict(idx, 'voicePlans', a)
  });
  function voicePlan(t, v) {
    const r = t.idx.revisions.get(v.revisionId);
    check(r && r.entryId === v.entryId, '请先为配音选择对应台本');
    const old = G.mediaChannel(t.idx, 'voicePlans', r);
    return savePlan(t, {
      ...old,
      ...v,
      id: v.id || old?.id || id('voice'),
      lang: r.lang,
      variant: r.variant
    });
  }
  const takeDefaults = {
    id: '',
    entryId: '',
    revisionId: '',
    lang: '',
    variant: 'default',
    source: '',
    actor: '',
    fileName: '',
    duration: 0,
    mediaId: '',
    at: '',
    note: ''
  };
  function normalizeTake(raw) {
    const v = G.recordFields(raw, takeDefaults);
    check(Object.hasOwn(sources, v.source) && valid(v.actor), '请标明演员或语音来源');
    check(
      valid(v.fileName) && !/[\\/:]/u.test(v.fileName) && !['.', '..'].includes(v.fileName),
      '请只填写录音文件名'
    );
    check(Number.isSafeInteger(v.duration) && v.duration > 0 && v.duration < 360000000, '请填写实际录音时长');
    check(
      valid(v.at) && (!v.mediaId || /^audio-[0-9a-f]{64}$/.test(v.mediaId)),
      '录音记录时间或素材标识无效'
    );
    return v;
  }
  const saveTake = G.material('takes', '候选录音', {
    normalize: normalizeTake,
    copy: null,
    receive: G.mediaReceive,
    known(v, idx) {
      const r = idx.revisions.get(v.revisionId),
        old = idx.takes.get(v.id);
      if (!same(v, r)) return '缺少同一条目和表达的台本版本';
      if (old && canonical(old) !== canonical(v)) return '录音记录不可改写，请保留原录音并登记新的一次';
      return '';
    }
  });
  G.collections.push('hearings');
  function take(t, v) {
    const r = t.idx.revisions.get(v.revisionId);
    check(r && r.entryId === v.entryId, '请先为录音选择台本');
    return saveTake(t, { ...v, lang: r.lang, variant: r.variant, at: t.now });
  }
  const takes = (idx, r) => G.related(idx, 'takes', r.entryId).filter((a) => same(a, r));
  const history = (idx, r) => G.related(idx, 'hearings', r.entryId).filter((a) => same(a, r));
  const accepted = (a) => a && ['adopt', 'retain'].includes(a.action);
  function chosen(idx, r) {
    let last;
    for (const a of history(idx, r)) {
      if (accepted(a)) last = a;
      else if (['redo', 'withdraw'].includes(a.action) && last?.takeId === a.takeId) last = null;
    }
    return last;
  }
  const missing = (idx, item) => !!item?.mediaId && !idx.audioFiles?.get(item.mediaId)?.data;
  const basis = (p, idx, r, plan) => window.WorkspaceIO.fingerprint([G.mediaBasis(p, idx, r), plan]);
  function voiceStatus(p, r, idx = G.index(p.writing)) {
    const plan = G.mediaChannel(idx, 'voicePlans', r);
    const rows = takes(idx, r),
      last = chosen(idx, r),
      v = idx.takes.get(last?.takeId);
    const previous = history(idx, r).at(-1);
    const currentAction = previous?.latestId && previous.latestId !== rows.at(-1)?.id ? '' : previous?.action;
    const ok = !!(
      last &&
      v &&
      plan &&
      last.revisionId === r.id &&
      last.basis === basis(p, idx, r, plan) &&
      !missing(idx, v)
    );
    const label = ok
      ? '已采用'
      : last
        ? '待复核'
        : !rows.length
          ? '待录制'
          : currentAction === 'redo'
            ? '需重录'
            : ['queue', 'note'].includes(currentAction)
              ? '待试听'
              : '已录制';
    const message = !plan
      ? '未填写配音台本'
      : missing(idx, v)
        ? '已采用的录音素材缺失，请重新关联'
        : label === '待复核'
          ? '台本或语境变化，请重新试听'
          : label;
    return { plan, ok, label, message, take: v, latest: rows.at(-1), rows, last, previous };
  }
  function voiceSeen(p, v, idx = G.index(p.writing)) {
    const r = idx.formal(v.entryId, v.lang, v.variant) || idx.revisions.get(v.revisionId);
    check(r, '缺少台本版本');
    const info = voiceStatus(p, r, idx);
    return JSON.stringify([
      v,
      missing(idx, v),
      info.previous?.id,
      info.latest?.id,
      info.plan,
      G.seen(p, r.id, idx),
      G.mediaBasis(p, idx, r)
    ]);
  }
  function hearing(t, key, action, { by, seen, note, heard = false, via = 'local' } = {}) {
    const v = t.idx.takes.get(key);
    check(v && seen === voiceSeen(t.project, v, t.idx), '台本或录音状态已变化，请重新核对');
    const r = t.idx.formal(v.entryId, v.lang, v.variant) || t.idx.revisions.get(v.revisionId);
    const info = voiceStatus(t.project, r, t.idx);
    check(Object.hasOwn(actions, action) && valid(by), '请填写试听人署名');
    check(typeof note === 'string' && note.trim(), '请填写试听意见或交接依据');
    const approval = accepted({ action });
    if (approval || action === 'note') {
      check(heard === true, '请先实际试听这次录音');
      check(
        v.mediaId ? via === 'local' && !missing(t.idx, v) : via === 'external',
        '缺少已关联的本地素材，外部文件请注明试听依据'
      );
    }
    if (approval) {
      check(info.plan && t.idx.formal(v.entryId, v.lang, v.variant) === r, '请先批准台本并填写表演要求');
      if (action === 'adopt') check(r.id === v.revisionId, '录音对应旧版本，请复核后明确沿用或重录');
      if (action === 'retain')
        check(
          history(t.idx, r).some((h) => accepted(h) && h.takeId === key),
          '请先试听并采用该录音'
        );
      const error = G.issues(t.project, r, t.idx).find((a) => a.level === 'block');
      check(!error, error?.message);
    }
    if (action === 'withdraw') check(info.take?.id === key, '只能撤回当前采用的录音');
    return t.write('hearings', {
      id: id('listen'),
      entryId: v.entryId,
      lang: v.lang,
      variant: v.variant,
      takeId: key,
      latestId: info.latest?.id || key,
      revisionId: r.id,
      action,
      by,
      note,
      heard: !!heard,
      via: v.mediaId ? 'local' : 'external',
      at: t.now,
      plan: info.plan || null,
      basis: basis(t.project, t.idx, r, info.plan)
    });
  }
  function productionRows(p, { lang, entryIds, channels } = {}) {
    const tracks = channels ? new Set(channels) : null;
    const idx = G.index(p.writing),
      scope = entryIds ? new Set(entryIds) : null;
    const rows = [
      [
        '条目标识',
        '内部标题',
        '角色',
        '语言',
        '表达',
        '版本标识',
        '台词',
        '录制计划',
        '情绪',
        '语速',
        '发音',
        '重音',
        '停顿',
        '表演指导',
        '预计秒数',
        '制作进度',
        '演员或来源',
        '录音来源',
        '文件名',
        '实际秒数',
        '试听意见'
      ]
    ];
    for (const a of p.writing.voicePlans) {
      const e = idx.entries.get(a.entryId);
      if (
        e.archived ||
        (lang && a.lang !== lang) ||
        (scope && !scope.has(a.entryId)) ||
        (tracks && !tracks.has(G.track(a)))
      )
        continue;
      const r = idx.formal(a.entryId, a.lang, a.variant) || idx.revisions.get(a.revisionId);
      const status = voiceStatus(p, r, idx);
      for (const v of status.rows.length ? status.rows : [null]) {
        const source = v ? idx.revisions.get(v.revisionId) : r;
        const last = history(idx, r).findLast((h) => h.takeId === v?.id);
        rows.push([
          e.id,
          e.title,
          a.character,
          a.lang,
          a.variant,
          source.id,
          source.text,
          a.actor,
          a.emotion,
          a.pace,
          a.pronunciation,
          a.emphasis,
          a.pauses,
          a.direction,
          a.expected ? a.expected / 1000 : '',
          v && v !== status.take
            ? last?.action === 'redo'
              ? '需重录'
              : last
                ? '待试听'
                : '已录制'
            : status.label,
          v?.actor || '',
          sources[v?.source] || '',
          v?.fileName || '',
          v ? v.duration / 1000 : '',
          last?.note || ''
        ]);
      }
    }
    return rows;
  }
  G.features.push({
    validate(p) {
      const idx = G.index(p.writing);
      for (const a of p.writing.hearings) {
        const v = idx.takes.get(a.takeId),
          r = idx.revisions.get(a.revisionId);
        check(
          same(a, v) &&
            same(a, r) &&
            valid(a.by) &&
            valid(a.at) &&
            valid(a.basis) &&
            typeof a.note === 'string' &&
            a.note.trim() &&
            Object.hasOwn(actions, a.action),
          '录音试听记录无效'
        );
        if (accepted(a))
          check(
            a.heard === true &&
              same(a, normalizePlan(a.plan)) &&
              a.via === (v.mediaId ? 'local' : 'external'),
            '缺少配音台本或人工试听依据'
          );
      }
    },
    permanent: (a, b) => b.hearings.length > a.hearings.length,
    delivery({ p, idx, row, plan, r, item, evidence, add, issue }) {
      if (G.mediaType(row.destination.media || plan.media) !== 'voice') return;
      const status = voiceStatus(p, r, idx);
      if (!status.ok) {
        add(issue('voice', status.message));
        return;
      }
      const v = status.take;
      item.voice = {
        takeId: v.id,
        fileName: v.fileName,
        duration: v.duration,
        mediaId: v.mediaId,
        ...(v.mediaId ? { path: G.audioPath(idx.audioFiles.get(v.mediaId)) } : {})
      };
      evidence.push(status.last.id);
    }
  });
  Object.assign(G, {
    voiceSources: sources,
    voiceActions: actions,
    voicePlan,
    take,
    voiceTakes: takes,
    hearings: history,
    hearing,
    voiceStatus,
    voiceSeen,
    missingAudio: missing,
    productionRows
  });
})();

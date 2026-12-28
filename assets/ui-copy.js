'use strict';
window.UID.readerModule(() => {
  const U = window.UID,
    { find, check } = U;
  U.register('uiLanguages', '试排语言', ['locale'], ['direction', 'mirror', 'fonts']);
  U.register(
    'uiCopyLinks',
    '文案引用',
    ['fit'],
    [
      'entryId',
      'usageId',
      'revisionId',
      'variant',
      'shortVariant',
      'variables',
      'feedback',
      'limit',
      'sample'
    ]
  );
  Object.assign(U.refs, { copyId: 'uiCopyLinks', languageId: 'uiLanguages' });
  U.records.uiPreviews.optional.push('types');
  const editions = { formal: '正式稿', candidate: '指定候选', latest: '最新稿' };
  const extremes = {
    normal: '设计内容',
    username: '长用户名',
    item: '长道具名',
    digits: '大数值',
    subtitle: '多行字幕'
  };
  const varTypes = {
    literal: '示例值',
    data: '显示数据',
    current: '当前值',
    max: '上限',
    name: '胶囊名称',
    icon: '素材图标',
    key: '操作按键'
  };
  const copyOf = (c, o) => find(c.design.uiCopyLinks, o?.copyId);
  const writingIndex = (state) => state.writing && window.GW?.index?.(state.writing);
  function copyUsage(state) {
    const result = new Map();
    U.references([state.uiDesign, U.plans(state)], (kind, id) => {
      if (kind === 'uiCopyLinks') result.set(id, (result.get(id) || 0) + 1);
    });
    return result;
  }
  function types(c) {
    const p = U.preview(c),
      t = { ...p.types, ...c.settings.types };
    const language =
      find(c.design.uiLanguages, t.languageId) || c.design.uiLanguages.find((v) => v.locale === p.language);
    const locale =
      language?.locale || p.language || c.readback?.locale || c.state.writing?.language || 'zh-CN';
    const direction = language?.direction || (/^(ar|fa|he|ur)(-|$)/i.test(locale) ? 'rtl' : 'ltr');
    return {
      edition: 'formal',
      growth: 0,
      stress: 'normal',
      ...t,
      locale,
      language,
      direction,
      mirror: t.mirror ?? language?.mirror ?? false
    };
  }
  // Only the writing workspace can resolve approvals and confirm individual placements.
  function resolveCopy(c, link, t = types(c)) {
    const saved = link?.id && find(c.formalCopy || c.readback?.copy, link.id);
    if (saved) {
      const input = c.settings.input || 'touch';
      const short = saved.shortByInput?.[input];
      return {
        ...saved,
        ...saved.byInput?.[input],
        ...(short && { shortParts: short.parts, shortGap: short.gap }),
        shortRevision: saved.shortId ? { id: saved.shortId } : undefined
      };
    }

    const state = c.state,
      w = state.writing,
      idx = writingIndex(state);
    const usage = idx?.usages.get(link?.usageId);
    const entryId = usage ? usage.entryId : link?.entryId;
    const entry = idx?.entries.get(entryId);
    const variant = link?.variant || 'default';
    const problem = (status) => ({ missing: true, status, approved: false, entry, usage, locale: t.locale });
    if (!link) return problem('未关联文案');
    if (!entryId) return problem('待撰写');
    if (!entry) return problem(idx ? '未找到文案条目' : '缺少工程文案库');
    if (entry.deleted || entry.archived || usage?.archived) return problem('文案或使用位置已归档');
    const formal = idx.formal(entryId, t.locale, variant);
    const latest = idx.newest(entryId, t.locale, variant);
    const candidate = idx.revisions.get(t.revisionId || link.revisionId);
    const matches =
      candidate &&
      candidate.entryId === entryId &&
      candidate.lang === t.locale &&
      candidate.variant === variant;
    const chosen =
      t.edition === 'latest'
        ? latest
        : t.edition === 'candidate'
          ? matches
            ? candidate
            : undefined
          : formal;
    const revision = chosen || formal || idx.formal(entryId, w.language, variant);
    const short = link.shortVariant && idx.formal(entryId, t.locale, link.shortVariant);
    const gap = usage
      ? window.GW.gap?.(state, usage, idx, t.locale, variant) || ''
      : link.usageId
        ? '缺少使用位置'
        : '使用位置未关联';
    const approved = !!chosen && chosen.id === formal?.id;
    const missing = !chosen;
    const status = missing
      ? t.edition === 'candidate'
        ? '缺少指定候选'
        : t.locale !== w.language
          ? '缺少译文'
          : '尚无正式稿'
      : approved
        ? '正式稿'
        : '仅作试排';
    return {
      status,
      entry,
      usage,
      formal,
      revision,
      latest,
      approved,
      missing,
      gap,
      locale: t.locale,
      text: revision?.text,
      short: short?.text,
      shortRevision: short,
      shortGap: short && usage ? window.GW.gap?.(state, usage, idx, t.locale, link.shortVariant) : '',
      fallback: missing && !!revision,
      changed: !!formal && !!latest && formal.id !== latest.id
    };
  }
  function embeddedStatus(c, ref) {
    const data = resolveCopy(c, ref, {
      locale: ref.lang || c.state.writing?.language || 'zh-CN',
      edition: 'formal'
    });
    const actual = writingIndex(c.state)?.revisions.get(ref.revisionId);
    const stale = !!data.formal && ref.revisionId !== data.formal.id;
    return {
      ...data,
      actual,
      stale,
      status: data.missing
        ? data.status
        : !actual
          ? '缺少素材所用版本'
          : stale
            ? '素材中的文案已过期'
            : data.gap || '使用当前正式稿'
    };
  }
  function tokens(c, link, a = {}) {
    const result = Object.create(null);
    const set = (key, v) => {
      if (v != null && v !== '') result[key] = { text: String(v) };
    };
    set('current', a.display?.raw.current);
    set('max', a.display?.raw.max);
    for (const v of link?.variables || []) {
      const item = find(c.state.items, v.capsuleId);
      if (v.kind === 'literal') set(v.key, v.value);
      if (v.kind === 'name') set(v.key, item?.title);
      if (v.kind === 'current' || v.kind === 'max') set(v.key, a.display?.raw[v.kind]);
      if (v.kind === 'data') {
        const display = find(c.design.uiDisplays, v.displayId);
        if (display) {
          const read = U.displayResult(c, display, a);
          if (!read.errors.length) set(v.key, read.text);
        }
      }
      if (v.kind === 'icon') {
        const image = find(c.design.uiAssets, v.assetId);
        if (U.fileFor(c.state, image)) result[v.key] = { text: image.name, kind: 'icon', assetId: image.id };
      }
      if (v.kind === 'key' && v.capsuleId) {
        const m = U.mappingFor?.(c);
        const row = m?.rows?.find(
          (r) => r.platform === (c.settings.input || 'touch') && r.targets.includes(v.capsuleId)
        );
        if (row) result[v.key] = { kind: 'key', text: U.describeInput(m, row) };
      }
    }
    return result;
  }
  function playerText(c, o) {
    const link = copyOf(c, o);
    if (!link) return;
    const data = resolveCopy(c, link);
    return U.textRuns(data.text || link.sample || o.text || '', {
      parts: data.parts,
      tokens: data.parts ? undefined : tokens(c, link)
    }).plain;
  }
  function checkTypes(t) {
    if (t == null) return;
    check(
      U.plain(t) &&
        (!('mirror' in t) || typeof t.mirror === 'boolean') &&
        (!t.edition || Object.hasOwn(editions, t.edition)) &&
        (!t.stress || Object.hasOwn(extremes, t.stress)) &&
        [0, 30, 50, 100].includes(t.growth ?? 0),
      '语言试排设置无效'
    );
  }
  U.validators.push(({ uiDesign: d }) => {
    for (const lang of d.uiLanguages) {
      check(
        typeof lang.locale === 'string' && /^[a-z]{2,8}(-[a-z0-9]{1,8})*$/i.test(lang.locale),
        '语言代码无效'
      );
      check(!lang.direction || ['ltr', 'rtl'].includes(lang.direction), '文字方向无效');
      if (lang.fonts)
        check(
          Array.isArray(lang.fonts) && lang.fonts.every((v) => find(d.uiAssets, v.fontId)?.kind === '字体'),
          '字体列表无效'
        );
    }
    for (const a of d.uiAssets)
      if (a.copyRefs)
        check(
          Array.isArray(a.copyRefs) &&
            a.copyRefs.every(
              (r) =>
                U.plain(r) &&
                typeof r.entryId === 'string' &&
                typeof r.revisionId === 'string' &&
                typeof r.lang === 'string'
            ),
          '素材内文案引用无效'
        );
    for (const p of d.uiPreviews) checkTypes(p.types);
    for (const o of d.uiCopyLinks) {
      const fit = o.fit;
      check(
        U.plain(fit) &&
          Array.isArray(fit.order) &&
          fit.order.length &&
          fit.order.every((v) => Object.hasOwn(U.fitting, v)),
        '文字适配顺序无效'
      );
      for (const k of ['lines', 'min', 'maxW', 'maxH'])
        if (k in fit)
          check(
            Number.isFinite(fit[k]) && fit[k] > 0 && (k !== 'lines' || Number.isInteger(fit[k])),
            '文字适配范围无效'
          );
      for (const k of ['entryId', 'usageId', 'variant', 'shortVariant', 'revisionId', 'feedback', 'sample'])
        if (k in o) check(typeof o[k] === 'string', '文案引用字段无效');
      if ('limit' in o) check(Number.isInteger(o.limit) && o.limit >= 0, '文案长度限制无效');
      if (o.variables)
        check(
          Array.isArray(o.variables) &&
            o.variables.every(
              (v) =>
                U.plain(v) &&
                typeof v.key === 'string' &&
                !!v.key &&
                Object.hasOwn(varTypes, v.kind) &&
                (!('value' in v) || ['string', 'boolean', 'number'].includes(typeof v.value))
            ) &&
            new Set(o.variables.map((v) => v.key)).size === o.variables.length,
          '文案变量无效或重名'
        );
    }
  });
  Object.assign(U, {
    editions,
    extremes,
    varTypes,
    copyOf,
    copyUsage,
    writingIndex,
    types,
    resolveCopy,
    embeddedStatus,
    tokens,
    playerText,
    checkTypes
  });
});

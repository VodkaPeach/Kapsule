'use strict';
(() => {
  const G = window.GW,
    { check, valid, id } = G;
  const canonical = (v) => window.WorkspaceIO.canonical(v);
  const stages = { active: '已启用', planned: '计划中', retired: '已停用' };
  const directions = { auto: '按语言', ltr: '从左向右', rtl: '从右向左' };
  const defaultName = (code) => {
    if (code === 'zh-CN') return '简体中文';
    if (code === 'zh-TW') return '繁体中文（台湾）';
    try {
      return new Intl.DisplayNames(['zh-CN'], { type: 'language' }).of(code) || code;
    } catch {
      return code;
    }
  };
  const defaultRow = (code) => ({
    id: code,
    name: defaultName(code),
    stage: 'active',
    media: [],
    direction: 'auto',
    font: '',
    size: 0
  });
  function parseLocale(input) {
    check(valid(input?.id), '请指定语言代码');
    const row = G.recordFields(input, defaultRow(input.id));
    let code;
    try {
      code = Intl.getCanonicalLocales(row.id)[0];
    } catch {}
    check(
      code && valid(row.name) && Object.hasOwn(stages, row.stage) && Object.hasOwn(directions, row.direction),
      '请填写有效的语言名称和地区代码，例如 en-US'
    );
    check(
      row.media.every(valid) &&
        (!row.size || (row.size >= 8 && row.size <= 160)) &&
        !/["';{}()<>\\\n\r]/u.test(row.font) &&
        row.font.length < 120,
      '请检查媒介、字体和字号'
    );
    row.media = G.strings(row.media);
    return row;
  }
  G.collections.push('locales', 'localeOffers');
  function locale(t, input, { primary = false } = {}) {
    const row = parseLocale({ ...t.idx.locales.get(input.id), ...input });
    const w = t.w;
    check(
      !w.locales.some(
        (a) => a.id !== row.id && Intl.getCanonicalLocales(a.id)[0] === Intl.getCanonicalLocales(row.id)[0]
      ),
      '已存在同一语言和地区'
    );
    if (primary && row.id !== w.language) {
      check(!w.revisions.length, '已有原文，请保留原文语言，另加译入语言');
      w.language = row.id;
    }
    if (row.id === w.language) check(row.stage === 'active', '原文语言须保持启用');
    return t.write('locales', row);
  }
  function languages(w) {
    const rows = new Map(w.locales.map((o) => [o.id, o]));
    const primary = rows.get(w.language) || defaultRow(w.language);
    rows.delete(w.language);
    return [primary, ...rows.values()];
  }
  function supportsLanguage(w, lang, media = '', idx = G.index(w)) {
    const row = idx.locales.get(lang);
    if (!row) return lang === w.language;
    return (
      row.stage === 'active' && (!row.media.length || !media || media === 'all' || row.media.includes(media))
    );
  }
  function languageStyle(w, lang, idx = G.index(w)) {
    const locale = idx.locales.get(lang);
    const rtl = /^(ar|fa|ur|he|ps|yi|dv|ku-Arab|az-Arab|ug|syr)\b/i.test(lang);
    const dir = locale && locale.direction !== 'auto' ? locale.direction : rtl ? 'rtl' : 'ltr';
    return { dir, font: locale?.font || '', size: locale?.size || 0, lang };
  }
  function languagePreview(p, entryId, lang, variant = 'default', mode = 'preview') {
    const idx = G.index(p.writing);
    const r =
      mode === 'release' ? idx.formal(entryId, lang, variant) : G.working(idx, entryId, lang, variant);
    if (r)
      return {
        revision: r,
        label: idx.status(r) === 'approved' ? '正式稿' : G.labels[idx.status(r)],
        fallback: false
      };
    const original = idx.formal(entryId, p.writing.language, variant);
    return mode !== 'release' && original
      ? { revision: original, label: '缺少译文 · 预览回退原文', fallback: true }
      : { revision: null, label: '缺少正式译文', fallback: false };
  }
  // Imported locale plans cannot change which languages must ship. Adoption is local.
  G.adapters.set('locales', {
    export: (p, scope) => (scope === 'all' ? p.writing.locales : []),
    preview({ t, d, row, add }) {
      const value = parseLocale(row.value),
        old = t.idx.locales.get(value.id);
      check(
        d.scope === 'all' && !row.entryId && row.id === 'locales/' + value.id,
        '语言设置超出范围或标识无效'
      );
      if (
        canonical(old) === canonical(value) ||
        t.w.localeOffers.some((v) => canonical(v.value) === canonical(value))
      )
        return;
      add(
        'materials',
        row,
        old,
        value,
        () => t.write('localeOffers', { id: id('language'), value, at: t.now, state: 'pending' }),
        {
          label: '建议语言 · ' + value.name,
          conflict: !!old,
          message: '接收后请在语言设置中核对，现行交付范围保持不变。'
        }
      );
    }
  });
  function adoptLocale(t, k, { ignore = false } = {}) {
    const a = t.idx.localeOffers.get(k);
    check(a?.state === 'pending', '未找到待核对的语言设置');
    if (!ignore) locale(t, a.value);
    t.write('localeOffers', { ...a, state: ignore ? 'ignored' : 'adopted' });
  }
  G.features.push({
    validate(p) {
      const w = p.writing,
        seen = new Set();
      for (const v of w.locales) {
        const row = parseLocale(v),
          code = Intl.getCanonicalLocales(v.id)[0];
        check(
          !seen.has(code) && canonical(v) === canonical(row) && (v.id !== w.language || v.stage === 'active'),
          '语言配置重复或无效'
        );
        seen.add(code);
      }
      for (const a of w.localeOffers)
        check(
          ['pending', 'adopted', 'ignored'].includes(a.state) &&
            canonical(a.value) === canonical(parseLocale(a.value)),
          '语言建议无效'
        );
    }
  });
  Object.assign(G, {
    languages,
    languageStyle,
    languagePreview,
    locale,
    localeStages: stages,
    localeDirections: directions,
    supportsLanguage,
    defaultLocale: defaultRow,
    adoptLocale,
    taskLanguages: (c) =>
      languages(c.w)
        .filter((row) => row.id !== c.w.language && row.stage === 'active')
        .map((r) => [r.id, r.name])
  });
})();

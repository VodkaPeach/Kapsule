'use strict';
(() => {
  const G = window.GW,
    { check, valid, plain, recordFields: fields } = G;
  const defaults = {
    width: 320,
    height: 88,
    font: 18,
    family: 'system-ui',
    scale: 100,
    minFont: 12,
    lines: 3,
    seconds: 0,
    rate: 8,
    bg: '#15282e',
    color: '#f0fbfc',
    noEllipsis: false,
    wrap: true,
    sheet: '',
    node: '',
    plan: '',
    game: '',
    device: '',
    rotated: false
  };
  function layoutSettings(v = {}) {
    const a = fields(v, defaults);
    for (const [k, lo, hi] of [
      ['width', 1, 8192],
      ['height', 1, 8192],
      ['scale', 10, 500],
      ['font', 1, 500],
      ['minFont', 0, 500],
      ['lines', 1, 999],
      ['rate', 1, 1000],
      ['seconds', 0, 86400]
    ])
      check(a[k] >= lo && a[k] <= hi, '尺寸、字号、行数或阅读时长超出范围');
    check(
      /^#[0-9a-f]{6}$/i.test(a.bg) &&
        /^#[0-9a-f]{6}$/i.test(a.color) &&
        valid(a.family) &&
        !/["';{}()<>\\]/u.test(a.family),
      '颜色或字体名称无效'
    );
    return a;
  }
  function projectLayout(p, settings = {}, lang = p.writing?.language) {
    const a = layoutSettings(settings),
      notes = [];
    const layout = { ...a, notes, source: 'simulation', caption: '模拟排版', boxes: [] };
    if (a.sheet || a.node) {
      const U = window.UID;
      try {
        check(U && p.uiDesign, '缺少界面设计模块');
        const c = U.context(p, { ...a });
        check(
          c.sheet?.id === a.sheet &&
            (!a.game || c.game?.id === a.game) &&
            (!a.plan || c.scheme?.id === a.plan) &&
            (!a.device || c.device || Object.hasOwn(U.presets, a.device)),
          '界面方案、设备或场景已失效'
        );
        const screen = U.screen(c);
        const nodes = U.ordered?.(c) || U.visibleNodes(c);
        const target = nodes.find((n) => U.viewId(c, n) === a.node);
        check(target, '当前场景找不到该组件');
        const dest = U.project(c, target, screen);
        const bounds = U.bounds(dest);
        const overlap = (b) => bounds[0] < b[2] && b[0] < bounds[2] && bounds[1] < b[3] && b[1] < bounds[3];
        if (dest.hidden || dest.alpha === 0) notes.push('当前组件已隐藏');
        if (bounds[0] < 0 || bounds[1] < 0 || bounds[2] > screen.w || bounds[3] > screen.h)
          notes.push('组件超出屏幕');
        for (const n of nodes) {
          const d = U.project(c, n, screen);
          if (d.hidden || d.alpha === 0) continue;
          const rect = U.bounds(d);
          layout.boxes.push({ rect, selected: n === target, type: n.type });
          if (
            n !== target &&
            n.type !== '容器' &&
            overlap(rect) &&
            (d.z ?? nodes.indexOf(n)) >= (dest.z ?? nodes.indexOf(target))
          )
            notes.push('可能被上层组件遮挡 · ' + (n.label || n.type));
        }
        Object.assign(layout, {
          width: dest.w,
          height: dest.h,
          font: dest.font || a.font,
          family: { mono: 'monospace', sans: 'sans-serif', serif: 'serif' }[dest.family] || a.family,
          source: 'design',
          screen: { w: screen.w, h: screen.h },
          caption: [
            c.sheet.name,
            c.game?.name || '通用场景',
            target.label || target.type,
            c.device?.name || a.device
          ]
            .filter(Boolean)
            .join(' · ')
        });
        if (!dest.font) notes.push('组件未指定字号，使用模拟值');
      } catch (e) {
        notes.push(e.message + '，改用模拟容器');
      }
    }
    const style = p.writing && G.languageStyle?.(p.writing, lang);
    if (style) {
      layout.dir = style.dir;
      layout.family = style.font || layout.family;
      layout.font = style.size || layout.font;
    }
    layout.size = (layout.font * layout.scale) / 100;
    if (layout.size < a.minFont) notes.push('缩放后的字号低于 ' + a.minFont + ' px');
    return layout;
  }
  function environment(raw = {}) {
    const v = { values: {} };
    for (const key of ['model', 'platform', 'scene'])
      if (Object.hasOwn(raw, key) && typeof raw[key] === 'string') v[key] = raw[key];
    if (v.platform) check(Object.hasOwn(G.platforms, v.platform), '设备类型无效');
    for (const [k, val] of Object.entries(raw.values || {})) {
      check(valid(k) && (typeof val === 'string' || Number.isFinite(val)), '预览输入格式无效');
      v.values[k] = val;
    }
    return v;
  }
  function normalize(v) {
    const row = fields(v, {
      id: '',
      entryId: '',
      name: '',
      lang: 'zh-CN',
      variant: 'default',
      formal: false,
      expected: '',
      checkText: false,
      required: false
    });
    check(valid(row.name) && valid(row.lang) && valid(row.variant), '用例名称、语言或表达无效');
    check(!row.required || row.formal, '交付前必查的用例应使用正式稿');
    return { ...row, env: environment(v.env), settings: layoutSettings(v.settings) };
  }
  const previewCase = G.material('previewCases', '预览用例', { normalize, copy: null });
  G.collections.push('caseRuns');
  function evaluateCase(p, test, measure) {
    const idx = G.index(p.writing);
    const r = test.formal
      ? idx.formal(test.entryId, test.lang, test.variant)
      : G.working(idx, test.entryId, test.lang, test.variant);
    const view = r ? G.renderCopy(p, r, test.env, idx) : null;
    const layout = projectLayout(p, test.settings, test.lang);
    const text = view?.text || '';
    const notes = [...layout.notes];
    const metric = measure?.(text, layout, r?.lang);
    if (!r) notes.push(test.formal ? '尚无正式稿' : '尚无正文');
    else
      for (const v of view.signals)
        if (v.level === 'block' || v.hold || /缺少.*输入/.test(v.message)) notes.push(v.message);
    if (test.checkText && test.expected !== text) notes.push('与预期文案不同');
    if (metric?.notes) notes.push(...metric.notes);
    const signature = window.WorkspaceIO.fingerprint([
      test,
      r?.id || '',
      r && G.masterBasis?.(p, r, idx),
      text,
      layout,
      view?.trace,
      view?.signature,
      view?.mappings,
      view?.dependencies.map((d) => d.id)
    ]);
    return {
      caseId: test.id,
      entryId: test.entryId,
      signature,
      revisionId: r?.id || '',
      passed: notes.length ? false : metric ? true : null,
      notes,
      metric: metric || null,
      text,
      layout,
      view
    };
  }
  function recordCase(t, key, result) {
    const test = t.idx.previewCases.get(key);
    check(
      test && result.caseId === key && evaluateCase(t.project, test).signature === result.signature,
      '用例输入或稿件已变化，请重跑'
    );
    check(typeof result.passed === 'boolean' && result.metric, '请在本机完成排版测量');
    const { entryId, caseId, revisionId, metric, text, notes, signature, passed } = result;
    return t.write('caseRuns', {
      id: G.id('case-run'),
      at: t.now,
      entryId,
      caseId,
      revisionId,
      metric,
      text,
      notes,
      signature,
      passed
    });
  }
  function caseState(p, test) {
    const last = p.writing.caseRuns.findLast((v) => v.caseId === test.id);
    if (!last) return '未运行';
    if (last.signature !== evaluateCase(p, test).signature) return '需重跑';
    return last.passed ? '通过' : '待处理';
  }
  G.features.push({
    validate(p) {
      for (const r of p.writing.caseRuns)
        check(
          valid(r.entryId) &&
            valid(r.at) &&
            valid(r.caseId) &&
            valid(r.signature) &&
            typeof r.text === 'string' &&
            typeof r.passed === 'boolean' &&
            plain(r.metric) &&
            Array.isArray(r.notes) &&
            r.notes.every((k) => typeof k === 'string'),
          '预览结果无效'
        );
    },
    gap(p, u, r, idx) {
      for (const test of G.related(idx, 'previewCases', r.entryId))
        if (test.required && r.lang === test.lang && r.variant === test.variant) {
          const state = caseState(p, test);
          if (state !== '通过') return '必查预览' + state + ' · ' + test.name;
        }
    }
  });
  Object.assign(G, {
    layoutSettings,
    projectLayout,
    environment,
    previewCase,
    evaluateCase,
    recordCase,
    caseState
  });
})();

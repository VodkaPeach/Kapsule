'use strict';
(() => {
  const U = window.UID,
    { find, check } = U;
  const formats = {
    html: '离线交互稿 · HTML',
    engine: '通用引擎数据 · JSON',
    pdf: '设计文档 · PDF',
    md: '设计文档 · Markdown',
    png: '效果图 · PNG',
    svg: '矢量图 · SVG',
    xlsx: '工作簿 · XLSX',
    csv: '明细表 · CSV',
    workspace: '继续编辑 · 工作区 JSON',
    bundle: '整套交付 · ZIP'
  };
  const options = {
    mode: { draft: '草稿', formal: '正式交付' },
    layout: { rules: '保留继承与覆盖', resolved: '展开生效布局' },
    images: { scene: '界面效果图', flow: '流程图', both: '效果图和流程图' },
    background: { game: '游戏底图', flat: '纯色衬底', transparent: '透明背景' }
  };
  const flags = ['embed', 'legacyImages', 'safe', 'hits', 'all'];
  U.register(
    'uiDeliveries',
    '界面交付设置',
    ['situations'],
    ['format', 'width', ...Object.keys(options), ...flags, 'notes']
  );
  const widths = [800, 1200, 1600, 1920, 2400, 2560, 3200, 3840, 4096];
  function choice(c) {
    const v = U.situations(c, {})[0];
    const flow = U.activeFlow(c);
    v.model = c.settings.model || U.controllerModel?.() || 'Xbox';
    if (flow) v.flowId = flow.id;
    if (c.settings.theme) v.themeId = c.settings.theme;
    const t = U.types(c);
    for (const k of ['edition', 'growth', 'stress']) if (t[k] != null) v[k] = t[k];
    return v;
  }
  function newDelivery(c, opts = {}) {
    return {
      id: U.uid(),
      name: c.sheet?.name || '界面设计',
      format: 'html',
      width: 1920,
      mode: 'draft',
      layout: 'rules',
      images: 'scene',
      background: 'game',
      embed: true,
      legacyImages: false,
      safe: false,
      hits: false,
      all: false,
      situations: [choice(c)],
      ...structuredClone(opts)
    };
  }
  function deliveryDraft(c) {
    const opt = newDelivery(c);
    const p = c.settings.walk?.preview || c.settings.preview;
    if (!p) return { c, opt };
    const fields = U.records.uiPreviews.optional;
    const snapshot = structuredClone(U.keep(p, fields));
    const walk = c.settings.walk;
    if (walk) {
      delete snapshot.page;
      snapshot.stack = walk.stack
        .filter((f) => f.pageId)
        .map((f) => U.keep(f, ['pageId', 'originPageId', 'focus', 'tab', 'filter']));
    }
    const saved = find(c.design.uiPreviews, c.settings.previewId);
    if (JSON.stringify(snapshot) === JSON.stringify(U.keep(saved || {}, fields))) return { c, opt };
    const temporary = { id: U.uid(), name: opt.name + ' · ' + (walk ? '走查画面' : '临时预览'), ...snapshot };
    const design = { ...c.design, uiPreviews: [...c.design.uiPreviews, temporary] };
    opt.situations[0].previewId = temporary.id;
    return { c: { ...c, design, state: { ...c.state, uiDesign: design } }, opt, temporary };
  }
  // The acknowledgement is only for this download. It must never travel with a reusable preset.
  const deliveryPreset = (opt) => ({ ...opt, legacyImages: false });
  function saveDelivery(c, opt, temporary) {
    validate(opt);
    if (
      temporary &&
      opt.situations.some((t) => t.previewId === temporary.id) &&
      !find(c.design.uiPreviews, temporary.id)
    )
      c.design.uiPreviews.push(structuredClone(temporary));
    const existing = find(c.design.uiDeliveries, opt.id);
    const copy = structuredClone(deliveryPreset(opt));
    if (existing) Object.assign(existing, copy);
    else c.design.uiDeliveries.push(copy);
  }
  function validate(opt) {
    check(
      opt.name?.trim() && Array.isArray(opt.situations) && opt.situations.length,
      '交付需要名称和至少一个画面'
    );
    check(!opt.format || Object.hasOwn(formats, opt.format), '交付格式无效');
    if (opt.width != null) check(widths.includes(opt.width), '交付宽度无效');
    for (const [k, list] of Object.entries(options))
      if (k in opt) check(Object.hasOwn(list, opt[k]), '交付选项无效');
    for (const k of flags) if (k in opt) check(typeof opt[k] === 'boolean', '交付开关无效');
    if ('notes' in opt) check(typeof opt.notes === 'string', '交付说明无效');
    const keys = [
      'sheetRef',
      'planRef',
      'gameRef',
      'deviceRef',
      'device',
      'flowId',
      'themeId',
      'previewId',
      'pageId',
      'languageId',
      'input',
      'rotated',
      'growth',
      'edition',
      'stress',
      'model'
    ];
    for (const v of opt.situations) {
      check(
        U.plain(v) &&
          Object.keys(v).every(
            (k) =>
              keys.includes(k) &&
              (k === 'rotated'
                ? typeof v[k] === 'boolean'
                : k === 'growth'
                  ? typeof v[k] === 'number'
                  : typeof v[k] === 'string')
          ),
        '交付画面引用无效'
      );
      check(!v.input || ['touch', 'keyboard', 'gamepad'].includes(v.input), '交付输入方式无效');
      check(!v.model || ['Xbox', 'Switch Pro', 'PlayStation'].includes(v.model), '交付手柄型号无效');
      U.checkTypes(v);
    }
  }
  U.validators.push(({ uiDesign }) => {
    for (const opt of uiDesign.uiDeliveries) {
      validate(opt);
      check(!opt.legacyImages, '交付设置不能保存本次图片分发许可，请在导出时确认');
    }
  });
  const triggerOwners = new Set(['uiFlows', 'uiPages', 'uiRoutes', 'uiDisplays', 'uiPlans', 'plans']);
  function related(a, has, add) {
    // Global transitions are not owned by a flow. Only follow their destinations from a selected origin.
    for (const r of a.uiRoutes || []) {
      if (r.flowId || r.disabled || !has('gameScenes', r.gameRef)) continue;
      if (has('uiPages', r.fromPageId) && has('uiPages', r.originPageId)) add('uiRoutes', r.id);
    }
    for (const k of ['uiFeedback', 'uiLessons', 'uiCases'])
      for (const r of a[k] || []) {
        if (has(k, r.id)) continue;
        if (r.trigger === 'action' && !has('items', r.capsuleId)) continue;
        let relevant = true;
        U.references(r, (kind, id) => {
          if (triggerOwners.has(kind) && !has(kind, id)) relevant = false;
        });
        if (relevant) add(k, r.id);
      }
  }
  function deliveryState(workspace) {
    const d = Object.fromEntries(U.collections.map((k) => [k, workspace[k] || []]));
    const values = (list, field) => Object.fromEntries(list.map((v) => [v.id, v[field]]));
    const media = workspace.media || [],
      items = workspace.items || [];
    const controls = {
      plans: workspace.plans || [],
      media: values(
        media.filter((v) => v.data),
        'data'
      ),
      missing: values(
        media.filter((v) => !v.data),
        'name'
      ),
      mediaNames: values(media, 'name'),
      colors: values(
        items.filter((v) => v.mappingColor),
        'mappingColor'
      )
    };
    return { uiDesign: d, items, groups: workspace.groups || [], controls };
  }
  function allowedFiles(data, opt, problems, assets) {
    const pending = (type, message, detail) =>
      problems.push({ type, message, ...detail, severity: '提示', result: '未验证' });
    const entries = new Map();
    const restricted = new Set(
      assets.filter((a) => a.mediaId && a.distribute !== true).map((a) => a.mediaId)
    );
    for (const a of data.uiAssets) {
      const key = a.mediaId ? 'media' : 'uiFiles',
        id = a.mediaId || a.fileId;
      const t = JSON.stringify([key, id]);
      if (!entries.has(t)) entries.set(t, []);
      entries.get(t).push(a);
      delete a.notes;
    }
    for (const kind of ['media', 'uiFiles'])
      for (const row of data[kind]) {
        const users = entries.get(JSON.stringify([kind, row.id])) || [];
        const permitted =
          !(kind === 'media' && restricted.has(row.id)) &&
          (users.length
            ? users.every((a) => a.distribute === true)
            : kind === 'media' && (opt.legacyImages || (U.wreck && row.data === U.wreck)));
        const what = users.length ? users : [null];
        if (!row.data)
          for (const a of what)
            pending('缺失素材', (a?.name || row.name) + ' · 未找到原文件', { assetId: a?.id, file: row.id });
        else if (!permitted || !opt.embed) {
          delete row.data;
          for (const a of what)
            pending(
              '分发',
              (a?.name || row.name) + (permitted ? ' · 只交付引用' : ' · 未确认分发许可，仅保留引用'),
              { assetId: a?.id, file: row.id }
            );
        }
      }
  }
  function deliverySlice(c, opt, problems = []) {
    const X = window.WorkspaceIO;
    const state = { ...c.state, uiDesign: { ...c.design, uiDeliveries: [deliveryPreset(opt)] } };
    const args = opt.all ? {} : { scope: 'uiDeliveries', ids: [opt.id] };
    const data = X.exportData(state, 'ui', {
      ...args,
      source: state.exchange?.source || X.currentSource?.() || U.uid()
    });
    data.name = opt.name;
    for (const p of data.plans) delete p.reviews;
    for (const item of data.items) for (const field of ['notes', 'summary']) delete item[field];
    for (const r of data.uiCopyLinks) delete r.feedback;
    allowedFiles(data, opt, problems, c.design.uiAssets);
    const clean = deliveryState(data);
    return { workspace: data, state: clean };
  }
  function frameContext(state, v, trial) {
    const c = U.contextFor(state, v);
    c.settings.flowId = v.flowId;
    if (v.model) {
      c.settings.model = v.model;
      c.mapping = U.mappingFor(c);
    }
    if (v.themeId) c.settings.theme = v.themeId;
    if (v.stress) c.settings.types.stress = v.stress;
    c.trial = trial;
    return c;
  }
  function missingFrame(state, v) {
    const gone = U.missingContext(state, v);
    if (v.flowId && !find(state.uiDesign.uiFlows, v.flowId)) gone.push('界面流程');
    if (v.themeId && !find(state.uiDesign.uiThemes, v.themeId)) gone.push('主题');
    return gone;
  }
  Object.assign(U, {
    deliveryFormats: formats,
    deliveryOptions: options,
    deliveryWidths: widths,
    newDelivery,
    deliveryDraft,
    deliveryPreset,
    saveDelivery,
    validateDelivery: validate,
    deliveryChoice: choice,
    deliveryRelated: related,
    deliveryState,
    deliverySlice,
    frameContext,
    missingFrame
  });
})();

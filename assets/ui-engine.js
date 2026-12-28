'use strict';
(() => {
  const U = window.UID,
    { find, keep, strip } = U;
  const omitPrivate = (key, value) =>
    ['authorNotes', 'reviews', 'notes', 'feedback', 'history', 'temporary', 'engineRefs'].includes(key)
      ? undefined
      : value;
  const readable = (data) => JSON.parse(JSON.stringify(data, omitPrivate));
  // Freeze only the approved render, never the editor's variable overrides or private authoring data.
  function approvedParts(c, revision, interactive = false) {
    const G = window.GW;
    if (!G?.renderCopy) return { gap: '无法核验文案变量', parts: [] };
    const parts = [];
    const env = { scene: c.scene, platform: c.settings.input || 'touch', model: c.settings.model };
    const view = G.renderCopy(c.state, revision, env, G.index(c.state.writing), parts);
    const issue = view.signals.find((s) => s.hold);
    const trial = view.trace.find((v) => v.simulated);
    const controls = view.variables.filter((v) => ['key', 'action'].includes(v.type));
    if (controls.some((v) => v.plan !== c.scheme?.id))
      return { gap: '操作提示和交付画面的控制方案不同', parts: [] };
    const result = issue || trial
      ? { gap: issue?.message || '需在游戏中核对变量「' + trial.name + '」', parts: [] }
      : { gap: '', parts };
    if (interactive && controls.length) {
      // The offline reader can switch inputs without carrying the project's writing library.
      result.byInput = {};
      for (const input of ['touch', 'keyboard', 'gamepad']) {
        if (input === env.platform) continue;
        result.byInput[input] = approvedParts({ ...c, settings: { ...c.settings, input } }, revision);
      }
    }
    return result;
  }
  function copyRecord(c, link, formal = false, interactive = false) {
    const r = U.resolveCopy(c, link, formal ? { ...U.types(c), edition: 'formal' } : undefined);
    const record = {
      id: link.id,
      entryId: r.entry?.id || link.entryId,
      usageId: link.usageId,
      variant: link.variant,
      ...keep(r, [
        'locale',
        'status',
        'gap',
        'approved',
        'text',
        'missing',
        'fallback',
        'changed',
        'short',
        'shortGap'
      ]),
      revisionId: r.revision?.id,
      formalId: r.formal?.id,
      shortId: r.shortRevision?.id
    };
    if (formal) {
      record.parts = [];
      if (r.approved && !r.gap) {
        Object.assign(record, approvedParts(c, r.revision, interactive));
        if (r.shortRevision && !r.shortGap) {
          const short = approvedParts(c, r.shortRevision, interactive);
          record.shortParts = short.parts;
          record.shortGap = short.gap;
          if (short.byInput) record.shortByInput = short.byInput;
        }
      }
    }
    return record;
  }
  function freezeCopy(c, source, interactive = false) {
    // The selected UI slice may omit a capsule read only by a writing variable.
    const full = { ...c, state: source };
    c.formalCopy = c.design.uiCopyLinks.map((link) => copyRecord(full, link, true, interactive));
  }
  function valueRecords(c, rows) {
    return c.design.uiDisplays.map((source) => {
      const layer = rows.find((r) => r.a.displayId === source.id);
      const result = layer?.a.display || U.displayResult(c, source);
      return {
        id: source.id,
        name: source.name,
        ...keep(result, ['raw', 'readings', 'ratio', 'text', 'errors'])
      };
    });
  }
  function layerData(c, { n, a, i, id }) {
    const owner = U.nodeOwner(c, n);
    const item = strip(a, [
      'copy',
      'print',
      'map',
      'runtime',
      'ref',
      'arranged',
      'variantOmitted',
      'activeStates',
      'overrides',
      'ownProps'
    ]);
    const { display, interaction } = a;
    const kind = n.pageId ? 'page' : n.hud ? 'hud' : 'control';
    const ownerId = n.pageId || (n.hud ? c.sheet?.id : owner?.id);
    const theta = ((a.angle || 0) * Math.PI) / 180,
      dx = n.hud ? 0 : a.dx || 0,
      dy = n.hud ? 0 : a.dy || 0;
    const region = {
      x: a.x + Math.cos(theta) * dx - Math.sin(theta) * dy,
      y: a.y + Math.sin(theta) * dx + Math.cos(theta) * dy,
      w: n.hud ? a.w : a.hitW || a.w,
      h: n.hud ? a.h : a.hitH || a.h,
      angle: a.angle
    };
    return {
      ...item,
      id: n.id,
      key: id,
      kind,
      ownerId,
      order: i,
      z: a.z ?? i,
      shown:
        !a.hidden &&
        (!a.clipBox || !!U.visibleBounds(a)) &&
        (a.hud || !c.settings.input || c.settings.input === 'touch'),
      hit: region,
      ...(display
        ? { display: keep(display, ['current', 'max', 'text', 'ratio', 'raw', 'readings', 'errors']) }
        : {}),
      ...(interaction ? { interaction } : {}),
      ...(a.print
        ? { text: keep(a.print, ['value', 'full', 'font', 'truncated', 'overflow', 'direction', 'lines']) }
        : {}),
      ...(a.map ? { map: keep(a.map, ['pos', 'angle', 'markers', 'floorId', 'time', 'config']) } : {})
    };
  }
  function dependencies(data) {
    const rows = new Map();
    function add(kind, id, label, need) {
      if (!id) return;
      rows.set(JSON.stringify([kind, id]), { kind, id, label, need });
    }
    for (const display of data.uiDisplays)
      for (const [channel, r] of Object.entries(display.sources)) {
        const name = display.name + ' / ' + U.channels[channel];
        if (r.kind === 'capacity' || r.kind === 'stock')
          add(
            r.kind,
            r.stockId || r.capsuleId || r.subject,
            name,
            '由游戏提供指定库存、持有人、容量及数量变化事件'
          );
        if (r.kind === 'definition' || r.kind === 'binding')
          add(r.kind, r.definitionId || r.bindingId, name, '接入数值计算结果和单位');
        if (r.kind === 'attribute')
          add('attribute', r.objectId || r.capsuleId || r.subject, name, '读取胶囊或实例的「' + r.key + '」');
        if (r.kind === 'input') add('input', r.capsuleId, name, '按生效操作映射显示输入提示');
      }
    for (const r of [...data.uiRoutes, ...data.uiFeedback, ...data.uiLessons.flatMap((l) => l.steps)]) {
      add('event', r.event, r.name || r.event, '游戏触发时发送事件并更新预览变量');
      add('request', r.request, r.name, '接入游戏请求，返回等待、成功或失败');
      add('action', r.capsuleId, r.name, '接入操作动作，并遵循当前页面的输入阻断');
    }
    for (const r of data.uiWorlds) add('world', r.id, r.name, '接入玩家位置、相机、可见性和关卡事件');
    for (const r of data.uiCopyLinks) add('copy', r.id, r.name, '按文案使用位置和版本注入语言及变量');
    for (const f of data.uiFeedback)
      for (const track of f.tracks) {
        if (track.channel === 'sound')
          add('sound', JSON.stringify([f.id, track.id]), track.name, '对接音频播放、声道和字幕，实际试听');
        if (track.channel === 'haptic')
          add('haptic', JSON.stringify([f.id, track.id]), track.name, '适配目标设备的振动能力和用户设置');
      }
    return Array.from(rows.values());
  }
  function bindingRows(c) {
    const m = c.mapping;
    if (!m) return [];
    return m.rows.map((r) => ({
      ...strip(r, ['value', 'notes', 'reviews']),
      description: U.describeInput(m, r)
    }));
  }
  function worldRecords(c) {
    return c.design.uiWorlds
      .filter((r) => !['screen', 'art'].includes(r.mode))
      .map((r) => {
        try {
          const walk = U.worldView(c, r);
          const m = U.mapState(walk, r);
          return { id: r.id, ...m, meters: walk.level.meters || 1 };
        } catch (e) {
          return { id: r.id, error: e.message };
        }
      });
  }
  function freeze(c, v, idx) {
    const screen = U.screen(c);
    const safeArea = {
      x: screen.left,
      y: screen.top,
      w: screen.w - screen.left - screen.right,
      h: screen.h - screen.top - screen.bottom
    };
    const startPageId = v.pageId || U.preview(c).page || '';
    const w = U.startWalk(c, { flowId: v.flowId, startPageId });
    const live = U.walkContext(c, w);
    live.mapping = c.mapping;
    if (live.mapping) live.mapping.layout = live;
    const rows = U.compose(live, screen);
    const expected = U.walkOutcome(c, w);
    const current = U.walkFrame(c, w);
    const order = U.openFrames(live).map((f) => f.pageId);
    const blocked = order.flatMap((pageId) => {
      const by = U.blocked(c, w, pageId);
      return by ? [{ pageId, byPageId: by.id }] : [];
    });
    const interaction = { pageId: current.pageId, focus: current.focus, order, blocked };
    const readings = valueRecords(live, rows);
    const layers = rows.map((r) => layerData(live, r));
    const input = U.types(c);
    return {
      id: 'frame-' + (idx + 1),
      title: U.scenarioTitle(c),
      situation: v,
      screen,
      safeArea,
      locale: input.locale,
      direction: input.direction,
      themeId: c.settings.theme || c.sheet?.themeId,
      background: U.background(c, true),
      bindings: bindingRows(live),
      values: readings,
      worlds: worldRecords(live),
      copy: c.formalCopy || c.design.uiCopyLinks.map((link) => copyRecord(live, link)),
      stack: expected.stack,
      startPageId,
      expected,
      interaction,
      layers,
      context: live,
      rows
    };
  }
  function checkFrame(frame, waivers) {
    const result = U.inspect(frame.context, frame.rows).map((p) => U.checkResult(p, waivers));
    if (!frame.layers.some((l) => l.shown))
      result.push(U.checkResult({ severity: '未验证', type: '内容', message: '此情境没有可见图层' }));
    for (const w of frame.worlds)
      if (w.error) {
        result.push(
          U.checkResult({
            severity: '未验证',
            type: '地图',
            message: find(frame.context.design.uiWorlds, w.id).name + ' · ' + w.error
          })
        );
      }
    for (const r of frame.copy)
      if (!r.approved || r.gap) {
        const link = find(frame.context.design.uiCopyLinks, r.id);
        result.push(
          U.checkResult({
            severity: '未验证',
            type: '文案',
            copyId: r.id,
            message: link.name + ' · ' + (r.approved ? r.gap : r.status)
          })
        );
      }
    return result;
  }
  function* prepareDelivery(c, input) {
    const opt = U.newDelivery(c, input);
    U.validateDelivery(opt);
    const problems = [],
      frames = [],
      checks = [];
    yield { step: '核对范围和素材', current: 0, total: opt.situations.length };
    const { state, workspace } = U.deliverySlice(c, opt, problems);
    if (opt.mode === 'formal') {
      // Editable workspace JSON retains test settings. Runtime designs must not reapply those values.
      state.uiDesign.uiCopyLinks = state.uiDesign.uiCopyLinks.map((link) => strip(link, ['sample', 'variables']));
    }
    const files = [...workspace.media, ...workspace.uiFiles].filter((f) => f.data);
    if (files.length) {
      const verified = yield { step: '读取素材', files, state };
      if (verified) problems.push(...verified);
      else
        problems.push({
          type: '读取素材',
          message: '内嵌文件尚未在浏览器中读取',
          severity: '提示',
          result: '未验证'
        });
    }
    const waivers = new Map(c.design.uiWaivers.map((r) => [r.stamp, r.name]));
    // Operational design data stays in memory only while evaluating references.
    const level = c.state.levelDesign;
    const live = {
      ...state,
      writing: c.state.writing,
      economy: c.state.economy,
      levelDesign: level && { ...level, levelMedia: [] }
    };
    if (level?.levelMedia?.length && state.uiDesign.uiWorlds.some((r) => r.mode === 'map'))
      problems.push({
        type: '地图',
        severity: '提示',
        result: '未验证',
        message: '沿用关卡轮廓与可见标记，未附带关卡图片。请核对地图背景。'
      });
    for (const [i, v] of opt.situations.entries()) {
      yield { step: '核对画面', current: i + 1, total: opt.situations.length };
      const gone = U.missingFrame(live, v);
      if (gone.length) {
        problems.push({
          type: '条件',
          severity: '错误',
          result: '未验证',
          message: '画面 ' + (i + 1) + ' 缺少' + gone.join('、')
        });
        continue;
      }
      const context = U.frameContext(live, v, c.trial);
      if (opt.mode === 'formal') freezeCopy(context, c.state, ['html', 'bundle'].includes(opt.format));
      const frame = freeze(context, v, i);
      frames.push(frame);
      const report = checkFrame(frame, waivers);
      const result = report.length ? U.aggregate(report) : '已通过';
      checks.push({ frameId: frame.id, title: frame.title, result });
      for (const issue of report)
        if (issue.result !== '已通过') problems.push({ ...issue, frameId: frame.id });
    }
    if (frames.length) {
      const common = U.commonChecks(U.frameContext(live, frames[0].situation, c.trial));
      for (const issue of common.problems) {
        if (issue.type === '用例') checks.push(keep(issue, ['caseId', 'message', 'result']));
        if (issue.channel === 'sound' || issue.channel === 'haptic') continue;
        if (issue.type === '素材' && problems.some((p) => p.assetId === issue.assetId)) continue;
        if (issue.result !== '已通过' && issue.type !== '文案') problems.push(issue);
      }
    }
    const integrations = dependencies(state.uiDesign);
    for (const f of state.uiDesign.uiFeedback)
      for (const t of f.tracks) {
        if (f.disabled || t.disabled || !['sound', 'haptic'].includes(t.channel)) continue;
        const audio = t.channel === 'sound',
          asset = find(state.uiDesign.uiAssets, t.assetId);
        const detail = audio
          ? U.fileFor(state, asset)
            ? '待在目标设备试听'
            : '缺少声音文件，补齐后需试听'
          : '待在目标手柄上核对振动';
        problems.push({
          type: audio ? '试听' : '触感',
          feedbackId: f.id,
          trackId: t.id,
          severity: '提示',
          result: '未验证',
          message: f.name + ' · ' + (t.name || U.feedbackChannels[t.channel]) + ' · ' + detail
        });
      }
    const safe = problems.map((q) =>
      keep(q, [
        'type',
        'severity',
        'message',
        'result',
        'frameId',
        'caseId',
        'copyId',
        'assetId',
        'file',
        'id',
        'flowId',
        'pageId',
        'feedbackId',
        'trackId'
      ])
    );
    const distinct = [...new Map(safe.map((q) => [JSON.stringify(q), q])).values()];
    return {
      opt,
      workspace,
      state,
      frames,
      problems: distinct,
      checks,
      integrations,
      result: U.aggregate([...checks, ...distinct])
    };
  }
  function delivery(c, opt) {
    const gen = prepareDelivery(c, opt);
    let t = gen.next();
    while (!t.done) t = gen.next();
    return t.value;
  }
  function flatPages(frame) {
    const c = frame.context;
    const pages = [];
    for (const pageId of ['', ...c.design.uiPages.map((p) => p.id)]) {
      const next = U.frameContext(c.state, { ...frame.situation, pageId }, c.trial);
      next.formalCopy = c.formalCopy;
      next.settings.preview = { ...U.preview(next), page: pageId, stack: [] };
      const layers = U.compose(next).filter((r) => (r.n.pageId || '') === pageId);
      pages.push({ pageId, layers: layers.map((r) => layerData(next, r)) });
    }
    return pages;
  }
  function designData(state, rules) {
    const design = strip(state.uiDesign, ['uiChecks', 'uiWaivers', 'uiDeliveries']);
    if (rules) return design;
    delete design.uiLayouts;
    design.uiPlans = design.uiPlans.map((p) =>
      keep(p, ['id', 'name', 'themeId', 'recommendedId', 'sourceId'])
    );
    design.uiPages = design.uiPages.map((p) => strip(p, ['nodes']));
    return design;
  }
  function engineData(pkg) {
    const { opt, state, frames, integrations, problems, checks, result } = pkg;
    const rules = opt.layout === 'rules';
    const design = designData(state, rules);
    const controls = rules
      ? state.controls
      : {
          ...state.controls,
          plans: state.controls.plans.map((p) => keep(p, ['id', 'name', 'screen', 'scenes']))
        };
    const pageSets = new Map();
    const scenes = frames.map((frame) => {
      const emitted = strip(frame, ['context', 'rows', 'layers']);
      if (!rules) {
        // Changing just the initial page does not change the other pages' device-specific layouts.
        const key = JSON.stringify(
          Object.entries(frame.situation)
            .filter(([k]) => k !== 'pageId')
            .sort(([a], [b]) => a.localeCompare(b))
        );
        if (!pageSets.has(key))
          pageSets.set(key, { id: 'pages-' + (pageSets.size + 1), pages: flatPages(frame) });
        emitted.pageSetId = pageSets.get(key).id;
        emitted.layers = frame.layers;
      }
      return emitted;
    });
    return readable({
      type: 'kapsule-ui-runtime',
      version: 1,
      name: opt.name,
      mode: opt.mode,
      layout: opt.layout,
      coordinates: {
        origin: 'top-left',
        anchorPoint: 'center',
        unit: 'design-px',
        rotation: 'degrees-clockwise',
        clock: 'seconds',
        opacity: '0-100'
      },
      design,
      controls,
      groups: state.groups,
      items: state.items,
      frames: scenes,
      integrations,
      ...(!rules ? { pageSets: [...pageSets.values()] } : {}),
      verification: { result, checks, problems },
      instructions: opt.notes || ''
    });
  }
  Object.assign(U, {
    copyRecord,
    freezeCopy,
    valueRecords,
    layerData,
    deliveryDependencies: dependencies,
    prepareDelivery,
    delivery,
    engineData,
    readable,
    designData
  });
})();

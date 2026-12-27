'use strict';
(() => {
  const U = window.UID,
    { check, find } = U;
  const pageKinds = { page: '游戏页面', panel: '面板', popup: '弹窗', alert: '告警', tip: '提示' };
  const inputModes = {
    pass: '允许底层操作',
    block: '阻断底层操作',
    allow: '仅允许指定动作',
    deny: '仅阻断指定动作'
  };
  const onTop = {
    stack: '同时显示',
    queue: '排队',
    replace: '替换',
    interrupt: '打断后恢复',
    exclusive: '互斥'
  };
  const actions = {
    up: '上移',
    down: '下移',
    left: '左移',
    right: '右移',
    confirm: '确认',
    back: '返回',
    next: '下一标签',
    prev: '上一标签'
  };
  const triggers = {
    click: '点击',
    hold: '长按',
    swipe: '滑动',
    action: '映射动作',
    nav: '导航操作',
    event: '外部事件',
    state: '状态变化',
    timer: '计时结束',
    result: '操作结果'
  };
  const effects = {
    open: '打开',
    replace: '切换页面',
    close: '关闭',
    back: '逐层返回',
    home: '回到游戏',
    tip: '显示提示',
    request: '发出请求',
    event: '发出事件'
  };
  const backModes = { pop: '逐层返回', stop: '禁止返回', target: '指定目标', confirm: '先确认' };
  U.register(
    'uiPages',
    '游戏页面',
    ['kind', 'nodes'],
    [
      'under',
      'time',
      'speed',
      'input',
      'allow',
      'policy',
      'group',
      'priority',
      'passive',
      'exclusive',
      'loop',
      'defaultNode',
      'back',
      'backPageId',
      'navigation',
      'description',
      'badge'
    ]
  );
  U.register('uiFlows', '界面流程', ['nodes'], ['startPageId', 'description']);
  U.register(
    'uiRoutes',
    '界面跳转',
    ['trigger', 'effect'],
    [
      'flowId',
      'fromPageId',
      'anyPage',
      'originPageId',
      'targetPageId',
      'nodeId',
      'nav',
      'capsuleId',
      'event',
      'delay',
      'result',
      'when',
      'match',
      'displayId',
      'stateId',
      'phase',
      'text',
      'request',
      'priority',
      'disabled',
      'closeCount',
      'consume',
      'gameRef',
      'option',
      'direction',
      'copyId'
    ]
  );
  U.register(
    'uiCases',
    '界面走查用例',
    ['steps'],
    ['flowId', 'startPageId', 'previewId', 'context', 'expected', 'initial']
  );
  Object.assign(U.refs, {
    flowId: 'uiFlows',
    pageId: 'uiPages',
    fromPageId: 'uiPages',
    originPageId: 'uiPages',
    targetPageId: 'uiPages',
    startPageId: 'uiPages',
    backPageId: 'uiPages',
    routeId: 'uiRoutes',
    previewId: 'uiPreviews',
    gameRef: 'gameScenes',
    sheetRef: 'uiPlans',
    planRef: 'plans',
    deviceRef: 'uiDevices'
  });
  const pageKey = (pageId, id) => JSON.stringify(['page', pageId, id]);
  const pageOf = (c, id) => find(c.design.uiPages, id);
  const pageName = (c, id) => (id ? pageOf(c, id)?.name || '未找到页面' : '游戏画面');
  const activeFlow = (c) => find(c.design.uiFlows, c.settings.flowId) || c.design.uiFlows[0];
  const routes = (c) =>
    c.design.uiRoutes.filter((r) => !r.disabled && (!r.flowId || r.flowId === activeFlow(c)?.id));
  const rank = (c, frame) => pageOf(c, frame.pageId)?.priority ?? 0;
  const openFrames = (c) => {
    const w = c.settings.walk;
    if (w) return w.stack.filter((f) => !f.suspended).sort((a, b) => rank(c, a) - rank(c, b));
    const target = c.settings.page || U.preview(c).page;
    if (!target && U.preview(c).stack?.length) return [{ pageId: '' }, ...U.preview(c).stack];
    return [{ pageId: '' }, ...(target ? [{ pageId: target }] : [])];
  };
  function openPages(c) {
    if (!c.design.uiPages?.length) return [];
    return openFrames(c)
      .map((f) => pageOf(c, f.pageId))
      .filter(Boolean);
  }
  function createPage(c, name, kind, props = {}) {
    const passive = ['alert', 'tip'].includes(kind);
    return U.create(c.design.uiPages, name, {
      kind,
      nodes: [],
      under: passive ? 'keep' : kind === 'page' ? 'hide' : 'dim',
      time: 'inherit',
      input: passive ? 'pass' : 'block',
      policy: 'stack',
      priority: passive ? 80 : 0,
      passive,
      loop: true,
      back: 'pop',
      ...props
    });
  }
  function composePages(c, rows) {
    const frames = openFrames(c);
    const pages = frames.map((f) => pageOf(c, f.pageId));
    const current = [...frames].reverse().find((f) => !pageOf(c, f.pageId)?.passive);
    for (const r of rows) {
      const { a, n } = r;
      const pageId = n.pageId || '',
        idx = frames.findIndex((f) => f.pageId === pageId);
      if (idx < 0) {
        a.hidden = true;
        continue;
      }
      if (n.pageId && c.settings.view === 'canvas' && n.pageId !== c.settings.page) a.locked = true;
      if (!n.pageId && c.settings.page && !c.settings.walk) a.locked = true;
      const interaction = a.interaction || {};
      if (interaction.disabled || c.settings.walk?.disabled?.includes(r.id)) a.disabled = true;
      if (interaction.transparent) a.transparent = true;
      if (c.settings.walk?.removed?.includes(r.id)) a.hidden = true;
      if (a.disabled) a.alpha *= 0.48;
      if (frames.length === 1 && !n.pageId && !c.settings.walk) continue;
      const covering = pages.slice(idx + 1);
      if (covering.some((p) => p?.under === 'hide')) a.hidden = true;
      if (covering.some((p) => p?.under === 'blur')) a.blurred = true;
      if (covering.some((p) => p?.under === 'dim')) a.dimmed = true;
      a.z = idx * 1e7 + Math.max(-4e6, Math.min(4e6, a.z ?? r.i));

      const instance = frames[idx];
      if (instance === current && instance.focus === n.id) a.focused = true;
      if (instance.tab && interaction.tab && instance.tab !== interaction.tab) a.hidden = true;
      if (instance.filter && interaction.filter && !String(a.label || a.type).includes(instance.filter))
        a.hidden = true;
    }
  }
  U.composers.push(composePages);
  function attachPage(flow, page, x, y) {
    if (!flow.nodes.some((v) => (v.pageId || '') === (page?.id || '')))
      flow.nodes.push({ ...(page ? { pageId: page.id } : {}), x, y });
  }
  function flowIssues(c) {
    const flow = activeFlow(c);
    if (!flow) return [];
    const all = routes(c),
      visited = new Set([flow.startPageId || '']),
      warnings = [];
    for (let i = 0; i <= c.design.uiPages.length; i++) {
      const start = visited.size;
      for (const r of all)
        if (
          (r.anyPage || visited.has(r.fromPageId || '')) &&
          r.targetPageId &&
          ['open', 'replace'].includes(r.effect)
        )
          visited.add(r.targetPageId);
      if (start === visited.size) break;
    }
    for (const { pageId } of flow.nodes) {
      const p = pageOf(c, pageId);
      if (!p) continue;
      const rules = all.filter((r) => r.anyPage || r.fromPageId === p.id);
      const issue = (reason) => warnings.push({ pageId, message: p.name + ' · ' + reason });
      if (!visited.has(p.id)) issue('从起点无法进入');
      if (
        !p.passive &&
        p.back === 'stop' &&
        !rules.some((r) => ['back', 'close', 'home', 'replace'].includes(r.effect))
      )
        issue('找不到退出路径');
      if (p.passive && ['block', 'allow'].includes(p.input)) issue('不接收焦点却阻断了底层输入');
      if (p.kind === 'popup' && !p.passive && p.input === 'pass') issue('弹窗允许输入穿透');
      if (
        !p.passive &&
        p.input === 'block' &&
        !p.nodes.some((n) => n.interaction?.focus && !n.interaction.disabled && !n.hidden)
      )
        issue('接收输入但没有可用焦点');
      if (
        p.defaultNode &&
        !p.nodes.some((n) => n.id === p.defaultNode && !n.hidden && !n.interaction?.disabled)
      )
        issue('默认焦点不可用');
      for (const n of p.nodes) {
        if (Object.values(n.interaction?.directions || {}).includes(n.id))
          issue((n.label || n.type) + ' 的焦点指向自身');
      }
      if (U.unreachable)
        for (const n of U.unreachable(c, p)) issue((n.label || n.type) + ' 无法通过方向键到达');
      for (const r of rules)
        if (r.nodeId && !p.nodes.some((n) => n.id === r.nodeId)) issue('入口已删除 · ' + r.name);
      for (const r of rules)
        if (
          r.targetPageId &&
          p.input === 'block' &&
          pageOf(c, r.targetPageId)?.policy === 'queue' &&
          pageOf(c, r.targetPageId)?.group === p.group &&
          p.back === 'stop'
        )
          issue('等待中的弹窗可能无法显示');
    }
    return warnings;
  }
  U.validateInteraction = (v) => {
    check(U.plain(v) && (!v.directions || U.plain(v.directions)), '交互区域设置无效');
    for (const k of ['focus', 'disabled', 'cancel', 'transparent', 'filter'])
      if (k in v) check(typeof v[k] === 'boolean', '交互选项无效');
    for (const [k, value] of Object.entries(v.directions || {}))
      check(['left', 'right', 'up', 'down'].includes(k) && typeof value === 'string', '焦点方向无效');
  };
  U.validators.push((s, hasMedia) => {
    const d = s.uiDesign;
    for (const p of d.uiPages) {
      check(Object.hasOwn(pageKinds, p.kind), '游戏页面类型无效');
      U.unique(p.nodes, '游戏页面图层');
      for (const n of p.nodes) {
        check(n.hud && p.id === n.pageId && (!n.icon || hasMedia(n.icon)), '游戏页面图层归属无效');
        window.KapsuleProjects.validateTouch(n);
      }
      for (const [k, m] of [
        ['input', inputModes],
        ['policy', onTop],
        ['back', backModes]
      ])
        if (p[k]) check(Object.hasOwn(m, p[k]), '游戏页面设置无效');
      if (p.time) check(['inherit', 'slow', 'run', 'pause'].includes(p.time), '游戏时间无效');
      if (p.under) check(['hide', 'keep', 'blur', 'dim'].includes(p.under), '底层画面设置无效');
      if (p.allow)
        check(
          Array.isArray(p.allow) &&
            p.allow.every((a) => U.plain(a) && (!a.capsuleId || typeof a.capsuleId === 'string')),
          '允许的动作无效'
        );
      if (p.navigation)
        check(
          Array.isArray(p.navigation) && p.navigation.every((o) => Object.hasOwn(actions, o.nav)),
          '界面导航设置无效'
        );
      check(
        Number.isFinite(p.priority ?? 0) &&
          (!Object.hasOwn(p, 'speed') || (Number.isFinite(p.speed) && p.speed >= 0 && p.speed <= 1)),
        '时间或优先级无效'
      );
    }
    for (const n of U.allNodes(s)) {
      if (n.interaction) U.validateInteraction(n.interaction);
    }
    const verify = (kind, id) => {
      if (['uiPages', 'uiFlows'].includes(kind)) check(find(d[kind], id), '页面或流程不存在');
    };
    for (const flow of d.uiFlows) {
      check(
        Array.isArray(flow.nodes) && flow.nodes.every((r) => Number.isFinite(r.x) && Number.isFinite(r.y)),
        '页面流程坐标无效'
      );
      check(new Set(flow.nodes.map((r) => r.pageId || '')).size === flow.nodes.length, '流程图内页面重复');
      U.references(flow, verify);
    }
    for (const r of d.uiRoutes) {
      U.references(r, verify);
      check(Object.hasOwn(triggers, r.trigger) && Object.hasOwn(effects, r.effect), '跳转触发或响应无效');
      if (r.effect === 'open') check(r.targetPageId, '请指定目标页面');
      if (r.when) {
        check(Array.isArray(r.when), '跳转条件无效');
        for (const t of r.when) U.validateCondition(t);
      }
      if (r.trigger === 'nav') check(Object.hasOwn(actions, r.nav), '导航操作无效');
      if (r.trigger === 'event') check(typeof r.event === 'string' && r.event.trim(), '请填写事件名');
      if (r.trigger === 'state') check(typeof r.stateId === 'string' && r.stateId, '请指定组件状态');
      if (r.trigger === 'result') check(['waiting', 'success', 'failure'].includes(r.result), '操作结果无效');
      if (r.closeCount != null) check(Number.isInteger(r.closeCount) && r.closeCount > 0, '关闭层数无效');
      check(
        Number.isFinite(r.delay ?? 0) && (r.delay ?? 0) >= 0 && Number.isFinite(r.priority ?? 0),
        '延时或优先级无效'
      );
    }
    for (const p of d.uiPages) U.references(p, verify);
    for (const v of d.uiPreviews)
      if (v.stack)
        check(
          Array.isArray(v.stack) &&
            v.stack.every(
              (o) => U.plain(o) && typeof o.pageId === 'string' && pageOf({ design: d }, o.pageId)
            ),
          '预览叠加页无效'
        );
    for (const v of d.uiCases) {
      check(
        Array.isArray(v.steps) && v.steps.every((t) => U.plain(t) && typeof t.type === 'string'),
        '走查用例步骤无效'
      );
      if (v.initial) U.validatePreview(v.initial);
      for (const step of v.steps) {
        if (step.type === 'input')
          check(
            ['keyboard', 'gamepad', 'touch'].includes(step.platform) &&
              Array.isArray(step.keys) &&
              step.keys.every((k) => typeof k === 'string'),
            '模拟输入无效'
          );
        if (step.type === 'tick') check(Number.isFinite(step.seconds) && step.seconds >= 0, '走查时长无效');
        if (step.type === 'preview') U.validatePreview(step.changes);
      }
    }
  });
  Object.assign(U, {
    pageKey,
    pageOf,
    pageName,
    pageKinds,
    inputModes,
    onTop,
    navNames: actions,
    triggers,
    effects,
    backModes,
    activeFlow,
    routes,
    openFrames,
    openPages,
    createPage,
    attachPage,
    flowIssues
  });
})();

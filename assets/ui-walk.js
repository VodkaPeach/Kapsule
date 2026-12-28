'use strict';
window.UID.readerModule(() => {
  const U = window.UID;
  const { walkFrame, walkContext, pageOf, pageName, check } = U;
  const signals = [];
  const accepted = (c, w, cmd) => {
    for (const fn of signals) fn(c, w, cmd);
  };
  const frame = (pageId = '', originPageId = '', opened = 0) => ({
    pageId,
    originPageId,
    opened,
    scroll: {},
    tab: '',
    filter: '',
    focus: '',
    fired: []
  });
  const logWalk = (w, message, type = 'info') => {
    w.trace.push({ time: w.elapsed, message, type });
    if (w.trace.length > 300) w.trace.shift();
  };
  const walkRows = (c, w) => U.compose(walkContext(c, w));
  function timeScale(c, w) {
    let speed = 1;
    for (const f of U.openFrames(walkContext(c, w))) {
      const p = pageOf(c, f.pageId);
      if (p?.time === 'pause') speed = 0;
      if (p?.time === 'slow') speed = p.speed ?? 0.25;
      if (p?.time === 'run') speed = 1;
    }
    return speed;
  }
  function removeFrame(c, w, f, drain = true) {
    if (!f?.pageId) return;
    w.stack = w.stack.filter((item) => item !== f);
    for (const item of w.stack) if (item.suspended === f.pageId) delete item.suspended;
    if (w.pending?.pageId === f.pageId) w.pending = null;
    logWalk(w, '关闭 ' + pageName(c, f.pageId), 'close');
    for (const fn of signals) fn(c, w, { type: 'close', pageId: f.pageId });
    if (drain) {
      const first = w.queue.find((o) => !conflicts(c, w, pageOf(c, o.pageId)).length);
      if (first) {
        w.queue.splice(w.queue.indexOf(first), 1);
        openFrame(c, w, first.pageId, first.originPageId);
      }
    }
  }
  function conflicts(c, w, p) {
    return w.stack.filter((item) => {
      const other = pageOf(c, item.pageId);
      return other && !item.suspended && (p?.group ? other.group === p.group : !other.passive);
    });
  }
  function openFrame(c, w, id, originPageId = walkFrame(c, w).pageId) {
    const p = pageOf(c, id);
    if (!p) {
      logWalk(w, '未找到要打开的页面', 'missing');
      return;
    }
    const present = w.stack.find((f) => f.pageId === id);
    if (present) {
      logWalk(w, p.name + (present.suspended ? ' 已被打断' : ' 已打开'));
      return;
    }
    const other = conflicts(c, w, p);
    const f = frame(id, originPageId, w.elapsed);
    if (other.length) {
      if (p.policy === 'queue') {
        if (!w.queue.some((q) => q.pageId === id)) w.queue.push(f);
        logWalk(w, p.name + ' 正在排队', 'queue');
        return;
      }
      if (p.policy === 'exclusive') {
        logWalk(w, p.name + ' 与当前页面互斥', 'block');
        return;
      }
      if (p.policy === 'replace') for (const item of other) removeFrame(c, w, item, false);
      if (p.policy === 'interrupt') for (const item of other) item.suspended = id;
    }
    w.stack.push(f);
    logWalk(w, '打开 ' + p.name, 'open');
    for (const fn of signals) fn(c, w, { type: 'open', pageId: id });
    return f;
  }
  function goBack(c, w) {
    const current = walkFrame(c, w),
      p = pageOf(c, current.pageId);
    if (!p) {
      logWalk(w, '已在游戏画面');
      return;
    }
    if (p.back === 'stop') {
      logWalk(w, p.name + ' 禁止返回', 'block');
      return;
    }
    if (p.back === 'confirm') {
      openFrame(c, w, p.backPageId);
      return;
    }
    removeFrame(c, w, current);
    if (p.back === 'target') {
      const target = w.stack.findIndex((f) => f.pageId === (p.backPageId || ''));
      if (target >= 0) {
        for (const f of w.stack.slice(target + 1).reverse())
          if (!pageOf(c, f.pageId)?.passive) removeFrame(c, w, f);
      } else if (p.backPageId) openFrame(c, w, p.backPageId);
    }
  }
  function home(c, w) {
    w.queue = [];
    for (const f of w.stack.slice().reverse()) removeFrame(c, w, f);
  }
  function matches(c, w, r, cmd, f) {
    if (r.trigger !== cmd.type || (r.gameRef && r.gameRef !== c.game?.id)) return false;
    if (!r.anyPage && (r.fromPageId || '') !== f.pageId) return false;
    if (r.anyPage && ['action', 'timer'].includes(cmd.type) && f !== walkFrame(c, w)) return false;
    if (r.originPageId != null && r.originPageId !== f.originPageId) return false;
    if (r.nodeId && r.nodeId !== (cmd.nodeId || f.focus)) return false;
    if (r.direction && r.direction !== cmd.direction) return false;
    switch (r.trigger) {
      case 'nav':
        if (r.nav !== cmd.nav) return false;
        break;
      case 'action':
        if (r.capsuleId !== cmd.capsuleId) return false;
        break;
      case 'event':
        if (r.event !== cmd.event) return false;
        break;
      case 'timer':
        if (f.fired.includes(r.id) || w.elapsed - f.opened < (r.delay || 0)) return false;
        break;
      case 'state':
        if (
          r.stateId !== cmd.stateId ||
          (r.phase || 'enter') !== cmd.phase ||
          (r.displayId && r.displayId !== cmd.displayId)
        )
          return false;
        break;
      case 'result':
        if ((r.result && r.result !== cmd.result) || (r.request && r.request !== cmd.request)) return false;
        break;
    }
    if (!r.when?.length) return true;
    const a = walkRows(c, w).find(({ a, n }) =>
      r.displayId
        ? a.displayId === r.displayId
        : n.id === (r.nodeId || f.focus) && (n.pageId || '') === f.pageId
    )?.a;
    const data = a?.display;
    const v = {
      ...data?.raw,
      percent: data?.ratio != null ? data.ratio * 100 : null,
      elapsed: w.elapsed,
      event: cmd.event || w.preview.event || '',
      flag: [...(a?.states || []), ...(w.preview.flags || [])],
      missing: !data || data.errors?.length ? '是' : '否'
    };
    return r.when[r.match === 'any' ? 'some' : 'every']((t) => U.test(t, v));
  }
  function respond(c, w, r, f) {
    logWalk(w, r.name, 'route');
    for (const fn of signals) fn(c, w, { type: 'route', routeId: r.id, pageId: f.pageId });
    switch (r.effect) {
      case 'replace':
        removeFrame(c, w, f, false);
        if (!r.targetPageId) {
          home(c, w);
          break;
        }
        openFrame(c, w, r.targetPageId, f.pageId);
        break;
      case 'open':
        openFrame(c, w, r.targetPageId, f.pageId);
        break;
      case 'close':
        if (r.targetPageId)
          removeFrame(
            c,
            w,
            w.stack.find((o) => o.pageId === r.targetPageId)
          );
        else
          for (let i = 0, count = Math.min(w.stack.length, r.closeCount || 1); i < count; i++) {
            const active = walkFrame(c, w);
            if (!active.pageId) break;
            removeFrame(c, w, active);
          }
        break;
      case 'home':
        home(c, w);
        break;
      case 'back':
        goBack(c, w);
        break;
      case 'request':
        w.pending = { request: r.request || r.name, pageId: f.pageId, routeId: r.id };
        logWalk(w, '等待响应 · ' + w.pending.request, 'waiting');
        break;
      case 'tip':
        w.notice = U.playerText?.(c, r) || r.text || r.name;
        logWalk(w, w.notice, 'tip');
        break;
      case 'event':
        if (r.text) w.events.push({ type: 'event', event: r.text });
        break;
    }
  }
  function fire(c, w, cmd, f = walkFrame(c, w)) {
    const matchesHere = U.routes(walkContext(c, w))
      .filter((r) => matches(c, w, r, cmd, f))
      .sort((a, b) => (b.priority || 0) - (a.priority || 0));
    if (!matchesHere.length) return false;
    if (cmd.type === 'action' && !cmd.routeId) {
      const ties = matchesHere.filter((o) => (o.priority || 0) === (matchesHere[0].priority || 0));
      if (ties.length > 1) {
        w.candidates = ties.map((r) => ({ name: r.name, command: { ...cmd, routeId: r.id } }));
        logWalk(w, '有多种响应，请选择本次操作', 'choose');
        return true;
      }
    }
    for (const r of matchesHere) {
      if (cmd.routeId && cmd.routeId !== r.id) continue;
      if (cmd.type === 'timer') f.fired.push(r.id);
      respond(c, w, r, f);
      if (r.consume !== false && cmd.type !== 'timer') break;
    }
    return true;
  }
  function navigation(c, w, cmd) {
    const f = walkFrame(c, w),
      nav = cmd.nav;
    if (!Object.hasOwn(U.navNames, nav) || (U.lessonAllows && !U.lessonAllows(c, w, cmd))) return;
    logWalk(w, U.navNames[nav], 'nav');
    if (fire(c, w, cmd, f)) return;
    if (nav === 'back') goBack(c, w);
    else if (nav === 'confirm') {
      if (!f.focus) {
        logWalk(w, '没有可确认的选项', 'missing');
        return;
      }
      pointer(c, w, { type: 'click', pageId: f.pageId, nodeId: f.focus, viaNav: true });
    } else U.focus(c, w, nav);
  }
  function action(c, w, cmd) {
    if (U.lessonAllows && !U.lessonAllows(c, w, cmd)) return;
    const title = U.find(c.state.items, cmd.capsuleId)?.title || '未指定动作';
    for (const f of U.openFrames(walkContext(c, w)).reverse()) {
      const p = pageOf(c, f.pageId);
      const links = p?.navigation?.filter((o) => o.capsuleId === cmd.capsuleId) || [];
      if (links.length && f === walkFrame(c, w)) {
        if (links.length > 1) {
          w.candidates = links.map((o) => ({
            name: U.navNames[o.nav],
            command: { type: 'nav', nav: o.nav }
          }));
          logWalk(w, '请选择导航操作', 'choose');
        } else {
          accepted(c, w, cmd);
          navigation(c, w, { type: 'nav', nav: links[0].nav });
        }
        return;
      }
      if (fire(c, w, cmd, f)) {
        if (!w.candidates.length) accepted(c, w, cmd);
        return;
      }
      if (!U.canPass(p, cmd.capsuleId)) {
        logWalk(w, p.name + ' 阻断了' + title, 'block');
        return;
      }
    }
    accepted(c, w, cmd);
    logWalk(w, '执行 ' + title + ' · 等待游戏处理', 'game');
  }
  // Input probes run before the editor accepts a key. Only physical() advances a sequence.
  function matchInput(c, w, platform, keys, rows, trigger) {
    const mapping = rows || (c.scheme && U.mappingFor?.(walkContext(c, w))?.rows) || [];
    const scope = JSON.stringify([platform, c.scheme?.id, c.scene, c.settings.model, walkFrame(c, w).pageId]);
    const prefix = w.sequence?.scope === scope ? w.sequence.keys : [];
    const history = [...prefix, ...keys];
    const matches = [];
    let next;
    for (const r of mapping) {
      if (r.platform !== platform) continue;
      if (trigger && r.trigger && r.trigger !== trigger && !(trigger === '长按' && r.trigger === '按住'))
        continue;
      if (r.mode !== '顺序输入') {
        if (r.keys.length === keys.length && r.keys.every((k) => keys.includes(k))) matches.push(r);
        continue;
      }
      if (keys.length !== 1) continue;
      // Retain the longest suffix that can still become a binding, including repeated keys.
      for (let n = Math.min(history.length, r.keys.length); n > 0; n--) {
        if (!history.slice(-n).every((k, i) => r.keys[i] === k)) continue;
        if (n === r.keys.length) matches.push(r);
        else if (!next || n > next.keys.length) next = { scope, keys: history.slice(-n) };
        break;
      }
    }
    return { matches, next };
  }
  function acceptsInput(c, w, platform, keys, rows, trigger) {
    const { matches, next } = matchInput(c, w, platform, keys, rows, trigger);
    return !!(w.sequence || next || matches.length);
  }
  function inputOptions(c, list) {
    return list.flatMap((r) =>
      r.targets.map((capsuleId) => ({
        name:
          (U.find(c.state.items, capsuleId)?.title || '未找到胶囊') +
          (r.trigger ? ' · ' + r.trigger : '') +
          (r.condition ? ' · ' + r.condition : ''),
        command: { type: 'action', platform: r.platform, capsuleId }
      }))
    );
  }
  function physical(c, w, cmd) {
    const { matches, next } = matchInput(c, w, cmd.platform, cmd.keys, undefined, cmd.trigger);
    w.sequence = next;
    const options = inputOptions(c, matches);
    if (!options.length) {
      if (next) logWalk(w, '等待后续输入 · ' + next.keys.join(' → '));
      else if (cmd.nav) navigation(c, w, { type: 'nav', nav: cmd.nav });
      else logWalk(w, '没有生效映射 · ' + cmd.keys.join(' + '), 'missing');
    } else if (options.length === 1) action(c, w, options[0].command);
    else {
      w.candidates = options;
      logWalk(w, '请确认本次映射', 'choose');
    }
  }
  function pointer(c, w, cmd) {
    const id = cmd.pageId || '';
    const row = walkRows(c, w).find(
      (r) => r.n.id === cmd.nodeId && (r.n.pageId || '') === id && (!cmd.control || !r.n.hud)
    );
    if (!row || !U.actionable(row.a)) {
      logWalk(w, '入口隐藏或禁用', 'block');
      return;
    }
    const { n, a } = row;
    if (U.lessonAllows && !U.lessonAllows(c, w, { ...cmd, control: !n.hud })) return;
    const f = w.stack.find((o) => o.pageId === id);
    const block = U.blocked(c, w, id, n.hud ? a.interaction?.actionId : '');
    if (w.pending?.pageId === id && !a.interaction?.cancel) {
      logWalk(w, '正在等待响应', 'waiting');
      return;
    }
    if (!n.hud) {
      const key = cmd.slot ? n.id + '/' + cmd.slot : n.id;
      const match = cmd.type === 'hold' ? '长按' : cmd.type === 'swipe' ? '滑动' : '单击';
      const { matches, next } = matchInput(c, w, 'touch', [key], undefined, match);
      if (!matches.length && !next && block) {
        logWalk(w, block.name + ' 阻断了底层操作', 'block');
        return;
      }
      if (!block && fire(c, w, cmd, f)) return;
      physical(c, w, { keys: [key], platform: 'touch', trigger: match });
      return;
    }
    if (block) {
      logWalk(w, block.name + ' 阻断了底层操作', 'block');
      return;
    }
    accepted(c, w, cmd);
    if (f === walkFrame(c, w) && !cmd.viaNav) U.focus(c, w, '', cmd.nodeId);
    if (!fire(c, w, cmd, f)) {
      if (a.interaction?.cancel) goBack(c, w);
      else logWalk(w, (a.label || a.type) + ' 暂无响应');
    }
  }
  function settle(c, w) {
    for (let count = 0; count < 32; count++) {
      U.focus(c, w);
      const next = [];
      for (const r of walkRows(c, w)) {
        for (const stateId of r.a.activeIds || []) {
          const displayId = r.a.displayId;
          if (!next.some((s) => s.displayId === displayId && s.stateId === stateId))
            next.push({ displayId, stateId });
        }
      }
      for (const [before, after, phase] of [
        [w.active, next, 'leave'],
        [next, w.active, 'enter']
      ]) {
        for (const o of before)
          if (!after.some((s) => s.displayId === o.displayId && s.stateId === o.stateId))
            w.events.push({ type: 'state', ...o, phase });
      }
      w.active = next;
      const signal = w.events.shift();
      if (!signal) return;
      for (const fn of signals) fn(c, w, signal);
      if (signal.type === 'event') w.preview.event = signal.event;
      fire(c, w, signal);
    }
    w.events = [];
    logWalk(w, '同一步触发过多事件，请检查循环', 'block');
  }
  function startWalk(c, opts = {}) {
    const flow = U.find(c.design.uiFlows, opts.flowId) || U.activeFlow(c);
    const first = opts.startPageId ?? flow?.startPageId ?? '';
    const preview = structuredClone(opts.preview ?? U.preview(c));
    const w = {
      flowId: flow?.id || '',
      startPageId: first,
      initial: structuredClone(preview),
      preview,
      stack: [frame()],
      elapsed: 0,
      gameTime: 0,
      trace: [],
      queue: [],
      events: [],
      active: [],
      notice: '',
      candidates: [],
      removed: [],
      disabled: [],
      pending: null,
      runtime: U.runtime(),
      overrides: structuredClone(c.settings.components || {}),
      history: [],
      steps: []
    };
    if (first) openFrame(c, w, first);
    for (const v of preview.stack || []) {
      if (!v.pageId) continue;
      const f = openFrame(c, w, v.pageId, typeof v.originPageId === 'string' ? v.originPageId : undefined);
      if (f) for (const key of ['focus', 'tab', 'filter']) if (typeof v[key] === 'string') f[key] = v[key];
    }
    logWalk(w, '开始走查 · ' + pageName(c, first));
    for (const fn of signals) fn(c, w, { type: 'start' });
    settle(c, w);
    return w;
  }
  function snapshot(w) {
    const { history, steps, trace, initial, ...rest } = w;
    return { state: structuredClone(rest), trace: trace.slice(), step: steps.length };
  }
  function walkUndo(w) {
    const prior = w.history.pop();
    if (!prior) return false;
    w.steps.splice(prior.step);
    for (const k of Object.keys(w)) if (!['history', 'steps', 'trace', 'initial'].includes(k)) delete w[k];
    Object.assign(w, prior.state, { trace: prior.trace });
    return true;
  }
  function walkStep(c, w, cmd, { history = true, record = true } = {}) {
    if (history) {
      w.history.push(snapshot(w));
      if (w.history.length > 160) w.history.shift();
    }
    if (record) w.steps.push(structuredClone(cmd));
    if (cmd.type !== 'tick') w.notice = '';
    if (!['input', 'tick'].includes(cmd.type) && !cmd.control) delete w.sequence;
    w.candidates = [];
    const f = walkFrame(c, w);
    if (!['action', 'click', 'hold', 'swipe', 'result'].includes(cmd.type)) accepted(c, w, cmd);
    switch (cmd.type) {
      case 'nav':
        navigation(c, w, cmd);
        break;
      case 'action':
        action(c, w, cmd);
        break;
      case 'input':
        physical(c, w, cmd);
        break;
      case 'click':
      case 'hold':
      case 'swipe':
        pointer(c, w, cmd);
        break;
      case 'remove':
      case 'disable': {
        const key = cmd.pageId ? U.pageKey(cmd.pageId, cmd.nodeId) : cmd.nodeId;
        w[cmd.type === 'remove' ? 'removed' : 'disabled'].push(key);
        break;
      }
      case 'browse':
        if (cmd.tab != null) f.tab = cmd.tab;
        if (cmd.filter != null) f.filter = cmd.filter;
        if (cmd.scroll) f.scroll = { ...f.scroll, ...cmd.scroll };
        break;
      case 'preview':
        Object.assign(w.preview, structuredClone(cmd.changes));
        break;
      case 'tick': {
        const dt = Math.min(86400, Math.max(0, Number(cmd.seconds) || 0));
        w.gameTime += dt * timeScale(c, w);
        w.elapsed += dt;
        w.preview.elapsed = (w.preview.elapsed || 0) + dt;
        U.advanceFeedback?.(c, w);
        for (const item of w.stack.slice().reverse())
          if (w.stack.includes(item) && !item.suspended) fire(c, w, { type: 'timer' }, item);
        break;
      }
      case 'result': {
        const pending = w.pending;
        if (!pending) {
          logWalk(w, '没有等待中的请求', 'missing');
          break;
        }
        accepted(c, w, { ...cmd, request: pending.request });
        if (cmd.result !== 'waiting') w.pending = null;
        const message = { waiting: '等待', failure: '失败', success: '成功' }[cmd.result] || cmd.result;
        logWalk(w, pending.request + ' · ' + message, 'result');
        fire(
          c,
          w,
          { type: 'result', request: pending.request, result: cmd.result },
          w.stack.find((v) => v.pageId === pending.pageId)
        );
        break;
      }
      case 'event':
        logWalk(w, cmd.event, 'event');
        w.preview.event = cmd.event;
        fire(c, w, cmd);
        break;
      default:
        break;
    }
    settle(c, w);
    return w;
  }
  function outcome(c, w) {
    return {
      stack: w.stack.map((f) => U.keep(f, ['pageId', 'focus', 'tab', 'filter', 'originPageId'])),
      ...(w.lesson
        ? {
            lesson: U.keep(w.lesson, [
              'lessonId',
              'index',
              'seen',
              'assisted',
              'independent',
              'skipped',
              'finished'
            ])
          }
        : {}),
      gameTime: w.gameTime,
      elapsed: w.elapsed,
      queue: w.queue.map((f) => ({ pageId: f.pageId })),
      request: w.pending?.request || '',
      notice: w.notice,
      active: w.active
    };
  }
  function saveWalk(c, w, name) {
    const context = {
      sheetRef: c.sheet?.id || '',
      planRef: c.scheme?.id || '',
      deviceRef: c.device?.id || '',
      gameRef: c.game?.id || '',
      device: c.device ? '' : c.settings.device || '',
      rotated: !!c.settings.rotated,
      input: c.settings.input || 'touch'
    };
    return U.create(c.design.uiCases, name, {
      flowId: w.flowId,
      startPageId: w.startPageId,
      previewId: c.settings.previewId || '',
      initial: w.initial,
      context,
      steps: w.steps,
      expected: outcome(c, w)
    });
  }
  function caseContext(c, v) {
    const d = v.context || {};
    return U.context(c.state, {
      ...c.settings,
      plan: d.planRef || c.scheme?.id,
      sheet: d.sheetRef || c.sheet?.id,
      device: d.deviceRef || d.device || '',
      game: d.gameRef || '',
      rotated: !!d.rotated,
      input: d.input || 'touch',
      flowId: v.flowId,
      previewId: v.previewId || '',
      components: {},
      walk: null
    });
  }
  function replayWalk(c, v) {
    const copy = caseContext(c, v);
    copy.trial = c.trial;
    if (U.mappingFor) copy.mapping = U.mappingFor(copy);
    const walk = startWalk(copy, { ...v, preview: v.initial });
    for (const cmd of v.steps) walkStep(copy, walk, cmd);
    const found = outcome(copy, walk);
    const canonical = (value) =>
      JSON.stringify(value, (_, o) =>
        U.plain(o)
          ? Object.fromEntries(
              Object.keys(o)
                .sort()
                .map((k) => [k, o[k]])
            )
          : o
      );
    const pass = v.expected ? canonical(found) === canonical(v.expected) : null;
    return { c: copy, walk, found, pass };
  }
  Object.assign(U, {
    walkSignals: signals,
    walkRows,
    walkStep,
    walkUndo,
    walkOutcome: outcome,
    startWalk,
    saveWalk,
    caseContext,
    replayWalk,
    logWalk,
    timeScale,
    acceptsInput,
    inputOptions: (...args) => inputOptions(args[0], matchInput(...args).matches)
  });
});

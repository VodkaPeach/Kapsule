'use strict';
window.UID.readerModule(() => {
  const U = window.UID,
    { find, check, logWalk } = U;
  U.register(
    'uiLessons',
    '分步教学',
    ['steps'],
    ['repeat', 'interrupt', 'event', 'flowId', 'startPageId', 'description', 'disabled']
  );
  U.refs.lessonId = 'uiLessons';
  const goals = {
    read: '确认已读',
    click: '点击指定组件',
    action: '执行映射动作',
    event: '收到外部事件',
    result: '收到成功响应',
    level: '触发关卡事件',
    state: '进入界面状态'
  };
  const interruption = { resume: '恢复当前步骤', restart: '从头开始', end: '结束教学', continue: '继续教学' };
  const recurrence = { always: '每次都显示', once: '只显示一次', unfinished: '未独立完成时重复' };
  function lessonView(c, w) {
    const state = w?.lesson;
    if (!state) return;
    const lesson = find(c.design.uiLessons, state.lessonId);
    if (!lesson) return;
    const step = lesson.steps[state.index];
    return { lesson, state, step, show: !!step && !state.finished && !state.suspended && !state.practice };
  }
  function lessonTarget(c, w, step, rows) {
    if (!step) return;
    const target = step.target;
    rows = rows || U.walkRows(c, w);
    let r = target && rows.find((v) => !v.a.hidden && U.matchesTarget(c, v, target));
    if (!r && step.capsuleId) {
      const cmd = (U.mappingFor?.(U.walkContext(c, w))?.rows || []).find(
        (m) => m.platform === 'touch' && m.targets.includes(step.capsuleId)
      );
      if (cmd) {
        r = rows.find(
          (v) => !v.n.hud && !v.a.hidden && cmd.keys.some((k) => k === v.n.id || k.startsWith(v.n.id + '/'))
        );
        const slot = r && cmd.keys.find((k) => k.startsWith(r.n.id + '/'));
        if (slot && r.n.type.endsWith('栏')) {
          const width = r.a.w / (r.n.sectors || 6);
          return {
            ...r,
            a: { ...r.a, x: r.a.x - r.a.w / 2 + width * (+slot.split('/').at(-1) - 0.5), w: width }
          };
        }
      }
      if (!r) r = rows.find((v) => !v.a.hidden && v.a.capsuleId === step.capsuleId);
    }
    return r;
  }
  function begin(c, w, lesson, force = false) {
    if (!lesson || lesson.disabled || !lesson.steps.length) return;
    const prior = w.taught?.find((v) => v.lessonId === lesson.id);
    if (!force && prior && (lesson.repeat === 'once' || (lesson.repeat === 'unfinished' && prior.passed))) {
      logWalk(w, lesson.name + ' · 按重复规则跳过');
      return;
    }
    const state = (w.lesson = {
      lessonId: lesson.id,
      index: 0,
      seen: [],
      assisted: [],
      independent: [],
      skipped: [],
      finished: false,
      practice: false
    });
    if (!prior) (w.taught ??= []).push({ lessonId: lesson.id, passed: false });
    if (prior && force) prior.passed = false;
    state.suspended =
      lesson.interrupt === 'continue'
        ? null
        : w.stack.find((v) => U.pageOf(c, v.pageId)?.kind === 'alert')?.pageId || null;
    logWalk(w, '开始教学 · ' + lesson.name, 'lesson');
  }
  function done(c, w, reason) {
    const { state, step, lesson } = lessonView(c, w);
    if (!step || state.finished) return;
    if (!state[reason].includes(step.id)) state[reason].push(step.id);
    logWalk(
      w,
      step.name +
        ' · ' +
        { seen: '已阅读', skipped: '已跳过', assisted: '已在提示下完成', independent: '已独立完成' }[reason],
      'lesson'
    );
    if (reason === 'assisted' && step.independent) {
      logWalk(w, '请隐藏提示后独立尝试', 'lesson');
      return;
    }
    state.index++;
    state.practice = false;
    if (state.index === lesson.steps.length) {
      state.finished = true;
      const passed =
        !state.skipped.length &&
        lesson.steps.every((t) => !t.independent || state.independent.includes(t.id));
      w.taught.find((v) => v.lessonId === lesson.id).passed = passed;
      logWalk(w, lesson.name + (passed ? ' · 已完成' : ' · 仍有未完成步骤'), 'lesson');
    }
  }
  function instruction(c, w, cmd) {
    const lesson = find(c.design.uiLessons, cmd.lessonId || w.lesson?.lessonId);
    if (cmd.op === 'begin' || cmd.op === 'restart') {
      begin(c, w, lesson, cmd.op === 'restart');
      return;
    }
    const current = lessonView(c, w);
    if (!current || current.state.finished || !current.step) return;
    const { step, state } = current;
    if (state.suspended) return;
    if (cmd.op === 'practice') {
      if (!state.seen.includes(step.id)) state.seen.push(step.id);
      state.practice = true;
      logWalk(w, '独立尝试 · ' + step.name, 'lesson');
    } else if (cmd.op === 'retry') {
      state.practice = false;
      logWalk(w, '重试 · ' + step.name, 'lesson');
    } else if (cmd.op === 'seen') {
      if (step.complete === 'read') done(c, w, 'seen');
      else if (!state.seen.includes(step.id)) state.seen.push(step.id);
    } else if (cmd.op === 'skip' && step.skip) done(c, w, 'skipped');
    else if (cmd.op === 'stop') {
      state.finished = true;
      logWalk(w, '已停止教学', 'lesson');
    }
  }
  function matches(c, w, step, cmd) {
    switch (step.complete) {
      case 'click': {
        if (cmd.type !== 'click') return false;
        const r = lessonTarget(c, w, step);
        return r && r.n.id === cmd.nodeId && (r.n.pageId || '') === (cmd.pageId || '');
      }
      case 'action':
        return cmd.type === 'action' && step.capsuleId && cmd.capsuleId === step.capsuleId;
      case 'event':
        return cmd.type === 'event' && cmd.event === step.event;
      case 'result':
        return (
          cmd.type === 'result' && cmd.result === 'success' && (!step.request || step.request === cmd.request)
        );
      case 'level':
        return (
          cmd.type === 'level' &&
          cmd.triggerId === step.triggerId &&
          !!find(c.state.levelDesign?.triggers, step.triggerId)
        );
      case 'state':
        return (
          cmd.type === 'state' &&
          cmd.displayId === step.displayId &&
          cmd.stateId === step.stateId &&
          cmd.phase === 'enter'
        );
      default:
        return false;
    }
  }
  function lessonAllows(c, w, cmd) {
    const current = lessonView(c, w);
    if (!current || current.state.suspended || current.state.finished || !current.step?.only) return true;
    const { step } = current;
    const ok =
      cmd.type === 'action'
        ? step.capsuleId === cmd.capsuleId
        : cmd.type === 'nav'
          ? cmd.nav !== 'back'
          : cmd.type === 'click'
            ? matches(c, w, { ...step, complete: 'click' }, cmd) || (cmd.control && step.capsuleId)
            : false;
    if (!ok) logWalk(w, '教学限制 · ' + step.name, 'block');
    return !!ok;
  }
  function receiveLesson(c, w, cmd) {
    if (cmd.type === 'lesson') {
      instruction(c, w, cmd);
      return;
    }
    if (cmd.type === 'event') {
      const lesson = c.design.uiLessons.find(
        (v) => !v.disabled && v.event && v.event === cmd.event && (!v.flowId || v.flowId === w.flowId)
      );
      if (lesson) begin(c, w, lesson);
    }
    const current = lessonView(c, w);
    if (!current || current.state.finished) return;
    const { step, state, lesson } = current;
    if (!step) return;
    if (cmd.type === 'open' && U.pageOf(c, cmd.pageId)?.kind === 'alert' && lesson.interrupt !== 'continue') {
      state.suspended = cmd.pageId;
      logWalk(w, '告警打断教学', 'lesson');
      if (lesson.interrupt === 'end') state.finished = true;
      return;
    }
    if (cmd.type === 'close' && state.suspended === cmd.pageId) {
      state.suspended = w.stack.find((f) => U.pageOf(c, f.pageId)?.kind === 'alert')?.pageId || null;
      if (!state.suspended) {
        if (lesson.interrupt === 'restart') begin(c, w, lesson, true);
        else logWalk(w, '恢复教学 · ' + step.name, 'lesson');
      }
      return;
    }
    if (state.suspended) return;
    if (cmd.type === 'result' && step.complete === 'result' && cmd.result === 'failure') {
      state.practice = false;
      logWalk(w, '操作未成功，请重试', 'lesson');
    }
    if (matches(c, w, step, cmd)) done(c, w, state.practice ? 'independent' : 'assisted');
  }
  U.walkSignals.push(receiveLesson);
  U.validators.push(({ uiDesign: d }) => {
    for (const l of d.uiLessons) {
      U.unique(l.steps, '教学步骤');
      for (const step of l.steps) {
        check(
          Object.hasOwn(goals, step.complete) && typeof step.name === 'string' && step.name,
          '教学完成条件无效'
        );
        if (step.target) check(U.plain(step.target), '教学高亮对象无效');
        if (step.text != null) check(typeof step.text === 'string', '教学提示无效');
      }
      if (l.interrupt) check(Object.hasOwn(interruption, l.interrupt), '教学打断方式无效');
      if (l.repeat) check(Object.hasOwn(recurrence, l.repeat), '重复教学方式无效');
    }
  });
  Object.assign(U, { goals, interruption, recurrence, lessonView, lessonTarget, lessonAllows });
});

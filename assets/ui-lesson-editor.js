'use strict';
(() => {
  const U = window.UID,
    { esc, choice, field } = K;
  const {
    B,
    part,
    button,
    bind,
    named,
    decide,
    grid,
    line,
    checkBox,
    showWhen,
    when,
    names,
    uiNote: note,
    readingRow: value
  } = U;
  U.editors.push((E) => {
    const { s, commit, host } = E;
    const byId = (id) => U.find(E.c.design.uiLessons, id);
    const menu = (row) => B('lessonSettings', 'book', row.name, row.id);
    function lessonDialog(id) {
      E.dispatch('freeze');
      const d = E.c.design,
        l = byId(id);
      const rows = l?.steps
        .map(
          (v, i) =>
            `<div class="ui-lesson-row"><span>${i + 1}</span>${button('lessonStep', v.name, JSON.stringify([l.id, v.id]))}<small>${esc(U.goals[v.complete])}</small>${i ? button('lessonMove', '上移', JSON.stringify([l.id, v.id])) : ''}</div>`
        )
        .join('');
      const f = decide(
        l ? '编辑教学' : '新建教学',
        field('name', '教学名称', l?.name || '') +
          grid(
            choice('flowId', '界面流程', [['', '所有流程'], ...names(d.uiFlows)], l?.flowId || ''),
            choice('startPageId', '起始页面', U.pageList(E.c), l?.startPageId || ''),
            choice('repeat', '重复教学', Object.entries(U.recurrence), l?.repeat || 'unfinished'),
            choice('interrupt', '遇到紧急告警', Object.entries(U.interruption), l?.interrupt || 'resume')
          ) +
          field('event', '自动开始的游戏事件（可选）', l?.event || '') +
          (l
            ? part(
                '教学步骤',
                rows || line('先添加一个操作目标。'),
                button('lessonStep', '＋ 步骤', JSON.stringify([id]))
              ) +
              button('lessonRun', '开始走查', id) +
              button('lessonDelete', '删除教学', id)
            : ''),
        (d) => {
          if (!d.name.trim()) return '请填写教学名称';
          let fresh;
          commit((c) => {
            const data = U.keep(d, ['flowId', 'startPageId', 'repeat', 'interrupt', 'event']);
            if (l) Object.assign(l, data, { name: d.name.trim() });
            else fresh = U.create(c.design.uiLessons, d.name, { ...data, steps: [] });
          });
          if (fresh) stepDialog(fresh);
        },
        l ? '保存' : '添加第一步'
      );
      bind(f, E);
    }
    function stepDialog(l, step) {
      const c = E.c,
        d = c.design,
        options = U.motionTargets(c),
        levels = c.state.levelDesign?.triggers || [];
      const states = d.uiDisplays.flatMap((o) =>
        (o.states || []).map((v) => [JSON.stringify([o.id, v.id]), o.name + ' / ' + v.name])
      );
      const f = decide(
        step ? '教学步骤' : '添加教学步骤',
        field('name', '步骤名称', step?.name || '') +
          U.note('text', '玩家提示', step?.text || '') +
          choice(
            'target',
            '高亮对象',
            [['-1', '按动作定位，或只显示文字'], ...options.map((v, i) => [String(i), v.name])],
            U.firstChoice(options, step?.target)
          ) +
          grid(
            checkBox('mask', '压暗其他区域', step?.mask ?? true),
            checkBox('arrow', '指示箭头', step?.arrow ?? true)
          ) +
          grid(
            choice('complete', '完成条件', Object.entries(U.goals), step?.complete || 'read'),
            choice('capsuleId', '提示动作或道具', [['', '不关联'], ...U.actionList(E)], step?.capsuleId || '')
          ) +
          when('complete event', field('event', '收到的事件名', step?.event || '')) +
          when(
            'complete level',
            choice(
              'triggerId',
              '已有关卡事件',
              [
                ['', '选择关卡事件'],
                ...levels.map((v) => [
                  v.id,
                  (U.find(c.state.levelDesign.levels, v.levelId)?.name || '关卡') + ' / ' + v.name
                ])
              ],
              step?.triggerId || ''
            )
          ) +
          when(
            'complete state',
            choice('state', '显示状态', states, JSON.stringify([step?.displayId, step?.stateId]))
          ) +
          when('complete result', field('request', '等待的请求名', step?.request || '')) +
          grid(
            checkBox('skip', '玩家可跳过', step?.skip ?? true),
            checkBox('only', '仅允许指定操作', step?.only),
            checkBox('independent', '要求独立完成', step?.independent)
          ) +
          line('独立尝试会收起提示。看过、跳过、跟随提示操作都不计为独立完成。') +
          (step ? button('dropStep', '移除步骤', JSON.stringify([l.id, step.id])) : ''),
        (d) => {
          if (!d.name.trim()) return '请填写步骤名称';
          const data = {
            name: d.name.trim(),
            text: d.text,
            complete: d.complete,
            arrow: !!d.arrow,
            mask: !!d.mask,
            independent: !!d.independent,
            only: !!d.only,
            skip: !!d.skip
          };
          if (options[d.target]) data.target = options[d.target].ref;
          if (d.complete === 'click' && !data.target && !d.capsuleId) return '点击前请指定高亮对象';
          if (d.complete === 'action' && !d.capsuleId) return '请选择要执行的动作';
          if (d.complete === 'event' && !d.event.trim()) return '请填写事件名';
          if (d.complete === 'level' && !d.triggerId) return '请先在关卡设计中建立事件';
          if (d.complete === 'result' && !d.request.trim()) return '请填写操作请求名';
          if (d.independent && d.complete === 'read') return '已读只记录查看，独立完成请选择具体操作';
          if (d.complete === 'state') {
            if (!d.state) return '请先建立显示状态';
            [data.displayId, data.stateId] = JSON.parse(d.state);
          }
          for (const k of ['event', 'triggerId', 'request', 'capsuleId']) if (d[k]) data[k] = d[k].trim();
          commit(() => {
            if (step) l.steps[l.steps.indexOf(step)] = { ...U.keep(step, ['id', 'copyId']), ...data };
            else l.steps.push({ id: U.uid(), ...data });
          });
          lessonDialog(l.id);
        },
        '保存步骤'
      );
      bind(f, E);
      f.addEventListener('change', () => showWhen(f));
      showWhen(f);
    }
    const library = () =>
      part(
        '分步教学',
        E.c.design.uiLessons.map(menu).join('') || note('高亮组件，安排看提示和独立操作的步骤。'),
        B('newLesson', 'plus', '', '', '新建教学')
      );
    E.extend('lessons', library);
    E.extend('flowExtras', library);
    E.extend('walkTools', () => {
      const v = U.lessonView(E.c, s.walk);
      return B('lessons', 'book', '查看教学') + (v ? session(v) : '');
    });
    E.extend('bench-walk', () => {
      const v = U.lessonView(E.c, s.walk);
      if (!v || !v.step || v.state.finished) return '';
      return (
        '<div class="ui-clock">' +
        value('教学', v.step.name) +
        '<span class="ui-gap"></span>' +
        commands(v) +
        '</div>'
      );
    });
    const op = (id, name) => B('lessonOp', '', name, id);
    function commands({ step, state }) {
      if (state.suspended) return note('当前有紧急告警，教学已暂停。');
      if (state.finished || !step) return op('restart', '重新教学');
      const assisted = state.assisted.includes(step.id);
      return (
        (step.complete === 'read'
          ? op('seen', '已阅读')
          : state.practice
            ? op('retry', '再看提示')
            : op('practice', assisted ? '再次独立尝试' : '独立尝试')) +
        (step.complete === 'level' ? op('level', '模拟关卡事件') : '') +
        (step.skip ? op('skip', '跳过') : '')
      );
    }
    function session(v) {
      const { lesson, state, step } = v;
      return part(
        lesson.name,
        (state.finished
          ? note(state.skipped.length ? '有未完成步骤' : '教学已结束')
          : value('当前步骤', step?.name || '步骤已移除')) +
          value('已读 / 提示下完成', state.seen.length + ' / ' + state.assisted.length) +
          value('独立完成 / 跳过', state.independent.length + ' / ' + state.skipped.length) +
          (step?.independent && !state.practice && !state.finished
            ? note('收起提示并独立完成操作后进入下一步。')
            : '') +
          commands(v) +
          (state.finished ? '' : op('stop', '停止教学'))
      );
    }
    function chooseLesson() {
      const lessons = E.c.design.uiLessons;
      bind(
        decide(
          '选择教学',
          lessons.map((l) => button('lessonRun', l.name, l.id)).join('') || line('尚未创建分步教学。'),
          null,
          '关闭'
        ),
        E
      );
    }
    Object.assign(E.actions, {
      newLesson: () => lessonDialog(),
      lessonSettings: lessonDialog,
      lessons: chooseLesson,
      lessonStep(id) {
        const [l, key] = JSON.parse(id),
          lesson = byId(l);
        stepDialog(lesson, U.find(lesson.steps, key));
      },
      dropStep(id) {
        const [l, key] = JSON.parse(id),
          lesson = byId(l);
        if (confirm('移除这个教学步骤？'))
          commit(() => (lesson.steps = lesson.steps.filter((o) => o.id !== key)));
        lessonDialog(l);
      },
      lessonMove(id) {
        const [l, key] = JSON.parse(id),
          lesson = byId(l),
          i = lesson.steps.findIndex((o) => o.id === key);
        if (i > 0) commit(() => lesson.steps.splice(i - 1, 0, ...lesson.steps.splice(i, 1)));
        lessonDialog(l);
      },
      lessonDelete(id) {
        const l = byId(id);
        if (!l) return;
        if (E.c.design.uiCases.some((v) => v.steps.some((o) => o.lessonId === id)))
          return host.toast('已有验证用例引用这条教学');
        if (confirm('删除教学「' + l.name + '」及全部步骤？'))
          commit((c) => (c.design.uiLessons = c.design.uiLessons.filter((v) => v !== l)));
      },
      lessonRun(id) {
        const l = byId(id);
        if (!l?.steps.length) return host.toast('请先添加教学步骤');
        if (!s.walk || (l.flowId && l.flowId !== s.flowId)) {
          if (l.flowId) s.flowId = l.flowId;
          E.startWalk(l.startPageId || '', {});
        }
        E.walkCommand({ type: 'lesson', op: 'begin', lessonId: id });
        host.dismiss();
      },
      lessonOp(op) {
        const step = U.lessonView(E.c, s.walk)?.step;
        if (op === 'level' && step?.triggerId) E.walkCommand({ type: 'level', triggerId: step.triggerId });
        else E.walkCommand({ type: 'lesson', op });
      }
    });
  });
})();

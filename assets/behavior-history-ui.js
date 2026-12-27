'use strict';
(() => {
  const B = window.SB,
    {
      labLine: line,
      labSolo: solo,
      labList: list,
      labNumber: show,
      btn,
      ib,
      on,
      choose,
      check,
      select,
      maybe,
      pairs,
      heading,
      field,
      area,
      form,
      dynamic,
      num,
      row,
      note
    } = B,
    { esc } = K;
  const info = (time, op) => show(time) + ' 秒 · 第 ' + op + ' 步';
  const planRows = (l, k) => B.planRows(l.e.d, k, l.e.plan.id);
  function sheet(title, render, actions = {}, cls = '') {
    const d = B.dialog(title, '', 'sb-lab-sheet ' + cls),
      body = d.querySelector('.ld-content');
    function draw() {
      const top = body.scrollTop,
        left = body.scrollLeft;
      body.innerHTML = render();
      body.scrollTop = top;
      body.scrollLeft = left;
    }
    function invoke(fn, ...args) {
      try {
        fn?.(...args, d, draw);
      } catch (e) {
        body.querySelector('.sb-lab-sheet-error')?.remove();
        body.insertAdjacentHTML(
          'afterbegin',
          '<p class="sb-lab-sheet-error" role="alert">' + esc(e.message) + '</p>'
        );
        body.scrollTop = 0;
      }
    }
    body.onclick = (e) => {
      const b = e.target.closest('[data-sb]');
      if (b) invoke(actions[b.dataset.sb], b.dataset.val);
    };
    body.onchange = (e) => invoke(actions.change, e.target);
    draw();
    return d;
  }
  function modify(l, fn, text) {
    if (!l.e.edit(fn)) throw Error('未保存，请检查对象与方案引用');
    if (l.h) l.h.breaks = planRows(l, 'behaviorBreaks');
    l.render();
    if (text) l.notify(text);
  }
  function remove(l, k, id, after) {
    const item = B.find(l.e.d[k], id);
    if (!item) return;
    const extra = k === 'behaviorCases' ? '同时移除所含的预期。' : '';
    form(
      '删除「' + item.name + '」',
      note(extra + '保留其他已保存的结果，可在工程中撤销。'),
      () => {
        modify(l, (d) => B.remove(d, { [k]: new Set([id]) }));
        after?.();
        l.render();
      },
      '删除'
    );
  }
  function breakpoint(l, id) {
    const d = l.e.d,
      { scene, objects } = l.draft,
      original = B.find(d.behaviorBreaks, id);
    const actors = objects.filter((o) => B.isActor(o) && B.find(d.behaviorObjects, o.id));
    const known = B.find(d.behaviorScenes, scene.id);
    const own = B.owners(d);
    const options = (k, label, rows, p) => select(k, label, maybe(rows, '不限'), p[k] || '');
    dynamic(
      original ? '编辑断点' : '添加断点',
      original || {
        kind: 'interrupt',
        actorId: actors.find((a) => a.id === l.actorId)?.id,
        enabled: true,
        once: false,
        hits: 1
      },
      (v) => {
        const n = v.kind;
        const local = (k) => d[k].filter((a) => !v.solutionId || own.plan(k, a) === v.solutionId);
        const specific = ['transition', 'condition'].includes(n)
          ? options(
              'transitionId',
              '转换',
              local('transitions').map((t) => ({
                id: t.id,
                name: B.find(d.states, t.from)?.name + ' → ' + B.find(d.states, t.to)?.name
              })),
              v
            )
          : ['enter', 'exit'].includes(n)
            ? options('stateId', '状态', local('states'), v)
            : ['event', 'emit'].includes(n)
              ? options(
                  'eventId',
                  '事件',
                  local('behaviorInputs').filter((a) => a.kind === 'event'),
                  v
                )
              : ['nodeStart', 'success', 'failure'].includes(n)
                ? options('nodeId', '节点', local('behaviorNodes'), v)
                : n === 'write'
                  ? options(
                      'inputId',
                      '参数或变量',
                      local('behaviorInputs').filter((a) => a.kind !== 'event'),
                      v
                    )
                  : n === 'time'
                    ? num('time', '暂停时刻（秒）', v.time ?? l.sim.q.time)
                    : '';
        return (
          row(choose('kind', '暂停位置', B.breakKinds, n), field('name', '名称（可选）', v.name)) +
          (n === 'time'
            ? ''
            : row(
                options('actorId', '仅此对象', actors, v),
                options('solutionId', '仅此行为', d.behaviorPlans, v)
              )) +
          specific +
          field('expression', '附加条件（可选）', v.expression) +
          note('例如 [声源距离（米）] < 10。留空时只按暂停位置判断。') +
          (n !== 'time' ? num('hits', '每命中几次暂停', v.hits ?? 1, 1) : '') +
          row(
            check('enabled', '启用', v.enabled !== false),
            check('once', '只停一次', v.once),
            known ? check('here', '只在当前场景', v.here ?? !!(v.actorId || v.sceneId)) : ''
          )
        );
      },
      (v) => {
        if (v.expression && B.formulaSyntax(v.expression)) return B.formulaSyntax(v.expression);
        if (v.hits != null && !Number.isSafeInteger(v.hits)) return '请输入整数次数';
        if (v.kind === 'time' && v.time == null) return '请输入暂停时刻';
        if (known && (v.here || v.actorId)) v.sceneId = scene.id;
        delete v.here;
        v.name = v.name.trim() || B.breakKinds[v.kind] + (v.kind === 'time' ? ' · ' + v.time + ' 秒' : '');
        modify(
          l,
          (d) => {
            const next = { id: id || B.id(), planId: l.e.plan.id, ...v };
            if (id)
              d.behaviorBreaks.splice(
                d.behaviorBreaks.findIndex((a) => a.id === id),
                1,
                next
              );
            else d.behaviorBreaks.push(next);
          },
          '断点已保存'
        );
        l.h.current.counts.delete(id);
      },
      ['kind', 'solutionId']
    );
  }
  function breakList(l) {
    const a = planRows(l, 'behaviorBreaks');
    return (
      heading('暂停位置', ib('breakAdd', 'add', '添加断点')) +
      list(
        a,
        (b) =>
          line(
            b.name,
            (l.h.current.counts.get(b.id) || 0) + ' 次',
            btn('toggleBreak', b.enabled === false ? '启用' : '禁用', '', b.id, 'sb-plain') +
              ib('breakEdit', 'sliders', '编辑断点', b.id) +
              ib('breakRemove', 'remove', '移除断点', b.id)
          ) + (b.expression ? note(b.expression) : ''),
        '添加断点后，可在行为中断前或指定时刻检查现场。'
      ) +
      (a.length
        ? row(
            btn('disableBreaks', a.every((r) => r.enabled === false) ? '全部启用' : '全部禁用'),
            btn('clearBreaks', '清除全部')
          )
        : '')
    );
  }
  function branchForm(l, mode, id) {
    const h = l.h,
      b = id ? B.find(h.branches, id) : h.current;
    const edit = mode === 'edit';
    form(
      edit ? '分支名称与备注' : mode === 'copy' ? '复制分支' : '从此处建立分支',
      field(
        'name',
        '分支名称',
        edit ? b.name : mode === 'copy' ? b.name + ' 副本' : '分支 ' + h.branches.length
      ) +
        area('notes', '备注', edit || mode === 'copy' ? b.notes : '') +
        (!edit ? note('保留「' + b.name + '」的后续记录。') : ''),
      ({ name, notes }) => {
        if (!name.trim()) return '请填写分支名称';
        if (edit) Object.assign(b, { name: name.trim(), notes });
        else {
          if (mode === 'copy') h.select(id);
          h.fork(name.trim(), notes);
        }
        l.showBranch(h.sim);
      },
      edit ? '保存' : '建立分支'
    );
  }
  function compare(l) {
    const h = l.h,
      branches = h.branches;
    if (branches.length < 2) return l.notify('请先从一个历史时刻建立分支');
    let left = h.current.id,
      right = branches.find((a) => a.id !== left).id,
      when = l.sim.q.time,
      event = '';
    const events = new Map();
    for (const b of branches)
      for (const a of b.tip.log)
        if (['event', 'enter', 'transition'].includes(a.kind))
          events.set(JSON.stringify([a.kind, a.actor, a.eventId || a.state || a.edge]), a.text);
    const view = (id) => {
      const b = B.find(branches, id);
      const e =
        event &&
        b.tip.log.find((a) => JSON.stringify([a.kind, a.actor, a.eventId || a.state || a.edge]) === event);
      if ((event && !e) || (!event && when > b.tip.q.time))
        return note(event ? '这条分支中没有该事件。' : '分支只执行到 ' + show(b.tip.q.time) + ' 秒。');
      const sim = e ? h.read(b, e.op, e.time) : h.read(b, null, when);
      return (
        heading(info(sim.q.time, sim.q.op)) +
        note(b.notes) +
        sim.q.actors
          .map(
            (o) =>
              heading(o.name) +
              line('位置', show(o.x) + ', ' + show(o.y)) +
              o.runs
                .map(
                  (r) =>
                    line(
                      sim.map.behaviorPlans.get(r.id).name,
                      r.path.map((n) => sim.map.states.get(n.at).name).join(' › ') ||
                        r.blocked ||
                        B.statuses[r.tree.status] ||
                        '未运行'
                    ) +
                    line('目标', r.target.known?.name || '无') +
                    [...r.values]
                      .map(([k, v]) => line(sim.map.behaviorInputs.get(k)?.name || k, B.fmt(v)))
                      .join('')
                )
                .join('')
          )
          .join('') +
        heading('最近判断') +
        sim.log
          .filter((a) => ['condition', 'transition', 'reject', 'interrupt'].includes(a.kind))
          .slice(-3)
          .map((a) => note(a.text))
          .join('')
      );
    };
    sheet(
      '对照分支',
      () =>
        row(
          select('event', '对齐到首次发生', [['', '按时间'], ...events], event),
          event ? '' : num('time', '比较时刻（秒）', when)
        ) +
        '<div class="sb-split">' +
        [left, right]
          .map(
            (id, i) =>
              '<div>' + solo(i ? 'right' : 'left', '分支 ' + (i + 1), pairs(branches), id) + view(id) + '</div>'
          )
          .join('') +
        '</div>',
      {
        change: (t, _, draw) => {
          if (t.name === 'left') left = t.value;
          if (t.name === 'right') right = t.value;
          if (t.name === 'time') when = Math.max(0, +t.value);
          if (t.name === 'event') event = t.value;
          draw();
        }
      }
    );
  }
  function retry(l) {
    const sim = l.sim,
      d = l.e.d,
      plan = l.active().r?.id || l.e.plan.id;
    const params = B.planRows(d, 'behaviorInputs', plan).filter(
      (i) => i.kind !== 'event' && (i.scope || 'parameter') === 'parameter'
    );
    const own = B.owners(d);
    const edges = d.transitions.filter((t) => own.plan('transitions', t) === plan);
    const issue = B.compatible(sim, l.e.s, l.draft);
    dynamic(
      '按当前设计重试',
      {},
      (v, changed) => {
        const input = B.find(params, v.inputId),
          t = B.find(edges, v.edge);
        return (
          note(issue ? issue + '。可以从头重试。' : '从存档点重试会保留计时、随机进度和已经发生的操作。') +
          select('inputId', '临时调整参数', maybe(params, '沿用当前设计'), v.inputId || '') +
          (input
            ? B.dataField(
                l.e,
                'value',
                '新值',
                input,
                changed === 'inputId' ? input.value : (v.value ?? input.value)
              )
            : '') +
          select(
            'edge',
            '临时调整转换',
            maybe(
              edges.map((a) => ({
                id: a.id,
                name: B.find(d.states, a.from)?.name + ' → ' + B.find(d.states, a.to)?.name
              })),
              '沿用当前设计'
            ),
            v.edge || ''
          ) +
          (t
            ? field(
                'expression',
                '替换条件（布尔表达式）',
                changed === 'edge' ? t.expression : (v.expression ?? t.expression)
              ) +
              (['timeout', 'delay'].includes(t.trigger)
                ? num('seconds', t.secondsId ? '改用固定秒数' : '计时（秒）', t.secondsId ? undefined : t.seconds)
                : '')
            : '') +
          note('临时值只用于新分支。从头重试会重放输入，不会沿用当时的人工回答。')
        );
      },
      (v, cmd) => {
        const s = { ...l.e.s, behavior: structuredClone(d) };
        if (v.inputId) {
          const i = B.find(s.behavior.behaviorInputs, v.inputId);
          i.value = B.parseData(i, v.value);
          if (!B.accepts(i, i.value)) return '请核对参数的类型和值';
        }
        if (v.edge) {
          const t = B.find(s.behavior.transitions, v.edge);
          if (v.expression) {
            if (B.formulaSyntax(v.expression)) return B.formulaSyntax(v.expression);
            Object.assign(t, { condition: 'expression', expression: v.expression });
          }
          if (v.seconds != null) {
            t.seconds = v.seconds;
            delete t.secondsId;
          }
        }
        B.propagate(s.behavior, d);
        const beginning = cmd === 'start';
        const next = beginning
          ? new B.Simulation(s, B.scenarioOf(sim, sim.scene.name))
          : B.revise(sim, s, l.draft);
        if (beginning) next.advance(sim.q.time);
        l.h.add(next, '重试 ' + l.h.branches.length, '', l.h.current.name);
        l.showBranch(next);
      },
      ['inputId', 'edge'],
      [...(!issue ? [['resume', '从存档点重试']] : []), ['start', '从头重试']]
    );
  }
  function branchList(l) {
    const h = l.h;
    const records = planRows(l, 'behaviorRecords').slice().reverse();
    return (
      heading('推演分支', btn('fork', '从此处分支', 'add')) +
      h.branches
        .map(
          (b) =>
            line(
              b.name,
              show(b.tip.q.time) + ' 秒',
              btn('branch', b === h.current ? '回到末尾' : '切换', '', b.id, 'sb-plain ' + on(b === h.current)) +
                ib('branchEdit', 'sliders', '改名或备注', b.id) +
                ib('branchCopy', 'copy', '复制分支', b.id) +
                (h.branches.length > 1 ? ib('branchDrop', 'remove', '删除分支', b.id) : '')
            ) + (b.notes ? note(b.notes) : '')
        )
        .join('') +
      row(btn('compareBranches', '并排对照', 'multi'), btn('retry', '修改后重试', 'reset')) +
      row(
        btn('saveRecord', '保存记录', 'check'),
        btn('makeCase', '转为用例', 'inspect'),
        btn('analyzeRun', '分析此次推演', 'book')
      ) +
      heading('已保存的记录') +
      list(
        records,
        (a) =>
          line(
            a.name,
            show(a.history.time) + ' 秒',
            ib('recall', 'play', '回看记录', a.id) +
              ib('caseRecord', 'inspect', '将记录转为用例', a.id) +
              ib('recordDrop', 'remove', '移除记录', a.id)
          ),
        '推演分支只保留在当前会话。保存记录后可随工程重开。'
      )
    );
  }
  function install(l) {
    const cache = new Map();
    l.attach = () => {
      const sim = l.sim,
        scene = sim.scene.id;
      let h = cache.get(scene);
      if (!h) {
        h = new B.History(sim);
        cache.set(scene, h);
      } else if (
        h.current.tip.q.time ||
        h.current.tip.commands.length ||
        h.current.tip.q.pending ||
        h.current.tip.q.stop
      ) {
        h.add(sim, '重启 ' + h.branches.length, '', h.current.name);
      } else {
        h.current.tip = sim;
        h.current.points = [];
        h.current.counts.clear();
        h.current.marks = [];
        h.current.steps = [];
        delete h.current.skipped;
        h.sim = sim;
        h.watch(h.current);
      }
      l.h = h;
      h.breaks = planRows(l, 'behaviorBreaks');
      l.focusChart = '';
      l.follow = true;
      l.overlay = null;
    };
    l.showBranch = (sim) => {
      l.pause();
      l.sim = sim;
      l.render();
    };
    l.beforeEdit = () => {
      const back = l.h.sim !== l.h.current.tip;
      l.sim = l.h.resume();
      if (back) l.notify('已从这里建立新分支，原分支的后续记录已保留');
    };
    l.branches = () => branchList(l);
    l.breaks = () => breakList(l);
    l.logTools = () =>
      !l.sim ? '' : btn('timeline', '时间轴', 'clock') + btn('branches', '分支 ' + l.h.branches.length, 'multi');
    const A = l.actions;
    Object.assign(A, {
      breakAdd: () => breakpoint(l),
      breakEdit: (id) => breakpoint(l, id),
      breakRemove: (id) => remove(l, 'behaviorBreaks', id),
      toggleBreak: (id) =>
        modify(l, (d) => {
          const p = B.find(d.behaviorBreaks, id);
          p.enabled = p.enabled === false;
        }),
      disableBreaks: () =>
        modify(l, (d) => {
          const all = B.planRows(d, 'behaviorBreaks', l.e.plan.id),
            enabled = all.every((b) => b.enabled === false);
          for (const b of all) b.enabled = enabled;
        }),
      clearBreaks: () =>
        form(
          '清除当前方案的全部断点？',
          note('已保存的记录保持不变。'),
          () =>
            modify(l, (d) =>
              B.remove(d, { behaviorBreaks: new Set(planRows(l, 'behaviorBreaks').map((b) => b.id)) })
            ),
          '清除'
        ),
      back: () => l.showBranch(l.h.back()),
      branches: () => {
        l.tool = 'branches';
        A.tab('debug');
      },
      fork: () => branchForm(l),
      branchEdit: (id) => branchForm(l, 'edit', id),
      branchCopy: (id) => branchForm(l, 'copy', id),
      branchDrop: (id) =>
        form(
          '删除推演分支？',
          note('删除后无法恢复，已保存的记录继续保留。'),
          () => {
            l.h.remove(id);
            l.showBranch(l.h.sim);
          },
          '删除'
        ),
      branch: (id) => l.showBranch(l.h.select(id)),
      compareBranches: () => compare(l),
      retry: () => retry(l),
      analyzeRun: () =>
        l.e.actions.task({ kind: 'analysis', sim: l.sim, goal: '分析当前推演，找出异常决策和可能原因。' }),
      saveRecord: () =>
        form(
          '保存推演记录',
          field('name', '记录名称', l.h.current.name + ' · ' + show(l.sim.q.time) + ' 秒') +
            area('notes', '备注', l.h.current.notes) +
            note('保留到当前时刻的设计、种子、输入和实际判断。'),
          (v) => {
            if (!v.name.trim()) return '请填写记录名称';
            modify(
              l,
              (_, s) => B.preserve(s, l.sim, v.name.trim(), v.notes, l.h.current.parent),
              '记录已随工程保存'
            );
          },
          '保存'
        ),
      recall: (id) => {
        const a = B.find(l.e.d.behaviorRecords, id),
          sim = B.recall(a);
        l.h.add(sim, a.name, a.notes);
        l.showBranch(sim);
        l.notify('正在回看保存时的设计');
      },
      recordDrop: (id) => remove(l, 'behaviorRecords', id)
    });
  }
  Object.assign(B, { labSheet: sheet, labEdit: modify, labRemove: remove, labRows: planRows, labTime: info });
  B.labModules.push(install);
})();

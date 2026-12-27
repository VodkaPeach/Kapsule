'use strict';
(() => {
  const B = window.SB,
    {
      labLine: line,
      labNumber: show,
      labList: list,
      labSolo: solo,
      btn,
      ib,
      pairs,
      field,
      num,
      row,
      note,
      heading,
      section
    } = B,
    { esc } = K;
  const categories = {
    decision: '一轮决策',
    event: '收到事件',
    emit: '发出事件',
    enter: '进入状态',
    exit: '离开状态',
    transition: '转换',
    condition: '条件',
    reject: '未采用',
    nodeStart: '开始节点',
    node: '节点结果',
    rules: '判断规则',
    nested: '子状态图',
    step: '步骤',
    call: '进入调用',
    return: '返回',
    target: '目标',
    sense: '感知',
    write: '变量',
    edit: '临时修改',
    timer: '计时到期',
    pause: '计时暂停',
    cancel: '取消计时',
    random: '随机',
    interrupt: '通道争用',
    resume: '恢复',
    ask: '等待回答',
    answer: '人工回答',
    stop: '异常',
    blocked: '受阻'
  };
  const steps = {
    chain: '执行步骤',
    sense: '更新感知',
    arbitrate: '分配通道',
    prepare: '准备候选',
    evaluate: '判断图表',
    commitChart: '应用图表结果',
    finish: '完成决策',
    trace: '执行调用',
    input: '接收输入',
    check: '判断条件',
    apply: '采用转换',
    propose: '检查转换',
    delivery: '送达消息',
    commit: '提交转换',
    during: '持续动作',
    pulse: '定时判断',
    choose: '选择转换',
    fire: '计时到期',
    ready: '延迟完成',
    wait: '检查等待',
    ...categories
  };
  const who = (sim, id) => sim.actor(id)?.name || '推演';
  const title = (a) => a.time + ' s · ' + a.op;
  function traceLine(sim, a) {
    const extra = [];
    if (a.priority != null) extra.push('优先级 ' + a.priority + (a.tied ? ' · 同级按顺序' : ''));
    if (a.manual) extra.push('人工操作');
    if (a.preset) extra.push('预设答案');
    if (a.by && sim.map.behaviorPlans.has(a.by)) extra.push('占用者 · ' + sim.map.behaviorPlans.get(a.by).name);
    if (a.until != null) extra.push('冷却至 ' + a.until + ' 秒');
    if (a.inputId && a.before !== undefined) extra.push('原值 ' + B.fmt(a.before) + '，现值 ' + B.fmt(a.value));
    if (a.kind === 'random')
      extra.push(
        '种子 ' +
          sim.q.seed +
          ' · 第 ' +
          a.turn +
          ' 次' +
          (a.weights ? ' · 权重 ' + JSON.stringify(a.weights) : '')
      );
    for (const e of a.evidence || [])
      extra.push(
        [
          e.name,
          B.fmt(e.left),
          B.fmt(e.right),
          e.value === true ? '成立' : e.value === false ? '不成立' : e.error || '缺少输入'
        ].join(' · ')
      );
    if (a.kind === 'rules')
      for (const e of a.decision.log)
        extra.push(
          e.name +
            ' · ' +
            (e.results || []).map((v) => v.name + ' ' + B.fmt(v.value) + ' ' + v.test).join('，') +
            ' · ' +
            (a.decision.hits.includes(e.id) ? '命中' : e.ok ? '优先级较低' : '不成立')
        );
    if (a.eventId) {
      if (a.payload) for (const [k, v] of Object.entries(a.payload)) extra.push(k + ' · ' + B.fmt(v));
      const chain = [a.source, ...(a.via || []), a.sender, ...(a.recipients || [a.receiver])]
        .filter(Boolean)
        .map((v) => who(sim, v));
      if (chain.length) extra.push('传播 · ' + chain.filter((v, i) => v !== chain[i - 1]).join(' → '));
      if (a.cause) extra.push('起因 · ' + (sim.map.behaviorInputs.get(a.cause)?.name || a.cause));
    }
    for (const e of a.scores || [])
      extra.push((e.o?.name || e.id) + ' · ' + B.fmt(e.score) + ' · ' + (e.why || '可选'));
    return (
      '<div class="sb-trace">' +
      btn('seek', title(a), '', a.op, 'sb-plain') +
      '<span>' +
      esc(who(sim, a.actor)) +
      '</span><div>' +
      (extra.length
        ? '<details><summary>' + esc(a.text) + '</summary>' + extra.map(note).join('') + '</details>'
        : esc(a.text)) +
      '</div></div>'
    );
  }
  function timeline(l) {
    const b = l.h.current,
      sim = b.tip;
    let time = l.sim.q.time,
      op = l.sim.q.op,
      actor = '',
      kind = '',
      query = '',
      page = 0,
      expand = false;
    const seek = (v, d) => {
      l.actions.seekEntry(v);
      d.close();
    };
    const size = 80;
    B.labSheet(
      '执行时间轴 · ' + b.name,
      () => {
        const rows = sim.log.filter(
          (e) =>
            (!actor || actor === e.actor) &&
            (!kind || kind === e.kind) &&
            (!query || e.text.toLowerCase().includes(query.toLowerCase()))
        );
        const slice = rows
          .slice()
          .reverse()
          .slice(page * size, page * size + size);
        const group = new Map();
        for (const a of slice) {
          if (!group.has(a.time)) group.set(a.time, []);
          group.get(a.time).unshift(a);
        }
        const at = b.steps.filter((a) => a.time === time);
        return (
          row(
            num('time', '时刻（秒）', time, 0, sim.q.time),
            btn('go', '到此时刻', 'clock'),
            num('op', '操作序号', op, 0, sim.q.op),
            btn('byOp', '到此操作', 'right')
          ) +
          '<input type="range" name="cursor" min="0" max="' +
          sim.q.op +
          '" value="' +
          op +
          '" aria-label="执行位置">' +
          (at.length
            ? section(
                show(time) + ' 秒的 ' + at.length + ' 项操作',
                at
                  .map((s) =>
                    line(
                      steps[s.kind] || s.kind,
                      who(sim, s.actor),
                      btn('seek', '第 ' + s.op + ' 步', '', s.op, 'sb-plain ' + B.on(s.op === op))
                    )
                  )
                  .join(''),
                expand
              )
            : '') +
          row(
            field('query', '搜索记录', query, 'search'),
            solo('actor', '按对象筛选', [['', '全部对象'], ...pairs(sim.q.actors)], actor),
            solo('kind', '按类型筛选', [['', '全部记录'], ...Object.entries(categories)], kind)
          ) +
          heading(
            '共 ' + rows.length + ' 条',
            (page ? btn('prev', '较新记录', 'left') : '') +
              ((page + 1) * size < rows.length ? btn('next', '较早记录', 'right') : '')
          ) +
          list(
            [...group],
            ([t, events]) =>
              section(
                show(t) + ' 秒 · ' + events.length + ' 项',
                events.map((e) => traceLine(sim, e)).join(''),
                true
              ),
            '没有符合条件的操作。'
          )
        );
      },
      {
        seek,
        go: (_, d) => {
          l.showBranch(l.h.seek(null, time));
          d.close();
        },
        byOp: (_, d) => seek(op, d),
        change: (t, _, draw) => {
          if (t.name === 'cursor' || t.name === 'op') {
            op = Math.max(0, Math.min(sim.q.op, Math.round(+t.value)));
            time = b.steps.find((a) => a.op === op)?.time ?? 0;
            expand = true;
          }
          if (t.name === 'time') {
            time = Math.max(0, Math.min(sim.q.time, +t.value));
            op = b.steps.findLast((a) => a.time <= time)?.op || 0;
            expand = true;
          }
          if (t.name === 'actor') actor = t.value;
          if (t.name === 'query') query = t.value;
          if (t.name === 'kind') kind = t.value;
          page = 0;
          if (!['op', 'time'].includes(t.name)) draw();
        },
        prev: (_, d, draw) => {
          page--;
          draw();
        },
        next: (_, d, draw) => {
          page++;
          draw();
        }
      }
    );
  }
  const objectChoice = (l, o, r) =>
    solo('object', '查看对象', pairs(l.sim.q.actors), o.id) +
    (o.runs.length > 1
      ? solo('actorPlan', '查看行为', pairs(o.runs.map((a) => l.sim.map.behaviorPlans.get(a.id))), r?.id)
      : '');
  function decisions(l, o, r) {
    const sim = l.sim,
      log = sim.log.filter((e) => e.actor === o.id && e.plan === r.id),
      q = sim.q;
    const trail = r.path.map((a) => sim.map.states.get(a.at)?.name);
    const calls = [];
    for (const e of log)
      if (e.kind === 'call') calls.push(sim.map.machines.get(e.machineId)?.name);
      else if (e.kind === 'return') calls.pop();
    const next = q.jobs.find((j) => j.actor === o.id && j.plan === r.id),
      step = sim.map.behaviorSteps.get(next?.stepId || next?.ids?.[0]);
    const path = [
      sim.map.behaviorPlans.get(r.id)?.name,
      ...trail,
      ...calls,
      step?.text || B.operations[step?.kind]
    ].filter(Boolean);
    const last = log.findLast((e) => e.kind === 'transition');
    return (
      heading('调用路径', ib('timeline', 'clock', '查看时间轴')) +
      note(path.join(' › ')) +
      (r.path.length ? line('当前状态已停留', show(q.time - r.path.at(-1).entered) + ' 秒') : '') +
      (last
        ? line('最近转换', last.text, ib('designItem', 'right', '查看转换', 'transitions|' + last.edge))
        : '') +
      (r.blocked ? note(r.blocked) : '') +
      heading('候选转换') +
      list(
        r.path.flatMap((a) => sim.chart(a.machineId).outgoing.get(a.at) || []),
        (t) => {
          const e = log.findLast(
              (a) => a.edge === t.id && a.round === q.round && ['condition', 'reject'].includes(a.kind)
            ),
            sc = sim.chart(t.machineId);
          return (
            line(
              B.trigger(sc, t) + ' → ' + sim.map.states.get(t.to)?.name,
              '优先级 ' + (t.priority ?? 50),
              ib('designItem', 'right', '定位转换', 'transitions|' + t.id)
            ) + note(e?.text || '尚未判断 · ' + B.condition(sc, t))
          );
        },
        '当前没有候选转换。'
      ) +
      heading('采用与排除的原因') +
      list(
        log
          .filter((e) =>
            ['condition', 'reject', 'random', 'interrupt', 'resume', 'rules', 'stop', 'ask', 'target'].includes(
              e.kind
            )
          )
          .slice(-12)
          .reverse(),
        (e) => traceLine(sim, e),
        '执行到判断时，这里会列出实际输入和原因。'
      )
    );
  }
  function watch(l, o, r) {
    const sim = l.sim,
      q = sim.q;
    const variables = [...r.details]
      .map(([id, a]) => {
        const input = sim.map.behaviorInputs.get(id),
          local = o.values?.find((v) => v.inputId === id);
        const last = sim.log.findLast(
          (e) => e.actor === o.id && e.plan === r.id && e.kind === 'write' && e.inputId === id
        );
        const source = last?.external
          ? '推演输入'
          : last?.stepId
            ? sim.map.behaviorSteps.get(last.stepId)?.text || '执行步骤'
            : last
              ? '行为写入'
              : local
                ? '场景初值'
                : a.source;
        return {
          id,
          name: input.name,
          value: r.values.get(id),
          source,
          prev: last?.before,
          start: local?.value ?? a.value,
          last
        };
      })
      .sort((a, b) => Number(l.pins.has(b.id)) - Number(l.pins.has(a.id)));
    const filter = l.watchQuery || '';
    return (
      heading('参数与变量', ib('temp', 'sliders', '临时修改', 'value')) +
      field('watchQuery', '搜索变量', filter, 'search') +
      list(
        variables.filter((v) => v.name.toLowerCase().includes(filter.toLowerCase())),
        (v) =>
          line(
            v.name,
            B.fmt(v.value),
            ib('pinWatch', 'pin', l.pins.has(v.id) ? '取消固定' : '固定关注', v.id, B.on(l.pins.has(v.id)))
          ) + note('初始 ' + B.fmt(v.start) + (v.last ? ' · 上次 ' + B.fmt(v.prev) : '') + ' · ' + v.source),
        '没有匹配的变量。'
      ) +
      heading('通道') +
      list([...(o.channels || [])], ([key, a]) => line(key, a.name), '没有占用通道。') +
      heading('计时器') +
      list(
        q.timers.filter((t) => t.actor === o.id),
        (t) =>
          line(
            (sim.map.behaviorPlans.get(t.plan)?.name || o.name) + ' · ' + (t.name || '定时'),
            show(t.due - q.time) + ' 秒',
            ib('timer', 'clock', '修改剩余时间', t.uid)
          ),
        '没有运行中的计时器。'
      ) +
      [...r.timers, ...[...r.saved.values()].flatMap((a) => a.timers || [])]
        .map((t) => line(t.name, '已暂停 · ' + show(t.remaining ?? t.duration ?? 0) + ' 秒'))
        .join('') +
      sim.log
        .filter((e) => e.actor === o.id && e.kind === 'cancel')
        .slice(-4)
        .map((e) => note(show(e.time) + ' 秒 · ' + e.text))
        .join('')
    );
  }
  function targets(l, o, r) {
    const sim = l.sim,
      q = sim.q;
    return (
      heading('当前目标', ib('temp', 'focus', '指定目标', 'target')) +
      line(r.target.known?.name || '无', r.target.why || '尚未选择') +
      heading('候选评分') +
      list(
        r.target.scores || [],
        (a) =>
          line(a.o?.name || a.id, '得分 ' + B.fmt(a.score)) +
          note(
            [
              a.why,
              ...Object.entries(a.metrics || {})
                .filter(([k, v]) => typeof v === 'number' && !['距离', '威胁', '可信度', '生命'].includes(k))
                .map(
                  ([k, v]) =>
                    (({
                      distance: '距离',
                      threat: '威胁',
                      health: '生命',
                      confidence: '置信度',
                      firstSeen: '首次发现',
                      at: '最近发现',
                      lostAt: '失去目标'
                    })[k] || k) +
                    ' ' +
                    show(v)
                )
            ]
              .filter(Boolean)
              .join(' · ')
          ),
        '还没有候选目标。'
      ) +
      heading('感知与记忆') +
      list(
        [...r.senses.values()].filter((v) => v.known),
        (v) =>
          line(v.known.name || who(sim, v.known.id), [v.known.x, v.known.y].map(B.fmt).join(', ')) +
          note(
            v.lostAt != null
              ? '失去目标 ' + show(q.time - v.lostAt) + ' 秒'
              : '来自 ' + (sim.map.behaviorSenses.get(v.senseId)?.name || '感知')
          ),
        '暂无记忆。'
      ) +
      heading('群组报告') +
      list(q.reports, (a) => line(who(sim, a.by), a.known?.name || a.topic || '已报告'), '暂无报告。') +
      heading('事件队列', ib('timeline', 'clock', '查看事件传播')) +
      list(o.inbox, (a) => line('当前收到', sim.map.behaviorInputs.get(a.eventId)?.name), '本轮没有新事件。') +
      [...q.jobs, ...q.timers.map((t) => ({ ...t.task, due: t.due }))]
        .filter((j) => j.actor === o.id && ['delivery', 'input'].includes(j.kind))
        .map((j) =>
          line(
            j.row?.name || sim.map.behaviorInputs.get(j.message?.eventId)?.name,
            j.due != null ? show(j.due) + ' 秒' : '等待处理'
          )
        )
        .join('')
    );
  }
  function install(l) {
    l.tabs.debug = '调试';
    l.tool = 'decisions';
    l.pins = new Set();
    const tabs = {
      decisions: '决策与调用',
      watch: '变量、通道与计时器',
      targets: '目标、记忆与消息',
      breaks: '断点',
      branches: '分支与记录'
    };
    l.sceneView = () => B.chartView(l);
    l.caption = () => B.chartTools(l);
    l.side = () => {
      if (l.tab === 'verify') return l.verify?.();
      if (l.tab !== 'debug') return;
      if (!l.sim) return note(l.error);
      const { o, r } = l.active();
      const tool = l.tool;
      return (
        solo('debugTool', '调试内容', Object.entries(tabs), tool) +
        (['breaks', 'branches'].includes(tool)
          ? l[tool]()
          : !o
            ? note('请先添加主体。')
            : objectChoice(l, o, r) +
              (!r ? note('这个对象没有启用的行为。') : { decisions, watch, targets }[tool](l, o, r))) +
        (!['breaks', 'branches'].includes(tool)
          ? row(btn('debugTab', '断点', 'add', 'breaks'), btn('branches', '分支与记录', 'multi'))
          : '')
      );
    };
    l.changeExtra = (t) => {
      if (t.name === 'debugTool') {
        l.tool = t.value;
        l.el('side').scrollTop = 0;
      } else if (t.name === 'watchQuery') l.watchQuery = t.value;
      else if (t.name === 'liveChart') {
        l.focusChart = t.value;
        l.follow = false;
        l.el('scene').scrollTo(0, 0);
      } else if (t.name === 'follow') l.follow = t.checked;
      else l.changeVerify?.(t);
    };
    l.el('scene').addEventListener('keydown', (e) => {
      if (['Enter', ' '].includes(e.key) && e.target.matches('g[data-sb]')) {
        e.preventDefault();
        l.actions.designItem(e.target.dataset.val);
      }
    });
    l.renderExtra = () => {
      if (l.reportVisible?.() && l.viewedReport !== l.report) {
        l.viewedReport = l.report;
        l.root.querySelector('.ld-content').scrollTop = 0;
        l.el('scene').scrollTo(0, 0);
        l.el('side').scrollTo(0, 0);
      } else if (!l.reportVisible?.()) l.viewedReport = null;
      if (l.follow && l.tab === 'debug') {
        const box = l.el('scene'),
          node = [...box.querySelectorAll('.sb-live-node.current')].at(-1);
        if (node) {
          const r = node.getBoundingClientRect(),
            b = box.getBoundingClientRect();
          if (r.left < b.left || r.right > b.right) box.scrollLeft += r.left - b.left - (b.width - r.width) / 2;
          if (r.top < b.top || r.bottom > b.bottom) box.scrollTop += r.top - b.top - (b.height - r.height) / 2;
        }
      }
    };
    Object.assign(l.actions, {
      debugTab: (id) => {
        l.tool = id;
        l.actions.tab('debug');
      },
      pinWatch: (id) => {
        if (!l.pins.delete(id)) l.pins.add(id);
        l.render();
      },
      seek: (op) => l.actions.seekEntry(op),
      seekEntry: (op) => l.showBranch(l.h.seek(+op)),
      timeline: () => timeline(l),
      designItem: (val) => B.designItem(l, val),
      leaveCover: () => {
        l.overlay = null;
        l.render();
      }
    });
  }
  B.traceLine = traceLine;
  B.labModules.push(install);
})();

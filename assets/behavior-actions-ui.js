'use strict';
(() => {
  const B = window.SB,
    { select, field, area, row, check, note, section, pairs, num, maybe, form, choose } = B;
  const execution = { instant: '立即完成', until: '满足完成条件', manual: '人工确认', external: '外部逻辑' };
  const unmodified = new Set(['id', 'stateId', 'transitionId', 'order', 'when', 'baseId', 'ownFields']);
  function stepFields(e, v, changed) {
    const d = e.d,
      id = e.ui.planId,
      k = v.kind,
      events = e.chartEvents(),
      inputs = e.chartTargets().filter((i) => i.scope !== 'attribute');
    const groups = B.planRows(d, 'behaviorConditions', id).filter((a) => !a.parentId);
    const config = (key, label, list, empty) => select(key, label, maybe(list, empty), v[key] || '');
    const duration = (name = 'seconds', label = '持续秒数') => num(name, label, v[name] ?? 1);
    const object = () =>
      field(
        'destination',
        '位置或对象',
        v.destination,
        'text',
        '',
        'placeholder="目标、最后位置、对象名或 12, 5"'
      );
    const route = () =>
      choose('receiver', '接收对象', B.receivers, v.receiver || 'self') +
      (v.receiver === 'nearby'
        ? num('radius', '范围半径', v.radius ?? 5)
        : v.receiver === 'capsule'
          ? config('capsuleId', '接收胶囊', e.s.items)
          : v.receiver === 'team'
            ? field('recipient', '协作组', v.recipient)
            : v.receiver === 'object'
              ? field('recipient', '对象标识', v.recipient, 'text', '', 'placeholder="留空使用当前目标"')
              : '');
    const randoms = B.planRows(d, 'behaviorRandoms', id).filter((a) => a.mode === 'range');
    const random = config('randomId', '随机区间', randoms, '按填写的值执行');
    if (changed === 'kind') {
      for (const key of [
        'inputId',
        'value',
        'expression',
        'capsuleId',
        'payload',
        'execution',
        'randomId',
        'targetId',
        'travel',
        'backTo',
        'turnSpeed',
        'tolerance',
        'replan',
        'onFailure',
        'speed',
        'distance'
      ])
        delete v[key];
    }
    let main = '';
    if (k === 'call')
      main =
        select('targetId', '子行为', [['', '选择要调用的图表'], ...e.chartTypes()], v.targetId || '') +
        note('保存后可在步骤旁设置调用参数。');
    if (['describe', 'action', 'external'].includes(k))
      main =
        config('capsuleId', '引用胶囊', e.s.items, '仅填写说明') +
        (k === 'describe' ? note('动作在推演中显示为说明，不执行游戏逻辑。') : '');
    if (B.variableOps.includes(k)) {
      const opts = ['increase', 'decrease'].includes(k)
        ? inputs.filter((i) => B.numericKinds.includes(i.kind))
        : inputs;
      const i = B.find(opts, v.inputId) || opts[0];
      if (!i) main = note('请先添加可写入的参数或变量。');
      else {
        main = select('inputId', k === 'set' ? '参数' : '变量', pairs(opts), i.id);
        if (k !== 'clear') {
          if (k === 'set')
            main += B.dataField(e, 'value', '设为', i, changed === 'inputId' ? i.value : (v.value ?? i.value));
          else main += num('amount', '增减量', v.amount ?? 1);
          main += field(
            'expression',
            '改用表达式',
            v.expression,
            'text',
            '',
            'placeholder="例如 [警戒程度] + 10"'
          );
          if (B.numericKinds.includes(i.kind)) main += random;
        }
      }
    }
    if (['emit', 'timer', 'interact'].includes(k)) {
      main += events.length
        ? select(
            k === 'emit' ? 'inputId' : 'waitEventId',
            '发送事件',
            pairs(events),
            k === 'emit' ? v.inputId : v.waitEventId
          )
        : note('请先新建一个行为事件。');
      if (k === 'timer')
        main +=
          duration('seconds', '到期秒数') +
          random +
          row(
            num('interval', '重复间隔（秒）', v.interval ?? '', 0.000001),
            num('count', '次数（留空持续重复）', v.count ?? '', 1)
          );
      main +=
        route() +
        area(
          'payload',
          '事件参数（每行填写 参数名 = 值）',
          typeof v.payload === 'string'
            ? v.payload
            : Object.entries(v.payload || {})
                .map(([k, x]) => k + ' = ' + JSON.stringify(x))
                .join('\n')
        );
    }
    if (k === 'waitEvent') main += config('waitEventId', '等待事件', events);
    if (['wait', 'cooldown', 'timeout'].includes(k)) main += duration() + random;
    if (k === 'goto') main += config('targetStateId', '切换到', e.sc.states);
    if (['start', 'stop'].includes(k)) main += config('runPlanId', '行为方案', d.behaviorPlans);
    if (k === 'move') main += choose('travel', '移动方式', B.motions, v.travel || 'move');
    if (['move', 'face', 'distance'].includes(k) && !['return', 'pause'].includes(v.travel)) main += object();
    if (k === 'move' && ['search', 'flee'].includes(v.travel))
      main += num(
        'distance',
        v.travel === 'flee' ? '安全距离' : '搜索半径',
        v.distance ?? (v.travel === 'flee' ? 4 : 1)
      );
    if (k === 'distance') main += num('distance', '保持距离', v.distance ?? 1);
    if (k === 'route')
      main += field('route', '路线用途', v.route, 'text', '', 'placeholder="留空采用实例巡逻路线"');
    if (k === 'distance')
      main += choose('travel', '到达指定距离后', { move: '完成移动', follow: '持续跟随' }, v.travel || 'follow');
    if (['move', 'route', 'distance'].includes(k) && v.travel !== 'pause') {
      main += row(
        num('speed', '速度（米/秒）', v.speed ?? ''),
        num('turnSpeed', '最大转速（度/秒）', v.turnSpeed ?? '', 0.000001)
      );
      main += section(
        '关卡移动',
        row(
          num('tolerance', '到达容差（米）', v.tolerance ?? 0.05),
          num('replan', '重新寻路间隔（秒）', v.replan ?? 0.5, 0.000001)
        ) +
          choose('onFailure', '失败处理', B.failures, v.onFailure || 'stop') +
          (v.travel === 'return' || v.onFailure === 'return'
            ? choose('backTo', '返回到', B.backTo, v.backTo || 'leave')
            : '') +
          note('速度留空沿用实例设置。具体坐标或移动对象可在关卡实例中指定。'),
        !!v.travel || !!v.onFailure
      );
    }
    if (k === 'face') main += num('turnSpeed', '最大转速（度/秒）', v.turnSpeed ?? '', 0.000001);
    if (['choose', 'switch'].includes(k))
      main += config('targetRuleId', '选择规则', B.planRows(d, 'behaviorTargets', id));
    if (['ignore', 'forget'].includes(k))
      main += config('senseId', '感知方式', B.planRows(d, 'behaviorSenses', id), '所有感知方式');
    if (k === 'ignore') main += duration('seconds', '忽略秒数');
    const mode = k === 'manual' ? 'manual' : k === 'external' ? 'external' : 'instant';
    const opts = section(
      '执行条件与时限',
      config('ruleId', '开始条件', groups, '无附加条件') +
        row(
          choose('execution', '完成方式', execution, v.execution || mode),
          config('completionId', '完成条件', groups, '按步骤执行结果')
        ) +
        row(num('delay', '延迟秒数', v.delay ?? 0), num('deadline', '超时秒数', v.deadline ?? '')) +
        choose('interrupt', '遇到中断', B.interrupts, v.interrupt || e.plan.interrupt || 'cancel') +
        choose('timerPolicy', '计时归属', B.timerPolicies, v.timerPolicy || (v.survive ? 'keep' : 'cancel')) +
        check('protected', '完成本步骤前不可抢占', v.protected),
      !!(
        v.ruleId ||
        v.completionId ||
        v.deadline ||
        v.delay ||
        v.survive ||
        ['action', 'manual', 'external'].includes(k)
      )
    );
    return (
      choose('kind', '执行内容', B.operations, k) +
      '<div id="sb-step-fields">' +
      main +
      '</div>' +
      area('text', '步骤说明', v.text) +
      opts +
      check('draft', '待完善', v.draft)
    );
  }
  function stepForm(e, id, when) {
    const a = B.find(e.d.behaviorSteps, id),
      owner = e.chosen.id;
    return B.dynamic(
      a ? '编辑步骤' : '添加' + B.phases[when] + '步骤',
      a || { kind: 'describe' },
      (v, changed) => stepFields(e, v, changed),
      (v, cmd) => {
        if (v.count && (!Number.isSafeInteger(v.count) || !v.interval)) return '请填写正整数次数和重复间隔';
        if (!v.draft) {
          if (v.kind === 'call' && !v.targetId) return '请选择要调用的子行为';
          if ([...B.variableOps, 'emit'].includes(v.kind) && !v.inputId)
            return '请先新建' + (v.kind === 'emit' ? '事件' : '可写入的参数');
          if (['describe', 'action'].includes(v.kind) && !v.capsuleId && !v.text.trim())
            return '请选择胶囊、填写说明或标记待完善';
          if (['waitEvent', 'timer'].includes(v.kind) && !v.waitEventId) return '请指定事件';
          if (v.kind === 'goto' && !v.targetStateId) return '请指定目标状态';
          if (['start', 'stop'].includes(v.kind) && !v.runPlanId) return '请指定方案';
          if (v.execution === 'until' && !v.completionId) return '请指定完成条件';
          if (v.expression) {
            const error = B.formulaSyntax(v.expression);
            if (error) return error;
          }
        }
        if (v.kind === 'set' && v.inputId && !v.expression)
          v.value = B.parseData(e.sc.inputMap.get(v.inputId), v.value);
        if (v.expression) delete v.value;
        if (v.payload) {
          v.payload = B.properties(v.payload);
          if (!v.draft) B.payload(e.d, v.inputId || v.waitEventId, v.payload);
        } else delete v.payload;
        for (const key of Object.keys(v)) if (v[key] === '' && !['value', 'text'].includes(key)) delete v[key];
        if (
          !e.edit((d) => {
            const r = id ? B.find(d.behaviorSteps, id) : B.step(d, owner, when);
            if (r.targetId !== v.targetId) e.clearArgs(d, 'stepId', r.id);
            for (const k of Object.keys(r)) if (!unmodified.has(k)) delete r[k];
            Object.assign(r, v);
            if (cmd === 'another') e.ui.folds.set('sb-right/' + e.identity() + '/steps-' + when, true);
          })
        )
          return '请核对步骤引用和参数类型';
        if (cmd === 'another') setTimeout(() => stepForm(e, '', when), 0);
      },
      ['kind', 'receiver', 'inputId', 'travel', 'onFailure'],
      [
        ['ok', '保存'],
        ['another', '保存并继续添加']
      ]
    );
  }
  function install(e) {
    e.stepForm = (id, when) => stepForm(e, id, when);
    e.actions.edgeChance = (id) => {
      const t = e.sc.edgeMap.get(id);
      form(
        '转换概率与冷却',
        row(num('chance', '概率（0 至 1）', t.chance ?? 1, 0, 1), num('cooldown', '冷却秒数', t.cooldown ?? 0)) +
          select(
            'randomId',
            '同级抽取',
            maybe(
              B.planRows(e.d, 'behaviorRandoms', e.ui.planId).filter((a) => a.mode !== 'range'),
              '按同级顺序'
            ),
            t.randomId || ''
          ) +
          num('weight', '抽取权重', t.weight ?? 1) +
          (t.trigger === 'condition' ? num('held', '连续成立秒数', t.held ?? 0) : '') +
          (t.trigger === 'timeout'
            ? num('interval', '重复间隔（秒，留空只计一次）', t.interval ?? '', 0.000001)
            : ''),
        (v) => {
          e.edit((d) => {
            if (!v.interval) delete B.find(d.transitions, id).interval;
            Object.assign(B.find(d.transitions, id), {
              chance: +v.chance,
              cooldown: +v.cooldown,
              randomId: v.randomId,
              ...(v.held != null ? { held: +v.held } : {}),
              ...(v.interval ? { interval: +v.interval } : {}),
              weight: +v.weight
            });
          });
        },
        '保存'
      );
    };
  }
  B.modules.push(install);
})();

'use strict';
(() => {
  const B = window.SB,
    L = window.LD;
  const { btn, ib, check, form, select, field, choose, num, pairs, note, row, section, area } = B;
  function describe(e, a) {
    const input = B.find(e.d.behaviorInputs, a.inputId);
    if (B.locationLink(a)) {
      const step = B.find(e.d.behaviorSteps, a.stepId);
      const here =
        a.kind === 'point'
          ? a.px + ', ' + a.py
          : a.kind === 'player'
            ? '玩家'
            : a.objectSource
              ? '待解析'
              : e.jointObjectName(a.objectId);
      return (B.find(e.d.states, step?.stateId)?.name || B.operations[step?.kind]) + ' → ' + here;
    }
    if (B.inputLink(a))
      return (
        a.key +
        ' → ' +
        (input ? input.name + (a.kind === 'set' ? ' = ' + B.fmt(a.value) : '') : B.directions[a.kind])
      );
    return (input?.name || B.find(e.d.states, a.stateId)?.name) + ' → ' + a.key;
  }
  function chooser(e, id) {
    const o = e.instance,
      current = B.effective(e.s, o),
      d = e.d,
      existing = B.find(d.behaviorLinks, id);
    const bound = new Set(d.behaviorBindings.filter((a) => a.capsuleId === o.capsuleId).map((a) => a.planId));
    const index = B.owners(d);
    const choices = e.s.levelDesign.objects.filter(
      (a) =>
        a.floorId === o.floorId &&
        L.placed(a) &&
        a.id !== o.id &&
        (a.kind === 'instance' || a.name || a.kind === 'area')
    );
    const body = (v, changed) => {
      const here = v.planId || current.plan.id;
      const fields = B.planRows(d, 'behaviorInputs', here);
      if (['kind', 'planId'].includes(changed))
        for (const key of ['inputId', 'stateId', 'stepId', 'value', 'payload', 'objectId']) delete v[key];
      const k = v.kind;
      let html = row(
        select('planId', '实例关联方案', pairs(d.behaviorPlans.filter((p) => bound.has(p.id))), here),
        choose('kind', '联动方式', B.directions, k)
      );
      if (B.locationLink(v)) {
        const steps = d.behaviorSteps.filter(
          (a) =>
            B.movable(a) &&
            a.kind !== 'route' &&
            !['pause', 'return'].includes(a.travel) &&
            index.plan('behaviorSteps', a) === here
        );
        html += steps.length
          ? select(
              'stepId',
              '移动步骤',
              steps.map((a) => {
                const owner = B.find(d.states, a.stateId) || B.find(d.transitions, a.transitionId);
                return [
                  a.id,
                  [owner?.name || '转换', B.phases[a.when], B.motions[a.travel] || B.operations[a.kind], a.text]
                    .filter(Boolean)
                    .join(' · ')
                ];
              }),
              v.stepId
            )
          : note('先在方案中添加移动或转向步骤。');
        if (k === 'point')
          html += row(num('px', '横坐标', v.px ?? o.x, null), num('py', '纵坐标', v.py ?? o.y, null));
        if (k === 'object')
          html += select(
            'objectId',
            '本层对象',
            choices.map((a) => [a.id, e.jointObjectName(a.id)]),
            v.objectId
          );
        if (k === 'player' || k === 'object')
          html += note(
            '此步骤会直接读取同层目标的位置，即使它已离开视野。若只追踪感知结果，移除此联动并在步骤中选择当前目标。'
          );
      } else {
        const incoming = B.inputLink(v);
        html += field('key', '关卡自定义事件名', v.key);
        if (['event', 'emit'].includes(k)) {
          const events = fields.filter((a) => a.kind === 'event');
          html += events.length
            ? select('inputId', k === 'event' ? '行为接收的事件' : '行为发出的事件', pairs(events), v.inputId)
            : note('请先在方案中添加事件。');
          if (k === 'event')
            html += area(
              'payload',
              '事件参数（每行填写 参数名 = 值）',
              typeof v.payload === 'string'
                ? v.payload
                : Object.entries(v.payload || {})
                    .map(([k, x]) => k + ' = ' + JSON.stringify(x))
                    .join('\n')
            );
        } else if (k === 'set') {
          const inputs = fields.filter(B.adjustable),
            i = B.find(inputs, v.inputId) || inputs[0];
          html += i
            ? row(
                select('inputId', '可调参数', pairs(inputs), i.id),
                B.dataField(e, 'value', '设置为', i, changed === 'inputId' ? i.value : (v.value ?? i.value))
              )
            : note('请先添加可调整的实例参数。');
        } else if (['enter', 'exit'].includes(k)) {
          const states = d.states.filter((a) => index.plan('states', a) === here);
          html += select('stateId', '报告状态', pairs(states), v.stateId);
        }
        const floor = B.find(e.s.levelDesign.floors, o.floorId),
          keys = new Set();
        for (const t of e.s.levelDesign.triggers.filter((r) => r.levelId === floor?.levelId)) {
          if (incoming) {
            for (const r of t.responses) if (r.type === 'emit') keys.add(r.key);
          } else if (t.event.type === 'custom') keys.add(t.event.key);
        }
        html += note(
          (incoming ? '关卡触发器在响应中发送这个事件。' : '关卡触发器用这个事件决定操作哪扇门、哪个对象。') +
            (keys.size ? '本关已有 ' + [...keys].join('、') + '。' : '')
        );
      }
      return html + check('enabled', '启用此联动', v.enabled !== false);
    };
    B.dynamic(
      existing ? '编辑联动' : '添加联动',
      existing || { planId: current.plan.id, kind: 'event' },
      body,
      (v) => {
        if (v.payload) v.payload = B.properties(v.payload);
        else delete v.payload;
        if (v.kind === 'set' && v.inputId) v.value = B.parseData(B.find(d.behaviorInputs, v.inputId), v.value);
        if (v.key != null) v.key = v.key.trim();
        const link = { ...v, id: existing?.id || B.id(), overrideId: current.local.id };
        const error = B.linkProblem(d, link, index);
        if (error) return error;
        if (
          B.locationLink(link) &&
          link.enabled &&
          d.behaviorLinks.some(
            (a) =>
              a.overrideId === link.overrideId &&
              a.id !== link.id &&
              a.stepId === link.stepId &&
              a.enabled !== false
          )
        )
          return '此步骤已指定目的地，请编辑原联动或停用它。';
        if (
          !e.edit((next) => {
            const i = next.behaviorLinks.findIndex((a) => a.id === link.id);
            if (i < 0) next.behaviorLinks.push(link);
            else next.behaviorLinks[i] = link;
          })
        )
          return '请核对联动的所属方案和参数。';
      },
      ['kind', 'inputId', 'planId']
    );
  }
  function install(e) {
    e.jointObjectName = (id) => {
      const o = B.find(e.s.levelDesign.objects, id);
      return o?.name || e.caps.get(o?.capsuleId)?.title || (o ? o.use || '未命名对象' : '待解析');
    };
    e.jointPanel = (o, local) => {
      const links = e.d.behaviorLinks.filter((a) => a.overrideId === local?.id);
      const active = new Set(B.activePlans(e.s, o).map((p) => p.id));
      const rule = check('joinWalk', '在走查中启用行为', !!local?.walk);
      if (!local?.walk)
        return section(
          '关卡走查',
          rule +
            note(
              links.length
                ? '已暂停 ' + links.length + ' 条联动。走查沿用原巡逻。'
                : '未启用时沿用关卡的固定巡逻。'
            )
        );
      return section(
        '关卡走查',
        rule +
          note(
            e.s.levelDesign.patrols.some((t) => t.objectId === o.id && t.enabled !== false)
              ? '「沿路线移动」使用本实例的巡逻路线。离开路线后，按步骤设置返回。'
              : '如需巡逻，请先在关卡中为本实例安排路线。'
          ) +
          links
            .map(
              (a) =>
                row(
                  btn(
                    'jointLink',
                    describe(e, a),
                    '',
                    a.id,
                    'ld-truncate',
                    B.directions[a.kind] + ' · ' + describe(e, a)
                  ),
                  ib('jointRemove', 'remove', '移除联动', a.id)
                ) +
                (!active.has(a.planId) || a.enabled === false
                  ? note(a.enabled === false ? '联动已停用' : '所属方案未启用')
                  : '')
            )
            .join('') +
          btn('jointLink', '添加联动', 'add')
      );
    };
    e.changes.joinWalk = (walk) =>
      e.edit((d, s) => {
        const current = B.effective(s, e.instance);
        B.override(s, e.instance, { ...current.local, walk });
      });
    e.actions.jointLink = (id) => chooser(e, id);
    e.actions.jointRemove = (id) => e.edit((d) => B.remove(d, { behaviorLinks: new Set([id]) }), '已移除联动');
    e.actions.jointSample = () => {
      const hasLevel = e.s.exchange?.links?.some(
        (a) =>
          a.source === 'kapsule-engine-room' &&
          a.kind === 'levels' &&
          e.s.levelDesign.levels.some((o) => o.id === a.id)
      );
      form(
        '引擎室联合推演',
        note('先导入关卡，再导入行为。每次都能预览和撤销。') +
          note('回到引擎室关卡，选择「异响、追踪与封舱」路线走查。02 号会发出警报，01 号继续巡逻。'),
        (_, cmd) => {
          setTimeout(() => window.WorkspaceIO.openData(cmd === 'scene' ? B.jointLevel() : B.jointSample()), 0);
        },
        hasLevel
          ? [['ok', '导入行为']]
          : [
              ['scene', '1　导入关卡'],
              ['ok', '2　导入行为']
            ]
      );
    };
  }
  B.modules.push(install);
})();

'use strict';
(() => {
  const B = window.SB,
    { field, num, select, choose, maybe, check, row, note, dynamic, area, form } = B;
  const nameField = (v, required = true) =>
    field('name', '名称', v || '', 'text', '', required ? 'required' : '');
  const paired = (a, b) => row(num('x', '横坐标', a ?? 0, null), num('y', '纵坐标', b ?? 0, null));
  const speeds = (v) => row(num('angle', '朝向（度）', v.angle ?? 0, null), num('speed', '速度', v.speed ?? 0));
  const size = (v) => row(num('w', '宽度', v.w ?? 2, 0.001), num('h', '高度', v.h ?? 2, 0.001));
  const nonempty = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== ''));
  const fields = (list, v) => (list.includes(v) ? v : list[0]);
  const pack = (map) =>
    Object.entries(map || {})
      .map(([k, v]) => k + ' = ' + JSON.stringify(v))
      .join('\n');
  function sceneForm(l, create = false) {
    const base = create ? B.setupScene(l.e.s, l.e.plan.id, 'space') : l.draft;
    dynamic(
      create ? '新建测试场景' : '场景设置',
      base.scene,
      (v) =>
        nameField(v.name) +
        choose('mode', '推演环境', { logic: '纯逻辑', space: '二维空间' }, v.mode) +
        (v.mode === 'space'
          ? row(num('width', '宽度', v.width || 32, 0.1), num('height', '高度', v.height || 18, 0.1)) +
            row(num('grid', '网格间距', v.grid || 1, 0.01), field('unit', '单位', v.unit || '米'))
          : '') +
        row(field('seed', '随机种子', v.seed || '1'), num('delta', '模拟步长（秒）', v.delta ?? 0.1, 0.001)) +
        choose('answers', '遇到无法自动判断的情况', B.answerModes, v.answers || 'interactive') +
        note('编辑场景会重启推演。点击“保存场景”后才写入工程。'),
      (v) => {
        if (!v.name.trim()) return '请填写场景名称';
        Object.assign(base.scene, v);
        if (create) l.load(base);
        l.changed();
      },
      ['mode'],
      create ? '创建临时场景' : '应用'
    );
  }
  function objectForm(l, id) {
    const { scene, objects } = l.draft,
      d = l.e.d;
    const existing = B.find(objects, id);
    const def = existing || { kind: 'actor', x: (scene.width || 32) / 2, y: (scene.height || 18) / 2 };
    dynamic(
      existing ? '编辑模拟对象' : '添加模拟对象',
      def,
      (v, changed) => {
        const actor = B.isActor(v);
        const links = d.behaviorBindings.filter((b) => v.capsuleId && v.capsuleId === b.capsuleId);
        const plans = links.length
          ? d.behaviorPlans.filter((p) => links.some((b) => b.planId === p.id))
          : d.behaviorPlans;
        if (changed === 'capsuleId') v.solutionId = '';
        const main = B.find(d.behaviorPlans, v.solutionId)?.mainId;
        let attrs = '';
        if (actor)
          attrs =
            select('capsuleId', '胶囊', maybe(l.e.s.items, '临时对象'), v.capsuleId || '') +
            select('solutionId', '运行方案', maybe(plans, '按胶囊的默认组合'), v.solutionId || '') +
            (main
              ? select(
                  'initialId',
                  '初始状态',
                  maybe(
                    d.states.filter((n) => n.machineId === main),
                    '跟随方案'
                  ),
                  v.initialId || ''
                )
              : '') +
            speeds(v) +
            select(
              'routeId',
              '巡逻路线',
              maybe(
                objects.filter((a) => a.kind === 'route'),
                '不移动'
              ),
              v.routeId || ''
            ) +
            row(check('loop', '循环巡逻', v.loop), check('enabled', '启用', v.enabled !== false)) +
            B.section(
              '目标筛选与评分',
              row(
                field('tags', '标签', Array.isArray(v.tags) ? v.tags.join('、') : v.tags),
                field('faction', '阵营', v.faction)
              ) +
                row(num('threat', '威胁', v.threat ?? 0, null), num('health', '生命值', v.health ?? 100, null)) +
                area(
                  'metrics',
                  '自定义指标（每行 名称 = 数值）',
                  typeof v.metrics === 'string' ? v.metrics : pack(v.metrics)
                ),
              false
            );
        else if (v.kind === 'route')
          attrs =
            area(
              'points',
              '路线点（每行 横坐标, 纵坐标）',
              Array.isArray(v.points) ? v.points.map((p) => p.join(', ')).join('\n') : v.points || '4, 6\n12, 6'
            ) + check('loop', '循环巡逻', v.loop !== false);
        else {
          attrs = size(v) + num('angle', '朝向（度）', v.angle ?? 0, null);
          if (v.kind === 'zone')
            attrs +=
              select(
                'receiverId',
                '触发后通知',
                maybe(objects.filter(B.isActor), '进入范围的对象'),
                v.receiverId || ''
              ) +
              select(
                'eventId',
                '触发事件',
                maybe(d.behaviorInputs.filter((a) => a.kind === 'event')),
                v.eventId || ''
              );
          else
            attrs += row(
              check('blockSight', '遮挡视线', v.blockSight !== false),
              check('blockMove', '阻挡移动', v.blockMove !== false)
            );
        }
        return (
          choose('kind', '类型', B.stageTypes, v.kind) +
          nameField(v.name, false) +
          (v.kind === 'route' ? '' : paired(v.x, v.y)) +
          attrs
        );
      },
      (v) => {
        if (v.kind === 'route') {
          v.points = v.points
            .split('\n')
            .filter((t) => t.trim())
            .map((a) =>
              a
                .trim()
                .split(/[,，\s]+/)
                .map(Number)
            );
          if (v.points.length < 2 || !B.types.points(v.points)) return '请至少填写两个路线点，每行两个数字';
          [v.x, v.y] = v.points[0];
        }
        if (v.x == null || v.y == null) return '请填写横纵坐标';
        if (v.metrics) v.metrics = B.properties(v.metrics);
        if (v.tags) v.tags = B.parseList(v.tags);
        const name =
          v.name.trim() ||
          B.find(l.e.s.items, v.capsuleId)?.title ||
          B.stageTypes[v.kind] + ' ' + (objects.length + 1);
        const a = {
          id: existing?.id || B.id(),
          order: existing?.order ?? objects.length + 1,
          sceneId: scene.id,
          planId: scene.planId,
          ...nonempty(v),
          name
        };
        if (existing && a.kind !== existing.kind && objects.some((b) => b.routeId === id || b.receiverId === id))
          return '此对象已被引用，请先解除引用';
        if (existing?.values && a.solutionId === existing.solutionId) a.values = existing.values;
        if (existing?.plans && a.solutionId === existing.solutionId) a.plans = existing.plans;
        if (existing) objects.splice(objects.indexOf(existing), 1, a);
        else objects.push(a);
        if (B.isActor(a)) l.actorId = a.id;
        l.changed();
      },
      ['kind', 'capsuleId', 'solutionId'],
      '应用'
    );
  }
  const propText = (v) => (typeof v === 'string' ? v : pack(v));
  function signalFields(l, v, changed) {
    const { objects } = l.draft,
      d = l.e.d;
    const actor = B.find(objects, v.receiverId) || objects.find(B.isActor);
    const current = l.sim?.actor(actor?.id) || actor;
    const plans = actor
      ? new Set([...B.actorPlans(l.e.s, actor), ...(current?.runs || []).map((r) => r.id)])
      : new Set();
    const lookup = (k) => d[k].filter((i) => plans.has(i.planId));
    const events = lookup('behaviorInputs').filter((i) => i.kind === 'event');
    const others = objects.filter((a) => B.isActor(a) && a.id !== actor?.id);
    const targets = maybe(others, '不指定');
    const stateList = d.states.filter((a) =>
      d.behaviorPlans.some((p) => p.mainId === a.machineId && plans.has(p.id))
    );
    let html =
      select('receiverId', '接收对象', B.pairs(objects.filter(B.isActor)), actor?.id) +
      choose('kind', '输入内容', B.signalTypes, v.kind);
    if (changed === 'kind' || changed === 'receiverId') {
      delete v.eventId;
      delete v.inputId;
      delete v.value;
      delete v.payload;
    }
    switch (v.kind) {
      case 'event': {
        const ev = B.find(events, v.eventId) || events[0];
        const args = d.behaviorEventFields.filter((a) => a.eventId === ev?.id);
        if (changed === 'eventId') delete v.payload;
        const example = Object.fromEntries(
          args
            .filter((a) => a.required || a.value !== undefined)
            .map((a) => [a.name, a.value ?? B.initialValue(a.kind, a.choices)])
        );
        html +=
          select('eventId', '事件', B.pairs(events), ev?.id) +
          row(
            select('sourceId', '来源', maybe(others, '自身'), v.sourceId || ''),
            select('subjectId', '目标', targets, v.subjectId || '')
          ) +
          area('payload', '事件参数（每行 名称 = 值）', propText(v.payload ?? example)) +
          (args.length
            ? note(
                args.map((a) => a.name + ' · ' + B.valueKinds[a.kind] + (a.required ? '（必填）' : '')).join('，')
              )
            : '');
        if (!events.length) html += note('这个对象还没有可接收的事件，请先关联方案或选其他对象。');
        break;
      }
      case 'value': {
        const inputs = lookup('behaviorInputs').filter((i) => i.kind !== 'event'),
          i = B.find(inputs, v.inputId) || inputs[0];
        if (!i) return html + note('这个对象还没有可修改的输入。');
        const value = current?.runs?.find((r) => r.id === i.planId)?.values.get(i.id) ?? i.value;
        html +=
          select('inputId', '参数或变量', B.pairs(inputs), i.id) +
          B.dataField(l.e, 'value', '临时值', i, changed === 'inputId' ? value : (v.value ?? value));
        break;
      }
      case 'position': {
        const p = changed === 'receiverId' ? current : v;
        html +=
          paired(p.x ?? current?.x, p.y ?? current?.y) +
          speeds({ angle: p.angle ?? current?.angle, speed: p.speed ?? current?.speed });
        break;
      }
      case 'state':
        html += select('stateId', '切换到', B.pairs(stateList), v.stateId);
        break;
      case 'enable':
        html +=
          select('solutionId', '行为方案', B.pairs(d.behaviorPlans), v.solutionId) +
          check('value', '启用此行为', v.value !== false);
        break;
      case 'target':
        html += select('subjectId', '指定目标', maybe(others, '放弃目标'), v.subjectId || '');
        break;
      case 'sense':
        html +=
          select('senseId', '感知方式', B.pairs(lookup('behaviorSenses')), v.senseId) +
          select('subjectId', '感知目标', B.pairs(others), v.subjectId) +
          check('value', '感知到目标', v.value !== false);
        break;
      case 'forget':
        html += note('清除该对象当前记住的位置、目标及收到的报告。');
        break;
      case 'timer':
      case 'answer': {
        const own = B.owners(d);
        const entries = [
          ['transitionId', 'transitions'],
          ['stepId', 'behaviorSteps'],
          ['nodeId', 'behaviorNodes']
        ].flatMap(([field, k]) =>
          d[k]
            .filter(
              (a) =>
                plans.has(own.plan(k, a)) &&
                (v.kind !== 'timer' ||
                  (k === 'transitions' ? ['delay', 'timeout'].includes(a.trigger) : k === 'behaviorSteps'))
            )
            .map((a) => [
              field + '|' + a.id,
              a.name ||
                a.text ||
                (k === 'transitions'
                  ? B.find(d.states, a.from)?.name + ' → ' + B.find(d.states, a.to)?.name
                  : B.operations[a.kind])
            ])
        );
        const selected = fields(
          entries.map((a) => a[0]),
          v.key || ['transitionId', 'stepId', 'nodeId'].filter((k) => v[k]).map((k) => k + '|' + v[k])[0]
        );
        const flag =
          selected?.startsWith('transitionId|') ||
          ['guard', 'condition'].includes(B.find(d.behaviorNodes, selected?.slice(7))?.nodeType);
        html +=
          select('key', v.kind === 'timer' ? '计时来源' : '判断或步骤', entries, selected) +
          (v.kind === 'timer'
            ? num('value', '剩余时间（秒）', v.value ?? 0)
            : select(
                'value',
                '预设结果',
                flag
                  ? [
                      ['true', '成立'],
                      ['false', '不成立']
                    ]
                  : [
                      ['success', '成功'],
                      ['failure', '失败'],
                      ['running', '运行中']
                    ],
                String(v.value)
              ));
        break;
      }
    }
    return html;
  }
  function signalForm(l, id, kind = 'event') {
    const { scene, objects, signals } = l.draft;
    const a = B.find(signals, id);
    return dynamic(
      a ? '编辑输入' : '注入事件或临时修改',
      a || { kind, receiverId: l.actorId, time: 0, count: 1 },
      (v, changed) =>
        signalFields(l, v, changed) +
        row(
          num('time', a ? '从开始计时（秒）' : '延迟（秒）', v.time ?? 0),
          num('count', '发送次数', v.count ?? 1, 1),
          num('interval', '间隔（秒）', v.interval ?? '', 0.000001)
        ) +
        nameField(v.name, false) +
        note('发送只影响本次推演。加入序列后将从场景起点计时，常用操作由你手动发送。'),
      (v, cmd) => {
        if (v.kind === 'event' && v.payload) v.payload = B.properties(v.payload);
        if (v.kind === 'answer' || v.kind === 'timer') {
          if (!v.key) return '请选择判断或计时来源';
          const at = v.key.indexOf('|');
          v[v.key.slice(0, at)] = v.key.slice(at + 1);
          delete v.key;
          if (['true', 'false'].includes(v.value)) v.value = v.value === 'true';
        }
        if (v.kind === 'value') v.value = B.parseData(B.find(l.e.d.behaviorInputs, v.inputId), v.value);
        const name = v.name.trim() || B.find(l.e.d.behaviorInputs, v.eventId)?.name || B.signalTypes[v.kind];
        const entry = {
          id: a?.id || B.id(),
          order: a?.order ?? signals.length + 1,
          sceneId: scene.id,
          planId: scene.planId,
          time: 0,
          ...nonempty(v),
          name,
          preset: cmd === 'preset'
        };
        if (v.kind === 'value' && v.value === '') entry.value = '';
        const issue = B.signalIssue(l.e.d, entry, B.byId(objects));
        if (issue) return issue;
        if (!Number.isSafeInteger(entry.count ?? 1)) return '发送次数须为正整数';
        if (cmd === 'send') return l.inject(entry);
        if (a) signals.splice(signals.indexOf(a), 1, entry);
        else signals.push(entry);
        l.tab = 'inputs';
        l.changed();
      },
      ['kind', 'receiverId', 'eventId', 'inputId', 'key'],
      [
        ...(!a ? [['send', '发送']] : []),
        ['ok', a && !a.preset ? '更新序列' : '加入序列'],
        ['preset', a?.preset ? '更新常用操作' : '存为常用']
      ]
    );
  }
  function batchForm(l) {
    const rows = l.draft.signals;
    const f = form(
      '批量发送',
      note('勾选要发送的输入。按各自的延迟和重复次数安排，从当前时刻计时。') +
        rows.map((r, i) => check('item' + i, r.name + ' · ' + r.time + ' 秒后', !r.preset)).join(''),
      () => {
        const values = B.readForm(f),
          list = rows.filter((r, i) => values['item' + i]);
        if (!list.length) return '请至少选择一项输入';
        return l.inject(list);
      },
      '发送'
    );
  }
  function writeBack(l) {
    const sim = l.sim,
      { objects } = l.draft;
    const changes = [];
    for (const o of sim.q.actors) {
      const origin = B.find(objects, o.id);
      if (!origin) continue;
      const after = structuredClone(origin);
      for (const k of ['x', 'y', 'speed', 'angle'])
        if (o[k] !== undefined && o[k] !== (origin[k] ?? 0)) after[k] = o[k];
      const primary = sim.run(o, origin.solutionId) || o.runs[0];
      if (primary?.at && primary.at !== (origin.initialId || sim.map.machines.get(primary.main)?.initialId))
        after.initialId = primary.at;
      const values = new Map(origin.values?.map((i) => [i.inputId, i.value]));
      for (const r of o.runs)
        for (const [id, value] of r.values) if (!B.equal(value, r.details.get(id)?.value)) values.set(id, value);
      if (values.size) after.values = [...values].map(([inputId, value]) => ({ inputId, value }));
      const active = o.runs.filter((r) => r.enabled).map((r) => r.id);
      if (!B.equal(active.slice().sort(), B.actorPlans(l.e.s, origin).slice().sort())) after.plans = active;
      const keys = Object.keys(after).filter((k) => !B.equal(origin[k], after[k]));
      if (keys.length) changes.push({ origin, after, keys });
    }
    if (!changes.length) return l.notify('位置、状态、启停和变量与场景初值一致。');
    const labels = {
      x: '横坐标',
      y: '纵坐标',
      angle: '朝向',
      speed: '速度',
      initialId: '初始状态',
      plans: '行为组合',
      values: '参数与变量'
    };
    const describe = (k, v) =>
      k === 'initialId'
        ? sim.map.states.get(v)?.name || '跟随方案'
        : k === 'plans'
          ? v?.map((id) => sim.map.behaviorPlans.get(id)?.name).join('、') || '默认组合'
          : k === 'values'
            ? v
                ?.map((a) => sim.map.behaviorInputs.get(a.inputId)?.name + ' = ' + B.valueText(a.value))
                .join('、') || '默认值'
            : String(v ?? 0);
    form(
      '写回场景初值',
      note(
        '仅更新「' +
          l.draft.scene.name +
          '」中的模拟对象。胶囊、共享方案和关卡实例保持原样。目标记忆、计时器和判断结果仍留在本次推演。'
      ) +
        changes
          .map(
            ({ origin, after, keys }) =>
              B.heading(origin.name) +
              keys
                .map((k) => note(labels[k] + ' · ' + describe(k, origin[k]) + ' → ' + describe(k, after[k])))
                .join('')
          )
          .join(''),
      () => {
        for (const { origin, after } of changes) Object.assign(origin, after);
        l.dirty = true;
        l.save();
      },
      '写回并保存'
    );
  }
  Object.assign(B, { labForms: { sceneForm, objectForm, signalForm, batchForm, writeBack } });
})();

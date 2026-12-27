'use strict';
(() => {
  const B = window.SB,
    {
      labEdit: edit,
      labRows: rows,
      dynamic,
      field,
      area,
      row,
      check,
      choose,
      select,
      pairs,
      maybe,
      num,
      note,
      heading,
      form
    } = B;
  const clean = (v) => Object.fromEntries(Object.entries(v).filter(([k, x]) => x !== '' || k === 'value'));
  const idOf = (items, name) => {
    const matched = items.filter((a) => a.id === name || a.name === name);
    if (matched.length !== 1) throw Error('需要唯一名称或标识 · ' + name);
    return matched[0].id;
  };
  const strings = (v) =>
    String(v || '')
      .split(/[;,，、；\n→]+/)
      .map((a) => a.trim())
      .filter(Boolean);
  const named = (all, ids, sep = ' → ') =>
    (ids || [])
      .map((id) => {
        const name = B.find(all, id)?.name;
        return name && all.filter((a) => a.name === name).length === 1 ? name : id;
      })
      .join(sep);
  const pick = (name, items, ids = []) =>
    items.map((a, i) => check(name + i, a.name, ids.includes(a.id))).join('');
  const selected = (v, key, items) =>
    items
      .filter((_, i) => {
        const id = key + i,
          checked = v[id];
        delete v[id];
        return checked;
      })
      .map((a) => a.id);
  function caseForm(l, key) {
    const d = l.e.d,
      scene = l.draft.scene,
      existing = B.find(d.behaviorCases, key);
    if (!existing && (!B.find(d.behaviorScenes, scene.id) || l.dirty)) {
      form(
        '先保存测试场景',
        note('用例需要引用工程中的布置和输入。将「' + scene.name + '」保存后继续。'),
        () => {
          l.save();
          if (!l.dirty && B.find(l.e.d.behaviorScenes, scene.id)) caseForm(l);
        },
        '保存并继续'
      );
      return;
    }
    const linked = d.behaviorExpectations.some((a) => a.caseId === key);
    dynamic(
      existing ? '编辑验证用例' : '新建验证用例',
      existing || {
        sceneId: scene.id,
        seed: scene.seed,
        answers: scene.answers,
        duration: Math.max(
          10,
          l.sim?.q.time || 0,
          ...l.draft.signals
            .filter((a) => !a.preset)
            .map((a) => a.time + (a.interval || 0) * ((a.count || 1) - 1))
        )
      },
      (v) =>
        field('name', '用例名称', v.name) +
        (linked
          ? note('测试场景 · ' + B.find(d.behaviorScenes, v.sceneId).name + '。已有预期引用其中的对象。')
          : select('sceneId', '场景与输入序列', pairs(rows(l, 'behaviorScenes')), v.sceneId)) +
        row(num('duration', '执行时长（秒）', v.duration), field('seed', '随机种子', v.seed)) +
        choose('answers', '缺少判断数据时', B.answerModes, v.answers || 'interactive') +
        area('notes', '说明', v.notes) +
        check('enabled', '启用', v.enabled !== false),
      (v) => {
        if (!v.name.trim() || v.duration == null) return '请填写用例名称和时长';
        const id = key || B.id();
        edit(l, (d) => {
          if (existing) Object.assign(B.find(d.behaviorCases, id), v);
          else d.behaviorCases.push({ ...v, id, planId: l.e.plan.id, order: d.behaviorCases.length + 1 });
        });
        l.caseId = id;
        l.render();
      }
    );
  }
  function convert(l, recordId) {
    const sim = recordId ? B.recall(B.find(l.e.d.behaviorRecords, recordId)) : l.sim;
    const who = sim.actor(l.actorId) || sim.q.actors[0];
    form(
      '转为验证用例',
      field('name', '用例名称', sim.scene.name + ' · ' + B.labNumber(sim.q.time) + ' 秒') +
        select('actor', '观察对象', maybe(sim.q.actors, '全部主体'), who?.id) +
        check('watch', '将已进入的状态顺序作为预期', true) +
        note(
          '复制这次布置和输入。重跑使用当前设计，历史中的人工回答不会代答。失败的路径可以取消勾选后另填预期。'
        ),
      (v) => {
        if (!v.name.trim()) return '请填写用例名称';
        try {
          let id;
          edit(l, (_, s) => {
            id = B.caseFromRun(s, sim, v.name.trim(), v.actor, v.watch).id;
          });
          l.caseId = id;
          l.verifyPage = 'cases';
          l.actions.tab('verify');
        } catch (err) {
          return err.message;
        }
      },
      '建立用例'
    );
  }
  function sequence(l, c) {
    const d = l.e.d,
      seq = d.machines.filter((a) => a.planId === c.planId && a.kind === 'sequence');
    if (!seq.length) return l.notify('当前方案还没有设计时序图');
    const actors = B.inScene(d, 'behaviorObjects', c.sceneId).filter(B.isActor);
    const preview = (v) => B.fromSequence(d, c, v.sequenceId || seq[0].id, v.actorId || actors[0]?.id);
    dynamic(
      '从设计时序生成预期',
      { sequenceId: seq[0].id },
      (v) => {
        const steps = preview(v);
        return (
          select('sequenceId', '设计时序图', pairs(seq), v.sequenceId) +
          select('actorId', '未匹配胶囊时的接收对象', pairs(actors), v.actorId) +
          heading('勾选要保留的预期') +
          steps
            .map((a, i) =>
              check(
                'use' + i,
                a.start +
                  ' 秒 · ' +
                  a.name +
                  ' · ' +
                  (B.find(actors, a.actorId)?.name || '未选择') +
                  (a.kind === 'manual' ? ' · 人工确认' : ''),
                true
              )
            )
            .join('') +
          note('保留用例已有的预期。没有事件定义的消息由人工验收，分支消息需按本次路径取舍。')
        );
      },
      (v) => {
        const items = preview(v).filter((a, i) => v['use' + i]);
        if (!items.length) return '至少选择一项预期';
        edit(l, (d) => {
          const test = B.find(d.behaviorCases, c.id);
          test.sequenceId = v.sequenceId;
          for (const a of items) {
            test.duration = Math.max(test.duration, a.end);
            B.append(d.behaviorExpectations, { ...a, order: d.behaviorExpectations.length + 1 });
          }
        });
      },
      ['sequenceId', 'actorId'],
      '添加预期'
    );
  }
  function expectForm(l, c, id) {
    const d = l.e.d,
      initial = B.find(d.behaviorExpectations, id);
    const actors = B.inScene(d, 'behaviorObjects', c.sceneId).filter(B.isActor);
    const own = B.owners(d);
    const plans = (v) => {
      const actor = B.find(actors, v.actorId) || actors[0];
      return actor ? B.actorPlans(l.e.s, actor).map((id) => B.find(d.behaviorPlans, id)) : [];
    };
    const local = (v, k) => {
      const ids = plans(v).map((p) => p.id);
      return d[k].filter((a) => (v.solutionId ? own.plan(k, a) === v.solutionId : ids.includes(own.plan(k, a))));
    };
    const is = (n, ...kinds) => kinds.includes(n);
    dynamic(
      initial ? '编辑预期' : '添加预期',
      initial || { kind: 'at', actorId: actors[0]?.id, time: Math.min(c.duration, l.sim?.q.time || 0) },
      (v, changed) => {
        const n = v.kind,
          states = local(v, 'states'),
          events = local(v, 'behaviorInputs').filter((i) => i.kind === 'event');
        const single = is(n, 'at', 'position', 'target', 'parallel', 'value');
        const opts = {};
        if (is(n, 'at', 'never', 'duration', 'response'))
          opts.state = select('stateId', '预期状态', pairs(states), v.stateId);
        if (is(n, 'event', 'emit', 'response')) opts.event = select('eventId', '事件', pairs(events), v.eventId);
        if (n === 'order')
          opts.path =
            area('path', '状态顺序（用 → 或换行分隔）', v.path ?? named(states, v.states)) +
            note('可选状态 · ' + states.map((a) => a.name).join('、'));
        if (n === 'forbid')
          opts.step = select(
            'stepId',
            '禁止执行的步骤',
            local(v, 'behaviorSteps').map((a) => [
              a.id,
              (B.find(d.states, a.stateId)?.name || '转换') + ' · ' + (a.text || B.operations[a.kind])
            ]),
            v.stepId
          );
        if (n === 'value') {
          const inputs = local(v, 'behaviorInputs').filter((i) => i.kind !== 'event'),
            i = B.find(inputs, v.inputId) || inputs[0];
          opts.value = i
            ? select('inputId', '参数或变量', pairs(inputs), i.id) +
              row(
                choose(
                  'op',
                  '比较方式',
                  { eq: '等于', ne: '不等于', lt: '小于', lte: '小于等于', gt: '大于', gte: '大于等于' },
                  v.op || 'eq'
                ),
                B.dataField(l.e, 'value', '预期值', i, changed === 'inputId' ? i.value : (v.value ?? i.value))
              )
            : note('还没有可比较的值。');
        }
        if (n === 'target')
          opts.target = select(
            'targetId',
            '目标',
            maybe(
              actors.filter((a) => a.id !== v.actorId),
              '没有目标'
            ),
            v.targetId
          );
        if (n === 'position') opts.position = row(num('x', '横坐标', v.x, null), num('y', '纵坐标', v.y, null));
        if (n === 'parallel')
          opts.parallel =
            heading('同时运行的方案') + pick('parallel', d.behaviorPlans, v.plans || plans(v).map((a) => a.id));
        if (n === 'node')
          opts.node = row(
            select('nodeId', '树节点', pairs(local(v, 'behaviorNodes')), v.nodeId),
            choose('value', '节点结果', { success: '成功', failure: '失败', running: '运行中' }, v.value)
          );
        if (n === 'rule') opts.hit = select('rowId', '命中规则', pairs(local(v, 'behaviorRows')), v.rowId);
        if (is(n, 'event', 'emit', 'node', 'rule', 'interrupt', 'resume'))
          opts.count = num('count', '至少发生次数', v.count ?? 1, 1);
        return (
          row(choose('kind', '判断方式', B.expectKinds, n), field('name', '预期名称（可选）', v.name)) +
          row(
            select('actorId', '观察对象', pairs(actors), v.actorId),
            !is(n, 'parallel', 'manual')
              ? select('solutionId', '运行方案', maybe(d.behaviorPlans, '此对象的所有方案'), v.solutionId || '')
              : ''
          ) +
          Object.values(opts).join('') +
          (!single
            ? row(num('start', '窗口开始（秒）', v.start ?? 0), num('end', '窗口结束（秒）', v.end ?? c.duration))
            : '') +
          (n !== 'manual'
            ? row(
                single || is(n, 'response', 'duration')
                  ? num(
                      'time',
                      n === 'response'
                        ? '响应时限（秒）'
                        : n === 'duration'
                          ? '持续时间（秒）'
                          : '检查时刻（秒）',
                      v.time ?? c.duration
                    )
                  : '',
                num('jitter', '时间容差（秒）', v.jitter ?? 0),
                is(n, 'value', 'position') ? num('tolerance', '数值容差', v.tolerance ?? 0) : ''
              )
            : '') +
          area('notes', n === 'manual' ? '验收标准' : '备注', v.notes) +
          check('enabled', '启用', v.enabled !== false)
        );
      },
      (values) => {
        const v = clean(values);
        v.name = v.name || B.expectKinds[v.kind];
        if (v.kind === 'parallel') v.plans = selected(v, 'parallel', d.behaviorPlans);
        if (v.kind === 'order') {
          const states = local(v, 'states');
          v.states = strings(v.path).map((name) => idOf(states, name));
          delete v.path;
        }
        if (v.kind === 'value' && v.inputId) v.value = B.parseData(B.find(d.behaviorInputs, v.inputId), v.value);
        if (v.count !== undefined && !Number.isSafeInteger(v.count)) return '次数需要整数';
        const issue = B.expectIssue(v, c, d);
        if (issue) return issue;
        edit(l, (d) => {
          const a = {
            id: id || B.id(),
            planId: c.planId,
            caseId: c.id,
            order: initial?.order || d.behaviorExpectations.length + 1,
            ...v
          };
          if (id)
            d.behaviorExpectations.splice(
              d.behaviorExpectations.findIndex((v) => v.id === id),
              1,
              a
            );
          else d.behaviorExpectations.push(a);
        });
      },
      ['kind', 'actorId', 'solutionId', 'inputId']
    );
  }
  const parsed = (i, raw) =>
    String(raw || '')
      .split(i.kind === 'point' || i.kind === 'objects' ? /[\n;；]/ : /[\n,，;；]/)
      .map((a) => a.trim())
      .filter(Boolean)
      .map((a) => B.parseData(i, a));
  function experimentForm(l, id) {
    const d = l.e.d,
      original = B.find(d.behaviorExperiments, id),
      cases = rows(l, 'behaviorCases');
    if (!cases.length) return l.notify('请先建立验证用例');
    const actors = d.behaviorObjects.filter((a) => B.isActor(a) && a.planId === l.e.plan.id);
    const params = rows(l, 'behaviorInputs').filter((a) => a.kind !== 'event');
    const listOf = (values) =>
      (values || [])
        .map((a) => (Array.isArray(a) ? a.join('、') : B.object(a) ? a.x + ', ' + a.y : String(a)))
        .join('\n');
    const saved = original?.profiles || [];
    const available = B.levelProfiles(l.e.s, l.e.plan.id);
    const choices = [
      ...saved,
      ...available.filter(
        (a) => !saved.some((b) => window.WorkspaceIO.canonical(a) === window.WorkspaceIO.canonical(b))
      )
    ].map((data, id) => ({ id, data, name: (id < saved.length ? '已保存 · ' : '当前 · ') + data.name }));
    const v = original || { caseIds: [l.caseId || cases[0].id] };
    dynamic(
      id ? '编辑批量实验' : '新建批量实验',
      v,
      (v) =>
        field('name', '实验名称', v.name) +
        heading('选择用例') +
        pick('case', cases, v.caseIds) +
        row(
          field('seeds', '种子（用逗号分隔）', v.seeds?.join(', ')),
          num('repeats', '每组重复次数', v.repeats ?? 1, 1)
        ) +
        select(
          'actorId',
          '比较对象',
          maybe(
            actors.map((a) => ({ ...a, name: B.find(d.behaviorScenes, a.sceneId).name + ' · ' + a.name })),
            '按场景选择主体'
          ),
          v.actorId
        ) +
        heading('对照方案（留空时沿用场景）') +
        pick('variant', d.behaviorPlans, v.plans) +
        (choices.length
          ? heading('对照关卡实例') +
            pick(
              'profile',
              choices,
              saved.map((_, i) => i)
            ) +
            note('保存所选实例的初始状态、参数与属性。对象引用和位置沿用测试场景。下方指定的取值优先。')
          : '') +
        select('inputId', '对照参数', maybe(params, '使用场景初值'), v.inputId) +
        area('values', '参数取值（每行一个）', listOf(v.values)) +
        area(
          'dimensions',
          '额外参数（每行 名称 = 值一；值二）',
          (v.dimensions || [])
            .map((a) => B.find(params, a.inputId)?.name + ' = ' + listOf(a.values).replaceAll('\n', '；'))
            .join('\n')
        ) +
        select(
          'trackId',
          '统计追踪时长的状态',
          maybe(
            d.states.filter((a) => B.owners(d).plan('states', a) === l.e.plan.id),
            '不统计'
          ),
          v.trackId
        ) +
        area('notes', '备注', v.notes) +
        note('用例、方案、种子和每个参数取值会逐项组合。相同输入与种子的重复运行用于检查可复现性。'),
      (v) => {
        v.caseIds = selected(v, 'case', cases);
        v.plans = selected(v, 'variant', d.behaviorPlans);
        const profiles = selected(v, 'profile', choices).map((i) => choices[i].data);
        if (profiles.length) v.profiles = structuredClone(profiles);
        else delete v.profiles;
        v.seeds = [...new Set(strings(v.seeds))];
        if (!v.name.trim() || !v.caseIds.length) return '请填写名称并至少选择一个用例';
        if (v.inputId) v.values = parsed(B.find(params, v.inputId), v.values);
        else delete v.values;
        v.dimensions = v.dimensions.trim()
          ? v.dimensions
              .split('\n')
              .filter((v) => v.trim())
              .map((line) => {
                const pos = line.indexOf('=');
                if (pos <= 0) throw Error('请按 名称 = 值一；值二 填写每行');
                const inputId = idOf(params, line.slice(0, pos).trim());
                return { inputId, values: parsed(B.find(params, inputId), line.slice(pos + 1)) };
              })
          : [];
        if (!B.types.dimensions(v.dimensions) || v.dimensions.some((a) => a.inputId === v.inputId))
          return '请为不同参数分别填写至少一个值';
        const a = {
          id: id || B.id(),
          planId: l.e.plan.id,
          order: original?.order || d.behaviorExperiments.length + 1,
          ...clean(v)
        };
        const { total } = B.matrix(a);
        edit(
          l,
          (d) => {
            if (id)
              d.behaviorExperiments.splice(
                d.behaviorExperiments.findIndex((v) => v.id === id),
                1,
                a
              );
            else d.behaviorExperiments.push(a);
          },
          '已保存 · ' + total + ' 个样本'
        );
        l.experimentId = a.id;
        l.render();
      }
    );
  }
  B.caseForms = { caseForm, expectForm, convert, sequence, experimentForm };
})();

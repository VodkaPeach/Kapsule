'use strict';
(() => {
  const B = window.SB,
    { btn, ib, check, form, field, row, note, pairs, select, section, literal, parseValue } = B;
  function install(e) {
    const { ui, actions: A, edit } = e;
    function ports(m) {
      const list = B.rows(e.d, 'behaviorPorts', m.id);
      const used = B.calledBy(e.d, m.id);
      return (
        (m.kind === 'sequence'
          ? ''
          : section(
              '输入与输出 · ' + list.length,
              list
                .map((p) =>
                  row(
                    B.entry(
                      'port',
                      p.id,
                      p.name,
                      window.LD.icon('sliders'),
                      (p.role === 'in' ? '输入' : '输出') + (p.required ? ' · 必填' : '')
                    ),
                    ib('itemRemove', 'close', '移除参数映射', p.id, '', B.focusItem('behaviorPorts', p.id))
                  )
                )
                .join('') + row(btn('port', '输入', 'add', 'in'), btn('port', '输出', 'add', 'out')),
              !!list.length
            )) +
        (used.length
          ? section(
              '使用此图 · ' + used.length,
              used
                .map(({ chart, r, k }) => {
                  const m = B.find(e.d.machines, chart);
                  return B.entry(
                    'caller',
                    r.id,
                    m?.name || '原图',
                    window.LD.icon('back'),
                    r.name || B.labels[k]
                  );
                })
                .join('')
            )
          : '')
      );
    }
    function port(id) {
      const old = B.find(e.d.behaviorPorts, id),
        role = old?.role || id;
      const options = e
        .chartTargets()
        .filter(
          (a) =>
            !e.d.behaviorPorts.some(
              (p) => p.machineId === ui.machineId && p.id !== id && p.role === role && p.inputId === a.id
            )
        );
      if (!options.length) return A.newInput('number');
      const f = form(
        (old ? '编辑' : '添加') + (role === 'in' ? '输入' : '输出') + '参数',
        select('inputId', '图内参数', pairs(options), old?.inputId || options[0].id) +
          field('name', '对外名称', old?.name || '', 'text', '', 'placeholder="与图内名称相同"') +
          (role === 'in'
            ? check('required', '调用时必填', old?.required) +
              check('preset', '指定默认值', old?.literal !== undefined) +
              '<div data-default></div>'
            : '') +
          (old ? note('更换图内参数会清除已有的调用映射。') : ''),
        (v) => {
          const target = e.sc.inputMap.get(v.inputId);
          edit((d) => {
            const r = old ? B.find(d.behaviorPorts, id) : B.create(d, 'behaviorPorts', ui.machineId);
            if (old && v.inputId !== old.inputId) d.behaviorArgs = d.behaviorArgs.filter((a) => a.portId !== id);
            Object.assign(r, {
              role,
              name: v.name.trim() || target.name,
              inputId: v.inputId,
              required: !!v.required
            });
            if (v.preset) r.literal = parseValue(target, v.literal);
            else delete r.literal;
          });
        },
        '保存'
      );
      if (role === 'in') {
        const fields = () => {
          const target = e.sc.inputMap.get(f.elements.inputId.value);
          f.querySelector('[data-default]').innerHTML = f.elements.preset.checked
            ? literal(
                'literal',
                '默认值',
                target,
                target.id === old?.inputId ? (old.literal ?? target.value) : target.value
              )
            : '';
        };
        f.elements.inputId.onchange = fields;
        f.elements.preset.onchange = fields;
        fields();
      }
    }
    const clearArgs = (d, key, id) => {
      d.behaviorArgs = d.behaviorArgs.filter((a) => a[key] !== id);
    };
    function args(id) {
      const node = B.find(e.d.behaviorNodes, id),
        call = node || B.find(e.d.behaviorSteps, id);
      const owner = node ? 'nodeId' : 'stepId',
        ports = B.rows(e.d, 'behaviorPorts', call.targetId),
        m = B.find(e.machines, call.targetId);
      if (!ports.length) {
        e.openTab(m.id);
        return A.details('machine');
      }
      const fields = ports.map((p, i) => {
        const a = e.d.behaviorArgs.find((r) => r[owner] === id && r.portId === p.id);
        const parameter = e.sc.inputMap.get(p.inputId),
          input = p.role === 'in';
        const choices = [
          ['', input ? (p.literal !== undefined ? '默认 · ' + B.fmt(p.literal) : '未提供') : '忽略返回值'],
          ...pairs(e.chartTargets().filter((r) => r.kind === parameter.kind))
        ];
        if (input) choices.splice(1, 0, ['#literal', '固定值']);
        return (
          select(
            'bind' + i,
            (input ? '传入 · ' : '接收 · ') + p.name + (p.required ? '（必填）' : ''),
            choices,
            a?.inputId || (a?.literal !== undefined ? '#literal' : '')
          ) +
          (input
            ? '<div data-literal="' +
              i +
              '">' +
              literal('value' + i, '固定值', parameter, a?.literal ?? parameter.value) +
              '</div>'
            : '')
        );
      });
      const f = form(
        '调用「' + m.name + '」',
        fields.join(''),
        (v) => {
          edit((d) => {
            clearArgs(d, owner, id);
            ports.forEach((p, i) => {
              const value = v['bind' + i];
              if (!value) return;
              const item = B.create(d, 'behaviorArgs', ui.machineId, { [owner]: id, portId: p.id });
              if (value === '#literal') item.literal = parseValue(e.sc.inputMap.get(p.inputId), v['value' + i]);
              else item.inputId = value;
            });
          });
        },
        '保存映射'
      );
      function show() {
        for (const box of f.querySelectorAll('[data-literal]'))
          box.hidden = f.elements['bind' + box.dataset.literal].value !== '#literal';
      }
      f.onchange = show;
      show();
    }
    function nested(n) {
      const m = e.sc.charts.get(n.linkId),
        sub = m && B.chartType(m) === 'state';
      const children = sub ? B.rows(e.d, 'states', m.id) : [];
      return section(
        '子图与返回值',
        select(
          'linkId',
          '关联图表',
          [['', '无'], ...pairs(e.machines.filter((a) => a.id !== ui.machineId))],
          n.linkId || ''
        ) +
          (m
            ? row(btn('machine', '进入子图', 'route', m.id), sub ? check('child', '作为子状态', n.child) : '')
            : '') +
          (n.child && sub
            ? check('folded', '图中折叠子状态', n.folded) +
              select('entryId', '进入时', [['', '默认初始状态'], ...pairs(children)], n.entryId || '') +
              select(
                'history',
                '再次进入',
                [
                  ['start', '从入口开始'],
                  ['shallow', '恢复直接子状态'],
                  ['deep', '恢复完整路径']
                ],
                n.history || 'start'
              ) +
              section(
                '子状态 · ' + children.length,
                children
                  .map((r) =>
                    B.entry(
                      'openChild',
                      r.id,
                      r.name,
                      window.LD.icon('circle'),
                      r.final ? '结束' : r.id === m.initialId ? '初始' : ''
                    )
                  )
                  .join(''),
                false
              )
            : '') +
          (n.final ? field('result', '完成时返回', n.result, 'text', '', 'placeholder="默认使用状态名"') : ''),
        !!m || n.final
      );
    }
    function resultFields(t) {
      const n = e.sc.stateMap.get(t.to);
      return (
        (t.trigger === 'result'
          ? field('result', '接收结果', t.result, 'text', '', 'placeholder="任意结果"')
          : '') +
        (n?.child
          ? select(
              'entryId',
              '进入子状态',
              [['', '沿用目标设置'], ...pairs(B.rows(e.d, 'states', n.linkId))],
              t.entryId || ''
            )
          : '') +
        (t.from === t.to ? check('retain', '保持进度，只执行转换步骤', t.retain) : '')
      );
    }
    Object.assign(A, {
      port,
      args,
      caller: (id) => {
        const { k, r, chart } = B.calledBy(e.d, ui.machineId).find((a) => a.r.id === id);
        e.locate(chart, r.id, k);
      },
      openChild: (id) => e.locate(B.find(e.d.states, id).machineId, id)
    });
    Object.assign(e, { ports, args, clearArgs, nested, resultFields });
  }
  B.modules.push(install);
})();

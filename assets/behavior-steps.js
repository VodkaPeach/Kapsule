'use strict';
(() => {
  const B = window.SB,
    { btn, ib, on, field, select, check, row, note, section, pairs, form } = B,
    { esc, $ } = K;
  const ops = Object.entries(B.operators);
  const triggers = [
    ['event', '收到事件'],
    ['condition', '检查条件'],
    ['timeout', '状态超时'],
    ['delay', '事件延迟'],
    ['result', '子行为完成']
  ];
  const kinds = [
    ['always', '无附加条件'],
    ['compare', '比较参数'],
    ['manual', '人工判断'],
    ['draft', '待完善']
  ];
  const boolOpts = [
    ['true', '是'],
    ['false', '否']
  ];
  const literal = (key, name, i, v, id = '') =>
    i.kind === 'flag'
      ? select(key, name, boolOpts, String(!!v), id)
      : field(key, name, v ?? 0, 'number', id, 'required');
  const parse = (i, v) => (i.kind === 'flag' ? v === true || v === 'true' : +v);
  function install(e) {
    const { edit, ui, actions: A, changes: C } = e;
    const inputs = () => e.sc.inputs.filter((a) => a.kind !== 'event');
    const events = () => e.sc.inputs.filter((a) => a.kind === 'event');
    const eventField = (key, label, value, id = '') => {
      const list = 'sb-event-' + key;
      return (
        field(
          key,
          label,
          value,
          'text',
          id,
          'list="' + list + '" placeholder="选择或输入事件名" autocomplete="off"'
        ) +
        '<datalist id="' +
        list +
        '">' +
        events()
          .map((a) => '<option value="' + esc(a.name) + '"></option>')
          .join('') +
        '</datalist>'
      );
    };
    function compare(t) {
      if (!inputs().length)
        return note('请先定义数值或布尔参数。') + btn('newInput', '新建参数', 'add', 'number');
      const i = e.sc.inputMap.get(t.inputId);
      if (!i) return select('edgeInput', '参数', [['', '选择参数'], ...pairs(inputs())], '');
      const choices = inputs().filter((x) => x.kind === i.kind && x.id !== i.id);
      return (
        select('edgeInput', '参数', pairs(inputs()), i.id) +
        select('edgeOp', '判断', i.kind === 'flag' ? ops.slice(0, 2) : ops, t.op || 'eq') +
        select('compareId', '比较对象', [['', '指定值'], ...pairs(choices)], t.compareId || '') +
        (t.compareId ? '' : literal('edgeValue', '比较值', i, t.value))
      );
    }
    function changeTrigger(t, v) {
      t.trigger = v;
      if (v !== 'result') delete t.result;
      if (!['event', 'delay'].includes(v)) delete t.eventId;
      if (!['timeout', 'delay'].includes(v)) delete t.seconds;
      else t.seconds ??= 1;
    }
    function changeInput(t, id) {
      const i = e.sc.inputMap.get(id);
      if (!i) return;
      t.inputId = i.id;
      t.op = i.kind === 'flag' ? 'eq' : 'lte';
      t.value = i.value;
      delete t.compareId;
    }
    function changeCondition(t, v) {
      t.condition = v;
      if (v !== 'compare') for (const k of ['inputId', 'op', 'compareId', 'value']) delete t[k];
      else if (!t.inputId) changeInput(t, inputs()[0]?.id);
    }
    const edgeFields = (t) =>
      select('edgeTrigger', '触发方式', triggers, t.trigger || 'event') +
      (['event', 'delay'].includes(t.trigger || 'event')
        ? eventField('edgeEvent', '事件', e.sc.inputMap.get(t.eventId)?.name || '')
        : '') +
      (['timeout', 'delay'].includes(t.trigger)
        ? field('seconds', '等待秒数', t.seconds ?? 0, 'number', '', 'min="0" required')
        : '') +
      e.resultFields(t) +
      select('edgeCondition', '附加条件', kinds, t.condition || 'always') +
      (t.condition === 'compare' ? compare(t) : '') +
      B.area('description', t.condition === 'manual' ? '判断问题' : '说明', t.description) +
      field('priority', '优先级', t.priority ?? 50, 'number', '', 'required') +
      field('order', '同级顺序', t.order ?? 0, 'number', '', 'required');
    function quick(id) {
      const t = structuredClone(e.sc.edgeMap.get(id));
      let event = e.sc.inputMap.get(t.eventId)?.name || '';
      const title = e.sc.stateMap.get(t.from).name + ' → ' + e.sc.stateMap.get(t.to).name;
      const f = form(
        title,
        edgeFields(t),
        (v) => {
          if (t.condition === 'compare' && !t.inputId) return '请在层级中先添加参数';
          edit((d) => {
            if ('edgeEvent' in v) t.eventId = B.event(d, ui.planId, v.edgeEvent);
            t.priority = +v.priority;
            t.order = +v.order;
            t.description = v.description;
            for (const key of ['result', 'entryId']) if (key in v) t[key] = v[key];
            if (t.from === t.to) t.retain = !!v.retain;
            if ('seconds' in v) t.seconds = +v.seconds;
            if ('edgeOp' in v) t.op = v.edgeOp;
            if ('edgeValue' in v) t.value = parse(e.sc.inputMap.get(t.inputId), v.edgeValue);
            Object.assign(B.find(d.transitions, id), t);
            const target = B.find(d.transitions, id);
            for (const key of ['inputId', 'compareId', 'value', 'op', 'seconds', 'eventId', 'result'])
              if (!(key in t)) delete target[key];
          });
        },
        '保存转换'
      );
      f.closest('dialog').classList.add('sb-wide');
      f.onchange = (ev) => {
        const { name, value } = ev.target,
          values = Object.fromEntries(new FormData(f));
        if (name === 'edgeEvent') {
          event = value;
          return;
        }
        if (!['edgeCondition', 'edgeTrigger', 'edgeInput', 'compareId'].includes(name)) return;
        t.priority = +values.priority;
        t.order = +values.order;
        t.description = values.description;
        for (const k of ['result', 'entryId']) if (k in values) t[k] = values[k];
        if (t.from === t.to) t.retain = !!values.retain;
        if ('seconds' in values) t.seconds = +values.seconds;
        if ('edgeOp' in values) t.op = values.edgeOp;
        if ('edgeValue' in values) t.value = parse(e.sc.inputMap.get(t.inputId), values.edgeValue);
        if (name === 'edgeTrigger') changeTrigger(t, value);
        if (name === 'edgeCondition') changeCondition(t, value);
        if (name === 'edgeInput') changeInput(t, value);
        if (name === 'compareId') {
          t.compareId = value;
          if (value) delete t.value;
        }
        f.querySelector('.modal-body').innerHTML = edgeFields(t);
        if (f.elements.edgeEvent) f.elements.edgeEvent.value = event;
      };
      f.onclick = (ev) => {
        if (ev.target.closest('[data-sb=newInput]')) {
          f.closest('dialog').close();
          A.newInput('number');
        }
      };
    }
    function steps(owner, when) {
      const list = e.sc.actions(owner, when);
      const rows = list
        .map(
          (a, i) =>
            '<div class="sb-list-line">' +
            B.entry(
              'stepEdit',
              a.id,
              B.stepLabel(e.sc, a),
              window.LD.icon(a.kind === 'emit' ? 'event' : a.kind === 'set' ? 'sliders' : 'link'),
              a.draft ? '草稿' : ''
            ) +
            (a.kind === 'call' && a.targetId
              ? ib('args', 'sliders', '调用参数', a.id) + ib('machine', 'route', '打开调用目标', a.targetId)
              : '') +
            (i ? ib('stepUp', 'up', '前移', a.id) : '') +
            (i < list.length - 1 ? ib('stepDown', 'down', '后移', a.id) : '') +
            ib('stepDelete', 'close', '移除步骤', a.id) +
            '</div>'
        )
        .join('');
      return section(
        B.phases[when] + '步骤 · ' + list.length,
        rows + btn('stepAdd', '添加步骤', 'add', when, 'ld-wide-btn'),
        !!rows || when === 'during',
        'steps-' + when
      );
    }
    function stepEdit(id, when) {
      const a = B.find(e.d.behaviorSteps, id);
      const owner = e.chosen.id;
      const f = form(
        a ? '编辑步骤' : '添加' + B.phases[when] + '步骤',
        select(
          'kind',
          '执行内容',
          [
            ['describe', '动作或说明'],
            ['emit', '发出事件'],
            ['set', '设置参数'],
            ['call', '调用子行为']
          ],
          a?.kind || 'describe'
        ) +
          '<div id="sb-step-fields"></div>' +
          B.area('text', '步骤说明', a?.text) +
          check('draft', '待完善', a?.draft),
        (v, cmd) => {
          if (v.kind === 'call' && !v.targetId && !v.draft) return '请选择要调用的子行为';
          if (['set', 'emit'].includes(v.kind) && !v.inputId)
            return '请先在层级添加' + (v.kind === 'emit' ? '事件' : '参数');
          if (v.kind === 'describe' && !v.capsuleId && !v.text.trim() && !v.draft)
            return '请选择胶囊、填写说明或标记待完善';
          edit((d) => {
            const r = a ? B.find(d.behaviorSteps, id) : B.step(d, owner, when);
            for (const k of ['inputId', 'value', 'capsuleId', 'capsuleRef']) delete r[k];
            if (r.targetId !== v.targetId) e.clearArgs(d, 'stepId', r.id);
            delete r.targetId;
            r.kind = v.kind;
            r.text = v.text;
            r.draft = !!v.draft;
            if (v.kind === 'call') r.targetId = v.targetId || '';
            else if (v.kind === 'describe') {
              if (v.capsuleId) r.capsuleId = v.capsuleId;
            } else {
              r.inputId = v.inputId;
              if (v.kind === 'set') r.value = parse(e.sc.inputMap.get(v.inputId), v.value);
            }
            if (cmd === 'another') ui.folds.set('sb-right/' + e.identity() + '/steps-' + when, true);
          });
          if (cmd === 'another') setTimeout(() => stepEdit('', when), 0);
        },
        [
          ['ok', '保存'],
          ['another', '保存并继续添加']
        ]
      );
      f.closest('dialog').classList.add('sb-wide');
      function show() {
        const kind = f.elements.kind.value;
        const opts = kind === 'emit' ? events() : inputs();
        const i =
          opts.find((x) => x.id === f.elements.inputId?.value) ||
          opts.find((x) => x.id === a?.inputId) ||
          opts[0];
        f.querySelector('#sb-step-fields').innerHTML =
          kind === 'call'
            ? select('targetId', '子行为', [['', '选择要调用的图表'], ...e.chartTypes()], a?.targetId || '') +
              note('保存后可在步骤旁设置调用参数。')
            : kind === 'describe'
              ? select('capsuleId', '引用胶囊', [['', '仅填写说明'], ...pairs(e.s.items)], a?.capsuleId || '') +
                note('动作在推演中显示为说明，不执行游戏逻辑。')
              : i
                ? select('inputId', kind === 'emit' ? '事件' : '参数', pairs(opts), i.id) +
                  (kind === 'set'
                    ? literal('value', '设为', i, i.id === a?.inputId ? a.value : i.value)
                    : note('事件将在下一次单步中参与判断。'))
                : note('请先在层级中添加' + (kind === 'emit' ? '事件' : '参数') + '。');
      }
      f.addEventListener('change', (ev) => {
        if (['kind', 'inputId'].includes(ev.target.name)) show();
      });
      show();
    }
    function reorder(id, delta) {
      const a = B.find(e.d.behaviorSteps, id);
      const ids = e.sc.actions(a.stateId || a.transitionId, a.when).map((r) => r.id);
      const ix = ids.indexOf(id);
      ids.splice(ix, 1);
      ids.splice(ix + delta, 0, id);
      edit((d) => ids.forEach((id, i) => (B.find(d.behaviorSteps, id).order = i + 1)));
    }
    function edgeEdit(fn) {
      edit((d) => d.transitions.filter((t) => ui.lines.has(t.id)).forEach((t) => fn(t, d)));
    }
    function table() {
      const edges = e.filtered();
      const names = pairs(e.sc.states);
      const size = Math.min(60, Math.max(10, Math.floor(12000 / Math.max(1, names.length))));
      const pages = Math.ceil(edges.length / size);
      ui.tablePage = Math.max(0, Math.min(ui.tablePage || 0, pages - 1));
      const start = ui.tablePage * size;
      const controls =
        pages > 1
          ? row(
              ib('page', 'left', '上一页', '-1', '', ui.tablePage ? '' : 'disabled'),
              '<span>' + (ui.tablePage + 1) + ' / ' + pages + '</span>',
              ib('page', 'right', '下一页', '1', '', ui.tablePage + 1 < pages ? '' : 'disabled')
            )
          : '';
      const table = edges
        .slice(start, start + size)
        .map(
          (t) => `<tr class="${on(ui.lines.has(t.id))}" data-edge="${esc(t.id)}">
        <td>${check('tickLine', '', ui.lines.has(t.id), t.id)}</td>
        <td>${select('from', '起始状态', names, t.from, t.id, true)}</td>
        <td>${['event', 'delay'].includes(t.trigger || 'event') ? field('lineEvent', '', e.sc.inputMap.get(t.eventId)?.name || '', 'text', t.id, 'aria-label="事件" placeholder="输入事件"') : btn('quick', B.trigger(e.sc, t), '', t.id, 'sb-plain')}</td>
        <td>${btn('quick', B.short(B.condition(e.sc, t), 28), '', t.id, 'sb-plain', B.condition(e.sc, t))}</td>
        <td>${select('to', '目标状态', names, t.to, t.id, true)}</td>
        <td>${field('linePriority', '', t.priority ?? 50, 'number', t.id, 'aria-label="优先级" required')}</td>
        <td>${ib('inspectLine', 'sliders', '转换属性', t.id)}${ib('showLine', 'pin', '在图中定位', t.id)}</td></tr>`
        )
        .join('');
      e.replace(
        '#sb-table',
        '<div class="sb-pad">' +
          row(
            field('tableQuery', '筛选', ui.tableQuery, 'search', '', 'placeholder="状态、事件或条件"'),
            btn('selectAll', '全选 ' + edges.length),
            btn('clear', '取消选择'),
            controls
          ) +
          '</div>' +
          '<div class="sb-scroll" data-scroll><table><thead><tr><th>选</th><th>起始状态</th><th>事件 / 计时</th><th>条件</th><th>目标状态</th><th>优先级</th><th>操作</th></tr></thead><tbody>' +
          table +
          '</tbody></table>' +
          (!edges.length
            ? note(ui.tableQuery ? '没有匹配的转换。' : '还没有转换。先添加状态，再添加转换。')
            : '') +
          '</div>'
      );
    }
    function filtered() {
      const q = ui.tableQuery.toLowerCase();
      return e.sc.transitions.filter(
        (t) =>
          !q ||
          [
            e.sc.stateMap.get(t.from).name,
            e.sc.stateMap.get(t.to).name,
            B.trigger(e.sc, t),
            B.condition(e.sc, t),
            t.notes
          ]
            .join(' ')
            .toLowerCase()
            .includes(q)
      );
    }
    $('#sb-table').oninput = (ev) => {
      if (ev.target.name === 'tableQuery') {
        ui.tableQuery = ev.target.value;
        ui.tablePage = 0;
        table();
      }
    };
    Object.assign(C, {
      edgeTrigger: (v) => edgeEdit((t) => changeTrigger(t, v)),
      edgeEvent: (v) => edgeEdit((t, d) => (t.eventId = B.event(d, ui.planId, v))),
      edgeCondition: (v) => edgeEdit((t) => changeCondition(t, v)),
      edgeInput: (v) => edgeEdit((t) => changeInput(t, v)),
      edgeOp: (v) => edgeEdit((t) => (t.op = v)),
      edgeValue: (v) => edgeEdit((t) => (t.value = parse(e.sc.inputMap.get(t.inputId), v))),
      compareId: (v) =>
        edgeEdit((t) => {
          t.compareId = v;
          if (v) delete t.value;
          else t.value = e.sc.inputMap.get(t.inputId).value;
        }),
      lineEvent: (v, id) => edit((d) => (B.find(d.transitions, id).eventId = B.event(d, ui.planId, v))),
      linePriority: (v, id) => edit((d) => (B.find(d.transitions, id).priority = v)),
      tickLine: (v, id) => {
        if (v) ui.lines.add(id);
        else ui.lines.delete(id);
        e.select([], ui.lines);
      },
      from: (v, id) => edit((d) => (B.find(d.transitions, id).from = v)),
      to: (v, id) =>
        edit((d) => {
          const r = B.find(d.transitions, id);
          r.to = v;
          delete r.entryId;
          delete r.retain;
        })
    });
    Object.assign(A, {
      page: (v) => {
        ui.tablePage += Number(v);
        table();
        $('#sb-table .sb-scroll').scrollTop = 0;
      },
      quick,
      stepEdit: (id) => stepEdit(id, B.find(e.d.behaviorSteps, id).when),
      stepAdd: (v) => stepEdit('', v),
      stepDelete: (id) => e.remove({ behaviorSteps: new Set([id]) }),
      stepUp: (id) => reorder(id, -1),
      stepDown: (id) => reorder(id, 1),
      inspectLine: (id) => e.select([], [id], '', true),
      showLine: (id) => e.locate(ui.machineId, id, 'transitions'),
      clear: () => e.select()
    });
    Object.assign(e, { quick, steps, edgeFields, eventField, edgeEdit, changeCondition, table, filtered });
  }
  Object.assign(B, { literal, parseValue: parse, triggers, conditionKinds: kinds });
  B.modules.push(install);
})();

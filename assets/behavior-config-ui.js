'use strict';
(() => {
  const B = window.SB,
    { btn, ib, on, field, select, check, area, row, note, pairs, form, dialog, heading } = B,
    { esc } = K;
  const maybe = (rows, empty = '未指定') => [['', empty], ...pairs(rows)];
  const choose = (key, title, items, value) => select(key, title, Object.entries(items), value);
  const num = (name, label, value, min = 0, max = '') =>
    field(
      name,
      label,
      value,
      'number',
      '',
      (min == null ? '' : 'min="' + min + '" ') + (max === '' ? '' : 'max="' + max + '"')
    );
  const read = (f) =>
    Object.fromEntries(
      [...f.querySelectorAll('[name]')].map((el) => [
        el.name,
        el.type === 'checkbox'
          ? el.checked
          : el.type === 'number'
            ? el.value === ''
              ? undefined
              : el.valueAsNumber
            : el.value
      ])
    );
  const clean = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));
  function dynamic(title, initial, body, save, changes, submit = '保存') {
    const draft = { ...initial };
    const f = form(
      title,
      body(draft),
      (_, cmd) => {
        try {
          return save(clean(read(f)), cmd, f);
        } catch (err) {
          return err.message;
        }
      },
      submit
    );
    f.closest('dialog').classList.add('sb-wide', 'sb-config-form');
    f.oninput = (ev) => {
      if (ev.target.name !== 'choices') return;
      draft.choices = ev.target.value;
      const list = f.elements.namedItem('value');
      if (list?.tagName === 'SELECT')
        list.innerHTML = K.options(
          B.parseList(draft.choices).map((key) => [key, key]),
          list.value
        );
    };
    f.onchange = (ev) => {
      if (ev.target.name === 'choices') return;
      if (!changes?.includes(ev.target.name)) return;
      const el = ev.target,
        container = f.querySelector('.modal-body'),
        top = container.scrollTop;
      Object.assign(draft, read(f));
      container.innerHTML = body(draft, el.name);
      container.scrollTop = top;
      f.elements.namedItem(el.name)?.focus({ preventScroll: true });
    };
    return f;
  }
  const table = {
    behaviorInputs: '参数与事件',
    behaviorEventFields: '事件参数',
    behaviorConditions: '条件组',
    behaviorSenses: '感知与记忆',
    behaviorTargets: '目标选择',
    behaviorTeams: '协作组',
    behaviorChannels: '行为通道',
    behaviorRandoms: '随机选择',
    behaviorBindings: '行为组合',
    versions: '版本与派生',
    library: '个人行为库'
  };
  const help = {
    behaviorInputs: '对象之间的局部变量彼此独立。同一对象的多个行为可以使用同名共享变量。',
    behaviorEventFields: '指定事件携带的数据。未提供必填参数时，会在检查和推演中提示。',
    behaviorConditions: '条件组可用于转换、行为树和执行步骤。点组名旁的加号添加子条件。',
    behaviorSenses: '引用胶囊的作用范围。失去感知后，默认只保留最后确认的位置。',
    behaviorTargets: '先筛选候选，再按策略排序。保持时间和换目标分差可以防止来回切换。',
    behaviorTeams: '同组对象只共享勾选的信息。报告与亲眼发现分别记录。',
    behaviorChannels: '同一通道可供多个行为共享。只要有一项要求独占，就按优先级决定。',
    behaviorRandoms: '每个对象单独记录抽取结果。固定种子可以复现相同选择。'
  };
  const groupOperators = ['all', 'any', 'not'];
  function dataField(e, name, label, r, value) {
    if (r.kind === 'capsule') return select(name, label, maybe(e.s.items), value || '');
    if (r.kind === 'object' && e.s.levelDesign.objects.some((o) => o.kind === 'instance'))
      return select(
        name,
        label,
        maybe(e.s.levelDesign.objects.filter((o) => o.kind === 'instance')),
        value || ''
      );
    return B.literal(name, label, r, value);
  }
  const readValue = (i, v) => B.parseData(i, v);
  function typedInput(e, kind, id, done) {
    const current = B.find(e.d.behaviorInputs, id),
      event = kind === 'event',
      noun = event ? '行为事件' : '行为参数';
    const title = (id ? '编辑' : '新建') + noun;
    dynamic(
      title,
      current || { name: '', kind, scope: 'parameter', topic: 'custom', value: B.initialValue(kind) },
      (a, changed) => {
        const name = field('name', '名称', a.name, 'text', '', 'required');
        if (event)
          return (
            name +
            choose('topic', '触发来源', B.topics, a.topic || 'custom') +
            field('sharedKey', '公共事件标识', a.sharedKey, 'text', '', 'placeholder="可选，例如 ship.alarm"') +
            note('跨方案收发时，双方填写同一标识。接收对象由发送步骤指定。') +
            select('capsuleId', '关联胶囊', maybe(e.s.items), a.capsuleId || '') +
            area('notes', '备注', a.notes)
          );
        if (changed === 'kind') {
          a.value = B.initialValue(a.kind);
          a.flag = false;
        }
        const cap =
          B.find(e.s.items, a.capsuleId) || e.caps.get(e.ui.subject) || e.caps.get(e.linked[0]?.capsuleId);
        const attrs = cap?.attrs || [];
        const type = current
          ? note('数据类型 · ' + B.valueKinds[a.kind])
          : choose('kind', '类型', B.valueKinds, a.kind);
        const key =
          a.scope === 'attribute'
            ? row(
                select('capsuleId', '读取胶囊', maybe(e.s.items, '当前主体'), a.capsuleId || ''),
                attrs.length
                  ? select(
                      'attrKey',
                      '属性',
                      attrs.map((x) => [x.key, x.key + ' · ' + x.value]),
                      a.attrKey
                    )
                  : field('attrKey', '属性名', a.attrKey, 'text', '', 'required')
              ) + note('沿用胶囊属性和关卡实例覆盖，保留原始文本。')
            : ['shared', 'public'].includes(a.scope)
              ? field(
                  'sharedKey',
                  a.scope === 'public' ? '公共状态名' : '共享变量名',
                  a.sharedKey,
                  'text',
                  '',
                  'placeholder="留空时使用名称"'
                )
              : '';
        return (
          name +
          row(type, choose('scope', '数据范围', B.scopes, a.scope || 'parameter')) +
          key +
          (a.kind === 'enum' ? field('choices', '枚举值（用逗号分隔）', a.choices, 'text', '', 'required') : '') +
          (a.kind === 'flag'
            ? check('flag', '默认开启', a.flag ?? a.value)
            : dataField(e, 'value', a.scope === 'attribute' ? '示例值' : '默认值', a, a.value)) +
          (B.numericKinds.includes(a.kind) ? field('unit', '单位', a.unit) : '') +
          area('notes', '备注', a.notes)
        );
      },
      (v) => {
        const name = v.name.trim();
        if (!name) return '请填写名称';
        if (e.sc.inputs.some((a) => a.name === name && a.id !== id)) return '本方案已使用该名称';
        const updates = { ...v, kind: v.kind || kind, name };
        if (event) updates.sharedKey = (v.sharedKey || '').trim();
        if (!event) updates.value = readValue(updates, updates.kind === 'flag' ? !!v.flag : v.value);
        delete updates.flag;
        let key;
        if (
          !e.edit((d) => {
            const i = id
              ? B.find(d.behaviorInputs, id)
              : B.input(d, e.ui.planId, name, updates.kind, updates.value);
            if (!event)
              for (const k of ['sharedKey', 'attrKey', 'choices', 'unit']) if (!(k in updates)) delete i[k];
            Object.assign(i, updates);
            key = i.id;
            if (!done) {
              e.ui.inputId = key;
              e.ui.detail = 'input';
              e.ui.tab = 'outline';
            }
          })
        )
          return '请检查数据类型和引用';
        if (done) done(key);
        else e.host.reveal('right');
      },
      ['kind', 'scope', 'capsuleId', 'choices'],
      id ? '保存' : '新建'
    );
  }
  const optionNames = { exclusive: '独占', shared: '共享' };
  function configFields(e, k, a, changed) {
    const d = e.d,
      p = e.ui.planId,
      items = e.s.items,
      states = B.family(d, p, ['states']).states,
      events = e.chartEvents(),
      inputs = e.chartTargets();
    const values = (rows) => pairs(rows);
    const optional = (key, label, list, placeholder) =>
      select(key, label, maybe(list, placeholder), a[key] || '');
    const choice = (key, label, list) => select(key, label, values(list), a[key]);
    const text = (key, label, placeholder = '') =>
      field(key, label, a[key], 'text', '', 'placeholder="' + esc(placeholder) + '"');
    const n = (key, label, v, min, max) => num(key, label, a[key] ?? v, min, max);
    const flag = (key, label, v = false) => check(key, label, a[key] ?? v);
    const caps = optional('capsuleId', '胶囊', items, '不限');
    const tags = text('tag', '标签');
    const comparison = choose('op', '比较', B.operators, a.op || 'eq');
    const literalFor = (i, label = '比较值') =>
      dataField(e, 'value', label, i, changed === 'inputId' ? i.value : (a.value ?? i.value));
    const groups = B.planRows(d, 'behaviorConditions', p).filter((r) => !r.parentId && r.id !== a.id);
    switch (k) {
      case 'behaviorEventFields': {
        if (changed === 'kind') a.value = B.initialValue(a.kind);
        return (
          choice('eventId', '所属事件', events) +
          choose('kind', '数据类型', B.valueKinds, a.kind || 'number') +
          (a.kind === 'enum' ? text('choices', '枚举值', '用逗号分隔') : '') +
          row(flag('required', '必填'), flag('preset', '提供默认值', a.value !== undefined)) +
          ((a.preset ?? a.value !== undefined) ? dataField(e, 'value', '默认值', a, a.value) : '')
        );
      }
      case 'behaviorConditions': {
        const op = a.operator || 'all',
          i = B.find(inputs, a.inputId) || inputs[0];
        const logic = choose('operator', '条件', B.predicateKinds, op);
        const path = optional(
          'parentId',
          '所属组',
          B.planRows(d, k, p).filter((r) => groupOperators.includes(r.operator) && r.id !== a.id),
          '顶层条件'
        );
        const header = row(path, logic);
        if (groupOperators.includes(op))
          return (
            header +
            note(op === 'not' ? '取反只接受一项。保存后在列表中添加子条件。' : '保存后在列表中添加子条件。')
          );
        if (op === 'ref') return header + choice('groupId', '引用条件组', groups);
        if (op === 'expr')
          return (
            header +
            area('expression', '布尔表达式', a.expression) +
            note('参数用方括号引用，例如 [警戒程度] >= 70 && [当前时间] > 2。')
          );
        if (op === 'event')
          return (
            header +
            choice('eventId', '事件', events) +
            text('field', '事件参数', '留空时只判断是否收到') +
            row(comparison, text('value', '比较值'))
          );
        if (op === 'state') return header + choice('checkStateId', '当前状态', states);
        if (op === 'time' || op === 'space')
          return (
            header +
            (op === 'time'
              ? choose('field', '计时依据', { elapsed: '本状态时长', time: '从开始计时' }, a.field)
              : '') +
            row(comparison, n('value', op === 'time' ? '秒数' : '距离', 0))
          );
        if (!i) return header + note('请先添加参数或变量。');
        let result = header + choice('inputId', '左侧参数', inputs);
        if (op === 'exists') return result;
        if (op === 'range') return result + row(n('value', '下限', 0, null), n('high', '上限', 10, null));
        const compare = optional(
          'compareId',
          '右侧参数',
          inputs.filter((r) => r.kind === i.kind || op === 'contains'),
          '指定值'
        );
        if (op === 'contains') return result + compare + (!a.compareId ? text('value', '包含内容') : '');
        return result + row(comparison, compare) + (a.compareId ? '' : literalFor(i));
      }
      case 'behaviorSenses': {
        const cap = B.find(items, a.capsuleId) || e.caps.get(e.ui.subject) || e.caps.get(e.linked[0]?.capsuleId);
        const ranges = cap?.appearance?.ranges || [];
        const flow = a.gradual
          ? row(text('levelName', '指标', '警戒程度'), n('gain', '每秒积累', 30), n('decay', '每秒衰减', 15)) +
            row(n('delay', '衰减延迟（秒）', 1), n('low', '下限', 0, null), n('high', '上限', 100, null)) +
            row(n('enter', '进入阈值', 70, null), n('leave', '退出阈值', 30, null)) +
            text('thresholds', '分级阈值', '30, 70, 100')
          : '';
        return (
          row(choose('kind', '感知方式', B.senseKinds, a.kind || 'vision'), flag('enabled', '启用', true)) +
          row(
            optional('capsuleId', '范围来源', items, '当前主体'),
            optional('rangeId', '作用范围', ranges, '手动提供')
          ) +
          row(optional('targetCapsuleId', '感知对象', items, '不限'), tags, text('targetState', '对象状态')) +
          row(
            optional('stateId', '主体状态', states, '所有状态'),
            optional('eventId', '发现时发送', events, '不另发事件')
          ) +
          flag('gradual', '逐渐积累警戒程度或自定义指标') +
          flow +
          heading('记忆') +
          row(n('ttl', '保留秒数', 10), n('confidence', '初始可信度', 1, 0, 1), n('loss', '每秒降低', 0)) +
          flag('omniscient', '全知追踪，失去感知后仍可读取实时位置')
        );
      }
      case 'behaviorTargets': {
        const sources = Object.entries(B.targetSources)
          .map(([key, label]) => flag('from_' + key, label, (a.sources || ['sensed', 'memory']).includes(key)))
          .join('');
        return (
          heading('候选来源') +
          row(sources) +
          (a.from_set || a.sources?.includes('set')
            ? optional(
                'inputId',
                '对象集合',
                inputs.filter((i) => ['object', 'objects'].includes(i.kind))
              )
            : '') +
          row(caps, tags) +
          row(text('state', '状态'), text('faction', '阵营'), n('maxDistance', '最远距离', '')) +
          row(
            choose('strategy', '选择策略', B.targetStrategies, a.strategy || 'nearest'),
            n('limit', '数量（0 表示全部）', 1)
          ) +
          (['weighted', 'score'].includes(a.strategy)
            ? area(
                'weights',
                '指标与系数（每行一项）',
                typeof a.weights === 'string'
                  ? a.weights
                  : Object.entries(a.weights || { 距离: -1, 威胁: 2 })
                      .map(([k, v]) => k + ' = ' + v)
                      .join('\n')
              )
            : '') +
          heading('目标锁定') +
          row(n('hold', '保持秒数', 0), n('margin', '换目标分差', 0), n('pursue', '丢失后追踪秒数', '')) +
          flag('untilInvalid', '目标失效后才重选') +
          optional('forceEventId', '强制换目标事件', events)
        );
      }
      case 'behaviorChannels':
        return (
          row(
            choose('mode', '使用方式', optionNames, a.mode),
            n('priority', '优先级', e.plan.priority ?? 50, null)
          ) +
          optional('stateId', '使用时机', states, '整个方案') +
          choose('interrupt', '被抢占时', B.interrupts, a.interrupt || e.plan.interrupt || 'wait') +
          note('移动、朝向和交互可以分开声明，同名通道按同一项处理。')
        );
      case 'behaviorTeams':
        return (
          row(
            flag('shareTargets', '已知目标'),
            flag('sharePosition', '最后位置'),
            flag('shareAlert', '群体警戒'),
            flag('shareTasks', '任务分配')
          ) + row(n('confidence', '报告可信度', 0.7, 0, 1), n('ttl', '报告有效秒数', 10))
        );
      case 'behaviorRandoms':
        return (
          choose('mode', '抽取方式', B.randomModes, a.mode || 'uniform') +
          (a.mode === 'range'
            ? row(n('low', '下限', 0, null), n('high', '上限', 1, null)) + flag('integer', '只取整数')
            : flag('repeat', '允许连续重复', true) +
              n('cooldown', '每项选择冷却（秒）', 0) +
              text('expression', '动态权重', '例如 [权重] * [警戒程度]'))
        );
    }
  }
  const properties = (text) =>
    Object.fromEntries(
      String(text || '')
        .split('\n')
        .filter((s) => s.trim())
        .map((line) => {
          const at = line.indexOf('='),
            name = line.slice(0, at).trim(),
            value = line.slice(at + 1).trim();
          if (at < 1 || !B.types.id(name) || !value) throw Error('每行填写「名称 = 值」');
          try {
            return [name, JSON.parse(value)];
          } catch {
            return [name, value];
          }
        })
    );
  function normalizeConfig(e, k, v) {
    if (!v.name.trim()) throw Error('请填写名称');
    v.name = v.name.trim();
    if (k === 'behaviorEventFields') {
      if (!v.eventId) throw Error('请先创建行为事件');
      if (v.preset) v.value = readValue(v, v.value);
      else delete v.value;
      delete v.preset;
    }
    if (k === 'behaviorConditions') {
      if (v.operator === 'compare' && !v.compareId && v.inputId)
        v.value = readValue(e.sc.inputMap.get(v.inputId), v.value);
      if (['compare', 'contains', 'range', 'exists'].includes(v.operator) && !v.inputId)
        throw Error('请先添加行为参数');
      if (v.operator === 'expr') {
        const why = B.formulaSyntax(v.expression);
        if (why) throw Error(why);
      }
      if (v.operator === 'event' && v.field) {
        const f = e.d.behaviorEventFields.find((r) => r.eventId === v.eventId && r.name === v.field);
        if (!f) throw Error('请先在事件参数中定义「' + v.field + '」');
        v.value = readValue(f, v.value);
      }
      if (v.operator === 'ref' && !v.groupId) throw Error('请先添加一个顶层条件组');
    }
    if (k === 'behaviorSenses') {
      const why = B.senseIssue(v);
      if (why) throw Error(why);
    }
    if (k === 'behaviorTargets') {
      v.sources = Object.keys(B.targetSources).filter((key) => v['from_' + key]);
      for (const key of Object.keys(B.targetSources)) delete v['from_' + key];
      if (!v.sources.length) throw Error('至少选择一项候选来源');
      if (!v.sources.includes('set')) delete v.inputId;
      if (v.weights !== undefined) v.weights = properties(v.weights);
      if (v.weights && !Object.values(v.weights).every(Number.isFinite)) throw Error('评分系数必须是数字');
      if (!Number.isSafeInteger(v.limit)) throw Error('目标数量应为非负整数');
    }
    return v;
  }
  function configure(e, k, id, parentId, done, preset = {}) {
    const a = B.find(e.d[k], id),
      name = B.labels[k];
    if (k === 'behaviorInputs') return typedInput(e, a?.kind || preset.kind || 'number', id, done);
    const initial = a || {
      name: '',
      parentId,
      kind: k === 'behaviorEventFields' ? 'number' : undefined,
      operator: parentId ? 'compare' : 'all',
      ...preset
    };
    const f = dynamic(
      (a ? '编辑' : '新建') + name,
      initial,
      (r, changed) =>
        field('name', name + '名称', r.name, 'text', '', 'required') +
        configFields(e, k, r, changed) +
        area('notes', '备注', r.notes),
      (v) => {
        const fields = normalizeConfig(e, k, v);
        let key;
        if (
          !e.edit((d) => {
            if (id) {
              const current = B.find(d[k], id);
              for (const field of Object.keys(current))
                if (!['id', 'baseId', 'ownFields', 'order', 'planId'].includes(field)) delete current[field];
              Object.assign(current, fields);
              key = id;
            } else key = B.addConfig(d, k, e.ui.planId, v.name, fields).id;
          })
        )
          return '请核对引用、字段类型和条件层级';
        done?.(key);
      },
      [
        'operator',
        'kind',
        'compareId',
        'inputId',
        'strategy',
        'from_set',
        'gradual',
        'capsuleId',
        'mode',
        'preset',
        'choices'
      ]
    );
    return f;
  }
  function describe(e, k, a) {
    const source = B.find(e.d[k], a.baseId),
      badge = source ? (a.ownFields?.length ? '已覆盖' : '继承') : '';
    const i = e.sc.inputMap.get(a.eventId);
    return [
      {
        behaviorInputs:
          a.kind === 'event'
            ? B.topics[a.topic || 'custom'] + '事件'
            : B.scopes[a.scope || 'parameter'] + ' · ' + B.valueKinds[a.kind] + ' ' + B.valueText(a.value),
        behaviorEventFields: i?.name + ' · ' + B.valueKinds[a.kind] + (a.required ? ' · 必填' : ''),
        behaviorConditions: B.predicateKinds[a.operator] + (a.operator === 'expr' ? ' · ' + a.expression : ''),
        behaviorSenses:
          B.senseKinds[a.kind] + (a.gradual ? ' · 逐渐积累' : ' · 即时') + ' · 记忆 ' + (a.ttl ?? 10) + ' 秒',
        behaviorTargets:
          B.targetStrategies[a.strategy] +
          ' · ' +
          (a.sources || ['sensed', 'memory']).map((key) => B.targetSources[key]).join('、'),
        behaviorTeams: ['shareTargets', 'sharePosition', 'shareAlert', 'shareTasks']
          .map((key, n) => (a[key] ? ['目标', '位置', '警戒', '任务'][n] : ''))
          .filter(Boolean)
          .join('、'),
        behaviorChannels: optionNames[a.mode] + ' · 优先级 ' + (a.priority ?? e.plan.priority ?? 50),
        behaviorRandoms: B.randomModes[a.mode]
      }[k],
      badge
    ]
      .filter(Boolean)
      .join(' · ');
  }
  function listConfig(e, k) {
    const rows = k === 'behaviorInputs' ? e.sc.inputs : B.planRows(e.d, k, e.ui.planId);
    const order = [];
    if (k === 'behaviorConditions') {
      const t = B.conditionTree(e.d, e.ui.planId);
      const stack = t
        .children('')
        .reverse()
        .map((r) => [r, 0]);
      while (stack.length) {
        const [a, level] = stack.pop();
        order.push([a, level]);
        for (const sub of t.children(a.id).reverse()) stack.push([sub, level + 1]);
      }
    } else for (const r of rows) order.push([r, 0]);
    const action = k === 'behaviorInputs' ? btn('newEvent', '新建事件', 'event') : '';
    const channel =
      k === 'behaviorChannels'
        ? row(...['移动', '朝向', '交互'].map((name) => btn('preset', name, 'add', name)))
        : '';
    const list = order
      .map(
        ([a, level]) =>
          '<div class="sb-config-row" style="--depth:' +
          Math.min(6, level) +
          '">' +
          '<button type="button" class="sb-config-item" data-sb="edit" data-val="' +
          esc(a.id) +
          '"><b>' +
          esc(a.name) +
          '</b><small>' +
          esc(describe(e, k, a)) +
          '</small></button>' +
          (k === 'behaviorConditions' && groupOperators.includes(a.operator)
            ? ib('child', 'add', '添加子条件', a.id)
            : '') +
          (a.baseId ? ib('inherit', 'layers', '查看继承与覆盖', a.id) : '') +
          ib('remove', 'remove', '移除' + a.name, a.id) +
          '</div>'
      )
      .join('');
    return (
      heading(
        table[k] + ' · ' + rows.length,
        action + btn('new', k === 'behaviorInputs' ? '新建参数' : '新建' + B.labels[k], 'add', '', 'ld-primary')
      ) +
      note(help[k]) +
      channel +
      list
    );
  }
  function install(e) {
    const { actions: A } = e;
    function openConfig(key = 'behaviorConditions', id) {
      let k = table[key] ? key : 'behaviorConditions';
      if (!e.plan) k = 'library';
      const root = dialog(e.plan ? '行为设置 · ' + e.plan.name : '行为设置', '', 'sb-config'),
        content = root.querySelector('.ld-content');
      function render() {
        if (!root.open) return;
        const opts = Object.entries(table).filter(([name]) => e.plan || name === 'library');
        const sections = opts.map(([name, label]) => btn('tab', label, '', name, on(k === name))).join('');
        const body =
          k === 'behaviorBindings'
            ? e.combinationPanel()
            : ['versions', 'library'].includes(k)
              ? e.versionPanel(k)
              : listConfig(e, k);
        const prev = content.querySelector('.sb-config-main')?.scrollTop || 0;
        content.innerHTML =
          '<nav aria-label="行为设置">' +
          sections +
          '</nav><section class="sb-config-main">' +
          body +
          '</section>';
        content.querySelector('.sb-config-main').scrollTop = prev;
        content.querySelector('.is-on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      }
      const edit = (id, parent, preset) => configure(e, k, id, parent, render, preset);
      root.addEventListener('click', (ev) => {
        const b = ev.target.closest('[data-sb]');
        if (!b) return;
        const { sb: cmd, val } = b.dataset;
        if (cmd === 'tab') {
          k = val;
          render();
          content.querySelector('.sb-config-main').scrollTop = 0;
        } else if (cmd === 'new') edit('');
        else if (cmd === 'newEvent') edit('', '', { kind: 'event' });
        else if (cmd === 'preset') edit('', '', { name: val });
        else if (cmd === 'child') edit('', val);
        else if (cmd === 'edit') edit(val);
        else if (cmd === 'inherit') e.showSource(k, val, render);
        else if (cmd === 'remove') e.removeConfig(k, val, render);
        else if (cmd === 'combine') e.combine(val, render);
        else e.versionAction(cmd, val, root, render);
      });
      root.refresh = render;
      render();
      if (id) edit(id);
      return root;
    }
    Object.assign(A, {
      settings: (key) => openConfig(key),
      inputEdit: (id) => typedInput(e, B.find(e.d.behaviorInputs, id).kind, id),
      advanced: () => window.WorkspaceIO.openData(B.advanced())
    });
    Object.assign(e, {
      openConfig,
      configure: (k, id, done) => configure(e, k, id, '', done),
      typedInput: (kind) => typedInput(e, kind)
    });
  }
  Object.assign(B, {
    dynamic,
    readForm: read,
    cleanFields: clean,
    properties,
    maybe,
    choose,
    num,
    dataField,
    configLabels: table
  });
  B.modules.push(install);
})();

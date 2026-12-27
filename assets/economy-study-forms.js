'use strict';
(() => {
  const E = window.EC,
    B = E.labUI,
    U = E.experimentUI,
    { esc } = K;
  const { button, line, field, choose, check, duo, number, note, pairs, blank, optional, raw, nav } = B;
  const { fmt, section } = U;
  const types = {
    definitionId: '数值定义',
    bindingId: '胶囊属性',
    cellId: '表格单元格',
    stockId: '库存',
    pointId: '曲线控制点'
  };
  const titles = {
    value: '值',
    initial: '初值',
    capacity: '上限',
    minimum: '下限',
    price: '价格',
    amount: '纵坐标',
    at: '横坐标',
    inX: '左柄横坐标',
    inY: '左柄纵坐标',
    outX: '右柄横坐标',
    outY: '右柄纵坐标'
  };
  const opt = (rows, title) => blank(pairs(rows), title);
  const metricUnit = (ctx, k) => (ctx?.batch ? E.metricUnit({ sc: ctx.sc }, ctx.batch, k) : '');
  const axisText = (a, x) => fmt(x, 6) + (a?.unit ? (a.unit === '%' ? '' : ' ') + a.unit : '');
  const goalText = (m, g) =>
    (g.metric
      ? E.metrics[g.metric] + ' · ' + E.studyMeasures[g.measure || 'mean']
      : m.ecDefinitions.get(g.definitionId)?.name) +
    ' ' +
    E.goalDirections[g.direction] +
    (g.target != null ? ' ' + U.display(g.metric, g.target) : '') +
    (g.tolerance ? ' ± ' + U.display(g.metric, g.tolerance) : '') +
    ' · 优先级 ' +
    (g.priority ?? 1) +
    '，权重 ' +
    (g.weight ?? 1);
  function studyEditor(v, r) {
    return (
      field('name', '实验名称', r.name, 'required autofocus') +
      choose('mode', '搜索方式', E.studyModes, r.mode) +
      note(
        {
          grid: '按顺序遍历组合，达到预算就停。',
          solve: '若有次数上限，均匀选取组合。先满足约束，再按优先级与权重排序。',
          single: '先运行当前参数，再逐项变动，其余均沿用当前值。',
          sample: '每次独立抽取组合。区间可以不设步长，保留相同种子即可复现。'
        }[r.mode]
      ) +
      choose('batchId', '独立实验', opt(v.d.ecBatches, '只计算公式'), r.batchId) +
      choose('planId', '起始方案', opt(v.d.ecPlans, '沿用实验或设计初值'), r.planId) +
      number(
        'limit',
        r.mode === 'sample' ? '抽样组合数' : '最多检查多少组',
        r.limit,
        'min="1" max="100000" placeholder="最多 100,000"' + (r.mode === 'sample' ? ' required' : '')
      ) +
      (r.mode === 'sample' ? field('seed', '抽样种子', r.seed, 'placeholder="1"') : '') +
      duo(
        number('budgetTime', '计算秒数', r.budgetTime, 'min="0.001"'),
        number('budgetMB', '存储预算 MB', r.budgetMB, 'min="0.001"')
      ) +
      field(
        'constraint',
        '组合条件',
        v.sc.readable(r.constraint ?? ''),
        'data-expression="1" placeholder="留空允许全部组合"'
      ) +
      field('notes', '私人备注', r.notes)
    );
  }
  function axisEditor(v, r, kind) {
    const k = E.targets[kind],
      ids = E.targetFields[kind].filter((key) => key !== 'formula');
    const rows = v.d[k].filter((a) => kind !== 'definitionId' || E.numericTypes.has(a.type || 'number'));
    const names = rows.map((a) => {
      const table = kind === 'cellId' ? v.sc.m.ecTables.get(v.sc.m.ecRows.get(a.rowId)?.tableId) : null;
      return [a.id, (table ? table.name + ' · ' : '') + E.display(v.sc.m, k, a)];
    });
    return (
      choose('kind', '参数来源', types, kind) +
      (names.length
        ? choose('object', '要调整的参数', names, r[kind])
        : note('还没有可调整的' + types[kind] + '。')) +
      (ids.length > 1
        ? choose(
            'field',
            '调整字段',
            ids.map((k) => [k, titles[k]]),
            r.field
          )
        : '') +
      check('locked', '锁定为当前值', r.locked) +
      (r.locked
        ? note('锁定期间保留原范围。')
        : field('values', '候选值，用逗号分隔', r.values, 'placeholder="如 90, 120, 150, 180"') +
          note('也可以留空，改用下面的区间。') +
          duo(number('lower', '下限', r.lower), number('upper', '上限', r.upper)) +
          number('step', '步长', r.step, 'min="0"') +
          note('调参面板的锁定和联动同样生效。'))
    );
  }
  function goalEditor(v, r, metric) {
    const prefer = ['min', 'max'].includes(r.direction);
    const percentage = metric && E.rateMetrics.includes(r.metric);
    const defs = v.d.ecDefinitions.filter((a) => E.numericTypes.has(a.type || 'number'));
    return (
      field('name', '目标名称', r.name, 'required autofocus') +
      choose(
        'from',
        '核对内容',
        { definition: '数值或公式', metric: '推演指标' },
        metric ? 'metric' : 'definition'
      ) +
      (metric
        ? choose('metric', '指标', E.metrics, r.metric || 'profit') +
          choose('measure', '统计量', E.studyMeasures, r.measure)
        : choose('definitionId', '数值定义', pairs(defs), r.definitionId)) +
      choose('direction', '目标', E.goalDirections, r.direction || 'ge') +
      (prefer
        ? ''
        : duo(
            number('target', '目标值', r.target, 'required'),
            number('tolerance', '允许误差', r.tolerance, 'min="0" placeholder="0"')
          ) + (percentage ? note('比例按小数填写，例如 0.2 表示 20%。') : '')) +
      duo(
        number('priority', '优先级', r.priority ?? 1, 'min="1"'),
        number('weight', '权重', r.weight ?? 1, 'min="0"')
      ) +
      note('优先级从 1 开始。同级下数值越大，权重越高。')
    );
  }
  function readStudy(v, { k, r }, f) {
    const next = { ...r };
    if (k === 'ecStudies') {
      optional(next, f, 'name mode batchId planId seed notes');
      optional(next, f, 'limit budgetTime budgetMB', true);
      if (raw(f, 'constraint')) next.constraint = v.sc.bind(raw(f, 'constraint'));
      else delete next.constraint;
    } else if (k === 'ecAxes') {
      const kind = f.get('kind');
      for (const k of Object.keys(types)) delete next[k];
      next[kind] = raw(f, 'object');
      next.field = raw(f, 'field') || 'value';
      next.locked = f.has('locked');
      optional(next, f, 'values');
      optional(next, f, 'lower upper step', true);
    } else {
      optional(next, f, 'name direction metric measure definitionId');
      optional(next, f, 'priority weight target tolerance', true);
      if (['min', 'max'].includes(next.direction)) {
        delete next.target;
        delete next.tolerance;
      }
      if (f.get('from') === 'metric') delete next.definitionId;
      else {
        delete next.metric;
        delete next.measure;
      }
    }
    return next;
  }
  function editor(v, p) {
    const { r, k } = p;
    const body =
      k === 'ecStudies'
        ? studyEditor(v, r)
        : k === 'ecAxes'
          ? axisEditor(v, r, p.kind || E.axisKey(r) || 'definitionId')
          : goalEditor(v, r, p.metric ?? !!r.metric);
    return '<div data-study-fields>' + body + '</div>';
  }
  const edit = (k, r, title = '编辑') => button('study-edit', title, r?.id, 'ec-link', 'data-k="' + k + '"');
  const launch = () => button('study-run', '运行实验', '', 'ec-primary');
  const request = () => button('study-request', '新建 AI 任务');
  const sample = () => button('study-example', '回收率示例');
  const hint = (title, body, action) =>
    '<div class="ec-lab-empty"><h2>' + esc(title) + '</h2>' + note(body) + line(action) + '</div>';
  function preview(v, st) {
    const study = v.sc.m.ecStudies.get(st.id);
    const owned = (k) => v.d[k].filter((a) => a.studyId === st.id);
    if (!study) return { axes: [], goals: [] };
    const axes = owned('ecAxes'),
      goals = owned('ecGoals');
    try {
      const ctx = E.prepareStudy(v.s, study.id);
      return { study, axes, goals, ctx, boundary: E.linearBoundary(v.s, study.id) };
    } catch (e) {
      return { study, axes, goals, error: e.message };
    }
  }
  function boundText(b) {
    if (!b) return '';
    const unit = b.unit || '';
    const word = b.limit === 'minimum' ? '最低' : '最高';
    const value =
      b.value == null
        ? '当前范围没有达标值'
        : word + '可选值 ' + fmt(b.value, 6) + unit + '，结果 ' + fmt(b.result, 6);
    return (
      '<div class="ec-study-proof">' +
      B.header('公式边界') +
      '<p>' +
      esc(b.name + ' 的临界值约为 ' + fmt(b.threshold, 4) + unit + '。' + value + '。') +
      '</p>' +
      (b.before != null
        ? note(
            '相邻档位 ' +
              fmt(b.before, 6) +
              unit +
              ' 的结果为 ' +
              fmt(b.prior, 6) +
              '。仍需核对其他约束和实际入账。'
          )
        : '') +
      '</div>'
    );
  }
  function setup(v, st) {
    const { study: q, axes, goals, error, ctx, boundary } = st.setup;
    if (!q)
      return hint(
        '寻找符合目标的参数',
        '先选要调整的值和目标。可以只验公式，也可以用相同的随机条件推演多组参数。',
        sample() + edit('ecStudies', null, '新建实验') + request()
      );
    const est = ctx?.preview;
    const entry = (k, r, title, description) =>
      '<div class="ec-batch-case"><div>' +
      edit(k, r, title) +
      note(description) +
      '</div>' +
      edit(k, r) +
      '</div>';
    const a = axes
      .map((r, i) => {
        const ax = ctx?.axes[i],
          unit = ax?.unit || '';
        const range = r.values
          ? E.valueList(r.values)
              .slice(0, 15)
              .map((x) => axisText(ax, x))
              .join('、') + (ax?.size > 15 ? ' 等 ' + fmt(ax.size) + ' 项' : '')
          : [r.lower, r.upper].map((x) => axisText(ax, x)).join(' 至 ') +
            (r.step ? ' · 步长 ' + (unit === '%' ? fmt(r.step, 6) + ' 个百分点' : axisText(ax, r.step)) : '');
        const label = E.axisName(v.sc.m, r) + (r.field && r.field !== 'value' ? ' · ' + titles[r.field] : '');
        return entry(
          'ecAxes',
          r,
          label,
          (ax ? '当前 ' + axisText(ax, ax.base) + ' · ' : '') + (ax?.locked || r.locked ? '锁定' : range)
        );
      })
      .join('');
    const g = goals.map((r) => entry('ecGoals', r, r.name, goalText(v.sc.m, r))).join('');
    const title = section(
      q.name,
      edit('ecStudies', q) + button('study-copy', '复制', q.id, 'ec-link'),
      '<div class="ec-batch-math"><span>' +
        E.studyModes[q.mode] +
        '</span>' +
        (est
          ? '<span>' +
            fmt(est.runs) +
            ' 组</span>' +
            (ctx.batch
              ? '<span>× ' +
                fmt(ctx.batch.runs) +
                ' 次</span><strong>最多 ' +
                fmt(est.experiments) +
                ' 次推演</strong>'
              : '<strong>只计算公式</strong>')
          : '') +
        '</div>' +
        (est && (est.space > est.runs || (est.space === null && !est.draws))
          ? note('搜索上限仅覆盖部分组合，未找到解不能确认无解。')
          : '') +
        (q.constraint != null ? note('只计算符合条件的组合 · ' + v.sc.readable(q.constraint)) : '') +
        (q.notes ? note(q.notes) : '') +
        (error ? note(error) : line(launch() + request()) + boundText(boundary)),
      'ec-study-setup'
    );
    return (
      title +
      section(
        '遍历参数 · ' + axes.length,
        edit('ecAxes', null, '添加参数'),
        a || note('可以调整数值定义、胶囊属性、单元格、库存或曲线控制点。')
      ) +
      section(
        '调优目标 · ' + goals.length,
        edit('ecGoals', null, '添加目标'),
        g || note('先设定哪些条件必须满足，再指定希望更高或更低的指标。')
      )
    );
  }
  function setupPanel(v, st) {
    const { study: q, ctx, axes } = st.setup;
    if (!q) return { title: '参数实验', html: note('通过回收率示例核对公式和实际结算。') + line(sample()) };
    const plan = v.sc.m.ecPlans.get(ctx?.planId ?? q.planId),
      batch = v.sc.m.ecBatches.get(q.batchId);
    const summary = ctx?.preview;
    return {
      title: '实验条件',
      html:
        B.header('起始值') +
        line(
          (plan ? nav('ecPlans', plan.id, plan.name) : '当前设计') +
            (batch ? nav('ecBatches', batch.id, batch.name) : '只计算公式')
        ) +
        (summary
          ? note(
              (summary.draws ? '抽样种子 ' + (q.seed ?? '1') : '候选范围 ' + fmt(summary.space) + ' 组') +
                (batch ? ' · 最多 ' + fmt(summary.maxRounds) + ' 局' : '')
            )
          : '') +
        (q.budgetTime || q.budgetMB
          ? note(
              '预算 ' +
                [q.budgetTime && q.budgetTime + ' 秒', q.budgetMB && q.budgetMB + ' MB']
                  .filter(Boolean)
                  .join(' · ')
            )
          : '') +
        note('候选在独立方案中运行。相同样本沿用同一随机种子。') +
        line(edit('ecStudies', q, '调整条件') + edit('ecStudies', null, '新建实验')) +
        (axes.length
          ? B.header('参数来源') +
            axes
              .map((r) => line(nav(E.targets[E.axisKey(r)], r[E.axisKey(r)], E.axisName(v.sc.m, r))))
              .join('')
          : '')
    };
  }
  E.studyUI = {
    titles,
    metricUnit,
    axisText,
    goalText,
    editor,
    readStudy,
    launch,
    request,
    sample,
    hint,
    preview,
    boundText,
    setup,
    setupPanel
  };
})();

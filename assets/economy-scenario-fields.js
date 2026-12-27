'use strict';
(() => {
  const E = window.EC,
    B = E.labUI,
    F = E.forms,
    O = E.opFields,
    { esc } = K;
  const { button, line, details, choose, note, submit } = B;
  const groups = {
    ecScenarios: '推演方案',
    ecStrategies: '玩家策略',
    ecDecisions: '策略选择',
    ecInputs: '推演输入',
    ecSteps: '推演步骤',
    ecRoutes: '关卡输入',
    ecWatches: '观察与断点'
  };
  const labels = {
    targetModelId: '经济模型',
    rounds: '连续局数',
    program: '执行方式',
    timeLimit: '游戏时间上限（秒）',
    maxSteps: '最多记录步数',
    stopIf: '达到目标时停止（条件）',
    manual: '遇到人工判断时',
    requiredStockId: '检查哪处库存',
    requiredAmount: '下一局必需数量或费用',
    recoveryIds: '可能恢复的操作',
    closedSources: '已列出全部补充来源',
    carryIds: '跨局保留的变量',
    roundDefId: '写入当前局次',
    previousDefId: '写入上局收益',
    lossDefId: '写入连续亏损局数',
    routeRunId: '采用已存走查',
    routeCaseId: '按当前关卡重跑',
    caseSeed: '关卡用例种子',
    strategyId: '玩家策略',
    planId: '数值方案',
    knowledge: '可用信息',
    stockIds: '能看到的库存',
    knownIds: '已知数值',
    errorRate: '估计误差上限（0～1）',
    mistake: '次优选择概率（0～1）',
    delay: '判断耗时（秒）',
    behaviorPlanId: '关联行为方案',
    cueId: '遇到哪条规则',
    actionId: '改为执行',
    omit: '跳过这一步',
    preference: '偏好分数',
    fallback: '没有其他选择时使用',
    enabled: '启用',
    order: '顺序',
    weight: '抽取权重',
    distribution: '取值方式',
    definitionId: '数值定义',
    stockId: '库存',
    exitChance: '用作撤离概率',
    low: '下限',
    high: '上限',
    deviation: '标准差',
    samples: '已有样本',
    correlation: '关联抽样组',
    reverse: '反向取分位数',
    once: '每次实验只抽一次',
    curveId: '分位数曲线',
    command: '操作',
    placement: '执行时机',
    round: '局次（留空为每局）',
    eventIndex: '本局第几步（从 0 起）',
    moment: '本局时间（秒）',
    ruleId: '指定规则',
    variableId: '变量',
    alternativeId: '选择否时执行',
    defaultAnswer: '默认回答',
    metric: '观察内容',
    matchText: '匹配名称',
    style: '显示方式',
    compare: '比较',
    threshold: '提醒阈值',
    pause: '首次满足时暂停播放',
    maximum: '进度条上限',
    unit: '公式单位',
    formula: '观察公式',
    key: '关卡中的名称或标识',
    factor: '换算倍率',
    insteadIds: '一并停用的重复操作'
  };
  const choices = {
    knowledge: E.knowledge,
    distribution: E.distributions,
    manual: E.manualModes,
    command: E.controls,
    placement: E.moments,
    program: { model: '沿用模型流程', steps: '指定操作序列' },
    style: { number: '读数', bar: '进度条', trend: '趋势' },
    compare: { lt: '低于', le: '不高于', eq: '等于', ge: '不低于', gt: '高于', ne: '不等于' },
    defaultAnswer: { yes: '是', no: '否' }
  };
  const defaults = { knowledge: 'known', program: 'model', manual: 'ask', style: 'number', compare: 'ge' };
  const extra = {
    ecScenarios: '局次、随机种子与价格方案会随设计保存。临时选择和回放单独存档。',
    ecStrategies: '在策略选择里指定决策时机和备选操作。关联的行为方案供核对，不会额外执行一遍。',
    ecDecisions: '先看优先级，再看偏好分数。并列时按权重抽取。留空替代操作会沿用原规则。',
    ecSteps: '按序执行用于指定操作序列。其他时机在满足条件时生效。',
    ecRoutes: '只替代指定步骤。采用实际耗氧后，记得把重复的持续消耗也停用。'
  };
  const commandFields = {
    perform: 'ruleId',
    force: 'ruleId',
    give: 'stockId amount',
    take: 'stockId amount',
    set: 'stockId amount',
    wait: 'amount',
    assign: 'variableId amount',
    signal: 'signal',
    hold: 'ruleId',
    resume: 'ruleId',
    strategy: 'strategyId',
    judge: 'ruleId alternativeId manual defaultAnswer chance'
  };
  const blank = F.blank;
  const editable = (k, r) => {
    switch (k) {
      case 'ecScenarios':
        return [
          ['', 'name targetModelId planId strategyId seed rounds program'],
          [
            '停止条件与人工判断',
            'timeLimit maxSteps stopIf manual requiredStockId requiredAmount recoveryIds closedSources'
          ],
          ['跨局变量', 'carryIds roundDefId previousDefId lossDefId'],
          ['关卡来源', 'routeRunId routeCaseId caseSeed'],
          ['备注', 'notes']
        ];
      case 'ecStrategies':
        return [
          ['', 'name targetModelId knowledge'],
          ['信息范围', 'stockIds knownIds', true],
          ['判断偏差与延迟', 'errorRate mistake delay'],
          ['行为与备注', 'behaviorPlanId notes']
        ];
      case 'ecDecisions':
        return [
          ['', 'name cueId condition actionId omit'],
          ['排序与备选', 'priority preference weight fallback order enabled', true]
        ];
      case 'ecInputs':
        return [
          [
            '',
            'name definitionId stockId exitChance distribution ' +
              ({
                fixed: 'amount',
                uniform: 'low high',
                normal: 'amount deviation low high',
                triangle: 'low amount high',
                weighted: 'samples',
                empirical: 'samples',
                curve: 'curveId'
              }[r.distribution] || 'amount')
          ],
          ['抽样设置', 'rounding once streamKey correlation reverse order']
        ];
      case 'ecSteps':
        return [
          [
            '',
            'name placement ' +
              ({ before: 'cueId', after: 'cueId', at: 'moment', index: 'eventIndex' }[r.placement] || '') +
              ' command ' +
              (commandFields[r.command] || '')
          ],
          ['其他条件', 'round condition order enabled']
        ];
      case 'ecWatches':
        return [
          [
            '',
            'name metric ' +
              ({
                stock: 'stockId',
                definition: 'definitionId',
                formula: 'formula unit',
                action: 'ruleId',
                event: 'matchText',
                stage: 'matchText'
              }[r.metric] || '') +
              ' style' +
              (r.style === 'bar' ? ' maximum' : '')
          ],
          [
            '提示与断点',
            (['action', 'event', 'stage'].includes(r.metric) ? '' : 'compare threshold ') + 'condition pause',
            true
          ]
        ];
      case 'ecRoutes':
        return [
          [
            '',
            'metric ruleId ' +
              (['resource', 'item'].includes(r.metric) ? 'stockId key factor' : '') +
              (r.metric === 'duration' ? 'factor' : '') +
              ' insteadIds'
          ]
        ];
    }
  };
  function field(v, k, r, key, intervening = false, autofocus = false) {
    const base = E.schema[k].spec[key],
      row = { ...r };
    let label = labels[key] || O.labels[key] || key;
    if (key === 'amount')
      label =
        k === 'ecInputs'
          ? { normal: '均值', triangle: '最可能值' }[r.distribution] || '数值或公式'
          : r.command === 'wait'
            ? '等待时间（秒）'
            : '数量或公式';
    if (key === 'metric' && k === 'ecRoutes') label = '采用的数据';
    if (key === 'ruleId' && k === 'ecRoutes') label = '替代模型中的规则';
    if (key === 'ruleId' && r.command === 'judge') label = '选择是时执行';
    if (key === 'samples' && r.distribution === 'weighted') label = '数值和权重（如 80:3, 120:1）';
    if (key === 'condition') label = k === 'ecWatches' ? '自定义条件（优先于阈值）' : '执行条件';
    if (key === 'placement' && r.command === 'skip') row.placement = 'before';
    if (['routeCaseId', 'routeRunId', 'behaviorPlanId'].includes(key)) {
      const options =
        key === 'behaviorPlanId'
          ? v.s.behavior?.behaviorPlans
          : v.s.levelDesign?.[key === 'routeCaseId' ? 'cases' : 'runs'];
      const pairs = F.pairs(options || []);
      if (r[key] && !pairs.some((a) => a[0] === r[key])) pairs.push([r[key], '未找到 · ' + r[key]]);
      return choose(key, label, blank(pairs), r[key] || '');
    }
    if (key === 'metric' || choices[key]) {
      const names = key === 'metric' ? (k === 'ecRoutes' ? E.levelMetrics : E.measures) : choices[key];
      const pairs = Object.entries(names).filter(
        ([id]) => base.includes(id) && !(intervening && key === 'command' && id === 'skip')
      );
      const optional = !E.schema[k].required.includes(key);
      const hint =
        key === 'manual' && k === 'ecSteps'
          ? '沿用推演方案'
          : defaults[key]
            ? '默认' + names[defaults[key]]
            : '未指定';
      return choose(key, label, optional ? blank(pairs, hint) : pairs, row[key] ?? '');
    }
    if (base === 'bool')
      return choose(
        key,
        label,
        [
          ['', '默认' + (key === 'enabled' ? '启用' : '否')],
          ['true', '是'],
          ['false', '否']
        ],
        row[key] === undefined ? '' : String(row[key])
      );
    if (key === 'samples' || key === 'notes')
      return F.label(label, '<textarea name="' + key + '" rows="3">' + esc(row[key] || '') + '</textarea>');
    if (base === 'expr')
      return B.field(key, label, v.sc.readable(row[key] ?? ''), 'placeholder="数值或公式"');
    if (key === 'name')
      return B.field(
        key,
        k === 'ecSteps' && r.command === 'judge' ? '需要判断的问题' : '名称',
        row.name || '',
        autofocus ? 'required autofocus' : 'required'
      );
    const form = O.field(v, k, row, key);
    if (!labels[key]) return form;
    return form.replace(
      /^(<label[^>]*><span>|<details[^>]*><summary>)[^<]+/,
      (_, opening) => opening + esc(label)
    );
  }
  function editor(v, k, r, autofocus = false) {
    const hint =
      k === 'ecInputs' ? '数值定义、库存初值和撤离概率只选一项。概率使用 0 到 1 之间的小数。' : extra[k];
    return (
      '<div data-sim-fields>' +
      editable(k, r)
        .map(([title, keys, opened]) => {
          const list = keys.split(' ').filter(Boolean),
            html = list.map((f) => field(v, k, r, f, false, autofocus)).join('');
          return title ? details(title, html, opened || list.some((f) => r[f] !== undefined)) : html;
        })
        .join('') +
      (hint ? note(hint) : '') +
      '</div>'
    );
  }
  function intervene(v, r) {
    const list = ('command ' + (commandFields[r.command] || '')).split(' ').filter(Boolean);
    return (
      '<div data-sim-fields>' +
      list.map((f) => field(v, 'ecSteps', r, f, true)).join('') +
      B.field('name', '分支名称', r.name || '', 'placeholder="可选"') +
      note('从当前步骤之后重新推演。原分支、库存初值和设计保持不变。') +
      '</div>'
    );
  }
  function summary(sc, k, r) {
    const get = (type, id) => sc.m[type]?.get(id)?.name;
    if (k === 'ecDecisions')
      return [
        get('ecRules', r.cueId),
        r.omit ? '跳过' : get('ecRules', r.actionId) || '照常执行',
        r.fallback ? '备选' : r.condition && sc.readable(r.condition)
      ]
        .filter(Boolean)
        .join(' → ');
    if (k === 'ecSteps')
      return [r.round ? '第 ' + r.round + ' 局' : '每局', E.moments[r.placement], E.controls[r.command]].join(
        ' · '
      );
    if (k === 'ecInputs')
      return [
        E.distributions[r.distribution],
        r.exitChance ? '撤离概率' : get('ecStocks', r.stockId) || get('ecDefinitions', r.definitionId)
      ].join(' → ');
    if (k === 'ecRoutes')
      return [E.levelMetrics[r.metric], r.key, get('ecRules', r.ruleId)].filter(Boolean).join(' → ');
    if (k === 'ecWatches')
      return [
        E.measures[r.metric],
        r.condition
          ? sc.readable(r.condition)
          : r.threshold !== undefined
            ? choices.compare[r.compare || 'ge'] + ' ' + sc.readable(r.threshold)
            : '',
        r.pause ? '命中暂停' : ''
      ]
        .filter(Boolean)
        .join(' · ');
    if (k === 'ecStrategies')
      return [E.knowledge[r.knowledge || 'known'], r.notes].filter(Boolean).join(' · ');
    return [get('ecModels', r.targetModelId), r.rounds ?? 1, '局'].join(' ');
  }
  E.scenarioFields = { groups, editor, field, intervene, summary };
})();

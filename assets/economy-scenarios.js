'use strict';
(() => {
  const E = window.EC,
    { register, check } = E;
  const knowledge = { known: '已知信息', estimate: '经验估计', limited: '有限判断', all: '全知' };
  const distributions = {
    fixed: '固定值或公式',
    uniform: '均匀分布',
    normal: '正态分布',
    triangle: '三角分布',
    weighted: '离散加权',
    curve: '自定义分位数曲线',
    empirical: '已有样本'
  };
  const controls = {
    perform: '执行规则',
    force: '强制尝试',
    skip: '跳过操作',
    wait: '等待',
    signal: '触发事件',
    give: '补入库存',
    take: '扣除库存',
    set: '设置持有量',
    assign: '设置变量',
    hold: '暂停生产',
    resume: '恢复生产',
    strategy: '切换策略',
    judge: '人工判断',
    stop: '结束实验'
  };
  const moments = {
    script: '按序执行',
    before: '执行规则前',
    after: '执行规则后',
    at: '到达时间',
    index: '记录位置'
  };
  const manualModes = {
    ask: '暂停并选择',
    default: '使用默认选择',
    random: '按概率选择',
    split: '分别建立分支',
    unverified: '标为未验证'
  };
  const measures = {
    stock: '持有量',
    definition: '数值定义',
    formula: '公式',
    wallet: '钱包余额',
    income: '累计收入',
    expense: '累计支出',
    profit: '累计净收益',
    losses: '连续亏损局数',
    elapsed: '累计秒数',
    round: '局次',
    stage: '阶段',
    action: '操作',
    event: '事件'
  };
  const levels = {
    duration: '采用经过时间',
    resource: '采用资源净变化',
    item: '采用物品净变化',
    exit: '采用撤离结果'
  };
  const bounded = (r, keys, req) => {
    for (const k of keys) if (r[k] !== undefined) req(r[k] >= 0 && r[k] <= 1, '比例值须在 0 和 1 之间');
  };
  function belongs(r, m, mid, req) {
    for (const k of ['stockId', 'requiredStockId', ...(r.stockIds ? ['stockIds'] : [])])
      for (const id of [].concat(r[k] || [])) req(m.ecStocks.get(id)?.modelId === mid, '库存属于其他模型');
    for (const k of ['ruleId', 'cueId', 'actionId', 'alternativeId', 'insteadIds', 'recoveryIds'])
      for (const id of [].concat(r[k] || [])) req(m.ecRules.get(id)?.modelId === mid, '规则属于其他模型');
    if (r.strategyId) req(m.ecStrategies.get(r.strategyId)?.targetModelId === mid, '策略使用其他模型');
  }
  const scoped = (r, m, req) => belongs(r, m, m.ecScenarios.get(r.scenarioId).targetModelId, req);
  const has = (r, f, req) => {
    const key = f.split(' ').find((k) => r[k] === undefined || r[k] === '');
    req(!key, '请填写 ' + key);
  };
  register(
    'ecStrategies',
    '玩家策略',
    'name targetModelId',
    {
      name: 'text',
      targetModelId: '@ecModels',
      knowledge: Object.keys(knowledge),
      stockIds: '*ecStocks',
      knownIds: '*ecDefinitions',
      errorRate: 'number',
      mistake: 'number',
      delay: 'expr',
      behaviorPlanId: 'id',
      notes: 'text'
    },
    {
      checkRow(r, req) {
        bounded(r, ['errorRate', 'mistake'], req);
      },
      checkLinks(r, m, req) {
        belongs(r, m, r.targetModelId, req);
      }
    }
  );
  register(
    'ecDecisions',
    '策略选择',
    'strategyId name cueId',
    {
      strategyId: '@ecStrategies',
      name: 'text',
      cueId: '@ecRules',
      actionId: '@ecRules',
      omit: 'bool',
      condition: 'expr',
      priority: 'number',
      weight: 'expr',
      preference: 'expr',
      fallback: 'bool',
      order: 'number',
      enabled: 'bool'
    },
    {
      checkRow(r, req) {
        req(!r.omit || !r.actionId, '跳过时不要指定替代操作');
      },
      checkLinks(r, m, req) {
        belongs(r, m, m.ecStrategies.get(r.strategyId).targetModelId, req);
      }
    }
  );
  register(
    'ecScenarios',
    '推演方案',
    'name targetModelId',
    {
      name: 'text',
      targetModelId: '@ecModels',
      planId: '@ecPlans',
      strategyId: '@ecStrategies',
      seed: 'text',
      rounds: 'count',
      program: ['model', 'steps'],
      stopIf: 'expr',
      timeLimit: 'positive',
      maxSteps: 'count',
      manual: Object.keys(manualModes),
      requiredStockId: '@ecStocks',
      requiredAmount: 'expr',
      recoveryIds: '*ecRules',
      closedSources: 'bool',
      carryIds: '*ecDefinitions',
      roundDefId: '@ecDefinitions',
      previousDefId: '@ecDefinitions',
      lossDefId: '@ecDefinitions',
      routeRunId: 'id',
      routeCaseId: 'id',
      caseSeed: 'text',
      notes: 'text'
    },
    {
      checkRow(r, req) {
        req(!r.routeRunId || !r.routeCaseId, '走查记录与关卡用例只能选择其一');
        req((r.rounds ?? 1) > 0 && (r.rounds ?? 1) <= 100000, '连续局数应在 1 至 100000 之间');
        req((r.maxSteps ?? 1) > 0 && (r.maxSteps ?? 1) <= 100000, '计算上限应在 1 至 100000 之间');
        req(!!r.requiredStockId === (r.requiredAmount !== undefined), '必要费用须指定库存和数量');
      },
      checkLinks(r, m, req) {
        belongs(r, m, r.targetModelId, req);
        for (const id of [...(r.carryIds || []), r.roundDefId, r.previousDefId, r.lossDefId].filter(Boolean))
          req(m.ecDefinitions.get(id).role === 'variable', '跨局读取或写入的数值必须为变量');
        const ids = [r.roundDefId, r.previousDefId, r.lossDefId].filter(Boolean);
        req(new Set(ids).size === ids.length, '请分别指定局次、收益和亏损次数变量');
      }
    }
  );
  register(
    'ecInputs',
    '推演输入',
    'name scenarioId distribution',
    {
      name: 'text',
      scenarioId: '@ecScenarios',
      definitionId: '@ecDefinitions',
      stockId: '@ecStocks',
      exitChance: 'bool',
      distribution: Object.keys(distributions),
      amount: 'expr',
      low: 'expr',
      high: 'expr',
      deviation: 'expr',
      samples: 'text',
      curveId: '@ecCurves',
      streamKey: 'text',
      correlation: 'text',
      reverse: 'bool',
      once: 'bool',
      order: 'number',
      rounding: Object.keys(E.rounding)
    },
    {
      checkRow(r, req) {
        req(
          [r.definitionId, r.stockId, r.exitChance].filter(Boolean).length === 1,
          '请选择一个参数、初始库存或撤离概率'
        );
        const keys = {
          fixed: 'amount',
          uniform: 'low high',
          normal: 'amount deviation',
          triangle: 'low amount high',
          weighted: 'samples',
          curve: 'curveId',
          empirical: 'samples'
        }[r.distribution];
        has(r, keys, req);
        if (['weighted', 'empirical'].includes(r.distribution))
          try {
            parseSamples(r);
          } catch (e) {
            req(false, e.message);
          }
      },
      checkLinks(r, m, req) {
        scoped(r, m, req);
        if (r.definitionId)
          req(
            E.numericTypes.has(m.ecDefinitions.get(r.definitionId).type || 'number'),
            '随机输入需要数值类型'
          );
      }
    }
  );
  register(
    'ecSteps',
    '推演步骤',
    'scenarioId name command placement',
    {
      name: 'text',
      scenarioId: '@ecScenarios',
      command: Object.keys(controls),
      placement: Object.keys(moments),
      order: 'number',
      round: 'count',
      eventIndex: 'count',
      cueId: '@ecRules',
      moment: 'expr',
      condition: 'expr',
      ruleId: '@ecRules',
      stockId: '@ecStocks',
      amount: 'expr',
      variableId: '@ecDefinitions',
      strategyId: '@ecStrategies',
      signal: 'text',
      alternativeId: '@ecRules',
      manual: Object.keys(manualModes),
      defaultAnswer: ['yes', 'no'],
      chance: 'expr',
      enabled: 'bool'
    },
    {
      checkRow(r, req) {
        if (r.placement === 'at') has(r, 'moment', req);
        if (r.placement === 'index') has(r, 'eventIndex', req);
        if (['before', 'after'].includes(r.placement)) has(r, 'cueId', req);
        if (r.round !== undefined) req(r.round > 0, '局次从 1 开始');
        if (r.command === 'skip') req(r.placement === 'before', '跳过操作须放在对应规则之前');
        const needed = {
          perform: 'ruleId',
          force: 'ruleId',
          signal: 'signal',
          give: 'stockId amount',
          take: 'stockId amount',
          set: 'stockId amount',
          assign: 'variableId amount',
          strategy: 'strategyId',
          wait: 'amount'
        };
        if (needed[r.command]) has(r, needed[r.command], req);
        if (r.command === 'judge' && r.manual === 'default') has(r, 'defaultAnswer', req);
        if (r.command === 'judge' && r.manual === 'random') has(r, 'chance', req);
      },
      checkLinks(r, m, req) {
        scoped(r, m, req);
        if (r.variableId) req(m.ecDefinitions.get(r.variableId).role === 'variable', '只能修改变量');
        if (['hold', 'resume'].includes(r.command) && r.ruleId)
          req(m.ecRules.get(r.ruleId).kind === 'craft', '请选择生产规则');
      }
    }
  );
  register(
    'ecWatches',
    '观察项',
    'name scenarioId metric',
    {
      name: 'text',
      scenarioId: '@ecScenarios',
      metric: Object.keys(measures),
      stockId: '@ecStocks',
      definitionId: '@ecDefinitions',
      formula: 'expr',
      unit: 'text',
      ruleId: '@ecRules',
      matchText: 'text',
      style: ['number', 'bar', 'trend'],
      maximum: 'expr',
      compare: ['lt', 'le', 'eq', 'ge', 'gt', 'ne'],
      threshold: 'expr',
      condition: 'expr',
      pause: 'bool',
      enabled: 'bool'
    },
    {
      checkRow(r, req) {
        const key = {
          stock: 'stockId',
          definition: 'definitionId',
          formula: 'formula',
          action: 'ruleId',
          stage: 'matchText',
          event: 'matchText'
        }[r.metric];
        if (key) has(r, key, req);
        req(!r.compare || r.threshold !== undefined, '阈值不能为空');
      },
      checkLinks: scoped
    }
  );
  register(
    'ecRoutes',
    '关卡输入',
    'scenarioId ruleId metric',
    {
      scenarioId: '@ecScenarios',
      ruleId: '@ecRules',
      metric: Object.keys(levels),
      stockId: '@ecStocks',
      key: 'text',
      factor: 'positive',
      insteadIds: '*ecRules'
    },
    {
      checkRow(r, req) {
        if (['item', 'resource'].includes(r.metric)) has(r, 'stockId key', req);
      },
      checkLinks(r, m, req) {
        scoped(r, m, req);
        const rule = m.ecRules.get(r.ruleId);
        req(!rule.trigger || rule.trigger === 'ordered', '关卡输入须指定流程中的操作');
        if (r.metric === 'exit') req(rule.kind === 'exit', '撤离结果须指定撤离判定规则');
      },
      display: (m, r) => levels[r.metric] + ' · ' + (m.ecRules.get(r.ruleId)?.name || r.ruleId)
    }
  );
  E.extend('ecStores', { everyRounds: 'count' });
  E.extend('ecRules', { carryTimer: 'bool' });
  Object.assign(E.owners, {
    ecDecisions: 'strategyId',
    ecInputs: 'scenarioId',
    ecWatches: 'scenarioId',
    ecSteps: 'scenarioId',
    ecRoutes: 'scenarioId'
  });
  function parseSamples(r) {
    const entries = String(r.samples || '')
      .trim()
      .split(/[,，\s;；]+/);
    check(entries.length <= 100000, '每列最多 10 万个样本');
    return entries.map((part) => {
      const [n, w, ...rest] = part.split(/[:：]/);
      check(n && Number.isFinite(+n) && !rest.length, '请用逗号分隔数值');
      if (r.distribution === 'weighted')
        check(w && Number.isFinite(+w) && +w > 0, '加权样本格式为 数值:正权重');
      else check(w === undefined, '样本只填数字');
      return [+n, w ? +w : 1];
    });
  }
  E.checkDesign.push(({ economy: d }) => {
    for (const a of d.ecStores) check(a.everyRounds !== 0, '商品补货间隔至少为一局');
    for (const a of d.ecRules)
      check(!a.carryTimer || ['period', 'delay'].includes(a.trigger), '只有延时或周期规则可以延续倒计时');
    const seen = new Set();
    for (const a of d.ecInputs) {
      const key = E.token(
        a.scenarioId,
        a.exitChance ? 'exit' : a.stockId ? 'stock:' + a.stockId : 'def:' + a.definitionId
      );
      check(!seen.has(key), '同一推演方案不能重复配置同一项输入 · ' + a.name);
      seen.add(key);
    }
  });
  E.scenarioGuide = () => [
    'ecScenarios 指向 targetModelId，可复用 planId 和 strategyId。每次实验由相同初值和一个独立种子开始。rounds 只指定连续局数。跨局库存设置 lifetime 为 campaign，变量在 carryIds 中指定。已有记录用 routeRunId，当前路线重跑用 routeCaseId，二选一。ecRoutes 将每项关卡结果映射到要替代的 ruleId，其他重复规则列入 insteadIds。',
    'ecInputs 的目标在 definitionId、stockId、exitChance 中选一项，distribution 可选 ' +
      Object.keys(distributions).join('、') +
      '。显式关联用同一 correlation。加权样本写 数值:权重。ecStrategies.knowledge 可选 known、estimate、limited、all。ecDecisions 在 cueId 处选择 actionId，普通策略只能读取允许的 stockIds、knownIds。',
    'ecSteps.placement 可选 ' +
      Object.keys(moments).join('、') +
      '。操作 command 可选 ' +
      Object.keys(controls).join('、') +
      '。人工判断不可默认通过，需指定处理方式。ecWatches.metric 可选 ' +
      Object.keys(measures).join('、') +
      '。只交换设计条件，不要把推演过程、随机结果和余额写回初值。'
  ];
  Object.assign(E, {
    knowledge,
    distributions,
    controls,
    moments,
    manualModes,
    measures,
    levelMetrics: levels,
    parseSamples
  });
})();

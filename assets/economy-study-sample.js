'use strict';
(() => {
  const E = window.EC;
  E.studyMinimal = () => {
    const a = E.fleetMinimal();
    a.source = 'ec-safe-return';
    a.name = '氧气返程余量';
    a.ecDefinitions = [
      { id: 'size', name: '出航氧气容量', value: 120, unit: '点', min: 0, role: 'parameter' },
      { id: 'explore', name: '探索时长', value: 90, type: 'duration', unit: '秒' },
      { id: 'return', name: '预留返程', value: 30, type: 'duration', unit: '秒' },
      { id: 'speed', name: '每秒耗氧', value: 1.2, unit: '点/秒' },
      {
        id: 'margin',
        name: '返程结束余量',
        unit: '点',
        formula: '[def:size] - ([def:explore] + [def:return]) * [def:speed]'
      }
    ];
    Object.assign(a.ecStocks[0], { initial: '[def:size]', capacity: '[def:size]' });
    Object.assign(a.ecRules[0], {
      name: '探索',
      duration: '[def:explore]',
      inputs: [{ stockId: 'tank', amount: '[def:explore] * [def:speed]' }]
    });
    Object.assign(a.ecScenarios[0], { name: '探索后检查返程储备', rounds: 1 });
    Object.assign(a.ecBatches[0], { name: '单次试潜', runs: 1 });
    a.ecCases = [];
    a.ecWatches = [];
    a.ecStudies = [{ id: 'minimum', name: '最低安全容量', batchId: 'four', mode: 'solve' }];
    a.ecAxes = [
      { id: 'tank-size', studyId: 'minimum', definitionId: 'size', lower: 120, upper: 180, step: 1 }
    ];
    a.ecGoals = [
      {
        id: 'reserve',
        studyId: 'minimum',
        name: '至少留足返程氧气',
        definitionId: 'margin',
        direction: 'ge',
        target: 0
      },
      {
        id: 'light',
        studyId: 'minimum',
        name: '优先选择小瓶',
        definitionId: 'size',
        direction: 'min',
        priority: 2
      }
    ];
    return a;
  };
  E.searchSample = () => {
    const a = E.fleet();
    a.name = '沉船打捞 · 搜索回收率与容量';
    a.ecDefinitions.push(
      { id: 'yield', name: '本次战利品倍率', type: 'ratio', role: 'parameter', value: 1, min: 0 },
      { id: 'voyageAir', name: '全程需氧', unit: '点', value: 80, role: 'parameter', min: 0 },
      {
        id: 'saleValue',
        name: '一件遗物的回收收入',
        unit: '金币',
        formula: '[attr:relicPrice] * [def:oneRelic] * [def:yield] * [def:rate]'
      },
      {
        id: 'unitProfit',
        name: '成功打捞一件的净收益',
        unit: '金币',
        formula: '[def:saleValue] - [def:cost]'
      }
    );
    const modelId = 'pricing';
    a.ecModels.push({
      id: modelId,
      name: '单件回收试算',
      walletId: 'account',
      seed: 'pricing',
      accounting: 'cash'
    });
    a.ecStocks.push(
      { id: 'account', modelId, name: '试算钱包', resourceId: 'coins', initial: 500 },
      {
        id: 'reserveAir',
        modelId,
        name: '出航氧气',
        resourceId: 'air',
        initial: '[attr:tankCapacity]',
        capacity: '[attr:tankCapacity]'
      }
    );
    a.ecRules.push(
      {
        id: 'supply',
        name: '支付出航费',
        modelId,
        order: 1,
        kind: 'consume',
        inputs: [{ stockId: 'account', amount: '[def:cost]' }],
        onFailure: 'stop'
      },
      {
        id: 'liquidate',
        name: '返航出售一件遗物',
        modelId,
        order: 2,
        kind: 'produce',
        condition: '[stock:reserveAir] >= [def:voyageAir]',
        outputs: [{ stockId: 'account', amount: '[def:saleValue]' }]
      },
      {
        id: 'trackAir',
        name: '结算全程耗氧',
        modelId,
        order: 3,
        kind: 'consume',
        inputs: [{ stockId: 'reserveAir', amount: 'min([stock:reserveAir], [def:voyageAir])' }]
      }
    );
    for (const [i, id] of ['account', 'reserveAir', 'supply', 'liquidate', 'trackAir'].entries())
      a.ecNodes.push({
        id: 'where-' + id,
        modelId,
        [i < 2 ? 'stockId' : 'ruleId']: id,
        x: i < 2 ? 320 : 20 + 300 * (i - 2),
        y: i < 2 ? 20 + i * 370 : 206
      });
    a.ecScenarios.push(
      { id: 'guaranteed', name: '固定需氧，成功返航', targetModelId: modelId, rounds: 1, seed: 'pricing' },
      { id: 'tide', name: '不同海况下的单件回收', targetModelId: modelId, rounds: 1, seed: 'tide-30' }
    );
    a.ecInputs.push({
      id: 'airFluctuation',
      name: '海况影响全程需氧',
      scenarioId: 'tide',
      definitionId: 'voyageAir',
      distribution: 'uniform',
      low: 60,
      high: 170,
      rounding: 'ceil',
      streamKey: 'tide'
    });
    a.ecBatches.push(
      {
        id: 'oneTrip',
        name: '核对困难方案单件回收',
        scenarioId: 'guaranteed',
        planId: 'hard',
        runs: 1,
        stockId: 'reserveAir'
      },
      {
        id: 'roughSea',
        name: '同一组海况下出航百次',
        scenarioId: 'tide',
        planId: 'hard',
        runs: 100,
        stockId: 'reserveAir'
      }
    );
    a.ecCases.push({
      id: 'achieve150',
      name: '一次净收益至少 150 金币',
      batchId: 'oneTrip',
      kind: 'fixed',
      metric: 'profit',
      compare: 'ge',
      target: 150
    });
    a.ecStudies.push(
      {
        id: 'recovery',
        name: '困难方案的最低回收率',
        batchId: 'oneTrip',
        planId: 'hard',
        mode: 'solve',
        notes: '一次出售一件遗物。以实际入账核对公式结果。'
      },
      {
        id: 'combinations',
        name: '容量、战利品倍率与出航费',
        mode: 'grid',
        batchId: 'roughSea',
        planId: 'hard'
      }
    );
    a.ecAxes.push(
      { id: 'priceAxis', studyId: 'recovery', definitionId: 'rate', lower: 75, upper: 90, step: 1 },
      { id: 'airAxis', studyId: 'combinations', bindingId: 'tankCapacity', values: '90, 120, 150, 180' },
      { id: 'lootAxis', studyId: 'combinations', definitionId: 'yield', values: '0.8, 1, 1.2' },
      { id: 'feeAxis', studyId: 'combinations', definitionId: 'cost', lower: 50, upper: 150, step: 50 }
    );
    a.ecGoals.push(
      {
        id: 'targetNet',
        studyId: 'recovery',
        name: '单件净收益至少 150 金币',
        definitionId: 'unitProfit',
        direction: 'ge',
        target: 150
      },
      {
        id: 'targetCash',
        studyId: 'recovery',
        name: '实际入账至少赚 150 金币',
        metric: 'profit',
        direction: 'ge',
        target: 150
      },
      {
        id: 'lowest',
        studyId: 'recovery',
        name: '最低可行回收率',
        definitionId: 'rate',
        direction: 'min',
        priority: 2
      },
      {
        id: 'positive',
        studyId: 'combinations',
        name: '平均净收益至少 100 金币',
        metric: 'profit',
        direction: 'ge',
        target: 100
      },
      {
        id: 'avoidLoss',
        studyId: 'combinations',
        name: '亏损概率不超过 20%',
        metric: 'negative',
        direction: 'le',
        target: 0.2,
        weight: 2
      },
      {
        id: 'smaller',
        studyId: 'combinations',
        name: '减少剩余氧气',
        metric: 'balance',
        direction: 'min',
        priority: 2
      }
    );
    return a;
  };
  E.searchDelta = () => ({
    type: 'kapsule-workspace',
    version: 1,
    workspace: 'economy',
    source: 'kapsule-economy-wreck',
    mode: 'delta',
    ecAxes: [{ id: 'priceAxis', upper: 95 }],
    ecGoals: [
      { id: 'targetNet', target: 160, name: '单件净收益至少 160 金币' },
      { id: 'targetCash', target: 160, name: '实际入账至少赚 160 金币' }
    ]
  });
})();

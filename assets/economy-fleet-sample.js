'use strict';
(() => {
  const E = window.EC;
  E.fleetMinimal = () => {
    const a = E.voyageMinimal();
    a.ecBatches = [
      {
        id: 'four',
        name: '独立准备四次',
        scenarioId: 'reserve',
        stockId: 'tank',
        accountIds: ['tank'],
        runs: 4
      }
    ];
    a.ecCases = [
      {
        id: 'check',
        name: '第三局仍有 20 点氧气',
        batchId: 'four',
        kind: 'fixed',
        metric: 'balance',
        compare: 'eq',
        target: 20
      }
    ];
    return a;
  };
  E.fleetDelta = () => ({
    type: 'kapsule-workspace',
    version: 1,
    workspace: 'economy',
    source: 'kapsule-economy-wreck',
    mode: 'delta',
    ecBatches: [{ id: 'fleet', runs: 2000 }],
    ecCases: [{ id: 'lossTarget', required: 2000, error: 0.02 }]
  });
  E.fleet = () => {
    const a = E.voyage();
    a.name = '沉船打捞 · 经营风险';
    a.ecBatches.push({
      id: 'fleet',
      name: '激进打捞的经营风险',
      scenarioId: 'voyage',
      strategyId: 'bold',
      rounds: 30,
      runs: 1000,
      stockId: 'tank',
      accountIds: ['wallet'],
      lowStock: 55,
      swingLimit: 500,
      store: 'typical',
      notes: '钱包不足时先核对恢复途径。撤离前留意返程氧气。'
    });
    a.ecCases.push(
      {
        id: 'balanceOne',
        batchId: 'fleet',
        name: '首个样本经营 30 局后余额为 5340',
        kind: 'seeded',
        seed: 'wreck-17',
        sample: 1,
        metric: 'wallet',
        compare: 'eq',
        target: 5340
      },
      {
        id: 'lossTarget',
        batchId: 'fleet',
        name: '三十局内经营中止率至多一成',
        kind: 'statistical',
        metric: 'interrupted',
        compare: 'le',
        target: 0.1,
        required: 1000,
        confidence: '95',
        error: 0.03
      }
    );
    const modelId = 'testCosts';
    a.ecModels.push({ id: modelId, name: '对照 · 只支出补给', walletId: 'testWallet' });
    a.ecStocks.push({
      id: 'testWallet',
      name: '对照钱包',
      modelId,
      resourceId: 'coins',
      initial: 3000,
      lifetime: 'campaign'
    });
    a.ecRules.push({
      id: 'onlyPay',
      name: '出航补给',
      modelId,
      kind: 'consume',
      inputs: [{ stockId: 'testWallet', amount: 100 }]
    });
    a.ecScenarios.push({
      id: 'noSource',
      name: '封闭补给来源',
      targetModelId: modelId,
      seed: 'no-return',
      rounds: 30,
      requiredStockId: 'testWallet',
      requiredAmount: 100,
      closedSources: true
    });
    a.ecInputs.push({
      id: 'startingFunds',
      name: '起始资金',
      scenarioId: 'noSource',
      stockId: 'testWallet',
      once: true,
      distribution: 'weighted',
      samples: '2500:1,3500:1'
    });
    a.ecBatches.push({
      id: 'testSource',
      name: '封闭来源的资金耗尽率',
      scenarioId: 'noSource',
      runs: 1000,
      store: 'summary',
      stockId: 'testWallet'
    });
    a.ecCases.push({
      id: 'half',
      batchId: 'testSource',
      name: '一半初始资金只能支持 25 局',
      kind: 'statistical',
      metric: 'risk',
      compare: 'eq',
      target: 0.5,
      tolerance: 0.075,
      required: 1000,
      error: 0.04
    });
    const recycle = 'recycleLab';
    a.ecModels.push({ id: recycle, name: '反例 · 循环回收' });
    for (const [i, id, resourceId, name, initial] of [
      [0, 'ore', 'scrap', '回收废钢', 1],
      [1, 'refined', 'part', '回收零件', 0]
    ]) {
      a.ecStocks.push({ id, name, modelId: recycle, resourceId, initial, storage: 'count' });
      a.ecNodes.push({ id: 'show-' + id, modelId: recycle, stockId: id, x: 12 + 480 * i, y: 115 });
    }
    for (const [i, id, name, from, to, amount] of [
      [0, 'forgeAgain', '压制零件', 'ore', 'refined', 1],
      [1, 'salvageAgain', '分解出两件废钢', 'refined', 'ore', 2]
    ]) {
      a.ecRules.push({
        id,
        name,
        modelId: recycle,
        kind: 'convert',
        trigger: 'manual',
        inputs: [{ stockId: from, amount: 1 }],
        outputs: [{ stockId: to, amount }]
      });
      a.ecNodes.push({ id: 'show-' + id, modelId: recycle, ruleId: id, x: 252, y: 20 + i * 190 });
    }
    a.ecScenarios.push({
      id: 'abuse',
      name: '检查分解与压制',
      targetModelId: recycle,
      program: 'steps',
      rounds: 1
    });
    for (const [i, ruleId] of ['forgeAgain', 'salvageAgain', 'forgeAgain', 'salvageAgain'].entries())
      a.ecSteps.push({
        id: 'do' + i,
        scenarioId: 'abuse',
        name: i % 2 ? '分解' : '压制',
        command: 'perform',
        placement: 'script',
        ruleId,
        order: i
      });
    a.ecBatches.push({
      id: 'loopDemo',
      scenarioId: 'abuse',
      name: '回收增产反例',
      runs: 1,
      stockId: 'ore',
      accountIds: ['ore']
    });
    a.ecCases.push({
      id: 'noProfit',
      name: '分解后废钢不能凭空增加',
      batchId: 'loopDemo',
      kind: 'fixed',
      metric: 'balance',
      compare: 'le',
      target: 1
    });
    return a;
  };
})();

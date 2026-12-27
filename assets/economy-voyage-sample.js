'use strict';
(() => {
  const E = window.EC;
  E.voyageMinimal = () => {
    const a = E.minimal();
    a.source = 'ec-oxygen-reserve';
    Object.assign(a.ecStocks[0], { lifetime: 'campaign' });
    Object.assign(a.ecRules[0], {
      name: '探索 10 秒',
      duration: 10,
      inputs: [{ stockId: 'tank', amount: 20 }]
    });
    a.ecScenarios = [
      { id: 'reserve', name: '三段连续探索', targetModelId: 'dive', seed: 'oxygen', rounds: 3 }
    ];
    a.ecWatches = [
      {
        id: 'remaining',
        scenarioId: 'reserve',
        name: '剩余氧气',
        metric: 'stock',
        stockId: 'tank',
        style: 'trend',
        compare: 'le',
        threshold: 40,
        pause: true
      }
    ];
    return a;
  };
  E.voyageDelta = () => ({
    type: 'kapsule-workspace',
    version: 1,
    workspace: 'economy',
    source: 'kapsule-economy-wreck',
    mode: 'delta',
    ecScenarios: [{ id: 'voyage', rounds: 8 }],
    ecInputs: [{ id: 'reserveInput', low: 40, high: 58 }],
    ecWatches: [{ id: 'airGauge', threshold: 45 }],
    ecSteps: [
      {
        id: 'assistance',
        name: '首局给返程留 20 点氧气',
        scenarioId: 'voyage',
        placement: 'before',
        round: 1,
        cueId: 'exit',
        command: 'give',
        stockId: 'tank',
        amount: 20
      }
    ]
  });
  E.voyage = () => {
    const a = E.workshop(),
      targetModelId = 'wreck',
      scenarioId = 'voyage',
      modelId = targetModelId;
    a.name = '沉船打捞 · 连续经营';
    const stock = (id) => a.ecStocks.find((q) => q.id === id);
    const variable = (id, name, unit, value) => ({ id, name, unit, value, role: 'variable' });
    a.ecDefinitions.find((q) => q.id === 'qty').role = 'variable';
    a.ecDefinitions.push(
      { id: 'oneRelic', name: '单件打捞', unit: '件', value: 1, role: 'parameter' },
      { id: 'returnNeed', name: '返程需氧', unit: '点', value: 52, role: 'parameter' },
      { id: 'extraTime', name: '再探索时长', unit: '秒', value: 30, role: 'parameter' },
      variable('turn', '当前局次', '', 1),
      variable('previous', '上局收益', '金币', 0),
      variable('losses', '连续亏损局数', '', 0)
    );
    Object.assign(stock('fund'), { initial: 100000 });
    Object.assign(stock('plates'), { initial: 100 });
    a.ecBins[0].slots = 14;
    const rule = (id, name, kind, order, extra = {}) => ({ id, name, modelId, kind, order, ...extra });
    a.ecRules.push(
      rule('pickRoute', '决定是否继续探索', 'checkpoint', 3.25),
      rule('shallow', '返回甲板，带回一件', 'assign', 16, {
        trigger: 'manual',
        variableId: 'qty',
        amount: 1
      }),
      rule('deep', '深入舱底，寻找第二件', 'assign', 17, { trigger: 'manual', variableId: 'qty', amount: 2 }),
      rule('extraDive', '在舱底继续探索', 'consume', 3.5, {
        duration: '[def:extraTime]',
        condition: '[def:qty] > [def:oneRelic]',
        inputs: [{ stockId: 'tank', amount: '[def:extraTime] * [def:speed]' }],
        shortage: 'drain',
        onFailure: 'fail'
      })
    );
    a.ecRules.find((r) => r.id === 'exit').condition = '[stock:tank] >= [def:returnNeed]';
    a.ecOffers.find((r) => r.id === 'relic').quantity = '[def:oneRelic]';
    a.ecRules.find((r) => r.id === 'sell').times = '[stock:bag] / [def:oneRelic]';
    for (const [i, id] of ['pickRoute', 'extraDive', 'shallow', 'deep'].entries())
      a.ecNodes.push({
        id: 'node-' + id,
        ruleId: id,
        modelId,
        x: 1040 + (i % 2) * 242,
        y: 265 + Math.floor(i / 2) * 175,
        zoneId: 'diveZone'
      });
    for (const [id, name, margin] of [
      ['steady', '保守', 1.3],
      ['balanced', '均衡', 1.08],
      ['bold', '激进', 0.83]
    ]) {
      a.ecStrategies.push({
        id,
        name,
        targetModelId,
        knowledge: 'known',
        stockIds: ['tank'],
        knownIds: ['returnNeed', 'extraTime', 'speed'],
        notes: '再次探索后，预计剩余氧气至少能覆盖返程需求的 ' + margin + ' 倍。'
      });
      a.ecDecisions.push(
        {
          id: id + 'Deep',
          name: '余氧足够时再找一件',
          strategyId: id,
          cueId: 'pickRoute',
          actionId: 'deep',
          priority: 10,
          condition: '[stock:tank] - [def:extraTime] * [def:speed] >= [def:returnNeed] * ' + margin
        },
        {
          id: id + 'Return',
          name: '留足返程氧气',
          strategyId: id,
          cueId: 'pickRoute',
          actionId: 'shallow',
          fallback: true
        }
      );
    }
    a.ecScenarios.push({
      id: scenarioId,
      name: '六局沉船经营',
      targetModelId,
      strategyId: 'balanced',
      seed: 'wreck-17',
      rounds: 6,
      requiredStockId: 'wallet',
      requiredAmount: '[def:cost]',
      roundDefId: 'turn',
      previousDefId: 'previous',
      lossDefId: 'losses'
    });
    a.ecInputs.push(
      {
        id: 'reserveInput',
        name: '海流带来的返程需氧',
        scenarioId,
        distribution: 'uniform',
        definitionId: 'returnNeed',
        low: 43,
        high: 64,
        rounding: 'ceil',
        streamKey: 'current'
      },
      {
        id: 'evacChance',
        name: '返程航道畅通率',
        scenarioId,
        distribution: 'fixed',
        exitChance: true,
        amount: 0.94
      }
    );
    a.ecWatches.push(
      {
        id: 'airGauge',
        name: '随身氧气',
        scenarioId,
        metric: 'stock',
        stockId: 'tank',
        style: 'bar',
        maximum: '[attr:tankCapacity]',
        compare: 'lt',
        threshold: '[def:returnNeed]'
      },
      { id: 'cashTrend', name: '钱包余额', scenarioId, metric: 'wallet', style: 'trend' },
      {
        id: 'risk',
        name: '连续亏损局数',
        scenarioId,
        metric: 'losses',
        style: 'number',
        compare: 'ge',
        threshold: 2,
        pause: true
      },
      { id: 'returnGauge', name: '返程需氧', scenarioId, metric: 'definition', definitionId: 'returnNeed' }
    );
    return a;
  };
})();

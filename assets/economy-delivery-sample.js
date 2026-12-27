'use strict';
(() => {
  const E = window.EC;
  function rounding(a) {
    a.ecDefinitions.push(
      {
        id: 'smallPrice',
        name: '普通遗物标价',
        type: 'number',
        role: 'parameter',
        unit: '金币/件',
        value: 11
      },
      {
        id: 'batchSize',
        name: '本次出售件数',
        type: 'integer',
        role: 'parameter',
        unit: '件',
        value: 3,
        min: 1
      }
    );
    const picks = [];
    for (const [roundAt, name] of [
      ['unit', '三件遗物 · 逐件取整'],
      ['deal', '三件遗物 · 整笔取整']
    ]) {
      const modelId = 'receipt-' + roundAt,
        walletId = 'cash-' + roundAt,
        relic = 'crate-' + roundAt;
      a.ecModels.push({ id: modelId, name, walletId, accounting: 'cash' });
      a.ecStocks.push(
        { id: walletId, modelId, name: '本次入账', resourceId: 'coins', initial: 0 },
        {
          id: relic,
          modelId,
          name: '普通遗物',
          resourceId: 'loot',
          initial: '[def:batchSize]',
          storage: 'count'
        }
      );
      const ruleId = 'recycle-' + roundAt;
      a.ecRules.push({
        id: ruleId,
        modelId,
        kind: 'trade',
        name: '回收普通遗物',
        order: 1,
        roundAt,
        rounding: 'floor',
        digits: 0,
        inputs: [{ stockId: relic, amount: '[def:batchSize]' }],
        outputs: [{ stockId: walletId, amount: '[def:smallPrice] * [def:rate] * [def:batchSize]' }]
      });
      a.ecNodes.push(
        { id: 'stock-' + roundAt, modelId, stockId: relic, x: 40, y: 80 },
        { id: 'rule-' + roundAt, modelId, ruleId, x: 325, y: 80 },
        { id: 'wallet-' + roundAt, modelId, stockId: walletId, x: 610, y: 80 }
      );
      picks.push({ kind: 'ecModels', id: modelId });
    }
    a.ecDeliveries = [
      {
        ...E.deliveryDefaults(),
        id: 'rounding',
        name: '三件遗物的回收结算',
        format: 'engine',
        scope: 'selection',
        picks,
        engine: 'Godot'
      }
    ];
    return a;
  }
  function deliveryMinimal() {
    return rounding({
      ...E.empty(),
      type: 'kapsule-workspace',
      workspace: 'economy',
      version: 1,
      source: 'ec-settlement',
      name: '核对遗物入账',
      items: [
        { id: 'gold', title: '金币' },
        { id: 'relic', title: '打捞遗物' }
      ],
      ecResources: [
        { id: 'coins', capsuleId: 'gold', unit: '金币', integer: true },
        { id: 'loot', capsuleId: 'relic', unit: '件', integer: true }
      ],
      ecDefinitions: [
        {
          id: 'rate',
          name: '回收率',
          unit: '%',
          role: 'parameter',
          type: 'percent',
          value: 85,
          min: 0,
          max: 100
        }
      ]
    });
  }
  function deliverySample() {
    const a = rounding(E.searchSample());
    a.name = '沉船打捞 · 数值交付与回收结算';
    a.ecDeliveries.push({
      ...E.deliveryDefaults(),
      id: 'balance-sheet',
      name: '沉船打捞平衡报告',
      format: 'html',
      batchIdForReport: a.ecBatches[0].id
    });
    return a;
  }
  const deliveryDelta = () => ({
    type: 'kapsule-workspace',
    workspace: 'economy',
    mode: 'delta',
    version: 1,
    source: E.searchSample().source,
    ecDeliveries: [{ id: 'rounding', format: 'md', segments: 80 }]
  });
  Object.assign(E, { deliveryMinimal, deliverySample, deliveryDelta });
})();

'use strict';
(() => {
  const E = window.EC;
  const base = () => ({ type: 'kapsule-workspace', version: 1, workspace: 'economy' });
  E.minimal = () => ({
    ...base(),
    source: 'ec-empty-tank',
    items: [{ id: 'oxygen', title: '氧气' }],
    ecModels: [{ id: 'dive', name: '潜水' }],
    ecResources: [{ id: 'air', capsuleId: 'oxygen', unit: '点' }],
    ecStocks: [
      { id: 'tank', modelId: 'dive', resourceId: 'air', name: '随身氧气瓶', initial: 80, capacity: 120 }
    ],
    ecRules: [
      {
        id: 'consume',
        modelId: 'dive',
        name: '潜水耗氧',
        kind: 'consume',
        inputs: [{ stockId: 'tank', amount: 35 }]
      }
    ]
  });
  E.deltaSample = () => ({
    ...base(),
    source: 'kapsule-economy-wreck',
    mode: 'delta',
    ecDefinitions: [
      { id: 'cost', value: 110 },
      { id: 'rate', value: 84 }
    ]
  });
  E.ship = () => {
    const modelId = 'wreck';
    const leg = (stockId, amount) => ({ stockId, amount });
    const stock = (id, name, resourceId, initial, extra = {}) => ({
      id,
      name,
      modelId,
      resourceId,
      initial,
      ...extra
    });
    const rule = (id, name, kind, order, extra) => ({ id, name, kind, order, modelId, ...extra });
    const def = (id, name, unit, value, extra = {}) => ({
      id,
      name,
      unit,
      role: 'parameter',
      type: 'number',
      value,
      min: 0,
      ...extra
    });
    const rows = [
      ['base', 'fill', 'tank', 'dive'],
      [null, 'find', 'bag', 'sell'],
      [null, 'buy', 'wallet', 'exit']
    ];
    const stocks = [
      stock('base', '基地储气罐', 'air', 500, { capacity: 600 }),
      stock('tank', '随身氧气瓶', 'air', 80, { ownerId: 'bottle', capacity: '[attr:tankCapacity]' }),
      stock('wallet', '玩家钱包', 'coins', 500),
      stock('bag', '打捞背包', 'loot', 0, { capacity: 10, price: '[attr:relicPrice]' })
    ];
    return {
      ...base(),
      source: 'kapsule-economy-wreck',
      name: '沉船打捞',
      ...E.empty(),
      items: [
        { id: 'oxygen', title: '氧气' },
        { id: 'gold', title: '金币' },
        { id: 'bottle', title: '标准氧气瓶', attrs: [{ key: '最大容量', value: '120', type: 'number' }] },
        { id: 'relic', title: '打捞遗物', attrs: [{ key: '基础价值', value: '300', type: 'number' }] }
      ],
      ecModels: [{ id: modelId, name: '沉船打捞', walletId: 'wallet', outcome: 'success' }],
      ecResources: [
        { id: 'air', capsuleId: 'oxygen', unit: '点' },
        { id: 'coins', capsuleId: 'gold', unit: '金币', integer: true },
        { id: 'loot', capsuleId: 'relic', unit: '件', integer: true }
      ],
      ecDefinitions: [
        def('cost', '补给费用', '金币', 100, { type: 'integer' }),
        def('fillQty', '补氧量', '点', 40),
        def('time', '潜水时间', '秒', 35, { type: 'duration' }),
        def('speed', '基础耗氧', '点/秒', 1),
        def('rate', '回收率', '%', 85, { type: 'percent', max: 100 }),
        def('qty', '打捞数量', '件', 1, { type: 'integer' }),
        def('capacity', '最大氧气容量', '点', 120, { role: 'attribute' }),
        def('price', '遗物单价', '金币/件', 300, { role: 'attribute' }),
        { id: 'need', role: 'result', name: '耗氧需求', unit: '点', formula: '[def:time] * [def:speed]' },
        { id: 'estimate', role: 'result', name: '背包估值', unit: '金币' },
        {
          id: 'payout',
          role: 'result',
          name: '可售收入',
          unit: '金币',
          formula: '[def:estimate] * [def:rate]'
        }
      ],
      ecOverrides: [
        { id: 'bagValue', modelId, definitionId: 'estimate', formula: '[stock:bag] * [attr:relicPrice]' }
      ],
      ecBindings: [
        { id: 'tankCapacity', definitionId: 'capacity', capsuleId: 'bottle', key: '最大容量' },
        { id: 'relicPrice', definitionId: 'price', capsuleId: 'relic', key: '基础价值' }
      ],
      ecStocks: stocks,
      ecRules: [
        rule('buy', '购买补给', 'consume', 1, {
          inputs: [leg('wallet', '[def:cost]')],
          external: '补给站',
          onFailure: 'stop',
          event: 'purchase'
        }),
        rule('fill', '出发补氧', 'transfer', 2, {
          inputs: [leg('base', '[def:fillQty]')],
          outputs: [leg('tank', '[def:fillQty]')]
        }),
        rule('dive', '潜水耗氧', 'consume', 3, {
          inputs: [leg('tank', '[def:need]')],
          duration: '[def:time]',
          shortage: 'drain',
          onFailure: 'fail'
        }),
        rule('find', '打捞遗物', 'produce', 4, { outputs: [leg('bag', '[def:qty]')], external: '沉船货舱' }),
        rule('exit', '撤离判定', 'exit', 5, { lossIds: ['bag'] }),
        rule('sell', '出售遗物', 'trade', 6, {
          inputs: [leg('bag', '[stock:bag]')],
          outputs: [leg('wallet', '[def:payout]')],
          when: 'success',
          rounding: 'floor',
          event: 'sale'
        })
      ],
      ecNodes: rows.flatMap((ids, y) =>
        ids
          .map((id, x) => ({
            id: 'node-' + id,
            modelId,
            [stocks.some((s) => s.id === id) ? 'stockId' : 'ruleId']: id,
            x: 32 + 248 * x,
            y: 36 + 172 * y
          }))
          .filter((n) => n.stockId || n.ruleId)
      )
    };
  };
})();

'use strict';
(() => {
  const E = window.EC;
  E.workshopMinimal = () => ({
    ...E.minimal(),
    source: 'ec-oxygen-refill',
    ecRules: [{ id: 'fill', modelId: 'dive', name: '充入 40 点', kind: 'reward', dropId: 'refill' }],
    ecDrops: [{ id: 'refill', name: '氧气补给' }],
    ecRewards: [
      { id: 'air', dropId: 'refill', resourceId: 'air', name: '免费补给', draw: 'fixed', amount: 40 }
    ]
  });
  E.workshopDelta = () => ({
    type: 'kapsule-workspace',
    version: 1,
    workspace: 'economy',
    source: 'kapsule-economy-wreck',
    mode: 'delta',
    ecBins: [{ id: 'pack', slots: 10 }],
    ecRecipes: [{ id: 'recycle', duration: 12 }],
    ecPrices: [{ id: 'relicCash', fixedFee: 5 }],
    ecRewards: [{ id: 'scrapRoll', amount: 4 }],
    ecDefinitions: [{ id: 'maintenance', value: 25 }]
  });
  E.workshop = () => {
    const a = E.labSample(),
      modelId = 'wreck';
    const stock = (id, name, resourceId, initial, extra = {}) => ({
      id,
      name,
      resourceId,
      modelId,
      initial,
      ...extra
    });
    const rule = (id, name, kind, order, extra = {}) => ({ id, name, kind, order, modelId, ...extra });
    const channel = (ruleId, stream, resourceId, stockId) => ({
      id: ruleId + '-' + stream + '-' + resourceId,
      modelId,
      ruleId,
      stream,
      resourceId,
      stockId
    });
    const part = (recipeId, side, resourceId, amount) => ({
      id: recipeId + '-' + side + '-' + resourceId,
      recipeId,
      side,
      resourceId,
      amount
    });
    a.name = '沉船打捞 · 回收与维修';
    a.ecDefinitions.find((row) => row.id === 'estimate').value = 0;
    Object.assign(a.ecModels[0], { name: '打捞与再出发', seed: 'salvage', accounting: 'cash' });
    a.ecModels.push({ id: 'service', name: '维修台', walletId: 'serviceWallet' });
    for (const [key, name, extra] of [
      ['scrap', '废金属', { storage: 'stack', stackLimit: 5, weight: 1, volume: 0.5 }],
      ['part', '机械零件', { storage: 'lot' }],
      ['titanium', '钛合金', {}],
      ['tool', '高级工作台', {}],
      ['rare', '稀有遗物', { storage: 'individual', weight: 3, spaces: 4 }],
      ['map', '藏宝图', {}],
      ['kit', '维修包', {}]
    ]) {
      a.items.push({ id: key, title: name });
      a.ecResources.push({ id: key, capsuleId: key, unit: '件', integer: true, ...extra });
    }
    a.ecResources.push({
      id: 'tanks',
      capsuleId: 'bottle',
      unit: '件',
      integer: true,
      storage: 'individual'
    });
    Object.assign(
      a.ecResources.find((q) => q.id === 'loot'),
      { storage: 'lot', weight: 2, volume: 1, spaces: 2 }
    );
    Object.assign(a.ecStocks[2], { lifetime: 'campaign' });
    Object.assign(a.ecStocks[3], { binId: 'pack', lifetime: 'round', priceAt: 'receive' });
    a.ecStocks.push(
      stock('spareAir', '备用瓶存氧', 'air', 60, { capacity: 60 }),
      stock('gear', '潜水装备', 'tanks', 2, { lifetime: 'campaign' }),
      stock('metal', '背包废金属', 'scrap', 0, { binId: 'pack' }),
      stock('museum', '背包珍藏', 'rare', 0, { binId: 'pack', price: 600 }),
      stock('charts', '背包藏宝图', 'map', 0, { binId: 'pack' }),
      stock('vault', '基地仓库', 'rare', 0, { price: 600, lifetime: 'campaign' }),
      stock('plates', '仓库钛合金', 'titanium', 4, { lifetime: 'campaign' }),
      stock('parts', '仓库零件', 'part', 1, { lifetime: 'campaign' }),
      stock('bench', '基地设备', 'tool', 1, { lifetime: 'campaign' }),
      stock('kits', '随身维修包', 'kit', 0, { lifetime: 'campaign' }),
      stock('fund', '商人钱箱', 'coins', 2000, { lifetime: 'campaign' }),
      stock('serviceWallet', '维修付款', 'coins', 500, { modelId: 'service' })
    );
    a.ecBins = [
      {
        id: 'pack',
        modelId,
        name: '打捞背包',
        slots: 12,
        maxWeight: 30,
        maxVolume: 24,
        softWeight: 20,
        slowId: 'swim',
        softFactor: 0.8,
        allowed: ['scrap', 'loot', 'rare', 'map']
      }
    ];
    a.ecLots = [
      { id: 'tank1', modelId, stockId: 'gear', name: '主瓶', quantity: 1, durability: 90, insideId: 'tank' },
      {
        id: 'tank2',
        modelId,
        stockId: 'gear',
        name: '备用瓶',
        quantity: 1,
        durability: 60,
        insideId: 'spareAir'
      },
      {
        id: 'used',
        modelId,
        stockId: 'parts',
        name: '购入零件',
        quantity: 1,
        originName: '港口',
        quality: '普通',
        paid: 30
      }
    ];
    a.ecDefinitions.push(
      { id: 'swim', name: '游速', role: 'variable', type: 'number', unit: '米/秒', value: 2 },
      { id: 'maintenance', name: '维修预算', role: 'parameter', type: 'integer', unit: '金币', value: 20 },
      { id: 'charge', name: '本次维修费用', role: 'parameter', type: 'integer', unit: '金币', value: 20 }
    );
    a.ecRecipes = [
      {
        id: 'recycle',
        name: '回收废金属',
        process: 'break',
        queueName: '工位一',
        duration: 20,
        payment: 'reserve',
        cancelRefund: 1,
        failureRefund: 1
      },
      {
        id: 'makeKit',
        name: '组装维修包',
        process: 'make',
        queueName: '工位一',
        duration: 15,
        payment: 'staged',
        deposit: 0.5,
        cancelRefund: 1,
        failureRefund: 0.5,
        chance: 1
      }
    ];
    a.ecParts = [
      part('recycle', 'take', 'scrap', 3),
      part('recycle', 'tool', 'tool', 1),
      part('recycle', 'give', 'part', 2),
      part('makeKit', 'take', 'part', 2),
      part('makeKit', 'take', 'titanium', 1),
      part('makeKit', 'tool', 'tool', 1),
      part('makeKit', 'give', 'kit', 1)
    ];
    a.ecStores = [{ id: 'pier', name: '码头商店', refresh: 'success', discount: 1, fee: 0 }];
    a.ecOffers = [
      {
        id: 'relic',
        name: '回收遗物',
        storeId: 'pier',
        resourceId: 'loot',
        direction: 'sell',
        quantity: 1,
        limit: 6
      },
      {
        id: 'refill',
        name: '补充氧气',
        storeId: 'pier',
        resourceId: 'air',
        direction: 'buy',
        quantity: 35,
        limit: 3,
        supply: 5
      }
    ];
    a.ecPrices = [
      {
        id: 'relicCash',
        offerId: 'relic',
        resourceId: 'coins',
        price: '[attr:relicPrice]',
        roundAt: 'deal',
        rounding: 'floor'
      },
      { id: 'oxygenCash', offerId: 'refill', resourceId: 'coins', price: 40 }
    ];
    a.ecOffers[0].discount = '[def:rate]';
    a.ecDrops = [
      { id: 'crate', name: '沉船货箱' },
      { id: 'cargo', name: '隐藏夹层', draws: 1, replacement: false, pity: 20 }
    ];
    a.ecRewards = [
      {
        id: 'relicRoll',
        dropId: 'crate',
        name: '打捞遗物',
        draw: 'fixed',
        resourceId: 'loot',
        amount: '[def:qty]',
        quality: '普通'
      },
      { id: 'scrapRoll', dropId: 'crate', name: '废金属', draw: 'fixed', resourceId: 'scrap', amount: 3 },
      { id: 'compartment', dropId: 'crate', name: '打开夹层', draw: 'fixed', nestedId: 'cargo' },
      {
        id: 'rareRoll',
        dropId: 'cargo',
        name: '稀有遗物',
        draw: 'weight',
        resourceId: 'rare',
        weight: 5,
        rare: true
      },
      { id: 'mapRoll', dropId: 'cargo', name: '藏宝图', draw: 'weight', resourceId: 'map', weight: 15 },
      { id: 'emptyRoll', dropId: 'cargo', name: '空夹层', draw: 'weight', weight: 80 }
    ];
    a.ecEndings = [
      { id: 'return', modelId, name: '安全返港', state: 'success' },
      { id: 'evac', modelId, name: '紧急撤离', state: 'failure' },
      { id: 'lost', modelId, name: '打捞失败', state: 'failure' }
    ];
    a.ecDisposals = [
      ['return', 'museum', 'move', { targetId: 'vault' }],
      ['return', 'bag', 'keep'],
      ['return', 'metal', 'keep'],
      ['evac', 'bag', 'retain', { fraction: 0.5 }],
      ['evac', 'metal', 'random', { fraction: 0.5 }],
      ['evac', 'museum', 'lose'],
      ...['bag', 'metal', 'museum', 'charts'].map((id) => ['lost', id, 'lose'])
    ].map(([endingId, stockId, method, extra]) => ({
      id: endingId + '-' + stockId,
      endingId,
      modelId,
      stockId,
      method,
      ...extra
    }));
    a.ecRules = [
      ...a.ecRules.slice(0, 3),
      rule('find', '打开货箱', 'reward', 4, { outputs: [], dropId: 'crate', rewardStep: 'roll' }),
      rule('pick', '带走物品', 'reward', 5, { sourceRuleId: 'find', rewardStep: 'pick', onFailure: 'fail' }),
      rule('exit', '撤离判定', 'exit', 6, { lossIds: [], passId: 'returnRule', failId: 'failRule' }),
      rule('returnRule', '安全返港', 'result', 7, { when: 'success', endingId: 'return', passId: 'sell' }),
      rule('failRule', '打捞失败', 'result', 8, { when: 'failure', endingId: 'lost', finish: true }),
      rule('sell', '出售遗物', 'shop', 9, {
        inputs: [],
        outputs: [],
        when: 'success',
        offerId: 'relic',
        times: 1,
        event: 'sale'
      }),
      rule('recycleRule', '回收废金属', 'craft', 10, { when: 'success', recipeId: 'recycle', queue: true }),
      rule('repair', '检修设备', 'call', 11, { when: 'success', childId: 'service' }),
      rule('prepare', '清洗装备', 'checkpoint', 12, { duration: 20, stageName: '整备', when: 'success' }),
      rule('build', '制造维修包', 'craft', 13, { when: 'success', recipeId: 'makeKit', times: 1 }),
      rule('again', '准备再出发', 'checkpoint', 14, { when: 'success', stageName: '再出发' }),
      rule('refuel', '加购氧气', 'shop', 15, { trigger: 'manual', offerId: 'refill' }),
      rule('payRepair', '支付维修费', 'consume', 1, {
        modelId: 'service',
        inputs: [{ stockId: 'serviceWallet', amount: '[def:charge]' }]
      })
    ];
    a.ecChannels = [
      channel('pick', 'give', 'rare', 'museum'),
      channel('sell', 'give', 'coins', 'wallet'),
      channel('sell', 'merchantOut', 'coins', 'fund'),
      channel('refuel', 'take', 'coins', 'wallet'),
      channel('refuel', 'give', 'air', 'tank'),
      channel('refuel', 'merchantIn', 'coins', 'fund')
    ];
    a.ecPorts = [
      { id: 'payment', modelId: 'service', name: '付款钱包', pass: 'shared', stockId: 'serviceWallet' },
      { id: 'costPort', modelId: 'service', name: '收费标准', pass: 'parameter', definitionId: 'charge' }
    ];
    a.ecLinks = [
      { id: 'repairWallet', modelId, ruleId: 'repair', portId: 'payment', stockId: 'wallet' },
      { id: 'repairCharge', modelId, ruleId: 'repair', portId: 'costPort', definitionId: 'maintenance' }
    ];
    a.ecZones = [
      { id: 'diveZone', modelId, name: '出航与打捞', tone: 'blue' },
      { id: 'portZone', modelId, name: '返港与回收', tone: 'green' },
      { id: 'workZone', modelId, name: '维修与制造', tone: 'orange' }
    ];
    const groups = [
      [
        'diveZone',
        ['wallet', 'buy', 'base', 'fill', 'tank', 'dive', 'find', 'pick', 'bag', 'metal', 'museum', 'charts']
      ],
      ['portZone', ['exit', 'returnRule', 'failRule', 'vault', 'fund', 'sell', 'wallet', 'refuel']],
      [
        'workZone',
        [
          'wallet',
          'repair',
          'prepare',
          'recycleRule',
          'bench',
          'parts',
          'plates',
          'build',
          'kits',
          'gear',
          'spareAir',
          'again'
        ]
      ]
    ];
    const primary = new Set(a.ecNodes.map((n) => n.stockId || n.ruleId));
    a.ecNodes = [];
    for (const [row, [zoneId, ids]] of groups.entries())
      ids.forEach((id, i) =>
        a.ecNodes.push({
          id: primary.delete(id) ? 'node-' + id : zoneId + '-' + id,
          modelId,
          zoneId,
          x: 60 + (i % 4) * 242,
          y: 90 + row * 626 + Math.floor(i / 4) * 175,
          [a.ecStocks.some((q) => q.id === id) ? 'stockId' : 'ruleId']: id
        })
      );
    a.ecNodes.push(...E.startLayout({ ...a, ecModels: a.ecModels.slice(1) }));
    return a;
  };
})();

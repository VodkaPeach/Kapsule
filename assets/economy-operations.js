'use strict';
(() => {
  const E = window.EC,
    { register, extend, check } = E;
  const modes = {
    continuous: '连续量',
    count: '整数计数',
    stack: '堆叠物品',
    individual: '独立物品',
    lot: '分批保管'
  };
  const lifetimes = { operation: '单次操作', phase: '阶段', round: '单局', campaign: '跨局保留' };
  const jobs = {
    craft: '生产或分解',
    cancel: '取消生产',
    collect: '收取成品',
    shop: '商店交易',
    restock: '商店补货',
    reward: '抽取奖励',
    result: '按结果结算',
    claim: '领取暂存',
    call: '调用子模型',
    checkpoint: '阶段标记'
  };
  const triggers = {
    ordered: '按顺序',
    manual: '手动',
    event: '收到事件',
    continuous: '持续变化',
    period: '周期',
    condition: '条件',
    quantity: '库存数量',
    phase: '进入阶段',
    delay: '延时'
  };
  const repeats = { first: '首次满足', each: '持续满足时重复', again: '解除后再激活' };
  const sides = { take: '消耗', give: '产出', tool: '必要工具', waste: '副产品' };
  const slots = {
    take: '投入来源',
    give: '产出目标',
    merchantIn: '商人收款或收货',
    merchantOut: '商人付款或供货'
  };
  const specialFields = {
    craft: ['recipeId', 'times', 'queue'],
    cancel: ['sourceRuleId'],
    collect: ['sourceRuleId'],
    shop: ['offerId', 'times'],
    restock: ['storeId'],
    reward: ['dropId', 'rewardStep', 'sourceRuleId'],
    result: ['endingId'],
    claim: ['sourceRuleId'],
    call: ['childId', 'depthLimit'],
    checkpoint: ['stageName', 'signal']
  };
  Object.assign(E.operations, jobs);
  extend('ecModels', {
    seed: 'text',
    endingId: '@ecEndings',
    accounting: ['cash', 'assets', 'cost'],
    cost: 'expr',
    stepLimit: 'count'
  });
  extend('ecResources', {
    storage: Object.keys(modes),
    stackLimit: 'count',
    spaces: 'positive',
    weight: 'expr',
    volume: 'expr',
    geometry: 'bool',
    deficit: ['reject', 'drain', 'debt', 'pause']
  });
  extend('ecStocks', {
    binId: '@ecBins',
    storage: Object.keys(modes),
    stackLimit: 'count',
    spaces: 'positive',
    weight: 'expr',
    volume: 'expr',
    geometry: 'bool',
    lifetime: Object.keys(lifetimes),
    resetIf: 'expr',
    deficit: ['reject', 'drain', 'debt', 'pause'],
    onEmpty: 'text',
    shrink: ['reject', 'loss', 'redirect'],
    spareId: '@ecStocks'
  });
  extend('ecRules', {
    recipeId: '@ecRecipes',
    times: 'expr',
    queue: 'bool',
    sourceRuleId: '@ecRules',
    offerId: '@ecOffers',
    storeId: '@ecStores',
    dropId: '@ecDrops',
    rewardStep: ['place', 'roll', 'pick', 'grant'],
    endingId: '@ecEndings',
    childId: '@ecModels',
    depthLimit: 'count',
    stageName: 'text',
    signal: 'text',
    trigger: Object.keys(triggers),
    rearm: Object.keys(repeats),
    listen: 'text',
    moment: 'expr',
    period: 'expr',
    cooldown: 'expr',
    priority: 'number',
    runs: 'count',
    stopIf: 'expr',
    passId: '@ecRules',
    failId: '@ecRules',
    until: 'expr',
    cycles: 'count',
    parallel: 'text',
    finish: 'bool',
    tags: 'list',
    favorite: 'bool',
    streamKey: 'text',
    feeStockId: '@ecStocks',
    failureFee: 'expr',
    roundAt: ['unit', 'deal', 'round', 'final'],
    pieceCount: 'expr'
  });
  extend('ecNodes', { zoneId: '@ecZones', locked: 'bool', favorite: 'bool', tags: 'list' });
  const owned = { modelOwned: true };
  const name = (m, k, id) => E.display(m, k, m[k].get(id));
  const stock = (m, r) => name(m, 'ecStocks', r.stockId);
  register(
    'ecBins',
    '容器',
    'modelId name',
    {
      modelId: '@ecModels',
      name: 'text',
      slots: 'expr',
      maxWeight: 'expr',
      maxVolume: 'expr',
      allowed: '*ecResources',
      constraint: 'expr',
      softWeight: 'expr',
      slowId: '@ecDefinitions',
      softFactor: 'expr',
      notes: 'text'
    },
    owned
  );
  register(
    'ecLots',
    '库存明细',
    'modelId stockId name quantity',
    {
      modelId: '@ecModels',
      stockId: '@ecStocks',
      name: 'text',
      quantity: 'positive',
      quality: 'text',
      originName: 'text',
      paid: 'number',
      durability: 'number',
      insideId: '@ecStocks'
    },
    {
      ...owned,
      checkLinks(r, m, req) {
        req(!r.insideId || r.insideId !== r.stockId, '内部库存须单独计量');
        req((r.durability ?? 0) >= 0, '耐久度须为非负数');
      }
    }
  );
  register('ecRecipes', '生产配方', 'name', {
    name: 'text',
    process: ['make', 'break'],
    duration: 'expr',
    chance: 'expr',
    payment: ['start', 'reserve', 'staged'],
    deposit: 'number',
    cancelRefund: 'number',
    failureRefund: 'number',
    requires: 'expr',
    queueName: 'text',
    notes: 'text'
  });
  register(
    'ecParts',
    '配方明细',
    'recipeId resourceId side amount',
    {
      recipeId: '@ecRecipes',
      resourceId: '@ecResources',
      side: Object.keys(sides),
      amount: 'expr',
      alternative: 'text',
      order: 'number',
      quality: 'text'
    },
    {
      display: (m, r) => sides[r.side] + ' · ' + name(m, 'ecResources', r.resourceId),
      checkLinks(r, m, req) {
        req(!r.alternative || r.side === 'take', '只有消耗材料可设替代组');
      }
    }
  );
  register('ecStores', '商店', 'name', {
    name: 'text',
    discount: 'expr',
    fee: 'expr',
    refresh: ['never', 'round', 'success', 'period'],
    interval: 'expr',
    notes: 'text'
  });
  register('ecOffers', '商品', 'storeId name resourceId direction', {
    name: 'text',
    storeId: '@ecStores',
    resourceId: '@ecResources',
    direction: ['buy', 'sell', 'swap'],
    quantity: 'expr',
    limit: 'count',
    supply: 'count',
    requires: 'expr',
    discount: 'expr',
    partial: 'bool'
  });
  register(
    'ecPrices',
    '商品对价',
    'offerId resourceId price',
    {
      offerId: '@ecOffers',
      resourceId: '@ecResources',
      price: 'expr',
      fixedFee: 'expr',
      rounding: Object.keys(E.rounding),
      digits: 'count',
      roundAt: ['unit', 'deal']
    },
    {
      display: (m, r) => name(m, 'ecOffers', r.offerId) + ' · ' + name(m, 'ecResources', r.resourceId)
    }
  );
  register('ecDrops', '掉落表', 'name', {
    name: 'text',
    draws: 'count',
    replacement: 'bool',
    pity: 'count',
    notes: 'text'
  });
  register(
    'ecRewards',
    '奖励项',
    'dropId name draw',
    {
      dropId: '@ecDrops',
      name: 'text',
      draw: ['fixed', 'chance', 'weight'],
      resourceId: '@ecResources',
      nestedId: '@ecDrops',
      amount: 'expr',
      maxQuantity: 'expr',
      chance: 'expr',
      weight: 'expr',
      condition: 'expr',
      rare: 'bool',
      order: 'number',
      quality: 'text'
    },
    {
      checkRow(r, req) {
        req(!(r.resourceId && r.nestedId), '资源与嵌套奖励只能选择一项');
        req(!r.maxQuantity || r.amount !== undefined, '随机数量需要下限');
      }
    }
  );
  register(
    'ecEndings',
    '结束结果',
    'name modelId state',
    { name: 'text', modelId: '@ecModels', state: ['success', 'failure'], condition: 'expr', notes: 'text' },
    owned
  );
  register(
    'ecDisposals',
    '结算明细',
    'endingId modelId stockId method',
    {
      endingId: '@ecEndings',
      modelId: '@ecModels',
      stockId: '@ecStocks',
      method: ['keep', 'lose', 'retain', 'random', 'move', 'sell', 'defer'],
      fraction: 'expr',
      targetId: '@ecStocks',
      price: 'expr',
      rounding: Object.keys(E.rounding),
      digits: 'count',
      roundAt: ['unit', 'deal', 'round', 'final']
    },
    {
      ...owned,
      display: (m, r) => name(m, 'ecEndings', r.endingId) + ' · ' + stock(m, r),
      checkLinks(r, m, req) {
        req(m.ecEndings.get(r.endingId).modelId === r.modelId, '结束结果属于其他模型');
        if (['move', 'sell', 'defer'].includes(r.method))
          req(r.targetId && r.targetId !== r.stockId, '须指定不同的目标库存');
        if (['move', 'defer'].includes(r.method))
          req(
            m.ecStocks.get(r.targetId).resourceId === m.ecStocks.get(r.stockId).resourceId,
            '归还和暂存要求同一种资源'
          );
      }
    }
  );
  register(
    'ecChannels',
    '资源去向',
    'modelId ruleId stream resourceId stockId',
    {
      modelId: '@ecModels',
      ruleId: '@ecRules',
      stream: Object.keys(slots),
      resourceId: '@ecResources',
      stockId: '@ecStocks'
    },
    {
      ...owned,
      display: (m, r) => slots[r.stream] + ' · ' + stock(m, r),
      checkLinks(r, m, req) {
        req(m.ecStocks.get(r.stockId).resourceId === r.resourceId, '目标库存的资源不匹配');
      }
    }
  );
  register(
    'ecPorts',
    '模型接口',
    'modelId name pass',
    {
      modelId: '@ecModels',
      name: 'text',
      pass: ['input', 'output', 'shared', 'parameter'],
      stockId: '@ecStocks',
      definitionId: '@ecDefinitions',
      optional: 'bool'
    },
    {
      ...owned,
      checkLinks(r, m, req) {
        req(
          r.pass === 'parameter' ? r.definitionId && !r.stockId : r.stockId && !r.definitionId,
          '接口须对应一个库存或参数'
        );
      }
    }
  );
  register(
    'ecLinks',
    '接口绑定',
    'modelId ruleId portId',
    {
      modelId: '@ecModels',
      ruleId: '@ecRules',
      portId: '@ecPorts',
      stockId: '@ecStocks',
      definitionId: '@ecDefinitions',
      amount: 'expr'
    },
    {
      ...owned,
      display: (m, r) => name(m, 'ecRules', r.ruleId) + ' · ' + name(m, 'ecPorts', r.portId),
      checkLinks(r, m, req) {
        const p = m.ecPorts.get(r.portId);
        req(m.ecRules.get(r.ruleId).childId === p.modelId, '接口不属于调用的子模型');
        if (p.pass === 'parameter') {
          req(!r.stockId && !!r.definitionId !== (r.amount !== undefined), '参数接口请选择定义或填写数值');
          if (r.definitionId)
            req(
              (m.ecDefinitions.get(r.definitionId).type || 'number') ===
                (m.ecDefinitions.get(p.definitionId).type || 'number'),
              '接口参数类型不匹配'
            );
        } else
          req(
            r.stockId &&
              !r.definitionId &&
              m.ecStocks.get(r.stockId).resourceId === m.ecStocks.get(p.stockId).resourceId,
            '接口资源类型不匹配'
          );
      }
    }
  );
  register(
    'ecZones',
    '图上区域',
    'modelId name',
    {
      modelId: '@ecModels',
      name: 'text',
      tone: ['blue', 'green', 'orange', 'gray'],
      collapsed: 'bool',
      locked: 'bool',
      notes: 'text'
    },
    owned
  );
  Object.assign(E.owners, {
    ecParts: 'recipeId',
    ecOffers: 'storeId',
    ecPrices: 'offerId',
    ecRewards: 'dropId',
    ecDisposals: 'endingId',
    ecChannels: 'ruleId',
    ecLinks: 'ruleId',
    ecLots: 'stockId'
  });
  const specialized = Object.keys(jobs);
  const features = new Set([...Object.keys(E.schema.ecRules.spec), ...Object.keys(E.schema.ecStocks.spec)]);
  function advanced(sc) {
    if (!sc.model) return false;
    return !!(
      sc.model.endingId ||
      sc.model.accounting ||
      sc.model.cost !== undefined ||
      sc.rules.some((r) => specialized.includes(r.kind) || Object.keys(r).some((k) => features.has(k))) ||
      sc.stocks.some(
        (s) =>
          Object.keys(s).some((k) => features.has(k)) ||
          Object.keys(sc.m.ecResources.get(s.resourceId)).some((k) => features.has(k))
      ) ||
      sc.d.ecLots.some((r) => r.modelId === sc.model.id)
    );
  }
  E.checkDesign.push((s, m) => {
    const d = s.economy;
    for (const [k, fields] of [
      ['ecChannels', ['ruleId', 'stream', 'resourceId']],
      ['ecLinks', ['ruleId', 'portId']],
      ['ecDisposals', ['endingId', 'stockId']],
      ['ecLots', ['insideId']]
    ]) {
      const keys = new Set();
      for (const row of d[k]) {
        if (!row[fields[0]]) continue;
        const key = JSON.stringify(fields.map((f) => row[f]));
        check(!keys.has(key), E.labels[k] + '重复 · ' + E.display(m, k, row));
        keys.add(key);
      }
    }
    for (const r of d.ecRules) {
      for (const key of ['endingId'])
        if (r[key]) check(m.ecEndings.get(r[key]).modelId === r.modelId, '结束结果属于其他模型');
      if (r.draft) continue;
      const required = {
        craft: 'recipeId',
        shop: 'offerId',
        restock: 'storeId',
        result: 'endingId',
        call: 'childId',
        cancel: 'sourceRuleId',
        collect: 'sourceRuleId',
        claim: 'sourceRuleId'
      };
      const target = required[r.kind];
      if (target) check(r[target], r.name + ' · 请选择' + E.labels[E.schema.ecRules.refs[target]]);
      if (r.kind === 'reward') check(r.dropId || r.sourceRuleId, r.name + ' · 请选择掉落表或奖励来源');
      if (r.sourceRuleId) check(r.sourceRuleId !== r.id, '规则不能把自身指定为来源');
      if (r.roundAt && r.roundAt !== 'deal')
        check(['trade', 'convert', 'produce'].includes(r.kind), '按件或延后取整只适用于交易、转换或产出');
      if (r.failureFee !== undefined) check(r.feeStockId, '失败手续费需要付款库存');
      if (r.trigger === 'event' || r.trigger === 'phase') check(r.listen, '请指定触发事件或阶段');
      if (r.trigger === 'period') check(r.period !== undefined, '周期触发须指定间隔');
      if (specialized.includes(r.kind))
        check(!r.inputs?.length && !r.outputs?.length, '专用规则从配方、商店、掉落或结算读取收支');
    }
    for (const a of d.ecModels)
      if (a.endingId) check(m.ecEndings.get(a.endingId).modelId === a.id, '模型的结束结果不匹配');
    for (const a of d.ecNodes)
      if (a.zoneId) check(m.ecZones.get(a.zoneId).modelId === a.modelId, '展示区域属于另一模型');
    for (const a of d.ecStocks) {
      if (a.binId) check(m.ecBins.get(a.binId).modelId === a.modelId, '容器属于另一模型');
      if (a.shrink === 'redirect')
        check(
          a.spareId && a.id !== a.spareId && m.ecStocks.get(a.spareId).resourceId === a.resourceId,
          '换装溢出需要同资源的备用库存'
        );
    }
    for (const a of [...d.ecResources, ...d.ecStocks]) {
      check(
        !a.storage ||
          a.storage !== 'stack' ||
          (a.stackLimit ?? m.ecResources.get(a.resourceId)?.stackLimit) > 0,
        '堆叠物品须指定每组上限'
      );
      if (a.spaces !== undefined) check(Number.isSafeInteger(a.spaces), '占格须为正整数');
    }
    for (const a of [...d.ecPrices, ...d.ecDisposals]) check((a.digits || 0) <= 10, '取整精度不能超过 10 位');
    for (const a of d.ecRecipes)
      for (const f of ['deposit', 'cancelRefund', 'failureRefund'])
        if (a[f] !== undefined) check(a[f] >= 0 && a[f] <= 1, a.name + ' · 比例须在 0 到 1 之间');
    for (const a of d.ecBins)
      if (a.slowId) check(m.ecDefinitions.get(a.slowId).role === 'variable', '超过建议负重时只能修改变量');
  });
  E.operationGuide = () => [
    '资源或库存 storage 选 continuous、count、stack、individual 或 lot。stack 须填 stackLimit。容器 ecBins 填 slots、maxWeight（千克）、maxVolume（升）、allowed。ecLots 表示初始库存中的明细，不能额外入账。独立物品的内部库存用 insideId。lifetime 选 operation、phase、round、campaign。',
    '每条规则按 trigger 执行，可选 ' +
      Object.keys(triggers).join('、') +
      '。period、moment、cooldown、duration 单位为秒。持续变化的每项 amount 是每秒速率。passId、failId 是同一模型中按顺序执行的规则。并行步骤相邻并填写相同 parallel。event 为去重键，signal 供 listen 订阅，streamKey 仅选择随机序列。',
    'craft 引用 recipeId，配方明细 side 选 take、give、tool、waste。payment 选 start、reserve、staged。cancel 与 collect 填 sourceRuleId。shop 引用 offerId，ecOffers.direction 选 buy、sell、swap。ecPrices 为每份对价，折扣、费率和退款按 0 到 1 的比例。库存有歧义时逐项给 ecChannels 配 ruleId、resourceId、stockId 和 stream（take、give、merchantIn、merchantOut）。',
    'reward 的 rewardStep 选 place、roll、pick、grant。奖励项 draw 选 fixed、chance、weight。资源、嵌套表与空奖励三选一。result 引用 endingId，ecDisposals.method 选 keep、lose、retain、random、move、sell、defer。延迟领取 claim 按 sourceRuleId 指定原结算。成交只计实际收支，估值不入钱包。',
    'call 指定 childId，并用 ecLinks 逐个绑定 ecPorts 的 input、output、shared 或 parameter。库存须为同一资源，数值接口要检查类型与单位。缺少绑定应标记草稿，禁止无限递归。'
  ];
  Object.assign(E, { modes, lifetimes, jobs, triggers, repeats, sides, slots, specialFields, advanced });
})();

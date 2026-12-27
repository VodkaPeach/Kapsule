'use strict';
(() => {
  const E = window.EC;
  E.tableMinimal = () => ({
    type: 'kapsule-workspace',
    version: 1,
    workspace: 'economy',
    source: 'ec-depth-example',
    ecTables: [{ id: 'depths', name: '水深', mode: 'config' }],
    ecColumns: [{ id: 'meters', tableId: 'depths', name: '水深', unit: '米' }],
    ecRows: [{ id: 'surface', tableId: 'depths', order: 1 }],
    ecCells: [{ id: 'surfaceMeters', rowId: 'surface', columnId: 'meters', value: 0 }]
  });
  E.labDelta = () => ({
    type: 'kapsule-workspace',
    version: 1,
    workspace: 'economy',
    mode: 'delta',
    source: 'kapsule-economy-wreck',
    ecCells: [{ id: 'mult20', value: 1.4 }],
    ecPoints: [{ id: 'cargo20', amount: 1.25 }],
    ecAdjustments: [{ id: 'hardRate', value: 84 }],
    ecPins: [{ id: 'ratePin', step: 0.5 }]
  });
  E.labSample = () => {
    const a = E.ship();
    a.name = '沉船打捞 · 水深与装备';
    a.items.find((r) => r.id === 'bottle').attrs.push({ key: '采购价', type: 'integer', value: '150' });
    a.items.push({
      id: 'spare',
      title: '备用氧气瓶',
      attrs: [
        { key: '最大容量', type: 'integer', value: '60' },
        { key: '采购价', type: 'integer', value: '80' }
      ]
    });
    a.ecDefinitions.push(
      {
        id: 'purchase',
        name: '采购价',
        role: 'attribute',
        type: 'integer',
        value: 100,
        unit: '金币',
        min: 0
      },
      {
        id: 'depth',
        name: '当前水深',
        role: 'parameter',
        value: 0,
        unit: '米',
        min: 0,
        suggestMin: 0,
        suggestMax: 30
      },
      { id: 'load', name: '携带重量', role: 'parameter', value: 0, unit: '千克', min: 0 },
      {
        id: 'pressure',
        name: '水深耗氧倍率',
        role: 'result',
        unit: '倍',
        formula: 'sample([curve:pressureCurve], [def:depth])'
      },
      {
        id: 'visibility',
        name: '当前能见度',
        role: 'result',
        unit: '米',
        formula: 'lookup([query:visible], [def:depth])'
      }
    );
    a.ecDefinitions.find((r) => r.id === 'need').formula =
      '[def:time] * [def:speed] * [def:pressure] * sample([curve:cargo], [def:load])';
    a.ecBindings.push(
      { id: 'bottleCost', definitionId: 'purchase', capsuleId: 'bottle', key: '采购价' },
      { id: 'spareCost', definitionId: 'purchase', capsuleId: 'spare', key: '采购价' },
      { id: 'spareCapacity', definitionId: 'capacity', capsuleId: 'spare', key: '最大容量' }
    );
    a.ecSubjects = [{ id: 'equipped', name: '当前装备采购价', bindingId: 'bottleCost' }];
    a.ecAssignments = [
      { id: 'activeSpare', modelId: 'wreck', subjectId: 'equipped', bindingId: 'spareCost' }
    ];
    a.ecDefinitions.push({
      id: 'replacement',
      name: '换装费用',
      role: 'result',
      unit: '金币',
      formula: '[subject:equipped]'
    });
    a.ecTemplates = [
      {
        id: 'gear',
        name: '潜水装备',
        definitionIds: ['capacity', 'purchase'],
        capsuleIds: ['bottle', 'spare']
      }
    ];
    a.ecTables = [
      { id: 'depths', name: '水深与耗氧', mode: 'config' },
      { id: 'gearTable', name: '潜水装备', mode: 'attributes' },
      { id: 'prices', name: '装备采购价', mode: 'attributes' },
      { id: 'rates', name: '回收率对照', mode: 'parameters' }
    ];
    a.ecColumns = [
      { id: 'meters', tableId: 'depths', name: '水深', order: 1, unit: '米', unique: true, min: 0 },
      { id: 'mult', tableId: 'depths', name: '耗氧倍率', order: 2, type: 'ratio', unit: '倍', min: 0 },
      { id: 'sight', tableId: 'depths', name: '能见度', order: 3, unit: '米', min: 0 },
      {
        id: 'airCost',
        tableId: 'depths',
        name: '预计耗氧',
        order: 4,
        unit: '点',
        formula: '[col:mult] * [def:time] * [def:speed]'
      },
      { id: 'priceColumn', tableId: 'gearTable', name: '采购价', order: 1, definitionId: 'purchase' },
      { id: 'capacityColumn', tableId: 'gearTable', name: '最大容量', order: 2, definitionId: 'capacity' },
      { id: 'secondPrice', tableId: 'prices', name: '采购价', definitionId: 'purchase' },
      { id: 'saleColumn', tableId: 'rates', name: '回收率', definitionId: 'rate' }
    ];
    for (const [i, [depth, mult, sight]] of [
      [0, 1, 40],
      [10, 1.1, 32],
      [20, 1.3, 24],
      [30, 1.6, 14],
      [40, 2, 8]
    ].entries()) {
      const rowId = 'depth' + depth;
      a.ecRows.push({ id: rowId, tableId: 'depths', order: i + 1 });
      for (const [columnId, value] of Object.entries({ meters: depth, mult, sight }))
        a.ecCells.push({ id: columnId + depth, rowId, columnId, value });
    }
    for (const [i, capsuleId] of ['bottle', 'spare'].entries())
      for (const tableId of ['gearTable', 'prices'])
        a.ecRows.push({ id: tableId + capsuleId, tableId, capsuleId, order: i + 1 });
    a.ecQueries = [
      {
        id: 'visible',
        name: '水深能见度',
        tableId: 'depths',
        keyId: 'meters',
        columnId: 'sight',
        match: 'linear'
      }
    ];
    a.ecCurves = [
      {
        id: 'pressureCurve',
        name: '水深耗氧',
        origin: 'table',
        input: '水深',
        output: '耗氧倍率',
        inputUnit: '米',
        unit: '倍',
        tableId: 'depths',
        xId: 'meters',
        yId: 'mult',
        interpolation: 'linear',
        increasing: true,
        nonnegative: true
      },
      {
        id: 'cargo',
        name: '负重耗氧',
        origin: 'points',
        input: '携带重量',
        output: '耗氧倍率',
        inputUnit: '千克',
        unit: '倍',
        interpolation: 'linear',
        nonnegative: true
      },
      {
        id: 'contrast',
        name: '匀速增长参考',
        origin: 'reference',
        input: '水深',
        output: '耗氧倍率',
        inputUnit: '米',
        unit: '倍',
        interpolation: 'linear'
      },
      {
        id: 'alternate',
        name: '深水加速',
        origin: 'formula',
        input: '水深',
        output: '耗氧倍率',
        inputUnit: '米',
        unit: '倍',
        formula: '1 + ([x] / 40)^2',
        lower: 0,
        upper: 40
      }
    ];
    for (const [curveId, rows] of [
      [
        'cargo',
        [
          [0, 1],
          [10, 1.05],
          [20, 1.2],
          [30, 1.5]
        ]
      ],
      [
        'contrast',
        [
          [0, 1],
          [40, 2]
        ]
      ]
    ])
      for (const [at, amount] of rows) a.ecPoints.push({ id: curveId + at, curveId, at, amount });
    a.ecPlans = [
      { id: 'hard', name: '困难方案', rerun: 'auto' },
      { id: 'relaxed', name: '低压力方案', rerun: 'auto' }
    ];
    a.ecAdjustments = [
      { id: 'hardRate', planId: 'hard', field: 'value', definitionId: 'rate', value: 75, beforeValue: 85 },
      { id: 'highRate', planId: 'relaxed', field: 'value', definitionId: 'rate', value: 95, beforeValue: 85 }
    ];
    a.ecRows.push(
      { id: 'standard', tableId: 'rates', name: '工程基础', order: 1 },
      { id: 'hardRow', tableId: 'rates', planId: 'hard', order: 2 },
      { id: 'easyRow', tableId: 'rates', planId: 'relaxed', order: 3 }
    );
    for (const planId of ['hard', 'relaxed'])
      for (const [definitionId, upper, step, group] of [
        ['rate', 100, 1, '撤离结算'],
        ['cost', 300, 5, '撤离结算'],
        ['depth', 40, 1, '潜水'],
        ['load', 30, 1, '潜水']
      ])
        a.ecPins.push({
          id: (planId === 'hard' ? '' : planId) + definitionId + 'Pin',
          planId,
          definitionId,
          group,
          lower: 0,
          upper,
          step
        });
    return a;
  };
})();

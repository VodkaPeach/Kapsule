'use strict';
(() => {
  const B = window.SB;
  B.combination = () => {
    const s = B.ship();
    s.name = '沉船打捞 · 行为组合';
    s.machines.push(
      { id: 'search-tree', kind: 'tree', planId: 'watch', order: 1, name: '搜索附近' },
      { id: 'noise-rules', kind: 'rules', planId: 'watch', order: 2, name: '是否调查', policy: 'first' },
      { id: 'door-rules', kind: 'rules', planId: 'watch', order: 3, name: '水密门通行', policy: 'first' },
      { id: 'door-time', kind: 'sequence', planId: 'watch', order: 4, name: '警报与关门', timing: 'exact' },
      { id: 'focus', planId: 'watch', order: 5, name: '调查过程', initialId: 'approach' }
    );
    s.behaviorInputs.push(
      { id: 'power', planId: 'watch', kind: 'flag', name: '已供电', value: true },
      { id: 'unlocked', planId: 'watch', kind: 'flag', name: '已解锁', value: false },
      { id: 'alert', planId: 'watch', kind: 'event', name: '警报' },
      { id: 'shut', planId: 'watch', kind: 'event', name: '关门' },
      { id: 'near', planId: 'watch', kind: 'event', name: '到达声源' },
      { id: 'allow', planId: 'watch', kind: 'flag', name: '需要调查', value: false }
    );
    Object.assign(
      s.states.find((r) => r.id === 'investigate'),
      { linkId: 'focus', child: true, history: 'deep' }
    );
    s.states.push(
      { id: 'approach', name: '靠近声源', machineId: 'focus', x: 0, y: 0 },
      { id: 'listen-here', name: '仔细聆听', machineId: 'focus', x: 330, y: 0, final: true, result: '已到达' }
    );
    s.transitions.push({
      id: 'to-listen',
      machineId: 'focus',
      from: 'approach',
      to: 'listen-here',
      eventId: 'near',
      trigger: 'event'
    });
    s.behaviorSteps.push({
      id: 'start-tree',
      stateId: 'search',
      when: 'during',
      kind: 'call',
      targetId: 'search-tree',
      order: 2
    });
    s.behaviorNodes = [
      { id: 'search-root', name: '选择搜索方向', nodeType: 'selector' },
      { id: 'towards', name: '核对声源', parentId: 'search-root', nodeType: 'sequence' },
      { id: 'check-noise', name: '判断距离', parentId: 'towards', nodeType: 'call', targetId: 'noise-rules' },
      {
        id: 'check-allow',
        name: '需要调查',
        parentId: 'towards',
        nodeType: 'condition',
        inputId: 'allow',
        op: 'eq',
        literal: true
      },
      {
        id: 'close-by',
        name: '沿声源搜索',
        parentId: 'towards',
        nodeType: 'action',
        capsuleId: 'seek',
        result: '成功搜索'
      },
      {
        id: 'follow-route',
        name: '沿路线返回',
        parentId: 'search-root',
        nodeType: 'action',
        capsuleId: 'return',
        result: '继续巡逻'
      }
    ].map((r, i) => ({ machineId: 'search-tree', order: i + 1, ...r }));
    const list = (id, entries) => entries.map((a, i) => ({ machineId: id, order: i + 1, ...a }));
    s.behaviorColumns = [
      ...list('noise-rules', [
        { id: 'noise-dist', name: '距离', role: 'in', itemType: 'number', inputId: 'distance' },
        { id: 'invest', name: '调查', role: 'out', itemType: 'flag', inputId: 'allow' }
      ]),
      ...list('door-rules', [
        { id: 'powered', name: '已供电', role: 'in', itemType: 'flag', inputId: 'power' },
        { id: 'opened', name: '已解锁', role: 'in', itemType: 'flag', inputId: 'unlocked' },
        { id: 'response', name: '处理结果', role: 'out', itemType: 'text' }
      ])
    ];
    s.behaviorRows = [
      ...list('noise-rules', [
        { id: 'inside', name: '范围内' },
        { id: 'outside', name: '忽略', fallback: true }
      ]),
      ...list('door-rules', [
        { id: 'pass', name: '允许通行', priority: 80 },
        { id: 'deny', name: '等待解锁', priority: 40 },
        { id: 'offline', name: '断电', fallback: true }
      ])
    ];
    s.behaviorCells = [
      ['inside', 'noise-dist', { test: 'formula', formula: '[距离] <= [听觉范围（米）]' }],
      ['inside', 'invest', true],
      ['outside', 'invest', false],
      ['pass', 'powered', true],
      ['pass', 'opened', true],
      ['pass', 'response', '开门'],
      ['deny', 'powered', true],
      ['deny', 'opened', false],
      ['deny', 'response', '保持锁定'],
      ['offline', 'response', '保持关闭']
    ].map(([rowId, columnId, v]) => ({
      id: rowId + '-' + columnId,
      machineId: B.find(s.behaviorRows, rowId).machineId,
      rowId,
      columnId,
      ...(typeof v === 'object' ? v : { literal: v, test: 'eq' })
    }));
    s.behaviorPorts = list('noise-rules', [
      { id: 'dist-in', name: '声源距离', inputId: 'distance', role: 'in', required: true },
      { id: 'limit-in', name: '听觉范围', inputId: 'limit', role: 'in', literal: 10 },
      { id: 'decision', name: '是否调查', inputId: 'allow', role: 'out' }
    ]);
    s.behaviorArgs = list(
      'search-tree',
      [
        ['dist-in', 'distance'],
        ['limit-in', 'limit'],
        ['decision', 'allow']
      ].map(([portId, inputId]) => ({ id: 'arg-' + inputId, portId, inputId, nodeId: 'check-noise' }))
    );
    s.behaviorActors = list('door-time', [
      { id: 'alarm', name: '警报器' },
      { id: 'door-actor', name: '水密门', capsuleId: 'door' },
      { id: 'diver-actor', name: '潜水员', capsuleId: 'diver' }
    ]);
    s.behaviorMessages = list('door-time', [
      { id: 'raise', name: '警报', fromId: 'alarm', toId: 'door-actor', kind: 'message', eventId: 'alert' },
      { id: 'pause', name: '等待撤离', kind: 'wait', duration: 2, fromId: 'door-actor' },
      { id: 'close', name: '关门', kind: 'self', eventId: 'shut', fromId: 'door-actor', toId: 'door-actor' }
    ]);
    return s;
  };
})();

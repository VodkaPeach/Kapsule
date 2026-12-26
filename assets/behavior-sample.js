'use strict';
(() => {
  const B = window.SB;
  const header = { type: 'kapsule-workspace', version: 1, workspace: 'behavior' };
  B.minimal = () => ({
    ...header,
    source: 'patrol-demo',
    name: '异响调查',
    behaviorPlans: [{ id: '警戒', name: '警戒巡逻', mainId: '主图' }],
    machines: [{ id: '主图', planId: '警戒', name: '警戒状态', initialId: '巡逻' }],
    behaviorInputs: [{ id: '声音', planId: '警戒', name: '听见异响', kind: 'event' }],
    states: [
      { id: '巡逻', machineId: '主图', name: '巡逻' },
      { id: '调查', machineId: '主图', name: '调查' }
    ],
    transitions: [{ id: '前往调查', machineId: '主图', from: '巡逻', to: '调查', eventId: '声音' }]
  });
  B.ship = () => ({
    ...header,
    source: 'kapsule-wreck',
    name: '沉船打捞 · 警戒巡逻',
    groups: [
      { id: 'enemy', name: '敌人', color: '#c04335' },
      { id: 'parts', name: '关卡构件', color: '#506a85' },
      { id: 'loot', name: '道具', fixedRole: 'item', color: '#b45309' },
      { id: 'actions', name: '动作', fixedRole: 'action', color: '#2563eb' }
    ],
    items: [
      { id: 'fish', title: '巡游鱼', groupId: 'enemy' },
      { id: 'door', title: '水密门', groupId: 'parts' },
      { id: 'bait', title: '声响诱饵', groupId: 'loot' },
      { id: 'diver', title: '潜水员' },
      ...[
        ['swim', '沿路线巡游'],
        ['listen', '游向声源'],
        ['follow', '跟随目标'],
        ['seek', '搜索附近'],
        ['return', '返回路线']
      ].map(([id, title]) => ({ id, title, groupId: 'actions' }))
    ],
    behaviorPlans: [{ id: 'watch', name: '警戒巡逻', mainId: 'main', notes: '靠近沉船的声源会引起调查。' }],
    machines: [{ id: 'main', name: '沉船外巡逻', planId: 'watch', initialId: 'patrol' }],
    behaviorBindings: [{ id: 'fish-watch', planId: 'watch', capsuleId: 'fish', primary: true }],
    behaviorInputs: [
      { id: 'heard', name: '听见异响', planId: 'watch', kind: 'event', capsuleId: 'bait' },
      { id: 'seen', name: '发现玩家', planId: 'watch', kind: 'event', capsuleId: 'diver' },
      { id: 'lost', name: '失去目标', planId: 'watch', kind: 'event' },
      { id: 'arrived', name: '到达路线', planId: 'watch', kind: 'event' },
      { id: 'distance', name: '声源距离（米）', planId: 'watch', kind: 'number', value: 6 },
      { id: 'limit', name: '听觉范围（米）', planId: 'watch', kind: 'number', value: 10 }
    ],
    states: [
      ['patrol', '巡逻', 0, 0, '沿沉船外侧巡游。'],
      ['investigate', '调查', 325, 0, '在声源附近停留 5 秒。'],
      ['chase', '追踪', 650, 0, '持续跟随目标。'],
      ['search', '搜索', 650, 245, '搜索最后看到玩家的位置。'],
      ['back', '返回', 325, 245, '回到最近的路线点。']
    ].map(([id, name, x, y, description]) => ({
      id,
      machineId: 'main',
      name,
      x,
      y,
      description,
      ...(id === 'back' ? { capsuleId: 'door' } : {})
    })),
    transitions: [
      {
        id: 'investigate-noise',
        from: 'patrol',
        to: 'investigate',
        eventId: 'heard',
        condition: 'compare',
        inputId: 'distance',
        op: 'lte',
        compareId: 'limit'
      },
      { id: 'spot', from: 'investigate', to: 'chase', eventId: 'seen', priority: 90 },
      { id: 'timeout', from: 'investigate', to: 'back', trigger: 'timeout', seconds: 5, priority: 30 },
      { id: 'lose', from: 'chase', to: 'search', eventId: 'lost' },
      { id: 'return-home', from: 'search', to: 'back', trigger: 'timeout', seconds: 4 },
      { id: 'resume', from: 'back', to: 'patrol', eventId: 'arrived', bends: [[92, 290]] }
    ].map((r, i) => ({
      machineId: 'main',
      trigger: 'event',
      priority: 50,
      order: i + 1,
      condition: 'always',
      ...r
    })),
    behaviorSteps: [
      ['patrol', 'swim'],
      ['investigate', 'listen'],
      ['chase', 'follow'],
      ['search', 'seek'],
      ['back', 'return']
    ].map(([stateId, capsuleId]) => ({
      id: stateId + '-act',
      stateId,
      when: 'during',
      kind: 'describe',
      order: 1,
      capsuleId
    }))
  });
  B.deltaSample = () => ({
    ...header,
    source: 'kapsule-wreck',
    mode: 'delta',
    name: '缩短调查并收紧听觉范围',
    transitions: [{ id: 'timeout', seconds: 2 }],
    behaviorInputs: [{ id: 'limit', value: 4 }]
  });
})();

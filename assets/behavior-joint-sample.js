'use strict';
(() => {
  const B = window.SB,
    L = window.LD;
  const source = 'kapsule-engine-room';
  function jointLevel() {
    const a = L.ship();
    a.source = source;
    a.name = '沉船打捞 · 引擎室走查';
    Object.assign(
      a.objects.find((o) => o.id === 'turbine51'),
      { name: '涡轮外壳', label: 'never', y: 29, blockEnemy: true, blockPlayer: true, blockSight: true }
    );
    for (const blade of a.objects.filter((o) => o.id.startsWith('blade51'))) blade.y = 29;
    const diver = a.objects.find((o) => o.id === 'diver-a');
    Object.assign(diver, { x: 54, y: 26, areaId: 'engine' });
    Object.assign(a.players[0], { x: 54, y: 26, areaId: 'engine' });
    a.players = a.players.slice(0, 1);
    a.journeys = [
      {
        id: 'lure',
        name: '异响、追踪与封舱',
        playerId: 'salvager',
        levelId: 'wreck',
        steps: [
          { id: 'watch', type: 'wait', seconds: 4.5 },
          { id: 'dive', type: 'move', floorId: 'hold', x: 56, y: 30 },
          { id: 'return', type: 'wait', seconds: 13 }
        ]
      }
    ];
    const rule = (id, name, event, responses, x) => ({
      id,
      name,
      levelId: 'wreck',
      enabled: true,
      once: true,
      event,
      responses,
      node: [x, 0]
    });
    a.triggers = [
      rule(
        'sound',
        '引爆声响诱饵',
        { type: 'timer', seconds: 1 },
        [
          { type: 'emit', key: '近处声响' },
          { type: 'delay', seconds: 3 },
          { type: 'emit', key: '照明开启' },
          { type: 'delay', seconds: 3 },
          { type: 'emit', key: '照明关闭' }
        ],
        0
      ),
      rule(
        'alarm',
        '警报后封锁引擎室',
        { type: 'custom', key: '引擎室警报' },
        [
          { type: 'state', key: '警报', value: true },
          { type: 'delay', seconds: 2 },
          { type: 'close', target: { kind: 'object', ref: 'door-c' } }
        ],
        18
      ),
      rule(
        'safe',
        '恢复警戒',
        { type: 'custom', key: '恢复巡逻' },
        [
          { type: 'state', key: '警报', value: false },
          { type: 'open', target: { kind: 'object', ref: 'door-c' } }
        ],
        36
      )
    ];
    // The alarm reset is tied to arrival, so the initial entry into patrol cannot clear it.
    a.cases = [];
    a.runs = [];
    a.reviews = [];
    a.generators = [];
    return a;
  }
  function jointSample() {
    const a = B.ship();
    a.source = source;
    a.name = '引擎室联合推演';
    a.behaviorPlans[0].name = '警戒巡逻 · 引擎室';
    a.machines[0].name = '引擎室警戒';
    a.states[0].description = '沿引擎室路线巡游。';
    a.states[1].description = '绕过涡轮，前往声源。';
    delete a.states[4].capsuleId;
    a.states[3].description = '在最后一次发现玩家的位置附近搜索。';
    a.behaviorInputs.push({
      id: 'duration',
      kind: 'time',
      scope: 'parameter',
      planId: 'watch',
      name: '调查时长',
      value: 5
    });
    a.transitions.find((t) => t.id === 'timeout').secondsId = 'duration';
    a.behaviorInputs.push({ id: 'alarm', kind: 'event', planId: 'watch', name: '发现入侵者' });
    a.behaviorOverrides = [
      {
        id: 'second',
        objectId: 'fish-b',
        capsuleId: 'fish',
        walk: true,
        values: [{ inputId: 'limit', value: 12 }]
      }
    ];
    const link = (id, kind, key, extra = {}) => ({
      id,
      kind,
      key,
      overrideId: 'second',
      planId: 'watch',
      ...extra
    });
    a.behaviorLinks = [
      link('hear', 'event', '近处声响', { inputId: 'heard' }),
      link('eye', 'event', '照明开启', { inputId: 'seen' }),
      link('dark', 'event', '照明关闭', { inputId: 'lost' }),
      link('notify', 'emit', '引擎室警报', { inputId: 'alarm' }),
      link('safe', 'exit', '恢复巡逻', { stateId: 'back' }),
      {
        id: 'where',
        kind: 'point',
        planId: 'watch',
        overrideId: 'second',
        stepId: 'investigate-act',
        px: 54,
        py: 26
      },
      { id: 'who', kind: 'player', planId: 'watch', overrideId: 'second', stepId: 'chase-act' }
    ];
    const operations = [
      { kind: 'route' },
      { kind: 'move', speed: 2.8, replan: 0.5, tolerance: 0.1, turnSpeed: 360 },
      { kind: 'distance', travel: 'follow', speed: 3, distance: 2, replan: 0.2 },
      { kind: 'move', travel: 'search', speed: 2, distance: 1.5 },
      { kind: 'move', travel: 'return', backTo: 'nearest', speed: 3, deadline: 8 }
    ];
    a.behaviorSteps.forEach((r, i) => Object.assign(r, { when: 'enter' }, operations[i]));
    a.behaviorSteps.push({
      id: 'notify',
      when: 'enter',
      stateId: 'chase',
      kind: 'emit',
      inputId: 'alarm',
      order: 0
    });
    const t = a.transitions.find((t) => t.id === 'resume');
    delete t.eventId;
    t.trigger = 'result';
    t.result = 'success';
    a.transitions.find((t) => t.id === 'return-home').seconds = 2;
    return a;
  }
  Object.assign(B, { jointLevel, jointSample });
})();

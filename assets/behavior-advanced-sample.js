'use strict';
(() => {
  const B = window.SB;
  B.advanced = () => {
    const s = Object.assign(B.empty(), B.combination());
    s.name = '沉船打捞 · 两种巡游鱼';
    s.behaviorPlans[0].name = '普通型巡游鱼';
    Object.assign(s.behaviorBindings[0], { combination: 'choice', slot: '警戒', enabled: true });
    const fish = B.find(s.items, 'fish');
    fish.attrs = [{ key: '游速', value: '2.5', type: 'text' }];
    fish.appearance = {
      ranges: [
        { id: 'sight', name: '前方视野', shape: 'sector', radius: 8, arc: 100, block: 'sight' },
        { id: 'ear', name: '听觉范围', shape: 'circle', radius: 10, block: 'none' }
      ]
    };
    const add = (k, id, name, fields) =>
      s[k].push({ id, planId: 'watch', name, order: s[k].length + 1, ...fields });
    add('behaviorInputs', 'pursue', '追踪时长', { kind: 'time', value: 8, unit: '秒', scope: 'parameter' });
    add('behaviorInputs', 'speed', '游速', {
      kind: 'number',
      scope: 'attribute',
      capsuleId: 'fish',
      attrKey: '游速',
      value: 2.5,
      unit: '米/秒'
    });
    add('behaviorInputs', 'alert-value', '警戒程度', {
      kind: 'number',
      scope: 'shared',
      sharedKey: '警戒程度',
      value: 0
    });
    add('behaviorInputs', 'investigations', '调查次数', { kind: 'integer', scope: 'local', value: 0 });
    add('behaviorInputs', 'report', '同伴报告', { kind: 'event', topic: 'report' });
    add('behaviorEventFields', 'intensity', '强度', { eventId: 'heard', kind: 'number', value: 1 });
    add('behaviorEventFields', 'noise-pos', '声源位置', { eventId: 'heard', kind: 'point' });
    add('behaviorConditions', 'audible', '听见且可以调查', { operator: 'all' });
    add('behaviorConditions', 'nearby', '声源在范围内', {
      operator: 'compare',
      parentId: 'audible',
      inputId: 'distance',
      compareId: 'limit',
      op: 'lte'
    });
    add('behaviorConditions', 'can-move', '可以移动', {
      operator: 'expr',
      parentId: 'audible',
      expression: '[游速] > 0'
    });
    add('behaviorSenses', 'eyes', '发现玩家', {
      kind: 'vision',
      capsuleId: 'fish',
      rangeId: 'sight',
      targetCapsuleId: 'diver',
      ttl: 6,
      loss: 0.1,
      confidence: 1,
      eventId: 'seen'
    });
    add('behaviorSenses', 'ears', '听见诱饵', {
      kind: 'sound',
      capsuleId: 'fish',
      rangeId: 'ear',
      targetCapsuleId: 'bait',
      eventId: 'heard',
      ttl: 5,
      ...B.alarmPreset
    });
    add('behaviorTargets', 'hunter', '优先追踪威胁', {
      strategy: 'score',
      sources: ['sensed', 'memory', 'team'],
      weights: { 距离: -1, 可信度: 10 },
      hold: 2,
      margin: 3,
      pursue: 4,
      limit: 1
    });
    add('behaviorChannels', 'swimming', '移动', { mode: 'exclusive', interrupt: 'pause', priority: 50 });
    add('behaviorTeams', 'school', '沉船警戒组', {
      shareTargets: true,
      sharePosition: true,
      shareAlert: true,
      confidence: 0.65,
      ttl: 4
    });
    add('behaviorRandoms', 'direction', '搜索方向', { mode: 'bag', repeat: false, cooldown: 1 });
    const noise = B.find(s.transitions, 'investigate-noise');
    for (const f of ['inputId', 'compareId', 'op']) delete noise[f];
    Object.assign(noise, { condition: 'group', ruleId: 'audible' });
    B.find(s.behaviorInputs, 'seen').topic = 'found';
    B.find(s.behaviorInputs, 'lost').topic = 'lost';
    s.behaviorSteps.push({
      id: 'count-investigate',
      when: 'enter',
      stateId: 'investigate',
      kind: 'increase',
      inputId: 'investigations',
      amount: 1,
      order: 1
    });
    const source = B.family(s, 'watch');
    const convert = (k, key) => (B.find(source[k] || [], key) ? 'shy-' + key : key);
    for (const [k, rows] of Object.entries(source))
      for (const original of rows) {
        const r = B.translate(k, structuredClone(original), convert);
        r.id = convert(k, original.id);
        r.baseId = original.id;
        const own = (key, value) => {
          r[key] = value;
          (r.ownFields ??= []).push(key);
        };
        if (k === 'behaviorPlans') own('name', '胆小型巡游鱼');
        if (original.id === 'pursue') own('value', 2);
        if (original.id === 'spot') own('to', 'flee');
        s[k].push(r);
      }
    s.states.push({
      id: 'flee',
      machineId: 'shy-main',
      name: '逃离',
      x: 960,
      y: 0,
      description: '先逃离，3 秒后返回。收到群体警报时改为追踪。'
    });
    s.transitions.push({
      id: 'flee-turn',
      machineId: 'shy-main',
      from: 'flee',
      to: 'shy-chase',
      eventId: 'shy-alert',
      priority: 80
    });
    s.transitions.push({
      id: 'flee-home',
      machineId: 'shy-main',
      from: 'flee',
      to: 'shy-back',
      trigger: 'timeout',
      seconds: 3
    });
    s.behaviorBindings.push({
      id: 'fish-shy',
      planId: 'shy-watch',
      capsuleId: 'fish',
      combination: 'choice',
      slot: '警戒'
    });
    for (const [id, name, channel] of [
      ['dive', '游泳', '移动'],
      ['lamp', '照明', '照明'],
      ['open', '开箱', '交互']
    ]) {
      const machineId = id + '-chart';
      s.behaviorPlans.push({
        id,
        name,
        mainId: machineId,
        priority: 50,
        interrupt: id === 'open' ? 'cancel' : 'pause'
      });
      s.machines.push({ id: machineId, planId: id, name, initialId: id + '-active' });
      s.states.push({ id: id + '-active', name, machineId, x: 0, y: 0 });
      s.behaviorBindings.push({
        id: id + '-link',
        planId: id,
        capsuleId: 'diver',
        combination: 'parallel',
        primary: id === 'dive',
        enabled: true
      });
      s.behaviorChannels.push({ id: id + '-channel', planId: id, name: channel, mode: 'exclusive' });
    }
    for (const k of B.collections) if (!s[k].length) delete s[k];
    return s;
  };
})();

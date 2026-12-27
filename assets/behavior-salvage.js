'use strict';
(() => {
  const B = window.SB;
  B.salvage = () => {
    const d = B.testSample();
    d.name = '沉船打捞 · 遗物与警报';
    d.source = 'kapsule-salvage-acceptance';
    d.items.push({ id: 'relic', title: '遗物宝箱', groupId: 'parts' });
    const chart = (id, name, initialId, capsuleId) => {
      d.behaviorPlans.push({ id, name, mainId: id + '-chart' });
      d.machines.push({ id: id + '-chart', planId: id, name, initialId });
      if (capsuleId)
        d.behaviorBindings.push({ id: id + '-owner', planId: id, capsuleId, primary: true, enabled: true });
    };
    const states = (plan, rows) =>
      rows.forEach(([id, name], i) =>
        d.states.push({ id, name, machineId: plan + '-chart', x: (i % 3) * 270, y: Math.floor(i / 3) * 180 })
      );
    const event = (planId, id, name, sharedKey) =>
      d.behaviorInputs.push({ planId, id, name, kind: 'event', ...(sharedKey ? { sharedKey } : {}) });
    const flag = (planId, id, name) =>
      d.behaviorInputs.push({ planId, id, name, kind: 'flag', scope: 'local', value: false });
    const go = (plan, id, from, to, on, extra = {}) =>
      d.transitions.push({
        machineId: plan + '-chart',
        id,
        from,
        to,
        priority: 50,
        order: d.transitions.length + 1,
        condition: 'always',
        ...(typeof on === 'number' ? { trigger: 'timeout', seconds: on } : { trigger: 'event', eventId: on }),
        ...extra
      });
    const step = (id, stateId, kind, extra) =>
      d.behaviorSteps.push({ id, stateId, kind, when: 'enter', order: 1, ...extra });
    const need = (inputId) => ({ condition: 'compare', inputId, op: 'eq', value: true });
    chart('hatch', '水密门通电与封锁', 'closed', 'door');
    states('hatch', [
      ['closed', '关闭'],
      ['opening', '开门中'],
      ['passable', '通行'],
      ['locked', '封锁']
    ]);
    flag('hatch', 'energized', '已供电');
    event('hatch', 'try-door', '请求开门');
    event('hatch', 'seal-door', '封锁命令', 'wreck.alarm');
    event('hatch', 'reset-door', '解除封锁');
    go('hatch', 'powered-open', 'closed', 'opening', 'try-door', need('energized'));
    go('hatch', 'finish-open', 'opening', 'passable', 1);
    for (const from of ['closed', 'opening', 'passable'])
      go('hatch', 'seal-' + from, from, 'locked', 'seal-door', { priority: 90 });
    go('hatch', 'reset-lock', 'locked', 'closed', 'reset-door');

    chart('lure', '诱饵有效期', 'silent', 'bait');
    states('lure', [
      ['silent', '待投放'],
      ['ringing', '发声'],
      ['spent', '失效']
    ]);
    event('lure', 'cast', '投入诱饵');
    go('lure', 'start-bait', 'silent', 'ringing', 'cast');
    go('lure', 'end-bait', 'ringing', 'spent', 1.5);
    for (const a of d.behaviorSenses.filter((v) => v.kind === 'sound'))
      Object.assign(a, { targetState: '发声', gradual: false, ttl: 1, loss: 0 });
    chart('treasure', '遗物宝箱与警报', 'sealed', 'relic');
    states('treasure', [
      ['sealed', '上锁'],
      ['unsealed', '已开启']
    ]);
    flag('treasure', 'has-key', '持有舱室钥匙');
    event('treasure', 'try-relic', '尝试开箱');
    event('treasure', 'siren', '开箱警报', 'wreck.alarm');
    go('treasure', 'open-relic', 'sealed', 'unsealed', 'try-relic', need('has-key'));
    step('sound-alarm', 'unsealed', 'emit', { inputId: 'siren', receiver: 'all' });
    event('lamp', 'flash', '收到警报', 'wreck.alarm');
    states('lamp', [['flashing', '警戒闪烁']]);
    B.find(d.states, 'flashing').x = 270;
    go('lamp', 'signal-diver', 'lamp-active', 'flashing', 'flash');
    d.behaviorChannels.push({
      id: 'acknowledge-alarm',
      planId: 'lamp',
      name: '交互',
      stateId: 'flashing',
      mode: 'exclusive',
      priority: 90
    });
    step('interrupt-opening', 'open-active', 'stop', { when: 'interrupt', runPlanId: 'open' });
    go('lamp', 'steady', 'flashing', 'lamp-active', 2);

    const planId = 'watch',
      sceneId = 'hold',
      caseId = 'collect';
    d.behaviorScenes.push({
      planId,
      id: sceneId,
      name: '货舱 · 取得遗物',
      order: 3,
      mode: 'space',
      width: 32,
      height: 18,
      grid: 1,
      unit: '米',
      seed: '274',
      delta: 0.1
    });
    const actor = (id, name, capsuleId, x, y, solutionId) =>
      d.behaviorObjects.push({
        id,
        name,
        sceneId,
        planId,
        order: d.behaviorObjects.length + 1,
        capsuleId,
        x,
        y,
        ...(solutionId ? { kind: 'actor', solutionId } : { kind: 'player' })
      });
    actor('gate', '货舱水密门', 'door', 19, 8, 'hatch');
    actor('decoy', '声响诱饵', 'bait', 11, 11, 'lure');
    actor('chest', '遗物宝箱', 'relic', 13, 9, 'treasure');
    actor('swimmer', '潜水员', 'diver', 24, 9);
    actor('scout', '巡游鱼 01', 'fish', 8, 9, 'watch');
    actor('partner', '巡游鱼 02', 'fish', 9, 12, 'shy-watch');
    const signal = (time, receiverId, name, row) =>
      d.behaviorSignals.push({
        id: 'hold-' + d.behaviorSignals.length,
        sceneId,
        planId,
        time,
        receiverId,
        name,
        order: d.behaviorSignals.length + 1,
        ...(typeof row === 'string' ? { kind: 'event', eventId: row } : row)
      });
    signal(0.2, 'gate', '断电时尝试开门', 'try-door');
    signal(0.5, 'gate', '恢复供电', { kind: 'value', inputId: 'energized', value: true });
    signal(1, 'gate', '打开水密门', 'try-door');
    signal(1.5, 'decoy', '投放诱饵', 'cast');
    signal(3, 'chest', '没有钥匙时尝试开箱', 'try-relic');
    signal(3.5, 'partner', '02 号暂时被遮挡', {
      kind: 'sense',
      senseId: 'shy-eyes',
      subjectId: 'swimmer',
      value: false
    });
    signal(4, 'swimmer', '游到宝箱旁', { kind: 'position', x: 13, y: 9 });
    signal(4.3, 'partner', '02 号亲眼发现潜水员', {
      kind: 'sense',
      senseId: 'shy-eyes',
      subjectId: 'swimmer',
      value: true
    });
    signal(4.5, 'chest', '插入钥匙', { kind: 'value', inputId: 'has-key', value: true });
    signal(5, 'chest', '开启宝箱', 'try-relic');
    signal(6, 'swimmer', '游出视野', { kind: 'position', x: 25, y: 9 });
    signal(6, 'partner', '02 号失去目标', {
      kind: 'sense',
      senseId: 'shy-eyes',
      subjectId: 'swimmer',
      value: false
    });
    signal(7, 'gate', '封锁期间尝试开门', 'try-door');
    signal(8, 'partner', '02 号回到巡逻线', 'shy-arrived');
    signal(9, 'gate', '解除封锁', 'reset-door');
    signal(11, 'scout', '01 号回到巡逻线', 'arrived');

    d.behaviorCases.push({
      id: caseId,
      planId,
      sceneId,
      name: '取得遗物后，舱门封锁、两鱼分头返回',
      duration: 12,
      seed: '274',
      order: 5
    });
    const expect = (actorId, name, kind, fields) =>
      d.behaviorExpectations.push({
        id: 'hold-check-' + d.behaviorExpectations.length,
        planId,
        caseId,
        actorId,
        name,
        kind,
        order: d.behaviorExpectations.length + 1,
        ...fields
      });
    const at = (actorId, time, stateId, name) => expect(actorId, name, 'at', { stateId, time });
    at('gate', 0.4, 'closed', '断电时无法开门');
    at('gate', 1.5, 'opening', '供电后开门需要时间');
    at('gate', 2.1, 'passable', '一秒后可以通行');
    at('decoy', 2, 'ringing', '诱饵在发声');
    expect('scout', '01 号锁定诱饵', 'target', { time: 2, targetId: 'decoy' });
    at('decoy', 3.1, 'spent', '诱饵失效');
    expect('scout', '失效后改为追踪潜水员', 'target', { time: 4.1, targetId: 'swimmer' });
    expect('partner', '同伴报告了目标', 'target', { time: 4.1, targetId: 'swimmer' });
    at('scout', 5.5, 'chase', '潜水员仍在视野内');
    at('chest', 3.1, 'sealed', '无钥匙时宝箱保持上锁');
    at('chest', 5.1, 'unsealed', '有钥匙时打开宝箱');
    expect('chest', '宝箱向全场发出警报', 'emit', { eventId: 'siren' });
    at('gate', 7.5, 'locked', '封锁期间无法重开');
    at('gate', 9.1, 'closed', '解锁后保持关闭');
    expect('swimmer', '游泳、照明、开箱并行', 'parallel', { time: 4, plans: ['dive', 'lamp', 'open'] });
    at('swimmer', 5.1, 'flashing', '收到警报切换灯光');
    expect('swimmer', '警报后仍能游泳和照明', 'parallel', { time: 5.5, plans: ['dive', 'lamp'] });
    expect('swimmer', '警报后不再进入开箱', 'never', { stateId: 'open-active', start: 5.1, end: 12 });
    expect('scout', '普通型调查、追踪、搜索后返回', 'order', {
      states: ['patrol', 'investigate', 'chase', 'search', 'back', 'patrol']
    });
    expect('partner', '胆小型调查、逃离后返回', 'order', {
      states: ['shy-patrol', 'shy-investigate', 'flee', 'shy-back', 'shy-patrol']
    });

    // Keep intentional faults in an unbound plan, away from the runnable scenes.
    chart('fault', '反例 · 迟到的计时与递归调用', 'waiting');
    states('fault', [
      ['waiting', '等待'],
      ['left', '已离开']
    ]);
    event('fault', 'late', '迟到的警报');
    go('fault', 'leave-soon', 'waiting', 'left', 1);
    step('uncanceled', 'waiting', 'timer', {
      waitEventId: 'late',
      seconds: 2,
      timerPolicy: 'keep',
      text: '离开也会触发'
    });
    step('recursive', 'left', 'call', { targetId: 'fault-chart' });
    const machineId = 'fault-rules';
    d.machines.push({
      id: machineId,
      planId: 'fault',
      name: '反例 · 永远选不到的规则',
      kind: 'rules',
      policy: 'first'
    });
    d.behaviorColumns.push(
      { id: 'if-alarm', name: '收到警报', machineId, order: 1, role: 'in', itemType: 'flag' },
      { id: 'on-alarm', name: '响应', machineId, order: 2, role: 'out', itemType: 'text' }
    );
    for (const [i, id] of ['first-hit', 'hidden'].entries()) {
      const name = i ? '逃离' : '追踪';
      d.behaviorRows.push({ machineId, id, name, order: i + 1 });
      for (const [columnId, literal] of [
        ['if-alarm', true],
        ['on-alarm', name]
      ])
        d.behaviorCells.push({ machineId, id: id + '-' + columnId, rowId: id, columnId, literal, test: 'eq' });
    }
    return d;
  };
})();

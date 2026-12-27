'use strict';
(() => {
  const B = window.SB;
  B.testSample = () => {
    const d = B.labSample();
    d.name = '沉船打捞 · 异响响应验证';
    d.source = 'kapsule-behavior-verification';
    const planId = 'watch',
      actorId = 'sound-01';
    d.behaviorCases = [
      { id: 'cycle', planId, sceneId: 'sound', name: '巡游鱼返回航线', order: 1, duration: 12, seed: '274' },
      { id: 'wrong', planId, sceneId: 'sound', name: '反例 · 过早返回', order: 2, duration: 6, seed: '274' },
      { id: 'check', planId, sceneId: 'wreck', name: '断桅后的可读性', order: 3, duration: 7, seed: '274' },
      { id: 'incomplete', planId, sceneId: 'sound', name: '反例 · 缺少位置', order: 4, duration: 2 }
    ];
    const test = (id, name, kind, fields, caseId = 'cycle') => ({
      id,
      planId,
      caseId,
      actorId,
      name,
      kind,
      ...fields
    });
    d.behaviorExpectations = [
      test('loop-path', '完整巡逻循环', 'order', {
        states: ['patrol', 'investigate', 'chase', 'search', 'back', 'patrol']
      }),
      test('max-time', '听见异响后半秒内调查', 'response', {
        eventId: 'heard',
        stateId: 'investigate',
        time: 0.5
      }),
      test('fish-target', '发现潜水员', 'target', { time: 4, targetId: 'sound-player' }),
      test('stay', '追踪持续 2 秒', 'duration', { stateId: 'chase', time: 2, jitter: 0.1 }),
      test('no-return', '第 5 秒仍在追踪', 'at', { time: 5, stateId: 'chase' }),
      test('tree-result', '判断是否接近声源', 'node', { nodeId: 'check-noise', value: 'success' }),
      test('rule-in', '命中范围内规则', 'rule', { rowId: 'inside' }),
      test('times', '调查一次', 'value', { inputId: 'investigations', value: 1, time: 5 }),
      test('together', '游泳和照明并行', 'parallel', {
        actorId: 'sound-player',
        time: 1,
        plans: ['dive', 'lamp']
      }),
      test('wrong-state', '第 5 秒已返回', 'at', { stateId: 'back', time: 5 }, 'wrong'),
      test('look', '失去视野的原因是否容易辨认？', 'manual', { actorId: 'wreck-01' }, 'check'),
      test('missing', '到达指定位置', 'position', { time: 2 }, 'incomplete')
    ].map((v, i) => ({ ...v, order: i + 1 }));
    d.behaviorBreaks = [
      {
        id: 'break-spot',
        name: '发现玩家',
        kind: 'transition',
        planId,
        sceneId: 'sound',
        actorId,
        transitionId: 'spot',
        enabled: false,
        once: true
      }
    ];
    d.behaviorExperiments = [
      {
        id: 'matrix',
        planId,
        name: '听觉范围与鱼型',
        caseIds: ['cycle'],
        actorId,
        plans: ['watch', 'shy-watch'],
        seeds: ['274', '275'],
        repeats: 1,
        inputId: 'limit',
        values: [4, 10],
        trackId: 'chase'
      },
      { id: 'four-verdicts', planId, name: '核对四种结论', caseIds: d.behaviorCases.map((c) => c.id) }
    ];
    return d;
  };
})();

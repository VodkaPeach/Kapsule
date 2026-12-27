'use strict';
(() => {
  const B = window.SB;
  B.labSample = () => {
    const d = B.advanced();
    d.name = '沉船打捞 · 异响与追踪';
    d.source = 'kapsule-behavior-lab';
    d.behaviorScenes = [];
    d.behaviorObjects = [];
    d.behaviorSignals = [];
    for (const prefix of ['', 'shy-']) {
      B.find(d.transitions, prefix + 'timeout').seconds = 3;
      B.find(d.states, prefix + 'investigate').description = '在声源附近停留 3 秒。';
    }
    for (const [id, name, mode] of [
      ['sound', '异响之后 · 定时输入', 'logic'],
      ['wreck', '断桅遮挡 · 空间测试', 'space']
    ]) {
      const shared = { sceneId: id, planId: 'watch' };
      d.behaviorScenes.push({
        id,
        name,
        order: d.behaviorScenes.length + 1,
        planId: 'watch',
        mode,
        width: 32,
        height: 18,
        grid: 1,
        unit: '米',
        seed: '274',
        delta: 0.1
      });
      const add = (key, name, kind, x, y, fields = {}) => {
        const obj = {
          id: id + '-' + key,
          ...shared,
          name,
          kind,
          x,
          y,
          order: d.behaviorObjects.length + 1,
          ...fields
        };
        d.behaviorObjects.push(obj);
        return obj.id;
      };
      const fish = add('01', '巡游鱼 01', 'actor', 8, 9, { capsuleId: 'fish', solutionId: 'watch' });
      const diver = add('player', '潜水员', 'player', mode === 'logic' ? 13 : 22, 9, {
        capsuleId: 'diver',
        speed: 4
      });
      const signal = (key, name, time, kind, fields) =>
        d.behaviorSignals.push({
          id: id + '-' + key,
          ...shared,
          name,
          kind,
          receiverId: fish,
          time,
          order: d.behaviorSignals.length + 1,
          ...fields
        });
      signal('noise', '听见异响', 2, 'event', {
        eventId: 'heard',
        payload: { 强度: 2, 声源位置: { x: 12, y: 8 } }
      });
      if (mode === 'logic') {
        signal('seen', '发现玩家', 4, 'sense', { senseId: 'eyes', subjectId: diver, value: true });
        signal('lost', '失去目标', 6, 'sense', { senseId: 'eyes', subjectId: diver, value: false });
        signal('away', '潜水员游远', 6.1, 'position', { receiverId: diver, x: 25, y: 9 });
        signal('home', '到达路线', 11, 'event', { eventId: 'arrived' });
      } else {
        add('wall', '断桅', 'wall', 15, 9, { w: 0.6, h: 5, blockSight: true, blockMove: true });
        add('hull', '残骸', 'obstacle', 23, 4, { w: 5, h: 2, angle: 12 });
        add('zone', '返回点', 'zone', 5, 9, { w: 3, h: 4, receiverId: fish, eventId: 'arrived' });
        const routeId = add('line', '船尾巡逻线', 'route', 7, 14, {
          points: [
            [7, 14],
            [20, 14],
            [26, 12],
            [20, 14]
          ],
          loop: true
        });
        add('02', '巡游鱼 02', 'actor', 7, 14, {
          capsuleId: 'fish',
          solutionId: 'shy-watch',
          routeId,
          speed: 1.5,
          loop: true
        });
        signal('enter', '游入视野', 4, 'position', { receiverId: diver, x: 13, y: 9 });
        signal('hide', '躲到断桅后', 6, 'position', { receiverId: diver, x: 15.8, y: 9 });
      }
      signal('preset', '再来一次异响', 0, 'event', { eventId: 'heard', preset: true, payload: { 强度: 1 } });
    }
    return d;
  };
})();

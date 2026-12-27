'use strict';
(() => {
  const U = window.UID;
  U.diveFeedback = (c, { flow, pack, alert, warning, meter, sources, base }) => {
    const d = c.design,
      tr = (channel, name, duration, more = {}) => ({
        id: U.uid(),
        channel,
        name,
        delay: 0,
        duration,
        clock: 'ui',
        strength: 1,
        ...more
      });
    const rule = (name, trigger, tracks, more = {}) =>
      U.create(d.uiFeedback, name, { trigger, tracks, ...more });
    const pickup = { group: '拾取提示', priority: 1, text: '获得废金属', policy: 'merge' };
    const warn = U.create(d.uiMotions, '缺氧横幅出现', {
      ease: 'slowOut',
      duration: 0.5,
      frames: [
        { at: 0, values: { y: 15, alpha: 82 } },
        { at: 0.7, values: { y: -2, alpha: 100 } },
        { at: 1, values: { y: 0, alpha: 100 } }
      ]
    });
    rule(
      '缺氧告警',
      'open',
      [
        tr('motion', '告警横幅', 0.5, { motionId: warn.id, targets: [U.motionTarget(c, warning)] }),
        tr('screen', '视野边缘', 2.5, { delay: 0.25, effect: 'shade', color: '#be2428', strength: 0.85 }),
        tr('sound', '低氧警报', 0.8, {
          delay: 0.35,
          important: true,
          policy: 'preempt',
          group: '提示音',
          cooldown: 2,
          text: '氧气不足',
          direction: '四周',
          strength: 0.65
        }),
        tr('haptic', '短促双振', 0.75, {
          delay: 0.5,
          group: '手柄',
          wave: 'double',
          cooldown: 3,
          strength: 0.42,
          policy: 'preempt'
        }),
        tr('camera', '轻微推近', 1.6, { delay: 0.7, effect: 'zoom', strength: 0.12 })
      ],
      { pageId: alert.id, priority: 90, important: true }
    );
    rule(
      '普通拾取',
      'event',
      [
        tr('message', '拾取计数', 2.2, pickup),
        tr('sound', '金属轻响', 0.34, { group: '提示音', policy: 'drop', cooldown: 0.7, strength: 0.45 }),
        tr('haptic', '短振', 0.24, {
          group: '手柄',
          policy: 'drop',
          cooldown: 1,
          wave: 'fall',
          strength: 0.25
        })
      ],
      { event: '拾取废金属' }
    );
    rule(
      '稀有遗物',
      'event',
      [
        tr('message', '遗物名称', 2.5, {
          ...pickup,
          text: '获得鎏金罗盘',
          policy: 'queue',
          ttl: 8,
          important: true,
          priority: 30,
          color: '#f6ba50'
        })
      ],
      { event: '拾取遗物', important: true }
    );
    rule(
      '紧急提示',
      'event',
      [
        tr('message', '立即补氧', 2, {
          ...pickup,
          text: '请立即补氧',
          priority: 90,
          policy: 'preempt',
          important: true,
          color: '#ff7c66'
        })
      ],
      { event: '缺氧', important: true }
    );
    rule(
      '仓库菜单',
      'open',
      [
        tr('motion', '选项依次出现', 0.5, {
          preset: 'slide',
          timing: 'stagger',
          step: 0.22,
          targets: base.nodes.slice(1).map((n) => U.motionTarget(c, n))
        }),
        tr('screen', '背景渐暗', 1.5, { effect: 'tint', strength: 0.28, color: '#071523' })
      ],
      { pageId: base.id }
    );
    U.create(d.uiRoutes, '使用补氧瓶', {
      trigger: 'action',
      flowId: flow.id,
      capsuleId: sources['补氧瓶'],
      effect: 'request',
      request: '使用补氧瓶'
    });
    U.create(d.uiRoutes, '补氧成功', {
      trigger: 'result',
      flowId: flow.id,
      request: '使用补氧瓶',
      result: 'success',
      effect: 'event',
      text: '已补氧'
    });
    U.create(d.uiRoutes, '补氧失败', {
      trigger: 'result',
      flowId: flow.id,
      request: '使用补氧瓶',
      result: 'failure',
      effect: 'tip',
      text: '氧气瓶不可用'
    });
    U.create(d.uiLessons, '首次补氧', {
      flowId: flow.id,
      repeat: 'unfinished',
      interrupt: 'resume',
      steps: [
        {
          id: U.uid(),
          name: '查看氧气表',
          complete: 'read',
          text: '氧气不足时，留意左上角的余量。',
          target: { displayId: meter.id },
          mask: true,
          arrow: true,
          skip: true
        },
        {
          id: U.uid(),
          name: '使用补氧瓶',
          complete: 'result',
          request: '使用补氧瓶',
          text: '在快捷栏使用补氧瓶。',
          capsuleId: sources['补氧瓶'],
          mask: true,
          arrow: true,
          only: true,
          independent: true,
          skip: true
        }
      ]
    });
  };
})();

'use strict';
(() => {
  const U = window.UID;
  function diveFlow(state, devices, sources, meter, ids) {
    const c = U.context(state, ids),
      d = c.design;
    const flow = U.create(d.uiFlows, '水下背包', { nodes: [] });
    const pack = U.createPage(c, '背包', 'panel', {
      time: 'run',
      input: 'allow',
      allow: [{ capsuleId: sources['补氧瓶'] }],
      navigation: [{ nav: 'back', capsuleId: sources['背包'] }]
    });
    const detail = U.createPage(c, '遗物详情', 'panel', { under: 'keep' });
    const confirm = U.createPage(c, '丢弃确认', 'popup', { group: '确认', priority: 20 });
    const alert = U.createPage(c, '缺氧告警', 'alert', { priority: 80 });
    const base = U.createPage(c, '基地仓库', 'page', { time: 'pause' });
    for (const [p, x, y] of [
      [null, 42, 135],
      [base, 42, 344],
      [pack, 324, 135],
      [detail, 606, 135],
      [confirm, 606, 344],
      [alert, 324, 540]
    ])
      U.attachPage(flow, p, x, y);
    function node(p, type, label, x, y, w, h, more = {}) {
      const n = Object.assign(
        U.createNode(type, devices, x, y),
        { pageId: p.id, label, w, h, hitW: w, hitH: h },
        more
      );
      p.nodes.push(n);
      return n;
    }
    function panel(page, x, y, w, h, color = '#0a2234') {
      node(page, '矩形面板', page.name + '底板', x, y, w, h, {
        color,
        stroke: 1.4,
        line: '#769eb7',
        radius: 17,
        alpha: 97,
        shadow: true
      });
    }
    const text = (page, label, x, y, w, font, color = '#eafaff') =>
      node(page, '文字', label, x, y, w, font * 1.5, { color, font });
    const button = (page, label, x, y, w, cancel = false, color = '#99f0ef') =>
      node(page, '按钮', label, x, y, w, 50, { interaction: { focus: true, cancel }, font: 19, color });
    const link = (name, trigger, from, effect, target, extra = {}) =>
      U.create(d.uiRoutes, name, {
        flowId: flow.id,
        trigger,
        effect,
        ...(from ? { fromPageId: from.id } : {}),
        ...(target ? { targetPageId: target.id } : {}),
        ...extra
      });
    const press = (n, name, effect, target, extra = {}) =>
      link(name, 'click', U.pageOf(c, n.pageId), effect, target, { nodeId: n.id, ...extra });
    panel(pack, 515, 362, 570, 430);
    text(pack, '随身背包', 335, 196, 160, 27);
    text(pack, '6 / 8 格', 715, 197, 120, 19, '#a5d9e3');
    node(pack, '线条', '背包分隔线', 515, 232, 506, 1.2, { color: '#35546b' });
    const tray = node(pack, '容器', '物品网格', 515, 352, 506, 196, {
      color: '#0a2234',
      stroke: 0,
      arrange: { mode: 'grid', columns: 4, gap: 12, align: 'center', clip: true }
    });
    const slots = ['补氧瓶', '医疗包', '遗物', '探照灯', '维修工具', '声呐', '', ''].map((v, i) => {
      const n = node(
        pack,
        '物品格',
        v || '空格 ' + (i + 1),
        315 + (i % 4) * 130,
        300 + Math.floor(i / 4) * 104,
        114,
        92,
        {
          slotIndex: i + 1,
          sample: v,
          parentId: tray.id,
          ...(sources[v] ? { capsuleId: sources[v] } : {}),
          font: 17,
          line: i === 2 ? '#f1bb5b' : '#54738c',
          color: i === 2 ? '#ffda93' : '#bceaf2',
          interaction: { focus: !!v, disabled: !v }
        }
      );
      if (i !== 2 && v) press(n, '查看' + v, 'tip', null, { text: v + ' · 可在快捷栏使用' });
      return n;
    });
    text(pack, '选中遗物查看详情', 411, 510, 287, 17, '#a5c6d9');
    press(button(pack, '收起背包', 693, 510, 158), '收起', 'back');
    link('打开背包', 'action', null, 'open', pack, { capsuleId: sources['背包'] });
    link('查看背包', 'event', null, 'open', pack, { event: '打开背包' });
    link('回到基地', 'event', null, 'open', base, { event: '进入基地' });
    panel(base, 640, 360, 486, 260);
    text(base, '基地仓库', 640, 290, 352, 30);
    text(base, '在基地可出售打捞物', 640, 349, 364, 18, '#a9cbde');
    press(button(base, '整理背包', 640, 419, 196), '整理背包', 'open', pack);
    press(slots[2], '水下查看遗物', 'open', detail, { originPageId: '' });
    press(slots[2], '基地出售遗物', 'request', null, { originPageId: base.id, request: '出售遗物' });
    for (const result of ['success', 'failure'])
      link(result === 'success' ? '已售出' : '未售出', 'result', pack, 'tip', null, {
        result,
        request: '出售遗物',
        text: result === 'success' ? '已售出遗物' : '未售出，请稍后再试'
      });
    panel(detail, 973, 362, 301, 430);
    text(detail, '鎏金罗盘', 973, 210, 248, 25, '#ffda93');
    text(detail, '沉船遗物   ·   0.4 kg', 973, 253, 248, 17, '#a5c6d9');
    node(detail, '罗盘', '罗盘刻度', 973, 318, 249, 46);
    text(detail, '指针仍然指向北方。', 973, 387, 276, 18);
    press(button(detail, '丢弃', 973, 459, 229, false, '#ffada2'), '请求丢弃', 'open', confirm);
    press(button(detail, '返回背包', 973, 523, 229), '返回背包', 'back');
    panel(confirm, 640, 362, 469, 232, '#112e43');
    text(confirm, '丢弃鎏金罗盘？', 640, 302, 400, 26);
    text(confirm, '丢弃后无法找回。', 640, 352, 385, 18, '#c0dbe4');
    press(button(confirm, '确认丢弃', 544, 418, 169, false, '#ff9688'), '确认丢弃', 'request', null, {
      request: '丢弃遗物'
    });
    press(button(confirm, '取消', 736, 418, 169, true), '取消丢弃', 'back');
    link('丢弃成功', 'result', confirm, 'close', null, {
      result: 'success',
      request: '丢弃遗物',
      closeCount: 2
    });
    link('丢弃失败', 'result', confirm, 'tip', null, {
      result: 'failure',
      request: '丢弃遗物',
      text: '未能丢弃，遗物仍在背包里'
    });
    const warning = node(alert, '提示', '氧气不足', 640, 111, 344, 55, {
      sample: '氧气不足，请尽快补氧',
      color: '#ff9285',
      font: 22,
      line: '#ff8072',
      anchor: 1,
      stroke: 2
    });
    link('触发缺氧', 'event', null, 'open', alert, { event: '缺氧', anyPage: true });
    link('解除告警', 'event', null, 'close', alert, { event: '已补氧', anyPage: true });
    for (const rule of meter.states.slice(1))
      link(rule.name + '告警', 'state', null, 'open', alert, {
        displayId: meter.id,
        stateId: rule.id,
        phase: 'enter',
        anyPage: true
      });
    link('氧气恢复', 'state', null, 'close', alert, {
      displayId: meter.id,
      stateId: meter.states[1].id,
      phase: 'leave',
      anyPage: true,
      when: [U.condition('percent', 'ge', 20)]
    });
    const low = d.uiPreviews.find(
      (o) => o.name === '背包打开时缺氧' && o.overrides?.[0].displayId === meter.id
    );
    if (low) low.stack = [{ pageId: pack.id }, { pageId: alert.id }];
    ids.flowId = flow.id;
    U.diveFeedback?.(c, { flow, pack, detail, confirm, alert, warning, slots, base, meter, sources });
  }
  U.diveFlow = diveFlow;
})();

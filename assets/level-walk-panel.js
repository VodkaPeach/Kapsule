'use strict';
(() => {
  const L = window.LD,
    { esc } = K;
  const {
    btn,
    ib,
    primary,
    row,
    note,
    section,
    divider,
    dismiss,
    select,
    field,
    check,
    on,
    pairs,
    clock,
    fmt
  } = L;
  const short = (k, title, list, value) => select(k, title, list, value, '', true);
  const modes = [
    ['route', '路线走查'],
    ['free', '自由走查'],
    ['topology', '拓扑走查']
  ];
  const views = [
    ['god', '策划全知'],
    ['player', '当前视野'],
    ['fog', '探索迷雾'],
    ['dual', '双视角']
  ];
  const stat = (a, b, warn = false) =>
    '<div class="ld-walk-stat' +
    (warn ? ' ld-warning' : '') +
    '"><span>' +
    esc(a) +
    '</span><strong>' +
    esc(b) +
    '</strong></div>';
  const text = (value) =>
    typeof value === 'number'
      ? fmt(value, 2)
      : typeof value === 'boolean'
        ? value
          ? '是'
          : '否'
        : String(value);
  const area = (w) => (w.q.exited ? '已撤离' : w.q.areaId ? w.name(w.q.areaId) : '区域外');
  function toolbar(e, p) {
    const { w } = p;
    const trips = e.journeys().filter((a) => a.enabled !== false);
    return (
      short('walkMode', '走查方式', w.journey ? modes : modes.slice(1), p.mode) +
      short('walkView', '观察模式', views, p.view) +
      '<span class="ld-fill"></span>' +
      (trips.length ? short('walkJourney', '路线方案', pairs(trips), w.journey?.id) : '') +
      (e.players().length ? short('walkPlayer', '玩家模型', pairs(e.players()), w.model.id) : '') +
      btn('closeDock', '退出走查', 'close', '', 'ld-launch', '退出走查')
    );
  }
  function options(p) {
    return (
      '<span class="ld-live-place"></span><span class="ld-live-resources"></span><span class="ld-fill"></span>' +
      (p.w.model.modes.length > 1
        ? short('walkMovement', '移动方式', pairs(p.w.model.modes), p.w.q.mode)
        : '') +
      ib('walkFocus', 'pin', '定位玩家') +
      ib('walkFit', 'fit', '查看整层') +
      ib('walkSettings', 'sliders', '种子与显示选项')
    );
  }
  function steps(p) {
    const { w } = p;
    const route = w.journey;
    const title = route?.name || '自由探索';
    const hint =
      p.mode === 'route'
        ? '按方案推进。到达无法通过的位置会暂停。'
        : p.mode === 'topology'
          ? '选择当前区域内的交互或通路。通行用时按通路成本计算。'
          : '点击平面或按 WASD、方向键移动，按 E 交互。拖动平面可以平移。';
    return (
      divider('路线方案', dismiss()) +
      '<div class="ld-scroll ld-padded ld-walk-list"><strong>' +
      esc(title) +
      '</strong>' +
      note(hint) +
      (route
        ? route.steps
            .map(
              (s, i) =>
                '<button type="button" data-ld="walkStep" data-val="' +
                i +
                '" title="回看已走过的步骤"><span>' +
                (i + 1) +
                '</span>' +
                esc(L.stepLabel(s, p.choices)) +
                '</button>'
            )
            .join('')
        : '') +
      '<div class="ld-dock-row">' +
      btn('trips', '管理方案与模型', 'list') +
      '</div></div>'
    );
  }
  function prompt(p) {
    const { w } = p,
      q = w.q,
      a = q.pending;
    if (a) {
      const manual = a.kind === 'manual' || a.kind === 'plan';
      return (
        '<div class="ld-walk-decision" role="alert"><strong>' +
        esc(a.title) +
        '</strong> ' +
        esc(a.text || '') +
        (a.options
          ? a.options.map((o, i) => btn('walkAnswer', o.label, 'arrow', i)).join('')
          : primary('walkAnswer', manual ? '已手动处理' : '满足', 'check', 'yes') +
            btn('walkAnswer', manual ? '跳过' : '不满足', 'close', 'no')) +
        '</div>'
      );
    }
    if (q.exited)
      return (
        '<strong class="ld-walk-success">已撤离 · ' + clock(q.t) + ' · ' + fmt(q.distance, 1) + ' 米</strong>'
      );
    const { uses, ways } = w.options(p.mode);
    const enabled = ways.filter((v) => p.mode === 'topology' || (!v.reason && v.type === 'portal'));
    let h = uses.map((a) => primary('walkUse', a.label, 'event', a.id)).join('');
    for (const a of enabled) h += way(a);
    if (q.block) h = '<span class="ld-warning">' + esc(q.block) + '</span>' + h;
    if (!h) {
      const help =
        p.mode === 'route'
          ? q.finished
            ? '方案已结束。可切换到自由走查继续。'
            : '第 ' +
              (q.pc + 1) +
              ' / ' +
              w.journey.steps.length +
              ' 步 · ' +
              L.stepLabel(w.journey.steps[q.pc], p.choices)
          : p.mode === 'topology'
            ? '此处没有通路。切换到自由走查可以移入区域。'
            : L.compact()
              ? '轻点目标移动，拖动地图平移。'
              : '点击目标或按 WASD 移动，按 E 交互。';
      h = '<span>' + esc(help) + '</span>';
    }
    return h;
  }
  function way(a) {
    return btn(
      a.type === 'portal' ? 'walkPortal' : 'walkPassage',
      a.label + (a.reason ? ' · ' + a.reason : a.cost ? ' · ' + fmt(a.cost) + ' 秒' : ''),
      a.reason ? 'lock' : 'arrow',
      a.id,
      '',
      a.name + (a.condition ? ' · ' + a.condition : ''),
      a.reason ? 'disabled' : ''
    );
  }
  function logs(p, n = 8) {
    const { w } = p,
      q = w.q;
    return w.log
      .slice(Math.max(0, q.logEnd - n), q.logEnd)
      .reverse()
      .map(
        (r, i) =>
          '<button type="button" data-ld="walkLog" data-val="' +
          (q.logEnd - i - 1) +
          '" title="回到这一刻"><time>' +
          clock(r.t) +
          '</time>' +
          esc(r.text) +
          '</button>'
      )
      .join('');
  }
  function gauges(p) {
    const { w } = p,
      q = w.q,
      view = w.observe();
    return (
      stat(w.level.name, w.floor.name) +
      stat('所在区域', area(w)) +
      stat('移动距离', fmt(q.distance, 1) + ' 米') +
      [...q.resources].map(([k, v]) => stat(k, text(v), v <= 0)).join('') +
      (view.risks.length ? stat('进入视野', view.risks.map((a) => a.name).join('、'), true) : '') +
      view.audio
        .map((v) =>
          stat('听到 · ' + v.name, fmt(v.distance, 1) + ' ' + w.level.unit + ' · ' + fmt(v.angle, 0) + '°')
        )
        .join('')
    );
  }
  function behaviorStatus(w) {
    if (!w.joint) return '';
    return w.joint
      .status()
      .filter((a) => a.active && a.floorId === w.q.floorId)
      .map((a) =>
        section(
          a.name,
          a.rows
            .map(
              (r) =>
                stat(r.plan, r.state) +
                (r.target ? stat('当前目标', r.target) : '') +
                r.timers.map((t) => stat(t.name || '行为计时', clock(t.left))).join('')
            )
            .join('') +
            (a.mode ? stat('移动', a.mode) : '') +
            (a.outcome ? stat('移动结果', a.outcome) : '') +
            stat('当前位置', fmt(a.x, 1) + '，' + fmt(a.y, 1)),
          true
        )
      )
      .join('');
  }
  function details(p) {
    const { w } = p,
      q = w.q,
      { uses, ways } = w.options(p.mode);
    const entries = (m, name = (x) => x) => [...m].map(([k, v]) => stat(name(k), text(v))).join('');
    const doors = w.d.passages.filter((a) => a.levelId === q.levelId && a.doorId);
    const manual = w
      .rules('custom')
      .map((r) => r.event.key)
      .filter(Boolean);
    if (w.joint)
      for (const [id, links] of w.joint.links) {
        const actor = w.joint.sim.actor(id);
        if (actor.levelId !== q.levelId || !actor.active) continue;
        for (const a of links) if (window.SB.inputLink(a) && w.joint.sim.run(actor, a.planId)) manual.push(a.key);
      }
    return (
      (['god', 'dual'].includes(p.view) ? behaviorStatus(w) : '') +
      section('随身物品', entries(q.items, (id) => w.maps.items.get(id)?.title) || note('空')) +
      section(
        '目标与状态',
        [...q.goals].map((k) => stat(k, '已达成')).join('') + entries(q.states) + entries(q.attributes) ||
          note('暂无状态')
      ) +
      (doors.length
        ? section(
            '通行状态',
            doors
              .map((a) =>
                stat(
                  a.name,
                  { open: '开启', closed: '关闭', locked: '上锁' }[q.paths.get(a.id)],
                  q.paths.get(a.id) !== 'open'
                )
              )
              .join('')
          )
        : '') +
      (w.ready
        ? section(
            '附近操作',
            uses.map((a) => btn('walkUse', a.label + ' · ' + a.objectName, 'event', a.id)).join('') +
              ways.map(way).join('') +
              btn('walkWait', '等待 1 秒', 'clock', '1') +
              btn('walkTurn', '转向', 'reset') +
              btn('walkCustom', '发送事件', 'event')
          )
        : '') +
      (q.queue.length
        ? section(
            '等待执行',
            q.queue
              .slice(0, 18)
              .map((a) => stat(w.maps.triggers.get(a.ruleId)?.name || '事件', clock(a.at)))
              .join('')
          )
        : '') +
      (manual.length ? note('自定义事件 · ' + [...new Set(manual)].join('、')) : '') +
      note('走查只改变本次推演。退出后恢复初始设计。')
    );
  }
  function right(p) {
    return (
      divider(p.w.model.name, dismiss()) +
      '<div class="ld-scroll ld-padded ld-walk-info"><div class="ld-walk-gauges">' +
      gauges(p) +
      '</div><div class="ld-live-info">' +
      details(p) +
      '</div></div>'
    );
  }
  function controls(e, p) {
    const { w } = p;
    return (
      '<div class="ld-playback">' +
      primary('walkPlay', '播放', 'play') +
      ib('walkRestart', 'reset', '重新开始') +
      '<input type="range" class="ld-seek" name="walkScrub" min="0" step="1" max="' +
      w.cursor +
      '" value="' +
      w.cursor +
      '" aria-label="走查历史"><output class="ld-mono">' +
      clock(w.q.t) +
      '</output>' +
      short('walkRate', '走查速度', L.rates, String(p.rate)) +
      '</div><div class="ld-walk-prompt">' +
      prompt(p) +
      '</div>' +
      '<div class="ld-walk-actions">' +
      ib('walkBack', 'back', '上一个事件', 'event') +
      ib('walkBack', 'left', '上一步') +
      short(
        'walkUnit',
        '单步单位',
        [
          ['operation', '操作'],
          ['event', '事件']
        ],
        p.unit
      ) +
      btn('walkNext', '下一步', 'right') +
      ib('walkNext', 'arrow', '下一个事件', 'event') +
      btn('walkSave', '存档点', 'bookmark', '', '', '添加临时存档点') +
      (w.checkpoints.length
        ? short(
            'walkRestore',
            '读取存档点',
            [['', '读取存档点'], ...w.checkpoints.map((s, i) => [String(i), s.name + ' · ' + clock(s.t)])],
            ''
          )
        : '') +
      btn('walkWait', '等 1 秒', 'clock', '1') +
      btn('walkAllLogs', '完整日志', 'list', '', '', '完整日志') +
      (e.walkExtra?.(p) || '') +
      '</div><div class="ld-walk-logs">' +
      logs(p) +
      '</div>'
    );
  }
  function settings(e, p, set) {
    const { w } = p;
    L.form(
      '走查选项',
      field('seed', '固定种子', w.seed, 'text', 'placeholder="沿用各生成器的设置"') +
        note('更换种子会从起点重新开始，清除本次历史和临时存档点。') +
        check('trail', '显示走过的路线', p.trail) +
        check('ranges', '显示感知范围', p.showRanges) +
        check('follow', '视图跟随玩家', p.follow) +
        note('走查时可以拖动画布，按 F 查看整层，空格键播放或暂停。'),
      (v, cmd, f) => set(v.seed, !!v.trail, !!v.ranges, !!v.follow),
      '应用'
    );
  }
  Object.assign(L, {
    walkPanel: { toolbar, options, steps, prompt, area, logs, gauges, details, right, controls, settings }
  });
})();

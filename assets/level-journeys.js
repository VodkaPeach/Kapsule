'use strict';
(() => {
  const L = window.LD,
    { esc } = K,
    { btn, ib, primary, row, note, item, section, block, optional, editDraft, choices, hook } = L;
  const move = (p, floorId) => ({
    id: L.id(),
    type: 'move',
    x: L.round(p[0], 5),
    y: L.round(p[1], 5),
    floorId
  });
  const label = (a, c) => {
    const name = (list, key) => list.find(([id]) => id === key)?.[1] || '未指定';
    const suffix = {
      move: '(' + L.fmt(a.x || 0) + ', ' + L.fmt(a.y || 0) + ')',
      route: name(c.routes, a.routeId),
      passage: name(c.passages, a.passageId),
      interact: name(c.objects, a.objectId),
      portal: name(c.portals, a.portalId),
      wait: (a.seconds || 0) + ' 秒',
      choice: a.label,
      activate: a.mode,
      custom: a.text
    };
    return [L.steps[a.type], suffix[a.type]].filter(Boolean).join(' · ');
  };
  function configure(e, old, points, copy) {
    const c = choices(e.sc),
      ui = e.ui;
    const empty = (t) =>
      t === 'move'
        ? move([e.camera().x, e.camera().y], ui.floorId)
        : {
            id: L.id(),
            type: t,
            ...(t === 'wait' ? { seconds: 1 } : t === 'choice' ? { options: [{ label: '', next: '' }] } : {})
          };
    const initial = old ||
      copy || {
        id: L.id(),
        levelId: ui.levelId,
        name: '玩家方案 ' + (c.journeys.length + 1),
        playerId: ui.playerId || c.players[0]?.[0] || '',
        steps: points?.length ? points.map((p) => move(p, ui.floorId)) : [empty('move')]
      };
    const draft = structuredClone(initial);
    if (copy) {
      draft.name += ' 副本';
      draft.id = L.id();
    }
    draft.enabled = draft.enabled !== false;
    function draw(a) {
      const { pick, num, text, flag, draft } = a;
      const steps = draft.steps;
      const names = steps.map((s, i) => [s.id, i + 1 + '. ' + label(s, c)]);
      const player = c.m.players.get(draft.playerId);
      const step = (s, i) => {
        const path = 'steps.' + i,
          p = path + '.';
        let r = pick(p + 'type', '步骤', L.steps, true);
        if (s.type === 'move')
          r +=
            pick(p + 'floorId', '空间层', optional(c.floors, '按当前层')) +
            num(p + 'x', 'X', 'required') +
            num(p + 'y', 'Y', 'required');
        if (s.type === 'route') r += pick(p + 'routeId', '已有路线', c.routes) + flag(p + 'reverse', '反向');
        if (s.type === 'wait') r += num(p + 'seconds', '等待（秒）', 'min="0" required');
        if (s.type === 'interact')
          r +=
            pick(p + 'objectId', '交互目标', c.objects) + pick(p + 'actionId', '动作胶囊', optional(c.items));
        if (s.type === 'passage') r += pick(p + 'passageId', '通路', c.passages);
        if (s.type === 'portal') r += pick(p + 'portalId', '跨关卡入口', c.portals);
        if (s.type === 'activate')
          r += player
            ? pick(p + 'mode', '移动方式', L.pairs(player.modes))
            : text(p + 'mode', '移动方式名称', 'required');
        if (s.type === 'custom') r += text(p + 'text', '手动操作', 'required');
        let body = row(r);
        if (s.type === 'choice') {
          body +=
            text(p + 'label', '选择提示') +
            s.options
              .map((_, j) => {
                const k = p + 'options.' + j;
                return row(
                  text(k + '.label', '选项', 'required'),
                  pick(k + '.next', '接着执行', names),
                  a.actions(k)
                );
              })
              .join('') +
            btn('addOption', '增加一个分支', 'add', path);
        }
        return item(i, body, row(ib('insertStep', 'add', '在后面插入', path), a.order(path)));
      };
      const tools = ['move', 'route', 'passage', 'interact', 'wait', 'choice'].map((t) =>
        btn('addStep', L.steps[t], 'add', t)
      );
      return (
        row(
          text('name', '方案名', 'required'),
          pick('playerId', '默认模型', optional(c.players, '按走查选择'), true),
          flag('enabled', '启用')
        ) +
        (draft.missing?.length ? note('请修复缺失步骤 · ' + draft.missing.join('、')) : '') +
        note('路线按点位单程经过，沿用点位停留，速度由玩家模型决定。遇到墙或封门会暂停。') +
        block('按顺序执行', steps.map(step).join('') + row(...tools)) +
        text('notes', '备注')
      );
    }
    return editDraft(
      old ? '编辑玩家路线方案' : '新建玩家路线方案',
      draft,
      draw,
      (r) => {
        if (!r.name.trim()) return '请填写名称';
        delete r.missing;
        for (const b of r.beats || []) if (b.stepId && !r.steps.some((a) => a.id === b.stepId)) delete b.stepId;
        if (points) e.cancel(true);
        L.putRecord(e, 'journeys', old, r);
        ui.journeyId = r.id;
        if (r.playerId) ui.playerId = r.playerId;
        e.openDock('trips');
      },
      {
        buttons: '保存方案',
        changed: (k, v, a) => {
          if (k.endsWith('.type')) {
            const path = k.slice(0, -5);
            a.set(path, { ...empty(v), id: a.get(path).id });
          }
        },
        action: (cmd, k, a) => {
          if (cmd === 'insertStep') a.draft.steps.splice(Number(k.split('.')[1]) + 1, 0, empty('move'));
          if (cmd === 'addStep') a.draft.steps.push(empty(k));
          if (cmd === 'addOption') a.get(k).options.push({ label: '', next: '' });
        }
      }
    );
  }
  L.tools.planPath = ['手绘玩家路线', 'walk'];
  L.pointTools.add('planPath');
  L.toolGroups.find((a) => a.includes('route')).push('planPath');
  function install(e) {
    const { ui, actions, changes } = e;
    const list = (key) => e.sc.d[key].filter((r) => r.levelId === ui.levelId);
    const find = (k, id) => list(k).find((r) => r.id === id);
    const player = (id) => find('players', id),
      journey = (id) => find('journeys', id);
    e.players = () => list('players');
    e.journeys = () => list('journeys');
    e.chooseRun = () => {
      const trip = journey(ui.journeyId) || list('journeys').find((r) => r.enabled !== false);
      const model = player(ui.playerId) || player(trip?.playerId) || list('players')[0];
      return { trip, model };
    };
    const remove = (kind, id) => {
      const r = find(kind, id);
      if (!r || !confirm('移除「' + r.name + '」？本关胶囊与布局保持不变。')) return;
      e.edit((d) => L.clean(d, { [kind]: new Set([id]) }), '已移除' + L.records[kind].label);
    };
    Object.assign(actions, {
      trips: () => e.openDock('trips'),
      player: (id) => L.editPlayer(e, player(id)),
      clonePlayer: (id) => L.editPlayer(e, null, player(id)),
      dropPlayer: (id) => remove('players', id),
      journey: (id) => configure(e, journey(id)),
      cloneJourney: (id) => configure(e, null, null, journey(id)),
      dropJourney: (id) => remove('journeys', id),
      drawJourney: () => {
        e.closeDock(false);
        e.tool('planPath');
      },
      testJourney: (id) => {
        ui.journeyId = id;
        ui.playerId = journey(id)?.playerId;
        e.startWalk('route');
      },
      testPlayer: (id) => {
        ui.playerId = id;
        e.startWalk('free');
      }
    });
    e.docks.trips = {
      name: '方案',
      icon: 'list',
      height: 280,
      html: () => {
        const { model, trip } = e.chooseRun();
        return (
          '<div class="ld-toolbar">' +
          primary('journey', '新建方案', 'add') +
          btn('drawJourney', '手绘路线', 'route') +
          btn('player', '新建玩家模型', 'add') +
          btn('walk', '走查', 'walk') +
          '</div>' +
          list('journeys')
            .map(
              (a) =>
                '<div class="ld-dock-row">' +
                btn('journey', a.name, 'route', a.id, L.on(a === trip)) +
                note(
                  a.steps.length +
                    ' 步 · ' +
                    (player(a.playerId)?.name || '按走查选择') +
                    (a.enabled === false ? ' · 停用' : '')
                ) +
                btn('testJourney', '按方案走查', 'walk', a.id, '', '', a.enabled === false ? 'disabled' : '') +
                btn(
                  'editBeats',
                  a.beats?.length ? '节奏表 · ' + a.beats.length + ' 段' : '节奏表',
                  'rhythm',
                  a.id
                ) +
                ib('cloneJourney', 'copy', '复制方案', a.id) +
                ib('dropJourney', 'remove', '移除方案', a.id, 'danger') +
                '</div>'
            )
            .join('') +
          list('players')
            .map(
              (a) =>
                '<div class="ld-dock-row">' +
                btn('player', a.name, 'walk', a.id, L.on(a === model)) +
                note(a.modes.map((m) => m.name + ' ' + m.speed + ' ' + e.sc.level.unit + '/秒').join(' · ')) +
                btn('testPlayer', '自由走查', 'walk', a.id) +
                ib('clonePlayer', 'copy', '复制玩家模型', a.id) +
                ib('dropPlayer', 'remove', '移除玩家模型', a.id, 'danger') +
                '</div>'
            )
            .join('') +
          (!model ? note('可用临时玩家直接走查，或新建模型指定起点、速度和物品。') : '')
        );
      }
    };
    hook(
      e,
      'finishExtra',
      () => {
        if (ui.tool !== 'planPath') return false;
        if (!ui.points.length) {
          e.toast('请先点选一处目标');
          return true;
        }
        configure(e, null, ui.points);
        return true;
      },
      'first'
    );
    hook(
      e,
      'viewOptions',
      () =>
        ui.tool === 'planPath' &&
        primary('finish', '编辑方案', 'check') +
          ib('popPoint', 'undo', '撤回一点') +
          ib('cancel', 'close', '取消绘制') +
          note('从玩家模型的起点出发，点选沿途目标'),
      'first'
    );
    hook(e, 'searchExtra', (rows) => {
      for (const key of ['players', 'journeys'])
        for (const a of e.sc.d[key])
          rows.push({
            name: a.name,
            tag: L.records[key].label,
            run: () => {
              if (a.levelId !== ui.levelId) e.go(a.levelId, undefined, [], true);
              e.openDock('trips');
              actions[key === 'players' ? 'player' : 'journey'](a.id);
            }
          });
    });
    e.quickActions.trips = { label: '玩家模型与路线方案', icon: 'walk' };
  }
  Object.assign(L, { stepLabel: label, editJourney: configure });
  L.modules.push(install);
})();

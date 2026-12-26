'use strict';
(() => {
  const L = window.LD;
  const { btn, ib, primary, select, field, note, row, block, hook, fmt, xy, placed } = L;
  function marker(g, c, p, label, color, paper) {
    const [x, y] = c.screen(p);
    g.fillStyle = color;
    g.strokeStyle = paper;
    g.lineWidth = 2;
    g.beginPath();
    g.arc(x, y, 10, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    g.fillStyle = paper;
    g.font = 'bold 12px system-ui';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(label, x, y);
  }
  function draw(g, c, t, p) {
    const r = p.result;
    g.save();
    if (r?.reached.length) {
      const side = Math.max(0.6, r.step * c.z);
      g.fillStyle = t.focus;
      g.globalAlpha = 0.24;
      for (const a of r.reached) {
        const [x, y] = c.screen(a.p);
        if (x < -side || x > c.w + side || y < -side || y > c.h + side) continue;
        g.fillRect(x - side / 2, y - side / 2, side, side);
      }
      g.globalAlpha = 1;
    }
    if (r?.segments) {
      g.lineCap = 'round';
      for (const outline of [true, false])
        for (const s of r.segments) {
          g.lineWidth = outline ? 6 : 3;
          g.strokeStyle = outline ? t.paper : s.risk ? '#e7653c' : t.blue;
          g.beginPath();
          g.moveTo(...c.screen(s.from));
          g.lineTo(...c.screen(s.to));
          g.stroke();
        }
    }
    if (p.start) marker(g, c, p.start, '起', t.focus, t.paper);
    if (p.end && !['timed', 'reach'].includes(p.kind)) marker(g, c, p.end, '终', t.blue, t.paper);
    g.restore();
  }
  function pathSettings(e, p, refresh) {
    const c = L.choices(e.sc),
      enemies = e.sc.rows.filter((o) => placed(o) && o.ranges?.some((r) => r.block === 'sight'));
    const doors = c
      .level('triggers')
      .filter(
        (r) =>
          r.enabled !== false &&
          r.responses.some((a) => a.type === 'open' && ['object', 'passage'].includes(a.target.kind))
      );
    const init = {
      start: { x: p.start[0], y: p.start[1] },
      end: { x: p.end[0], y: p.end[1] },
      time: p.time,
      step: p.step,
      setup: p.setup,
      enemies: p.enemies,
      openers: doors.map((r) => ({ id: r.id, selected: p.openers.includes(r.id) }))
    };
    return L.editDraft(
      '静态寻路条件',
      init,
      (a) => {
        const num = (k, label, extra = '') => a.num(k, label, 'required ' + extra);
        const positions = a.draft.enemies.map((v, i) => {
          const k = 'enemies.' + i,
            base = k + '.';
          return L.item(
            i,
            row(
              a.pick(base + 'objectId', '对象', enemies.map(c.option), true),
              num(base + 'x', 'X'),
              num(base + 'y', 'Y'),
              num(base + 'angle', '朝向（度）')
            ),
            a.actions(k)
          );
        });
        return (
          row(
            num('start.x', '起点 X'),
            num('start.y', '起点 Y'),
            num('end.x', '终点 X'),
            num('end.y', '终点 Y')
          ) +
          row(num('step', '网格步长', 'min="0.00001"'), num('time', '巡逻时刻（秒）', 'min="0"')) +
          note('固定在此刻计算，忽略后续巡逻、随机生成和连续机关。步长越小，越容易找到狭窄通道。') +
          L.setupForm(a, c) +
          (doors.length
            ? block(
                '假设已触发开门规则',
                note('检查上述物品和状态。手动指定的门状态优先，未确认的文字通行条件按关闭处理。') +
                  doors.map((r, i) => a.flag('openers.' + i + '.selected', r.name)).join('')
              )
            : '') +
          (enemies.length
            ? block(
                '指定敌人位置',
                positions.join('') + btn('addEnemy', '添加位置', 'add') + note('未指定的对象沿用此刻的位置。')
              )
            : '')
        );
      },
      (r) => {
        if (new Set(r.enemies.map((a) => a.objectId)).size !== r.enemies.length)
          return '同一对象只需指定一次位置';
        for (const a of r.setup) L.validSetup(a, false);
        Object.assign(p, {
          start: xy(r.start),
          end: xy(r.end),
          time: r.time,
          step: r.step,
          setup: r.setup,
          enemies: r.enemies,
          openers: r.openers.filter((a) => a.selected).map((a) => a.id)
        });
        refresh();
      },
      {
        buttons: '应用条件',
        changed: (k, v, a) => {
          if (L.setupChange(k, v, a, c)) return;
          if (k.endsWith('.objectId')) a.set(k.slice(0, -9), enemy(e.sc.map.get(v)));
        },
        action: (cmd, k, a) => {
          L.setupAction(cmd, a, c);
          if (cmd === 'addEnemy') {
            const o = enemies.find((o) => !a.draft.enemies.some((v) => v.objectId === o.id));
            if (o) a.draft.enemies.push(enemy(o));
          }
        }
      }
    );
    function enemy(o) {
      return { objectId: o.id, x: o.x, y: o.y, angle: o.angle || 0 };
    }
  }
  function install(e) {
    const { ui } = e;
    const active = () => ui.dock === 'path';
    const player = (p) => e.players().find((a) => a.id === p.playerId);
    let sequence = 0;
    function prepare() {
      const p = ui.queryPath;
      p.environment = L.pathSpace(e.sc, p);
      p.actors = p.environment.rows.filter((a) => a !== e.sc.map.get(a.id));
      p.exclude = new Set(p.actors.map((a) => a.id));
      p.watch = [...new Set(p.environment.sensors.map((a) => a.o))];
    }
    const init = () => {
      const { model, trip } = e.chooseRun(),
        sc = e.sc;
      const moving = (trip?.steps || []).filter(
        (a) => a.type === 'move' && (!a.floorId || a.floorId === ui.floorId)
      );
      const firstUse = trip?.steps.findIndex((a) => a.type === 'interact') ?? -1;
      const target =
        e.picked().find(placed) ||
        (firstUse > 0 && moving.includes(trip.steps[firstUse - 1]) && trip.steps[firstUse - 1]) ||
        moving.at(-1);
      const start = model?.floorId === ui.floorId ? xy(L.player(sc, model)) : xy(L.player(sc));
      ui.queryPath = {
        sc,
        start,
        end: target ? xy(target) : [start[0] + sc.level.grid * 5, start[1]],
        kind: 'distance',
        seconds: 15,
        mode: model?.modes[0].id || '',
        playerId: model?.id || '',
        step: sc.level.grid,
        time: 0,
        enemies: [],
        setup: [],
        openers: [],
        views: true
      };
      prepare();
      requestAnimationFrame(() => {
        if (active()) e.fit([]);
      });
    };
    function refresh() {
      const p = ui.queryPath;
      sequence++;
      delete p.result;
      delete p.error;
      delete p.pick;
      p.running = false;
      prepare();
      e.renderDock();
      e.invalidate();
    }
    async function calculate() {
      const p = ui.queryPath;
      refresh();
      p.running = true;
      const id = ++sequence,
        alive = () => active() && sequence === id && p.sc === e.sc;
      e.renderDock();
      try {
        const result = await L.chunks(
          L.findPath(e.sc, p),
          (v) => {
            const el = K.$('#ld-bottom [role=status]');
            if (el) el.textContent = v.step + ' · ' + v.count + ' / ' + v.size + ' 格';
          },
          alive
        );
        if (alive()) p.result = result;
      } catch (err) {
        p.error = err.message;
      }
      if (alive()) {
        p.running = false;
        e.renderDock();
        e.invalidate();
      }
    }
    const coord = ([x, y]) => fmt(x, 2) + ', ' + fmt(y, 2);
    function summary(p) {
      const r = p.result;
      if (p.running) return '<span role="status">正在计算…</span>' + btn('cancelPath', '取消', 'close');
      if (p.error) return note(p.error);
      if (!r)
        return note(
          p.pick ? '点平面指定' + (p.pick === 'start' ? '起点' : '终点') : '点击起点或终点，再到平面选位置。'
        );
      const line = r.unreachable
        ? '当前步长和状态下没有找到路线'
        : r.reached.length
          ? r.reached.length + ' 个可达采样点'
          : fmt(r.distance, 2) +
            ' 米 · ' +
            fmt(r.time, 2) +
            ' 秒（含通行 ' +
            fmt(r.toll, 2) +
            ' 秒） · ' +
            (r.hasSight ? '预计暴露 ' + fmt(r.exposure, 2) + ' 秒' : '视野未配置');
      return (
        '<strong class="ld-mono">' +
        K.esc(line) +
        '</strong>' +
        (r.points?.length > 1 ? btn('savePath', '另存为路线', 'route') : '') +
        (r.notes.length ? note(r.notes.join('。')) : '')
      );
    }
    function html() {
      const p = ui.queryPath,
        model = player(p);
      const choose = (k, label) =>
        btn('pickEndpoint', label + ' (' + coord(p[k]) + ')', 'pin', k, L.on(p.pick === k));
      return (
        '<div class="ld-toolbar">' +
        select('queryKind', '查询', Object.entries(L.pathModes), p.kind) +
        (e.players().length
          ? select('queryPlayer', '模型', L.pairs(e.players()), p.playerId)
          : note('临时玩家')) +
        (model ? select('queryMode', '移动', L.pairs(model.modes), p.mode) : '') +
        (p.kind === 'timed' ? field('queryLimit', '限时（秒）', p.seconds, 'number', 'min="0" required') : '') +
        btn('pathSettings', '条件与坐标', 'sliders') +
        L.check('querySight', '视野', p.views) +
        '</div><div class="ld-dock-row">' +
        choose('start', '起点') +
        (!['reach', 'timed'].includes(p.kind)
          ? choose('end', '终点') + ib('reversePath', 'reset', '互换起终点')
          : '') +
        (p.running ? '' : primary('findPath', '计算', 'search')) +
        summary(p) +
        '</div>' +
        note(
          '本层静态估算 · 巡逻第 ' +
            fmt(p.time, 2) +
            ' 秒 · 步长 ' +
            fmt(p.step, 3) +
            ' ' +
            e.sc.level.unit +
            (p.setup.length ? ' · ' + p.setup.length + ' 项初始条件' : '') +
            (p.enemies.length ? ' · 固定 ' + p.enemies.length + ' 个敌人' : '') +
            (p.result?.segments ? '。橙色段处在视野内。' : '。') +
            (!e.sc.level.boundary ? '无关卡边界，按本层内容外扩计算。' : '')
        )
      );
    }
    e.docks.path = {
      name: '寻路',
      height: 225,
      icon: 'search',
      enter: init,
      html,
      stale: () => ui.queryPath?.sc !== e.sc,
      leave: () => {
        sequence++;
        delete ui.queryPath;
      }
    };
    e.quickActions.path = { label: '辅助寻路', icon: 'search' };
    Object.assign(e.changes, {
      querySight: (v) => {
        ui.queryPath.views = v;
        e.invalidate();
      },
      queryKind: (v) => {
        ui.queryPath.kind = v;
        refresh();
      },
      queryPlayer: (v) => {
        const p = ui.queryPath;
        p.playerId = v;
        const model = player(p);
        p.mode = model.modes[0].id;
        if (model.floorId === ui.floorId) p.start = xy(L.player(e.sc, model));
        refresh();
      },
      queryMode: (v) => {
        ui.queryPath.mode = v;
        refresh();
      },
      queryLimit: (v) => {
        ui.queryPath.seconds = v;
        refresh();
      }
    });
    Object.assign(e.actions, {
      path: () => e.openDock('path'),
      pickEndpoint: (key) => {
        const p = ui.queryPath,
          q = p.pick;
        refresh();
        p.pick = q === key ? '' : key;
        e.renderDock();
        e.board.focus({ preventScroll: true });
      },
      reversePath: () => {
        const p = ui.queryPath;
        [p.start, p.end] = [p.end, p.start];
        refresh();
      },
      pathSettings: () => pathSettings(e, ui.queryPath, refresh),
      findPath: calculate,
      cancelPath: refresh,
      savePath: () => {
        const next = L.suggestedRoute(e.sc, ui.queryPath.result);
        L.request(
          '另存建议路线',
          '路线名称',
          next.name,
          (name) => {
            next.name = name;
            L.putRecord(e, 'routes', null, next);
            ui.routeId = next.id;
            e.openDock('routes');
          },
          'text',
          '保存折线和点位，保留原有路线。门状态与敌人位置只用于本次计算。'
        );
      }
    });
    hook(e, 'beforePaint', (opt) => {
      if (active()) {
        opt.readOnly = true;
        opt.exclude = ui.queryPath.exclude;
        opt.selected = new Set();
      }
    });
    hook(e, 'paintExtra', (g, c, opt) => {
      if (!active()) return;
      const p = ui.queryPath;
      if (p.views) L.paintRanges(g, c, p.environment.world, p.watch, 'actual', (r) => r.block === 'sight');
      L.paintActors(g, c, e.sc, opt, p.actors);
      draw(g, c, opt.t, p);
    });
    hook(e, 'readOnly', active, 'first');
    hook(
      e,
      'startTool',
      () => {
        if (active()) e.closeDock(false);
        return false;
      },
      'first'
    );
    hook(e, 'panTap', (p, ev) => {
      const a = ui.queryPath;
      if (!active() || !a.pick || ev.button !== 0) return;
      a[a.pick] = p.map((v) => L.round(v, 4));
      refresh();
    });
    hook(
      e,
      'specialKey',
      (ev, k) => {
        if (!active() || k !== 'escape' || !ui.queryPath.pick) return false;
        refresh();
        return true;
      },
      'first'
    );
  }
  L.modules.push(install);
})();

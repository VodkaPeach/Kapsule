'use strict';
(() => {
  const L = window.LD,
    { esc } = K;
  const {
    btn,
    ib,
    select,
    field,
    row,
    note,
    section,
    divider,
    primary,
    form,
    bind,
    check,
    hook,
    number,
    numberKeys,
    pairs
  } = L;
  function install(e) {
    const { ui, actions } = e;
    const list = () => e.sc.d.generators.filter((g) => g.floorId === ui.floorId);
    const find = (key) => list().find((g) => g.id === key);
    const regions = () => e.sc.rows.filter((r) => r.kind === 'area' && L.placed(r));
    function configure(g, p) {
      const sc = e.sc,
        areas = regions(),
        routes = e.routes(),
        initial = ui.cap || sc.s.items[0]?.id;
      if (!initial && !sc.d.kits.length) return e.toast('请先建立胶囊或工程模板');
      const a = g || {
        id: L.id(),
        name: '生成器 ' + (list().length + 1),
        levelId: ui.levelId,
        floorId: ui.floorId,
        x: p[0],
        y: p[1],
        source: 'point',
        draw: 'fixed',
        trigger: 'start',
        pool: [initial ? { type: 'cap', ref: initial } : { type: 'kit', ref: sc.d.kits[0].id }]
      };
      const targets = [
        ...sc.s.items.map((i) => ['c' + i.id, i.title]),
        ...sc.d.kits.map((k) => ['k' + k.id, '模板 · ' + k.name])
      ];
      const slot = (o) =>
        row(
          select('target', '生成内容', targets, (o.type === 'kit' ? 'k' : 'c') + o.ref),
          number('weight', '权重', o.weight ?? 1, 'min="0.000001" required'),
          ib('drop', 'remove', '移除这一项', '', 'danger')
        );
      const possible = Object.entries(L.spawnSources).filter(
        ([k]) => !((k === 'area' && !areas.length) || (k === 'route' && !routes.length))
      );
      const regionList = pairs(areas);
      const wrap = (cls, s) => '<div class="' + cls + '">' + s + '</div>';
      const natural = 'min="0" required',
        seconds = 'min="0" required';
      const content =
        row(
          field('name', '生成器名称', a.name, 'text', 'required'),
          select('source', '位置来源', possible, a.source || 'point'),
          check('enabled', '启用', a.enabled !== false)
        ) +
        row(
          number('x', '中心 X', a.x, 'required'),
          number('y', '中心 Y', a.y, 'required'),
          select('layerId', '生成图层', [['', '按内容'], ...pairs(sc.layers)], a.layerId || '')
        ) +
        wrap(
          'ld-when-candidates',
          L.textarea('points', '候选点 · 每行一组 X, Y', L.pairsText(a.points || [L.xy(a)]))
        ) +
        wrap('ld-when-route', select('routeId', '生成路线', pairs(routes), a.routeId || '')) +
        wrap('ld-when-area', select('areaId', '生成区域', regionList, a.areaId || '')) +
        row(
          select('draw', '抽取', Object.entries(L.drawModes), a.draw || 'fixed'),
          number('min', '每波最少', a.min ?? 1, natural),
          number('max', '每波最多', a.max ?? a.min ?? 1, natural),
          field('seed', '种子', a.seed ?? 42, 'text', 'required')
        ) +
        wrap('ld-pool', a.pool.map(slot).join('')) +
        btn('addSlot', '添加候选内容', 'add') +
        row(
          select(
            'trigger',
            '触发时机',
            Object.entries(L.spawnTriggers).filter(([k]) => k !== 'enter' || areas.length),
            a.trigger || 'start'
          ),
          number('delay', '延迟（秒）', a.delay ?? 0, seconds),
          check('loop', '循环触发', a.loop)
        ) +
        wrap('ld-when-event', field('event', '事件名称', a.event || '')) +
        wrap('ld-when-enter', select('regionId', '进入区域', regionList, a.regionId || '')) +
        wrap(
          'ld-when-loop',
          row(
            number('waves', '波次（0 不限）', a.waves ?? 0, natural),
            number('interval', '间隔（秒）', a.interval ?? 5, 'min="0.0001" required'),
            number('cooldown', '冷却（秒）', a.cooldown ?? 0, seconds)
          )
        ) +
        row(
          number('limit', '存在上限（0 不限）', a.limit ?? 0, natural),
          number('gap', '中心最小间距', a.gap ?? 0, natural),
          check('avoid', '避开阻挡物', a.avoid !== false)
        ) +
        (areas.length
          ? section(
              '指定避让区域',
              row(
                ...areas.map((o) =>
                  check('avoidArea', o.name || '未命名区域', a.skipAreas?.includes(o.id), o.id)
                )
              ),
              !!a.skipAreas?.length
            )
          : '') +
        note('最少和最多相同时按固定数量生成。组合模板整体计为一次生成。无放回按每波重置候选。');
      const f = form(
        g ? '编辑生成器' : '新增生成器',
        content,
        (v, cmd, data) => {
          const next = {
            id: a.id,
            levelId: a.levelId,
            floorId: a.floorId,
            name: v.name.trim(),
            source: v.source,
            layerId: v.layerId,
            x: +v.x,
            y: +v.y,
            enabled: !!v.enabled,
            draw: v.draw,
            min: +v.min,
            max: +v.max,
            seed: v.seed,
            trigger: v.trigger,
            delay: +v.delay,
            loop: !!v.loop,
            limit: +v.limit,
            gap: +v.gap,
            avoid: !!v.avoid,
            skipAreas: [...f.querySelectorAll('[name=avoidArea]:checked')].map((x) => x.dataset.key)
          };
          if (!next.name) return '请填写生成器名称';
          if (v.loop) Object.assign(next, { waves: +v.waves, interval: +v.interval, cooldown: +v.cooldown });
          if (v.source === 'candidates') next.points = L.positions(v.points);
          if (v.source === 'route') next.routeId = v.routeId;
          if (v.source === 'area') next.areaId = v.areaId;
          if (v.trigger === 'event') next.event = v.event?.trim();
          if (v.trigger === 'enter') next.regionId = v.regionId;
          const weights = data.getAll('weight');
          next.pool = data.getAll('target').map((val, i) => ({
            type: val[0] === 'k' ? 'kit' : 'cap',
            ref: val.slice(1),
            weight: +weights[i]
          }));
          try {
            L.records.generators.verify(next, {
              objects: sc.map,
              routes: L.byId(routes),
              layers: sc.layerMap,
              floors: L.byId(sc.floors)
            });
          } catch (err) {
            return err.message;
          }
          if (!g) e.cancel(true);
          ui.generatorId = next.id;
          e.edit((d) => {
            if (g) d.generators[d.generators.indexOf(g)] = next;
            else d.generators.push(next);
          }, '已保存生成规则，固定实例数不变');
          if (cmd === 'preview') e.openPreview?.(next.id, true);
          else e.openDock('generators');
        },
        [
          ['save', '保存规则'],
          ['preview', '保存并预览']
        ]
      );
      f.closest('dialog').classList.add('ld-generator-dialog');
      const pool = f.querySelector('.ld-pool');
      bind(
        f,
        {
          drop: (_, b) => {
            if (pool.children.length > 1) b.closest('.ld-row').remove();
            else f.querySelector('[role=alert]').textContent = '至少保留一个候选';
          },
          addSlot: () => {
            pool.insertAdjacentHTML('beforeend', slot({ type: 'cap', ref: initial }));
            f.querySelector('[role=alert]').textContent = '';
            refresh();
          }
        },
        {}
      );
      const refresh = () => {
        for (const key of ['route', 'area', 'candidates', 'enter', 'event', 'loop']) {
          const el = f.querySelector('.ld-when-' + key);
          el.hidden = !(
            f.elements.source.value === key ||
            f.elements.trigger.value === key ||
            (key === 'loop' && f.elements.loop.checked)
          );
          for (const input of el.querySelectorAll('input,select,textarea')) input.disabled = el.hidden;
        }
        for (const el of pool.querySelectorAll('[name=weight]'))
          el.readOnly = f.elements.draw.value !== 'weighted';
      };
      f.addEventListener('change', refresh);
      refresh();
    }
    function goto(a) {
      if (a.floorId !== ui.floorId || ui.view !== 'plane') e.go(a.levelId, a.floorId, [], true);
      else e.rememberPosition();
      e.openDock('generators');
      ui.generatorId = a.id;
      e.setPose({ x: a.x, y: a.y, z: e.camera().z });
      e.render();
    }
    Object.assign(actions, {
      generators: () => e.openDock('generators'),
      generator: (key) => configure(find(key)),
      spawnNew: () => {
        if (ui.dock) e.closeDock(false);
        e.tool('spawner');
      },
      spawnJump: (key) => goto(find(key)),
      spawnPreview: (id) => e.openPreview(id, true),
      dropGenerator: (id) => {
        const a = find(id);
        if (!a || !confirm('移除「' + a.name + '」？已转为固定的实例保留。')) return;
        e.edit((d) => L.clean(d, { generators: new Set([id]) }), '已移除生成器');
      }
    });
    e.quickActions.generators = { label: '生成器', icon: 'tiles' };
    e.docks.generators = {
      name: '生成器',
      icon: 'tiles',
      html: () =>
        '<div class="ld-toolbar">' +
        primary('spawnNew', '新增生成器', 'add') +
        note('在指定时机临时生成。单独预览时模拟触发一次。') +
        '</div>' +
        (list()
          .map(
            (a) =>
              '<div class="ld-dock-row">' +
              btn('spawnJump', a.name, 'pin', a.id, L.on(ui.generatorId === a.id)) +
              note(
                [
                  a.enabled === false ? '停用' : L.spawnTriggers[a.trigger || 'start'],
                  L.spawnSources[a.source || 'point'],
                  L.drawModes[a.draw || 'fixed'],
                  (a.min ?? 1) === (a.max ?? a.min ?? 1) ? (a.min ?? 1) + ' 组' : a.min + '–' + a.max + ' 组',
                  '种子 ' + (a.seed ?? 0)
                ].join(' · ')
              ) +
              btn('generator', '编辑', 'sliders', a.id) +
              btn('spawnPreview', '预览', 'play', a.id) +
              ib('dropGenerator', 'remove', '删除生成器', a.id, 'danger') +
              '</div>'
          )
          .join('') || note('点击「新增生成器」，在图上选择位置。'))
    };
    hook(
      e,
      'drawSpecial',
      (d) => {
        if (d.tool !== 'spawner') return false;
        configure(null, d.last);
        return true;
      },
      'first'
    );
    hook(
      e,
      'viewOptions',
      () =>
        ui.tool === 'spawner' &&
        btn('openDock', '本层生成器', 'list', 'generators') +
          ib('cancel', 'close', '取消') +
          note('在平面上选择生成位置'),
      'first'
    );
    hook(e, 'paintExtra', (g, c, opt) => {
      if (opt.readOnly || (ui.tool !== 'spawner' && ui.dock !== 'generators')) return;
      for (const a of list()) {
        if (e.sc.layerMap.get(a.layerId)?.hidden) continue;
        g.save();
        const [x, y] = c.screen(L.xy(a)),
          focus = a.id === ui.generatorId;
        g.lineWidth = focus ? 2.5 : 1.5;
        g.fillStyle = opt.t.paper;
        g.strokeStyle = focus ? opt.t.blue : opt.t.focus;
        for (const [u, v] of a.points || []) {
          const [x, y] = c.screen([u, v]);
          g.beginPath();
          g.arc(x, y, 6, 0, Math.PI * 2);
          g.fill();
          g.stroke();
        }
        const area = e.sc.map.get(a.areaId);
        if (area && L.placed(area)) {
          g.setLineDash([5, 5]);
          g.stroke(new Path2D(L.path(L.vertices(area).map(c.screen), true)));
          g.setLineDash([]);
        }
        g.beginPath();
        g.roundRect(x - 10, y - 10, 20, 20, 5);
        g.fill();
        g.stroke();
        g.fillStyle = g.strokeStyle;
        for (const i of [-1, 1]) for (const j of [-1, 1]) g.fillRect(x + 3 * i - 2, y + 3 * j - 2, 4, 4);
        L.text(g, a.name, x, y - 23, 12, opt.t.ink, opt.t.paper);
        g.restore();
      }
    });
    hook(e, 'searchExtra', (rows) => {
      const floors = L.byId(e.sc.d.floors);
      for (const a of e.sc.d.generators)
        rows.push({ name: a.name, tag: '生成器 · ' + floors.get(a.floorId).name, run: () => goto(a) });
    });
    e.generators = list;
  }
  L.modules.push(install);
})();

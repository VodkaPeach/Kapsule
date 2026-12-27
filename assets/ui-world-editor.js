'use strict';
(() => {
  const U = window.UID,
    { esc, choice, field, number } = K;
  const { B, part, grid, decide, checkBox, line, find, names, uiNote: note } = U;
  U.editors.push((E) => {
    const { s, row, main, commit, draw } = E;
    const current = () => find(E.c.design.uiWorlds, row()?.a.worldId);
    const button = () => B('expandMap', 'full', s.expandedMap ? '还原小地图' : '展开地图');
    const zoom = () =>
      B('mapZoom', 'minus', '', '-1', '缩小地图') + B('mapZoom', 'plus', '', '1', '放大地图');
    E.extend('data', ({ a }) => {
      if (!a.hud) return '';
      const isMap = a.type === '地图';
      return part(
        isMap ? '地图来源' : '空间位置',
        B(
          'worldEdit',
          isMap ? 'map' : 'marker',
          U.worldModes[current()?.mode] || (isMap ? '占位地图' : '固定在屏幕')
        ) +
          (a.map ? button() + zoom() : '') +
          (a.worldError
            ? note(a.worldError)
            : a.outOfView
              ? note('当前玩家不可见，或目标在显示距离之外。')
              : '')
      );
    });
    E.extend('previewPanel', () =>
      E.c.design.uiWorlds.length
        ? part(
            '关卡走查',
            B('worldPosition', 'marker', '玩家位置与路线') +
              (row()?.a.map ? zoom() : '') +
              note('地图按玩家的已知信息显示。预览不会移动关卡中的起点。')
          )
        : ''
    );
    E.extend('previewTools', () => (row()?.a.map ? button() : ''));
    const rows = (d, level) => {
      const floors = d.floors.filter((v) => v.levelId === level);
      return {
        floors,
        objects: d.objects.filter((o) => find(floors, o.floorId) && o.kind === 'instance'),
        players: d.players.filter((v) => v.levelId === level),
        layers: d.layers.filter((v) => find(floors, v.floorId) || v.levelId === level),
        journeys: d.journeys.filter((v) => v.levelId === level)
      };
    };
    function worldEdit() {
      const { n, a } = row();
      if (!E.canEdit(n, ['worldId'])) return;
      const state = E.c.state,
        d = state.levelDesign,
        art = E.c.design.uiAssets.filter((v) => U.imageKinds.includes(v.kind));
      const r = current() || {},
        map = n.type === '地图',
        mode = r.mode || 'screen';
      const types = map
        ? [
            ['screen', '占位地图'],
            ['map', '关卡地图'],
            ['art', '美术地图']
          ]
        : Object.entries(U.worldModes).filter(([k]) => !['map', 'art'].includes(k));
      const controls = (id) => {
        const { players, layers, floors, objects, journeys } = rows(d, id);
        const title = (o) => o.name || find(state.items, o.capsuleId)?.title || o.id;
        const targets = [
          ...objects.map((o, i) => [
            'o:' + o.id,
            title(o) + ' · ' + find(floors, o.floorId)?.name + ' ' + (i + 1)
          ]),
          ...[...new Set(objects.map((o) => o.capsuleId).filter(Boolean))].map((k) => [
            'c:' + k,
            '全部 · ' + (find(state.items, k)?.title || k)
          ])
        ];
        return (
          grid(
            choice('playerId', '玩家起点', [['', '使用默认起点'], ...names(players)], r.playerId || ''),
            choice('floorId', '默认空间层', [['', '跟随玩家'], ...names(floors)], r.floorId || ''),
            choice('layerId', '图层', [['', '全部可见图层'], ...names(layers)], r.layerId || ''),
            choice('journeyId', '玩家路线', [['', '原地预览'], ...names(journeys)], r.journeyId || '')
          ) +
          (map
            ? ''
            : choice(
                'target',
                '跟随目标',
                [['', '请选择实例或胶囊'], ...targets],
                r.objectId ? 'o:' + r.objectId : r.capsuleId ? 'c:' + r.capsuleId : ''
              )) +
          grid(
            choice(
              'occlusion',
              '可见条件',
              [
                ['visible', '只在视野内'],
                ['known', '视野内或已经知道']
              ],
              r.occlusion || 'known'
            ),
            checkBox('cross', '显示已知的跨层目标', r.cross)
          )
        );
      };
      const level = r.levelId || d.levels[0]?.id || '';
      const body =
        grid(
          choice('mode', '定位方式', types, mode),
          field('name', '设置名称', r.name || a.label || a.type)
        ) +
        '<div data-level>' +
        choice('levelId', '关卡', [['', '尚未指定'], ...names(d.levels)], level) +
        '<div data-dependent>' +
        controls(level) +
        '</div></div>' +
        '<div data-art>' +
        choice('assetId', '美术地图', [['', '从资源添加图片'], ...names(art)], r.assetId || '') +
        '</div>' +
        '<div data-projection>' +
        grid(
          number('span', map ? '显示跨度，关卡单位' : '相机宽度，关卡单位', r.span || 40, 1),
          number('zoom', '缩放倍数', r.zoom || 1, 0.1)
        ) +
        (map
          ? grid(
              choice('shape', '地图轮廓', Object.entries(U.mapMasks), r.shape || 'circle'),
              choice(
                'orientation',
                '朝向',
                [
                  ['north', '固定朝北'],
                  ['player', '跟随玩家']
                ],
                r.orientation || 'north'
              ),
              number('zoomMin', '最小倍数', r.zoomMin || 0.25, 0.1),
              number('zoomMax', '最大倍数', r.zoomMax || 6, 0.1)
            ) +
            '<div data-polygon>' +
            field(
              'points',
              '轮廓点，按宽高百分比输入 X,Y',
              (
                r.points || [
                  [10, 0],
                  [90, 0],
                  [100, 16],
                  [100, 100],
                  [0, 100],
                  [0, 16]
                ]
              )
                .map((p) => p.join(','))
                .join(' ')
            ) +
            '</div>' +
            '<div class="ui-chips">' +
            Object.entries(U.mapMarkers)
              .map(([k, v]) => checkBox('include', v, !r.include || r.include.includes(k), k))
              .join('') +
            checkBox('fog', '记住探索区域', r.fog !== false) +
            checkBox('names', '标记名称', r.names) +
            '</div>'
          : grid(
              number('maxDistance', '最远可见距离，0 为不限', r.maxDistance || 0, 0),
              number('minScale', '最小缩放倍数', r.minScale ?? 0.4, 0.01),
              number('dx', '屏幕偏移 X', r.dx || 0, -100000),
              number('dy', '屏幕偏移 Y', r.dy || 0, -100000),
              checkBox('distance', '显示距离', r.distance !== false),
              checkBox('onlyOffscreen', '仅在目标离开画面时显示', r.onlyOffscreen)
            ) + field('state', '仅在此状态显示，留空不限', r.state)) +
        '</div>' +
        line('沿用关卡俯视或侧视坐标和二维遮挡。起点和玩家路线决定视野与可见信息。');
      const f = decide(map ? '地图来源和显示' : '空间位置与跟随', body, (data, cmd, fd) => {
        if (data.mode === 'screen') {
          E.patch('worldId', '');
          return;
        }
        const linked = data.mode !== 'art';
        if (linked && !data.levelId) return '请先添加或指定关卡';
        if (!data.name.trim()) return '请填写名称';
        const config = { mode: data.mode, span: +data.span, zoom: +data.zoom };
        if (linked) {
          for (const k of ['levelId', 'playerId', 'journeyId', 'floorId', 'layerId', 'occlusion'])
            if (data[k]) config[k] = data[k];
          config.cross = !!data.cross;
        } else {
          if (!data.assetId) return '请从资源添加一张地图';
          config.assetId = data.assetId;
        }
        if (map) {
          if (+data.zoomMin > +data.zoomMax) return '最小倍数不能大于最大倍数';
          Object.assign(config, {
            shape: data.shape,
            include: fd.getAll('include'),
            orientation: data.orientation,
            names: !!data.names,
            fog: !!data.fog,
            zoomMin: +data.zoomMin,
            zoomMax: +data.zoomMax
          });
          if (data.shape === 'polygon') {
            const points = data.points
              .trim()
              .split(/\s+/)
              .map((p) => p.split(/[,，]/).map(Number));
            if (
              points.length < 3 ||
              points.length > 128 ||
              points.some((p) => p.length !== 2 || p.some((n) => !(n >= 0 && n <= 100)))
            )
              return '请填写 3 至 128 个轮廓点，每个数在 0 到 100 之间';
            config.points = points;
          }
        } else {
          if (!data.target) return '请指定目标';
          config[data.target.startsWith('o:') ? 'objectId' : 'capsuleId'] = data.target.slice(2);
          Object.assign(config, {
            dx: +data.dx,
            dy: +data.dy,
            minScale: +data.minScale,
            maxDistance: +data.maxDistance,
            onlyOffscreen: !!data.onlyOffscreen,
            distance: !!data.distance,
            state: data.state
          });
        }
        if (linked) U.worldView({ ...E.c, settings: {}, worlds: null }, config);
        delete s.mapZoom;
        commit((c) => {
          const refs = U.uses(c.state, (x) => x.worldId === r.id);
          if (
            r.id &&
            refs.length === 1 &&
            n.worldId === r.id &&
            s.scope === 'base' &&
            !c.design.uiLayouts.some((v) => v.values.worldId === r.id)
          ) {
            const i = c.design.uiWorlds.indexOf(r);
            c.design.uiWorlds[i] = { id: r.id, name: data.name.trim(), ...config };
          } else U.edit(c, n, { worldId: U.create(c.design.uiWorlds, data.name, config).id }, s.scope);
        });
      });
      const show = () => {
        const v = f.elements.mode.value;
        f.querySelector('[data-level]').hidden = v === 'screen' || v === 'art';
        f.querySelector('[data-art]').hidden = v !== 'art';
        f.querySelector('[data-projection]').hidden = v === 'screen';
        if (map) f.querySelector('[data-polygon]').hidden = f.elements.shape.value !== 'polygon';
      };
      f.elements.levelId.onchange = () => {
        f.querySelector('[data-dependent]').innerHTML = controls(f.elements.levelId.value);
      };
      f.elements.mode.onchange = show;
      if (map) f.elements.shape.onchange = show;
      show();
    }
    function worldPosition() {
      const p = E.preview(),
        v = p.world || {};
      const opt = (k, name, fallback = '') => number(k, name, v[k] ?? fallback, -1e6);
      decide(
        '玩家位置与路线',
        grid(
          opt('x', '起点 X'),
          opt('y', '起点 Y'),
          opt('angle', '朝向，度', 0),
          number('seconds', '走查到第几秒', v.seconds || 0, 0)
        ) + line('位置留空沿用关卡起点。关联路线后可按已探索的进度预览，最长 600 秒。'),
        (d, cmd) => {
          if (cmd === 'reset') delete p.world;
          else {
            if (!!d.x !== !!d.y || +d.seconds > 600) return '位置要同时填写 X、Y，预览时间不能超过 600 秒';
            p.world = { ...(d.x ? { x: +d.x, y: +d.y } : {}), angle: +d.angle, seconds: +d.seconds };
          }
          draw();
        },
        [
          ['reset', '恢复起点'],
          ['ok', '预览']
        ]
      );
    }
    const expandMap = () => {
      s.expandedMap = s.expandedMap ? '' : row()?.id;
      draw();
    };
    Object.assign(E.actions, {
      worldEdit,
      worldPosition,
      expandMap,
      mapZoom(k) {
        const r = current();
        if (!r) return;
        s.mapZoom = Math.max(
          r.zoomMin || 0.25,
          Math.min(r.zoomMax || 6, (s.mapZoom ?? r.zoom ?? 1) * 1.25 ** +k)
        );
        draw();
      }
    });
    E.on('key', (e) => {
      if (s.expandedMap && e.key === 'Escape') {
        expandMap();
        return true;
      }
    });
    E.on('view', () => {
      delete s.expandedMap;
      delete s.mapZoom;
    });
  });
})();

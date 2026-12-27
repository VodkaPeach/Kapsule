'use strict';
(() => {
  const U = window.UID,
    { checkBox, line, grid, names, decide, list } = U;
  const { esc, number, field, choice } = K;
  const attributes = [
    'alpha',
    'font',
    'color',
    'line',
    'radius',
    'w',
    'h',
    'stroke',
    'assetId',
    'fontId',
    'hidden',
    'shadow'
  ];
  const input = (k, a) => {
    if (['assetId', 'fontId'].includes(k))
      return choice(
        'value',
        U.fieldNames[k],
        [
          ['', '移除'],
          ...names(
            (a.uiAssets || []).filter((v) =>
              k === 'fontId' ? v.kind === '字体' : U.imageKinds?.includes(v.kind)
            )
          )
        ],
        ''
      );
    if (['color', 'line'].includes(k)) return U.rgb('value', U.fieldNames[k], '#35b8dd');
    if (['hidden', 'shadow'].includes(k))
      return choice(
        'value',
        U.fieldNames[k],
        [
          ['1', '开'],
          ['0', '关']
        ],
        '1'
      );
    return number('value', U.fieldNames[k], { font: 18, alpha: 80, radius: 6, stroke: 1 }[k] ?? 80, 0);
  };
  U.editors.push((E) => {
    const { s, commit, draw, host } = E;
    function devices() {
      return [['', '方案屏幕'], ...names(E.c.design.uiDevices), ...Object.keys(U.presets).map((v) => [v, v])];
    }
    function batch() {
      const { design, state, sheet } = E.c,
        all = (name, items, value = '') => [['', name], ...names(items)];
      const types = [...new Set(U.allNodes(state).map((n) => n.type))];
      const f = decide(
        '批量编辑',
        grid(
          choice(
            'range',
            '目标',
            [['all', '符合条件的图层'], ...(s.selected.length ? [['selected', '只改当前选中']] : [])],
            'all'
          ),
          choice('sheet', '界面方案', all('所有界面', design.uiPlans), sheet.id),
          choice(
            'page',
            '游戏页面',
            [['', '场景 HUD 和触屏控件'], ['#all', '全部页面及场景 HUD'], ...names(design.uiPages)],
            s.page || ''
          ),
          choice('type', '类型', [['', '所有类型'], ...types], ''),
          field('text', '名称或示例值'),
          choice('component', '组件', all('所有组件', design.uiComponents), ''),
          choice('style', '样式', all('所有样式', design.uiStyles), ''),
          choice('capsule', '胶囊', [['', '所有胶囊'], ...state.items.map((t) => [t.id, t.title])], ''),
          choice('asset', '素材', all('所有素材', design.uiAssets || []), ''),
          choice('game', '场景', [['', '通用'], ...names(design.gameScenes)], s.game),
          choice('device', '设备', devices(), s.device || ''),
          choice('scope', '写入范围', Object.entries(U.range), s.scope),
          choice(
            'operation',
            '调整方式',
            [
              ['change', '修改实例属性'],
              ['restore', '恢复属性继承'],
              ['definition', '修改组件定义']
            ],
            'change'
          ),
          choice(
            'state',
            '组件状态',
            [
              ['', '所有状态'],
              ...[...new Set(design.uiDisplays.flatMap((o) => (o.states || []).map((v) => v.name)))]
            ],
            ''
          ),
          E.section('batchFields'),
          choice(
            'attribute',
            '属性',
            attributes.map((k) => [k, U.fieldNames[k]]),
            'alpha'
          ),
          '<div data-value-box>' + input('alpha', design) + '</div>',
          checkBox('local', '只看当前范围已有调整的图层')
        ) + line('使用当前控制方案。先查看影响，已锁定图层会跳过。'),
        (d) => {
          const k = d.attribute,
            definition = d.operation === 'definition',
            restore = d.operation === 'restore';
          if (['combo', 'scene'].includes(d.scope) && !d.game) return '请先选择一个游戏场景';
          if (definition && !U.inheritable.includes(k)) return '请选择可由组件定义管理的属性';
          const v = ['color', 'line', 'assetId', 'fontId'].includes(k)
            ? d.value
            : ['hidden', 'shadow'].includes(k)
              ? d.value === '1'
              : +d.value;
          if (!restore) U.validateValue(k, v, () => true);
          const matches = U.batch(
            state,
            { ...s, game: d.game, device: d.device, scope: d.scope },
            {
              ...d,
              restore,
              selected: d.range === 'selected' ? s.selected : null,
              sheet: d.range === 'selected' ? sheet.id : d.sheet
            },
            { [k]: v }
          );
          const changed = [],
            skipped = [],
            affected = new Set();
          const targets = new Map();
          for (const item of matches) {
            if (definition) {
              const n = item.n,
                id = n.partId;
              if (!id) {
                skipped.push(item.name + ' · 未关联组件');
                continue;
              }
              if (targets.has(id)) continue;
              const all = U.uses(state, (x) => x.partId === id && x.componentId === n.componentId);
              if (
                all.some(
                  (r) => r.n.locked || design.uiLayouts.some((l) => l.nodeId === r.n.id && l.values.locked)
                )
              )
                item.reason = '存在锁定实例';
              else item.reason = '';
              item.name =
                U.component(item.c, n).name + ' / ' + (n.label || n.type) + ' · 共 ' + all.length + ' 处';
              targets.set(id, item);
            }
            if (item.reason) {
              skipped.push(item.name + ' · ' + item.reason);
              continue;
            }
            changed.push(item);
            affected.add(item.c.sheet.name);
          }
          if (!matches.length) return '没有匹配的图层';
          const text = changed.map(
            (r) =>
              r.name +
              ' · ' +
              (r.before[k] ?? '未设置') +
              ' → ' +
              (restore ? '继承' : U.displayValue(r.c, k, v))
          );
          decide(
            '确认' + U.fieldNames[k] + '调整',
            line(
              '更改 ' +
                changed.length +
                ' 处，跳过 ' +
                skipped.length +
                ' 处。' +
                (definition ? '更新共享组件的定义。' : U.range[d.scope])
            ) +
              list(text) +
              list(skipped),
            () =>
              commit(() => {
                if (definition)
                  for (const r of changed) U.changePart(U.component(r.c, r.n), r.n.partId, r.changes);
                else U.applyBatch(changed);
              }),
            changed.length ? '应用全部' : []
          );
        },
        '预览差异'
      );
      f.elements.attribute.onchange = () =>
        (f.querySelector('[data-value-box]').innerHTML = input(f.elements.attribute.value, design));
      f.elements.operation.onchange = () => {
        f.querySelector('[data-value-box]').hidden = f.elements.operation.value === 'restore';
      };
    }
    E.devices = devices;
    Object.assign(E.actions, { batch });
  });
})();

'use strict';
(() => {
  const B = window.SB,
    {
      btn,
      ib,
      on,
      field,
      area,
      select,
      check,
      row,
      note,
      section,
      pairs,
      form,
      entry,
      primary,
      focusItem,
      dragChart,
      zoomBar
    } = B,
    { esc } = K;
  const k = 'behaviorNodes',
    types = Object.entries(B.palette).map(([v, [n, group]]) => [v, group + ' · ' + n]);
  const category = (n) => B.palette[n.nodeType][1];
  const icon = (n) => ({ 组合: 'layers', 修饰: 'sliders', 判断: 'inspect', 执行: 'play' })[category(n)];
  const maybe = (label, list) => [['', label], ...pairs(list)];
  const description = (type) => note(B.palette[type][2] + ' 例如，' + B.palette[type][3]);
  function install(e) {
    const { ui, actions: A, changes: C, host, edit } = e;
    const tree = () => B.tree(e.d, ui.machineId);
    function brief(n) {
      const label = B.palette[n.nodeType][0];
      const input = e.sc.inputMap.get(n.inputId || n.eventId);
      const extra =
        n.test ||
        e.sc.charts.get(n.targetId)?.name ||
        e.caps.get(n.capsuleId)?.title ||
        (input ? input.name + (n.inputId ? ' ' + B.operators[n.op || 'eq'] + ' ' + B.fmt(n.literal) : '') : '') ||
        (n.seconds != null
          ? B.seconds(n.seconds) + ' 秒'
          : n.count
            ? n.count + ' 次'
            : B.statuses[n.result] || n.result || '');
      return label + (extra ? ' · ' + extra : '');
    }
    function html(m, v, ref) {
      const { ordered, positions, t } = B.treeLayout(e.d, m),
        horizontal = m.direction === 'right',
        paths = [],
        cards = [],
        inserts = [];
      if (!ordered.length)
        return (
          '<div class="sb-chart-empty"><b>还没有根节点</b>' +
          (ref
            ? ''
            : note('选择节点决定优先尝试哪条分支。顺序节点会依次执行每一步。') +
              row(
                primary('treeAdd', '选择', 'add', 'selector'),
                btn('treeAdd', '顺序', 'add', 'sequence'),
                btn('treeAdd', '其他节点')
              )) +
          '</div>'
        );
      let width = 0,
        height = 0;
      const results = new Map(v.result?.log?.map((r) => [r.nodeId, r.status]));
      for (const { n } of ordered) {
        const { x, y } = positions.get(n.id),
          p = positions.get(n.parentId);
        width = Math.max(width, x + 202);
        height = Math.max(height, y + 102);
        const kids = t.below(n.id),
          index = t.below(n.parentId).indexOf(n) + 1;
        if (p) {
          const sx = p.x + (horizontal ? 176 : 88),
            sy = p.y + (horizontal ? 36 : 72),
            tx = x + (horizontal ? 0 : 88),
            ty = y + (horizontal ? 36 : 0);
          const mid = horizontal ? (sx + tx) / 2 : (sy + ty) / 2;
          paths.push(
            '<path d="M' +
              sx +
              ' ' +
              sy +
              (horizontal ? ' H' + mid + ' V' + ty + ' H' + tx : ' V' + mid + ' H' + tx + ' V' + ty) +
              '"/>'
          );
          if (!ref)
            inserts.push(
              '<button type="button" class="sb-insert" title="在「' +
                esc(n.name) +
                '」前插入节点" data-sb="treeWrap" data-val="' +
                esc(n.id) +
                '" style="left:' +
                (horizontal ? tx - 19 : tx) +
                'px;top:' +
                (horizontal ? ty : ty - 19) +
                'px">+</button>'
            );
        }
        const result = results.get(n.id),
          active = v.ids.has(n.id);
        cards.push(
          '<div class="sb-card sb-tree-card ' +
            on(active) +
            '" data-category="' +
            category(n) +
            '" ' +
            (ref ? '' : dragChart(k, n.id)) +
            ' style="left:' +
            x +
            'px;top:' +
            y +
            'px">' +
            '<button type="button" data-sb="' +
            (ref ? 'refPick' : 'chartPick') +
            '" data-val="' +
            esc(n.id) +
            '" ' +
            focusItem(k, n.id) +
            ' title="' +
            esc(n.name + ' · ' + brief(n)) +
            '"><small>' +
            window.LD.icon(icon(n)) +
            (p ? '第 ' + index + ' 项' : '根节点') +
            (result ? ' · ' + B.statuses[result] : '') +
            '</small><strong>' +
            esc(n.name) +
            '</strong><small>' +
            esc(brief(n)) +
            '</small></button>' +
            (!ref && kids.length
              ? ib(
                  'treeFold',
                  n.folded ? 'right' : 'down',
                  n.folded ? '展开分支' : '折叠分支',
                  n.id,
                  'sb-tree-fold sb-plain'
                )
              : '') +
            '</div>'
        );
      }
      return B.sheet(
        '<svg class="sb-wire" width="' +
          width +
          '" height="' +
          height +
          '">' +
          paths.join('') +
          '</svg>' +
          cards.join('') +
          inserts.join(''),
        width,
        height,
        v.zoom
      );
    }
    function controls() {
      return (
        btn('treeAdd', '节点', 'add') +
        ib('toggle', 'multi', '多选', 'multi', on(ui.multi)) +
        (e.v.ids.size ? btn('treeWrap', '包裹', 'layers') : '') +
        btn(
          'treeDirection',
          e.machine.direction === 'right' ? '横向' : '纵向',
          e.machine.direction === 'right' ? 'right' : 'down'
        ) +
        ib('treeLayout', 'tiles', '按执行顺序整理') +
        zoomBar(e.v.zoom) +
        ib('chartZoom', 'eye', '显示整棵树', 'fit')
      );
    }
    const options = () =>
      select(
        'treeFlow',
        '展开方向',
        [
          ['down', '从上向下'],
          ['right', '从左向右']
        ],
        e.machine.direction || 'down'
      );
    function inspector(n) {
      if (!n)
        return section(
          '行为树',
          options() +
            note('选择父节点后添加子节点。拖到节点两侧可以改序，拖到中间可以移动整条分支。') +
            btn('treeAdd', '添加节点', 'add')
        );
      const t = tree(),
        branch = t.branch(n.id),
        parent = t.map.get(n.parentId),
        type = n.nodeType,
        i = e.sc.inputMap.get(n.inputId);
      let props = '';
      if (['condition', 'guard'].includes(type)) {
        props += select(
          'chart-ruleId',
          '复用条件组',
          maybe(
            '单独判断',
            B.planRows(e.d, 'behaviorConditions', e.ui.planId).filter((r) => !r.parentId)
          ),
          n.ruleId || ''
        );
        if (!n.ruleId)
          props +=
            select('chart-inputId', '判断参数', maybe('使用表达式', e.chartTargets()), n.inputId || '') +
            (i
              ? row(
                  select(
                    'chart-op',
                    '运算',
                    Object.entries(B.operators).slice(0, i.kind === 'flag' ? 2 : 6),
                    n.op || 'eq'
                  ),
                  B.literal('treeValue', '比较值', i, n.literal)
                )
              : field('chart-test', '条件表达式', n.test, 'text', '', 'placeholder="[距离] <= 10"'));
      }
      if (type === 'event')
        props +=
          select('chart-eventId', '等候事件', maybe('选择事件', e.chartEvents()), n.eventId || '') +
          btn('newInput', '新建事件', 'event', 'event');
      if (type === 'action') {
        props +=
          select('chart-capsuleId', '引用动作', maybe('不引用胶囊', e.s.items), n.capsuleId || '') +
          select(
            'treeResult',
            '执行结果',
            [
              ['', '推演时回答'],
              ['success', '成功'],
              ['failure', '失败'],
              ['running', '运行中'],
              ['custom', '自定义返回值']
            ],
            !n.result ? '' : B.statuses[n.result] ? n.result : 'custom'
          ) +
          (n.result && !B.statuses[n.result] ? field('chart-result', '返回内容', n.result) : '');
      }
      if (type === 'call')
        props +=
          select('chart-targetId', '调用图表', [['', '选择子行为'], ...e.chartTypes()], n.targetId || '') +
          (n.targetId
            ? row(btn('args', '参数映射', 'sliders', n.id), btn('machine', '进入', 'route', n.targetId))
            : '');
      if (type === 'parallel')
        props +=
          select(
            'chart-mode',
            '成功条件',
            [
              ['all', '全部成功'],
              ['any', '任一成功'],
              ['count', '指定数量']
            ],
            n.mode || 'all'
          ) +
          (n.mode === 'count'
            ? field('chart-threshold', '成功数', n.threshold ?? 1, 'number', '', 'min="1"')
            : '');
      if (['sequence', 'selector'].includes(type))
        props += select(
          'chart-mode',
          '下次执行',
          [
            ['reactive', '从头检查'],
            ['memory', '从运行中的节点继续']
          ],
          n.mode || 'reactive'
        );
      if (['repeat', 'retry'].includes(type))
        props += field('chart-count', '次数', n.count ?? 2, 'number', '', 'min="1"');
      if (['wait', 'cooldown', 'timeout'].includes(type))
        props += field('chart-seconds', '秒数', n.seconds ?? 1, 'number', '', 'min="0"');
      if (['random', 'weighted'].includes(type))
        props += select(
          'chart-randomId',
          '抽取规则',
          maybe(
            '按节点设置',
            B.planRows(e.d, 'behaviorRandoms', e.ui.planId).filter((a) => a.mode !== 'range')
          ),
          n.randomId || ''
        );
      if (['random', 'weighted'].includes(parent?.nodeType))
        props +=
          field('chart-weightExpr', '动态权重', n.weightExpr) +
          field('chart-cooldown', '冷却秒数', n.cooldown ?? 0, 'number', '', 'min="0"');
      if (parent?.nodeType === 'weighted')
        props += field('chart-weight', '权重', n.weight ?? 1, 'number', '', 'min="0"');
      const canAdd = B.nodeLimit(type) > t.below(n.id).length;
      return (
        section(
          B.palette[type][0],
          field('chart-name', '名称', n.name) +
            select('treeType', '节点类型', types, type) +
            props +
            check('chart-protected', '执行中不可抢占', n.protected) +
            check('chart-draft', '待完善', n.draft)
        ) +
        section(
          '分支与顺序',
          select(
            'chart-parentId',
            '父节点',
            maybe(
              '根节点',
              t.nodes.filter((a) => !branch.has(a.id) && B.nodeLimit(a.nodeType))
            ),
            n.parentId || ''
          ) +
            e.itemActions(n) +
            row(canAdd ? btn('treeAdd', '子节点', 'add') : '', btn('treeWrap', '插入父节点', 'layers', n.id)) +
            row(btn('treeExtract', '提取子行为', 'route'), btn('treeExtract', '独立复制', 'copy', 'copy'))
        ) +
        section('节点说明', description(type) + area('chart-notes', '备注', n.notes), false)
      );
    }
    function palette(has) {
      return ['组合', '修饰', '判断', '执行']
        .map((group) =>
          section(
            group,
            types
              .filter(([k]) => B.palette[k][1] === group && has(...B.palette[k]))
              .map(([id]) =>
                btn('treeAdd', B.palette[id][0], 'add', id, 'sb-plain', B.palette[id].slice(2).join(' '))
              )
              .join('')
          )
        )
        .join('');
    }
    function outline(has) {
      return section(
        '行为树',
        B.treeLayout(e.d, e.machine)
          .ordered.filter(({ n }) => has(n.name, n.notes, brief(n)))
          .map(
            ({ n, depth }) =>
              '<div class="sb-tree-line" style="padding-left:' +
              Math.min(depth, 8) * 12 +
              'px" ' +
              dragChart(k, n.id) +
              '><button class="sb-entry ' +
              on(e.v.ids.has(n.id)) +
              '" type="button" data-sb="chartPick" data-val="' +
              esc(n.id) +
              '" ' +
              focusItem(k, n.id) +
              '>' +
              window.LD.icon(icon(n)) +
              '<span>' +
              esc(n.name) +
              '</span><small>' +
              B.palette[n.nodeType][0] +
              '</small></button></div>'
          )
          .join('') + btn('treeAdd', '节点', 'add')
      );
    }
    function create(type, ids) {
      const t = tree(),
        parents = t.nodes.filter((n) => t.below(n.id).length < B.nodeLimit(n.nodeType));
      const parent =
        parents.find((a) => a === e.chartItem) ||
        parents.find((a) => a.id === e.chartItem?.parentId) ||
        parents[0];
      const choices = ids ? types.filter(([t]) => B.nodeLimit(t)) : types;
      const f = form(
        ids ? '插入父节点' : '添加树节点',
        select('type', '类型', choices, type || choices[0][0]) +
          '<div data-help></div>' +
          field('name', '节点名称', '', 'text', '', 'placeholder="默认使用类型名"') +
          (!ids && t.nodes.length
            ? select('parent', '添加到', maybe('作为根节点', parents), parent?.id || '')
            : ''),
        (v) => {
          let node;
          const ok = edit((d) => {
            const name = v.name.trim() || B.palette[v.type][0];
            node = ids ? B.wrap(d, ids, v.type, name) : B.node(d, ui.machineId, name, v.type, v.parent);
            const p = B.find(d.behaviorNodes, v.parent);
            if (p) p.folded = false;
          });
          if (ok) {
            host.dismiss();
            e.pickChart(k, node.id, false, true);
          }
        },
        ids ? '插入' : '添加'
      );
      (f.elements.type.onchange = () =>
        (f.querySelector('[data-help]').innerHTML = description(f.elements.type.value)))();
    }
    function debug(tab) {
      const v = e.v,
        r = v.result;
      if (tab === 'inputs')
        return (
          e
            .chartTargets()
            .map((i) =>
              B.literal('treeInput', i.name, i, v.inputs?.get(i.id) ?? r?.values.get(i.id) ?? i.value, i.id)
            )
            .join('') || note('方案中尚无参数。')
        );
      const why = (r?.log || [])
        .map((a) =>
          entry(
            'chartPick',
            a.nodeId,
            a.name,
            window.LD.icon('point'),
            (B.statuses[a.status] || a.status) + (a.reason ? ' · ' + a.reason : ''),
            a.nodeId === v.id
          ).replace('data-sb=', focusItem(k, a.nodeId) + ' data-sb=')
        )
        .join('');
      if (tab === 'log') return why || note('单步执行后显示每个节点的判断。');
      const ask = r?.log.find((a) => a.status === 'unknown' && a.reason?.startsWith('需要给出动作结果'));
      return (
        row(
          select('treeEvent', '事件', maybe('不注入事件', e.chartEvents()), v.event || ''),
          field('treeAdvance', '推进秒数', v.advance ?? 0, 'number', '', 'min="0"'),
          primary('treeStep', '单步', 'play')
        ) +
        (r
          ? '<strong>' +
            esc(
              '第 ' +
                r.turn +
                ' 步 · ' +
                B.statuses[r.status] +
                ' · ' +
                (r.reason || B.statuses[r.result] || r.result)
            ) +
            '</strong>'
          : '') +
        (ask
          ? row(
              ...['success', 'failure', 'running'].map((id) =>
                btn(
                  'treeAnswer',
                  B.statuses[id],
                  '',
                  id,
                  '',
                  '确认「' + ask.name + '」' + B.statuses[id],
                  focusItem(k, ask.nodeId)
                )
              )
            )
          : '') +
        why
      );
    }
    function step(answers) {
      const v = e.v,
        values = new Map([...(v.result?.values || []), ...(v.inputs || [])]);
      v.result = B.tickTree(e.d, e.machine, v.result || {}, {
        advance: v.advance || 0,
        values,
        events: v.event ? [v.event] : [],
        answers
      });
      v.event = '';
      v.advance = 0;
      v.inputs = new Map();
      e.render();
    }
    Object.assign(A, {
      treeAdd: (type) => create(type),
      treeWrap: (id) => create('invert', id ? new Set([id]) : e.v.ids),
      treeFold: (id) =>
        edit((d) => {
          const n = B.find(d.behaviorNodes, id);
          n.folded = !n.folded;
        }),
      treeDirection: () => C.treeFlow(e.machine.direction === 'right' ? 'down' : 'right'),
      treeLayout: () => edit((d) => B.treeLayout(d, e.machine, true), '已整理，执行顺序不变'),
      treeExtract: (mode) => {
        const n = e.chartItem,
          copy = mode === 'copy';
        B.ask(
          copy ? '复制为独立子树' : '提取为子行为',
          '图名',
          n.name + (copy ? ' 副本' : ''),
          (name) => {
            let id;
            if (
              edit((d) => {
                id = B.extractTree(d, n.id, name, copy).id;
              })
            )
              e.openTab(id);
          },
          copy ? '复制' : '提取',
          copy ? '原分支留在当前图中。' : '保留原节点及内部顺序，在原位置调用这棵子树。'
        );
      },
      treeStep: () => step(),
      treeAnswer: (v, b) => step(new Map([[b.dataset.object, v]]))
    });
    e.moves[k] = (id, to, before, inside) => {
      const dest = tree().map.get(to);
      if (!dest) return;
      edit((d) => {
        B.graft(d, id, inside ? to : dest.parentId, inside ? '' : to, before);
        if (inside) B.find(d.behaviorNodes, to).folded = false;
      });
    };
    Object.assign(C, {
      treeType: (type) =>
        e.setItem((r, d) => {
          if (tree().below(r.id).length > B.nodeLimit(type)) throw Error('请先移走多余的子节点');
          e.clearArgs(d, 'nodeId', r.id);
          for (const key of [
            'result',
            'literal',
            'ruleId',
            'randomId',
            'inputId',
            'eventId',
            'test',
            'op',
            'targetId',
            'capsuleId',
            'capsuleRef',
            'mode',
            'threshold',
            'count',
            'seconds'
          ])
            delete r[key];
          r.nodeType = type;
        }),
      treeValue: (v) => e.setItem((r) => (r.literal = B.parseValue(e.sc.inputMap.get(r.inputId), v))),
      treeResult: (v) => e.setItem((r) => (r.result = v === 'custom' ? '已完成' : v)),
      treeFlow: (direction) =>
        edit((d) => {
          const m = B.find(d.machines, ui.machineId);
          m.direction = direction;
          B.treeLayout(d, m, true);
        }),
      treeEvent: (v) => (e.v.event = v),
      treeAdvance: (v) => (e.v.advance = v),
      treeInput: (v, id) => (e.v.inputs ??= new Map()).set(id, B.parseValue(e.sc.inputMap.get(id), v))
    });
    e.views.tree = {
      html,
      controls,
      palette,
      outline,
      inspector,
      options,
      debug,
      label: '单步推演',
      runButton: () => btn('bottom', '推演', 'play', 'run', ui.bottom === 'run' ? 'is-on' : 'ld-primary'),
      status: () => tree().nodes.length + ' 个节点 · ' + (e.v.result ? B.statuses[e.v.result.status] : '编辑中'),
      key: (ev, key) => {
        if ((key === 'delete' || key === 'backspace') && e.v.ids.size) A.itemRemove('', { dataset: { kind: k } });
      }
    };
  }
  B.modules.push(install);
})();

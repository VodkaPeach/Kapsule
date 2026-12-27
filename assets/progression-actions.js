'use strict';
(() => {
  const P = window.PG,
    { esc, form, select, pairs, input, btn, row, note, check, memo, dialog, bind, heading, narrow } = P.ui;
  const X = window.WorkspaceIO;
  function copyRows(d, ids, graphId) {
    const members = P.dependents(d, { growthItems: new Set(ids) });
    const rows = Object.fromEntries(
      P.collections.map((k) => [k, structuredClone(d[k].filter((r) => members[k]?.has(r.id)))])
    );
    P.copyExtras?.(d, rows, graphId);
    return rows;
  }
  function pasteRows(s, source, graphId, opt = {}) {
    source = P.beforePaste?.(s, source, graphId, opt) || source;
    const d = s.progression,
      ids = Object.fromEntries(P.collections.map((k) => [k, new Map(source[k].map((r) => [r.id, P.id()]))]));
    const names = new Map(),
      a = P.index(s);
    if (opt.newCapsules) {
      for (const n of source.growthItems) {
        const item = a.items.get(n.capsuleId);
        if (!item || names.has(item.id)) continue;
        const copy = { ...structuredClone(item), id: P.id(), title: item.title + ' 副本' };
        names.set(item.id, copy.id);
        s.items.push(copy);
      }
    }
    const inserted = [];
    const ref = (kind, id) => ids[kind]?.get(id) || id;
    for (const k of P.collections)
      for (const original of source[k]) {
        const r = structuredClone(original);
        const t = P.target(k, r);
        const external = t && t[1] === 'growthItems' && r[t[0]] && !ids.growthItems.has(r[t[0]]);
        if (external && opt.release && k === 'growthConditions') continue;
        if (t && r[t[0]] && !ids[t[1]]?.has(r[t[0]]) && !a[t[1]].has(r[t[0]])) {
          r.pending = { source: s.meta.title || '本工程', name: r[t[0]], key: r[t[0]] };
          r[t[0]] = '';
        }
        if (P.owners[k]?.[1] === 'growthGraphs') r.graphId = graphId;
        if (k === 'growthLimits' && opt.rename !== false) r.name += ' 副本';
        if (k === 'growthItems') {
          r.x += opt.dx ?? 40;
          r.y += opt.dy ?? 132;
          if (opt.rename !== false) r.name += ' 副本';
          if (names.has(r.capsuleId)) r.capsuleId = names.get(r.capsuleId);
          inserted.push(r);
        }
        if (t?.[1] === 'items' && names.has(r[t[0]])) r[t[0]] = names.get(r[t[0]]);
        X.translateGrowth(k, r, ref);
        r.id = ids[k].get(r.id);
        d[k].push(r);
      }
    P.afterCopy?.(s, source, ids, graphId, opt);
    return inserted;
  }
  function removeRows(d, removed) {
    P.dependents(d, removed);
    const a = P.index(d);
    for (const { r, key, kind, pendingField = 'pending' } of P.walkRemoval(a, removed).pending) {
      r[pendingField] = { key: r[key], name: a.caption(kind, r[key]) || r[key], source: '本工程' };
      r[key] = '';
    }
    for (const k of P.collections) if (removed[k]?.size) d[k] = d[k].filter((r) => !removed[k].has(r.id));
    P.afterRemove?.(d, removed);
  }
  function cascade(a, ids) {
    const found = new Set(ids);
    for (const id of found)
      for (const v of a.uses('growthItems', id))
        if (v.k === 'growthConditions' && v.item) found.add(v.item.id);
    return [...found].filter((key) => !ids.has(key));
  }
  Object.assign(P, { copyRows, pasteRows, removeRows, cascade });
  P.modules.push((e) => {
    const { ui, actions, host } = e;
    const requireGraph = () => {
      if (e.graph) return true;
      actions.new();
      return false;
    };
    const center = () => e.at(e.board.clientWidth / 2, e.board.clientHeight / 2);
    function free(x, y) {
      const occupied = (x, y) =>
        e.nodes.some((n) => Math.abs(n.x - x) < P.width + 16 && Math.abs(n.y - y) < P.height + 16);
      while (occupied(x, y)) y += 144;
      return [x, y];
    }
    function add(x, y, cap = '', names = []) {
      if (!requireGraph()) return;
      if (x == null) {
        const [cx, cy] = center();
        [x, y] = free(Math.round(cx - P.width / 2), Math.round(cy - P.height / 2));
      }
      const make = (labels) => {
        if (!labels.length) return '请填写成长项名称';
        const result = [];
        e.edit((d) => {
          labels.forEach((name, i) => {
            const n = P.makeItem(d, ui.graphId, name, x + (i % 3) * 264, y + Math.floor(i / 3) * 152, cap);
            result.push(n.id);
          });
          ui.selected = new Set(result);
          ui.placing = '';
          ui.tool = 'select';
          ui.view = 'graph';
        });
        e.hint();
        host.dismiss();
        if (labels.length > 1) e.fit();
        else {
          const [sx, sy] = e.screen(x, y);
          if (
            sx < 0 ||
            sy < 0 ||
            sx + P.width * e.pose().z > e.board.clientWidth ||
            sy + P.height * e.pose().z > e.board.clientHeight
          )
            e.center(e.item);
        }
      };
      if (cap) return make([e.a.items.get(cap).title]);
      if (names.length) return make(names);
      const f = form(
        '添加成长项',
        input('name', '成长项名称', '', 'text', '', 'required autofocus') +
          select('capsule', '关联胶囊', [['', '暂不关联'], ...pairs(e.s.items)], ''),
        (v) => {
          cap = v.capsule;
          return make([v.name.trim()].filter(Boolean));
        },
        '添加'
      );
      f.querySelector('select').onchange = (ev) => {
        if (!f.elements.name.value) f.elements.name.value = e.a.items.get(ev.target.value)?.title || '';
      };
    }
    function connect(source, dest) {
      const path = ui.pathId && e.a.growthPaths.get(ui.pathId)?.itemId === dest ? e.path : e.a.paths(dest)[0];
      if (!path || !e.a.growthItems.has(source) || source === dest) return e.toast('请连接两个不同的成长项');
      if (e.canEditTier && !e.canEditTier('conditions', path.id)) return;
      if (e.a.conditions(path.id).some((c) => c.kind === 'item' && c.targetId === source && !c.parentId))
        return e.toast('这条前置条件已存在');
      e.edit((d) => {
        d.growthConditions.push(
          P.create('growthConditions', {
            pathId: path.id,
            kind: 'item',
            targetId: source,
            ...e.levelFields?.(path.id)
          })
        );
        ui.selected = new Set([dest]);
      });
    }
    function targets(kind) {
      return [...e.a[kind].values()].map((r) => [
        r.id,
        (kind === 'growthItems' ? e.a.caption('growthGraphs', r.graphId) + ' / ' : '') +
          e.a.caption(kind, r.id)
      ]);
    }
    function rule(slot, original = null, cap = '', pref = '', targetPath = '') {
      const k = { condition: 'growthConditions', cost: 'growthCosts', effect: 'growthEffects' }[slot];
      const n = e.item,
        p = e.path;
      if (!n || !p) return;
      const initial =
        original?.kind ||
        pref ||
        (slot === 'condition'
          ? cap
            ? 'holding'
            : 'item'
          : slot === 'effect'
            ? cap
              ? 'resource'
              : 'grant'
            : '');
      const types = slot === 'condition' ? P.conditions : P.effects;
      const kindMap = Object.entries(types).filter(([k]) => k !== 'group');
      const pathId = original?.pathId || targetPath || p.id;
      if (e.canEditTier && !e.canEditTier(slot + 's', pathId)) return;
      const title = (original ? '编辑' : '添加') + P.labels[k];
      const f = form(
        title,
        (slot === 'cost'
          ? ''
          : select('kind', slot === 'condition' ? '判断内容' : '效果类型', kindMap, initial)) +
          '<div class="pg-rule-fields"></div>',
        (v, action, data) => {
          const kind = v.kind || '';
          const t = P.target(k, { kind });
          const props = {};
          if (kind) props.kind = kind;
          if (t) {
            if (!v.target || !e.a[t[1]].has(v.target)) return '请选择目标';
            props[t[0]] = v.target;
          }
          if (v.amount !== undefined) {
            props.amount = Number(v.amount);
            if (
              !Number.isFinite(props.amount) ||
              (slot === 'condition' && kind !== 'item' ? props.amount < 0 : props.amount <= 0)
            )
              return '请检查数量范围';
          }
          if (
            original &&
            k === 'growthEffects' &&
            kind !== 'resource' &&
            P.walkReferences(e.a, k, original.id).some((v) => v.r.convertId || v.r.mode === 'convert')
          )
            return '该奖励仍用于进度转换，请先更改结算或重置规则';
          if (v.notes !== undefined) props.notes = v.notes;
          if (v.dest) props.pathId = v.dest;
          if (e.readRule) {
            const error = e.readRule(k, props, v, data, original);
            if (error) return error;
          }
          if (
            original &&
            slot === 'condition' &&
            (original.targetId !== props.targetId || original.pathId !== (props.pathId || pathId)) &&
            !confirm(
              '改接后将解除原前置「' + e.conditionText(original) + '」，影响「' + n.name + '」。确认更改？'
            )
          )
            return '已保留原条件';
          e.edit((d) => {
            const r = original || P.create(k, slot === 'effect' ? { itemId: n.id } : { pathId });
            delete r.pending;
            delete r.pendingGate;
            if (!original) Object.assign(r, e.levelFields?.(pathId));
            for (const key of [
              'statOp',
              'priority',
              'stack',
              'unit',
              'parameters',
              'overrides',
              'curveId',
              'policy',
              'retention',
              'requirePathId'
            ])
              delete r[key];
            if (original && (original.kind || '') !== kind) {
              delete r.capsuleId;
              delete r.targetId;
              for (const field of [
                'key',
                'high',
                'compare',
                'value',
                'amount',
                'duration',
                'unit',
                'operation'
              ])
                delete r[field];
              r.amount = 1;
            }
            Object.assign(r, props);
            if (!original) d[k].push(r);
          });
        },
        original ? '保存' : '添加'
      );
      const redraw = () => {
        const kind = f.elements.kind?.value || '',
          t = P.target(k, { kind });
        const value =
          (t && (original?.kind === kind || slot === 'cost' ? original?.[t[0]] : '')) ||
          (t?.[1] === 'items' ? cap : '');
        const opts = t ? targets(t[1]) : [];
        let fields = original?.pending
          ? note('待解析 · ' + original.pending.name + ' · ' + original.pending.source, 'pg-warning')
          : '';
        if (original && slot === 'condition' && !original.parentId) {
          const destinations = e.d.growthPaths
            .filter(
              (p) =>
                p.id === pathId ||
                (!original.at &&
                  !p.at &&
                  p.purpose !== 'active' &&
                  e.a.growthPaths.get(pathId)?.purpose !== 'active')
            )
            .map((path) => [path.id, e.a.caption('growthItems', path.itemId) + ' / ' + path.name]);
          fields += select('dest', '后续成长项与途径', destinations, pathId);
        }
        if (t) {
          const label =
            { growthItems: '前置成长项', objects: '区域', levels: '关卡', items: '胶囊' }[t[1]] ||
            P.labels[t[1]];
          fields += select('target', label, [['', '选择' + label], ...opts], value, '', 'required');
          if (!opts.length) fields += note('工程中还没有可选的' + label + '。');
        }
        if (
          ([
            'grant',
            'holding',
            'resource',
            'item',
            'balance',
            'raise',
            'rank',
            'experience',
            'advance'
          ].includes(kind) &&
            !(slot === 'condition' && kind === 'experience')) ||
          slot === 'cost'
        )
          fields += input(
            'amount',
            ['item', 'rank'].includes(kind) ? '要求等级' : slot === 'cost' ? '支付数量' : '数量',
            original?.amount ?? 1,
            'number',
            '',
            ['item', 'raise', 'advance'].includes(kind)
              ? 'required min="1" step="1"'
              : kind === 'rank'
                ? 'required min="0" step="1"'
                : slot === 'condition'
                  ? 'required min="0" step="any"'
                  : 'required min="0.00000001" step="any"'
          );
        if (['area', 'level', 'access'].includes(kind))
          fields += note('此效果授予探索资格。关卡中的门和通路仍需单独验证。');
        fields += e.ruleFields?.(k, kind, original) || '';
        fields += memo('notes', '说明', original?.notes || '', 2);
        f.querySelector('.pg-rule-fields').innerHTML = fields;
        e.mountRule?.(f, k, kind);
      };
      if (f.elements.kind) f.elements.kind.onchange = redraw;
      redraw();
    }
    function deleteRule(id, el) {
      const k = el.dataset.kind,
        r = e.a[k].get(id);
      if (!r) return;
      if (
        e.canEditTier &&
        !e.canEditTier(
          { growthConditions: 'conditions', growthEffects: 'effects', growthCosts: 'costs' }[k],
          r.pathId
        )
      )
        return;
      const label =
        k === 'growthConditions'
          ? e.conditionText(r)
          : k === 'growthEffects'
            ? e.effectText(r)
            : e.targetTitle(k, r);
      const impact = P.walkRemoval(e.a, { [k]: new Set([id]) });
      const descendants = P.cascade(e.a, new Set([e.item.id])).map((key) => e.a.caption('growthItems', key));
      form(
        '移除' + P.labels[k],
        note('「' + e.item.name + '」将移除「' + label + '」。') +
          (impact.warning ? note(impact.warning, 'pg-warning') : '') +
          (k === 'growthConditions'
            ? note(
                '该途径将不再检查这条前置。' +
                  (descendants.length ? '后续关联 ' + descendants.join('、') : ''),
                'pg-warning'
              )
            : ''),
        () => {
          if (impact.warning) return impact.warning;
          e.edit((d) => {
            e.removeRule?.(d, k, r);
            d[k] = d[k].filter((v) => v.id !== id);
          });
        },
        '确认移除'
      );
    }
    function copy() {
      if (ui.selected.size) ui.clip = P.copyRows(e.d, ui.selected);
      return ui.clip;
    }
    function paste(source, opts = {}) {
      if (!source?.growthItems.length || !requireGraph()) return;
      const insert = (v) => {
        e.edit((d, s) => {
          const added = P.pasteRows(s, source, ui.graphId, { ...opts, ...v });
          ui.selected = new Set(added.map((n) => n.id));
        });
        if (e.item) e.center(e.item);
      };
      const info = e.copyWarning?.(source);
      if (!opts.options && !info) return insert({});
      form(
        '复制成长项',
        note('共 ' + source.growthItems.length + ' 项。选区内部的依赖会改接到副本。') +
          check('release', '解除选区外部的前置条件') +
          check('newCapsules', '关联胶囊也复制为新胶囊') +
          (info || ''),
        (v) => insert(v),
        '创建副本'
      );
    }
    function remove(ids = ui.selected, graphs = new Set(), done = () => {}) {
      const a = e.a,
        chosen = new Set(ids);
      for (const g of graphs) for (const n of a.nodes(g)) chosen.add(n.id);
      if (!chosen.size && !graphs.size) return;
      const deps = P.cascade(a, chosen);
      const impact = P.walkRemoval(a, { growthItems: new Set(chosen), growthGraphs: graphs });
      const affected = [...chosen]
        .flatMap((key) => a.uses('growthItems', key))
        .filter((v) => v.item && !chosen.has(v.item.id));
      const choices = targets('growthItems').filter(([key]) => !chosen.has(key));
      const f = form(
        graphs.size ? '删除成长图' : '移除成长项',
        note(
          (graphs.size ? '删除 ' + graphs.size + ' 张成长图，' : '') +
            '移除 ' +
            chosen.size +
            ' 个成长项。胶囊和关卡对象保留。'
        ) +
          note([...chosen].map((id) => a.caption('growthItems', id)).join('、')) +
          impact.pending
            .map((ref) => note(P.referenceName(a, ref) + ' · 移除后待解析', 'pg-warning'))
            .join('') +
          (impact.warning ? note(impact.warning, 'pg-warning') : '') +
          (affected.length
            ? heading('受影响的引用') +
              affected
                .map((v, i) =>
                  select(
                    'replace' + i,
                    P.referenceName(a, v),
                    [['', '保留为待解析引用'], ['@release', '明确解除这条依赖'], ...choices],
                    ''
                  )
                )
                .join('')
            : '') +
          (deps.length
            ? heading('可选的连带移除') +
              deps
                .map((key) =>
                  check(
                    'also',
                    a.caption('growthGraphs', a.growthItems.get(key).graphId) +
                      ' / ' +
                      a.caption('growthItems', key),
                    false,
                    key
                  )
                )
                .join('')
            : ''),
        (v, action, data) => {
          const drop = new Set([...chosen, ...data.getAll('also')]);
          const warning = P.walkRemoval(a, { growthItems: new Set(drop), growthGraphs: graphs }).warning;
          if (warning) return warning;
          const cuts = [...drop]
            .flatMap((key) => a.uses('growthItems', key))
            .filter((ref) => ref.item && !drop.has(ref.item.id));
          if (cuts.some((ref) => drop.has(v['replace' + affected.indexOf(ref)])))
            return '替换目标也列在移除范围中';
          if (
            cuts.some((ref) => !affected.includes(ref)) &&
            !confirm(
              '另有以下引用会保留为待解析状态。\n' +
                cuts
                  .filter((ref) => !affected.includes(ref))
                  .map((ref) => P.referenceName(a, ref))
                  .join('\n') +
                '\n继续移除？'
            )
          )
            return '已保留原设计';
          e.edit((d, s) => {
            const removed = { growthItems: drop, growthGraphs: graphs };
            for (const ref of cuts) {
              const value = v['replace' + affected.indexOf(ref)];
              if (value === '@release') (removed[ref.k] ??= new Set()).add(ref.r.id);
              else if (value) ref.r[ref.key] = value;
              else {
                ref.r.pending = {
                  source: host.source(),
                  key: ref.r[ref.key],
                  name: a.caption(ref.kind, ref.r[ref.key])
                };
                ref.r[ref.key] = '';
              }
            }
            P.removeRows(d, removed);
          });
          done();
        },
        graphs.size ? '确认删除' : '确认移除'
      );
      return f;
    }
    function align(kind) {
      const nodes = e.nodes.filter((n) => ui.selected.has(n.id) && !n.locked);
      const axis = kind.endsWith('x') ? 'x' : 'y';
      if (nodes.length < 2) return e.toast('请选择至少两个未锁定的成长项');
      nodes.sort((a, b) => a[axis] - b[axis]);
      const start = nodes[0][axis],
        end = nodes.at(-1)[axis];
      const distribute = kind.startsWith('space');
      if (distribute && nodes.length < 3) return e.toast('等距分布需要至少三项');
      e.edit(() => {
        nodes.forEach((n, i) => {
          n[axis] = distribute ? Math.round(start + ((end - start) * i) / (nodes.length - 1)) : start;
        });
      });
    }
    e.multiPanel = () =>
      heading('对齐与分布') +
      row(btn('align', '左对齐', '', 'align-x'), btn('align', '顶对齐', '', 'align-y')) +
      row(btn('align', '水平等距', '', 'space-x'), btn('align', '垂直等距', '', 'space-y')) +
      btn('copyOptions', '复制选项', 'copy', '', 'pg-wide');
    Object.assign(e, { add, free, connect, targets, rule, copy, paste, remove });
    Object.assign(actions, {
      align,
      add: () => add(),
      rule: (slot) => rule(slot),
      editRule: (key, b) =>
        rule(
          { growthConditions: 'condition', growthCosts: 'cost', growthEffects: 'effect' }[b.dataset.kind],
          e.a[b.dataset.kind].get(key)
        ),
      deleteRule,
      remove: () => remove(),
      copy: () => copy(),
      paste: () => paste(ui.clip),
      duplicate: () => paste(copy()),
      copyOptions: () => paste(copy(), { options: true }),
      makeCapsule: () =>
        form(
          '新建胶囊',
          input('title', '胶囊名称', '', 'text', '', 'required autofocus') +
            select('group', '所属分组', [['', '未分组'], ...pairs(e.s.groups)], ''),
          (v) => {
            if (!v.title.trim()) return '请填写胶囊名称';
            const cap = {
              id: P.id(),
              title: v.title.trim(),
              groupId: v.group || null,
              summary: '',
              notes: '',
              attrs: [],
              tags: []
            };
            e.edit((d, s) => {
              s.items.push(cap);
              ui.tab = 'capsules';
              ui.search = '';
            }, false);
            host.reveal('left');
          },
          '加入胶囊库'
        ),
      batch: () => {
        if (!requireGraph()) return;
        form(
          '批量添加成长项',
          memo('names', '每行一个名称', '', 8),
          (v) => {
            const names = v.names
              .split(/\r?\n/)
              .map((r) => r.trim())
              .filter(Boolean);
            if (!names.length) return '请至少输入一个成长项名称';
            const x = e.nodes.reduce((m, n) => Math.max(m, n.x + 264), 0);
            add(x, 0, '', names);
          },
          '添加'
        );
      },
      uses: (key) => {
        const entries = e.a.uses('items', key);
        const d = dialog(
          e.a.caption('items', key) + '的引用',
          entries
            .map((v) =>
              v.item
                ? btn('jump', P.referenceName(e.a, v), 'focus', v.item.id, 'pg-wide')
                : note(P.referenceName(e.a, v))
            )
            .join('')
        );
        bind(d, {
          jump: (key) => {
            d.close();
            e.jump(key);
          }
        });
      }
    });
  });
})();

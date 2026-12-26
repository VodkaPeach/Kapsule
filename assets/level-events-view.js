'use strict';
(() => {
  const L = window.LD,
    { esc } = K,
    { row, btn, ib, note, primary, section, divider, hook } = L;
  function eventLabel(rule, sc) {
    const a = rule.event;
    const targets = a.objectId && sc.d.objects.find((o) => o.id === a.objectId);
    const key = a.key || (targets ? sc.name(targets) : sc.items.get(a.itemId || a.capsuleId)?.title);
    return (
      (rule.enabled === false ? '停用 · ' : '') +
      L.events[a.type] +
      (key ? ' · ' + key : '') +
      (a.seconds != null ? ' · ' + a.seconds + ' 秒' : '')
    );
  }
  function describeCondition(c, sc) {
    if (!c) return '无附加条件';
    if (c.args)
      return L.conditions[c.op] + '（' + c.args.map((v) => describeCondition(v, sc)).join('，') + '）';
    if (c.op === 'text') return '待确认 · ' + c.text;
    const o = c.objectId && sc.d.objects.find((o) => o.id === c.objectId);
    const title = c.key || sc.items.get(c.itemId)?.title || (o && sc.name(o)) || L.conditions[c.op];
    return c.op === 'area'
      ? '位于 ' + title
      : title + ' ' + L.comparisons[c.cmp || 'eq'] + ' ' + L.displayValue(c.value);
  }
  function targetName(sc, o) {
    if (!o) return '待修复的目标';
    const path = sc.d.passages.find((r) => r.doorId === o.id);
    const title = sc.name(o);
    return path && path.name !== title ? path.name + ' · ' + title : title;
  }
  function describeResponse(a, sc) {
    const t = a.target;
    let label = '';
    if (t) {
      const ref =
        t.kind === 'capsule'
          ? sc.items.get(t.ref)?.title
          : t.ref && sc.d[L.targetTypes[t.kind]]?.find((o) => o.id === t.ref);
      label =
        t.tag ||
        (typeof ref === 'string'
          ? ref
          : ref && (t.kind === 'object' ? targetName(sc, ref) : ref.name || sc.name(ref))) ||
        L.targets[t.kind];
      if (t.kind === 'capsule') label += ' · 本关全部';
    } else if (a.type === 'delay') label = a.seconds + ' 秒';
    else if (a.itemId) label = (sc.items.get(a.itemId)?.title || '物品') + ' × ' + (a.count ?? 1);
    else if (a.key)
      label =
        a.key +
        (['resource', 'state'].includes(a.type)
          ? a.mode === 'toggle'
            ? ' 取反'
            : (a.mode === 'add' ? ' 增减 ' : ' = ') + (a.formula || L.displayValue(a.value))
          : '');
    else if (a.text) label = a.text;
    return L.responses[a.type] + (label ? ' · ' + label : '');
  }
  const cache = new WeakMap();
  function dataFor(sc) {
    if (cache.has(sc)) return cache.get(sc);
    const list = sc.d.triggers.filter((a) => a.levelId === sc.level.id);
    const entities = L.byId(L.inside(sc.d, sc.level.id).objects.map(sc.data));
    const recipients = (a) =>
      a.responses.flatMap((r, i) =>
        r.target
          ? L.affected(r.target, entities, sc.items, a.event.objectId).map((id) => ({
              id,
              index: i,
              name: L.responses[r.type],
              type: r.target.kind
            }))
          : []
      );
    const sources = (a) =>
      a.event.objectId
        ? [a.event.objectId]
        : a.event.capsuleId
          ? [...entities.values()].filter((o) => o.capsuleId === a.event.capsuleId).map((o) => o.id)
          : [];
    const forward = (a) =>
      a.responses
        .filter((r) => r.type === 'emit')
        .flatMap((r) => list.filter((t) => t.event.type === 'custom' && t.event.key === r.key));
    const byObject = new Map();
    const link = (a, key) => {
      if (!byObject.has(key)) byObject.set(key, new Set());
      byObject.get(key).add(a);
    };
    for (const r of list) {
      for (const id of sources(r)) link(r, id);
      for (const v of recipients(r)) link(r, v.id);
    }
    const data = { list, entities, recipients, sources, forward, byObject };
    cache.set(sc, data);
    return data;
  }
  function graphFor(sc) {
    const { list, entities, recipients, sources, forward } = dataFor(sc);
    const anchors = new Map(),
      nodes = [],
      links = [],
      cols = new Map(),
      floors = L.byId(sc.d.floors);
    function anchor(key, input = false) {
      const o = entities.get(key);
      if (!o) return;
      if (anchors.has(key)) return anchors.get(key);
      const id = '@object/' + key;
      const column = input ? -19 : 37,
        n = cols.get(column) || 0;
      cols.set(column, n + 1);
      nodes.push({
        id,
        row: {},
        fixed: true,
        name: targetName(sc, o),
        sub: floors.get(o.floorId).name + ' · ' + (input ? '事件来源' : '作用目标'),
        initial: [column, n * 10],
        color: o.color,
        objectId: key
      });
      anchors.set(key, id);
      return id;
    }
    const edge = (r, from, to, label) => {
      if (!from || !to || from === to) return;
      links.push({
        id: r.id,
        from,
        to,
        name: label,
        oneWay: true,
        accent: from === r.id,
        off: r.enabled === false
      });
    };
    const dependencies = new Set(list.flatMap((a) => forward(a).map((b) => b.id)));
    for (const r of list) {
      const x = dependencies.has(r.id) ? 18 : 0,
        i = cols.get(x) || 0;
      cols.set(x, i + 1);
      nodes.push({
        id: r.id,
        row: r,
        name: r.name,
        sub: eventLabel(r, sc),
        initial: [x, i * 10],
        color: r.enabled === false ? '#8795a7' : '#2971ce',
        pending: r.enabled === false
      });
      for (const id of sources(r)) edge(r, anchor(id, true), r.id, L.events[r.event.type]);
      for (const other of forward(r)) edge(r, r.id, other.id, other.event.key);
    }
    for (const r of list)
      for (const recipient of recipients(r)) {
        if (recipient.type === 'trigger') edge(r, r.id, recipient.id, recipient.name);
        else if (!sources(r).includes(recipient.id)) edge(r, r.id, anchor(recipient.id), recipient.name);
      }
    return { nodes, links, empty: '从「新建触发器」开始，或在平面选中一个对象添加交互。' };
  }
  function install(e) {
    const { ui, actions } = e;
    const list = () => e.sc.d.triggers.filter((r) => r.levelId === ui.levelId);
    const rule = (id) => e.sc.d.triggers.find((r) => r.id === id);
    const edit = (id) => L.editTrigger(e, rule(id));
    const locateRule = (id) => {
      const r = rule(id);
      if (!r) return;
      if (r.levelId !== ui.levelId) e.go(r.levelId, undefined, [], true);
      e.switchView('events', id);
      const v = graphFor(e.sc).nodes.find((a) => a.id === id);
      if (v) {
        const [x, y] = v.row.node || v.initial;
        e.setPose({ x, y, z: Math.max(e.camera().z, 9) });
      }
    };
    const drop = (id) => {
      const r = rule(id);
      if (!r || !confirm('删除触发器「' + r.name + '」？保留事件来源和目标。')) return;
      ui.graphId = '';
      e.edit((d) => L.clean(d, { triggers: new Set([id]) }), '已删除触发器');
    };
    const controls = () => primary('trigger', '新建触发器', 'add');
    const jump = (name, id) => btn('locate', name, 'pin', id, 'ld-wide-btn');
    const viewLink = (r) => btn('eventJump', r.name, 'link', r.id, 'ld-wide-btn');
    const inspect = (id) => {
      const sc = e.sc;
      const r = rule(id),
        data = dataFor(sc);
      const ref = graphFor(sc).nodes.find((n) => n.id === id)?.objectId;
      if (r)
        return (
          divider(r.name) +
          row(
            primary('trigger', '编辑规则', 'sliders', r.id),
            ib('cloneTrigger', 'copy', '复制触发器', r.id),
            ib('removeTrigger', 'remove', '删除触发器', r.id, 'danger')
          ) +
          (r.missing?.length ? note('待修复 · ' + r.missing.join('、')) : '') +
          section(
            '事件',
            note(eventLabel(r, sc)) +
              note((r.once ? '只触发一次' : '可重复') + (r.cooldown ? ' · 冷却 ' + r.cooldown + ' 秒' : '')) +
              data
                .sources(r)
                .map((k) => jump(sc.name(data.entities.get(k)), k))
                .join('')
          ) +
          section('条件', note(describeCondition(r.condition, sc))) +
          section(
            '响应',
            r.responses
              .map(
                (a, i) =>
                  note(i + 1 + ' · ' + describeResponse(a, sc)) +
                  data
                    .recipients(r)
                    .filter((v) => v.index === i && data.entities.has(v.id))
                    .map((v) => jump(targetName(sc, data.entities.get(v.id)), v.id))
                    .join('')
              )
              .join('') + data.forward(r).map(viewLink).join('')
          ) +
          note(r.notes || '')
        );
      return (
        (ref
          ? divider(sc.name(data.entities.get(ref))) +
            jump('定位到平面', ref) +
            btn('addRule', '添加触发器', 'add', ref)
          : '') +
        section(
          ref ? '关联触发器' : '本关触发器',
          list()
            .filter(
              (a) => !ref || data.sources(a).includes(ref) || data.recipients(a).some((v) => v.id === ref)
            )
            .map((a) => viewLink(a) + note(eventLabel(a, sc)))
            .join('') || note('还没有触发器。')
        ) +
        controls()
      );
    };
    e.netViews.events = {
      name: '事件',
      title: '事件与响应',
      graph: () => graphFor(e.sc),
      inspector: inspect,
      edit: (id) => {
        if (rule(id)) edit(id);
        else {
          const o = graphFor(e.sc).nodes.find((n) => n.id === id)?.objectId;
          if (o) e.locate(o);
        }
      },
      controls: () => controls() + btn('arrange', '整理', 'grid'),
      touch: controls,
      remove: drop,
      summary: () =>
        list().length + ' 个触发器 · ' + list().filter((a) => a.enabled === false).length + ' 个停用'
    };
    Object.assign(actions, {
      trigger: edit,
      addRule: (id) => L.editTrigger(e, null, id),
      eventJump: locateRule,
      removeTrigger: drop,
      cloneTrigger: (id) => L.editTrigger(e, null, null, rule(id)),
      copyTrigger: (id) => {
        ui.copiedTrigger = structuredClone(rule(id));
        e.toast('已复制触发器');
        e.render();
      },
      pasteTrigger: (id) => L.editTrigger(e, null, id, ui.copiedTrigger),
      events: () => e.switchView('events'),
      eventLines: () => {
        ui.eventLines = !ui.eventLines;
        e.render();
      },
      logic: () => {
        const o = e.picked()[0];
        if (o) actions.addRule(o.id);
        else e.switchView('events');
      }
    });
    L.components.events = ['触发器与响应目标', (o, item, sc) => dataFor(sc).byObject.has(o.id)];
    e.quickActions.events = { label: '事件视图', icon: 'link' };
    e.quickActions.eventLines = { label: '切换平面事件线', icon: 'link' };
    L.tools.logic = ['交互与触发器', 'link'];
    if (!L.toolGroups.some((row) => row.includes('logic')))
      L.toolGroups.splice(L.toolGroups.findIndex((r) => r.includes('spawner')) + 1, 0, ['逻辑', 'logic']);
    hook(
      e,
      'startTool',
      (key) => {
        if (key !== 'logic') return false;
        actions.logic();
        return true;
      },
      'first'
    );
    hook(
      e,
      'extraParts',
      (o) => {
        if (!e.sc?.level) return '';
        const data = dataFor(e.sc);
        const rules = [...(data.byObject.get(o.id) || [])];
        const body =
          rules
            .map(
              (r) =>
                row(
                  btn('trigger', r.name, 'sliders', r.id, 'ld-truncate'),
                  ib('eventJump', 'link', '查看事件链', r.id),
                  ib('copyTrigger', 'copy', '复制触发器', r.id),
                  ib('removeTrigger', 'remove', '删除触发器', r.id, 'danger')
                ) + note(eventLabel(r, e.sc))
            )
            .join('') +
          row(
            btn('addRule', '添加触发器', 'add', o.id),
            ui.copiedTrigger ? btn('pasteTrigger', '粘贴', 'copy', o.id) : ''
          ) +
          row(
            btn('eventLines', ui.eventLines ? '收起事件线' : '显示事件线', 'link'),
            btn('events', '事件视图', 'map')
          );
        return section('交互与触发器', body, !!rules.length, String(rules.length));
      },
      'html'
    );
    hook(e, 'searchExtra', (rows) => {
      for (const r of e.sc.d.triggers)
        rows.push({ name: r.name + ' · ' + eventLabel(r, e.sc), tag: '触发器', run: () => locateRule(r.id) });
    });
    hook(e, 'paintExtra', (g, c, opt) => {
      if (!ui.eventLines || !e.sc.level || opt.readOnly) return;
      const { sources, recipients, forward, list } = dataFor(e.sc);
      const lookup = (k) => e.sc.map.get(k);
      g.save();
      g.strokeStyle = g.fillStyle = opt.t.focus;
      g.lineWidth = 1.7;
      const draw = (p, q, label) => {
        if (
          !p ||
          !q ||
          !L.placed(p) ||
          !L.placed(q) ||
          q === p ||
          p.hidden ||
          q.hidden ||
          e.sc.layerMap.get(p.layerId)?.hidden ||
          e.sc.layerMap.get(q.layerId)?.hidden
        )
          return;
        const a = c.screen(L.xy(p)),
          b = c.screen(L.xy(q));
        g.setLineDash([6, 4]);
        L.netLine(g, a, b);
        g.setLineDash([]);
        L.arrow(g, a, L.pointAt(a, b, 0.91), 9);
        L.pill(g, ...L.pointAt(a, b, 0.48), label, opt.t, opt.t.focus);
      };
      for (const r of list)
        for (const id of sources(r)) {
          const o = lookup(id);
          for (const rule of [r, ...forward(r)])
            for (const v of recipients(rule))
              draw(o, lookup(v.id), rule === r ? v.name : rule.name + ' · ' + v.name);
        }
      g.restore();
    });
  }
  L.hook(
    L,
    'previewExtra',
    (c) => {
      const sc = L.scene(c.result),
        d = sc.d,
        rows = [];
      for (const r of d.triggers)
        if (c.included.triggers.has(r.id))
          rows.push(
            r.name +
              ' · ' +
              eventLabel(r, sc) +
              ' → ' +
              r.responses.map((a) => describeResponse(a, sc)).join('，')
          );
      for (const r of d.players)
        if (c.included.players.has(r.id))
          rows.push(r.name + ' · ' + r.modes.map((m) => m.name + ' ' + m.speed).join(' / '));
      for (const r of d.journeys)
        if (c.included.journeys.has(r.id))
          rows.push(
            r.name + ' · ' + r.steps.length + ' 步 · ' + r.steps.map((a) => L.steps[a.type]).join(' → ')
          );
      return rows.length
        ? '<details class="ld-plan-preview" open><summary>事件与走查 · ' +
            rows.length +
            '</summary><ul>' +
            rows.map((t) => '<li>' + esc(t) + '</li>').join('') +
            '</ul></details>'
        : '';
    },
    'html'
  );
  const displayValue = (v) =>
    typeof v === 'boolean'
      ? v
        ? '是'
        : '否'
      : { open: '开启', closed: '关闭', locked: '上锁' }[v] || String(v);
  Object.assign(L, { eventLabel, describeCondition, describeResponse, eventGraph: graphFor, displayValue });
  L.modules.push(install);
})();

'use strict';
(() => {
  const L = window.LD;
  const ref = (kind, ref) => ({ kind, ref });
  function areaGraph(paths, include = () => true) {
    const edges = new Map();
    function link(a, b) {
      if (!edges.has(a)) edges.set(a, new Set());
      edges.get(a).add(b);
    }
    for (const p of paths)
      if (include(p)) {
        link(p.from, p.to);
        if (!p.oneWay) link(p.to, p.from);
      }
    return (start) => {
      const reached = new Set([start]);
      for (const from of reached) for (const to of edges.get(from) || []) reached.add(to);
      return reached;
    };
  }
  function keyItems(c, negate = false) {
    if (!c) return new Set();
    if (c.op === 'not') return keyItems(c.args[0], !negate);
    if (c.op === 'item' && L.compare(0, c.cmp, c.value) === negate) return new Set([c.itemId]);
    if (!c.args) return new Set();
    const [first, ...others] = c.args.map((a) => keyItems(a, negate));
    if ((c.op === 'all') !== negate) return new Set([...first, ...others.flatMap((s) => [...s])]);
    return new Set([...first].filter((id) => others.every((s) => s.has(id))));
  }
  const responseEvents = (r) => {
    const out = [];
    for (const a of r.responses) {
      if (a.type === 'emit') out.push(['custom', a.key]);
      if (a.type === 'state' || a.type === 'resource') out.push(['state', a.key]);
      if (a.type === 'give' || a.type === 'take') out.push([a.type === 'give' ? 'gain' : 'lose', a.itemId]);
    }
    return out;
  };
  function cycles(rules) {
    const index = new Map();
    for (const r of rules) {
      if (r.once || r.enabled === false) continue;
      const e = r.event,
        k = JSON.stringify([e.type, e.key || e.itemId]);
      if (!index.has(k)) index.set(k, []);
      index.get(k).push(r);
    }
    const graph = new Map();
    for (const group of index.values())
      for (const r of group)
        graph.set(
          r,
          responseEvents(r).flatMap((e) => index.get(JSON.stringify(e)) || [])
        );
    const done = new Set(),
      active = new Set(),
      found = [];
    // Iterative DFS keeps an imported chain from consuming the call stack.
    for (const root of graph.keys()) {
      if (done.has(root)) continue;
      const stack = [{ r: root, i: 0 }];
      while (stack.length) {
        const f = stack.at(-1);
        active.add(f.r);
        const next = graph.get(f.r)[f.i++];
        if (!next) {
          done.add(f.r);
          active.delete(f.r);
          stack.pop();
          continue;
        }
        if (active.has(next)) {
          const loop = stack.slice(stack.findIndex((a) => a.r === next)).map((a) => a.r);
          found.push(loop);
          if (found.length >= 200) return found;
        } else if (!done.has(next)) stack.push({ r: next, i: 0 });
      }
    }
    return found;
  }
  function topologyChecks(c) {
    const { sc, areas, paths, triggers, ports, player, startArea, owner, issue, objects, at } = c;
    const all = areaGraph(paths),
      reachable = startArea ? all(startArea) : new Set();
    const exits = triggers.filter((t) => t.enabled !== false && t.responses.some((a) => a.type === 'escape'));
    if (!exits.length && !ports.some((p) => p.enabled && p.targetId))
      issue('topology', 'no-exit', [], '本关未配置出口', '没有可用的出入口或撤离响应。若无需撤离，可忽略。', {
        basis: 'manual'
      });
    const connected = new Set(),
      floors = new Set();
    for (const p of paths) {
      const a = objects.get(p.from),
        b = objects.get(p.to);
      connected.add(a.id);
      connected.add(b.id);
      if (a.floorId !== b.floorId) {
        floors.add(a.floorId);
        floors.add(b.floorId);
      }
      if (p.oneWay && !all(p.to).has(p.from))
        issue(
          'topology',
          'no-return',
          [ref('passages', p.id)],
          p.name + ' · 单向通行后无法原路返回',
          '从「' + b.name + '」没有连回「' + a.name + '」的有向路径。已按全部通路开启计算。',
          { ...at(p.doorId || p.to), passageId: p.id }
        );
    }
    for (const o of areas)
      if (areas.length > 1 && !connected.has(o.id))
        issue(
          'topology',
          'isolated',
          [ref('objects', o.id)],
          o.name + ' · 孤立区域',
          '拓扑中没有与此区域相连的通路。',
          { ...at(o.id), severity: 'info' }
        );
    if (sc.floors.length > 1)
      for (const f of sc.floors)
        if (!floors.has(f.id))
          issue(
            'topology',
            'no-stairs',
            [ref('floors', f.id)],
            f.name + ' · 缺少跨层通路',
            '本关其他空间层无法通过拓扑通路到达这里。',
            { floorId: f.id }
          );
    if (startArea)
      for (const r of new Set([
        ...exits,
        ...triggers.filter((a) => a.required || a.responses.some((b) => b.type === 'goal'))
      ])) {
        const area = owner(r.event.objectId);
        if (!area || reachable.has(area)) continue;
        issue(
          'topology',
          'unreachable',
          [ref('triggers', r.id), ref('objects', area), ref('players', player.id)],
          r.name + ' · 目标区域不可达',
          player.name +
            ' 从「' +
            objects.get(startArea).name +
            '」出发，即使全部通路开启也到不了「' +
            objects.get(area).name +
            '」。',
          { ...at(r.event.objectId), triggerId: r.id, basis: 'config', severity: 'error' }
        );
      }
    for (const p of ports)
      if (p.unresolved || (p.enabled && !p.targetId))
        issue(
          'topology',
          'portal-missing',
          [ref('portals', p.id)],
          p.name + ' · 出入口尚未连接',
          p.targetName || '请选择目标关卡的出入口。',
          { floorId: p.floorId, point: L.xy(p), portalId: p.id }
        );
  }
  function* lockChecks(c) {
    const { paths, player, startArea, triggers, objects, owner, sc, issue, at } = c;
    if (!startArea || !player?.id) return;
    const held = new Set((player.inventory || []).filter((a) => a.count > 0).map((a) => a.itemId));
    const rules = triggers.filter((r) => r.enabled !== false),
      sources = new Map();
    for (const r of rules)
      for (const a of r.responses)
        if (a.type === 'give') {
          if (!sources.has(a.itemId)) sources.set(a.itemId, []);
          sources.get(a.itemId).push(objects.get(r.event.objectId));
        }
    for (const p of paths) {
      if (!p.initial || p.initial === 'open') continue;
      const openers = rules.filter((r) =>
        r.responses.some(
          (a) =>
            a.type === 'open' &&
            ((a.target.kind === 'object' && a.target.ref === p.doorId) ||
              (a.target.kind === 'passage' && a.target.ref === p.id))
        )
      );
      if (!openers.length) continue;
      const keys = openers.map((a) => keyItems(a.condition));
      for (const itemId of keys[0]) {
        if (!itemId || held.has(itemId) || !keys.every((s) => s.has(itemId))) continue;
        const pickups = sources.get(itemId) || [...objects.values()].filter((o) => o.capsuleId === itemId);
        const locations = pickups.map((o) => owner(o?.id));
        if (!locations.length || locations.some((id) => !id)) continue;
        const except = areaGraph(
          paths,
          (a) => a.id !== p.id && (!p.doorId || p.doorId !== a.doorId)
        )(startArea);
        if (locations.some((a) => except.has(a)) || !locations.some((a) => areaGraph(paths)(startArea).has(a)))
          continue;
        const title = sc.items.get(itemId).title;
        const layer = c.floors.get(player.floorId);
        let bypass = false,
          checked = false;
        for (const o of pickups) {
          if (!o || o.floorId !== player.floorId || !L.placed(o)) continue;
          try {
            const path = yield* L.findPath(layer, {
              kind: 'distance',
              playerId: player.id,
              start: L.xy(c.model),
              end: L.xy(o),
              targetId: o.id
            });
            checked = true;
            if (path.points?.length) {
              bypass = true;
              break;
            }
          } catch {
            /* A graph check is still useful if the grid is too large or the start is obstructed. */
          }
        }
        if (bypass) {
          issue(
            'rules',
            'key-bypass',
            [ref('passages', p.id), ref('items', itemId), ref('players', player.id)],
            p.name + ' · 拓扑自锁，平面可绕行',
            player.name + ' 可以在平面接近「' + title + '」的获取点，请核对墙体和漏画的通路。',
            {
              ...at(p.doorId || p.to),
              triggerId: openers[0].id,
              passageId: p.id,
              severity: 'info',
              basis: 'config'
            }
          );
          continue;
        }
        issue(
          'rules',
          'key-lock',
          [ref('passages', p.id), ref('items', itemId), ref('players', player.id)],
          p.name + ' · 钥匙自锁',
          player.name +
            ' 起步没有「' +
            title +
            '」。已知获取点在「' +
            objects.get(locations[0]).name +
            '」等门后区域，开门又需要它。' +
            (checked ? '当前步长下未找到绕行路线。' : '平面绕行未验证。'),
          {
            ...at(p.doorId || p.to),
            triggerId: openers[0].id,
            passageId: p.id,
            severity: 'error',
            basis: 'config'
          }
        );
      }
    }
  }
  function* ruleChecks(c) {
    const { sc, objects, triggers, paths, at, issue } = c;
    const writes = new Map(),
      sends = new Set();
    for (const r of triggers)
      if (r.enabled !== false) for (const a of r.responses) if (a.type === 'emit') sends.add(a.key);
    for (const r of triggers) {
      const ev = r.event,
        target = objects.get(ev.objectId);
      const id = ref('triggers', r.id),
        loc = { ...at(ev.objectId), triggerId: r.id };
      if (r.missing?.length)
        issue('rules', 'missing', [id], r.name + ' · 引用已失效', r.missing.join('、'), {
          ...loc,
          severity: 'error'
        });
      let reason = '';
      if (r.enabled === false) reason = '规则已停用';
      else if (target?.enabled === false) reason = '事件对象初始停用';
      else if (
        ev.type === 'interact' &&
        ev.capsuleId &&
        ![...objects.values()].some((o) => o.capsuleId === ev.capsuleId)
      )
        reason = '本关没有匹配实例，请核对随机生成';
      else if (ev.type === 'custom' && !sends.has(ev.key))
        reason = '没有找到发送「' + ev.key + '」的响应，请核对路线点或人工触发';
      if (reason && r.required)
        issue('rules', 'required', [id], r.name + ' · 必需机关可能无法触发', reason, {
          ...loc,
          severity: r.enabled === false ? 'error' : 'warning',
          basis: r.enabled === false ? 'confirmed' : 'manual'
        });
      if (r.enabled === false) continue;
      let text = '';
      L.visitCondition(r.condition, (a) => {
        if (a.op === 'text') text = a.text;
      });
      if (text || r.responses.some((a) => a.type === 'manual' || a.type === 'custom'))
        issue('rules', 'manual-rule', [id], r.name + ' · 需要人工判断', text || '含人工推进或自定义说明。', {
          ...loc,
          severity: 'info',
          basis: 'manual'
        });
      const signal = [
        ev.type,
        ev.key,
        ev.objectId,
        ev.capsuleId,
        ev.itemId,
        ev.routeId,
        ev.pointId,
        ev.seconds
      ];
      let t = 0;
      for (const a of r.responses) {
        if (a.type === 'delay') {
          t += a.seconds;
          continue;
        }
        const door = ['open', 'close', 'lock'].includes(a.type);
        let key, value;
        if (door || ['enable', 'disable', 'hide', 'show'].includes(a.type)) {
          const target = a.target;
          const k = door && target.kind === 'passage' && paths.find((p) => p.id === target.ref)?.doorId;
          key = [
            door ? 'door' : ['hide', 'show'].includes(a.type) ? 'show' : 'enable',
            k ? 'object' : target.kind,
            k || target.ref || target.tag
          ];
          value = a.type;
        } else if (['state', 'resource'].includes(a.type) && !['add', 'toggle'].includes(a.mode)) {
          key = [a.type, a.key];
          value = a.formula ?? a.value;
        } else continue;
        const slot = JSON.stringify([signal, key, t]),
          old = writes.get(slot);
        if (old && old.value !== value)
          issue(
            'rules',
            'conflict',
            [ref('triggers', old.rule.id), id, JSON.stringify(key.slice(0, 2))],
            r.name + ' · 响应可能冲突',
            '同一事件在 ' +
              t +
              ' 秒后有两次不同写入。请核对「' +
              old.rule.name +
              '」和「' +
              r.name +
              '」的条件与顺序。',
            { ...loc, basis: 'manual' }
          );
        else writes.set(slot, { rule: r, value });
      }
    }
    for (const loop of cycles(triggers)) {
      const r = loop[0];
      issue(
        'rules',
        'cycle',
        loop.map((a) => ref('triggers', a.id)),
        r.name + ' · 事件可能循环',
        loop
          .concat(r)
          .map((a) => a.name)
          .join(' → ') + '。检查条件、冷却或改为只触发一次。',
        { ...at(r.event.objectId), triggerId: r.id, basis: 'manual' }
      );
    }
    yield* lockChecks(c);
  }
  Object.assign(L, { issueRef: ref, areaGraph, keyItems, ruleCycles: cycles, topologyChecks, ruleChecks });
})();

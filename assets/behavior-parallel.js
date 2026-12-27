'use strict';
window.SB.readerModule(() => {
  const B = window.SB;
  const interrupts = {
    pause: '暂停并保留进度',
    cancel: '中断并清除进度',
    wait: '等待通道可用',
    protect: '保持已取得的通道'
  };
  const group = (b) => b.slot || '主行为';
  function activePlans(s, o = {}) {
    const d = s.behavior,
      links = d.behaviorBindings.filter((a) => a.capsuleId && a.capsuleId === o.capsuleId);
    const local = d.behaviorOverrides.find((a) => o.id && a.objectId === o.id && !a.objectSource);
    const included = new Set(),
      sets = new Map();
    for (const b of links) {
      if (b.combination === 'parallel') {
        if (local?.plans ? local.plans.includes(b.planId) : b.enabled !== false) included.add(b.planId);
        continue;
      }
      const id = group(b);
      if (!sets.has(id)) sets.set(id, []);
      sets.get(id).push(b);
    }
    for (const list of sets.values()) {
      const selected =
        list.find((b) => b.planId === local?.planId) ||
        list.find((b) => local?.plans?.includes(b.planId)) ||
        (!local?.plans && (list.find((b) => b.primary && b.enabled !== false) || list.find((b) => b.enabled)));
      if (selected) included.add(selected.planId);
    }
    if (local?.planId && links.some((b) => b.planId === local.planId && b.combination === 'parallel'))
      included.add(local.planId);
    if (
      !included.size &&
      !local?.plans &&
      links.length &&
      !links.some((b) => b.combination || b.enabled !== undefined)
    )
      included.add(links[0].planId);
    return d.behaviorPlans.filter((p) => included.has(p.id));
  }
  const byPriority = (a, b) => (b.priority || 0) - (a.priority || 0) || B.byOrder(a, b);
  function channels(d, p, state) {
    return B.planRows(d, 'behaviorChannels', p.id).filter((a) => !a.stateId || state === a.stateId);
  }
  function contend(d, entries, previous = []) {
    const old = new Set(previous),
      used = new Map(),
      winners = [],
      losers = [];
    const claims = entries
      .map((a) => {
        const p = B.find(d.behaviorPlans, a.planId || a.id);
        if (!p) throw Error('未找到请求通道的行为方案');
        const requested = channels(d, p, a.stateId || a.at);
        const priority =
          a.priority ?? Math.max(p.priority ?? 50, ...requested.map((c) => c.priority ?? -Infinity));
        const protect =
          old.has(p.id) &&
          (a.protect || p.interrupt === 'protect' || requested.some((r) => r.interrupt === 'protect'));
        return { id: p.id, p, requested, priority, protect };
      })
      .sort((a, b) => Number(b.protect) - Number(a.protect) || byPriority(a, b));
    for (const a of claims) {
      const blocked = a.requested.find(
        (c) => used.has(c.name) && (c.mode === 'exclusive' || used.get(c.name).mode === 'exclusive')
      );
      if (blocked) {
        const holder = used.get(blocked.name);
        losers.push({
          id: a.id,
          by: holder.id,
          name: blocked.name,
          reason: '「' + blocked.name + '」已由「' + holder.name + '」使用',
          action: blocked.interrupt || a.p.interrupt || 'wait',
          priority: a.priority
        });
      } else {
        winners.push(a.id);
        for (const c of a.requested) used.set(c.name, { id: a.id, name: a.p.name, mode: c.mode });
      }
    }
    return { winners, losers, used };
  }
  function writeConflicts(d, planIds) {
    const fields = new Map(),
      own = B.owners(d),
      inputs = B.byId(d.behaviorInputs);
    for (const step of d.behaviorSteps) {
      const p = own.plan('behaviorSteps', step),
        i = inputs.get(step.inputId);
      if (
        !planIds.includes(p) ||
        !i ||
        step.draft ||
        !B.variableOps.includes(step.kind) ||
        !['shared', 'public'].includes(i.scope)
      )
        continue;
      const key = i.scope + '/' + (i.sharedKey || i.name);
      if (!fields.has(key)) fields.set(key, new Set());
      fields.get(key).add(p);
    }
    return [...fields]
      .filter(([, plans]) => plans.size > 1)
      .map(([key, plans]) => ({ name: key.split('/').slice(1).join('/'), plans: [...plans] }));
  }
  function dispatch(d, event, objects, rule = {}) {
    const origin = objects.find((o) => o.id === event.sender),
      recipients = new Set(),
      sender = event.sender;
    for (const o of objects) {
      if (o.active === false) continue;
      const id = o.id;
      switch (rule.receiver || 'self') {
        case 'self':
          if (sender === id) recipients.add(id);
          break;
        case 'object':
          if (id === rule.recipient || (!rule.recipient && id === event.target)) recipients.add(id);
          break;
        case 'capsule':
          if (o.capsuleId && o.capsuleId === (rule.capsuleId || rule.recipient)) recipients.add(id);
          break;
        case 'nearby': {
          const at = event.position || origin;
          if (
            at &&
            Math.hypot(o.x - at.x, o.y - at.y) <= (rule.radius ?? 0) &&
            (!at.floorId || at.floorId === o.floorId)
          )
            recipients.add(id);
          break;
        }
        case 'team':
          if (o.teams?.includes(rule.recipient)) recipients.add(id);
          break;
        case 'participants':
          if (event.participants?.includes(id)) recipients.add(id);
          break;
        case 'all':
          recipients.add(id);
          break;
      }
    }
    return [...recipients].map((id) => ({
      ...structuredClone(event),
      receiver: id,
      source: event.source || sender,
      via: [...(event.via || []), sender]
    }));
  }
  function payload(d, eventId, values) {
    const fields = d.behaviorEventFields.filter((a) => a.eventId === eventId),
      data = { ...values };
    for (const f of fields) {
      const value = data[f.name] ?? f.value;
      if (value == null) {
        if (f.required) throw Error('事件缺少必填参数 · ' + f.name);
        continue;
      }
      if (!B.accepts(f, value)) throw Error('事件参数类型不符 · ' + f.name);
      data[f.name] = value;
    }
    return data;
  }
  B.diagnostics.push((s, sc, add) => {
    if (sc.plan?.mainId !== sc.machine?.id) return;
    const d = s.behavior,
      p = sc.plan,
      seen = new Set();
    for (const b of d.behaviorBindings.filter((b) => b.planId === p.id && b.capsuleId)) {
      const ids = activePlans(s, { capsuleId: b.capsuleId }).map((a) => a.id);
      if (!ids.includes(p.id)) continue;
      for (const conflict of writeConflicts(d, ids))
        if (conflict.plans.includes(p.id) && !seen.has(conflict.name)) {
          seen.add(conflict.name);
          const a = add(
            'writes-' + conflict.name,
            '并行行为可能同时写入「' + conflict.name + '」',
            null,
            null,
            '警告',
            '指定配置',
            conflict.plans
          );
          a.category = '并行与中断';
        }
      const state = ids.map((id) => ({
        planId: id,
        at: B.find(d.machines, B.find(d.behaviorPlans, id)?.mainId)?.initialId
      }));
      for (const blocked of contend(d, state).losers)
        if (blocked.id === p.id) {
          const a = add(
            'channel-' + b.id,
            blocked.reason + ' · ' + interrupts[blocked.action],
            null,
            null,
            '提示',
            '指定配置',
            [blocked]
          );
          a.category = '并行与中断';
        }
    }
  });
  Object.assign(B, { interrupts, activePlans, channels, contend, writeConflicts, dispatch, payload });
});

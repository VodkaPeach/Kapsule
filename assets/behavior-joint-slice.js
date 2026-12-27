'use strict';
(() => {
  const B = window.SB;
  // A partial map never runs a simulation. Only include the runtime inputs of whole, playable levels.
  function jointSlice(s, state, full, issues) {
    const d = s.behavior;
    if (!d?.behaviorOverrides.length) return;
    const levels = B.byId(state.levelDesign.floors),
      objects = B.byId(state.levelDesign.objects);
    const selected = d.behaviorOverrides.filter((a) => a.walk && !a.objectSource && objects.has(a.objectId));
    const locals = selected.filter((a) => full.has(levels.get(objects.get(a.objectId).floorId)?.levelId));
    if (locals.length !== selected.length)
      issues.push('局部地图省略了联合推演。请选择完整关卡以保留实例行为与事件联动。');
    if (!locals.length) return;
    const out = B.empty(),
      plans = new Set(),
      caps = new Set(),
      own = B.owners(d);
    const ids = new Set(locals.map((a) => a.id));
    for (const a of locals) {
      const o = objects.get(a.objectId);
      for (const p of B.activePlans(s, o)) plans.add(p.id);
      caps.add(o.capsuleId);
    }
    const kinds = B.inheritedKinds.filter((k) => k !== 'behaviorMarks');
    const lookups = Object.fromEntries(kinds.map((k) => [k, B.byId(d[k])]));
    for (const planId of plans) {
      for (const [k, rows] of Object.entries(B.family(d, planId, kinds)))
        for (const row of rows) {
          for (const [f, t] of Object.entries(B.references[k])) {
            const id = row[f];
            if (!id || f === 'baseId') continue;
            const ref = lookups[t]?.get(id);
            if (ref) plans.add(own.plan(t, ref));
          }
          const { notes, description, ownFields, ...fields } = row;
          out[k].push(structuredClone(fields));
        }
    }
    out.behaviorBindings = structuredClone(
      d.behaviorBindings.filter((a) => plans.has(a.planId) && caps.has(a.capsuleId))
    );
    out.behaviorOverrides = structuredClone(locals);
    out.behaviorLinks = structuredClone(
      d.behaviorLinks.filter((a) => ids.has(a.overrideId) && plans.has(a.planId) && a.enabled !== false)
    );
    for (const a of out.behaviorLinks)
      if (a.objectSource || (a.objectId && !objects.has(a.objectId))) {
        issues.push('移动步骤引用了范围外的对象，走查会报告不可达。');
        a.objectSource = 'outside';
        a.objectId = 'outside';
      }
    // Only the referred base attributes/ranges are needed for formulas and explicit sensing.
    const present = new Set(state.items.map((i) => i.id));
    const keys = new Map();
    for (const a of [...out.behaviorInputs, ...out.behaviorSenses]) {
      if (!a.capsuleId || present.has(a.capsuleId)) continue;
      if (!keys.has(a.capsuleId)) keys.set(a.capsuleId, new Set());
      keys.get(a.capsuleId).add(a.attrKey || a.rangeId);
    }
    for (const [id, fields] of keys) {
      const i = B.find(s.items, id);
      if (!i) continue;
      state.items.push(
        structuredClone({
          id,
          title: i.title,
          attrs: i.attrs?.filter((a) => fields.has(a.key)),
          appearance: { ranges: i.appearance?.ranges?.filter((a) => fields.has(a.id)) || [] }
        })
      );
    }
    state.behavior = out;
  }
  B.jointSlice = jointSlice;
})();

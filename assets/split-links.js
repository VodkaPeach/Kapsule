'use strict';
(() => {
  const { $, esc } = K;
  // A pane describes the selected object. Its name is display-only, never an identity.
  K.paneObject = (kind, row, refs = [], options = {}) =>
    row && {
      ...options,
      kind,
      id: row.id,
      name: options.name || row.name || row.title || row.label || row.text || options.fallback,
      refs: [...new Set(refs.filter((id) => typeof id === 'string' && id))]
    };

  function writingUses(s, o) {
    const idx = window.GW.index(s.writing);
    const links = new Set();
    for (const link of s.uiDesign.uiCopyLinks) {
      const usage = idx.usages.get(link.usageId);
      if (usage?.archived) continue;
      if (
        o.kind === 'usages'
          ? o.id === link.usageId
          : o.entryId && o.entryId === (usage ? usage.entryId : link.entryId)
      )
        links.add(link.id);
    }
    if (!links.size) return [];
    const rows = [];
    for (const t of K.eachTarget(s, 'ui')) {
      if (links.has(t.row.copyId)) rows.push(t);
    }
    for (const layout of s.uiDesign.uiLayouts) {
      if (!links.has(layout.values?.copyId)) continue;
      const t = window.UID.layoutTarget(s, layout.id);
      if (t) rows.push({ ...t, path: [t.path, layout.name || '布局覆盖'].filter(Boolean).join(' · ') });
    }
    return rows;
  }
  function matches(s, from, to, o) {
    if (from === 'ui' && to === 'writing' && o.writing) {
      const { kind, id } = o.writing;
      const t = { kind, id };
      const entry = window.GW.index(s.writing)[kind]?.get(id);
      return entry && !entry.deleted && !entry.archived ? [t] : [];
    }
    if (from === 'writing' && to === 'ui') {
      const targets = writingUses(s, o);
      if (targets.length) return targets;
    }
    const refs = new Set(o.refs || []);
    if (to === 'behavior' && o.objectId && from === 'level') {
      const instance = s.levelDesign.objects.find((r) => r.id === o.objectId);
      if (!instance?.capsuleId) return [];
      const plan = SB.effective(s, instance).plan;
      return plan
        ? [
            {
              kind: 'effective',
              id: plan.id,
              capsuleId: instance.capsuleId,
              objectId: instance.id,
              name: plan.name
            }
          ]
        : [];
    }
    if (to === 'behavior')
      return s.behavior.behaviorBindings
        .filter((b) => refs.has(b.capsuleId))
        .map((b) => ({
          kind: 'effective',
          id: b.planId,
          capsuleId: b.capsuleId,
          name: s.behavior.behaviorPlans.find((r) => r.id === b.planId)?.name,
          path: s.items.find((r) => r.id === b.capsuleId)?.title
        }));
    if (to === 'graph')
      return [
        ...s.items
          .filter((i) => refs.has(i.id))
          .map((i) => ({ kind: 'items', id: i.id, name: i.title, path: '胶囊库' })),
        ...s.systems
          .filter((r) => o.systems?.includes(r.id))
          .map((r) => ({ kind: 'systems', id: r.id, name: r.name, path: '系统' }))
      ];
    const pairedControl =
      (from === 'mapping' && to === 'ui' && ['controls', 'hud'].includes(o.kind)) ||
      (from === 'ui' && to === 'mapping' && o.kind === 'control');
    const object = to === 'level' && o.objectId;
    const system = to === 'cycle' && o.kind === 'systems';
    if (!refs.size && !object && !system && !pairedControl) return [];
    const rows = [];
    for (const t of K.eachTarget(s, to)) {
      if (pairedControl) {
        const kind = o.kind === 'hud' ? 'hud' : to === 'ui' ? 'control' : 'controls';
        if (t.kind === kind && o.id === t.id && (o.kind === 'hud' ? o.sheet === t.sheet : o.plan === t.plan))
          rows.push(t);
        continue;
      }
      if (object) {
        if (t.kind === 'objects' && t.id === object) return [t];
        continue;
      }
      if (system) {
        if (t.kind === 'phases' && t.row.systems.includes(o.id)) rows.push(t);
        continue;
      }
      if (to === 'writing' && (t.kind === 'revisions' || (t.kind === 'usages' && !refs.has(t.row.owner))))
        continue;
      if (to === 'progression' && t.kind !== 'growthItems') continue;
      if (to === 'level' && t.kind !== 'objects') continue;
      if (to === 'economy' && !['ecBindings', 'ecResources', 'ecStocks'].includes(t.kind)) continue;
      if (t.refs.some((id) => refs.has(id))) rows.push(t);
    }
    return rows;
  }
  K.createSplitLinks = ({
    active,
    split,
    editors,
    trail,
    switchTo,
    focus,
    toast,
    getState,
    revision,
    project
  }) => {
    const toggle = $('#ia-follow'),
      choose = $('#ia-follow-choose');
    let frame = 0,
      prior = '',
      origin,
      choices = [];
    const current = (id) => editors[id]?.current?.();
    const key = (id, o) => JSON.stringify([id, o?.kind, o?.id, o?.plan, o?.sheet, o?.objectId, o?.writing]);
    const text = (el, label) => {
      if (el.textContent !== label) el.textContent = label;
    };
    function captions() {
      const pair = split.snapshot();
      if (!pair) return;
      const source = split.source();
      for (const id of pair.ids) {
        const title = split.button(id, 'select').nextElementSibling;
        const info = current(id);
        split.button(id, 'use').hidden = !info?.refs?.length;
        const name = info?.name || '';
        text(title.firstElementChild, name);
        title.title = name;
        split.button(id, 'pin').hidden = !source || source === id;
      }
      const on = !!source;
      toggle.setAttribute('aria-pressed', String(on));
      text(toggle, on ? '跟随' + split.names[source] : '单向联动');
      toggle.title = on
        ? '停止联动，保留两侧当前位置'
        : `让${split.names[split.other()]}跟随${split.names[active()]}的选择`;
    }
    function settle() {
      choices = [];
      choose.hidden = true;
      origin = null;
      prior = key(split.source(), current(split.source()));
      captions();
    }
    function visit(t, fromEntry) {
      const source = split.source();
      if (!source) return;
      const id = split.other(source),
        before = active();
      const ok = switchTo(id, {
        temporary: true,
        origin: fromEntry,
        after() {
          if (t.kind === 'effective') {
            editors.behavior.open(t.capsuleId, t.objectId);
            editors.behavior.draw();
          } else editors[id].locate(t, source);
        },
        reveal: t.kind === 'effective' ? 'right' : null
      });
      if (ok && before !== id) focus(before);
      captions();
    }
    function follow(force = false) {
      const id = split.source(),
        o = current(id);
      if (!id || (!force && key(id, o) === prior)) return;
      const fromEntry = origin;
      settle();
      if (!o?.id) {
        if (force) toast('已开启联动，选中对象后可查看另一侧的引用');
        return;
      }
      choices = matches(getState(), id, split.other(), o);
      if (choices.length === 1) return visit(choices[0], fromEntry);
      if (!choices.length)
        return toast('该对象在' + split.names[split.other()] + '中没有明确引用，保留当前位置');
      choose.hidden = false;
      text(choose, '选择位置（' + choices.length + '）');
      toast('有多处引用，请选择要查看的位置');
    }
    choose.onclick = () => {
      const options = choices.slice(),
        when = revision(),
        owner = project();
      const form = K.form(
        '选择联动位置',
        `<label>在${esc(split.names[split.other(split.source())])}查看
       <select class="field-input" name="index">${options.map((t, i) => `<option value="${i}">${esc([t.name, t.path].filter(Boolean).join(' · '))}（${i + 1}）</option>`).join('')}</select></label>`,
        ({ index }) => {
          if (when !== revision() || owner !== project()) return '工程已变化，请重新选择';
          visit(options[Number(index)]);
        },
        [['ok', '查看']]
      );
      form.querySelector('select').focus();
    };
    toggle.onclick = () => {
      const next = split.source() ? null : active();
      split.follow(next);
      settle();
      if (next) follow(true);
    };
    $('#ia-split').addEventListener('click', (e) => {
      if (e.target.closest('[data-panel=pin]')) {
        split.follow(null);
        settle();
        toast('已停止跟随，保留当前对象');
      }
    });
    function schedule() {
      if (frame || !split.includes(active())) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        if (!split.includes(active())) return;
        captions();
        if (split.source() && !document.querySelector('dialog[open]')) follow();
        origin = null;
      });
    }
    for (const type of ['pointerdown', 'keydown'])
      window.addEventListener(
        type,
        (e) => {
          if (!split.source() || e.target.closest?.('input,textarea,select,[contenteditable]')) return;
          if (
            e.target.closest?.('.ia-pane[data-pane]')?.dataset.pane === split.source() ||
            (type === 'keydown' && active() === split.source() && e.target === document.body)
          )
            origin = trail.both();
        },
        true
      );
    for (const type of ['click', 'keyup', 'change', 'input', 'pointerup', 'drop', 'close'])
      window.addEventListener(type, schedule, true);
    return { settle, current, schedule };
  };
})();

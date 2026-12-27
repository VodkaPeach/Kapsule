'use strict';
(() => {
  const { $ } = K;
  const fieldName = (i) => (i === null ? 'title' : 'attr' + i);
  const value = (item, i) => (i === null ? item.title : item.attrs?.[i]?.value);
  const label = (item, i) => (i === null ? '胶囊名称' : item.attrs[i].key || '未命名属性');
  const base = (item, i) => JSON.stringify(i === null ? item.title : item.attrs?.[i]);
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const indexes = (item) => [null, ...item.attrs.map((_, i) => i)];
  function original(draft) {
    try {
      return JSON.parse(draft.base);
    } catch {
      return null;
    }
  }
  function staged(draft) {
    const before = original(draft);
    return before && Array.isArray(before.attrs) && Array.isArray(draft.pending?.attrs)
      ? indexes(before).filter((i) => value(before, i) !== value(draft.pending, i))
      : [];
  }
  function putValue(item, i, text) {
    if (i === null) item.title = text;
    else {
      item.attrs[i].value = text;
      item[fieldName(i)] = text;
    }
  }
  // Rebase independent edits only. A renamed key or changed source value needs manual comparison.
  function rebase(draft, item) {
    const before = original(draft);
    if (!before || !Array.isArray(before.attrs) || !item) return;
    const changed = staged(draft);
    if (changed.some((i) => base(item, i) !== base(before, i))) return;
    const pending = { ...draft.pending, ...structuredClone(item) };
    for (const i of changed) putValue(pending, i, value(draft.pending, i));
    return { ...draft, base: JSON.stringify(item), pending, title: pending.title || item.title };
  }
  K.createSharedFields = ({
    active,
    split,
    focus,
    edits,
    editors,
    getState,
    toast,
    drafts,
    navigate,
    reveal
  }) => {
    const { economy, graph } = editors;
    const itemOf = (id) => getState().items.find((r) => r.id === id);
    const graphId = () => $('#cap-title') && graph.current()?.refs?.[0];
    const selector = (i) => (i === null ? '#cap-title' : `[data-attr-idx="${i}"] .attr-val-input`);
    const ecField = (i) => $('#ec-form')?.elements.namedItem(fieldName(i));
    const input = (area, i) => (area === 'graph' ? $(selector(i)) : ecField(i));
    const key = (id, i) => 'capsule:' + JSON.stringify([id, fieldName(i)]);
    function conflict(draft) {
      const item = itemOf(draft.id);
      if (!item) return '原胶囊已删除';
      if (draft.index !== null && (!Number.isInteger(draft.index) || !item.attrs[draft.index]))
        return '原属性已删除';
      if (typeof draft.pending?.value !== 'string' || key(item.id, draft.index) !== draft.key)
        return '无法识别草稿';
      return base(item, draft.index) !== draft.base ? '原字段已有修改' : '';
    }
    function back(area, draft, i) {
      const here = area === 'graph' ? graphId() : economy.editingItem();
      if (here !== draft.id || (!split.includes(area) && active() !== area)) {
        if (area === 'graph') navigate({ area, kind: 'items', id: draft.id });
        else economy.resumeDraft(draft);
      } else if (split.includes(area)) focus(area);
      reveal('right');
      sync();
      const el = input(area, i);
      if (!el) return;
      el.focus();
      const caret = draft.caret;
      if (typeof el.selectionStart === 'number' && caret?.name === fieldName(i))
        el.setSelectionRange(caret.start, caret.end);
      el.scrollIntoView({ block: 'nearest' });
    }
    drafts.register('graph', {
      name: '关系画布',
      conflict,
      resume: (r) => back('graph', r, r.index),
      discard: () => schedule()
    });
    function reconcile() {
      const id = economy.editingItem();
      if (!id) return;
      const item = itemOf(id);
      for (const r of drafts.forCapsule(id)) {
        if (r.area !== 'economy' || r.base === JSON.stringify(item)) continue;
        const next = rebase(r, item);
        if (next) drafts.put(next);
      }
    }
    function takeFromEconomy(draft, i) {
      const item = itemOf(draft.id);
      if (!item || !same(original(draft), item)) return drafts.show();
      const text = value(draft.pending, i);
      if (typeof text !== 'string' || /[\r\n]/.test(text))
        return toast('这项内容包含换行，请回到数值推演继续编辑');
      const moved = {
        key: key(item.id, i),
        area: 'graph',
        k: 'items',
        id: item.id,
        index: i,
        base: base(item, i),
        title: item.title + ' · ' + label(item, i),
        pending: { value: text },
        caret: draft.caret
      };
      const rest = structuredClone(draft);
      putValue(rest.pending, i, value(item, i));
      rest.title = rest.pending.title;
      const keep = staged(rest).length || rest.pending.extraKey || rest.pending.extraValue;
      drafts.put(moved);
      if (keep) drafts.put(rest);
      else drafts.remove(draft.key);
      economy.replaceDraft(draft, keep ? rest : null);
      back('graph', moved, i);
    }
    function apply(r) {
      if (conflict(r)) return drafts.show();
      const item = itemOf(r.id),
        i = r.index;
      const text = i === null ? r.pending.value.trim() : r.pending.value;
      if (i === null && !text) return toast('请填写胶囊名称');
      if (i !== null) {
        const attr = item.attrs[i];
        if (!LD.validValue(attr, text) || (attr.type === 'capsule' && text && !itemOf(text)))
          return toast('属性值与类型不符，请核对后再提交');
      }
      if (text !== value(item, i)) graph.applyField(item, i, text);
      drafts.remove(r.key);
    }
    function act(area, draft, i, cmd) {
      if (cmd === 'return') return back(draft.area, draft, i);
      if (!edits.canChange(area)) return;
      if (cmd === 'discard') return drafts.remove(draft.key);
      if (cmd === 'apply') return apply(draft);
      if (cmd !== 'take') return;
      if (draft.area === 'economy') return takeFromEconomy(draft, i);
      if (conflict(draft)) return drafts.show();
      if (!economy.acceptField(fieldName(i), draft.pending.value))
        return toast('当前表单无法接续这项输入，请返回原位置');
      drafts.remove(draft.key);
      back('economy', draft, i);
    }
    const managed = new Map();
    function release(el, info) {
      const item = itemOf(info.id);
      if (el.isConnected) {
        if (info.area === 'graph' && item) el.value = value(item, info.i) ?? '';
        if (el.matches('select')) el.disabled = info.disabled;
        else if (!el.hasAttribute('data-ia-readonly')) el.readOnly = false;
        el.removeAttribute('aria-describedby');
      }
      info.notice.remove();
      managed.delete(el);
    }
    function display(area, r, i, keeping) {
      const el = input(area, i);
      if (!el || !el.isConnected) return;
      const item = itemOf(r.id);
      const owns = r.area === area;
      let info = managed.get(el);
      if (info && (info.owns !== owns || info.key !== r.key)) {
        release(el, info);
        info = null;
      }
      keeping.add(el);
      if (!info) {
        const notice = document.createElement('div');
        const field = fieldName(i);
        notice.dataset.sharedField = field;
        notice.className = 'ia-shared';
        notice.id = 'ia-shared-' + area + '-' + field;
        notice.innerHTML =
          '<span></span>' +
          (owns
            ? '<button type="button" data-shared="apply">提交此项</button><button type="button" data-shared="discard">放弃</button>'
            : '<button type="button" data-shared="return">返回输入处</button><button type="button" data-shared="take">接续编辑</button>');
        (el.closest('.attr-row,label') || el).after(notice);
        info = { area, i, owns, notice, key: r.key, id: r.id, disabled: el.disabled };
        managed.set(el, info);
        el.setAttribute('aria-describedby', notice.id);
        notice.onclick = (ev) => {
          const cmd = ev.target.closest('[data-shared]')?.dataset.shared;
          const current = drafts.get(r.key);
          if (current && cmd) act(area, current, i, cmd);
        };
      }
      const locked = edits.locked(area);
      if (info.locked !== locked) {
        info.locked = locked;
        for (const btn of info.notice.querySelectorAll('button'))
          btn.disabled = locked && btn.dataset.shared !== 'return';
        const status = owns ? '本地草稿' : (r.area === 'graph' ? '关系画布' : '数值推演') + '正在编辑';
        info.notice.firstElementChild.textContent =
          label(item, i) + ' · ' + status + (locked ? '，解除只读后可' + (owns ? '提交' : '接续') : '');
      }
      // Select controls do not support readOnly. Keep their committed value for independent edits.
      if (el.matches('select')) el.disabled = true;
      else el.readOnly = !owns || locked;
      if (owns && el.value !== r.pending.value) el.value = r.pending.value;
    }
    function sync() {
      scheduled = false;
      const keeping = new Set();
      const id = graphId(),
        other = economy.editingItem();
      for (const r of id ? drafts.forCapsule(id) : []) {
        if (r.area === 'graph' && !conflict(r)) display('graph', r, r.index, keeping);
        if (r.area === 'economy' && r.base === JSON.stringify(itemOf(id)))
          for (const i of staged(r)) display('graph', r, i, keeping);
      }
      if (other)
        for (const r of drafts.forCapsule(other)) {
          if (r.area === 'graph' && !conflict(r)) display('economy', r, r.index, keeping);
        }
      for (const [el, info] of managed) if (!keeping.has(el)) release(el, info);
    }
    let scheduled = false;
    function schedule() {
      if (!scheduled) {
        scheduled = true;
        queueMicrotask(sync);
      }
    }
    const observer = new MutationObserver(schedule);
    for (const id of ['#pane-props', '#ec-right']) observer.observe($(id), { childList: true });
    drafts.onChange(schedule);
    document.addEventListener(
      'input',
      (ev) => {
        const el = ev.target,
          info = managed.get(el);
        if (!info) return;
        ev.stopImmediatePropagation();
        if (!info.owns || edits.locked(info.area)) {
          el.value = value(itemOf(info.id), info.i);
          return;
        }
        const r = drafts.get(info.key);
        if (!r || conflict(r)) return;
        drafts.put({
          ...r,
          pending: { value: el.value },
          caret: { name: fieldName(info.i), start: el.selectionStart, end: el.selectionEnd }
        });
      },
      true
    );
    return { schedule, reconcile };
  };
})();

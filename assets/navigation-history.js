'use strict';
(() => {
  const { $ } = K;
  // Each editor opts in only view state. Project objects, gestures and in-progress calculations stay with it.
  K.scene = (state, keys, transient = '') => {
    const stable = keys.split(' ').filter(Boolean);
    const session = transient.split(' ').filter(Boolean);
    return {
      capture(forDisk = false) {
        const current = typeof state === 'function' ? state() : state;
        const data = {};
        for (const key of forDisk ? stable : stable.concat(session)) {
          const v = current[key];
          if (v !== undefined || !forDisk) data[key] = v instanceof Set || v instanceof Map ? [...v] : v;
        }
        return structuredClone(data);
      },
      restore(location) {
        const current = typeof state === 'function' ? state() : state;
        const values = {};
        for (const key of stable.concat(session)) {
          if (!Object.hasOwn(location, key)) continue;
          const value = structuredClone(location[key]), initial = current[key];
          if ((Array.isArray(initial) || initial instanceof Set || initial instanceof Map) &&
              value !== undefined && !Array.isArray(value)) throw Error('编辑位置记录损坏');
          if (initial instanceof Set) values[key] = new Set(value);
          else if (initial instanceof Map) values[key] = new Map(value);
          else values[key] = value;
        }
        Object.assign(current, values);
      }
    };
  };

  K.createTrail = ({ active, switchTo, areas, panes, editors, toast, inspection, split }) => {
    const back = $('#ia-back'), forward = $('#ia-forward'), stay = $('#ia-stay');
    const past = [], future = [];
    const stored = new WeakSet();
    // A reference can temporarily occupy another workspace without replacing its regular location.
    const regular = new Map(), parked = new Set(), disk = new Map();
    const initialPanes = structuredClone(panes);
    let storageKey, saving = 0;
    const temporary = new Set();
    function both(forDisk = false) {
      const point = capture(active(), forDisk);
      const other = split.other();
      return other ? { ...point, pair: split.snapshot(), peer: capture(other, forDisk) } : point;
    }
    function mark(id, visiting) {
      if (visiting) temporary.add(id);
      else { temporary.delete(id); parked.delete(id); }
    }
    function keep(point) {
      const { peer, pair, ...entry } = point;
      if (entry.temporary) parked.add(entry.id);
      else {
        regular.set(entry.id, entry);
        disk.set(entry.id, capture(entry.id, true));
      }
    }
    function capture(id = active(), forDisk = false) {
      const config = panes[id];
      const list = [...areas[id].querySelectorAll('.sidebar, .sidebar [id], #ec-content, #sb-bottom')];
      return {
        id, temporary: temporary.has(id),
        panes: { ...config, hidden: [...config.hidden] },
        scroll: list.filter(el => el.scrollTop || el.scrollLeft || el.scrollHeight > el.clientHeight || el.scrollWidth > el.clientWidth).map(el => [
          el.id || (el.classList.contains('sidebar-left') ? ':left' : ':right'), el.scrollLeft, el.scrollTop
        ]),
        inspection: !forDisk && id === active() ? inspection() : undefined,
        scene: editors[id].capture(forDisk)
      };
    }
    function update() {
      back.disabled = !past.length;
      forward.disabled = !future.length;
      stay.hidden = !temporary.has(active());
    }
    function begin(id, options) {
      if (options.reset) {
        mark(id, options.saved?.temporary);
        return options.saved?.scene ? options.saved : regular.get(id);
      }
      const from = options.origin || both();
      keep(from);
      if (from.peer) keep(from.peer);
      if (options.entry) {
        const returning = options.entry === past.at(-1);
        (returning ? past : future).pop();
        (returning ? future : past).push(from);
      } else if (from.id !== id || options.visit || options.after || options.layout) {
        past.push(from);
        if (past.length > 100) past.shift();
        future.length = 0;
      }
      if (options.single) return;
      if (options.temporary && !regular.has(id)) {
        regular.set(id, capture(id));
        disk.set(id, capture(id, true));
      }
      const restore = options.entry || (parked.has(id) && regular.get(id));
      mark(id, options.entry?.temporary || options.temporary);
      return restore;
    }
    function peer(id, entry) {
      if (entry?.id === id) {
        mark(id, entry.temporary);
        return entry;
      }
      if (!parked.has(id)) return;
      mark(id, false);
      return regular.get(id);
    }
    function restore(entry, render) {
      if (!entry) return render();
      const { panes: layout, id, scene } = entry;
      const original = stored.has(entry) && capture(id);
      try {
        Object.assign(panes[id], layout, { hidden: new Set(layout.hidden) });
        editors[id].restore(scene);
        render();
      } catch (error) {
        // A bad local preference cannot turn an otherwise valid IndexedDB project into a temporary session.
        if (!original) throw error;
        panes[id] = structuredClone(initialPanes[id]);
        editors[id].restore(original.scene);
        regular.delete(id);
        disk.delete(id);
        parked.delete(id);
        temporary.delete(id);
        render();
        toast('上次的编辑位置已失效，已打开工作区');
        return false;
      }
    }
    function finish(entry) {
      update();
      schedule();
      if (!entry) return;
      for (const [key, left, top] of entry.scroll) {
        const el = key.startsWith(':') ? areas[entry.id].querySelector('.sidebar-' + key.slice(1)) :
          document.getElementById(key);
        if (el && areas[entry.id].contains(el)) el.scrollTo(left, top);
      }
      if (editors[entry.id].lost?.(entry.scene)) toast('原对象已删除，已返回原工作区');
    }
    function move(steps) {
      const entry = steps.at(-1);
      if (!entry) return false;
      switchTo(entry.id, { entry });
      return true;
    }
    back.onclick = () => move(past);
    forward.onclick = () => move(future);
    stay.onclick = () => {
      temporary.delete(active());
      regular.set(active(), capture());
      split.size();
      parked.delete(active());
      update();
      schedule();
      toast('下次切换到此工作区时，将继续在这里编辑');
    };
    function remember() {
      clearTimeout(saving);
      if (!storageKey) return;
      try {
        const last = both(true);
        const { peer, pair, ...point } = last;
        if (!point.temporary) disk.set(point.id, point);
        if (peer && !peer.temporary) disk.set(peer.id, peer);
        localStorage.setItem(storageKey, JSON.stringify({ last, places: [...disk.values()] }));
      } catch {
        toast('未能在本机保存编辑位置，工程内容仍可单独保存');
      }
    }
    function schedule() {
      clearTimeout(saving);
      saving = setTimeout(remember, 350);
    }
    window.addEventListener('pagehide', remember);
    document.addEventListener('visibilitychange', () => { if (document.hidden) remember(); });
    function valid(point) {
      const p = point?.panes;
      return point && Object.hasOwn(areas, point.id) && point.scene && typeof point.scene === 'object' && Array.isArray(point.scroll) &&
        point.scroll.every(a => Array.isArray(a) && typeof a[0] === 'string') && p &&
        Array.isArray(p.hidden) && [p.left,p.right].every(x => Number.isFinite(x) && x >= 180 && x <= 480);
    }
    function checkpoint() {
      remember();
      for (const id of regular.keys()) parked.add(id);
      return both();
    }
    function reset(project, previous) {
      clearTimeout(saving);
      if (previous && storageKey === 'kapsule.scenes.v1.' + project) return previous;
      storageKey = 'kapsule.scenes.v1.' + project;
      Object.assign(panes, structuredClone(initialPanes));
      disk.clear();
      past.length = future.length = 0;
      regular.clear();
      parked.clear();
      temporary.clear();
      update();
      try {
        const settings = JSON.parse(localStorage.getItem(storageKey));
        if (settings && Array.isArray(settings.places)) {
          for (const point of settings.places.filter(valid)) {
            stored.add(point);
            regular.set(point.id, point);
            disk.set(point.id, point);
            parked.add(point.id);
          }
          if (valid(settings.last)) {
            stored.add(settings.last);
            const { last } = settings;
            if (!split.valid(last.pair, last.id) || !valid(last.peer) ||
                last.peer.id === last.id || !last.pair.ids.includes(last.peer.id)) {
              delete last.peer;
              delete last.pair;
            } else stored.add(last.peer);
            return settings.last;
          }
        }
      } catch {}
      return { id: 'graph' };
    }
    return { both, begin, peer, restore, finish, reset, remember, checkpoint, capture, schedule, update,
      temporary: id => temporary.has(id), back: () => temporary.has(active()) && move(past) };
  };
})();

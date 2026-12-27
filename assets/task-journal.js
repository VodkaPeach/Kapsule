'use strict';
// The journal supplements native authorization stores. It never travels with a project.
(() => {
  const labels = {
    open: '待回传',
    review: '待核对',
    partial: '部分采纳',
    applied: '已采纳',
    rejected: '已拒绝',
    cancelled: '已取消',
    done: '已完成',
    received: '已接收',
    someReceived: '部分接收'
  };
  const entries = new Map(),
    payloads = new Map(),
    pending = new Map();
  const key = (project, area, id) => JSON.stringify([project, area, id]);
  const closed = (row) => row && !['open', 'review'].includes(row.status);
  const project = () => window.WorkspaceIO.currentProject();
  let warning = false;
  function transaction(write, run) {
    return new Promise((resolve, reject) => {
      const open = indexedDB.open('KapsuleTaskJournal', 1);
      open.onupgradeneeded = () => {
        const db = open.result;
        db.createObjectStore('tasks', { keyPath: 'key' }).createIndex('project', 'project');
        db.createObjectStore('bodies');
      };
      open.onerror = () => reject(open.error);
      open.onblocked = () => reject(Error('请关闭其他窗口后重试'));
      open.onsuccess = () => {
        const db = open.result;
        try {
          const tx = db.transaction(['tasks', 'bodies'], write ? 'readwrite' : 'readonly');
          const result = run(tx.objectStore('tasks'), tx.objectStore('bodies'));
          tx.oncomplete = () => resolve(result?.result);
          tx.onabort = () => reject(tx.error || Error('未能保存任务'));
        } catch (error) {
          reject(error);
        } finally {
          db.close();
        }
      };
    });
  }
  function warn() {
    if (!warning) K.toast('本机任务记录读写失败，有些记录只在本页可用。请另存任务文件。');
    warning = true;
  }
  function enqueue(k, write) {
    const next = (pending.get(k) || Promise.resolve()).then(write).catch(warn);
    pending.set(k, next);
    next.then(() => {
      if (pending.get(k) === next) pending.delete(k);
    });
    return next;
  }
  async function list(owner) {
    await Promise.all([...pending.values()]);
    const rows = new Map();
    try {
      const records = await transaction(false, (t) => t.index('project').getAll(owner));
      for (const r of records) rows.set(r.key, r);
    } catch {
      warn();
    }
    for (const [k, r] of entries)
      if (r.project === owner && (!rows.has(k) || rows.get(k).updated <= r.updated)) rows.set(k, r);
    return [...rows.values()];
  }
  async function read(owner, area, id, body = false) {
    const k = key(owner, area, id);
    await pending.get(k);
    let saved;
    try {
      saved = await transaction(false, (t, b) => (body ? b : t).get(k));
    } catch {
      warn();
    }
    if (body) return payloads.get(k) || saved;
    const local = entries.get(k);
    return local && (!saved || saved.updated <= local.updated) ? local : saved;
  }
  function updated(prev, item) {
    if (!closed(prev)) return { status: 'open', ...prev, ...item };
    // A writing grant may deliver several batches until revoked. Keep all actual targets;
    // neither a duplicate request nor a preview may reopen a closed task.
    const receipt = r => r.area === 'writing' && ['received', 'someReceived'].includes(r.status);
    if (!receipt(prev) || !receipt(item)) return prev;
    const byTarget = new Map();
    for (const v of [...prev.changes, ...item.changes])
      byTarget.set(JSON.stringify([v.kind, v.id, v.action]), v);
    return { ...prev, ...item, changes: [...byTarget.values()] };
  }
  function write(owner, area, id, patch, body) {
    const k = key(owner, area, id);
    const item = { ...patch, key: k, project: owner, area, id, updated: Date.now() };
    return enqueue(k, async () => {
      // Merge status in one transaction so a second tab cannot reopen a completed task.
      try {
        await transaction(true, (t, b) => {
          const get = t.get(k);
          get.onsuccess = () => {
            const prev = closed(get.result) ? get.result : entries.get(k) || get.result;
            const content = body || payloads.get(k);
            const next = updated(prev, item);
            if (next === prev && prev === get.result) return;
            t.put(next);
            if (content) b.put(content, k);
          };
        });
        entries.delete(k);
        payloads.delete(k);
      } catch {
        entries.set(k, updated(entries.get(k), item));
        if (body) payloads.set(k, body);
        warn();
      }
    });
  }
  async function remove(owner, area, id) {
    const k = key(owner, area, id);
    await pending.get(k);
    await transaction(true, (t, b) => {
      t.delete(k);
      b.delete(k);
    });
    entries.delete(k);
    payloads.delete(k);
  }
  function level(packet, goal) {
    const g = packet.guard;
    if (g.id) return pending.get(key(g.project, 'level', g.id));
    g.id = window.WorkspaceIO.uid();
    g.project = project();
    const spec = LD.levelTasks[g.task];
    return write(
      g.project,
      'level',
      g.id,
      {
        time: Date.now(),
        name: goal.trim() || spec.name,
        scope: g.scope.scope,
        kind: g.task,
        allowed: g.permitted,
        source: g.source,
        levelId: packet.context.levelId
      },
      { text: packet.text, guard: structuredClone(g) }
    );
  }
  function identity(options) {
    if (!options) return;
    for (const [area, task] of [
      ['level', options.guard],
      ['behavior', options.behaviorTask],
      ['progression', options.growthTask],
      ['ui', options.uiTask]
    ])
      if (task?.id) return { area, id: task.id, owner: task.project };
  }
  function review(options) {
    const ref = identity(options);
    if (ref && (!ref.owner || ref.owner === project()))
      write(project(), ref.area, ref.id, { status: 'review' });
  }
  async function check(owner, area, id) {
    const trace = await read(owner, area, id);
    if (closed(trace)) throw Error('本机任务已结束，请重新生成任务');
    if (area === 'level' && !trace) throw Error('找不到此工程的原任务，请重新生成');
  }
  async function checkExchange(options) {
    const ref = identity(options);
    if (!ref) return;
    if (ref.owner && ref.owner !== project()) throw Error('任务属于其他工程，请切回原工程');
    if (ref.area === 'ui') await UID.lookupTask(ref.id, window.WorkspaceIO.currentSource());
    await check(project(), ref.area, ref.id);
  }
  function finish(owner, area, id, changes, partial) {
    const unique = new Map();
    for (const { k, id, title, action } of changes)
      if (k && id && action !== '复用') {
        const label = { add: '新增', write: '更新', remove: '删除' }[action] || action;
        unique.set(JSON.stringify([k, id]), { kind: k, id, name: title || '', action: label });
      }
    const status = area === 'writing' ? (partial ? 'someReceived' : 'received') : (partial ? 'partial' : 'applied');
    return write(owner, area, id, { status, changes: [...unique.values()] });
  }
  function commit(c) {
    if (c.d?.workspace === 'writing' && c.opt?.grant) return GW.receipt(c);
    const ref = identity(c.opt);
    if (!ref) return;
    const partial =
      c.denied?.length ||
      c.opt.behaviorSkip?.length ||
      c.opt.reject?.length ||
      c.review?.rejected?.size ||
      c.uiReview?.rows.some((r) => !r.take) ||
      c.growthReview?.rows.some((r) => !r.selected || r.denied) ||
      Object.values(c.opt.decisions || {}).includes('local');
    return finish(project(), ref.area, ref.id, c.changes, partial);
  }
  async function forget(owner) {
    const records = await list(owner);
    const tasks = records.map((row) => remove(owner, row.area, row.id));
    tasks.push(Promise.resolve().then(() => window.GW?.stopGrant?.(owner)));
    tasks.push(UID.shelf('tasks/' + owner).then((items) =>
      Promise.all(items.map((r) => UID.shelf('tasks/' + owner, 'delete', r)))
    ));
    for (const r of SB.records(owner)) SB.deleteTask(r.id);
    tasks.push(
      PG.shelf('tasks').then((all) =>
        Promise.all(all.filter((r) => r.project === owner).map((r) => PG.shelf('tasks', 'delete', r.id)))
      )
    );
    tasks.push(
      EC.records.list(owner, 'request').then((all) => Promise.all(all.map((r) => EC.records.remove(r.id))))
    );
    await Promise.all(tasks);
  }
  K.taskJournal = {
    labels,
    list,
    read,
    write,
    remove,
    level,
    review,
    check,
    checkExchange,
    finish,
    commit,
    forget,
    get saving() {
      return pending.size > 0;
    },
    get temporary() {
      return warning;
    }
  };
})();

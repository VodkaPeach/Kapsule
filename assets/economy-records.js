'use strict';
(() => {
  const E = window.EC;
  // Design undo and autosave stay in the project store. This store is local to one browser profile.
  let connection;
  function open() {
    if (connection) return connection;
    connection = new Promise((resolve, reject) => {
      const req = indexedDB.open('KapsuleEconomy', 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        const index = db.createObjectStore('records', { keyPath: 'id' });
        index.createIndex('project', 'project');
        db.createObjectStore('payloads');
        db.createObjectStore('parts');
      };
      req.onsuccess = () => {
        const db = req.result;
        db.onversionchange = () => {
          db.close();
          connection = null;
        };
        resolve(db);
      };
      req.onerror = () => reject(req.error);
      req.onblocked = () => reject(Error('本机推演记录被其他窗口占用'));
    }).catch((e) => {
      connection = null;
      throw e;
    });
    return connection;
  }
  async function request(stores, mode, create) {
    const db = await open();
    return new Promise((resolve, reject) => {
      const t = db.transaction(stores, mode),
        store = (k) => t.objectStore(k);
      let read, conflict;
      t.oncomplete = () => resolve(read?.result);
      t.onabort = () =>
        reject(conflict || Error('本机记录未写入，请检查可用空间。' + (t.error?.message || '')));
      try {
        read = create(store, () => {
          conflict = Error('记录已在其他窗口更新，请重新读取进度');
          t.abort();
        });
      } catch (e) {
        t.abort();
        reject(e);
      }
    });
  }
  const bytes = (data) => new Blob([JSON.stringify(data)]).size;
  const bounds = (id) => IDBKeyRange.bound([id, 0], [id, Number.MAX_SAFE_INTEGER]);
  const copyDesign = (s) => {
    const { snapshots, ...rest } = s;
    return structuredClone(rest);
  };
  const save = async (meta, data, parts = [], expected) => {
    E.check(meta.project && meta.id && meta.kind, '记录缺少工程或标识');
    const record = { ...meta, time: Date.now(), bytes: meta.bytes ?? bytes(data) };
    await request(['records', 'payloads', 'parts'], 'readwrite', (store, abort) => {
      function write() {
        store('records').put(record);
        if (data !== undefined) store('payloads').put(data, meta.id);
        for (const [i, part] of parts) store('parts').put(part, [meta.id, i]);
      }
      if (expected === undefined) write();
      else {
        const read = store('records').get(meta.id);
        read.onsuccess = () => {
          if ((read.result?.revision ?? null) !== expected) return abort();
          write();
        };
      }
    });
    return record;
  };
  const list = async (project, kind) => {
    const rows = await request(['records'], 'readonly', (store) =>
      store('records').index('project').getAll(project)
    );
    return rows.filter((r) => !kind || r.kind === kind).sort((a, b) => b.time - a.time);
  };
  const load = async (id, section) => {
    const data = await request(['payloads', 'parts'], 'readonly', (store) =>
      section === undefined
        ? store('payloads').get(id)
        : section === 'all'
          ? store('parts').getAll(bounds(id))
          : store('parts').get([id, section])
    );
    E.check(data !== undefined, '未找到记录，可能已在其他窗口清除');
    return data;
  };
  const remove = (id) =>
    request(['records', 'payloads', 'parts'], 'readwrite', (store) => {
      store('records').delete(id);
      store('payloads').delete(id);
      store('parts').delete(bounds(id));
    });
  const format = (n) =>
    n >= 1048576 ? (n / 1048576).toFixed(2) + ' MiB' : n >= 1024 ? Math.ceil(n / 1024) + ' KiB' : n + ' B';
  const basis = (s) => JSON.stringify([s.economy, s.items, s.levelDesign]);
  const meta = (id) => request(['records'], 'readonly', (get) => get('records').get(id));
  const parts = (id, first, last) =>
    request(['parts'], 'readonly', (get) => get('parts').getAll(IDBKeyRange.bound([id, first], [id, last])));
  E.records = { copyDesign, list, load, save, remove, bytes, format, basis, meta, parts };
})();

(function () {
  'use strict';

  const fixedGroups = [
    { fixedRole: 'action', name: '动作', color: '#2563eb', id: 'fixed-action' },
    { fixedRole: 'item', name: '道具', color: '#b45309', id: 'fixed-item' }
  ];

  function requireValid(condition, message) {
    if (!condition) throw new Error(message);
  }

  function index(rows, name) {
    requireValid(Array.isArray(rows), '缺少' + name + '列表');
    const ids = new Map();
    for (const row of rows) {
      requireValid(row && typeof row.id === 'string' && row.id && !ids.has(row.id), name + '标识无效或重复');
      ids.set(row.id, row);
    }
    return ids;
  }

  function parseTags(text) {
    return [...new Set(text.split(/[\s,，#]+/).filter(Boolean))];
  }

  const listOfIds = (value) => Array.isArray(value) && value.every((id) => typeof id === 'string');
  const coordinates = (v, length) => Array.isArray(v) && v.length === length && v.every(Number.isFinite);
  function validateScreen(d) {
    requireValid(
      [d.w, d.h, d.left, d.right, d.top, d.bottom, d.round].every(Number.isFinite) &&
        d.w > d.left + d.right &&
        d.h > d.top + d.bottom &&
        Math.min(d.left, d.right, d.top, d.bottom, d.round) >= 0,
      '屏幕或安全区无效'
    );
  }

  function validateTouch(n) {
    const attributes = ['x', 'y', 'w', 'h', 'angle', 'alpha', 'hitW', 'hitH', 'font', 'radius', 'dx', 'dy'];
    const valid = (k, v) => Number.isFinite(v) && (!['w', 'h', 'hitW', 'hitH', 'font'].includes(k) || v > 0);
    requireValid(attributes.every((k) => valid(k, n[k])) && typeof n.type === 'string', '触屏元素无效');
    requireValid(
      [n.color, n.line].every((v) => !v || /^#[0-9a-f]{6}$/i.test(v)),
      '触屏配色无效'
    );
    if (n.ref) validateScreen(n.ref);
    for (const override of Object.values(n.overrides || {})) {
      requireValid(
        Object.entries(override).every(([k, v]) => attributes.includes(k) && valid(k, v)),
        '设备覆盖无效'
      );
    }
    if (n.trace)
      requireValid(
        Array.isArray(n.trace) && n.trace.length >= 2 && n.trace.every((pt) => coordinates(pt, 2)),
        '手势轨迹无效'
      );
    for (const key of ['start', 'end']) {
      if (n[key] === '矩形' || n[key] === '圆形')
        requireValid(coordinates(n[key + 'Rect'], 4), '手势范围无效');
      if (n[key] === '多边形') {
        const points = String(n[key + 'Points'])
          .trim()
          .split(/\s+/);
        requireValid(
          points.length >= 3 && points.every((s) => coordinates(s.split(',').map(Number), 2)),
          '多边形范围无效'
        );
      }
    }
  }

  async function validateMedia(versions) {
    await window.GW?.verifyAudio?.(versions);
    const seen = new Set();
    for (const version of versions) {
      for (const url of [...Object.values(version.controls?.media || {}), ...window.LD.mediaUrls(version),
        ...(version.workbench?.images || []).map(r => r.data).filter(Boolean)]) {
        if (seen.has(url)) continue;
        const image = new Image();
        image.src = url;
        try {
          await image.decode();
        } catch {
          throw new Error('图片素材损坏，无法读取');
        }
        seen.add(url);
      }
    }
  }

  function emptyCycle() {
    return { loops: [], phases: [], flows: [] };
  }

  // Incomplete designs remain editable. Resolve missing references in the checks panel.
  function validateCycle(c) {
    requireValid(c, '缺少核心循环');
    const loops = index(c.loops, '环路');
    index(c.phases, '阶段');
    index(c.flows, '流转');
    const ids = (a) => listOfIds(a) && new Set(a).size === a.length;
    const str = (x) => typeof x === 'string';
    for (const p of c.phases) {
      requireValid(
        str(p.name) &&
          ['normal', 'choice', 'exit'].includes(p.kind) &&
          [p.x, p.y].every(Number.isFinite) &&
          ids(p.systems) &&
          ids(p.capsules),
        '阶段格式无效'
      );
    }
    for (const f of c.flows) {
      requireValid(
        str(f.from) &&
          str(f.to) &&
          str(f.label) &&
          ['→', '+', '−', '!'].includes(f.sign) &&
          ids(f.media) &&
          f.media.length <= 2,
        '流转格式无效'
      );
    }
    for (const l of loops.values()) {
      requireValid(
        str(l.name) &&
          str(l.level) &&
          /^#[a-f0-9]{6}$/i.test(l.color) &&
          str(l.parent) &&
          str(l.start) &&
          ids(l.phases) &&
          ids(l.flows) &&
          ids(l.defaults),
        '环路格式无效'
      );
      const seen = new Set();
      for (let current = l; current; current = loops.get(current.parent)) {
        requireValid(!seen.has(current.id), '环路层级不能循环');
        seen.add(current.id);
      }
    }
  }

  // Only upgrade a detached copy. A legacy name or id never confers a fixed role.
  const version = 12;
  const reserved = { writing: '文案策划', uiDesign: '界面设计', behavior: '状态与行为', economy: '资源经济', progression: '成长与解锁' };
  function workspaces(data) {
    // A snapshot can need a newer editor even when the current design is empty.
    const supported = { writing: window.GW, uiDesign: window.UID, progression: window.PG, economy: window.EC, behavior: window.SB };
    for (const [field, name] of Object.entries(reserved)) {
      const model = supported[field];
      if (!model) {
        requireValid(!Object.hasOwn(data, field), '工程含有「' + name + '」数据，请用支持该工作区的版本打开。原件已保留');
        continue;
      }
      if (!Object.hasOwn(data, field)) data[field] = model.migrate ? model.migrate(data) : model.empty();
      // A partially loaded or cached editor must not save references it cannot protect.
      if (field === 'uiDesign')
        requireValid(model.supportsDesign?.(data.uiDesign), '界面设计数据需要完整的新版编辑器，请保留原件');
      model.validate(data);
    }
  }
  function needsUpgrade(raw) {
    return raw.version !== version || !!raw.snapshots?.some((entry) => entry.data?.version !== version);
  }
  function normalize(raw) {
    requireValid(raw && [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, version].includes(raw.version), '工程版本无效或暂不支持');
    const data = JSON.parse(JSON.stringify(raw));
    if (data.version === 2 && data.systems === undefined) data.systems = [];
    const groups = index(data.groups, '分组');
    const items = index(data.items, '胶囊');
    const types = index(data.relationTypes, '关系种类');
    index(data.edges, '关系');
    index(data.systems, '系统');
    requireValid(types.size && typeof data.meta?.title === 'string', '工程信息不完整');
    if (!Number.isFinite(Date.parse(data.meta.updatedAt))) data.meta.updatedAt = new Date().toISOString();
    const vp = data.viewport;
    requireValid(vp && [vp.x, vp.y, vp.zoom].every(Number.isFinite) && vp.zoom > 0, '视口无效');
    for (const row of [...data.groups, ...data.relationTypes, ...data.systems]) {
      requireValid(typeof row.name === 'string' && /^#[\da-f]{6}$/i.test(row.color), '名称或颜色无效');
    }
    for (const g of data.groups) {
      if (data.version === 2) delete g.fixedRole;
      requireValid(
        g.fixedRole == null || fixedGroups.some((f) => f.fixedRole === g.fixedRole),
        '固定分组身份无效'
      );
    }
    for (const def of fixedGroups) {
      const matches = data.groups.filter((g) => g.fixedRole === def.fixedRole);
      requireValid(matches.length <= 1, '固定分组重复');
      if (matches.length) {
        matches[0].name = def.name;
      } else {
        let id = def.id;
        while (groups.has(id)) id += '-new';
        data.groups.push({ ...def, id });
      }
    }
    // v2/v3 used the capsule ID as both the library identity and the graph endpoint.
    // Remap only the graph. Bindings, conditions and template references keep their IDs.
    if (data.version < 4) {
      const ids = new Map();
      data.instances = [];
      let serial = 0;
      for (const item of data.items) {
        requireValid(typeof item.placed === 'boolean', '胶囊放置状态无效');
        if (item.placed) {
          let id;
          do {
            id = 'instance-' + ++serial;
          } while (items.has(id));
          ids.set(item.id, id);
          data.instances.push({ id, capsuleId: item.id, x: item.x, y: item.y });
        }
      }
      for (const e of data.edges) {
        e.from = ids.get(e.from);
        e.to = ids.get(e.to);
      }
      for (const sys of data.systems) {
        requireValid(Array.isArray(sys.nodeIds), '系统缺少成员');
        sys.nodeIds = sys.nodeIds.map((id) => ids.get(id));
      }
    }
    const instances = index(data.instances, '画布实例');
    for (const n of data.instances) {
      requireValid(!items.has(n.id) && items.has(n.capsuleId), '画布实例引用无效');
      requireValid([n.x, n.y].every(Number.isFinite), '画布实例坐标无效');
    }
    for (const item of data.items) {
      requireValid(item.groupId == null || groups.has(item.groupId), '胶囊引用了不存在的分组');
      requireValid(typeof item.title === 'string', '胶囊内容无效');
      delete item.placed;
      delete item.x;
      delete item.y;
      item.summary ??= '';
      item.notes ??= '';
      requireValid(typeof item.summary === 'string' && typeof item.notes === 'string', '胶囊说明无效');
      item.attrs ??= [];
      item.tags ??= [];
      requireValid(
        Array.isArray(item.attrs) &&
          item.attrs.every((a) => a && typeof a.key === 'string' && typeof a.value === 'string'),
        '属性无效'
      );
      requireValid(Array.isArray(item.tags) && item.tags.every((t) => typeof t === 'string'), '标签无效');
      item.tags = parseTags(item.tags.join(' '));
    }
    const members = new Map();
    for (const sys of data.systems) {
      requireValid(Array.isArray(sys.nodeIds) && sys.nodeIds.length, '系统缺少成员');
      sys.edgeIds = [];
      for (const id of sys.nodeIds) {
        requireValid(instances.has(id) && !members.has(id), '系统成员无效或重复');
        members.set(id, sys);
      }
    }
    for (const edge of data.edges) {
      requireValid(
        edge.from !== edge.to &&
          instances.has(edge.from) &&
          instances.has(edge.to) &&
          types.has(edge.relationTypeId),
        '关系引用无效'
      );
      const sys = members.get(edge.from);
      requireValid(sys === members.get(edge.to), '存在跨系统连线');
      if (sys) sys.edgeIds.push(edge.id);
    }
    if (data.controls) {
      const plans = index(data.controls.plans, '控制方案');
      requireValid(plans.size, '工程至少需要一个控制方案');
      for (const plan of plans.values()) {
        const scenes = index(plan.scenes, '操作场景');
        const media = data.controls.media || {};
        const hasImage = (id) =>
          Object.hasOwn(media, id) ||
          (data.version >= 6 &&
            Object.hasOwn(data.controls.missing || {}, id) &&
            typeof data.controls.missing[id] === 'string');
        for (const bg of Object.values(plan.backgrounds || {})) {
          requireValid(hasImage(bg.id), '缺少底图素材');
          requireValid(
            [bg.x, bg.y, bg.left, bg.right, bg.top, bg.bottom, bg.scale, bg.alpha].every(Number.isFinite),
            '底图参数无效'
          );
        }
        if (plan.screen) validateScreen(plan.screen);
        if (plan.order) requireValid(listOfIds(plan.order), '矩阵顺序无效');
        for (const r of Object.values(plan.requirements || {})) {
          requireValid(listOfIds(r.scenes) && listOfIds(r.excluded), '映射要求无效');
        }
        if (plan.combos) {
          index(plan.combos, '操作组合');
          for (const group of plan.combos)
            requireValid(listOfIds(group.ids) && group.ids.length >= 2, '操作组合无效');
        }
        if (plan.nodes) {
          index(plan.nodes, '触屏元素');
          for (const n of plan.nodes) {
            validateTouch(n);
            requireValid(!n.icon || hasImage(n.icon), '缺少图标素材');
            requireValid(
              !n.sectors || (Number.isInteger(n.sectors) && n.sectors >= 2 && n.sectors <= 16),
              '分区数量无效'
            );
          }
        }
        index(plan.bindings, '映射');
        requireValid(
          typeof plan.name === 'string' && plan.scenes.every((s) => typeof s.name === 'string'),
          '方案或场景名称无效'
        );
        for (const b of plan.bindings) {
          requireValid(
            ['keyboard', 'gamepad', 'touch'].includes(b.platform) && (!b.scene || scenes.has(b.scene)),
            '映射范围无效'
          );
          requireValid(
            b.base && b.changes && typeof b.changes === 'object' && !Array.isArray(b.changes),
            '映射不完整'
          );
          for (const v of [b.base, ...Object.values(b.changes)]) {
            if (v === null) continue;
            requireValid(
              Array.isArray(v.keys) && v.keys.length && v.keys.every((k) => typeof k === 'string' && k),
              '输入位无效'
            );
            requireValid(
              Array.isArray(v.targets) &&
                [1, 2].includes(v.targets.length) &&
                v.targets.every((id) => typeof id === 'string'),
              '映射目标无效'
            );
            requireValid(
              !v.refs || (Array.isArray(v.refs) && v.refs.every((id) => typeof id === 'string')),
              '条件引用无效'
            );
            for (const k of ['duration', 'interval', 'priority']) {
              requireValid(v[k] == null || (Number.isFinite(v[k]) && v[k] > 0), '触发时间或优先级无效');
            }
          }
        }
      }
      for (const url of Object.values(data.controls.media || {})) {
        requireValid(
          typeof url === 'string' && /^data:image\/(png|jpeg|webp);base64,[a-zA-Z0-9+/]+=*$/.test(url),
          '图片格式无效'
        );
      }
      for (const color of Object.values(data.controls.colors || {}))
        requireValid(/^#[\da-f]{6}$/i.test(color), '映射颜色无效');
    }
    if (data.snapshots) {
      index(data.snapshots, '快照');
      for (const entry of data.snapshots) {
        requireValid(entry.data && !entry.data.snapshots && typeof entry.name === 'string', '快照无效');
        entry.data = normalize(entry.data);
      }
    }
    if (data.version < 5) {
      data.cycle = emptyCycle();
      for (const n of data.instances) delete n.roleTag;
      for (const g of data.groups) delete g.shape;
    }
    validateCycle(data.cycle);
    for (const n of data.instances)
      requireValid(n.roleTag == null || typeof n.roleTag === 'string', '实例角色无效');
    for (const g of data.groups)
      requireValid(
        g.shape == null || ['capsule', 'event', 'resource', 'place'].includes(g.shape),
        '分组外形无效'
      );
    if (data.version < 6) delete data.exchange;
    if (data.exchange != null) {
      const { source, links = [], records = [], pending = [] } = data.exchange;
      requireValid(
        typeof source === 'string' &&
          source &&
          Array.isArray(links) &&
          Array.isArray(records) &&
          Array.isArray(pending),
        '交换记录无效'
      );
      for (const link of links)
        requireValid(
          link &&
            [link.source, link.kind, link.key, link.id].every((x) => typeof x === 'string' && x) &&
            link.base &&
            typeof link.base === 'object',
          '来源对应无效'
        );
      for (const r of records)
        requireValid(
          r &&
            typeof r.name === 'string' &&
            Number.isFinite(r.time) &&
            r.counts &&
            typeof r.counts === 'object',
          '导入记录无效'
        );
      for (const r of pending)
        requireValid(
          r &&
            ['parent', 'system'].includes(r.kind) &&
            [r.name, r.owner, r.key, r.source].every((s) => typeof s === 'string'),
          '待解析引用无效'
        );
    }
    if (data.version < 7) data.levelDesign = window.LD.empty();
    window.LD.validate(data);
    workspaces(data);
    if (Object.hasOwn(data, 'workbench')) {
      requireValid(data.version >= 11 && window.KapsuleWorkbench, '工作台数据需要新版工程，请保留原件');
      window.KapsuleWorkbench.validate(data.workbench);
      window.KapsuleWorkbench.validateImages(data);
    }
    data.version = version;
    return data;
  }

  // IDB transactions complete after the last request succeeds. Only then report a save.
  function transaction(db, write, work) {
    return new Promise((resolve, reject) => {
      const tx = db.transaction(['projects', 'settings'], write ? 'readwrite' : 'readonly');
      let result, error;
      const fail = (reason) => {
        error = reason;
        tx.abort();
      };
      tx.oncomplete = () => resolve(result);
      tx.onabort = () => reject(error || tx.error || new Error('本地存储未能提交'));
      work(
        tx.objectStore('projects'),
        tx.objectStore('settings'),
        (value) => {
          result = value;
        },
        fail
      );
    });
  }

  async function openStore(initial) {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open('Kapsule', 1);
      request.onupgradeneeded = () => {
        request.result.createObjectStore('projects', { keyPath: 'id' });
        request.result.createObjectStore('settings');
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    db.onversionchange = () => db.close();
    // Both the import marker (active id) and the first project are committed together.
    const current = await transaction(db, true, (projects, settings, done, fail) => {
      settings.get('active').onsuccess = (e) => {
        const id = e.target.result;
        if (id) {
          projects.get(id).onsuccess = (event) => done(event.target.result);
          return;
        }
        try {
          const first = initial();
          first.revision = 1;
          first.savedAt = Date.now();
          projects.add(first);
          settings.put(first.id, 'active');
          done(first);
        } catch (error) {
          fail(error);
        }
      };
    });

    // Reject stale revisions, including a write from another tab after deletion.
    function commit(record, { activate = false, remove = null } = {}) {
      return transaction(db, true, (projects, settings, done, fail) => {
        let openedAt;
        function check(expected, next) {
          projects.get(expected.id).onsuccess = (e) => {
            if (expected === record) openedAt = e.target.result?.lastOpenedAt;
            if ((e.target.result?.revision ?? 0) !== expected.revision) {
              fail(new Error('工程已在其他窗口更改，请另存后刷新'));
              return;
            }
            try {
              next();
            } catch (error) {
              fail(error);
            }
          };
        }
        function write() {
          if (remove) projects.delete(remove.id);
          const saved = { ...record, revision: record.revision + 1, savedAt: Date.now() };
          if (!activate && record.revision) saved.lastOpenedAt = openedAt;
          projects.put(saved);
          if (activate) settings.put(saved.id, 'active');
          done(saved);
        }
        check(record, () => (remove ? check(remove, write) : write()));
      });
    }

    function activate(record) {
      return transaction(db, true, (projects, settings, done, fail) => {
        projects.get(record.id).onsuccess = (e) => {
          if (record.revision !== e.target.result?.revision)
            return fail(new Error('工程已变化，请重新打开工程库'));
          projects.put({ ...e.target.result, lastOpenedAt: record.lastOpenedAt });
          settings.put(record.id, 'active');
        };
      });
    }

    function remove(record, currentId) {
      return transaction(db, true, (projects, settings, done, fail) => {
        projects.get(record.id).onsuccess = (e) => {
          if (record.revision !== e.target.result?.revision)
            return fail(new Error('工程已变化，请重新打开工程库'));
          projects.delete(record.id);
          settings.get('active').onsuccess = (event) => {
            if (event.target.result === record.id) settings.put(currentId, 'active');
          };
        };
      });
    }

    return {
      current,
      commit,
      activate,
      remove,
      list: () =>
        transaction(db, false, (projects, settings, done) => {
          projects.getAll().onsuccess = (e) => done(e.target.result);
        })
    };
  }

  window.KapsuleProjects = { index, validateTouch, validateScreen, version, needsUpgrade, emptyCycle, openStore, normalize, validateMedia, parseTags, fixedGroups };
})();

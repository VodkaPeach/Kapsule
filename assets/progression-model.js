'use strict';
(function progressionModel() {
  const P = (window.PG = {});
  P.readerModules = [progressionModel];
  P.module = (fn) => {
    P.readerModules.push(fn);
    fn();
  };
  const labels = {
    growthGraphs: '成长图',
    growthItems: '成长项',
    growthPaths: '取得途径',
    growthConditions: '前置条件',
    growthCosts: '资源成本',
    growthEffects: '成长效果'
  };
  const collections = Object.keys(labels);
  const empty = () => Object.fromEntries(collections.map((k) => [k, []]));
  const id = () => window.LD.id();
  const byId = (rows) => new Map(rows.map((r) => [r.id, r]));
  const group = (rows, key) => {
    const map = new Map();
    for (const r of rows) {
      const k = r[key];
      if (!map.has(k)) map.set(k, []);
      map.get(k).push(r);
    }
    return (k) => map.get(k) || [];
  };
  const modes = { manual: '主动取得', auto: '自动取得', external: '外部授予' };
  const effects = {
    grant: '取得装备',
    ability: '获得能力',
    resource: '获得资源',
    access: '区域胶囊探索资格',
    level: '关卡探索资格',
    area: '区域探索资格'
  };
  const conditions = { item: '取得成长项', holding: '持有胶囊' };
  const statuses = { draft: '草稿', review: '待评审', ready: '已确认' };
  const defaults = {
    growthGraphs: () => ({
      description: '',
      tags: [],
      folder: '',
      status: 'draft',
      favorite: false,
      updated: 0
    }),
    growthItems: () => ({ capsuleId: '', notes: '', locked: false, art: '' }),
    growthPaths: () => ({ name: '默认途径', mode: 'manual', notes: '' }),
    growthConditions: () => ({ kind: 'item', amount: 1 }),
    growthCosts: () => ({ amount: 1 }),
    growthEffects: () => ({ kind: 'grant', amount: 1, notes: '' })
  };
  const create = (k, fields = {}) => ({ id: id(), ...defaults[k](), ...fields });
  const makeGraph = (d, name, fields) => {
    const g = create('growthGraphs', { name, updated: Date.now(), ...fields });
    d.growthGraphs.push(g);
    return g;
  };
  function makeItem(d, graphId, name, x, y, capsuleId = '') {
    const n = create('growthItems', { graphId, name, x, y, capsuleId });
    d.growthItems.push(n);
    d.growthPaths.push(create('growthPaths', { itemId: n.id }));
    return n;
  }
  // Structural ownership is separate from optional or unresolved references.
  const owners = {
    growthItems: ['graphId', 'growthGraphs'],
    growthPaths: ['itemId', 'growthItems'],
    growthConditions: ['pathId', 'growthPaths'],
    growthCosts: ['pathId', 'growthPaths'],
    growthEffects: ['itemId', 'growthItems']
  };
  const targetTypes = { area: 'objects', level: 'levels', item: 'growthItems' };
  function target(k, r) {
    if (k === 'growthItems' || k === 'growthCosts') return ['capsuleId', 'items'];
    if (k === 'growthConditions' || k === 'growthEffects') {
      if (Object.hasOwn(targetTypes, r.kind)) return ['targetId', targetTypes[r.kind]];
      if (['holding', 'grant', 'ability', 'resource', 'access'].includes(r.kind))
        return ['capsuleId', 'items'];
    }
    return P.otherTarget?.(k, r);
  }
  function index(s) {
    const d = s.progression || s;
    const a = s.levelDesign || s;
    const m = Object.fromEntries(collections.map((k) => [k, byId(d[k])]));
    Object.assign(m, {
      media: byId(a.levelMedia || []),
      items: byId(s.items || []),
      groups: byId(s.groups || []),
      levels: byId(a.levels || []),
      objects: byId((a.objects || []).filter((o) => o.kind === 'area')),
      floors: byId(a.floors || [])
    });
    const owner = (k, r) => {
      while (r && k !== 'growthItems' && owners[k]) {
        const [key, kind] = owners[k];
        r = m[kind].get(r[key]);
        k = kind;
      }
      return k === 'growthItems' ? r : undefined;
    };
    const caption = (kind, key) => {
      const row = m[kind]?.get(key);
      if (!row) return '';
      if (kind === 'objects') {
        const level = m.levels.get(m.floors.get(row.floorId)?.levelId);
        return [level?.name, row.name || '未命名区域'].filter(Boolean).join(' / ');
      }
      return row.name || row.title || key;
    };
    const incoming = group(d.growthConditions, 'targetId');
    const links = new Map();
    for (const k of collections)
      for (const r of d[k]) {
        const ref = target(k, r);
        if (!ref || (!r[ref[0]] && !r.pending)) continue;
        const [key, kind] = ref;
        if (!links.has(kind)) links.set(kind, new Map());
        const table = links.get(kind);
        if (!table.has(r[key])) table.set(r[key], []);
        table.get(r[key]).push({ k, r, key, kind, item: owner(k, r) });
      }
    const idx = {
      ...m,
      d,
      owner,
      caption,
      links,
      incoming,
      uses: (kind, key) => links.get(kind)?.get(key) || [],
      nodes: group(d.growthItems, 'graphId'),
      paths: group(d.growthPaths, 'itemId'),
      costs: group(d.growthCosts, 'pathId'),
      conditions: group(d.growthConditions, 'pathId'),
      effects: group(d.growthEffects, 'itemId')
    };
    for (const init of P.indexers) init(idx, s);
    return idx;
  }
  function check(ok, message) {
    if (!ok) throw Error('成长与解锁 · ' + message);
  }
  const text = (v) => typeof v === 'string';
  const valid = (v) => text(v) && !!v.trim() && !['__proto__', 'constructor', 'prototype'].includes(v);
  function validate(s) {
    const d = s.progression;
    check(d && typeof d === 'object' && !Array.isArray(d), '工作区格式无效');
    for (const k of Object.keys(d))
      check(collections.includes(k), '包含未知内容 ' + k + '，请使用支持该内容的版本打开');
    for (const k of collections) {
      if (!Object.hasOwn(d, k) && P.optional?.has(k)) d[k] = [];
      check(Array.isArray(d[k]), '缺少' + labels[k] + '列表');
      const ids = new Set();
      for (const r of d[k]) {
        check(valid(r?.id) && !ids.has(r.id), labels[k] + '标识为空或重复');
        ids.add(r.id);
      }
    }
    const a = index(s);
    for (const k of collections)
      for (const r of d[k]) {
        const p = labels[k] + ' ' + r.id;
        if (owners[k]) {
          const [key, kind] = owners[k];
          check(a[kind].has(r[key]), p + ' 找不到所属' + labels[kind]);
        }
        const t = target(k, r);
        if (t) {
          const [key, kind] = t;
          if (r.pending) {
            check(
              !r[key] && valid(r.pending.key) && valid(r.pending.name) && valid(r.pending.source),
              p + ' 待解析引用缺少来源、名称或标识'
            );
          } else if (k !== 'growthItems' || r[key]) {
            check(a[kind].has(r[key]), p + ' 找不到目标，请携带依赖或保留待解析引用');
          }
        } else check(!r.pending, p + ' 不支持待解析引用');
        for (const f of ['notes', 'description', 'folder'])
          if (f in r) check(text(r[f]), p + ' 说明应为文字');
        if (['growthGraphs', 'growthItems', 'growthPaths'].includes(k))
          check(valid(r.name), p + ' 名称不能为空');
        if (k === 'growthGraphs') {
          check(
            Array.isArray(r.tags) &&
              r.tags.every(text) &&
              Object.hasOwn(statuses, r.status) &&
              Number.isFinite(r.updated) &&
              typeof r.favorite === 'boolean',
            p + ' 管理信息无效'
          );
        }
        if (k === 'growthItems') {
          check(a.paths(r.id).length, p + ' 至少需要一条取得途径');
          check(
            typeof r.locked === 'boolean' && text(r.art) && text(r.capsuleId),
            p + ' 的图标、位置锁或胶囊标识无效'
          );
          check(
            [r.x, r.y].every((v) => Number.isFinite(v) && Math.abs(v) <= 1e8),
            p + ' 坐标无效'
          );
        }
        if (k === 'growthPaths') check(Object.hasOwn(modes, r.mode), p + ' 取得方式无效');
        if (k === 'growthConditions') check(Object.hasOwn(conditions, r.kind), p + ' 判断内容无效');
        if (k === 'growthEffects') check(Object.hasOwn(effects, r.kind), p + ' 效果类型无效');
        if (
          k === 'growthCosts' ||
          (['growthEffects', 'growthConditions'].includes(k) &&
            ['item', 'holding', 'resource', 'grant'].includes(r.kind))
        ) {
          check(
            Number.isFinite(r.amount) && (r.kind === 'holding' ? r.amount >= 0 : r.amount > 0),
            p + ' 数量应为正数或有效的持有要求'
          );
          if (r.kind === 'item') check(Number.isSafeInteger(r.amount), p + ' 等级应为整数');
        }
      }
    for (const validate of P.validators) validate(s, a);
  }
  function referenceName(a, entry) {
    const { k, r, key, kind, item } = entry;
    return [
      a.growthGraphs.get(item?.graphId)?.name,
      item?.name,
      r.profileId
        ? a.caption('growthProfiles', r.profileId)
        : r.planId
          ? a.caption('growthPlans', r.planId)
          : r.respecId
            ? a.caption('growthRespecs', r.respecId)
            : '',
      labels[k],
      a.caption(kind, r[key]) || r.pending?.name || r[key]
    ]
      .filter(Boolean)
      .join(' · ');
  }
  function removal(s, removed, source = s.exchange?.source || s.meta?.title || '本工程') {
    const a = index(s),
      rows = [];
    for (const [kind, ids] of Object.entries(removed)) for (const key of ids) rows.push(...a.uses(kind, key));
    const lines = rows.map((v) => '成长与解锁 · ' + referenceName(a, v) + '（保留规则，目标待解析）');
    return {
      lines,
      rows,
      a,
      apply(choices = []) {
        rows.forEach(({ r, key, kind }, i) => {
          if (choices[i]) {
            check(!removed[kind].has(choices[i]) && a[kind].has(choices[i]), '替换目标无效');
            delete r.pending;
          } else r.pending = { source, key: r[key], name: a.caption(kind, r[key]) || r[key] };
          r[key] = choices[i] || '';
        });
      }
    };
  }
  function dependents(d, removed) {
    for (const [k, [key, kind]] of Object.entries(owners)) {
      if (!removed[kind]?.size) continue;
      for (const r of d[k]) if (removed[kind].has(r[key])) (removed[k] ??= new Set()).add(r.id);
    }
    return removed;
  }
  Object.assign(P, {
    labels,
    collections,
    empty,
    id,
    byId,
    group,
    modes,
    effects,
    conditions,
    statuses,
    defaults,
    create,
    makeGraph,
    makeItem,
    target,
    owners,
    index,
    validate,
    check,
    valid,
    referenceName,
    removal,
    dependents,
    validators: [],
    indexers: [],
    register(k, label, make, owner) {
      labels[k] = label;
      defaults[k] = make;
      if (owner) owners[k] = owner;
      collections.push(k);
      P.optional.add(k);
    },
    optional: new Set(),
    modules: []
  });
})();

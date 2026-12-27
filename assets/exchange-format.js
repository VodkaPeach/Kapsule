'use strict';
(() => {
  const X = (window.WorkspaceIO = {});
  const names = { writing: '文案策划', graph: '关系画布', cycle: '核心循环', mapping: '操作映射', ui: '界面设计', level: '关卡设计', progression: '成长与解锁', economy: '数值推演', behavior: '状态与行为' };
  const common = ['groups', 'items'],
    graph = ['relationTypes', 'instances', 'edges', 'systems'],
    cycle = ['phases', 'flows', 'loops'],
    mapping = ['media', 'plans'];
  const uiKinds = window.UID.collections;
  const level = window.LD.collections;
  const behavior = window.SB.collections;
  const progression = window.PG.collections;
  const economy = window.EC.collections;
  const kinds = [...common, ...graph, ...cycle, ...mapping, ...level, ...progression, ...economy, ...behavior, ...uiKinds];
  const scopes = {
    writing: ['all', 'selection'],
    economy: ['all', 'ecModels', 'ecDefinitions', 'ecTables', 'ecCurves', 'ecPlans', 'ecTemplates', 'ecQueries', 'ecSubjects', 'ecRecipes', 'ecStores', 'ecOffers', 'ecDrops', 'ecEndings', 'ecBins', 'ecScenarios', 'ecStrategies', 'ecBatches', 'ecCases', 'ecStudies', 'selection'],
    graph: ['all', 'systems', 'selection'],
    progression: Object.keys(window.PG.exchangeScopes),
    behavior: ['all', 'behaviorPlans', 'machines', 'selection', 'behaviorInputs', 'behaviorScenes', ...window.SB.testScopes],
    cycle: ['all', 'loops'],
    mapping: ['all', 'plans'],
    ui: Object.keys(window.UID.exchangeScopes),
    level: [
      'all',
      'levels',
      'floors',
      'layers',
      'areas',
      'selection',
      'routes',
      'generators',
      'triggers',
      'players',
      'journeys',
      'cases',
      'runs',
      'reviews'
    ]
  };
  const allowed = {
    writing: [],
    graph: [...common, ...graph],
    cycle: [...common, ...graph, ...cycle],
    mapping: [...common, ...mapping],
    ui: [...common, ...mapping, ...uiKinds],
    behavior: [...common, ...behavior],
    progression: [...common, ...progression],
    economy: [...common, ...economy],
    level: [...common, ...level]
  };
  const labels = {
    ...Object.fromEntries(Object.entries(window.UID.records||{}).map(([key,r])=>[key,r.label])),
    ...window.EC.labels,
    ...window.PG.labels,
    ...window.SB.labels,
    groups: '分组',
    items: '胶囊',
    relationTypes: '关系种类',
    instances: '实例',
    edges: '关系',
    systems: '封闭系统',
    phases: '阶段',
    flows: '流转',
    loops: '环路',
    plans: '控制方案',
    gameScenes: '游戏场景', uiPlans: '界面方案', uiDevices: '设备预设', uiLayouts: '布局覆盖',
    media: '素材',
    areas: '区域',
    levels: '关卡',
    floors: '空间层',
    layers: '图层',
    objects: '关卡对象',
    levelMedia: '关卡素材',
    ...Object.fromEntries(Object.entries(window.LD.records || {}).map(([k, v]) => [k, v.label]))
  };
  const defaults = { type: 'kapsule-workspace', version: 1 };
  const copy = (v) => structuredClone(v);
  function check(ok, message) {
    if (!ok) throw Error(message);
  }
  function canonical(v) {
    if (Array.isArray(v)) return '[' + v.map(canonical).join(',') + ']';
    if (v && typeof v === 'object')
      return (
        '{' +
        Object.keys(v)
          .filter((k) => v[k] !== undefined)
          .sort()
          .map((k) => JSON.stringify(k) + ':' + canonical(v[k]))
          .join(',') +
        '}'
      );
    return JSON.stringify(v);
  }
  // Only used for change detection. No image bytes or original pasted text in the journal.
  function fingerprint(v) {
    const s = canonical(v) ?? 'undefined';
    let a = 2166136261,
      b = 5381;
    for (let i = 0; i < s.length; i++) {
      a = Math.imul(a ^ s.charCodeAt(i), 16777619);
      b = Math.imul(b, 33) ^ s.charCodeAt(i);
    }
    return [s.length, a >>> 0, b >>> 0].join('-');
  }
  const obj = (x) => x && typeof x === 'object' && !Array.isArray(x);
  const validId = (x) =>
    typeof x === 'string' && x.trim() && !['__proto__', 'prototype', 'constructor'].includes(x);
  function index(list, path) {
    check(Array.isArray(list), path + ' 应为列表');
    const ids = new Set();
    list.forEach((r, i) => {
      check(obj(r), path + '[' + i + '] 应为对象');
      r.id ??= 'auto-' + path + '-' + i;
      check(validId(r.id) && !ids.has(r.id), path + '[' + i + '].id 无效或重复 · ' + r.id);
      ids.add(r.id);
    });
    return ids;
  }
  const listIds = (v, p) =>
    check(Array.isArray(v) && v.every(validId) && new Set(v).size === v.length, p + ' 应为不重复的标识列表');
  function parse(raw) {
    const d = typeof raw === 'string' ? JSON.parse(raw.trim()) : copy(raw);
    check(
      obj(d) && d.type === defaults.type,
      '请选择工作区 JSON。工程请用「打开工程 JSON」，模板请从模板库导入，报表仅供查阅。'
    );
    check(d.version === 1, '暂不支持工作区文件版本 ' + d.version);
    const w = d.workspace;
    check(Object.hasOwn(names, w), 'workspace 应为 ' + Object.keys(names).join('、'));
    d.scope ??= 'all';
    d.mode ??= 'full';
    check(scopes[w].includes(d.scope) && ['full', 'delta'].includes(d.mode), 'scope 或 mode 无效');
    check(d.source === undefined || validId(d.source), 'source 无效');
    check(d.name === undefined || typeof d.name === 'string', 'name 应为文字');
    if (w === 'writing') return window.GW.parseFile(d);
    for (const k of Object.keys(d))
      check(
        [
          ...allowed[w],
          'type',
          'workspace',
          'name',
          'source',
          'mode',
          'scope',
          'version',
          'delete',
          'refs',
          'baseline',
          'sharedBookmarks',
          'attachments',
          ...(w === 'progression' ? ['growthRefs', 'growthScope', 'growthEdits', 'growthTaskId'] : []),
          ...(w === 'ui' ? ['uiScope', 'uiTaskId'] : []),
          ...(w === 'behavior' ? ['taskId', 'behaviorPartial'] : []),
          ...(w === 'economy' ? ['ecScope', 'ecTargets'] : []),
          ...(w === 'level' ? ['placements', 'scopeInfo'] : [])
        ].includes(k),
        '不支持的字段 ' + k
      );
    const hasRows = allowed[w].some((k) => Object.hasOwn(d, k)) || (w === 'level' && d.placements?.length) || (w === 'progression' && d.growthEdits?.length);
    check(hasRows || d.delete, '缺少工作区内容');
    if (
      d.mode === 'full' &&
      [
        'ecModels',
        'ecDefinitions',
        'ecTables', 'ecCurves', 'ecPlans', 'ecTemplates', 'ecQueries', 'ecSubjects', 'ecRecipes', 'ecStores', 'ecOffers', 'ecDrops', 'ecEndings', 'ecBins', 'ecScenarios', 'ecStrategies', 'ecBatches', 'ecCases', 'ecStudies',
        'behaviorPlans',
        'machines',
        'behaviorInputs',
        'behaviorScenes',
        ...window.SB.testScopes,
        'loops',
        'systems',
        'plans',
        'levels',
        'routes',
        'generators',
        'triggers',
        'players',
        'journeys',
        'cases',
        'runs',
        'reviews'
      ].includes(d.scope)
    )
      check(d[d.scope]?.length, '指定范围缺少' + labels[d.scope]);
    if (d.mode === 'full')
      check(
        {
          economy,
          cycle: ['loops', 'phases'],
          graph: ['instances', 'items'],
          behavior: ['behaviorPlans', 'machines', 'states', 'behaviorInputs'],
          mapping: ['plans'],
          ui: uiKinds,
          progression,
          level: ['levels', 'objects']
        }[w].some((k) => Object.hasOwn(d, k)),
        '缺少主体内容'
      );
    if (d.delete !== undefined) {
      check(obj(d.delete), 'delete 应为对象');
      for (const [k, ids] of Object.entries(d.delete)) {
        check(allowed[w].includes(k) && (w !== 'ui' || uiKinds.includes(k)), '无法删除 ' + k);
        listIds(ids, 'delete.' + k);
      }
    }
    check(w === 'cycle' || (!d.refs && !d.attachments), '只有核心循环可附带系统');
    if (w === 'cycle') check(!graph.some((k) => d.delete?.[k]?.length), '核心循环不能删除关系画布内容');
    if (d.baseline !== undefined)
      check(
        obj(d.baseline) &&
          Object.values(d.baseline).every(
            (a) => obj(a) && Object.values(a).every((x) => typeof x === 'string')
          ),
        'baseline 应由工作台生成'
      );
    if (d.refs !== undefined)
      check(
        Array.isArray(d.refs) &&
          d.refs.every(
            (r) =>
              obj(r) && ['parent', 'system'].includes(r.kind) && validId(r.id) && typeof r.name === 'string'
          ),
        'refs 引用格式无效'
      );
    if (d.attachments !== undefined) listIds(d.attachments, 'attachments');
    if (w === 'cycle' && graph.some((k) => d[k]?.length)) {
      check(
        d.mode === 'full' &&
          d.attachments?.length &&
          Array.isArray(d.systems) &&
          d.systems.length === d.attachments.length &&
          d.systems.every((s) => d.attachments.includes(s.id)),
        '附带系统须通过 attachments 明确指定'
      );
    }
    check(d.loops === undefined || Array.isArray(d.loops), 'loops 应为列表');
    for (const l of d.loops || []) {
      check(obj(l), 'loops 中的环路应为对象');
      if (Array.isArray(l.flows))
        l.flows = l.flows.map((f, i) => {
          if (!obj(f)) return f;
          f.id ??= (l.id || l.name) + '-流转-' + i;
          (d.flows ??= []).push(f);
          return f.id;
        });
    }
    if (w === 'level') X.prepareLevels(d);
    if (w === 'progression') X.prepareProgression(d);
    if (w === 'economy')
      check(!d.delete?.items?.length && !d.delete?.groups?.length, '数值推演不能删除共享胶囊或分组');
    const placeEconomy = w === 'economy' && d.mode === 'full' && !Object.hasOwn(d, 'ecNodes');
    if (w === 'behavior') {
      check(d.taskId === undefined || validId(d.taskId), 'taskId 无效');
      X.prepareBehavior(d);
    }
    const ids = {};
    for (const k of kinds) {
      ids[k] = index((d[k] ??= []), k);
      for (const r of d[k]) {
        let p = k + '[' + r.id + ']';
        if (economy.includes(k)) window.EC.validateRow(k, r, d.mode === 'delta');
        if (behavior.includes(k)) X.checkBehaviorRow(d, k, r);
        if (uiKinds.includes(k)) X.checkInterfaceRow(d, k, r);
        check(Object.keys(r).every(validId), p + ' 字段名无效');
        check(!d.delete?.[k]?.includes(r.id), p + ' 同时更新和删除');
        for (const key of ['name', 'title', 'label', 'notes', 'summary', 'roleTag'])
          if (key in r) check(typeof r[key] === 'string', p + '.' + key + ' 应为文字');
        if (d.mode === 'full') {
          const fields =
            {
              groups: ['name'],
              relationTypes: ['name'],
              items: ['title'],
              instances: ['capsuleId'],
              edges: ['from', 'to', 'relationTypeId'],
              systems: ['name', 'nodeIds'],
              phases: ['name'],
              flows: ['from', 'to'],
              loops: ['name', 'phases'],
              plans: ['name'],
              levels: ['name'],
              floors: ['name', 'levelId'],
              layers: ['name', 'floorId'],
              objects: ['kind', 'floorId', 'layerId']
            }[k] || [];
          for (const field of fields) check(r[field] !== undefined && r[field] !== null, p + ' 缺少 ' + field);
        }
        for (const key of ['x', 'y']) if (key in r) check(Number.isFinite(r[key]), p + '.' + key + ' 坐标无效');
        for (const key of ['nodeIds', 'systems', 'capsules', 'phases', 'flows', 'defaults', 'media'])
          if (key in r) listIds(r[key], p + '.' + key);
        if (k === 'groups' && r.fixedRole)
          check(['action', 'item'].includes(r.fixedRole), p + '.fixedRole 无效');
        if (['edges', 'relationTypes'].includes(k) && r.direction != null)
          check(['forward', 'backward', 'both', 'none'].includes(r.direction), p + '.direction 无效');
        if (k === 'phases' && 'kind' in r)
          check(['normal', 'choice', 'exit'].includes(r.kind), p + '.kind 无效');
        if (k === 'plans')
          for (const key of ['bindings', 'nodes', 'scenes', 'combos'])
            if (key in r) index(r[key], p + '.' + key);
        if (r.color !== undefined) check(/^#[0-9a-f]{6}$/i.test(r.color), p + '.color 无效');
        if (k === 'flows' && r.sign !== undefined)
          check(['→', '+', '−', '-', '!'].includes(r.sign), p + ' 反馈极性无效');
        if (r.sign === '-') r.sign = '−';
        if (['media', 'levelMedia'].includes(k) && r.data !== undefined)
          check(/^data:image\/(png|jpeg|webp);base64,[a-zA-Z0-9+/]+=*$/.test(r.data), p + ' 图片格式无效');
      }
    }
    for (const r of d.media)
      if ('sameAs' in r) {
        const original = d.media.find((a) => a.id === r.sameAs);
        check(original?.data && !r.data, 'media[' + r.id + '] 重复素材引用无效');
        r.data = original.data;
        delete r.sameAs;
      }
    if (d.mode === 'full') {
      if (w === 'cycle' && d.attachments?.length)
        check(
          d.attachments.every((id) => ids.systems.has(id) && d.phases.some((p) => p.systems?.includes(id))),
          '附带系统必须存在并被阶段引用'
        );
      for (const f of d.flows)
        for (const key of ['from', 'to'])
          check(ids.phases.has(f[key]), 'flows[' + f.id + '].' + key + ' 未找到阶段 ' + f[key]);
      for (const l of d.loops) {
        for (const id of l.phases) check(ids.phases.has(id), 'loops[' + l.id + '] 未找到阶段 ' + id);
        for (const id of l.flows || []) check(ids.flows.has(id), 'loops[' + l.id + '] 未找到流转 ' + id);
      }
      const owners = new Map();
      for (const s of d.systems)
        for (const id of s.nodeIds) {
          check(ids.instances.has(id) && !owners.has(id), 'systems[' + s.id + '] 成员不存在或重复 ' + id);
          owners.set(id, s.id);
        }
      for (const e of d.edges) {
        check(
          e.from !== e.to && ids.instances.has(e.from) && ids.instances.has(e.to),
          'edges[' + e.id + '] 端点无效'
        );
        check(owners.get(e.from) === owners.get(e.to), 'edges[' + e.id + '] 跨系统关系');
      }
    }
    if (w === 'ui') window.UID.scopeManifest(d);
    if (w === 'economy') window.EC.selectionInfo(d);
    if (placeEconomy) d.ecNodes = window.EC.startLayout(d);
    if (d.sharedBookmarks !== undefined) window.KapsuleWorkbench.checkScope(d);
    return d;
  }
  Object.assign(X, {
    names,
    labels,
    common,
    graph,
    cycle,
    mapping,
    uiKinds,
    level,
    progression,
    economy,
    behavior,
    kinds,
    allowed,
    scopes,
    defaults,
    copy,
    check,
    canonical,
    fingerprint,
    parse,
    index,
    validId
  });
})();

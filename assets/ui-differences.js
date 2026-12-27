'use strict';
(() => {
  const U = window.UID;
  const categories = { visual: '玩家画面', logic: '界面逻辑', editor: '编辑器排布' };
  const visual = new Set([
    ...U.properties,
    'nodes',
    'backgrounds',
    'screen',
    'extra',
    'themeId',
    'devices',
    'icon',
    'fontId',
    'assetId',
    'fileId',
    'parts',
    'variants',
    'styleId',
    'componentId',
    'data',
    'mediaId',
    'fit',
    'overrides',
    'ownProps',
    'ref',
    'transform',
    'arrange',
    'alpha',
    'font',
    'values',
    'layout',
    'noText',
    'type',
    'group',
    'parentId',
    'label',
    'hint',
    'sample',
    'under',
    'color',
    'frames'
  ]);
  const logic = new Set([
    'states',
    'interaction',
    'displayId',
    'worldId',
    'capsuleId',
    'copyId',
    'transitions',
    'feedbackId',
    'flags',
    'focus',
    'navigation',
    'targets',
    'condition',
    'when',
    'binding',
    'bindings',
    'input'
  ]);
  const fieldNames = {
    nodes: '图层',
    x: '横坐标',
    y: '纵坐标',
    w: '宽度',
    h: '高度',
    hitW: '触控宽度',
    hitH: '触控高度',
    angle: '旋转',
    z: '层级',
    dx: '横向偏移',
    dy: '纵向偏移',
    alpha: '不透明度',
    hidden: '隐藏',
    locked: '锁定',
    label: '名称',
    name: '名称',
    sample: '示例',
    type: '类型',
    pageId: '页面',
    interaction: '交互与焦点',
    states: '状态条件',
    transitions: '动效',
    motionId: '动效',
    frames: '关键帧',
    styleId: '样式',
    themeId: '主题',
    displayId: '显示数据',
    copyId: '文案引用',
    assetId: '素材',
    fileId: '素材文件',
    mediaId: '图片',
    data: '素材内容',
    componentId: '组件',
    fontId: '字体',
    font: '字号',
    color: '文字颜色',
    tint: '填色',
    priority: '优先级',
    input: '输入阻断',
    values: '属性',
    bindings: '操作绑定',
    gameId: '游戏场景',
    nodesOrder: '图层顺序',
    planId: '控制方案',
    scenes: '操作场景',
    capsuleId: '胶囊',
    tracks: '反馈轨道',
    parts: '组件成员',
    rules: '规则',
    backgrounds: '底图',
    flowId: '流程',
    startPageId: '起始页面',
    targetPageId: '目标页面',
    trigger: '触发方式',
    effect: '执行操作',
    under: '底层画面',
    time: '游戏时间',
    when: '条件',
    fit: '文字适配',
    icon: '图标',
    radius: '圆角',
    feedbackId: '反馈',
    anchor: '锚点',
    order: '顺序'
  };
  function category(k, path) {
    const key = path.at(-1);
    if (k === 'uiFlows' && path[0] === 'nodes' && (path.length === 3 || path[1] === '@order'))
      return 'editor';
    if (
      [
        'uiFlows',
        'uiRoutes',
        'uiDisplays',
        'uiFeedback',
        'uiLessons',
        'uiChecks',
        'uiDeliveries',
        'uiCases',
        'uiCopyLinks',
        'uiPreviews',
        'uiWorlds',
        'gameScenes',
        'items',
        'groups'
      ].includes(k) ||
      logic.has(key)
    )
      return 'logic';
    if (
      [
        'uiAssets',
        'uiFiles',
        'uiStyles',
        'uiThemes',
        'uiComponents',
        'uiMotions',
        'uiDevices',
        'media'
      ].includes(k)
    )
      return 'visual';
    if (path[0] === 'nodes' || visual.has(key) || !path.length) return 'visual';
    return 'logic';
  }
  const token = (k, id) => window.WorkspaceIO.token(k, id);
  const memberId = (k, r) => (k === 'uiFlows' ? r.pageId || '' : r.id);
  function pathKey(path) {
    if (path.length === 1) return path[0];
    if (path.length === 2) return token(...path);
    return token(path.slice(0, 2), path[2]);
  }
  function markFields(result, k, r) {
    const { fingerprint } = window.WorkspaceIO;
    if (k === 'uiLayouts')
      for (const [name, v] of Object.entries(r.values || {})) result[token('values', name)] = fingerprint(v);
    if (r.nodes && ['uiPages', 'uiPlans', 'plans', 'uiFlows'].includes(k)) {
      if (k === 'uiFlows')
        for (const node of r.nodes) {
          const id = memberId(k, node);
          result[token('nodes', id)] = fingerprint(node);
          for (const [field, v] of Object.entries(node)) result[token(['nodes', id], field)] = fingerprint(v);
        }
      result[token('nodes', '@order')] = fingerprint(r.nodes.map((n) => memberId(k, n)));
    }
  }
  const same = (a, b) => a === b || window.WorkspaceIO.canonical(a) === window.WorkspaceIO.canonical(b);
  function differences(k, id, a, b, base, partial = false) {
    const X = window.WorkspaceIO;
    const list = [],
      title = X.labels[k] + ' · ' + X.name(a || b);
    const add = (path, before, after, part = '') => {
      if (same(before, after)) return;
      const key = pathKey(path),
        known = base?.[key];
      if (
        path.length &&
        base &&
        (known === X.fingerprint(after) ||
          (!known && after === undefined && path.length === 2 && path[0] === 'nodes' && base.nodes))
      )
        return;
      const field = path.at(-1);
      const operation = !path.length
        ? !a
          ? '新增'
          : '删除'
        : path[0] === 'nodes' && path.length === 2
          ? field === '@order'
            ? '调整顺序'
            : !before
              ? '添加图层'
              : '移除图层'
          : fieldNames[field] || field;
      list.push({
        k,
        id,
        key: JSON.stringify([k, id, ...path]),
        path,
        category: category(k, path),
        before,
        after,
        caption: [title, part, operation].filter(Boolean).join(' · '),
        stamp: known
      });
    };
    if (!a || !b) {
      add([], a, b);
      return list;
    }
    const keys = new Set([...(partial ? [] : Object.keys(a)), ...Object.keys(b), ...(b.unset || [])]);
    for (const field of keys) {
      if (
        field === 'id' ||
        field === 'unset' ||
        same(a[field], b[field]) ||
        base?.[field] === X.fingerprint(b[field])
      )
        continue;
      if (field === 'nodes' && Array.isArray(a.nodes) && Array.isArray(b.nodes)) {
        const left = new Map(a.nodes.map((n) => [memberId(k, n), n])),
          right = new Map(b.nodes.map((n) => [memberId(k, n), n]));
        for (const nid of new Set([...left.keys(), ...right.keys()])) {
          const x = left.get(nid),
            y = right.get(nid),
            part = k === 'uiFlows' ? nid || '游戏画面' : (x || y).label || (x || y).type || nid;
          if (!x || !y) {
            add([field, nid], x, y, part);
            continue;
          }
          for (const f of new Set([...Object.keys(x), ...Object.keys(y)]))
            if (f !== 'id') add([field, nid, f], x[f], y[f], part);
        }
        const current = [...left.keys()].filter((key) => right.has(key));
        const next = [...right.keys()].filter((key) => left.has(key));
        if (!same(current, next)) add([field, '@order'], [...left.keys()], [...right.keys()]);
      } else if (k === 'uiLayouts' && field === 'values' && a.values && b.values) {
        for (const name of new Set([...Object.keys(a.values), ...Object.keys(b.values)]))
          add(['values', name], a.values[name], b.values[name], fieldNames.values);
      } else add([field], a[field], b[field]);
    }
    return list;
  }
  function applyFields(k, prev, incoming, rows) {
    const X = window.WorkspaceIO;
    if (!prev || !incoming) return rows.length ? incoming : undefined;
    const result = {},
      unset = [];
    const write = (obj, key, v) => {
      X.check(X.validId(key), '界面属性名无效');
      if (v === undefined) delete obj[key];
      else obj[key] = X.copy(v);
    };
    for (const { path, after } of rows) {
      const [field, id, key] = path;
      if (path.length === 1) {
        if (after === undefined) unset.push(field);
        else write(result, field, after);
      } else if (field === 'values') {
        result.values ??= X.copy(prev.values);
        write(result.values, id, after);
      } else if (field === 'nodes') {
        const nodes = (result.nodes ??= X.copy(prev.nodes)),
          position = nodes.findIndex((v) => memberId(k, v) === id);
        if (path.length === 3) {
          if (position >= 0) write(nodes[position], key, after);
        } else if (id === '@order') {
          const order = new Map(after.map((id, i) => [id, i]));
          nodes.sort(
            (a, b) => (order.get(memberId(k, a)) ?? Infinity) - (order.get(memberId(k, b)) ?? Infinity)
          );
        } else if (!after) {
          if (position >= 0) nodes.splice(position, 1);
        } else {
          const index = incoming.nodes.findIndex((v) => memberId(k, v) === id);
          nodes.splice(index, 0, X.copy(after));
        }
      }
    }
    if (unset.length) result.unset = unset;
    return result;
  }
  function verifyDependencies(ctx) {
    if (!ctx.uiReview?.omit?.size) return;
    const X = window.WorkspaceIO,
      graph = U.referenceGraph(ctx.out);
    for (const key of ctx.uiReview.omit) {
      const [k, id] = JSON.parse(key);
      const local = ctx.m.resolve(k, id);
      const ref = graph.reverse.get(X.token(k, local))?.values().next().value;
      const used = ref && graph.rows.get(ref);
      X.check(
        !used,
        '请一起接收' +
          X.labels[k] +
          '「' +
          X.name(U.find(ctx.d[k], id)) +
          '」，' +
          X.labels[used?.k] +
          '「' +
          X.name(used?.r) +
          '」引用了它'
      );
    }
  }
  function initReview(ctx) {
    if (ctx.d.workspace !== 'ui' || !(ctx.opt.uiReview || ctx.opt.uiTask)) return;
    const X = window.WorkspaceIO;
    const list = (ctx.uiReview = { rows: [], prepared: new Set() });
    for (const [k, ids] of Object.entries(ctx.d.delete || {})) {
      ctx.d.delete[k] = ids.filter((key) => {
        const id = ctx.m.resolve(k, key),
          row = U.find(ctx.m.original[k], id);
        if (!row) return true;
        const diff = differences(k, id, row, null)[0];
        diff.take = ctx.opt.uiChoices?.[diff.key] ?? true;
        list.rows.push(diff);
        return diff.take;
      });
    }
  }
  function selectRow(ctx, k, r, prev, incoming, base, linked) {
    const X = window.WorkspaceIO;
    const id = ctx.m.resolve(k, r.id);
    const options = ctx.opt;
    const rows = differences(k, id, prev, { ...incoming, id }, base, true);
    const take = [];
    for (const row of rows) {
      row.key = JSON.stringify([k, r.id, ...row.path]);
      const [root] = row.path;
      row.take = options.uiChoices?.[row.key] ?? (row.category !== 'editor' || options.layout === 'file');
      ctx.uiReview.rows.push(row);
      if (!row.take) continue;
      if (row.path.length > 1 && linked && base[root] !== undefined) {
        const changed = base[root] !== X.fingerprint(prev[root]);
        if (
          changed &&
          row.stamp !== X.fingerprint(row.before) &&
          !(row.stamp === undefined && row.before === undefined) &&
          !X.conflict(ctx, X.token(ctx.owner, row.key), row.caption, row.before, row.after)
        )
          continue;
        ctx.uiReview.prepared.add(X.token(ctx.owner, root));
      }
      take.push(row);
    }
    if (!prev && !take.length) {
      ctx.uiReview.omit ??= new Set();
      ctx.uiReview.omit.add(ctx.owner);
      return;
    }
    return applyFields(k, prev, incoming, take);
  }
  Object.assign(U, {
    categories,
    category,
    changeFields: fieldNames,
    markFields,
    differences,
    applyFields,
    initReview,
    selectRow,
    verifyDependencies
  });
})();

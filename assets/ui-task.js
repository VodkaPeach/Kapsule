'use strict';
(() => {
  const U = window.UID;
  const taskKinds = { new: '从零生成', edit: '局部修改', compare: '比较候选', fix: '修复检查问题' };
  const additions = [
    'uiPlans',
    'uiLayouts',
    'uiPages',
    'uiComponents',
    'uiStyles',
    'uiThemes',
    'uiDisplays',
    'uiPreviews',
    'uiWorlds',
    'uiFlows',
    'uiRoutes',
    'uiCases',
    'uiMotions',
    'uiFeedback',
    'uiLessons',
    'uiCopyLinks',
    'uiChecks',
    'uiDeliveries',
    'uiLanguages'
  ];
  const shared = new Set([
    'uiComponents',
    'uiStyles',
    'uiThemes',
    'uiAssets',
    'uiFiles',
    'uiMotions',
    'uiDisplays',
    'uiCopyLinks',
    'uiWorlds'
  ]);
  const withoutNotes = (key, v) =>
    ['notes', 'feedback', 'author', 'license', 'sourceNote', 'reviews'].includes(key) ? undefined : v;
  const unique = (a) => Array.from(new Set(a));
  const token = (k, id) => window.WorkspaceIO.token(k, id);
  function editable(record, k, r) {
    if (!U.collections.includes(k) || ['uiWaivers', 'uiFiles', 'uiAssets', 'gameScenes'].includes(k))
      return false;
    return (
      record.scope === 'all' ||
      record.modify.includes(token(k, r.id)) ||
      U.scopeOwners(k, r).some((key) => record.roots.includes(key))
    );
  }
  function layerOwner(state, r) {
    if (r.kind === 'page') return ['uiPages', r.pageId];
    if (r.kind === 'control') return ['plans', r.planId];
    const sheet = U.find(state.uiDesign.uiPlans, r.uiId);
    return sheet?.sourceId ? ['plans', sheet.sourceId] : ['uiPlans', r.uiId];
  }
  function selected(task, kind, owner, id) {
    const selection = task.targets;
    return selection?.length
      ? selection.includes(JSON.stringify([kind, owner, id]))
      : !task.nodeIds.length || task.nodeIds.includes(id);
  }
  function allowedLayout(task, r, state) {
    const root =
      task.scope === 'all' ||
      (r.pageId
        ? task.roots.includes(token('uiPages', r.pageId))
        : r.uiId
          ? task.roots.includes(token('uiPlans', r.uiId))
          : r.kind === 'control' && task.plans.includes(r.planId));
    if (!root || (task.game && (r.gameId !== task.game || !['scene', 'combo'].includes(r.scope))))
      return false;
    if (task.scope === 'uiPlans' && (r.pageId || (r.planId && !task.plans.includes(r.planId)))) return false;
    if (
      task.scope === 'uiPages' &&
      r.uiId &&
      (!task.read.includes(token('uiPlans', r.uiId)) || !task.read.includes(token('plans', r.planId)))
    )
      return false;
    if (r.kind === 'control' && !r.uiId && !task.shared && state.uiDesign.uiPlans.length > 1) return false;
    return selected(task, ...layerOwner(state, r), r.nodeId);
  }
  function lockedLayout(state, r) {
    const [kind, owner] = layerOwner(state, r);
    const parents = kind === 'plans' ? U.plans(state) : state.uiDesign[kind];
    const node = U.find(U.find(parents, owner)?.nodes, r.nodeId);
    if (node?.locked || r.values?.locked) return true;
    const c = U.context(state, {
      sheet: r.uiId,
      plan: r.planId,
      game: r.gameId,
      device: r.deviceId,
      rotated: r.rotated,
      page: r.pageId
    });
    return !!(node && U.project(c, node).locked);
  }
  function layerTarget(c, n) {
    return JSON.stringify([
      n.pageId ? 'uiPages' : n.hud && !c.sheet?.sourceId ? 'uiPlans' : 'plans',
      U.nodeOwner(c, n)?.id,
      n.id
    ]);
  }
  // Preserve the names seen when the task was prepared, even after a rename or deletion.
  function taskCaption(state, kind, r) {
    if (kind !== 'uiLayouts') return window.WorkspaceIO.name(r);
    const [ownerKind, id] = layerOwner(state, r);
    const d = state.uiDesign;
    const owner = U.find(ownerKind === 'plans' ? U.plans(state) : d[ownerKind], id);
    const node = U.find(owner?.nodes, r.nodeId);
    const scene = U.find(d.gameScenes, r.gameId);
    const device = U.find(d.uiDevices, r.deviceId);
    return [
      scene?.name || U.range[r.scope],
      r.kind === 'page' && owner?.name,
      ['combo', 'pair'].includes(r.scope) && U.find(U.plans(state), r.planId)?.name,
      device?.name || r.deviceId,
      node?.label || node?.type || r.nodeId
    ]
      .filter(Boolean)
      .join(' · ');
  }
  function makeTask(c, options) {
    const X = window.WorkspaceIO,
      { check } = X;
    const { state } = c;
    const fresh = options.kind === 'new',
      kind = options.kind || 'edit';
    const scope = fresh ? 'all' : options.scope || 'uiPlans';
    const ids = scope === 'all' ? [] : unique(options.ids || [c.sheet?.id].filter(Boolean));
    const source = state.exchange?.source || options.source || X.currentSource?.() || U.uid();
    const goal = options.goal?.trim();
    check(Object.hasOwn(taskKinds, kind) && goal, '请写明任务目标');
    const game = (!fresh && options.game) || '';
    if (game)
      check(
        U.find(c.design.gameScenes, game) && ['uiPlans', 'uiPages'].includes(scope),
        '请指定场景和页面或界面方案'
      );
    const create = unique(options.create || []);
    check(create.every((k) => additions.includes(k)) && (!fresh || create.length), '请指定可新增的界面内容');
    const categories = unique(options.categories || ['visual']);
    check(
      categories.every((k) => Object.hasOwn(U.categories, k)),
      '未知修改类别'
    );
    const record = {
      id: U.uid(),
      name: options.name?.trim() || taskKinds[kind],
      goal,
      kind,
      source,
      scope,
      ids,
      game,
      roots: ids.map((id) => token(scope, id)),
      created: Date.now(),
      status: 'open',
      nodeIds: unique(options.nodeIds || []),
      targets: unique(options.targets || []),
      categories,
      create,
      modify: unique(options.modify || []),
      remove: !fresh && !!options.remove,
      shared: !!options.shared,
      plans: [],
      hudOwners: [],
      read: [],
      write: [],
      base: {},
      captions: {},
      view: {
        ...U.keep(c.settings, ['sheet', 'page', 'plan', 'previewId', 'flowId', 'input', 'device', 'rotated']),
        game: game || c.settings.game
      }
    };
    const data = fresh
      ? {}
      : X.exportData(state, 'ui', {
          scope,
          ids,
          source,
          light: true,
          uiInclude: options.uiInclude || 'linked'
        });
    const input = JSON.parse(JSON.stringify(data, withoutNotes));
    if (!fresh) {
      delete input.baseline;
      if (!options.includeName) delete input.name;
      const sheets = input.uiPlans.filter(
        (r) => scope === 'all' || record.roots.includes(token('uiPlans', r.id))
      );
      record.hudOwners = sheets.map((r) => r.sourceId).filter(Boolean);
      record.plans = unique(
        sheets.flatMap((r) => [r.sourceId, r.recommendedId]).filter((id) => id && U.find(input.plans, id))
      );
      for (const key of X.allowed.ui) {
        if (key === 'uiWaivers' || key === 'uiFiles') input[key] = [];
        if (!options.capsules && ['items', 'groups'].includes(key)) input[key] = [];
        if (key === 'plans' && !options.bindings)
          for (const row of input.plans) {
            for (const k of ['bindings', 'combos', 'order', 'frequency', 'requirements', 'labels'])
              delete row[k];
          }
        for (const r of input[key] || []) {
          const t = token(key, r.id);
          record.base[t] = data.baseline[t];
          record.captions[t] = taskCaption(state, key, r);
          record.read.push(t);
          if (
            key === 'uiLayouts'
              ? allowedLayout(record, r, state) && !lockedLayout(state, r)
              : !game && editable(record, key, r)
          )
            record.write.push(t);
        }
      }
    }
    const verdict =
      kind === 'fix'
        ? U.inspect(c, U.compose(c))
            .filter((q) => !record.nodeIds.length || record.nodeIds.includes(q.id))
            .map((q) => U.keep(q, ['id', 'severity', 'type', 'message']))
        : [];
    const request = {
      ...X.defaults,
      workspace: 'ui',
      source,
      mode: fresh ? 'full' : 'delta',
      uiTaskId: record.id
    };
    const lines = [
      taskKinds[kind] + ' · ' + record.name,
      goal,
      '请仅返回一个界面设计工作区 JSON 对象，沿用以下文件头。',
      JSON.stringify(request),
      '保留既有标识。数组与 values 按完整的新值提供。控制映射、胶囊、素材与人工检查结论只读。玩家文案仅作示例，改稿交给文案策划审核。',
      fresh
        ? '只可新增独立设计，不能修改本工程已有内容。'
        : '下方内容可读。只有下列标识与其指定属性可改。未列出的对象保持原样。',
      '交付设置只可新增草稿，新增时 embed、legacyImages 和 all 都设为 false。已有设置的 mode、embed、legacyImages 和 all 由策划确认。',
      '可改 ' +
        JSON.stringify(record.write.map((v) => JSON.parse(v))) +
        ' · ' +
        (categories.map((k) => U.categories[k]).join('、') || '不修改已有属性'),
      '可新增 ' + (create.join('、') || '无') + ' · 可删除 ' + (record.remove ? '已选且可改的对象' : '无')
    ];
    if (game)
      lines.push(
        '仅限游戏场景 ' + game + ' 的界面覆盖。使用 uiLayouts 的 scene 或 combo，保留所有通用布局和输入绑定。'
      );
    if (record.targets.length)
      lines.push(
        '仅限这些图层，依次为归属集合、归属对象和图层标识 ' +
          JSON.stringify(record.targets.map((v) => JSON.parse(v)))
      );
    else if (record.nodeIds.length) lines.push('仅限这些图层 ' + JSON.stringify(record.nodeIds));
    if (!fresh && record.plans.length && !game)
      lines.push(
        '控制方案 ' + record.plans.join('、') + ' 中的配套 HUD 可按上述限制调整，触屏控件涉及共享使用。'
      );
    if (verdict.length) lines.push('需要核对的检查结果', JSON.stringify(verdict));
    if (!fresh) lines.push('可读取的工程内容', JSON.stringify(input));
    return { record, prompt: lines.join('\n'), input, verdict };
  }
  function otherUsers(task, graph, kind, id) {
    const X = window.WorkspaceIO;
    const seen = new Set([token(kind, id)]),
      result = [];
    for (const t of seen) {
      for (const key of graph.reverse.get(t) || []) {
        if (seen.has(key)) continue;
        seen.add(key);
        const r = graph.rows.get(key);
        if (!r) continue;
        if (shared.has(r.k)) continue;
        if (r.k === 'plans' && task.plans.includes(r.r.id)) continue;
        if (!U.scopeOwners(r.k, r.r).some((t) => task.roots.includes(t)))
          result.push(X.labels[r.k] + '「' + X.name(r.r) + '」');
      }
    }
    return unique(result);
  }
  function restrictTask(s, d, opt) {
    const X = window.WorkspaceIO,
      { check } = X;
    const t = opt.uiTask,
      fresh = t?.kind === 'new';
    check(t?.status === 'open', '请从界面设计的「AI 任务」选择原任务再导入');
    check(
      d.workspace === 'ui' &&
        d.uiTaskId === t.id &&
        d.source === t.source &&
        t.source === (s.exchange?.source || opt.source),
      '文件与本工程的界面任务不匹配'
    );
    check(
      d.mode === (fresh ? 'full' : 'delta') &&
        (!opt.mode || opt.mode === 'merge') &&
        !opt.copy &&
        !Object.keys(opt.matches || {}).length,
      '请按原任务的内容模式回传，仅支持合并'
    );
    check(
      d.scope === 'all' || (t.scope === d.scope && d.uiScope?.ids.every((id) => t.ids.includes(id))),
      '回传范围与本机任务不符'
    );
    // Discard the reply's claimed permissions, comparison baseline and dependency manifest.
    d.scope = 'all';
    delete d.uiScope;
    d.baseline = X.copy(t.base);
    const graph = U.referenceGraph(X.rows(s)),
      denied = [],
      writable = new Set(t.write),
      readable = new Set(t.read),
      created = new Set();
    const deny = (name, why) => {
      denied.push(name + ' · ' + why);
      return false;
    };
    const limited = (k, owner, id) => !selected(t, k, owner, id);
    const newKeys = new Set(
      X.uiKinds.flatMap((k) => d[k].filter((r) => !graph.rows.has(token(k, r.id))).map((r) => token(k, r.id)))
    );
    const allowed = (k, id) => readable.has(token(k, id)) || newKeys.has(token(k, id));
    function canAdd(k, r) {
      if (!t.create.includes(k) || !additions.includes(k) || t.base[token(k, r.id)]) return false;
      if (t.game && k !== 'uiLayouts') return false;
      if (k === 'uiPlans' && (r.sourceId || (fresh && r.recommendedId))) return false;
      if (k === 'uiLayouts') {
        if (!fresh && (!allowedLayout(t, r, s) || r.created || lockedLayout(s, r))) return false;
        if (!r.scope || !r.nodeId || !U.plain(r.values) || 'locked' in r.values) return false;
        if (
          !fresh &&
          Object.keys(r.values).some((key) => !t.categories.includes(U.category(k, ['values', key])))
        )
          return false;
      }
      if (
        k === 'uiRoutes' &&
        (!r.flowId || !(newKeys.has(token('uiFlows', r.flowId)) || writable.has(token('uiFlows', r.flowId))))
      )
        return false;
      if (k === 'uiDeliveries' && (r.mode === 'formal' || r.legacyImages || r.all || r.embed !== false))
        return false;
      if (k === 'uiCopyLinks' && ['entryId', 'revisionId', 'usageId'].some((key) => r[key])) return false;
      const refs = U.referenceGraph({ [k]: [r] }).forward.get(token(k, r.id));
      return [...(refs || [])].every((key) => {
        const [kind, id] = JSON.parse(key);
        return allowed(kind, id);
      });
    }
    for (const k of X.allowed.ui) {
      const kept = [];
      for (const row of d[k]) {
        const key = token(k, row.id),
          prev = graph.rows.get(key)?.r;
        const title = X.labels[k] + ' · ' + X.name(prev || row);
        if (!prev) {
          if (canAdd(k, row)) {
            kept.push(row);
            created.add(key);
          } else deny(title, '不在可新增范围，或引用了未选内容');
          continue;
        }
        const base = t.base[key];
        const edits = U.differences(k, row.id, prev, row, base, true);
        if (!edits.length) continue;
        if (k === 'uiLayouts' && lockedLayout(s, prev)) {
          deny(title, '图层已锁定');
          continue;
        }
        if (k === 'uiLayouts' && (edits.some((v) => v.path[0] !== 'values') || !allowedLayout(t, prev, s))) {
          deny(title, '不能改动布局归属或其他场景');
          continue;
        }
        const usages = shared.has(k) && !t.shared ? otherUsers(t, graph, k, row.id) : [];
        if (usages.length) {
          deny(title, '同时影响' + usages.join('、'));
          continue;
        }
        const accepted = edits.filter((edit) => {
          const { path, caption } = edit;
          if (k === 'uiDeliveries' && ['mode', 'embed', 'legacyImages', 'all'].includes(path[0]))
            return deny(caption, '交付状态、工作区范围和文件许可需由策划确认');
          if (k === 'plans') {
            if (path[0] !== 'nodes') return deny(caption, '操作绑定和控制方案只读');
            const node = U.find(prev.nodes, path[1]);
            if (t.game) return deny(caption, '共用图层同时影响探索等其他场景');
            if (
              !node ||
              path.length !== 3 ||
              !t.plans.includes(row.id) ||
              (node.hud && !(t.hudOwners || []).includes(row.id)) ||
              (!node.hud && !t.shared)
            )
              return deny(caption, '共享控件或配套方案未授权');
            if (node.locked) return deny(caption, '图层已锁定');
            if (
              !node.hud &&
              (!U.properties.includes(path[2]) || ['displayId', 'interaction'].includes(path[2]))
            )
              return deny(caption, '触屏控件仅可调整外观和热区');
          } else if (!writable.has(key) || !t.base[key]) return deny(caption, '范围外或只读');
          if (path[0] === 'nodes') {
            if (path.length === 2 && !t.create.includes(k) && edit.before === undefined)
              return deny(caption, '未允许新增图层');
            if (path.length === 2 && !t.remove && edit.after === undefined)
              return deny(caption, '未允许移除图层');
            if (limited(k, row.id, path[1])) return deny(caption, '图层未选中');
            if (U.find(prev.nodes, path[1])?.locked) return deny(caption, '图层已锁定');
          } else if (t.nodeIds.length && k !== 'uiLayouts') return deny(caption, '仅限选中图层');
          if (
            ['hud', 'pageId', 'sourceId', 'recommendedId', 'flowId', 'locked', 'created'].includes(
              path.at(-1)
            )
          )
            return deny(caption, '不能改动归属或锁定');
          const patch = U.applyFields(k, prev, row, [edit]);
          const changed = U.referenceGraph({ [k]: [{ id: row.id, ...patch }] }).forward.get(key);
          for (const ref of changed || [])
            if (!readable.has(ref) && !newKeys.has(ref) && !graph.forward.get(key)?.has(ref))
              return deny(caption, '不能引用任务外的对象');
          if (!t.categories.includes(edit.category))
            return deny(caption, '未授权修改' + U.categories[edit.category]);
          return true;
        });
        if (accepted.length) kept.push({ id: row.id, ...U.applyFields(k, prev, row, accepted) });
      }
      d[k] = kept;
      if (!d.delete?.[k]) continue;
      d.delete[k] = d.delete[k].filter((id) => {
        const key = token(k, id),
          row = graph.rows.get(key)?.r;
        const reason = X.labels[k] + ' · ' + (row ? X.name(row) : id);
        if (
          !t.remove ||
          !row ||
          !writable.has(key) ||
          (t.nodeIds.length && k !== 'uiLayouts') ||
          (k === 'uiLayouts' && (!allowedLayout(t, row, s) || lockedLayout(s, row)))
        )
          return deny(reason, '不在可删除范围');
        if (otherUsers(t, graph, k, id).length) return deny(reason, '范围外仍在使用');
        return true;
      });
    }
    return { denied, created, writable };
  }
  function verifyTask(state, ctx, report) {
    const X = window.WorkspaceIO,
      t = ctx.opt.uiTask;
    ctx.denied = report.denied;
    for (const change of ctx.changes) {
      if (change.action === '复用') continue;
      const k = change.k;
      if (change.action === '新增') {
        X.check(
          [...report.created].some((v) => {
            const [type, id] = JSON.parse(v);
            return type === k && ctx.m.resolve(k, id) === change.id;
          }),
          '任务外的间接新增 · ' + change.title
        );
      } else
        X.check(
          report.writable.has(token(k, change.id)) || (k === 'plans' && t.plans.includes(change.id)),
          '任务外的间接改动 · ' + change.title
        );
    }
  }
  Object.assign(U, { layerTarget, taskKinds, additions, makeTask, otherUsers, restrictTask, verifyTask });
})();

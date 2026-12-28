'use strict';
(() => {
  const index = rows => new Map(rows.map(r => [r.id, r]));
  // A location carries only identity. Recompute paths, owners and visible names from live data.
  K.address = ({ area, kind, id, owner }) => owner ? { area, kind, id, owner } : { area, kind, id };
  K.addressKey = t => JSON.stringify([t.area, t.kind, t.owner || '', t.id]);
  // Search and the capsule library must open the particular field or mapping override that uses the capsule.
  K.referenceTarget = (t, id) => {
    const place = t.byCapsule?.get(id);
    return place ? { ...t, ...place, referenceId: id } : t;
  };
  K.eachTarget = function* (s, only) {
    const items = index(s.items);
    const title = id => items.get(id)?.title;
    const path = (...parts) => parts.filter(Boolean).join(' / ');
    function target(area, kind, row, label, name, path, refs = [], extra = {}) {
      return {
        area, kind, row, label, id: row.id, name: name || label, path,
        refs: refs.length ? [...new Set(refs.filter(id => items.has(id)))] : [], ...extra
      };
    }
    if ((!only || only === 'writing') && s.writing) {
      const w = s.writing, idx = window.GW.index(w);
      const name = e => e.title || '未命名条目';
      const variables = window.GW.variableUses(w);
      for (const e of w.entries) if (!e.deleted) {
        const where = path(e.folder, e.category);
        const byCapsule = new Map();
        for (const use of variables.get(e.id) || []) {
          const previous = byCapsule.get(use.id)?.path || path(where, ...(use.places || []));
          byCapsule.set(use.id, { path: path(previous, use.label) });
        }
        yield target('writing', 'entries', e, '文案条目', name(e), where, [...e.refs, ...byCapsule.keys()], { byCapsule });
      }
      for (const u of w.usages) if (!u.archived) {
        const e = idx.entries.get(u.entryId);
        yield target('writing', 'usages', u, '使用位置', u.name, path(e && name(e), u.condition), [u.owner, ...(e?.refs || [])]);
      }
      for (const r of w.revisions) {
        const e = idx.entries.get(r.entryId);
        if (!e.deleted) yield target('writing', 'revisions', r, '文案版本', name(e) + ' · V' + r.number,
          path(r.lang, window.GW.sources[r.source]), e.refs, { owner: e.id,
            includeBody: idx.status(r) === 'pending' || idx.official.get(window.GW.track(r)) === r });
      }
    }
    if (!only || only === 'graph') {
      const groups = index(s.groups), instances = index(s.instances), types = index(s.relationTypes);
      const systems = new Map(), counts = new Map();
      for (const r of s.systems) {
        yield target('graph', 'systems', r, '系统', r.name, '关系画布');
        for (const id of r.nodeIds) systems.set(id, r.name);
      }
      for (const r of s.items)
        yield target('graph', 'items', r, '胶囊', r.title, path('胶囊库', groups.get(r.groupId)?.name || '未分组'),
          r.attrs?.filter(a => a.type === 'capsule').map(a => a.value));
      for (const r of s.instances) {
        const number = (counts.get(r.capsuleId) || 0) + 1;
        counts.set(r.capsuleId, number);
        yield target('graph', 'instances', r, '画布实例', r.roleTag || r.name || title(r.capsuleId),
          path(systems.get(r.id), `画布实例 ${number}`), [r.capsuleId]);
      }
      const endpoint = id => title(instances.get(id)?.capsuleId);
      for (const r of s.edges)
        yield target('graph', 'edges', r, '关系', r.label || types.get(r.relationTypeId)?.name,
          path(endpoint(r.from), endpoint(r.to)));
    }
    if (!only || only === 'cycle') {
      const d = s.cycle, phases = index(d.phases), owners = new Map();
      for (const l of d.loops) {
        yield target('cycle', 'loops', l, '环路', l.name, '核心循环', [], { loop: l.id });
        for (const key of [...l.phases, ...l.flows]) if (!owners.has(key)) owners.set(key, l);
      }
      for (const r of d.phases)
        yield target('cycle', 'phases', r, '阶段', r.name, owners.get(r.id)?.name || '全部阶段', r.capsules,
          { loop: owners.get(r.id)?.id });
      for (const r of d.flows)
        yield target('cycle', 'flows', r, '流转', r.label || `${phases.get(r.from)?.name} → ${phases.get(r.to)?.name}`,
          owners.get(r.id)?.name || '核心循环', r.media, { loop: owners.get(r.id)?.id });
    }
    if (!only || only === 'level') {
      const d = s.levelDesign, levels = index(d.levels), floors = index(d.floors);
      const layers = index(d.layers), objects = index(d.objects);
      const labels = { levels: '关卡', floors: '空间层', layers: '图层', bookmarks: '关卡空间书签' };
      for (const k of LD.collections) {
        const spec = LD.records[k];
        if (spec?.history || !['levels','floors','layers','objects','bookmarks'].includes(k) && !spec) continue;
        for (const r of d[k] || []) {
          const object = k === 'objects' ? r : objects.get(r.objectId || r.areaId || r.doorId);
          const floor = k === 'floors' ? r : floors.get(r.floorId || object?.floorId);
          const level = k === 'levels' ? r : levels.get(r.levelId || floor?.levelId);
          const label = k === 'objects' ? LD.kinds[r.kind] : labels[k] || spec.label;
          const refs = r.capsuleId ? [r.capsuleId] : [];
          if (k === 'objects' && r.attrs) {
            for (const attr of items.get(r.capsuleId)?.attrs || []) {
              if (attr.type === 'capsule' && Object.hasOwn(r.attrs, attr.key)) refs.push(r.attrs[attr.key]);
            }
          }
          if (spec) LD.references(k, r, (type, id) => { if (type === 'items') refs.push(id); });
          const location = path(level?.name, floor?.name, layers.get(r.layerId)?.name);
          yield target('level', k, r, label, r.name || title(r.capsuleId) || r.text,
            location || '关卡设计', refs, {
              levelId: level?.id, floorId: floor?.id, objectId: object?.id, bookmark: k === 'bookmarks'
            });
        }
      }
    }
    if (!only || only === 'behavior') {
      const d = s.behavior, owners = SB.owners(d), plans = index(d.behaviorPlans);
      const machines = index(d.machines), states = index(d.states), inputs = SB.byId(d.behaviorInputs);
      for (const k of SB.collections) {
        if (!SB.references[k] || /History|Versions|Tasks|Reviews|Snapshots/.test(k)) continue;
        for (const r of d[k]) {
          const plan = plans.get(owners.plan(k, r));
          const machine = machines.get(owners.chart(k, r) || plan?.mainId);
          const bookmark = k === 'behaviorMarks' && r.kind === 'bookmark';
          const refs = [r.capsuleId, r.targetCapsuleId];
          if (k === 'behaviorInputs' && r.kind === 'capsule') refs.push(r.value);
          if (k === 'behaviorOverrides') refs.push(...SB.overrideCapsules(r, inputs).map(a => a.value));
          const edge = k === 'transitions' && `${states.get(r.from)?.name} → ${states.get(r.to)?.name}`;
          yield target('behavior', k, r, bookmark ? '行为画布书签' : SB.labels[k],
            r.name || r.label || edge || title(r.capsuleId) || r.text, path(plan?.name, machine?.name) || '状态与行为',
            refs, { planId: plan?.id, machineId: machine?.id, bookmark });
        }
      }
    }
    if (!only || only === 'progression') {
      const a = PG.index(s);
      for (const k of PG.collections) {
        if (/History|Versions|Tasks|Reviews|Snapshots|Records/.test(k)) continue;
        for (const r of a.d[k]) {
          const node = a.owner(k, r), graph = a.growthGraphs.get(r.graphId || node?.graphId);
          const ref = PG.target(k, r), refs = [r.capsuleId];
          if (ref?.[1] === 'items') refs.push(r[ref[0]]);
          yield target('progression', k, r, PG.labels[k], r.name || title(r.capsuleId) || r.label,
            path(graph?.name, node?.name) || '成长与解锁', refs, {
              graphId: k === 'growthGraphs' ? r.id : graph?.id, itemId: node?.id, bookmark: k === 'growthBookmarks'
            });
        }
      }
    }
    if (!only || only === 'economy') {
      const m = EC.byId(s);
      for (const k of EC.collections) {
        if (/History|Versions|Tasks|Reviews|Snapshots|Records|Proposals|Requests/.test(k)) continue;
        for (const r of s.economy[k] || []) {
          const refs = EC.refs(k, r, s.economy).filter(([kind]) => kind === 'items').map(a => a[1]);
          const modelId = k === 'ecModels' ? r.id : r.modelId;
          const caption = EC.display(m, k, r);
          yield target('economy', k, r, EC.labels[k], caption === r.id ? null : caption,
            path(m.ecModels.get(modelId)?.name, EC.labels[k]), refs, { modelId });
        }
      }
    }
    if (!only || only === 'mapping' || only === 'ui') {
      const plans = s.controls?.plans || [], design = s.uiDesign;
      if (only !== 'ui') for (const plan of plans) {
        yield target('mapping', 'plans', plan, '操作方案', plan.name, '操作映射', [], { plan: plan.id });
        for (const scene of plan.scenes)
          yield target('mapping', 'scenes', scene, '操作场景', scene.name, plan.name, [], { owner: plan.id, plan: plan.id });
        for (const b of plan.bindings) {
          const byCapsule = new Map();
          let base;
          for (const [scope, v] of [['', b.base], ...Object.entries(b.changes || {})]) {
            if (!v) continue;
            const [sceneId, modelId] = scope.split('|');
            const scene = sceneId || b.scene || '', model = modelId || b.model || '';
            const settings = { plan: plan.id, scene, model: model || 'Xbox' };
            const c = { scheme: plan, state: s, controls: s.controls, settings, scene };
            if (b.platform === 'touch') c.layout = window.UID.layoutContext(c);
            const name = K.position(c, { ...v, platform: b.platform });
            const place = { name, scene, model, key: v.keys[0], refs: v.targets };
            base ??= place;
            const where = path(plan.name, window.UID.sceneName(plan, scene), model, K.platforms[b.platform],
              v.targets.map(title).join('＋'));
            for (const id of [...v.targets, ...(v.refs || [])]) {
              const condition = v.refs?.includes(id);
              if (!byCapsule.has(id) || condition)
                byCapsule.set(id, { ...place, path: path(where, condition && '条件') });
            }
          }
          yield target('mapping', 'bindings', b, '操作绑定', base.name, plan.name, [...byCapsule.keys()],
            { owner: plan.id, plan: plan.id, device: b.platform, key: base.key, scene: base.scene, model: base.model, byCapsule });
        }
        for (const node of plan.nodes || []) if (!node.hud)
          yield target('mapping', 'controls', node, '触屏控件', node.label || node.type, plan.name,
            [node.capsuleId], { owner: plan.id, plan: plan.id, device: 'touch', key: node.id });
      }
      if (only !== 'mapping') {
        const source = index(plans);
        const displays = index(design.uiDisplays || []);
        const copyLinks = index(design.uiCopyLinks || []);
        const layouts = new Map();
        for (const r of design.uiLayouts) if (r.values.displayId || r.values.copyId) {
          const key = window.UID.ownerKey(r);
          if (!layouts.has(key)) layouts.set(key, []);
          layouts.get(key).push(r);
        }
        const nodeAtView = (settings, key) => {
          const U = window.UID, c = U.context(s, settings);
          return U.nodes(c).find(n => U.viewId(c, n) === key);
        };
        function element(kind, node, label, where, extra) {
          const refs = kind === 'control' ? [] : [node.capsuleId, ...(node.slots || []).map(a => a.capsuleId || a)];
          const byCapsule = new Map();
          const add = (id, field, layout) => {
            if (!id) return;
            const previous = byCapsule.get(id);
            const prefix = layout && window.UID.range[layout.scope];
            byCapsule.set(id, {
              path: path(previous?.path || where, prefix, field),
              layout: previous ? previous.layout : layout
            });
          };
          function fields(values, layout) {
            for (const [key, r] of Object.entries(displays.get(values.displayId)?.sources || {}))
              add(r.capsuleId, path(window.UID.channels[key], r.key), layout);
            for (const v of copyLinks.get(values.copyId)?.variables || []) add(v.capsuleId, '变量「' + v.key + '」', layout);
          }
          fields(node);
          const key = window.UID.ownerKey({kind, nodeId: node.id, pageId: extra.page, uiId: extra.sheet, planId: extra.plan});
          for (const r of layouts.get(key) || []) fields(r.values, r);
          return target('ui', kind, node, label, node.label || node.type, where, [...refs, ...byCapsule.keys()], { ...extra, byCapsule });
        }
        for (const sheet of design.uiPlans) {
          const plan = sheet.recommendedId || sheet.sourceId;
          yield target('ui', 'uiPlans', sheet, '界面方案', sheet.name, '界面设计', [], { sheet: sheet.id, plan, nodeAtView });
          const owner = source.get(sheet.sourceId) || sheet;
          for (const node of owner.nodes || []) if (node.hud)
            yield element('hud', node, '界面元素', sheet.name, { owner: sheet.id, sheet: sheet.id, plan });
        }
        for (const plan of plans) {
          const sheet = design.uiPlans.find(r => r.sourceId === plan.id || r.recommendedId === plan.id);
          if (!sheet) continue;
          for (const node of plan.nodes || []) if (!node.hud)
            yield element('control', node, '界面控件', path(sheet.name, plan.name), { owner: plan.id, sheet: sheet.id, plan: plan.id });
        }
        for (const page of design.uiPages || []) {
          const byCapsule = new Map();
          for (const item of page.allow || []) byCapsule.set(item.capsuleId, { path: '底层操作' });
          for (const item of page.navigation || []) byCapsule.set(item.capsuleId, { path: '页面导航' });
          yield target('ui','uiPages',page,'游戏页面',page.name,'界面设计',[...byCapsule.keys()],{page:page.id, byCapsule});
          for (const node of page.nodes)
            yield element('page', node, '页面元素', page.name, { owner: page.id, page: page.id });
        }
        const flows = index(design.uiFlows);
        for (const r of design.uiRoutes) if (r.capsuleId)
          yield target('ui','uiRoutes',r,'页面响应',r.name,flows.get(r.flowId)?.name || '界面流程',[r.capsuleId]);
        for (const r of design.uiLessons) {
          const byCapsule = new Map();
          for (const step of r.steps) if (step.capsuleId) byCapsule.set(step.capsuleId, { path: step.name });
          if (byCapsule.size)
            yield target('ui','uiLessons',r,'分步教学',r.name,flows.get(r.flowId)?.name || '界面流程',[...byCapsule.keys()],{byCapsule});
        }
        for (const r of design.uiFeedback) if (r.capsuleId)
          yield target('ui','uiFeedback',r,'反馈编排',r.name,'界面设计',[r.capsuleId]);
        for (const r of design.gameScenes)
          yield target('ui', 'gameScenes', r, '游戏场景', r.name, '界面设计', [], { game: r.id });
        for (const r of design.uiDevices)
          yield target('ui', 'uiDevices', r, '预览设备', r.name, '界面设计', [], { device: r.id });
      }
    }
  };
})();

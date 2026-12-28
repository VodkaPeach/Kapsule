(function () {
  'use strict';

  const STORAGE_KEY = 'capsuleBoard.v2';
  const GRID_SIZE = 20;
  const MAX_HISTORY = 60;
  const { DEFAULT_GROUPS, DEFAULT_RELATION_TYPES, parseBatchCapsuleLines } = window.BoardDefaults;

  const COLOR_CYCLE = [
    '#2563eb', '#0f766e', '#b45309', '#6d28d9', '#dc2626',
    '#0891b2', '#be185d', '#4f46e5', '#15803d', '#ea580c',
    '#0284c7', '#475569'
  ];

  const DASH_MAP = {
    solid: '',
    dashed: '7 5',
    dotted: '2.5 4.5'
  };

  // ==================== Utilities ====================
  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function uid(prefix) {
    return prefix + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7);
  }

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function clamp(val, min, max) {
    return Math.max(min, Math.min(max, val));
  }

  function snapVal(val, enabled) {
    return enabled ? Math.round(val / GRID_SIZE) * GRID_SIZE : Math.round(val);
  }

  function hexToRgba(hex, alpha) {
    const clean = String(hex || '#2563eb').replace('#', '');
    if (clean.length !== 6) return 'rgba(37, 99, 235, ' + alpha + ')';
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return 'rgba(' + r + ', ' + g + ', ' + b + ', ' + alpha + ')';
  }

  function downloadFile(filename, content, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  // ==================== State ====================
  function createInitialState() {
    return {
      version: window.KapsuleProjects.version,
      progression: window.PG.empty(),
      economy: window.EC.empty(),
      behavior: window.SB.empty(),
      uiDesign: window.UID.empty(),
      writing: window.GW.empty(),
      levelDesign: window.LD.empty(),
      cycle: window.KapsuleProjects.emptyCycle(),
      meta: {
        title: '未命名工程',
        updatedAt: new Date().toISOString()
      },
      groups: clone(DEFAULT_GROUPS),
      relationTypes: clone(DEFAULT_RELATION_TYPES),
      items: [],
      instances: [],
      edges: [],
      systems: [],
      viewport: { x: 80, y: 80, zoom: 1 }
    };
  }

  const { normalize: normalizeState, parseTags } = window.KapsuleProjects;

  function groupName(group) {
    return group.name + (group.fixedRole ? ' · 固定' : '');
  }

  function matchesSearch(item, query) {
    if (!query) return true;
    const haystack = [item.title, getGroup(item.groupId)?.name, item.summary, item.notes,
      ...item.tags, ...item.attrs.flatMap(a => [a.key, a.value])].join(' ').toLowerCase();
    return query.toLowerCase().trim().split(/\s+/).every(term =>
      term.startsWith('#') ? item.tags.some(tag => tag.toLowerCase() === term.slice(1)) : haystack.includes(term)
    );
  }

  let state = createInitialState();
  const history = { past: [], future: [] };
  let historyPaused = false;
  const historyBlocked = () => historyPaused && !K.isPaired?.('level');

  const ui = createUi();
  function createUi() {
    return {
      mode: 'select', // 'select' | 'connect'
      snapToGrid: true,
      activeRelationTypeId: state.relationTypes[0] ? state.relationTypes[0].id : '',
      selectedNodeIds: new Set(),
      selectedEdgeId: null,
      selectedSystemId: null,
      activeTab: 'props', // 'props' | 'groups' | 'relations' | 'systems'
      collapsed: new Set(),
      locations: new Map(),
      dragPositions: new Map(),
      poolGroupFilter: 'all',
      poolSearch: '',
      canvasGroupFilter: null,
      canvasRelationFilter: null,
      connectSourceId: null,
      spacePressed: false,
      clipboard: null,
      violationEdgeIds: new Set(),
      violationNodeIds: new Set(),
      violationExpandIds: null,
      suppressNextContextMenu: false
    };
  }

  // DOM References
  const dom = {
    titleInput: document.getElementById('board-title-input'),
    saveIndicator: document.getElementById('save-indicator'),
    btnTogglePool: document.getElementById('btn-toggle-pool'),
    btnToggleInspector: document.getElementById('btn-toggle-inspector'),
    poolSidebar: document.getElementById('pool-sidebar'),
    inspectorSidebar: document.getElementById('inspector-sidebar'),
    modeSelect: document.getElementById('mode-select'),
    modeConnect: document.getElementById('mode-connect'),
    activeRelSelect: document.getElementById('active-relation-select'),
    activeRelSwatch: document.getElementById('active-rel-swatch'),
    btnUndo: document.getElementById('btn-undo'),
    btnRedo: document.getElementById('btn-redo'),
    btnSnapGrid: document.getElementById('btn-snap-grid'),
    btnAutoLayout: document.getElementById('btn-auto-layout'),
    btnInstallPwa: document.getElementById('btn-install-pwa'),
    btnIoMenu: document.getElementById('btn-io-menu'),
    ioMenu: document.getElementById('io-menu'),

    poolCountBadge: document.getElementById('pool-count-badge'),
    btnNewCapsule: document.getElementById('btn-new-capsule'),
    poolSearch: document.getElementById('pool-search'),
    poolGroupFilter: document.getElementById('pool-group-filter'),
    poolList: document.getElementById('pool-list'),

    canvasStage: document.getElementById('canvas-stage'),
    canvasViewport: document.getElementById('canvas-viewport'),
    systemsWorld: document.getElementById('systems-world'),
    systemsLayer: document.getElementById('systems-layer'),
    edgesSvg: document.getElementById('edges-svg'),
    svgDefs: document.getElementById('svg-defs'),
    edgesWorldG: document.getElementById('edges-world-g'),
    edgesGroup: document.getElementById('edges-group'),
    draftEdge: document.getElementById('draft-edge'),
    nodesWorld: document.getElementById('nodes-world'),
    nodesLayer: document.getElementById('nodes-layer'),
    marqueeBox: document.getElementById('marquee-box'),
    canvasEmpty: document.getElementById('canvas-empty'),
    btnEmptyNew: document.getElementById('btn-empty-new'),
    btnEmptyBatch: document.getElementById('btn-empty-batch'),
    connectBanner: document.getElementById('connect-banner'),
    connectBannerText: document.getElementById('connect-banner-text'),
    btnCancelConnect: document.getElementById('btn-cancel-connect'),
    closureBanner: document.getElementById('closure-banner'),
    closureBannerTitle: document.getElementById('closure-banner-title'),
    closureBannerDesc: document.getElementById('closure-banner-desc'),
    btnClosureExpand: document.getElementById('btn-closure-expand'),

    selectionBar: document.getElementById('selection-bar'),
    selectionBarCount: document.getElementById('selection-bar-count'),
    btnSelDefineSystem: document.getElementById('btn-sel-define-system'),
    btnSelDuplicate: document.getElementById('btn-sel-duplicate'),
    btnSelReturn: document.getElementById('btn-sel-return'),
    groupLegendFilters: document.getElementById('group-legend-filters'),
    relationLegendFilters: document.getElementById('relation-legend-filters'),

    btnZoomOut: document.getElementById('btn-zoom-out'),
    btnZoomReset: document.getElementById('btn-zoom-reset'),
    btnZoomIn: document.getElementById('btn-zoom-in'),
    btnFitView: document.getElementById('btn-fit-view'),
    canvasStats: document.getElementById('canvas-stats'),

    groupsCountTag: document.getElementById('groups-count-tag'),
    relsCountTag: document.getElementById('rels-count-tag'),
    systemsCountTag: document.getElementById('systems-count-tag'),
    paneProps: document.getElementById('pane-props'),
    paneGroups: document.getElementById('pane-groups'),
    paneRelations: document.getElementById('pane-relations'),
    paneSystems: document.getElementById('pane-systems'),

    batchModal: document.getElementById('batch-modal'),
    batchGroupSelect: document.getElementById('batch-group-select'),
    batchTextarea: document.getElementById('batch-textarea'),
    btnCloseBatch: document.getElementById('btn-close-batch'),
    btnCancelBatch: document.getElementById('btn-cancel-batch'),
    btnConfirmBatch: document.getElementById('btn-confirm-batch'),

    dragGhost: document.getElementById('drag-ghost'),
    contextMenu: document.getElementById('context-menu'),
    toast: document.getElementById('toast'),
    fileInputJson: document.getElementById('file-input-json')
  };

  // ==================== Lookup Helpers ====================
  // Library IDs and instance IDs are disjoint. Only instances are graph endpoints.
  const getInstance = id => state.instances.find(n => n.id === id);
  const ownerId = id => getInstance(id)?.capsuleId ?? id;
  const ownerIds = ids => [...new Set(Array.from(ids, ownerId))];
  const capsule = id => state.items.find(it => it.id === id);
  const instancesOf = id => state.instances.filter(n => n.capsuleId === id);

  // Read model for the canvas. Edits go to the capsule or the instance explicitly.
  function getItem(id) {
    const n = getInstance(id);
    return n ? { ...capsule(n.capsuleId), ...n, placed: true } : capsule(id);
  }

  function canvasItems() {
    const byId = new Map(state.items.map(it => [it.id, it]));
    return state.instances.map(n => ({ ...byId.get(n.capsuleId), ...n, placed: true }));
  }

  function addInstance(capsuleId, x, y) {
    const id = uid('inst');
    state.instances.push({ id, capsuleId, x: snapVal(x, ui.snapToGrid), y: snapVal(y, ui.snapToGrid) });
    return id;
  }

  function changeGroup(selection, groupId) {
    const ids = ownerIds(selection).filter(id => capsule(id)?.groupId !== groupId);
    if (!ids.length || !K.beforeChange(state, ids, groupId, pushHistory)) return;
    for (const id of ids) capsule(id).groupId = groupId;
    ui.collapsed.delete(groupId || '');
    persistState();
    renderAll();
    showToast('已更新 ' + ids.length + ' 枚胶囊的分组');
  }

  function getEdge(id) {
    return state.edges.find(function (e) { return e.id === id; }) || null;
  }

  function getGroup(id) {
    return state.groups.find(function (g) { return g.id === id; }) || null;
  }

  function getGroupIndex(id) {
    return state.groups.findIndex(function (g) { return g.id === id; });
  }

  function getRelationType(id) {
    return state.relationTypes.find(function (r) { return r.id === id; }) || state.relationTypes[0] || null;
  }

  function getSystem(id) {
    return state.systems.find(function (s) { return s.id === id; }) || null;
  }

  function getSystemOfNode(nodeId) {
    return state.systems.find(function (s) { return s.nodeIds.indexOf(nodeId) >= 0; }) || null;
  }

  function getEffectiveDirection(edge, relType) {
    return edge.direction || (relType ? relType.direction : 'forward');
  }

  function directionLabel(dir) {
    if (dir === 'forward') return '单向箭头';
    if (dir === 'backward') return '反向箭头';
    if (dir === 'both') return '双向箭头';
    return '无箭头';
  }

  // ==================== System Closure Engine ====================
  /**
   * Keep every system's nodeIds and edgeIds synchronized with current items/edges.
   * System = set of placed capsules + sum of all edges strictly between them.
   */
  function syncSystemsIntegrity() {
    const placedIds = new Set(state.instances.map(n => n.id));
    state.systems.forEach(function (sys) {
      sys.nodeIds = sys.nodeIds.filter(function (nid) { return placedIds.has(nid); });
      const nSet = new Set(sys.nodeIds);
      sys.edgeIds = state.edges
        .filter(function (e) { return nSet.has(e.from) && nSet.has(e.to); })
        .map(function (e) { return e.id; });
    });
    state.systems = state.systems.filter(function (sys) { return sys.nodeIds.length > 0; });
  }

  /**
   * Validate whether `candidateIds` satisfies the System Closure Invariant:
   * 1. At least 1 placed capsule.
   * 2. None of the capsules already belongs to another System.
   * 3. No capsule OUTSIDE `candidateIds` has ANY edge connected to a capsule INSIDE `candidateIds`.
   */
  function validateSystemClosure(candidateIds) {
    const placedSet = new Set(candidateIds.filter(getInstance));

    if (placedSet.size === 0) {
      return { ok: false, reason: 'empty', message: '请先框选至少 1 个画布实例。' };
    }

    // Check overlap with existing systems
    const overlappingSystems = [];
    const overlapSysIds = new Set();
    placedSet.forEach(function (id) {
      const sys = getSystemOfNode(id);
      if (sys && !overlapSysIds.has(sys.id)) {
        overlapSysIds.add(sys.id);
        overlappingSystems.push(sys);
      }
    });

    if (overlappingSystems.length > 0) {
      const names = overlappingSystems.map(function (s) { return '「' + s.name + '」'; }).join('、');
      return {
        ok: false,
        reason: 'overlap',
        overlappingSystems: overlappingSystems,
        message: '所选实例已属于系统 ' + names + '。请先解散对应系统后再重新划分。'
      };
    }

    const internalEdgeIds = [];
    const boundaryEdges = [];
    const externalNodeIds = new Set();

    state.edges.forEach(function (e) {
      const aIn = placedSet.has(e.from);
      const bIn = placedSet.has(e.to);
      if (aIn && bIn) {
        internalEdgeIds.push(e.id);
      } else if (aIn !== bIn) {
        boundaryEdges.push(e);
        externalNodeIds.add(aIn ? e.to : e.from);
      }
    });

    if (boundaryEdges.length > 0) {
      // Compute full connected component closure via BFS
      const closureSet = new Set(placedSet);
      const queue = Array.from(placedSet);
      while (queue.length > 0) {
        const cur = queue.shift();
        state.edges.forEach(function (e) {
          if (e.from === cur && !closureSet.has(e.to)) {
            if (getInstance(e.to)) {
              closureSet.add(e.to);
              queue.push(e.to);
            }
          } else if (e.to === cur && !closureSet.has(e.from)) {
            if (getInstance(e.from)) {
              closureSet.add(e.from);
              queue.push(e.from);
            }
          }
        });
      }

      const canAutoExpand = Array.from(closureSet).every(function (id) {
        return !getSystemOfNode(id);
      });

      const extNames = Array.from(externalNodeIds).map(function (id) {
        const it = getItem(id);
        return '「' + (it ? it.title : id) + '」';
      });

      return {
        ok: false,
        reason: 'boundary',
        boundaryEdges: boundaryEdges,
        externalNodeIds: Array.from(externalNodeIds),
        closureNodeIds: canAutoExpand ? Array.from(closureSet) : null,
        message: '选区外的实例 ' + extNames.join('、') + ' 仍与当前选区存在 ' + boundaryEdges.length + ' 条关系连线。封闭系统内的实例只能互相连线。'
      };
    }

    return {
      ok: true,
      nodeIds: Array.from(placedSet),
      edgeIds: internalEdgeIds
    };
  }

  function clearClosureViolation() {
    ui.violationEdgeIds.clear();
    ui.violationNodeIds.clear();
    ui.violationExpandIds = null;
    dom.closureBanner.hidden = true;
  }

  function defineSystemFromIds(candidateIds) {
    clearClosureViolation();
    const check = validateSystemClosure(candidateIds);
    if (!check.ok) {
      if (check.reason === 'boundary') {
        check.boundaryEdges.forEach(function (e) { ui.violationEdgeIds.add(e.id); });
        check.externalNodeIds.forEach(function (nid) { ui.violationNodeIds.add(nid); });
        ui.violationExpandIds = check.closureNodeIds;
        dom.closureBannerTitle.textContent = '无法定义系统：存在 ' + check.boundaryEdges.length + ' 条跨边界关系';
        dom.closureBannerDesc.textContent = check.message;
        dom.btnClosureExpand.hidden = !check.closureNodeIds;
        dom.closureBanner.hidden = false;
        renderCanvasNodes();
        renderCanvasEdges();
      } else {
        showToast(check.message);
      }
      return null;
    }

    pushHistory();
    const idx = state.systems.length;
    const sys = {
      id: uid('sys'),
      name: '系统 ' + (idx + 1),
      color: COLOR_CYCLE[idx % COLOR_CYCLE.length],
      notes: '',
      nodeIds: check.nodeIds,
      edgeIds: check.edgeIds
    };
    state.systems.push(sys);
    persistState();
    selectSystem(sys.id, true);
    const nameIn = document.getElementById('sys-name-input');
    if (nameIn) { nameIn.focus(); nameIn.select(); }
    showToast('已定义「' + sys.name + '」（' + sys.nodeIds.length + ' 实例，' + sys.edgeIds.length + ' 关系）');
    return sys;
  }

  function lostSystems(removed) {
    return state.systems.filter((s) => s.nodeIds.every((id) => removed.has(id))).map((s) => s.id);
  }
  function referenceImpact(systems, owners = new Set()) {
    const lines = [],
      changes = [];
    function inspect(obj, key, removed, label) {
      const lost = obj[key].filter((id) => removed.has(id));
      if (!lost.length) return;
      lines.push(
        label +
          ' · ' +
          lost.map((id) => (key === 'systems' ? getSystem(id)?.name : capsule(id)?.title)).join('、')
      );
      changes.push(() => (obj[key] = obj[key].filter((id) => !removed.has(id))));
    }
    for (const p of state.cycle.phases) {
      inspect(p, 'systems', new Set(systems), '阶段 ' + p.name);
      inspect(p, 'capsules', owners, '阶段 ' + p.name);
    }
    const name = (id) => state.cycle.phases.find((p) => p.id === id)?.name || '？';
    for (const f of state.cycle.flows)
      inspect(f, 'media', owners, '流转 ' + name(f.from) + ' → ' + name(f.to) + ' ' + f.label);
    if (owners.size) {
      const used = window.GW.usage(state, owners);
      if (used) {
        lines.push(used + ' 等将解除胶囊关联，保留文案与审核记录');
        changes.push(() => { state.writing = window.GW.detach(state, owners); });
      }
      const variables = window.GW.variableUses(state.writing);
      for (const entry of state.writing.entries) {
        if (entry.deleted) continue;
        for (const v of variables.get(entry.id) || []) if (owners.has(v.id)) {
          const where = [entry.title || '未命名文案', ...(v.places || []), v.label].join(' / ');
          lines.push('文案策划 · ' + where + ' 将失去「' + capsule(v.id).title + '」的取值，请重新关联');
        }
      }
      const references = window.UID.usage(state, owners);
      if (references.length) {
        lines.push('界面引用 · ' + references.length + ' 处将解除胶囊关联，保留布局');
        changes.push(() => references.forEach(n => { delete n.capsuleId; }));
      }
      const impact = window.LD.removal(state, owners);
      lines.push(...impact.lines);
      changes.push(impact.apply);
      const growth = window.PG.removal(state, { items: owners });
      lines.push(...growth.lines);
      changes.push(growth.apply);
      for (const id of owners) {
        const usage = window.SB.usage(state.behavior, id);
        if (usage.length) {
          const names = new Set(usage.map(u => window.SB.find(state.behavior.behaviorPlans, u.planId)?.name));
          lines.push('行为引用 · ' + capsule(id)?.title + ' · ' + usage.length + ' 处 · ' + [...names].join('、'));
        }
      }
      changes.push(() => {
        window.SB.detach(state.behavior, owners);
        window.SB.reconcile(state);
      });
    }
    return { lines, apply: () => changes.forEach((change) => change()) };
  }
  function prepareRemoval(systems, prompt = '') {
    const impact = referenceImpact(systems);
    if (
      (prompt || impact.lines.length) &&
      !confirm([prompt || '将解散系统并解除以下引用', ...impact.lines, '确认继续？'].join('\n'))
    )
      return false;
    pushHistory();
    impact.apply();
    return true;
  }

  function dissolveSystem(sysId) {
    const sys = getSystem(sysId);
    if (!sys) return;
    if (!prepareRemoval([sysId])) return;
    const name = sys.name;
    state.systems = state.systems.filter(function (s) { return s.id !== sysId; });
    if (ui.selectedSystemId === sysId) ui.selectedSystemId = null;
    persistState();
    renderAll();
    showToast('已解散系统「' + name + '」（胶囊与连线已保留）');
  }

  function duplicateSystem(sysId) {
    const sys = getSystem(sysId);
    if (!sys) return;
    pushHistory();
    const { nodeIds: newNodeIds, edgeIds: newEdgeIds } = copyGraph(selectionData(sys.nodeIds), 60, 60);
    const sysCopy = {
      id: uid('sys'),
      name: sys.name + ' (副本)',
      color: sys.color,
      notes: sys.notes,
      nodeIds: newNodeIds,
      edgeIds: newEdgeIds
    };
    state.systems.push(sysCopy);
    persistState();
    selectSystem(sysCopy.id, true);
    showToast('已复制整个系统「' + sys.name + '」');
  }

  // ==================== History & Persistence ====================
  let toastTimer = null;
  let store;
  let current;
  let currentFileHandle = null;
  let revision = 0;
  let committed = 0;
  let writing;
  let saveTimer;
  const dialog = document.querySelector('#projects');
  const projectSearch = document.querySelector('#project-search');
  const projectList = document.querySelector('#project-list');
  const projectStatus = document.querySelector('#project-status');
  let records = [];

  function newRecord(data) {
    return { id: uid('project'), revision: 0, lastOpenedAt: Date.now(), data };
  }

  function readLegacy() {
    const legacy = localStorage.getItem(STORAGE_KEY);
    return newRecord(legacy === null ? createInitialState() : normalizeState(JSON.parse(legacy)));
  }

  function report(message, failed = false, detail = '') {
    dom.saveIndicator.textContent = message;
    dom.saveIndicator.classList.toggle('save-error', failed);
    saves.report(detail);
  }

  function saveFailure(error) {
    const message = error.name === 'QuotaExceededError' ? '空间不足' : '本地保存失败';
    report(message + '，请另存', true, error.message);
    showToast(message + ' · ' + error.message + '。请另存 JSON');
  }

  function restoreProject(record, handle = null) {
    if (current) {
      workspace.remember();
      drafts.flush();
    }
    current = record;
    drafts.open(record.id);
    state = record.data;
    revision = committed = 0;
    history.past = [];
    history.future = [];
    currentFileHandle = handle;
    archive.reset();
    Object.assign(ui, createUi());
    document.getElementById('perspective').checked=false;
    document.querySelector('#copy-bindings').checked = false;
    clearClosureViolation();
    dom.toast.hidden = true;
    dom.poolSearch.value = '';
    syncInspectorTabsVisual();
    workspace.reset();
    renderAll();
    applyViewportTransform();
    report('已自动保存');
  }

  async function bootstrap() {
    let initial;
    try {
      store = await window.KapsuleProjects.openStore(() => (initial = readLegacy()));
      const saved = store.current;
      const data = normalizeState(saved.data);
      restoreProject({ ...saved, data });
    } catch (error) {
      // Do not overwrite an unreadable project or the legacy source.
      store = null;
      if (!initial) {
        try { initial = readLegacy(); } catch (_) { /* start an unsaved session */ }
      }
      restoreProject(initial || newRecord(createInitialState()));
      saveFailure(error);
    } finally {
      document.querySelector('#app').inert = false;
    }
  }

  function persistState() {
    syncSystemsIntegrity();
    state.meta.updatedAt = new Date().toISOString();
    revision++;
    if (!store) return report('临时会话，请另存', true);
    report('保存中…');
    clearTimeout(saveTimer);
    saveTimer = setTimeout(flush, 120);
  }

  function flush() {
    clearTimeout(saveTimer);
    if (writing) return writing;
    if (!store) return Promise.resolve(false);
    if (revision === committed) return Promise.resolve(true);
    writing = (async () => {
      try {
        while (revision !== committed) {
          const saving = revision;
          const result = await store.commit({ ...current, data: clone(state) });
          current.revision = result.revision;
          current.savedAt = result.savedAt;
          committed = saving;
        }
        report('已自动保存');
        return true;
      } catch (error) {
        saveFailure(error);
        return false;
      } finally {
        writing = null;
      }
    })();
    return writing;
  }

  window.addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
  window.addEventListener('beforeunload', e => {
    if (revision !== committed || K.taskJournal.saving) { flush(); e.preventDefault(); e.returnValue = ''; }
  });

  // Serialize switches with writes. No delayed edit can land on the new project.
  async function projectCommand(work) {
    const app = document.querySelector('#app');
    if (app.inert) return;
    app.inert = true;
    dialog.inert = true;
    projectStatus.textContent = '';
    try {
      if (!await flush()) throw new Error('本地保存不可用，请先另存 JSON 并检查存储空间');
      await work();
    } catch (error) {
      projectStatus.textContent = error.message;
      showToast(error.message);
    } finally {
      app.inert = false;
      dialog.inert = false;
    }
  }

  async function refreshProjects() {
    records = await store.list();
    records.sort((a, b) => b.lastOpenedAt - a.lastOpenedAt);
    drawProjects();
  }

  function drawProjects() {
    const term = projectSearch.value.trim().toLowerCase();
    projectList.innerHTML = records.filter(r => r.data.meta.title.toLowerCase().includes(term)).map(record => {
      const active = record.id === current.id;
      const { meta, items } = record.data;
      return '<div class="project-row" data-project="' + escapeHtml(record.id) + '">' +
        '<button class="project-open" data-command="open"><strong>' + escapeHtml(meta.title) +
        (active ? ' · 当前' : '') + '</strong><small>' + items.length + ' 个胶囊 · ' +
        '修改于 ' + new Date(meta.updatedAt).toLocaleString('zh-CN') + '</small></button>' +
        '<button class="text-btn" data-command="rename">改名</button>' +
        '<button class="text-btn" data-command="copy">复制</button>' +
        '<button class="text-btn danger" data-command="delete">删除</button></div>';
    }).join('') || '<p class="section-note">没有匹配的工程</p>';
  }

  async function addProject(data, handle) {
    const saved = await store.commit(newRecord(data), { activate: true });
    restoreProject(saved, handle);
    dialog.close();
  }

  function setupProjects() {
    document.querySelector('#btn-projects').onclick = () => {
      projectSearch.value = '';
      projectList.replaceChildren();
      dialog.showModal();
      projectCommand(refreshProjects);
    };
    projectSearch.oninput = drawProjects;
    document.querySelector('#new-project').onclick = () => {
      const name = prompt('工程名称', '未命名工程')?.trim();
      if (!name) return;
      const data = createInitialState();
      data.meta.title = name;
      projectCommand(() => addProject(data));
    };
    projectList.onclick = e => {
      const button = e.target.closest('[data-command]');
      if (!button) return;
      const record = records.find(r => r.id === button.closest('[data-project]').dataset.project);
      const active = record.id === current.id;
      const title = record.data.meta.title;
      projectCommand(async () => {
        if (active && record.revision !== current.revision) {
          throw new Error('工程已在其他窗口更改，请另存后刷新');
        }
        switch (button.dataset.command) {
          case 'open': {
            if (!active) {
              const data = normalizeState(record.data);
              record.lastOpenedAt = Date.now();
              await store.activate(record);
              restoreProject({ ...record, data });
            }
            dialog.close();
            break;
          }
          case 'copy': {
            const copy = normalizeState(record.data);
            copy.meta.title += ' · 副本';
            if (copy.exchange) copy.exchange.source = uid('project');
            copy.meta.updatedAt = new Date().toISOString();
            await addProject(copy);
            break;
          }
          case 'rename': {
            const name = prompt('工程名称', title)?.trim();
            if (!name || name === title) return;
            const data = clone(record.data);
            data.meta.title = name;
            data.meta.updatedAt = new Date().toISOString();
            const saved = await store.commit({ ...record, data });
            if (active) {
              pushHistory();
              current.revision = saved.revision;
              current.savedAt = saved.savedAt;
              state.meta = data.meta;
              renderTopbarControls();
            }
            await refreshProjects();
            break;
          }
          case 'delete': {
            if (!confirm('永久删除本地工程「' + title + '」？此操作无法撤销。')) return;
            if (active) {
              const next = records.find(r => r.id !== current.id) || newRecord(createInitialState());
              const data = normalizeState(next.data);
              restoreProject(await store.commit({ ...next, data, lastOpenedAt: Date.now() }, { activate: true, remove: record }));
            } else {
              await store.remove(record, current.id);
            }
            workspace.forgetLayout(record.id);
            drafts.forget(record.id);
            saves.forget(record.id);
            K.taskJournal.forget(record.id).catch(() => showToast('部分本机任务记录未清理，请检查浏览器存储'));
            await refreshProjects();
          }
        }
      });
    };
  }

  async function loadProjectJsonText(text, fileName, handle = null, bundle = null) {
    try {
      const raw = typeof text==='string' ? JSON.parse(text) : text;
      if (raw?.type === 'kapsule-workspace') throw Error('请从「导入工作区 JSON」打开此文件');
      const owner = state;
      if (window.GW.hasLibrary(raw) && !(await writingEditor.openFile(raw, fileName))) return;
      if (state !== owner) return;
      const data = normalizeState(raw);
      await window.KapsuleProjects.validateMedia([data, ...(data.snapshots || []).map(s => s.data)]);
      if (state !== owner) return;
      // Opening a legacy file never makes it the implicit save target.
      const upgrade = window.KapsuleProjects.needsUpgrade(raw);
      const target = upgrade ? null : handle;
      if (!store) {
        if (revision !== committed && !confirm('当前临时工程未保存，仍要打开其他文件吗？')) return;
        restoreProject(newRecord(data), target);
        archive.reset(upgrade ? null : bundle);
        report('临时会话，请另存', true);
        return;
      }
      projectCommand(async () => {
        await addProject(data, target);
        archive.reset(upgrade ? null : bundle);
        showToast('已打开工程文件：' + fileName + (upgrade ? ' · 已升级副本，保存时请另存' : ''));
      });
    } catch (error) {
      showToast('工程未打开：' + error.message);
    }
  }

  async function openProjectJsonFile() {
    if (window.isSecureContext && typeof window.showOpenFilePicker === 'function') {
      try {
        const handles = await window.showOpenFilePicker({
          multiple: false,
          types: [{
            description: '胶囊脑图工程 JSON',
            accept: { 'application/json': ['.json'] }
          }]
        });
        const handle = handles && handles[0];
        if (!handle) return;
        const file = await handle.getFile();
        const text = await file.text();
        loadProjectJsonText(text, file.name, handle);
        return;
      } catch (err) {
        if (err && err.name === 'AbortError') return;
      }
    }
    dom.fileInputJson.value = '';
    dom.fileInputJson.click();
  }

  async function saveProjectJsonFile(forceSaveAs) {
    syncSystemsIntegrity();
    const owner = current, original = state;
    const audio = window.GW?.hasAudio?.(state) ? await window.GW.chooseAudio(state) : true;
    if (audio === null || owner !== current || original !== state) return;
    const slug = (state.meta.title.replace(/[^\w\u4e00-\u9fa5-]+/g, '_') || 'capsule_board') + (audio ? '' : '-仅录音引用');
    const content = JSON.stringify(audio ? state : window.GW.withoutAudio(state), null, 2);
    if (!audio) forceSaveAs = true;
    const recorded = audio ? saves.begin(state, '工程 JSON') : () => {};

    if (window.isSecureContext && typeof window.showSaveFilePicker === 'function') {
      try {
        let handle = (!forceSaveAs && currentFileHandle) ? currentFileHandle : null;
        if (!handle) {
          handle = await window.showSaveFilePicker({
            suggestedName: slug + '.json',
            types: [{
              description: '胶囊脑图工程 JSON',
              accept: { 'application/json': ['.json'] }
            }]
          });
        }
        const writable = await handle.createWritable();
        await writable.write(content);
        await writable.close();
        recorded(handle.name, false);
        if (current === owner) {
          if (audio) currentFileHandle = handle;
          showToast('已保存工程文件：' + handle.name);
        }
        return;
      } catch (err) {
        if (err && err.name === 'AbortError') return;
        if (current === owner && !forceSaveAs && currentFileHandle) {
          currentFileHandle = null;
        }
      }
    }

    downloadFile(slug + '.json', content, 'application/json;charset=utf-8');
    recorded(slug + '.json', true);
    if (current === owner) showToast('已请求下载工程 JSON');
  }

  function snapshotData() {
    // Writing transactions replace immutable collections. Keep the book shared across unrelated edits.
    return { writing: state.writing, ...clone({
      meta: state.meta,
      groups: state.groups,
      relationTypes: state.relationTypes,
      items: state.items,
      instances: state.instances,
      edges: state.edges,
      progression: state.progression, economy: state.economy, behavior: state.behavior, uiDesign: state.uiDesign,
      workbench: state.workbench, levelDesign: state.levelDesign, exchange: state.exchange, cycle: state.cycle, systems: state.systems, controls: state.controls
    }) };
  }

  function pushHistory(local, area, label) {
    const before = snapshotData();
    before.action = workspace.action(area, label);
    workspace.changed(before.action.area);
    // Local bookmark moves are reversible in this session only. Never serialize personal state.
    if (local?.undo && local.redo) before.local = local;
    history.past.push(before);
    if (history.past.length > MAX_HISTORY) history.past.shift();
    history.future = [];
    updateHistoryButtons();
  }

  function restoreSnapshot(snap) {
    state.meta = snap.meta;
    state.groups = snap.groups;
    state.relationTypes = snap.relationTypes;
    state.items = snap.items;
    state.instances = snap.instances;
    state.edges = snap.edges;
    state.systems = snap.systems;
    if (snap.controls) state.controls = snap.controls;
    else delete state.controls;
    state.cycle = snap.cycle;
    state.levelDesign = snap.levelDesign;
    state.progression = snap.progression;
    state.economy = snap.economy;
    state.behavior = snap.behavior;
    state.uiDesign = snap.uiDesign;
    state.writing = snap.writing;
    if (snap.workbench) state.workbench = snap.workbench;
    else delete state.workbench;
    if (snap.exchange) state.exchange = snap.exchange;
    else delete state.exchange;
    clearClosureViolation();
    sanitizeUiSelection();
    persistState();
    workspace.changed();
    renderAll();
  }

  function undo() {
    if (historyBlocked()) return;
    if (history.past.length === 0) return;
    const snap = history.past.pop();
    history.future.push({ ...snapshotData(), local: snap.local, action: snap.action });
    snap.local?.undo();
    restoreSnapshot(snap);
    showToast('已撤销');
  }

  function redo() {
    if (historyBlocked()) return;
    if (history.future.length === 0) return;
    const snap = history.future.pop();
    history.past.push({ ...snapshotData(), local: snap.local, action: snap.action });
    snap.local?.redo();
    restoreSnapshot(snap);
    showToast('已重做');
  }

  function updateHistoryButtons() {
    dom.btnUndo.disabled = historyBlocked() || history.past.length === 0;
    dom.btnRedo.disabled = historyBlocked() || history.future.length === 0;
    const previous = history.past.at(-1)?.action, next = history.future.at(-1)?.action;
    dom.btnUndo.title = previous ? '撤销 · ' + previous.label : '撤销 (Ctrl/Cmd+Z)';
    dom.btnRedo.title = next ? '重做 · ' + next.label : '重做 (Ctrl/Cmd+Shift+Z)';
    dom.btnUndo.setAttribute('aria-description', dom.btnUndo.title);
    dom.btnRedo.setAttribute('aria-description', dom.btnRedo.title);
    document.getElementById('ia-undo-label').textContent = !historyBlocked() && previous ? dom.btnUndo.title : '';
  }

  function sanitizeUiSelection() {
    const validIds = new Set([...state.items, ...state.instances].map(it => it.id));
    if (!getInstance(ui.connectSourceId)) ui.connectSourceId = null;
    ui.selectedNodeIds.forEach(function (id) {
      if (!validIds.has(id)) ui.selectedNodeIds.delete(id);
    });
    if (ui.selectedEdgeId && !getEdge(ui.selectedEdgeId)) ui.selectedEdgeId = null;
    if (ui.selectedSystemId && !getSystem(ui.selectedSystemId)) ui.selectedSystemId = null;
    if (!state.relationTypes.some(function (r) { return r.id === ui.activeRelationTypeId; })) {
      ui.activeRelationTypeId = state.relationTypes[0] ? state.relationTypes[0].id : '';
    }
    if (ui.canvasGroupFilter && ui.canvasGroupFilter !== 'unassigned' && !getGroup(ui.canvasGroupFilter)) {
      ui.canvasGroupFilter = null;
    }
    if (ui.canvasRelationFilter && !state.relationTypes.some(function (r) { return r.id === ui.canvasRelationFilter; })) {
      ui.canvasRelationFilter = null;
    }
  }

  function showToast(msg) {
    dom.toast.textContent = msg;
    dom.toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      dom.toast.hidden = true;
    }, 2600);
  }

  // ==================== Coordinate Conversion ====================
  function screenToWorld(clientX, clientY) {
    const rect = dom.canvasViewport.getBoundingClientRect();
    return {
      x: (clientX - rect.left - state.viewport.x) / state.viewport.zoom,
      y: (clientY - rect.top - state.viewport.y) / state.viewport.zoom
    };
  }

  function getViewportCenterWorld() {
    const rect = dom.canvasViewport.getBoundingClientRect();
    return {
      x: (rect.width / 2 - state.viewport.x) / state.viewport.zoom,
      y: (rect.height / 2 - state.viewport.y) / state.viewport.zoom
    };
  }

  function applyViewportTransform() {
    const vp = state.viewport;
    const cssTransform = 'translate(' + vp.x + 'px, ' + vp.y + 'px) scale(' + vp.zoom + ')';
    dom.systemsWorld.style.transform = cssTransform;
    dom.nodesWorld.style.transform = cssTransform;
    dom.edgesWorldG.setAttribute('transform', 'translate(' + vp.x + ' ' + vp.y + ') scale(' + vp.zoom + ')');

    const gridPx = GRID_SIZE * vp.zoom;
    dom.canvasViewport.style.backgroundSize = gridPx + 'px ' + gridPx + 'px';
    dom.canvasViewport.style.backgroundPosition = vp.x + 'px ' + vp.y + 'px';
    dom.btnZoomReset.textContent = Math.round(vp.zoom * 100) + '%';
  }

  // ==================== Rendering: Topbar & Filters ====================
  function renderTopbarControls() {
    dom.titleInput.value = state.meta.title;
    updateHistoryButtons();

    dom.activeRelSelect.innerHTML = state.relationTypes.map(function (r) {
      return '<option value="' + escapeHtml(r.id) + '">' + escapeHtml(r.name) + '</option>';
    }).join('');
    if (!state.relationTypes.some(function (r) { return r.id === ui.activeRelationTypeId; }) && state.relationTypes[0]) {
      ui.activeRelationTypeId = state.relationTypes[0].id;
    }
    dom.activeRelSelect.value = ui.activeRelationTypeId;
    const activeRel = getRelationType(ui.activeRelationTypeId);
    dom.activeRelSwatch.style.backgroundColor = activeRel ? activeRel.color : '#2563eb';

    dom.modeSelect.classList.toggle('is-active', ui.mode === 'select');
    dom.modeConnect.classList.toggle('is-active', ui.mode === 'connect');
    dom.canvasViewport.classList.toggle('is-connect-mode', ui.mode === 'connect');
    dom.btnSnapGrid.setAttribute('aria-pressed', String(ui.snapToGrid));

    if (ui.mode === 'connect') {
      dom.connectBanner.hidden = false;
      if (ui.connectSourceId) {
        const src = getItem(ui.connectSourceId);
        dom.connectBannerText.textContent = '已选起点「' + (src ? src.title : '') + '」，点击目标胶囊完成连线（按 Esc 或右键退出）';
      } else {
        const relName = activeRel ? activeRel.name : '关系';
        dom.connectBannerText.textContent = '连线模式（' + relName + '）：依次点击起点和目标胶囊（按 Esc 或右键退出）';
      }
    } else {
      dom.connectBanner.hidden = true;
    }

    dom.groupsCountTag.textContent = String(state.groups.length);
    dom.relsCountTag.textContent = String(state.relationTypes.length);
    dom.systemsCountTag.textContent = String(state.systems.length);
  }

  function renderCanvasFilterBar() {
    let grpHtml = '';
    state.groups.forEach(function (g) {
      const active = ui.canvasGroupFilter === g.id;
      const muted = ui.canvasGroupFilter && !active;
      grpHtml += '<button type="button" class="legend-chip' + (active ? ' is-active' : '') + (muted ? ' is-muted' : '') + '" data-filter-group="' + escapeHtml(g.id) + '">'
        + '<span class="color-dot" style="background:' + escapeHtml(g.color) + '"></span>'
        + '<span>' + escapeHtml(groupName(g)) + '</span>'
        + '</button>';
    });
    const unassignedActive = ui.canvasGroupFilter === 'unassigned';
    grpHtml += '<button type="button" class="legend-chip' + (unassignedActive ? ' is-active' : '') + (ui.canvasGroupFilter && !unassignedActive ? ' is-muted' : '') + '" data-filter-group="unassigned">'
      + '<span class="color-dot" style="background:#cbd5e1"></span><span>未分组</span></button>';
    dom.groupLegendFilters.innerHTML = grpHtml;

    let relHtml = '';
    state.relationTypes.forEach(function (r) {
      const active = ui.canvasRelationFilter === r.id;
      const muted = ui.canvasRelationFilter && !active;
      const borderStyle = r.dash === 'dashed' ? 'dashed' : (r.dash === 'dotted' ? 'dotted' : 'solid');
      relHtml += '<button type="button" class="legend-chip' + (active ? ' is-active' : '') + (muted ? ' is-muted' : '') + '" data-filter-rel="' + escapeHtml(r.id) + '">'
        + '<span class="legend-line-sample" style="border-top-color:' + escapeHtml(r.color) + ';border-top-style:' + borderStyle + '"></span>'
        + '<span>' + escapeHtml(r.name) + '</span>'
        + '</button>';
    });
    dom.relationLegendFilters.innerHTML = relHtml;
  }

  function selectionLabel(ids) {
    const count = ownerIds(ids).length;
    return ids.some(getInstance)
      ? '已选 ' + ids.length + ' 个实例，涉及 ' + count + ' 枚胶囊'
      : '已选 ' + count + ' 枚胶囊';
  }

  function renderSelectionBar() {
    const placedSelected = Array.from(ui.selectedNodeIds).filter(getInstance);
    if (placedSelected.length === 0) {
      dom.selectionBar.hidden = true;
      return;
    }
    dom.selectionBar.hidden = false;
    dom.selectionBarCount.textContent = selectionLabel(placedSelected);
  }

  // ==================== Rendering: Capsule Library ====================
  function renderPool() {
    if (!['all', 'unassigned'].includes(ui.poolGroupFilter) && !getGroup(ui.poolGroupFilter)) ui.poolGroupFilter = 'all';
    const prevFilter = ui.poolGroupFilter;
    let optHtml = '<option value="all">全部分组</option><option value="unassigned">未分组</option>';
    state.groups.forEach(function (g) {
      optHtml += '<option value="' + escapeHtml(g.id) + '">' + escapeHtml(groupName(g)) + '</option>';
    });
    dom.poolGroupFilter.innerHTML = optHtml;
    dom.poolGroupFilter.value = prevFilter;

    dom.poolCountBadge.textContent = state.items.length + ' 枚';
    const q = ui.poolSearch.trim().toLowerCase();
    const selected = new Set(ownerIds(ui.selectedNodeIds));
    const counts = usageCounts();
    const groups = [...state.groups, { id: '', color: '#94a3b8', name: '未分组' }];
    const buckets = new Map(groups.map(g => [g.id, []]));
    for (const it of state.items) {
      if (matchesSearch(it, q)) buckets.get(it.groupId || '')?.push(it);
    }
    let html = '';
    for (const g of groups) {
      if (prevFilter !== 'all' && prevFilter !== (g.id || 'unassigned')) continue;
      const items = buckets.get(g.id);
      if (q && !items.length) continue;
      const collapsed = ui.collapsed.has(g.id);
      const name = escapeHtml(groupName(g));
      html += `<div class="pool-group" data-library-group="${escapeHtml(g.id)}">
        <div class="pool-group-header">
          <button type="button" class="pool-group-title" data-toggle-group aria-expanded="${!collapsed}">
            <span class="chevron" aria-hidden="true">›</span><span class="color-dot" style="background:${escapeHtml(g.color)}"></span>
            <span class="group-name">${name}</span><span class="pool-group-count">${items.length}</span>
          </button>
          <button type="button" class="group-add" data-add-in-group title="在「${name}」下新增胶囊" aria-label="在「${name}」下新增胶囊">＋</button>
        </div>`;
      if (!collapsed) for (const it of items) {
        const count = counts.get(it.id) || 0;
        const meta = it.tags.map(t => '#' + t);
        if (it.attrs.length) meta.push(it.attrs.length + ' 属性');
        const title = count ? '依次定位 ' + count + ' 个画布实例' : '投放到画布中央';
        html += `<div class="pool-capsule${selected.has(it.id) ? ' is-selected' : ''}" data-item-id="${escapeHtml(it.id)}" role="listitem">
          <span class="pool-capsule-swatch" style="background:${escapeHtml(g.color)}"></span>
          <div class="pool-capsule-main">
            <div class="pool-capsule-title" title="${escapeHtml(it.title)}">${escapeHtml(it.title)}</div>
            ${meta.length ? '<div class="pool-capsule-meta">' + escapeHtml(meta.join(' · ')) + '</div>' : ''}
          </div>
          <button type="button" class="pool-capsule-action" data-pool-action="${count ? 'locate' : 'place'}" title="${title}" aria-label="${title}">${count ? '×' + count : '＋'}</button>
        </div>`;
      }
      html += '</div>';
    }
    dom.poolList.innerHTML = html || '<div class="pool-empty">没有符合筛选条件的胶囊。</div>';
  }

  function usageCounts() {
    const counts = new Map();
    for (const n of state.instances) counts.set(n.capsuleId, (counts.get(n.capsuleId) || 0) + 1);
    return counts;
  }

  // ==================== Rendering: Canvas Nodes ====================
  const nodeElementCache = new Map();

  function renderCanvasNodes() {
    const placedItems = canvasItems();
    const counts = usageCounts();
    dom.canvasEmpty.hidden = placedItems.length > 0;
    dom.canvasStats.textContent = placedItems.length + ' 实例 · ' + state.edges.length + ' 连线 · ' + state.systems.length + ' 系统';

    let relConnectedIds = null;
    if (ui.canvasRelationFilter) {
      relConnectedIds = new Set();
      state.edges.forEach(function (e) {
        if (e.relationTypeId === ui.canvasRelationFilter) {
          relConnectedIds.add(e.from);
          relConnectedIds.add(e.to);
        }
      });
    }

    const fragment = document.createDocumentFragment();
    nodeElementCache.clear();

    placedItems.forEach(function (it) {
      const grp = getGroup(it.groupId);
      const pinnedAttrs = it.attrs.filter(function (a) { return a.pinned && (a.key || a.value); });

      const el = document.createElement('div');
      el.className = 'capsule-node';
      el.dataset.nodeId = it.id;
      el.dataset.shape=grp?.shape||'capsule';
      el.dataset.capsuleId = it.capsuleId;
      const uses = counts.get(it.capsuleId);
      if (ui.selectedNodeIds.has(it.capsuleId)) el.classList.add('is-related');
      el.style.left = it.x + 'px';
      el.style.top = it.y + 'px';
      el.style.setProperty('--group-color', grp ? grp.color : '#94a3b8');

      if (pinnedAttrs.length > 0) el.classList.add('has-pinned');
      if (ui.selectedNodeIds.has(it.id)) el.classList.add('is-selected');
      if (ui.connectSourceId === it.id) el.classList.add('is-connect-source');
      if (ui.violationNodeIds.has(it.id)) el.classList.add('is-violation');

      let dimmed = false;
      if (ui.canvasGroupFilter) {
        if (ui.canvasGroupFilter === 'unassigned') {
          if (it.groupId) dimmed = true;
        } else if (it.groupId !== ui.canvasGroupFilter) {
          dimmed = true;
        }
      }
      if (relConnectedIds && !relConnectedIds.has(it.id)) dimmed = true;
      if (dimmed) el.classList.add('is-dimmed');

      const grpBadgeHtml = grp
        ? '<span class="node-group-pill" title="分组：' + escapeHtml(groupName(grp)) + '">' + escapeHtml(groupName(grp)) + '</span>'
        : '<span class="node-group-pill is-unassigned" title="未分组">未分组</span>';

      let pinnedHtml = '';
      if (pinnedAttrs.length > 0) {
        pinnedHtml = '<div class="node-pinned-attrs">' + pinnedAttrs.map(function (a) {
          const text = a.key && a.value ? (a.key + ': ' + a.value) : (a.key || a.value);
          return '<span class="node-attr-chip" title="' + escapeHtml(text) + '">' + escapeHtml(text) + '</span>';
        }).join('') + '</div>';
      }

      el.innerHTML = grpBadgeHtml
        + (uses > 1 ? '<span class="instance-count" title="高亮同源实例"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M10 14l4-4M8 11l-2 2a4 4 0 0 0 6 6l2-2M16 13l2-2a4 4 0 0 0-6-6l-2 2"/></svg>' + uses + '</span>' : '')
        + '<div class="node-body">'
        + '<div class="node-title-line"><span class="node-title">' + escapeHtml(it.title) + '</span></div>'
        + (it.roleTag?'<small class="role-tag">'+escapeHtml(it.roleTag)+'</small>':'')
        + pinnedHtml
        + '</div>'
        + '<span class="node-port" data-port="top" title="拖出连线"></span>'
        + '<span class="node-port" data-port="right" title="拖出连线"></span>'
        + '<span class="node-port" data-port="bottom" title="拖出连线"></span>'
        + '<span class="node-port" data-port="left" title="拖出连线"></span>';

      fragment.appendChild(el);
      nodeElementCache.set(it.id, el);
    });

    dom.nodesLayer.innerHTML = '';
    dom.nodesLayer.appendChild(fragment);
    renderSelectionBar();
  }

  // ==================== Rendering: System Boundary Frames ====================
  function getNodeRectWorld(nodeId) {
    const it = ui.dragPositions.get(nodeId) || getInstance(nodeId);
    const el = nodeElementCache.get(nodeId);
    if (!it || !el) return null;
    const w = el.offsetWidth || 160;
    const h = el.offsetHeight || 42;
    return {
      x: it.x,
      y: it.y,
      w: w,
      h: h,
      cx: it.x + w / 2,
      cy: it.y + h / 2
    };
  }

  function computeSystemBounds(sys) {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    let count = 0;
    sys.nodeIds.forEach(function (nid) {
      const r = getNodeRectWorld(nid);
      if (!r) return;
      count++;
      minX = Math.min(minX, r.x);
      minY = Math.min(minY, r.y);
      maxX = Math.max(maxX, r.x + r.w);
      maxY = Math.max(maxY, r.y + r.h);
    });
    if (count === 0) return null;
    const padX = 28;
    const padTop = 34;
    const padBottom = 26;
    return {
      x: minX - padX,
      y: minY - padTop,
      w: (maxX - minX) + padX * 2,
      h: (maxY - minY) + padTop + padBottom
    };
  }

  function renderCanvasSystems() {
    syncSystemsIntegrity();
    const fragment = document.createDocumentFragment();

    state.systems.forEach(function (sys) {
      const b = computeSystemBounds(sys);
      if (!b) return;
      const frame = document.createElement('div');
      frame.className = 'system-frame' + (ui.selectedSystemId === sys.id ? ' is-selected' : '');
      frame.dataset.systemId = sys.id;
      frame.style.left = b.x + 'px';
      frame.style.top = b.y + 'px';
      frame.style.width = b.w + 'px';
      frame.style.height = b.h + 'px';
      frame.style.setProperty('--sys-color', sys.color);
      frame.style.setProperty('--sys-bg', hexToRgba(sys.color, 0.055));

      frame.innerHTML = '<div class="system-header" data-system-header="' + escapeHtml(sys.id) + '" title="点击选中系统，拖动可整体移动系统">'
        + '<span>' + escapeHtml(sys.name) + '</span>'
        + '<span class="system-header-meta">' + sys.nodeIds.length + ' 实例 · ' + sys.edgeIds.length + ' 关系</span>'
        + '</div>';
      fragment.appendChild(frame);
    });

    dom.systemsLayer.innerHTML = '';
    dom.systemsLayer.appendChild(fragment);
  }

  // ==================== Rendering: SVG Edges & Geometry ====================
  function intersectCapsuleEdge(rect, tx, ty) {
    const dx = tx - rect.cx;
    const dy = ty - rect.cy;
    if (Math.abs(dx) < 0.001 && Math.abs(dy) < 0.001) {
      return { x: rect.cx, y: rect.cy };
    }
    const hw = rect.w / 2 + 2;
    const hh = rect.h / 2 + 2;
    const scaleX = Math.abs(dx) > 0.0001 ? hw / Math.abs(dx) : Infinity;
    const scaleY = Math.abs(dy) > 0.0001 ? hh / Math.abs(dy) : Infinity;
    const t = Math.min(scaleX, scaleY);
    return {
      x: rect.cx + dx * t,
      y: rect.cy + dy * t
    };
  }

  function renderSvgMarkers() {
    let defsHtml = '';
    state.relationTypes.forEach(function (r) {
      const markerId = 'arrow-' + r.id;
      defsHtml += '<marker id="' + escapeHtml(markerId) + '" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">'
        + '<path d="M 1 1.5 L 9 5 L 1 8.5 z" fill="' + escapeHtml(r.color) + '"/>'
        + '</marker>';
    });
    defsHtml += '<marker id="arrow-draft" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="7" markerHeight="7" orient="auto">'
      + '<path d="M 1 1.5 L 9 5 L 1 8.5 z" fill="#2563eb"/>'
      + '</marker>';
    defsHtml += '<marker id="arrow-violation" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">'
      + '<path d="M 1 1.5 L 9 5 L 1 8.5 z" fill="#dc2626"/>'
      + '</marker>';
    dom.svgDefs.innerHTML = defsHtml;
  }

  function computeEdgeGeometry(edge, groupIndex, groupTotal) {
    const rFrom = getNodeRectWorld(edge.from);
    const rTo = getNodeRectWorld(edge.to);
    if (!rFrom || !rTo) return null;

    const dx = rTo.cx - rFrom.cx;
    const dy = rTo.cy - rFrom.cy;
    const dist = Math.hypot(dx, dy) || 1;

    const canonicalForward = edge.from < edge.to;
    const nx = (canonicalForward ? -dy : dy) / dist;
    const ny = (canonicalForward ? dx : -dx) / dist;

    let offset = 0;
    if (groupTotal > 1) {
      offset = (groupIndex - (groupTotal - 1) / 2) * 46;
    }

    const midX = (rFrom.cx + rTo.cx) / 2 + nx * offset;
    const midY = (rFrom.cy + rTo.cy) / 2 + ny * offset;

    const start = intersectCapsuleEdge(rFrom, midX, midY);
    const end = intersectCapsuleEdge(rTo, midX, midY);

    const labelX = 0.25 * start.x + 0.5 * midX + 0.25 * end.x;
    const labelY = 0.25 * start.y + 0.5 * midY + 0.25 * end.y;

    const d = 'M ' + start.x.toFixed(1) + ' ' + start.y.toFixed(1)
      + ' Q ' + midX.toFixed(1) + ' ' + midY.toFixed(1)
      + ' ' + end.x.toFixed(1) + ' ' + end.y.toFixed(1);

    return { d: d, labelX: labelX, labelY: labelY };
  }

  function renderCanvasEdges() {
    renderSvgMarkers();

    const pairBuckets = new Map();
    const visibleEdges = state.edges.filter(e => nodeElementCache.has(e.from) && nodeElementCache.has(e.to));

    visibleEdges.forEach(function (e) {
      const key = e.from < e.to ? (e.from + '::' + e.to) : (e.to + '::' + e.from);
      if (!pairBuckets.has(key)) pairBuckets.set(key, []);
      pairBuckets.get(key).push(e);
    });

    let svgHtml = '';
    visibleEdges.forEach(function (edge) {
      const key = edge.from < edge.to ? (edge.from + '::' + edge.to) : (edge.to + '::' + edge.from);
      const bucket = pairBuckets.get(key);
      const geom = computeEdgeGeometry(edge, bucket.indexOf(edge), bucket.length);
      if (!geom) return;

      const rel = getRelationType(edge.relationTypeId);
      const isViolation = ui.violationEdgeIds.has(edge.id);
      const color = isViolation ? '#dc2626' : (rel ? rel.color : '#64748b');
      const dash = rel ? (DASH_MAP[rel.dash] || '') : '';
      const dir = getEffectiveDirection(edge, rel);
      const markerUrl = isViolation ? 'url(#arrow-violation)' : (rel ? 'url(#arrow-' + escapeHtml(rel.id) + ')' : '');

      const markerStart = (dir === 'backward' || dir === 'both') ? ' marker-start="' + markerUrl + '"' : '';
      const markerEnd = (dir === 'forward' || dir === 'both') ? ' marker-end="' + markerUrl + '"' : '';
      const dashAttr = dash ? ' stroke-dasharray="' + dash + '"' : '';

      const labelText = edge.label ? (rel && !document.getElementById('label-mode').selectedIndex ? rel.name + ' · ' + edge.label : edge.label) : (rel ? rel.name : '');
      const labelWidth = Math.max(40, Math.min(200, labelText.length * 10 + 20));

      let dimmed = false;
      if (ui.canvasRelationFilter && edge.relationTypeId !== ui.canvasRelationFilter) dimmed = true;
      if (ui.canvasGroupFilter) {
        const a = getItem(edge.from);
        const b = getItem(edge.to);
        const matchA = ui.canvasGroupFilter === 'unassigned' ? !a.groupId : a.groupId === ui.canvasGroupFilter;
        const matchB = ui.canvasGroupFilter === 'unassigned' ? !b.groupId : b.groupId === ui.canvasGroupFilter;
        if (!matchA && !matchB) dimmed = true;
      }

      const isSelected = ui.selectedEdgeId === edge.id;

      svgHtml += '<g class="edge-group' + (isSelected ? ' is-selected' : '') + (isViolation ? ' is-violation' : '') + (dimmed ? ' is-dimmed' : '') + '" data-edge-id="' + escapeHtml(edge.id) + '">'
        + '<path class="edge-hit" d="' + geom.d + '"/>'
        + '<path class="edge-path" d="' + geom.d + '" stroke="' + escapeHtml(color) + '"' + dashAttr + markerStart + markerEnd + '/>';

      if (labelText) {
        svgHtml += '<rect class="edge-label-bg" x="' + (geom.labelX - labelWidth / 2).toFixed(1) + '" y="' + (geom.labelY - 10).toFixed(1) + '" width="' + labelWidth + '" height="20" stroke="' + escapeHtml(isSelected ? '#2563eb' : color) + '"/>'
          + '<text class="edge-label-text" x="' + geom.labelX.toFixed(1) + '" y="' + geom.labelY.toFixed(1) + '" fill="' + escapeHtml(color) + '">' + escapeHtml(labelText) + '</text>';
      }

      // Direct inline delete button on selected edge
      if (isSelected) {
        const delX = geom.labelX + (labelText ? (labelWidth / 2 + 11) : 14);
        const delY = geom.labelY;
        svgHtml += '<g class="edge-del-btn" data-edge-delete="' + escapeHtml(edge.id) + '" transform="translate(' + delX.toFixed(1) + ' ' + delY.toFixed(1) + ')">'
          + '<title>删除此连线</title>'
          + '<circle class="edge-del-bg" r="9"/>'
          + '<text class="edge-del-x" y="0.5">×</text>'
          + '</g>';
      }

      svgHtml += '</g>';
    });

    dom.edgesGroup.innerHTML = (document.getElementById('perspective').checked?perspectiveLines():'')+svgHtml;
  }

  function perspectiveLines(all = false) {
    const selected = all ? [] : getSystem(ui.selectedSystemId)?.nodeIds || [...ui.selectedNodeIds];
    const owners = new Set(ownerIds(selected));
    let lines = '';
    for (const item of state.items) {
      if (owners.size && !owners.has(item.id)) continue;
      const nodes = instancesOf(item.id).filter((n) => getSystemOfNode(n.id));
      const anchor = nodes.find((n) => selected.includes(n.id)) || nodes[0];
      if (!anchor) continue;
      const other = nodes.find((n) => getSystemOfNode(n.id) !== getSystemOfNode(anchor.id));
      if (!other) continue;
      for (const n of nodes) {
        if (n === anchor) continue;
        const a = getNodeRectWorld(n.id),
          b = getNodeRectWorld(getSystemOfNode(n.id) === getSystemOfNode(anchor.id) ? other.id : anchor.id);
        if (a && b)
          lines += `<line class="origin-link" x1="${a.cx}" y1="${a.cy}" x2="${b.cx}" y2="${b.cy}" stroke="#64748b" stroke-width="1.6" opacity=".48" stroke-dasharray="3 6" pointer-events="none"/>`;
      }
    }
    return lines;
  }

  // ==================== Rendering: Right Inspector ====================
  function switchInspectorTab(tabName) {
    ui.activeTab = tabName;
    syncInspectorTabsVisual();
    renderInspector();
  }

  function syncInspectorTabsVisual() {
    document.querySelectorAll('#inspector-sidebar .inspector-tab').forEach(function (btn) {
      const active = btn.dataset.tab === ui.activeTab;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', String(active));
    });
    dom.paneProps.hidden = ui.activeTab !== 'props';
    dom.paneGroups.hidden = ui.activeTab !== 'groups';
    dom.paneRelations.hidden = ui.activeTab !== 'relations';
    dom.paneSystems.hidden = ui.activeTab !== 'systems';
  }

  function renderInspector() {
    if (ui.activeTab === 'props') renderPropsPane();
    else if (ui.activeTab === 'groups') renderGroupsPane();
    else if (ui.activeTab === 'relations') renderRelationsPane();
    else if (ui.activeTab === 'systems') renderSystemsPane();
  }

  function renderPropsPane() {
    // 1. Selected System
    if (ui.selectedSystemId) {
      const sys = getSystem(ui.selectedSystemId);
      if (sys) {
        renderSystemInspector(sys);
        return;
      }
      ui.selectedSystemId = null;
    }

    // 2. Selected Edge
    if (ui.selectedEdgeId) {
      const edge = getEdge(ui.selectedEdgeId);
      if (edge) {
        renderEdgeInspector(edge);
        return;
      }
      ui.selectedEdgeId = null;
    }

    // 3. Multiple Nodes Selected
    if (ui.selectedNodeIds.size > 1) {
      renderMultiSelectionInspector();
      return;
    }

    // 4. Single Capsule Selected
    if (ui.selectedNodeIds.size === 1) {
      const id = Array.from(ui.selectedNodeIds)[0];
      const item = getItem(id);
      if (item) {
        renderCapsuleInspector(item);
        return;
      }
    }

    // 5. Empty Inspector
    dom.paneProps.innerHTML = '<div class="inspector-empty">'
      + '<p>点选胶囊、连线或系统标题，即可在此查看和编辑属性。</p>'
      + '<p>左键在画布拖动可框选一批胶囊并定义为「系统」；按住右键可平移画布。</p>'
      + '</div>';
  }

  function renderSystemInspector(sys) {
    const memberHtml = sys.nodeIds.map(function (nid) {
      const it = getItem(nid);
      if (!it) return '';
      const grp = getGroup(it.groupId);
      return '<button type="button" class="related-edge-item" data-jump-node="' + escapeHtml(nid) + '">'
        + '<span class="related-edge-main">'
        + '<span class="color-dot" style="background:' + escapeHtml(grp ? grp.color : '#cbd5e1') + '"></span>'
        + '<span>' + escapeHtml(it.title) + '</span>'
        + '</span>'
        + '<span class="section-note">' + escapeHtml(grp ? groupName(grp) : '未分组') + '</span>'
        + '</button>';
    }).join('');

    const edgesHtml = sys.edgeIds.length > 0
      ? sys.edgeIds.map(function (eid) {
          const e = getEdge(eid);
          if (!e) return '';
          const a = getItem(e.from);
          const b = getItem(e.to);
          const rel = getRelationType(e.relationTypeId);
          return '<button type="button" class="related-edge-item" data-jump-edge="' + escapeHtml(eid) + '">'
            + '<span class="related-edge-main">'
            + '<span class="color-dot" style="background:' + escapeHtml(rel ? rel.color : '#64748b') + '"></span>'
            + '<span>' + escapeHtml(a ? a.title : '?') + ' → ' + escapeHtml(b ? b.title : '?') + '（' + escapeHtml(rel ? rel.name : '') + '）</span>'
            + '</span>'
            + '<span class="section-note">编辑</span>'
            + '</button>';
        }).join('')
      : '<div class="section-note">该系统内暂无关系连线。</div>';

    dom.paneProps.innerHTML = ''
      + '<div class="section-header-row">'
      + '<h3 class="section-heading">系统数据结构</h3>'
      + '<span class="count-pill">封闭系统</span>'
      + '</div>'
      + '<div class="schema-card-top">'
      + '<input type="color" id="sys-color-input" class="color-input-native" value="' + escapeHtml(sys.color) + '" title="系统颜色">'
      + '<input type="text" id="sys-name-input" class="field-input" value="' + escapeHtml(sys.name) + '" placeholder="系统名称">'
      + '</div>'
      + '<div class="field-group">'
      + '<label class="field-label" for="sys-notes-input">系统说明</label>'
      + '<textarea id="sys-notes-input" class="field-textarea" placeholder="描述该系统的输入边界、核心闭环与职责">' + escapeHtml(sys.notes) + '</textarea>'
      + '</div>'
      + '<div class="divider-line"></div>'
      + '<div class="field-group">'
      + '<h4 class="section-heading">包含实例（' + sys.nodeIds.length + '）</h4>'
      + '<div class="related-edges-list">' + memberHtml + '</div>'
      + '</div>'
      + '<div class="field-group">'
      + '<h4 class="section-heading">内部关系总和（' + sys.edgeIds.length + '）</h4>'
      + '<div class="related-edges-list">' + edgesHtml + '</div>'
      + '</div>'
      + '<div class="action-bar">'
      + '<button id="btn-sys-select-nodes" class="btn-outline" type="button">选中全部胶囊</button>'
      + '<button id="btn-sys-duplicate" class="btn-outline" type="button">复制整个系统</button>'
      + '<button id="btn-sys-dissolve" class="btn-danger-outline" type="button">解散系统</button>'
      + '</div>';

    let nameCap = false;
    document.getElementById('sys-name-input').addEventListener('input', function (e) {
      if (!nameCap) { pushHistory(); nameCap = true; }
      sys.name = e.target.value || '未命名系统';
      persistState();
      renderCanvasSystems();
      renderPool();
    });

    let colorCap = false;
    document.getElementById('sys-color-input').addEventListener('input', function (e) {
      if (!colorCap) { pushHistory(); colorCap = true; }
      sys.color = e.target.value;
      persistState();
      renderCanvasSystems();
    });

    let notesCap = false;
    document.getElementById('sys-notes-input').addEventListener('input', function (e) {
      if (!notesCap) { pushHistory(); notesCap = true; }
      sys.notes = e.target.value;
      persistState();
    });

    dom.paneProps.querySelectorAll('[data-jump-node]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        selectSingleNode(btn.dataset.jumpNode, true);
      });
    });

    dom.paneProps.querySelectorAll('[data-jump-edge]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        selectEdge(btn.dataset.jumpEdge);
      });
    });

    document.getElementById('btn-sys-select-nodes').addEventListener('click', function () {
      ui.selectedSystemId = null;
      ui.selectedEdgeId = null;
      ui.selectedNodeIds = new Set(sys.nodeIds);
      renderAll();
    });

    document.getElementById('btn-sys-duplicate').addEventListener('click', function () {
      duplicateSystem(sys.id);
    });

    document.getElementById('btn-sys-dissolve').addEventListener('click', function () {
      dissolveSystem(sys.id);
    });
  }

  function renderEdgeInspector(edge) {
    const fromItem = getItem(edge.from);
    const toItem = getItem(edge.to);
    const rel = getRelationType(edge.relationTypeId);

    const relOptions = state.relationTypes.map(function (r) {
      return '<option value="' + escapeHtml(r.id) + '"' + (r.id === edge.relationTypeId ? ' selected' : '') + '>' + escapeHtml(r.name) + '</option>';
    }).join('');

    dom.paneProps.innerHTML = ''
      + '<div class="section-header-row">'
      + '<h3 class="section-heading">关系连线属性</h3>'
      + '<span class="count-pill">连线</span>'
      + '</div>'
      + '<div class="schema-card">'
      + '<div class="section-note">连接端点</div>'
      + '<div style="font-weight:600;font-size:12px;">' + escapeHtml(fromItem ? fromItem.title : '?') + ' → ' + escapeHtml(toItem ? toItem.title : '?') + '</div>'
      + '</div>'
      + '<div class="field-group">'
      + '<label class="field-label" for="edge-rel-select">关系种类</label>'
      + '<select id="edge-rel-select" class="field-select">' + relOptions + '</select>'
      + '</div>'
      + '<div class="field-group">'
      + '<label class="field-label" for="edge-dir-select">箭头方向</label>'
      + '<select id="edge-dir-select" class="field-select">'
      + '<option value="inherit"' + (edge.direction === null ? ' selected' : '') + '>跟随关系种类默认（' + directionLabel(rel ? rel.direction : 'forward') + '）</option>'
      + '<option value="forward"' + (edge.direction === 'forward' ? ' selected' : '') + '>单向（起点 → 终点）</option>'
      + '<option value="backward"' + (edge.direction === 'backward' ? ' selected' : '') + '>反向（终点 → 起点）</option>'
      + '<option value="both"' + (edge.direction === 'both' ? ' selected' : '') + '>双向（起点 ↔ 终点）</option>'
      + '<option value="none"' + (edge.direction === 'none' ? ' selected' : '') + '>无箭头（关联线）</option>'
      + '</select>'
      + '</div>'
      + '<div class="field-group">'
      + '<label class="field-label" for="edge-label-input">关系说明（双击连线编辑）</label>'
      + '<input id="edge-label-input" class="field-input" type="text" value="' + escapeHtml(edge.label) + '" placeholder="例如：消耗 20 / 前置条件">'
      + '</div>'
      + '<div class="field-group">'
      + '<label class="field-label" for="edge-notes-input">关系备注</label>'
      + '<textarea id="edge-notes-input" class="field-textarea" placeholder="记录交互条件、触发时机或约束">' + escapeHtml(edge.notes) + '</textarea>'
      + '</div>'
      + '<div class="action-bar">'
      + '<button id="btn-reverse-edge" class="btn-outline" type="button">交换方向</button>'
      + '<button id="btn-delete-edge" class="btn-danger-outline" type="button">删除连线</button>'
      + '</div>';

    document.getElementById('edge-rel-select').addEventListener('change', function (e) {
      if (hasDuplicateEdge(edge.from, edge.to, e.target.value, edge)) {
        e.target.value = edge.relationTypeId;
        return;
      }
      pushHistory();
      edge.relationTypeId = e.target.value;
      persistState();
      renderCanvasEdges();
      renderPropsPane();
    });

    document.getElementById('edge-dir-select').addEventListener('change', function (e) {
      pushHistory();
      edge.direction = e.target.value === 'inherit' ? null : e.target.value;
      persistState();
      renderCanvasEdges();
    });

    let labelCap = false;
    document.getElementById('edge-label-input').addEventListener('input', function (e) {
      if (!labelCap) { pushHistory(); labelCap = true; }
      edge.label = e.target.value;
      persistState();
      renderCanvasEdges();
    });

    let notesCap = false;
    document.getElementById('edge-notes-input').addEventListener('input', function (e) {
      if (!notesCap) { pushHistory(); notesCap = true; }
      edge.notes = e.target.value;
      persistState();
    });

    document.getElementById('btn-reverse-edge').addEventListener('click', function () {
      if (hasDuplicateEdge(edge.to, edge.from, edge.relationTypeId, edge)) return;
      pushHistory();
      const tmp = edge.from;
      edge.from = edge.to;
      edge.to = tmp;
      persistState();
      renderCanvasEdges();
      renderPropsPane();
      showToast('已交换连线方向');
    });

    document.getElementById('btn-delete-edge').addEventListener('click', function () {
      deleteEdge(edge.id);
    });
  }

  function renderMultiSelectionInspector() {
    const ids = Array.from(ui.selectedNodeIds);
    const placedIds = ids.filter(getInstance);
    const closureCheck = validateSystemClosure(placedIds);

    const groupButtons = '<button type="button" class="group-pick-btn" data-batch-group="">未分组</button>'
      + state.groups.map(function (g) {
        return '<button type="button" class="group-pick-btn" data-batch-group="' + escapeHtml(g.id) + '">'
          + '<span class="color-dot" style="background:' + escapeHtml(g.color) + '"></span>'
          + '<span>' + escapeHtml(groupName(g)) + '</span></button>';
      }).join('');

    const closureStatusHtml = closureCheck.ok
      ? '<p class="section-note" style="color:var(--success);">满足封闭性（内部关系 ' + closureCheck.edgeIds.length + ' 条，无外部跨界连线），可直接定义为系统。</p>'
      : '<p class="section-note" style="color:var(--danger);">' + escapeHtml(closureCheck.message) + '</p>';

    dom.paneProps.innerHTML = ''
      + '<div class="section-header-row"><h3 class="section-heading">' + selectionLabel(ids) + '</h3></div>'
      + (placedIds.length ? '<div class="schema-card">'
      + '<div class="section-header-row"><span class="section-heading">定义为系统</span></div>'
      + closureStatusHtml
      + '<button id="btn-multi-define-sys" class="primary-sm-btn" type="button" style="height:30px;">将所选定义为系统</button>'
      + '</div>' : '')
      + '<div class="field-group"><div class="field-label">批量设置分组（单选）</div><div class="group-picker-grid">' + groupButtons + '</div></div>'
      + '<div class="action-bar">'
      + '<button id="btn-batch-dup" class="btn-outline" type="button">复制所选</button>'
      + (placedIds.length ? '<button id="btn-batch-return" class="btn-outline" type="button">从画布移除</button>' : '')
      + '<button id="btn-batch-delete" class="btn-danger-outline" type="button">彻底删除胶囊</button>'
      + '</div>';

    document.getElementById('btn-multi-define-sys')?.addEventListener('click', function () {
      defineSystemFromIds(placedIds);
    });

    dom.paneProps.querySelectorAll('[data-batch-group]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const gid = btn.dataset.batchGroup || null;
        changeGroup(ids, gid);
      });
    });

    document.getElementById('btn-batch-dup').addEventListener('click', function () {
      duplicateNodes(placedIds.length > 0 ? placedIds : ids);
    });
    document.getElementById('btn-batch-return')?.addEventListener('click', function () {
      removeInstances(ids);
    });
    document.getElementById('btn-batch-delete').addEventListener('click', function () {
      deleteItems(ids);
    });
  }

  function renderCapsuleInspector(item) {
    const sys = getSystemOfNode(item.id);
    const uses = instancesOf(ownerId(item.id));
    const instanceLabel = item.placed
      ? '实例 ' + (uses.findIndex(n => n.id === item.id) + 1) + '/' + uses.length
      : '胶囊库 · ' + uses.length + ' 个实例';
    const groupPickerHtml = '<button type="button" class="group-pick-btn' + (!item.groupId ? ' is-active' : '') + '" data-pick-group="">未分组</button>'
      + state.groups.map(function (g) {
        return '<button type="button" class="group-pick-btn' + (item.groupId === g.id ? ' is-active' : '') + '" data-pick-group="' + escapeHtml(g.id) + '">'
          + '<span class="color-dot" style="background:' + escapeHtml(g.color) + '"></span>'
          + '<span>' + escapeHtml(groupName(g)) + '</span>'
          + '</button>';
      }).join('');

    const attrsHtml = item.attrs.length > 0
      ? item.attrs.map(function (a, idx) {
          return '<div class="attr-row" data-attr-idx="' + idx + '">'
            + '<input type="text" class="attr-key-input" value="' + escapeHtml(a.key) + '" placeholder="属性名">'
            + '<input type="text" class="attr-val-input" value="' + escapeHtml(a.value) + '" placeholder="属性值">'
            + '<button type="button" class="mini-icon-btn' + (a.pinned ? ' is-pinned' : '') + '" data-attr-pin="' + idx + '" title="' + (a.pinned ? '取消在胶囊表面显示' : '固定到胶囊表面显示') + '">'
            + '<svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M1.5 8s2.5-4.5 6.5-4.5S14.5 8 14.5 8s-2.5 4.5-6.5 4.5S1.5 8 1.5 8z"/><circle cx="8" cy="8" r="1.8"/></svg>'
            + '</button>'
            + '<button type="button" class="mini-icon-btn is-danger" data-attr-del="' + idx + '" title="删除属性">×</button>'
            + '</div>';
        }).join('')
      : '<div class="section-note">暂无自定义属性，点击右侧按钮添加。</div>';

    const relatedEdges = state.edges.filter(function (e) { return e.from === item.id || e.to === item.id; });
    const relatedHtml = relatedEdges.length > 0
      ? '<div class="related-edges-list">' + relatedEdges.map(function (e) {
          const rel = getRelationType(e.relationTypeId);
          const isOut = e.from === item.id;
          const other = getItem(isOut ? e.to : e.from);
          const arrow = isOut ? '→' : '←';
          return '<div class="related-edge-item">'
            + '<button type="button" class="related-edge-main" data-jump-edge="' + escapeHtml(e.id) + '" style="border:none;background:transparent;padding:0;flex:1;text-align:left;">'
            + '<span class="color-dot" style="background:' + escapeHtml(rel ? rel.color : '#64748b') + '"></span>'
            + '<span>' + escapeHtml(rel ? rel.name : '关系') + ' ' + arrow + ' ' + escapeHtml(other ? other.title : '?') + '</span>'
            + '</button>'
            + '<button type="button" class="mini-icon-btn is-danger" data-quick-del-edge="' + escapeHtml(e.id) + '" title="删除该连线">×</button>'
            + '</div>';
        }).join('') + '</div>'
      : '<div class="section-note">暂无关联连线。</div>';

    const sysCardHtml = sys
      ? '<div class="schema-card">'
        + '<div class="section-header-row">'
        + '<span class="section-note">所属系统</span>'
        + '<button type="button" class="mini-icon-btn" id="btn-jump-own-sys" style="width:auto;padding:0 6px;font-size:11px;color:var(--accent);">查看系统</button>'
        + '</div>'
        + '<div style="display:flex;align-items:center;gap:6px;font-weight:600;font-size:12px;">'
        + '<span class="color-dot" style="background:' + escapeHtml(sys.color) + '"></span>'
        + '<span>' + escapeHtml(sys.name) + '</span>'
        + '</div>'
        + '</div>'
      : '';

    dom.paneProps.innerHTML = ''
      + '<div class="section-header-row">'
      + '<h3 class="section-heading">胶囊属性</h3>'
      + '<span class="count-pill">' + instanceLabel + '</span>'
      + '</div>'
      + sysCardHtml
      + '<div class="field-group">'
      + (item.placed?'<label class="field-label">实例角色<input class="field-input" id="role-tag" placeholder="仅当前实例" value="'+escapeHtml(item.roleTag||'')+'"></label>':'')
      + '<label class="field-label" for="cap-title">胶囊名称</label>'
      + '<input id="cap-title" class="field-input" type="text" value="' + escapeHtml(item.title) + '">'
      + '</div>'
      + '<div class="field-group">'
      + '<div class="field-label"><span>所属分组（单选）</span><button type="button" class="mini-icon-btn" id="btn-goto-groups" style="width:auto;padding:0 6px;font-size:11px;">管理分组</button></div>'
      + '<div class="group-picker-grid">' + groupPickerHtml + '</div>'
      + '</div>'
      + '<div class="field-group">'
      + '<label class="field-label" for="cap-tags">标签 · 空格或逗号分隔</label>'
      + '<input id="cap-tags" class="field-input" type="text" placeholder="战斗 移动" value="' + escapeHtml(item.tags.join(' ')) + '">'
      + '</div><div class="field-group">'
      + '<label class="field-label" for="cap-summary">核心说明</label>'
      + '<textarea id="cap-summary" class="field-textarea">' + escapeHtml(item.summary) + '</textarea>'
      + '</div>'
      + '<div class="field-group">'
      + '<label class="field-label" for="cap-notes">备注</label>'
      + '<textarea id="cap-notes" class="field-textarea" style="min-height:48px;">' + escapeHtml(item.notes) + '</textarea>'
      + '</div>'
      + '<div class="divider-line"></div>'
      + '<div class="field-group">'
      + '<div class="section-header-row">'
      + '<h4 class="section-heading">自定义属性（点眼睛显露在胶囊上）</h4>'
      + '<button id="btn-add-attr" class="text-btn" type="button" style="height:24px;padding:0 8px;">+ 属性</button>'
      + '</div>'
      + '<div class="attrs-list">' + attrsHtml + '</div>'
      + '</div>'
      + '<div class="divider-line"></div>'
      + (item.placed ? '<div class="field-group">'
      + '<div class="section-header-row"><h4 class="section-heading">实例连线 (' + relatedEdges.length + ')</h4></div>'
      + relatedHtml
      + '</div>' : '')
      + '<div class="action-bar">'
      + (item.placed
          ? '<button id="btn-cap-return" class="btn-outline" type="button">从画布移除</button>'
          : '<button id="btn-cap-place" class="btn-outline" type="button">投放到画布</button>')
      + '<button id="cap-references" class="btn-outline" type="button">引用位置</button>'
      + '<button id="to-writing" class="btn-outline" type="button">关联文案</button>'
      + '<button id="to-behavior" class="btn-outline" type="button">状态与行为</button>'
      + (K.role(state,item) ? '<button id="to-mapping" class="btn-outline">操作映射</button>' : '')
      + '<button id="btn-cap-duplicate" class="btn-outline" type="button">复制</button>'
      + '<button id="btn-cap-delete" class="btn-danger-outline" type="button">彻底删除胶囊</button>'
      + '</div>';

    bindCapsuleInspectorEvents(item.id);
    document.getElementById('cap-references').onclick = () => workspace.references(ownerId(item.id));
    document.getElementById('to-writing').onclick = () => workspace.switchTo('writing', {
      temporary: true, visit: () => writingEditor.fromCapsule(ownerId(item.id))
    });
    document.getElementById('to-behavior').onclick = () => openBehavior(ownerId(item.id));
    const link = document.getElementById('to-mapping');
    if (link) link.onclick = () => K.show('gamepad',ownerId(item.id));
  }

  function bindCapsuleInspectorEvents(itemId) {
    const item = capsule(ownerId(itemId));
    if (!item) return;

    let historyCaptured;
    function ensureEditHistory() {
      if (!historyCaptured || historyCaptured !== history.past.at(-1)) {
        pushHistory();
        historyCaptured = history.past.at(-1);
      } else workspace.changed();
    }
    for (const el of document.querySelectorAll('#pane-props input,#pane-props textarea'))
      el.addEventListener('blur', () => { historyCaptured = null; });

    const jumpSysBtn = document.getElementById('btn-jump-own-sys');
    if (jumpSysBtn) {
      jumpSysBtn.addEventListener('click', function () {
        const sys = getSystemOfNode(itemId);
        if (sys) selectSystem(sys.id, true);
      });
    }

    document.getElementById('role-tag')?.addEventListener('change',e=>{
      pushHistory();getInstance(itemId).roleTag=e.target.value.trim();persistState();renderCanvasNodes();renderCanvasSystems();renderCanvasEdges();
    });
    document.getElementById('cap-title').addEventListener('input', function (e) {
      ensureEditHistory();
      item.title = e.target.value || '未命名胶囊';
      persistState();
      renderPool();
      renderCanvasNodes();
      renderCanvasSystems();
      renderCanvasEdges();
    });

    const tagInput = document.getElementById('cap-tags');
    tagInput.addEventListener('focus', () => { historyCaptured = false; });
    tagInput.addEventListener('input', () => {
      const tags = parseTags(tagInput.value);
      if (item.tags.join(' ') === tags.join(' ')) return;
      ensureEditHistory();
      item.tags = tags;
      persistState();
      renderPool();
    });
    tagInput.addEventListener('blur', () => {
      tagInput.value = item.tags.join(' ');
      historyCaptured = false;
    });

    document.getElementById('cap-summary').addEventListener('input', function (e) {
      ensureEditHistory();
      item.summary = e.target.value;
      persistState();
    });

    document.getElementById('cap-notes').addEventListener('input', function (e) {
      ensureEditHistory();
      item.notes = e.target.value;
      persistState();
    });

    document.getElementById('btn-goto-groups').addEventListener('click', function () {
      switchInspectorTab('groups');
    });

    dom.paneProps.querySelectorAll('[data-pick-group]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        changeGroup([item.id], btn.dataset.pickGroup || null);
      });
    });

    document.getElementById('btn-add-attr').addEventListener('click', function () {
      pushHistory();
      item.attrs.push({ key: '', value: '', pinned: true });
      persistState();
      renderPool();
      renderCapsuleInspector(getItem(itemId));
      const rows = dom.paneProps.querySelectorAll('.attr-key-input');
      if (rows.length) rows[rows.length - 1].focus();
    });

    const bindings = state.economy.ecBindings.filter(b => b.capsuleId === item.id);
    dom.paneProps.querySelectorAll('.attr-row').forEach(function (row) {
      const idx = Number(row.dataset.attrIdx);
      // Check the full name on blur so a prefix shared with a linked key can still be typed.
      row.querySelector('.attr-key-input').addEventListener(bindings.length ? 'change' : 'input', function (e) {
        const old = item.attrs[idx].key;
        const next = e.target.value.trim();
        const linked = bindings.filter(b => b.key === old);
        if (!linked.length && bindings.some(b => b.key === next)) {
          e.target.value = old;
          showToast('该名称已有数值关联，请使用其他属性名');
          return;
        }
        if (linked.length) {
          const local = state.levelDesign.objects.filter(o => o.capsuleId === item.id && Object.hasOwn(o.attrs || {}, old));
          if (!next || item.attrs.some((a, i) => i !== idx && a.key === next) ||
              (old !== next && local.some(o => Object.hasOwn(o.attrs, next)))) {
            e.target.value = old;
            showToast('关联属性的名称不能为空或与已有属性重复');
            return;
          }
          if (old === next) return;
          ensureEditHistory();
          for (const b of linked) b.key = next;
          for (const o of local) {
            const { [old]: value, ...rest } = o.attrs;
            o.attrs = { ...rest, [next]: value };
          }
          e.target.value = next;
        }
        ensureEditHistory();
        item.attrs[idx].key = e.target.value;
        persistState();
        renderCanvasNodes();
        renderCanvasSystems();
        renderCanvasEdges();
      });
      row.querySelector('.attr-val-input').addEventListener('input', function (e) {
        ensureEditHistory();
        item.attrs[idx].value = e.target.value;
        persistState();
        renderCanvasNodes();
        renderCanvasSystems();
        renderCanvasEdges();
      });
    });

    dom.paneProps.querySelectorAll('[data-attr-pin]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const idx = Number(btn.dataset.attrPin);
        pushHistory();
        item.attrs[idx].pinned = !item.attrs[idx].pinned;
        persistState();
        renderCanvasNodes();
        renderCanvasSystems();
        renderCanvasEdges();
        renderCapsuleInspector(getItem(itemId));
      });
    });

    dom.paneProps.querySelectorAll('[data-attr-del]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const idx = Number(btn.dataset.attrDel);
        if (bindings.some(b => b.key === item.attrs[idx].key)) {
          showToast('此属性用于数值推演，请先解除属性关联');
          return;
        }
        pushHistory();
        item.attrs.splice(idx, 1);
        persistState();
        renderAll();
      });
    });

    dom.paneProps.querySelectorAll('[data-jump-edge]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        selectEdge(btn.dataset.jumpEdge);
      });
    });

    dom.paneProps.querySelectorAll('[data-quick-del-edge]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        deleteEdge(btn.dataset.quickDelEdge);
      });
    });

    const btnReturn = document.getElementById('btn-cap-return');
    if (btnReturn) btnReturn.addEventListener('click', function () { removeInstances([itemId]); });

    const btnPlace = document.getElementById('btn-cap-place');
    if (btnPlace) btnPlace.addEventListener('click', function () { placeItemAtCenter(item.id); });

    document.getElementById('btn-cap-duplicate').addEventListener('click', function () {
      duplicateNodes([itemId]);
    });

    document.getElementById('btn-cap-delete').addEventListener('click', function () {
      deleteItems([item.id]);
    });
  }

  // ==================== Tab 2: Custom Groups ====================
  function renderGroupsPane() {
    let listHtml = '';
    state.groups.forEach(function (grp, idx) {
      const usageCount = state.items.filter(function (it) { return it.groupId === grp.id; }).length;
      listHtml += '<div class="schema-card" data-group-id="' + escapeHtml(grp.id) + '">'
        + '<div class="schema-card-top">'
        + '<input type="color" class="color-input-native grp-color-input" value="' + escapeHtml(grp.color) + '" title="分组颜色">'
        + '<input type="text" class="field-input grp-name-input" value="' + escapeHtml(grp.name) + '" ' + (grp.fixedRole ? 'readonly aria-label="固定分组"' : '') + ' placeholder="分组名称" style="padding:5px 7px;">'
        + '</div>'
        + '<div class="section-header-row">'
        + '<select aria-label="分组外形" class="compact-select group-shape">'+K.options([['capsule','默认胶囊'],['event','事件切角框'],['resource','资源徽章框'],['place','地点方框']],grp.shape)+'</select>'
        + '<span class="section-note">' + (grp.fixedRole ? '固定 · ' : '') + usageCount + ' 个胶囊</span>'
        + '<div style="display:flex;gap:4px;">'
        + '<button type="button" class="mini-icon-btn" data-grp-move="up" title="上移"' + (idx === 0 ? ' disabled' : '') + '>↑</button>'
        + '<button type="button" class="mini-icon-btn" data-grp-move="down" title="下移"' + (idx === state.groups.length - 1 ? ' disabled' : '') + '>↓</button>'
        + '<button type="button" class="mini-icon-btn is-danger" data-grp-del="1" ' + (grp.fixedRole ? 'hidden' : '') + ' title="删除该分组">×</button>'
        + '</div>'
        + '</div>'
        + '</div>';
    });

    dom.paneGroups.innerHTML = ''
      + '<div class="section-header-row">'
      + '<div><h3 class="section-heading">自定义分组</h3><p class="section-note">每个胶囊最多归属 1 个分组（当前 ' + state.groups.length + ' 组）</p></div>'
      + '<button id="btn-add-group" class="primary-sm-btn" type="button">+ 新增分组</button>'
      + '</div>'
      + '<div class="schema-list">' + (listHtml || '<div class="section-note">暂无自定义分组，点击右上角新增。</div>') + '</div>';

    document.getElementById('btn-add-group').addEventListener('click', function () {
      pushHistory();
      const idx = state.groups.length;
      state.groups.push({
        id: uid('grp'),
        name: '分组 ' + (idx + 1),
        color: COLOR_CYCLE[idx % COLOR_CYCLE.length]
      });
      persistState();
      renderAll();
      const inputs = dom.paneGroups.querySelectorAll('.grp-name-input');
      if (inputs.length) {
        inputs[inputs.length - 1].focus();
        inputs[inputs.length - 1].select();
      }
    });

    dom.paneGroups.querySelectorAll('.schema-card').forEach(function (card) {
      const gid = card.dataset.groupId;
      const grp = getGroup(gid);
      if (!grp) return;

      let colorCap = false;
      card.querySelector('.group-shape').onchange=e=>{pushHistory();grp.shape=e.target.value;persistState();renderAll()};
      card.querySelector('.grp-color-input').addEventListener('input', function (e) {
        if (!colorCap) { pushHistory(); colorCap = true; }
        grp.color = e.target.value;
        persistState();
        renderPool();
        renderCanvasNodes();
        renderCanvasFilterBar();
      });

      let nameCap = false;
      card.querySelector('.grp-name-input').addEventListener('input', function (e) {
        if (grp.fixedRole) return;
        if (!nameCap) { pushHistory(); nameCap = true; }
        grp.name = e.target.value || '未命名分组';
        persistState();
        renderPool();
        renderCanvasNodes();
        renderCanvasFilterBar();
      });

      card.querySelectorAll('[data-grp-move]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          const idx = getGroupIndex(gid);
          const swapIdx = btn.dataset.grpMove === 'up' ? idx - 1 : idx + 1;
          if (swapIdx < 0 || swapIdx >= state.groups.length) return;
          pushHistory();
          const tmp = state.groups[idx];
          state.groups[idx] = state.groups[swapIdx];
          state.groups[swapIdx] = tmp;
          persistState();
          renderAll();
        });
      });

      card.querySelector('[data-grp-del]').addEventListener('click', function () {
        if (grp.fixedRole) return;
        pushHistory();
        state.groups = state.groups.filter(function (g) { return g.id !== gid; });
        window.LD.clean(state.levelDesign, { groups: new Set([gid]) });
        state.items.forEach(function (it) {
          if (it.groupId === gid) it.groupId = null;
        });
        sanitizeUiSelection();
        persistState();
        renderAll();
        showToast('已删除分组，关联胶囊已转为未分组');
      });
    });
  }

  // ==================== Tab 3: Custom Relation Types ====================
  function mergeRelations() {
    const dialog = document.createElement('dialog'),
      types = state.relationTypes;
    dialog.className = 'merge-dialog';
    dialog.innerHTML = `<h3>批量归并关系种类</h3><p>勾选要归并的种类。归并后，原种类名称会写在已有说明前，关系方向保留。</p>
        <div>${types.map((t) => `<label><input type="checkbox" value="${escapeHtml(t.id)}"> ${escapeHtml(t.name)}</label>`).join('')}</div>
        <p>归入 <select class="compact-select" aria-label="目标关系种类">${K.options(
          types.map((t) => [t.id, t.name]),
          ui.activeRelationTypeId
        )}</select></p>
        <pre aria-live="polite"></pre><footer><button class="text-btn">取消</button><button class="primary-sm-btn">确认归并</button></footer>`;
    document.body.append(dialog);
    const [cancel, apply] = dialog.querySelectorAll('button');
    cancel.onclick = () => dialog.close();
    dialog.onclose = () => dialog.remove();
    function preview() {
      const target = dialog.querySelector('select').value;
      const src = new Set(
        [...dialog.querySelectorAll(':checked')]
          .filter((el) => el.tagName === 'INPUT')
          .map((el) => el.value)
      );
      const lines = [],
        seen = new Set(),
        changes = [];
      let conflict = src.has(target);
      if (conflict) lines.push('请选择未勾选的种类作为目标。');
      for (const edge of state.edges) {
        if (edge.relationTypeId !== target && !src.has(edge.relationTypeId)) continue;
        const key = JSON.stringify([edge.from, edge.to]),
          a = getItem(edge.from),
          b = getItem(edge.to);
        const old = getRelationType(edge.relationTypeId);
        const direction = getEffectiveDirection(edge, old);
        const arrow = { forward: '→', backward: '←', both: '↔' }[direction] || '—';
        const pair = [a, b].map(n => n.title + (n.roleTag ? '（' + n.roleTag + '）' : '')).join(' ' + arrow + ' ');
        if (seen.has(key)) {
          conflict = true;
          lines.push(pair + ' 将产生重复关系，请先调整关系或更换目标。');
        }
        seen.add(key);
        if (!src.has(edge.relationTypeId)) continue;
        const label = [old.name, edge.label].filter(Boolean).join(' · ');
        lines.push(
          pair +
            ' · ' +
            directionLabel(direction) +
            ' · ' +
            old.name +
            ' → ' +
            getRelationType(target).name +
            '\n  ' +
            (edge.label || '空') +
            ' → ' +
            label
        );
        changes.push(() => Object.assign(edge, { relationTypeId: target, label, direction }));
      }
      dialog.querySelector('pre').textContent = src.size
        ? ['将归并 ' + src.size + ' 种，涉及 ' + changes.length + ' 条关系', ...lines].join('\n')
        : '勾选后可在这里预览变化。';
      apply.disabled = conflict || !src.size;
      apply.onclick = () => {
        pushHistory();
        changes.forEach((fn) => fn());
        state.relationTypes = types.filter((t) => !src.has(t.id));
        ui.activeRelationTypeId = target;
        ui.canvasRelationFilter = null;
        persistState();
        dialog.close();
        renderAll();
      };
    }
    dialog.onchange = preview;
    preview();
    dialog.showModal();
  }

  function renderRelationsPane() {
    let listHtml = '';
    state.relationTypes.forEach(function (rel) {
      const usageCount = state.edges.filter(function (e) { return e.relationTypeId === rel.id; }).length;
      listHtml += '<div class="schema-card" data-rel-id="' + escapeHtml(rel.id) + '">'
        + '<div class="schema-card-top">'
        + '<input type="color" class="color-input-native rel-color-input" value="' + escapeHtml(rel.color) + '" title="连线颜色">'
        + '<input type="text" class="field-input rel-name-input" value="' + escapeHtml(rel.name) + '" placeholder="关系名称" style="padding:5px 7px;">'
        + '<button type="button" class="mini-icon-btn is-danger" data-rel-del="1" title="删除关系种类"' + (state.relationTypes.length <= 1 ? ' disabled' : '') + '>×</button>'
        + '</div>'
        + '<div class="schema-card-controls">'
        + '<select class="rel-dash-select" title="线型">'
        + '<option value="solid"' + (rel.dash === 'solid' ? ' selected' : '') + '>实线 ───</option>'
        + '<option value="dashed"' + (rel.dash === 'dashed' ? ' selected' : '') + '>虚线 - - -</option>'
        + '<option value="dotted"' + (rel.dash === 'dotted' ? ' selected' : '') + '>点线 · · ·</option>'
        + '</select>'
        + '<select class="rel-dir-select" title="默认方向">'
        + '<option value="forward"' + (rel.direction === 'forward' ? ' selected' : '') + '>单向 →</option>'
        + '<option value="both"' + (rel.direction === 'both' ? ' selected' : '') + '>双向 ↔</option>'
        + '<option value="none"' + (rel.direction === 'none' ? ' selected' : '') + '>无箭头 —</option>'
        + '</select>'
        + '</div>'
        + '<div class="section-header-row">'
        + '<span class="section-note">画布使用：' + usageCount + ' 条</span>'
        + '<button type="button" class="mini-icon-btn" data-rel-use="1" style="width:auto;padding:0 8px;font-size:11px;' + (ui.activeRelationTypeId === rel.id ? 'color:#2563eb;font-weight:600;' : '') + '">'
        + (ui.activeRelationTypeId === rel.id ? '当前默认' : '设为默认')
        + '</button>'
        + '</div>'
        + '</div>';
    });

    dom.paneRelations.innerHTML = ''
      + '<div class="section-header-row">'
      + '<div><h3 class="section-heading">关系种类（' + state.relationTypes.length + '）</h3><p class="section-note">双击连线可单独填写关系说明。</p></div>'
      + '<button id="btn-add-rel" class="primary-sm-btn" type="button">+ 新增种类</button>'
      + '</div>'
      + '<div class="schema-list">' + listHtml + '</div>';

    const merge=document.createElement('button');
    merge.className='text-btn';merge.id='merge-types';merge.textContent='批量归并关系种类…';
    merge.onclick=mergeRelations;
    dom.paneRelations.querySelector('.schema-list').before(merge);
    document.getElementById('btn-add-rel').addEventListener('click', function () {
      pushHistory();
      const idx = state.relationTypes.length;
      const newRel = {
        id: uid('rel'),
        name: '新关系 ' + (idx + 1),
        color: COLOR_CYCLE[idx % COLOR_CYCLE.length],
        dash: 'solid',
        direction: 'forward'
      };
      state.relationTypes.push(newRel);
      ui.activeRelationTypeId = newRel.id;
      persistState();
      renderAll();
      const inputs = dom.paneRelations.querySelectorAll('.rel-name-input');
      if (inputs.length) {
        inputs[inputs.length - 1].focus();
        inputs[inputs.length - 1].select();
      }
    });

    dom.paneRelations.querySelectorAll('.schema-card').forEach(function (card) {
      const rid = card.dataset.relId;
      const rel = state.relationTypes.find(function (r) { return r.id === rid; });
      if (!rel) return;

      let colorCap = false;
      card.querySelector('.rel-color-input').addEventListener('input', function (e) {
        if (!colorCap) { pushHistory(); colorCap = true; }
        rel.color = e.target.value;
        persistState();
        renderTopbarControls();
        renderCanvasFilterBar();
        renderCanvasEdges();
      });

      let nameCap = false;
      card.querySelector('.rel-name-input').addEventListener('input', function (e) {
        if (!nameCap) { pushHistory(); nameCap = true; }
        rel.name = e.target.value || '未命名关系';
        persistState();
        renderTopbarControls();
        renderCanvasFilterBar();
        renderCanvasEdges();
      });

      card.querySelector('.rel-dash-select').addEventListener('change', function (e) {
        pushHistory();
        rel.dash = e.target.value;
        persistState();
        renderCanvasFilterBar();
        renderCanvasEdges();
      });

      card.querySelector('.rel-dir-select').addEventListener('change', function (e) {
        pushHistory();
        rel.direction = e.target.value;
        persistState();
        renderCanvasEdges();
      });

      card.querySelector('[data-rel-use]').addEventListener('click', function () {
        ui.activeRelationTypeId = rid;
        renderTopbarControls();
        renderRelationsPane();
      });

      card.querySelector('[data-rel-del]').addEventListener('click', function () {
        if (state.relationTypes.length <= 1) return;
        pushHistory();
        state.relationTypes = state.relationTypes.filter(function (r) { return r.id !== rid; });
        const fallbackId = state.relationTypes[0].id;
        state.edges.forEach(function (e) {
          if (e.relationTypeId === rid) e.relationTypeId = fallbackId;
        });
        sanitizeUiSelection();
        persistState();
        renderAll();
        showToast('已删除关系种类，原连线已切换为「' + state.relationTypes[0].name + '」');
      });
    });
  }

  // ==================== Tab 4: Systems Directory ====================
  function renderSystemsPane() {
    syncSystemsIntegrity();
    let listHtml = '';
    state.systems.forEach(function (sys) {
      const names = sys.nodeIds.map(function (nid) {
        const it = getItem(nid);
        return it ? it.title : '?';
      }).join('、');

      listHtml += '<div class="schema-card" data-sys-card="' + escapeHtml(sys.id) + '">'
        + '<div class="section-header-row">'
        + '<div style="display:flex;align-items:center;gap:6px;font-weight:600;">'
        + '<span class="color-dot" style="background:' + escapeHtml(sys.color) + '"></span>'
        + '<span>' + escapeHtml(sys.name) + '</span>'
        + '</div>'
        + '<span class="count-pill">' + sys.nodeIds.length + ' 实例 · ' + sys.edgeIds.length + ' 关系</span>'
        + '</div>'
        + '<p class="section-note">' + escapeHtml(names) + '</p>'
        + '<div class="action-bar">'
        + '<button type="button" class="btn-outline" data-sys-locate="' + escapeHtml(sys.id) + '">定位并编辑</button>'
        + '<button type="button" class="btn-danger-outline" data-sys-dissolve="' + escapeHtml(sys.id) + '">解散</button>'
        + '</div>'
        + '</div>';
    });

    dom.paneSystems.innerHTML = ''
      + '<div class="section-header-row">'
      + '<div><h3 class="section-heading">已定义系统（' + state.systems.length + '）</h3>'
      + '<p class="section-note">左键在画布框选一批封闭的胶囊（不与外部胶囊有连线）即可定义为系统。</p></div>'
      + '</div>'
      + '<div class="schema-list">' + (listHtml || '<div class="inspector-empty"><p>尚未定义任何系统。</p><p>左键在画布上框选一批胶囊后，点击底部「定义为系统」。</p></div>') + '</div>';

    dom.paneSystems.querySelectorAll('[data-sys-locate]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        locateSystemOnCanvas(btn.dataset.sysLocate);
      });
    });

    dom.paneSystems.querySelectorAll('[data-sys-dissolve]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        dissolveSystem(btn.dataset.sysDissolve);
      });
    });
  }

  // ==================== Core Actions ====================
  function selectSingleNode(id, openProps) {
    clearClosureViolation();
    ui.selectedEdgeId = null;
    ui.selectedSystemId = null;
    ui.selectedNodeIds.clear();
    if (id) ui.selectedNodeIds.add(id);
    if (openProps && ui.activeTab !== 'props') ui.activeTab = 'props';
    syncInspectorTabsVisual();
    renderPool();
    renderCanvasNodes();
    renderCanvasSystems();
    renderCanvasEdges();
    renderInspector();
  }

  function selectEdge(edgeId) {
    clearClosureViolation();
    ui.selectedNodeIds.clear();
    ui.selectedSystemId = null;
    ui.selectedEdgeId = edgeId;
    if (ui.activeTab !== 'props') ui.activeTab = 'props';
    syncInspectorTabsVisual();
    renderPool();
    renderCanvasNodes();
    renderCanvasSystems();
    renderCanvasEdges();
    renderInspector();
  }

  function selectSystem(sysId, openProps) {
    clearClosureViolation();
    ui.selectedNodeIds.clear();
    ui.selectedEdgeId = null;
    ui.selectedSystemId = sysId;
    if (openProps && ui.activeTab !== 'props') ui.activeTab = 'props';
    syncInspectorTabsVisual();
    renderPool();
    renderCanvasNodes();
    renderCanvasSystems();
    renderCanvasEdges();
    renderInspector();
  }

  function clearSelection() {
    clearClosureViolation();
    ui.selectedNodeIds.clear();
    ui.selectedEdgeId = null;
    ui.selectedSystemId = null;
    renderPool();
    renderCanvasNodes();
    renderCanvasSystems();
    renderCanvasEdges();
    renderInspector();
  }

  function newGroupId() {
    return getGroup(ui.poolGroupFilter)?.id || null;
  }

  function createNewCapsule(placeOnCanvas, worldPos, groupId = newGroupId()) {
    pushHistory();
    const id = uid('cap');
    state.items.unshift({ id, title: '新胶囊', groupId, summary: '', notes: '', tags: [], attrs: [] });
    const selection = placeOnCanvas ? addInstance(id, worldPos.x, worldPos.y) : id;
    ui.collapsed.delete(groupId || '');
    workspace.reveal('right');
    ui.poolSearch = dom.poolSearch.value = '';
    persistState();
    selectSingleNode(selection, true);
    dom.poolList.querySelector('.is-selected')?.scrollIntoView({ block: 'nearest' });
    const title = document.getElementById('cap-title');
    if (title) { title.focus(); title.select(); }
    showToast(placeOnCanvas ? '已在画布创建新胶囊' : '已在胶囊库创建新胶囊');
  }

  function selectionData(ids) {
    const selected = new Set(ids);
    return clone({
      items: ownerIds(ids).map(capsule).filter(Boolean),
      instances: ids.map(getInstance).filter(Boolean),
      edges: state.edges.filter(e => selected.has(e.from) && selected.has(e.to))
    });
  }

  // Copy each source concept once, then rebuild the selected subgraph independently.
  function copyGraph(data, dx, dy) {
    const owners = new Map(), nodes = new Map(), edgeIds = [];
    for (const src of data.items) {
      const id = uid('cap');
      owners.set(src.id, id);
      state.items.push({ ...clone(src), id, groupId: getGroup(src.groupId)?.id || null });
    }
    for (const n of data.instances) {
      nodes.set(n.id, addInstance(owners.get(n.capsuleId), n.x + dx, n.y + dy));
      if(n.roleTag)getInstance(nodes.get(n.id)).roleTag=n.roleTag;
    }
    for (const e of data.edges) {
      const id = uid('edge');
      state.edges.push({ ...clone(e), id, from: nodes.get(e.from), to: nodes.get(e.to),
        relationTypeId: getRelationType(e.relationTypeId).id });
      edgeIds.push(id);
    }
    K.copyBindings(state, owners);
    return { nodeIds: [...nodes.values()], capsuleIds: [...owners.values()], edgeIds };
  }

  function insertCopies(data, dx, dy) {
    if (!data.items.length) return [];
    pushHistory();
    const { nodeIds, capsuleIds } = copyGraph(data, dx, dy);
    const selection = nodeIds.length ? nodeIds : capsuleIds;
    ui.selectedEdgeId = ui.selectedSystemId = null;
    ui.selectedNodeIds = new Set(selection);
    clearClosureViolation();
    persistState();
    renderAll();
    showToast('已复制 ' + capsuleIds.length + ' 枚胶囊');
    return selection;
  }

  function duplicateNodes(ids, dx = 40, dy = 40) {
    return insertCopies(selectionData(ids), dx, dy);
  }

  function copySelectedToClipboard() {
    const ids = [...ui.selectedNodeIds].filter(getInstance);
    if (!ids.length) return;
    ui.clipboard = { data: selectionData(ids), offset: 40 };
    showToast('已复制 ' + ids.length + ' 个实例，按 Ctrl/Cmd+V 粘贴');
  }

  function pasteFromClipboard() {
    if (!ui.clipboard) return;
    const { data, offset } = ui.clipboard;
    insertCopies(data, offset, offset);
    ui.clipboard.offset += 40;
  }

  function placeItemAt(id, worldX, worldY) {
    if (!capsule(id)) return;
    pushHistory();
    const instance = addInstance(id, worldX, worldY);
    persistState();
    selectSingleNode(instance, true);
  }

  function placeItemAtCenter(id) {
    const center = getViewportCenterWorld();
    const placedCount = state.instances.length;
    const jitterX = ((placedCount % 5) - 2) * 36;
    const jitterY = ((Math.floor(placedCount / 5) % 4) - 1.5) * 32;
    placeItemAt(id, center.x - 80 + jitterX, center.y - 22 + jitterY);
  }

  function locateNodeOnCanvas(id, remember = true) {
    const nodes = instancesOf(id);
    if (!nodes.length) return;
    const index = (nodes.findIndex(n => n.id === ui.locations.get(id)) + 1) % nodes.length;
    const item = nodes[index];
    ui.locations.set(id, item.id);
    const rect = dom.canvasViewport.getBoundingClientRect();
    state.viewport.x = rect.width / 2 - (item.x + 80) * state.viewport.zoom;
    state.viewport.y = rect.height / 2 - (item.y + 22) * state.viewport.zoom;
    applyViewportTransform();
    if (remember) persistState();
    selectSingleNode(item.id, true);
    const sys = getSystemOfNode(item.id);
    showToast(capsule(id).title + ' · ' + (index + 1) + '/' + nodes.length + (sys ? ' · ' + sys.name : ''));
  }

  function locateSystemOnCanvas(sysId, remember = true) {
    const sys = getSystem(sysId);
    if (!sys) return;
    const b = computeSystemBounds(sys);
    if (b) {
      const rect = dom.canvasViewport.getBoundingClientRect();
      state.viewport.x = rect.width / 2 - (b.x + b.w / 2) * state.viewport.zoom;
      state.viewport.y = rect.height / 2 - (b.y + b.h / 2) * state.viewport.zoom;
      applyViewportTransform();
      if (remember) persistState();
    }
    selectSystem(sysId, true);
  }

  function removeInstances(ids, prompt = '') {
    const removed = new Set(ids.filter(getInstance));
    if (!removed.size) return;
    if (!prepareRemoval(lostSystems(removed), prompt)) return;
    discardInstances(removed);
    showToast('已从画布移除 ' + removed.size + ' 个实例');
  }

  function discardInstances(removed) {
    state.instances = state.instances.filter(n => !removed.has(n.id));
    state.edges = state.edges.filter(e => !removed.has(e.from) && !removed.has(e.to));
    syncSystemsIntegrity();
    clearClosureViolation();
    sanitizeUiSelection();
    persistState();
    workspace.changed();
    renderAll();
  }

  function deleteItems(ids) {
    const owners = new Set(ownerIds(ids));
    const removed=new Set(state.instances.filter(n=>owners.has(n.capsuleId)).map(n=>n.id));
    const refs = window.EC.capsuleUsage(state.economy, owners);
    if (refs.length) {
      const m = window.EC.byId(state);
      alert('这些胶囊仍用于数值推演，请先在数值推演中解除引用。\n' +
        refs.map(([k, row]) => window.EC.labels[k] + ' · ' + window.EC.display(m, k, row)).join('\n'));
      return;
    }
    const impact=referenceImpact(lostSystems(removed),owners);
    if (!owners.size || !K.beforeChange(state, [...owners], undefined, pushHistory,impact.lines)) return;
    impact.apply();
    state.items = state.items.filter(it => !owners.has(it.id));
    const nodes = state.instances.filter(n => owners.has(n.capsuleId));
    discardInstances(new Set(nodes.map(n => n.id)));
    showToast('已彻底删除 ' + owners.size + ' 枚胶囊');
  }

  function hasDuplicateEdge(from, to, type, current) {
    const exists = state.edges.some(e => e !== current && e.from === from && e.to === to && e.relationTypeId === type);
    if (exists) showToast('这两个实例间已存在同类型的连线');
    return exists;
  }

  function createEdge(fromId, toId) {
    if (!getInstance(fromId) || !getInstance(toId) || fromId === toId) return null;
    const relId = ui.activeRelationTypeId || (state.relationTypes[0] && state.relationTypes[0].id);
    if (!relId) return null;

    // Enforce System Closure Invariant on edge creation
    const sysFrom = getSystemOfNode(fromId);
    const sysTo = getSystemOfNode(toId);
    if (sysFrom !== sysTo) {
      const itemA = getItem(fromId);
      const itemB = getItem(toId);
      const msg = sysFrom && sysTo
        ? '无法跨系统连线：「' + (itemA ? itemA.title : '') + '」（系统：' + sysFrom.name + '）与「' + (itemB ? itemB.title : '') + '」（系统：' + sysTo.name + '）属于不同系统。'
        : '无法建立跨边界连线：系统「' + (sysFrom || sysTo).name + '」内的胶囊不能与外部胶囊建立关系，请先解散系统。';
      showToast(msg);
      return null;
    }

    if (hasDuplicateEdge(fromId, toId, relId)) return null;

    pushHistory();
    const edge = {
      id: uid('edge'),
      from: fromId,
      to: toId,
      relationTypeId: relId,
      label: '',
      direction: null,
      notes: ''
    };
    state.edges.push(edge);
    syncSystemsIntegrity();
    persistState();
    selectEdge(edge.id);
    const rel = getRelationType(relId);
    showToast('已建立「' + (rel ? rel.name : '关系') + '」连线');
    return edge;
  }

  function deleteEdge(edgeId) {
    if (!getEdge(edgeId)) return;
    pushHistory();
    state.edges = state.edges.filter(function (e) { return e.id !== edgeId; });
    if (ui.selectedEdgeId === edgeId) ui.selectedEdgeId = null;
    clearClosureViolation();
    syncSystemsIntegrity();
    persistState();
    renderAll();
    showToast('已删除连线');
  }

  function layoutSystems() {
    if (!state.instances.length) return showToast('画布上还没有实例');
    const keep = document.getElementById('keep-layout').checked;
    const outside = state.instances.filter((n) => !getSystemOfNode(n.id)).map((n) => n.id);
    const boxes = [...state.systems];
    if (outside.length) boxes.push({ nodeIds: outside });
    pushHistory();
    let x = 60,
      y = 80,
      rowHeight = 0;
    for (const box of boxes) {
      const nodes = box.nodeIds.map(getInstance);
      if (!keep || !box.id) {
        const pending = new Set(box.nodeIds);
        const arcs = state.edges
          .filter((e) => pending.has(e.from) && pending.has(e.to))
          .map((e) => {
            const dir = getEffectiveDirection(e, getRelationType(e.relationTypeId));
            return dir === 'forward' ? [e.from, e.to] : dir === 'backward' ? [e.to, e.from] : null;
          })
          .filter(Boolean);
        let left = 0;
        while (pending.size) {
          const blocked = new Set(arcs.filter(([a]) => pending.has(a)).map(([, b]) => b));
          const layer = [...pending].filter((id) => !blocked.has(id));
          // Break a cycle deterministically, retaining all its members and edges.
          if (!layer.length) layer.push(pending.values().next().value);
          let top = 0,
            w = 0;
          for (const id of layer) {
            const r = getNodeRectWorld(id);
            Object.assign(getInstance(id), { x: left, y: top });
            top += r.h + 58;
            w = Math.max(w, r.w);
            pending.delete(id);
          }
          left += w + 154;
        }
      }
      const b = computeSystemBounds(box);
      if (x > 60 && x + b.w > 2100) {
        x = 60;
        y += rowHeight + 110;
        rowHeight = 0;
      }
      for (const n of nodes) {
        n.x += x - b.x;
        n.y += y - b.y;
      }
      rowHeight = Math.max(rowHeight, b.h);
      x += b.w + 104;
    }
    renderAll();
    fitView();
    showToast('已按系统整理');
  }

  function autoLayoutByGroup() {
    const placed = canvasItems();
    if (placed.length === 0) {
      showToast('画布上还没有胶囊可整理');
      return;
    }
    pushHistory();

    const buckets = state.groups.map(function (g) { return { id: g.id, items: [] }; });
    const unassigned = { id: null, items: [] };

    placed.forEach(function (it) {
      const b = buckets.find(function (x) { return x.id === it.groupId; });
      if (b) b.items.push(it);
      else unassigned.items.push(it);
    });
    if (unassigned.items.length > 0) buckets.push(unassigned);

    const nonEmpty = buckets.filter(function (b) { return b.items.length > 0; });
    let curY = 80;

    nonEmpty.forEach(function (bucket) {
      const maxCols = 4;
      const colStep = 250;
      const rowStep = 92;
      bucket.items.forEach(function (it, i) {
        const col = i % maxCols;
        const row = Math.floor(i / maxCols);
        const n = getInstance(it.id);
        n.x = snapVal(80 + col * colStep, ui.snapToGrid);
        n.y = snapVal(curY + row * rowStep, ui.snapToGrid);
      });
      const rowsUsed = Math.ceil(bucket.items.length / maxCols);
      curY += rowsUsed * rowStep + 56;
    });

    persistState();
    renderAll();
    fitView();
    showToast('已按分组排布画布胶囊');
  }

  function fitView() {
    const placed = canvasItems();
    const rect = dom.canvasViewport.getBoundingClientRect();
    if (placed.length === 0 || rect.width === 0 || rect.height === 0) {
      state.viewport = { x: 80, y: 80, zoom: 1 };
      applyViewportTransform();
      return;
    }

    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    placed.forEach(function (it) {
      const nr = getNodeRectWorld(it.id);
      const w = nr ? nr.w : 180;
      const h = nr ? nr.h : 44;
      minX = Math.min(minX, it.x);
      minY = Math.min(minY, it.y);
      maxX = Math.max(maxX, it.x + w);
      maxY = Math.max(maxY, it.y + h);
    });

    const pad = 96;
    const contentW = Math.max(100, maxX - minX);
    const contentH = Math.max(100, maxY - minY);
    const zoom = clamp(Math.min((rect.width - pad * 2) / contentW, (rect.height - pad * 2) / contentH), 0.3, 1.35);

    state.viewport.zoom = zoom;
    state.viewport.x = (rect.width - contentW * zoom) / 2 - minX * zoom;
    state.viewport.y = (rect.height - contentH * zoom) / 2 - minY * zoom;
    applyViewportTransform();
    persistState();
  }

  function setMode(mode) {
    ui.mode = mode;
    if (mode !== 'connect') {
      ui.connectSourceId = null;
    }
    renderTopbarControls();
    renderCanvasNodes();
  }

  const cancelGraphGestures = [];
  function setupPoolInteractions() {
    let pointer = null, over = null, lastClick = null;
    const groupAt = e => document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-library-group]');
    function reset() {
      over?.classList.remove('is-drop-target');
      over = pointer = null;
      dom.dragGhost.hidden = true;
    }
    cancelGraphGestures.push(reset);
    // An intervening action in the other pane ends a possible double-click on a library card.
    window.addEventListener('pointerdown', e => {
      if (lastClick && !dom.poolList.contains(e.target)) lastClick = null;
    }, true);
    window.addEventListener('pointercancel', reset);
    window.addEventListener('blur', reset);
    window.addEventListener('keydown', e => { if (e.key === 'Escape') reset(); });
    dom.poolList.addEventListener('pointerdown', e => {
      if (e.button !== 0 || e.target.closest('button')) return;
      const card = e.target.closest('.pool-capsule');
      if (!card) return;
      const id = card.dataset.itemId;
      const ids = ui.selectedNodeIds.has(id) ? [...ui.selectedNodeIds] : [id];
      pointer = { id, ids, x: e.clientX, y: e.clientY, dragging: false };
    });
    window.addEventListener('pointermove', e => {
      if (!pointer) return;
      const { id, ids, x, y } = pointer;
      if (!pointer.dragging && Math.hypot(e.clientX - x, e.clientY - y) <= 6) return;
      pointer.dragging = true;
      over?.classList.remove('is-drop-target');
      over = groupAt(e);
      over?.classList.add('is-drop-target');
      const it = capsule(id);
      if (!it) return reset();
      dom.dragGhost.textContent = over && ids.length > 1 ? ids.length + ' 枚胶囊' : it.title;
      dom.dragGhost.style.borderColor = getGroup(it.groupId)?.color || '#2563eb';
      dom.dragGhost.hidden = false;
      dom.dragGhost.style.left = e.clientX + 'px';
      dom.dragGhost.style.top = e.clientY + 'px';
      const bounds = dom.poolList.getBoundingClientRect();
      if (e.clientX >= bounds.left && e.clientX <= bounds.right) {
        if (e.clientY < bounds.top + 30) dom.poolList.scrollTop -= 12;
        if (e.clientY > bounds.bottom - 30) dom.poolList.scrollTop += 12;
      }
    });
    window.addEventListener('pointerup', e => {
      if (!pointer) return;
      const { id, ids, dragging } = pointer;
      reset();
      if (dragging) {
        lastClick = null;
        if (K.crossPane('graph', id, e) || !workspace.canChange('graph')) return;
        const target = groupAt(e);
        if (target) return changeGroup(ids, target.dataset.libraryGroup || null);
        const vp = dom.canvasViewport.getBoundingClientRect();
        if (e.clientX >= vp.left && e.clientX <= vp.right && e.clientY >= vp.top && e.clientY <= vp.bottom) {
          const pos = screenToWorld(e.clientX, e.clientY);
          placeItemAt(id, pos.x - 80, pos.y - 20);
        }
      } else if (e.shiftKey || e.metaKey || e.ctrlKey) {
        lastClick = null;
        clearClosureViolation();
        ui.selectedEdgeId = ui.selectedSystemId = null;
        if ([...ui.selectedNodeIds].some(getInstance)) ui.selectedNodeIds.clear();
        if (ui.selectedNodeIds.has(id)) ui.selectedNodeIds.delete(id);
        else ui.selectedNodeIds.add(id);
        switchInspectorTab('props');
        renderAll();
      } else if (lastClick?.id === id && e.timeStamp - lastClick.time < 400) {
        lastClick = null;
        if (instancesOf(id).length) locateNodeOnCanvas(id);
        else if (workspace.canChange('graph')) placeItemAtCenter(id);
      } else {
        lastClick = { id, time: e.timeStamp };
        selectSingleNode(id, true);
      }
    });
    dom.poolList.addEventListener('click', e => {
      const button = e.target.closest('button');
      if (!button) return;
      lastClick = null;
      const group = button.closest('[data-library-group]').dataset.libraryGroup;
      if (button.hasAttribute('data-add-in-group')) createNewCapsule(false, null, group || null);
      else if (button.hasAttribute('data-toggle-group')) {
        if (ui.collapsed.has(group)) ui.collapsed.delete(group);
        else ui.collapsed.add(group);
        renderPool();
      } else {
        const id = button.closest('.pool-capsule').dataset.itemId;
        if (button.dataset.poolAction === 'place') placeItemAtCenter(id);
        else locateNodeOnCanvas(id);
      }
    });
  }

  // ==================== Interactions: Canvas (Right-drag Pan, Left-drag Marquee, Drag, Connect) ====================
  function setupCanvasInteractions() {
    let interaction = null;
    const zone = document.getElementById('remove-zone');
    const hitsZone = e => {
      const box = zone.getBoundingClientRect();
      return !zone.hidden && e.clientX >= box.left && e.clientX <= box.right &&
        e.clientY >= box.top && e.clientY <= box.bottom;
    };
    for (const event of ['pointerover', 'pointerout']) {
      dom.nodesLayer.addEventListener(event, e => {
        const badge = e.target.closest('.instance-count');
        if (!badge || (e.relatedTarget instanceof Node && badge.contains(e.relatedTarget))) return;
        const id = badge.closest('.capsule-node').dataset.capsuleId;
        for (const el of nodeElementCache.values()) {
          if (el.dataset.capsuleId === id) el.classList.toggle('is-peer', event === 'pointerover');
        }
      });
    }
    function cancelMove() {
      if (interaction?.type !== 'drag-nodes') return;
      ui.dragPositions.clear();
      interaction = null;
      zone.hidden = true;
      renderAll();
    }
    cancelGraphGestures.push(() => {
      ui.connectSourceId = null;
      ui.dragPositions.clear();
      dom.marqueeBox.hidden = dom.draftEdge.hidden = zone.hidden = true;
      dom.canvasViewport.classList.remove('is-dragging-edge', 'is-panning');
      nodeElementCache.get(interaction?.hoverTargetId)?.classList.remove('is-connect-target');
      interaction = null;
    });
    window.addEventListener('pointercancel', cancelMove);
    window.addEventListener('blur', cancelMove);
    window.addEventListener('keydown', e => {
      if (interaction?.type !== 'drag-nodes') return;
      if (e.key === 'Escape') cancelMove();
      else if (['Delete', 'Backspace'].includes(e.key) || e.metaKey || e.ctrlKey) {
        e.preventDefault();
        e.stopPropagation();
      }
    }, true);

    dom.canvasViewport.addEventListener('pointerdown', function (e) {
      hideContextMenu();
      hideIoMenu();

      // Right mouse button (2), Middle mouse button (1), or Space+Left -> Pan
      if (e.button === 2 || e.button === 1 || (e.button === 0 && ui.spacePressed)) {
        if (e.button === 1 || ui.spacePressed) e.preventDefault();
        interaction = {
          type: 'pan',
          button: e.button,
          startX: e.clientX,
          startY: e.clientY,
          origPanX: state.viewport.x,
          origPanY: state.viewport.y,
          moved: false
        };
        return;
      }

      if (e.button !== 0) return;

      // 1. Inline delete button on selected edge
      const delEdgeBtn = e.target.closest('[data-edge-delete]');
      if (delEdgeBtn) {
        if (!workspace.canChange('graph')) return;
        e.stopPropagation();
        deleteEdge(delEdgeBtn.getAttribute('data-edge-delete'));
        return;
      }

      // 2. Port drag -> create edge
      const portEl = e.target.closest('.node-port');
      if (portEl) {
        if (!workspace.canChange('graph')) return;
        e.stopPropagation();
        const nodeEl = portEl.closest('.capsule-node');
        const fromId = nodeEl.dataset.nodeId;
        interaction = {
          type: 'drag-edge',
          fromId: fromId,
          hoverTargetId: null
        };
        dom.canvasViewport.classList.add('is-dragging-edge');
        dom.draftEdge.setAttribute('marker-end', 'url(#arrow-draft)');
        dom.draftEdge.hidden = false;
        updateDraftEdge(fromId, e.clientX, e.clientY);
        return;
      }

      // 3. Node click / drag / Alt+drag duplicate
      const nodeEl = e.target.closest('.capsule-node');
      if (nodeEl) {
        e.stopPropagation();
        const nodeId = nodeEl.dataset.nodeId;
        if (workspace.locked('graph')) {
          selectSingleNode(nodeId, true);
          interaction = { type: 'reference', nodeId };
          return;
        }

        if (ui.mode === 'connect') {
          if (!ui.connectSourceId) {
            ui.connectSourceId = nodeId;
            renderTopbarControls();
            renderCanvasNodes();
          } else if (ui.connectSourceId === nodeId) {
            ui.connectSourceId = null;
            renderTopbarControls();
            renderCanvasNodes();
          } else {
            createEdge(ui.connectSourceId, nodeId);
            ui.connectSourceId = null;
            renderTopbarControls();
            renderCanvasNodes();
          }
          return;
        }

        // Alt/Option + Drag duplicates selected or hovered node and drags copies immediately
        if (e.altKey) {
          const toDup = ui.selectedNodeIds.has(nodeId)
            ? Array.from(ui.selectedNodeIds).filter(getInstance)
            : [nodeId];
          const newIds = duplicateNodes(toDup, 0, 0);
          const origins = Object.create(null);
          newIds.forEach(function (id) {
            const it = getItem(id);
            origins[id] = { x: it.x, y: it.y };
          });
          interaction = {
            type: 'drag-nodes',
            startWorld: screenToWorld(e.clientX, e.clientY),
            dragIds: newIds,
            origins: origins,
            moved: true,
            historyAlreadyPushed: true
          };
          return;
        }

        if (e.shiftKey) {
          clearClosureViolation();
          if ([...ui.selectedNodeIds].some(id => !getInstance(id))) ui.selectedNodeIds.clear();
          ui.selectedEdgeId = null;
          ui.selectedSystemId = null;
          if (ui.selectedNodeIds.has(nodeId)) ui.selectedNodeIds.delete(nodeId);
          else ui.selectedNodeIds.add(nodeId);
          renderPool();
          renderCanvasNodes();
          renderCanvasSystems();
          renderCanvasEdges();
          renderInspector();
        } else if (!ui.selectedNodeIds.has(nodeId)) {
          selectSingleNode(nodeId, true);
        }

        const dragIds = Array.from(ui.selectedNodeIds).filter(getInstance);
        const origins = Object.create(null);
        dragIds.forEach(function (id) {
          const it = getItem(id);
          origins[id] = { x: it.x, y: it.y };
        });

        interaction = {
          type: 'drag-nodes',
          startWorld: screenToWorld(e.clientX, e.clientY),
          dragIds,
          removable: dragIds.length > 0,
          origins: origins,
          moved: false,
          historyAlreadyPushed: false
        };
        return;
      }

      // 4. Edge click
      const edgeGroup = e.target.closest('.edge-group');
      if (edgeGroup) {
        e.stopPropagation();
        const edge=getEdge(edgeGroup.dataset.edgeId);
        selectEdge(edge.id);
        if (workspace.locked('graph')) return;
        if(ui.lastEdge===edge.id && Date.now()-ui.edgeTime<480){
          ui.lastEdge=null;
          e.preventDefault();
          K.inlineText(e.clientX,e.clientY,edge.label,value=>{
            pushHistory(); edge.label=value; persistState(); renderAll();
          });
        }else{ui.lastEdge=edge.id;ui.edgeTime=Date.now();}
        return;
      }

      // 5. System header click / drag entire system
      const sysHeader = e.target.closest('[data-system-header]');
      if (sysHeader) {
        e.stopPropagation();
        const sysId = sysHeader.getAttribute('data-system-header');
        const sys = getSystem(sysId);
        if (!sys) return;
        selectSystem(sysId, true);
        if (workspace.locked('graph')) return;
        const origins = Object.create(null);
        sys.nodeIds.forEach(function (nid) {
          const it = getItem(nid);
          if (it) origins[nid] = { x: it.x, y: it.y };
        });
        interaction = {
          type: 'drag-nodes',
          startWorld: screenToWorld(e.clientX, e.clientY),
          dragIds: sys.nodeIds.slice(),
          origins: origins,
          moved: false,
          historyAlreadyPushed: false
        };
        return;
      }

      // 6. Empty canvas left-drag -> Marquee Box Selection
      if (ui.mode === 'connect') {
        if (ui.connectSourceId) {
          ui.connectSourceId = null;
          renderTopbarControls();
          renderCanvasNodes();
        }
        return;
      }

      const vpRect = dom.canvasViewport.getBoundingClientRect();
      interaction = {
        type: 'marquee',
        startX: e.clientX - vpRect.left,
        startY: e.clientY - vpRect.top,
        vpRect: vpRect,
        additive: e.shiftKey,
        moved: false
      };
    });

    window.addEventListener('pointermove', function (e) {
      if (!interaction) return;

      if (interaction.type === 'pan') {
        const dx = e.clientX - interaction.startX;
        const dy = e.clientY - interaction.startY;
        if (!interaction.moved && Math.hypot(dx, dy) > 4) {
          interaction.moved = true;
          dom.canvasViewport.classList.add('is-panning');
        }
        if (interaction.moved) {
          state.viewport.x = interaction.origPanX + dx;
          state.viewport.y = interaction.origPanY + dy;
          applyViewportTransform();
        }
      } else if (interaction.type === 'drag-nodes') {
        const curWorld = screenToWorld(e.clientX, e.clientY);
        const dx = curWorld.x - interaction.startWorld.x;
        const dy = curWorld.y - interaction.startWorld.y;
        if (!interaction.moved && Math.hypot(dx, dy) > 2) {
          if (interaction.removable) zone.hidden = false;
          interaction.moved = true;
        }
        if (interaction.moved) {
          if (interaction.removable) zone.classList.toggle('is-hot', hitsZone(e));
          interaction.dragIds.forEach(function (id) {
            const orig = interaction.origins[id];
            const it = {
              x: snapVal(orig.x + dx, ui.snapToGrid),
              y: snapVal(orig.y + dy, ui.snapToGrid)
            };
            ui.dragPositions.set(id, it);
            const el = nodeElementCache.get(id);
            if (el) {
              el.style.left = it.x + 'px';
              el.style.top = it.y + 'px';
            }
          });
          renderCanvasSystems();
          renderCanvasEdges();
        }
      } else if (interaction.type === 'drag-edge') {
        updateDraftEdge(interaction.fromId, e.clientX, e.clientY);
        const elUnder = document.elementFromPoint(e.clientX, e.clientY);
        const targetNode = elUnder ? elUnder.closest('.capsule-node') : null;
        const targetId = targetNode && targetNode.dataset.nodeId !== interaction.fromId ? targetNode.dataset.nodeId : null;
        if (interaction.hoverTargetId !== targetId) {
          if (interaction.hoverTargetId) {
            const prev = nodeElementCache.get(interaction.hoverTargetId);
            if (prev) prev.classList.remove('is-connect-target');
          }
          interaction.hoverTargetId = targetId;
          if (targetId) {
            const next = nodeElementCache.get(targetId);
            if (next) next.classList.add('is-connect-target');
          }
        }
      } else if (interaction.type === 'marquee') {
        const curX = e.clientX - interaction.vpRect.left;
        const curY = e.clientY - interaction.vpRect.top;
        if (!interaction.moved && Math.hypot(curX - interaction.startX, curY - interaction.startY) > 4) {
          interaction.moved = true;
          dom.marqueeBox.hidden = false;
        }
        if (interaction.moved) {
          const x = Math.min(interaction.startX, curX);
          const y = Math.min(interaction.startY, curY);
          const w = Math.abs(curX - interaction.startX);
          const h = Math.abs(curY - interaction.startY);
          dom.marqueeBox.style.left = x + 'px';
          dom.marqueeBox.style.top = y + 'px';
          dom.marqueeBox.style.width = w + 'px';
          dom.marqueeBox.style.height = h + 'px';
        }
      }
    });

    window.addEventListener('pointerup', function (e) {
      if (!interaction) return;
      const act = interaction;
      interaction = null;

      if (act.type === 'pan') {
        dom.canvasViewport.classList.remove('is-panning');
        if (act.moved) {
          persistState();
          if (act.button === 2) {
            ui.suppressNextContextMenu = true;
            setTimeout(function () { ui.suppressNextContextMenu = false; }, 60);
          }
        }
      } else if (act.type === 'reference') {
        K.crossPane('graph', getInstance(act.nodeId)?.capsuleId, e);
      } else if (act.type === 'drag-nodes') {
        const remove = act.removable && hitsZone(e);
        zone.hidden = true;
        if (!act.moved) return;
        // Only commit on release. Pending autosaves must never include a drag preview.
        const positions = ui.dragPositions;
        ui.dragPositions = new Map();
        if (!act.historyAlreadyPushed && K.crossPane('graph', act.dragIds.length === 1 && act.removable && getInstance(act.dragIds[0])?.capsuleId, e)) {
          renderCanvasNodes();
          renderCanvasSystems();
          renderCanvasEdges();
          return;
        }
        if (remove) return removeInstances(act.dragIds);
        if (!act.historyAlreadyPushed) pushHistory();
        for (const [id, pos] of positions) {
          const n = getInstance(id);
          if (n) Object.assign(n, pos);
        }
        persistState();
      } else if (act.type === 'drag-edge') {
        dom.canvasViewport.classList.remove('is-dragging-edge');
        dom.draftEdge.hidden = true;
        if (act.hoverTargetId) {
          const targetEl = nodeElementCache.get(act.hoverTargetId);
          if (targetEl) targetEl.classList.remove('is-connect-target');
          createEdge(act.fromId, act.hoverTargetId);
        }
      } else if (act.type === 'marquee') {
        if (!act.moved) {
          clearSelection();
          return;
        }
        const boxRect = dom.marqueeBox.getBoundingClientRect();
        dom.marqueeBox.hidden = true;
        clearClosureViolation();
        ui.selectedEdgeId = null;
        ui.selectedSystemId = null;
        if (!act.additive || [...ui.selectedNodeIds].some(id => !getInstance(id))) ui.selectedNodeIds.clear();
        nodeElementCache.forEach(function (el, id) {
          const r = el.getBoundingClientRect();
          const overlap = !(r.right < boxRect.left || r.left > boxRect.right || r.bottom < boxRect.top || r.top > boxRect.bottom);
          if (overlap) ui.selectedNodeIds.add(id);
        });
        if (ui.selectedNodeIds.size > 0 && ui.activeTab !== 'props') {
          ui.activeTab = 'props';
          syncInspectorTabsVisual();
        }
        renderPool();
        renderCanvasNodes();
        renderCanvasSystems();
        renderCanvasEdges();
        renderInspector();
      }
    });

    // Wheel Zoom around cursor
    dom.canvasViewport.addEventListener('wheel', function (e) {
      e.preventDefault();
      const rect = dom.canvasViewport.getBoundingClientRect();
      const mouseX = e.clientX - rect.left;
      const mouseY = e.clientY - rect.top;

      const factor = e.deltaY < 0 ? 1.09 : 1 / 1.09;
      const prevZoom = state.viewport.zoom;
      const nextZoom = clamp(prevZoom * factor, 0.25, 2.2);

      state.viewport.x = mouseX - (mouseX - state.viewport.x) * (nextZoom / prevZoom);
      state.viewport.y = mouseY - (mouseY - state.viewport.y) * (nextZoom / prevZoom);
      state.viewport.zoom = nextZoom;
      applyViewportTransform();
      persistState();
    }, { passive: false });

    // Right-click Context Menu (suppressed when right-drag panning occurred)
    dom.canvasViewport.addEventListener('contextmenu', function (e) {
      e.preventDefault();
      if (ui.suppressNextContextMenu || workspace.locked('graph')) return;

      // In connect mode, plain right-click exits connect mode immediately
      if (ui.mode === 'connect') {
        setMode('select');
        showToast('已退出连线模式');
        return;
      }

      const nodeEl = e.target.closest('.capsule-node');
      const edgeGroup = e.target.closest('.edge-group');
      const sysHeader = e.target.closest('[data-system-header]');

      if (nodeEl) {
        const id = nodeEl.dataset.nodeId;
        if (!ui.selectedNodeIds.has(id)) selectSingleNode(id, false);
        showNodeContextMenu(e.clientX, e.clientY, id);
      } else if (edgeGroup) {
        const eid = edgeGroup.getAttribute('data-edge-id');
        selectEdge(eid);
        showEdgeContextMenu(e.clientX, e.clientY, eid);
      } else if (sysHeader) {
        const sid = sysHeader.getAttribute('data-system-header');
        selectSystem(sid, false);
        showSystemContextMenu(e.clientX, e.clientY, sid);
      } else {
        showCanvasContextMenu(e.clientX, e.clientY);
      }
    });
  }

  function updateDraftEdge(fromId, clientX, clientY) {
    const rFrom = getNodeRectWorld(fromId);
    if (!rFrom) return;
    const target = screenToWorld(clientX, clientY);
    const start = intersectCapsuleEdge(rFrom, target.x, target.y);
    const midX = (start.x + target.x) / 2;
    const midY = (start.y + target.y) / 2;
    const d = 'M ' + start.x.toFixed(1) + ' ' + start.y.toFixed(1)
      + ' Q ' + midX.toFixed(1) + ' ' + midY.toFixed(1)
      + ' ' + target.x.toFixed(1) + ' ' + target.y.toFixed(1);
    dom.draftEdge.setAttribute('d', d);
  }

  // ==================== Context Menus ====================
  function showCanvasContextMenu(x, y) {
    const wPos = screenToWorld(x, y);
    dom.contextMenu.innerHTML = ''
      + '<button class="menu-item" type="button" data-ctx="new-here">在此处新建胶囊</button>'
      + (ui.clipboard ? '<button class="menu-item" type="button" data-ctx="paste">粘贴胶囊</button>' : '')
      + '<button class="menu-item" type="button" data-ctx="fit">适应全部视图 (F)</button>';
    positionContextMenu(x, y);

    dom.contextMenu.onclick = function (e) {
      const btn = e.target.closest('button');
      if (!btn) return;
      hideContextMenu();
      if (btn.dataset.ctx === 'new-here') createNewCapsule(true, { x: wPos.x - 70, y: wPos.y - 20 });
      else if (btn.dataset.ctx === 'paste') pasteFromClipboard();
      else if (btn.dataset.ctx === 'fit') fitView();
    };
  }

  function showNodeContextMenu(x, y, nodeId) {
    const targets = ui.selectedNodeIds.size > 1 ? Array.from(ui.selectedNodeIds) : [nodeId];
    const groupItems = state.groups.map(function (g) {
      return '<button class="menu-item" type="button" data-ctx-group="' + escapeHtml(g.id) + '">'
        + '<span>归入「' + escapeHtml(groupName(g)) + '」</span>'
        + '<span class="color-dot" style="background:' + escapeHtml(g.color) + '"></span>'
        + '</button>';
    }).join('');

    dom.contextMenu.innerHTML = ''
      + '<button class="menu-item" type="button" data-ctx="connect">从此胶囊开始连线</button>'
      + '<button class="menu-item" type="button" data-ctx="instance">新增实例</button>'
      + '<button class="menu-item" type="button" data-ctx="duplicate">复制胶囊（' + ownerIds(targets).length + '）</button>'
      + '<button class="menu-item" type="button" data-ctx="define-sys">将所选定义为系统</button>'
      + '<div class="menu-sep"></div>'
      + groupItems
      + '<button class="menu-item" type="button" data-ctx-group="">设为未分组</button>'
      + '<div class="menu-sep"></div>'
      + '<button class="menu-item" type="button" data-ctx="return">从画布移除</button>'
      + '<button class="menu-item is-danger" type="button" data-ctx="delete">彻底删除胶囊</button>';

    positionContextMenu(x, y);

    dom.contextMenu.onclick = function (e) {
      const btn = e.target.closest('button');
      if (!btn) return;
      hideContextMenu();

      if (btn.dataset.ctx === 'connect') {
        ui.mode = 'connect';
        ui.connectSourceId = nodeId;
        renderTopbarControls();
        renderCanvasNodes();
      } else if (btn.dataset.ctx === 'instance') {
        const source = getInstance(nodeId);
        placeItemAt(source.capsuleId, source.x + 40, source.y + 80);
      } else if (btn.dataset.ctx === 'duplicate') {
        duplicateNodes(targets);
      } else if (btn.dataset.ctx === 'define-sys') {
        defineSystemFromIds(targets);
      } else if (btn.dataset.ctx === 'return') {
        removeInstances(targets);
      } else if (btn.dataset.ctx === 'delete') {
        deleteItems(targets);
      } else if (btn.hasAttribute('data-ctx-group')) {
        const gid = btn.dataset.ctxGroup || null;
        changeGroup(targets, gid);
      }
    };
  }

  function showEdgeContextMenu(x, y, edgeId) {
    const edge = getEdge(edgeId);
    if (!edge) return;
    dom.contextMenu.innerHTML = ''
      + '<button class="menu-item" type="button" data-ctx="reverse">交换起点与终点</button>'
      + '<button class="menu-item is-danger" type="button" data-ctx="delete-edge">删除连线</button>';
    positionContextMenu(x, y);

    dom.contextMenu.onclick = function (e) {
      const btn = e.target.closest('button');
      if (!btn) return;
      hideContextMenu();
      if (btn.dataset.ctx === 'reverse') {
        if (hasDuplicateEdge(edge.to, edge.from, edge.relationTypeId, edge)) return;
        pushHistory();
        const tmp = edge.from;
        edge.from = edge.to;
        edge.to = tmp;
        persistState();
        renderAll();
      } else if (btn.dataset.ctx === 'delete-edge') {
        deleteEdge(edgeId);
      }
    };
  }

  function showSystemContextMenu(x, y, sysId) {
    const sys = getSystem(sysId);
    if (!sys) return;
    dom.contextMenu.innerHTML = ''
      + '<button class="menu-item" type="button" data-ctx="sys-select">选中系统内全部实例</button>'
      + '<button class="menu-item" type="button" data-ctx="sys-dup">复制整个系统</button>'
      + '<div class="menu-sep"></div>'
      + '<button class="menu-item is-danger" type="button" data-ctx="sys-dissolve">解散系统</button>';
    positionContextMenu(x, y);

    dom.contextMenu.onclick = function (e) {
      const btn = e.target.closest('button');
      if (!btn) return;
      hideContextMenu();
      if (btn.dataset.ctx === 'sys-select') {
        ui.selectedSystemId = null;
        ui.selectedEdgeId = null;
        ui.selectedNodeIds = new Set(sys.nodeIds);
        renderAll();
      } else if (btn.dataset.ctx === 'sys-dup') {
        duplicateSystem(sysId);
      } else if (btn.dataset.ctx === 'sys-dissolve') {
        dissolveSystem(sysId);
      }
    };
  }

  function positionContextMenu(x, y) {
    dom.contextMenu.hidden = false;
    const rect = dom.contextMenu.getBoundingClientRect();
    const left = Math.min(x, window.innerWidth - rect.width - 8);
    const top = Math.min(y, window.innerHeight - rect.height - 8);
    dom.contextMenu.style.left = Math.max(8, left) + 'px';
    dom.contextMenu.style.top = Math.max(8, top) + 'px';
  }

  function hideContextMenu() { dom.contextMenu.hidden = true; }
  function hideIoMenu() {
    dom.ioMenu.hidden = true;
    dom.btnIoMenu.setAttribute('aria-expanded', 'false');
  }

  // ==================== Batch Add Modal ====================
  function openBatchModal() {
    let opts = '<option value="">未分组</option>';
    state.groups.forEach(function (g) {
      opts += '<option value="' + escapeHtml(g.id) + '">' + escapeHtml(groupName(g)) + '</option>';
    });
    dom.batchGroupSelect.innerHTML = opts;
    dom.batchGroupSelect.value = newGroupId() || '';
    dom.batchTextarea.value = '';
    dom.batchModal.hidden = false;
    dom.batchTextarea.focus();
  }

  function closeBatchModal() {
    dom.batchModal.hidden = true;
  }

  function confirmBatchAdd() {
    const titles = parseBatchCapsuleLines(dom.batchTextarea.value);
    if (titles.length === 0) {
      showToast('请输入至少一行胶囊名称');
      return;
    }
    pushHistory();
    const groupId = dom.batchGroupSelect.value || null;
    titles.forEach(function (title) {
      state.items.push({
        id: uid('cap'),
        title: title,
        groupId: groupId,
        summary: '',
        notes: '',
        tags: [], attrs: []
      });
    });
    ui.collapsed.delete(groupId || '');
    closeBatchModal();
    persistState();
    renderAll();
    showToast('已批量添加 ' + titles.length + ' 个胶囊到胶囊库');
  }

  // ==================== Export Markdown & SVG ====================
  function exportStructureMarkdown() {
    syncSystemsIntegrity();
    const lines = [];
    const now = new Date().toLocaleString('zh-CN');
    const placed = canvasItems();
    const counts = usageCounts();
    const unplaced = state.items.filter(it => !counts.has(it.id));
    const serial = new Map();
    const names = new Map();
    for (const n of placed) {
      const i = (serial.get(n.capsuleId) || 0) + 1;
      serial.set(n.capsuleId, i);
      names.set(n.id, (counts.get(n.capsuleId) > 1 ? n.title + '（实例 ' + i + '）' : n.title)+(n.roleTag?' · '+n.roleTag:''));
    }

    lines.push('# ' + state.meta.title);
    lines.push('');
    lines.push('> 导出时间：' + now + ' · 胶囊总数：' + state.items.length + '（画布实例 ' + placed.length + ' / 未放置胶囊 ' + unplaced.length + '）· 连线：' + state.edges.length + ' · 系统：' + state.systems.length);
    lines.push('');

    lines.push('## 1. 已定义系统（' + state.systems.length + '）');
    lines.push('');
    if (state.systems.length === 0) {
      lines.push('_当前尚未定义系统。_');
    } else {
      state.systems.forEach(function (sys, idx) {
        lines.push('### ' + (idx + 1) + '. ' + sys.name + '（' + sys.nodeIds.length + ' 实例 · ' + sys.edgeIds.length + ' 关系）');
        if (sys.notes) lines.push('> ' + sys.notes);
        const capNames = sys.nodeIds.map(function (nid) {
          return names.get(nid);
        }).join('、');
        lines.push('- **包含实例**：' + capNames);
        if (sys.edgeIds.length > 0) {
          lines.push('- **内部关系**：');
          sys.edgeIds.forEach(function (eid) {
            const e = getEdge(eid);
            if (!e) return;
            const rel = getRelationType(e.relationTypeId);
            const dir = getEffectiveDirection(e, rel);
            const sym = dir === 'forward' ? '→' : (dir === 'backward' ? '←' : (dir === 'both' ? '↔' : '—'));
            const extra = [e.label, e.notes].filter(Boolean).join(' — ');
            lines.push('  - ' + names.get(e.from) + ' ' + sym + ' ' + names.get(e.to) + '（' + (rel ? rel.name : '') + (extra ? '：' + extra : '') + '）');
          });
        }
        lines.push('');
      });
    }
    lines.push('');

    lines.push('## 2. 自定义分组清单（' + state.groups.length + '）');
    lines.push('');
    lines.push('| 分组 | 胶囊数量 | 包含胶囊 |');
    lines.push('| --- | --- | --- |');
    state.groups.forEach(function (g) {
      const members = state.items.filter(function (it) { return it.groupId === g.id; });
      lines.push('| ' + g.name + ' | ' + members.length + ' | ' + (members.map(function (m) { return m.title; }).join('、') || '—') + ' |');
    });
    const unassigned = state.items.filter(function (it) { return !it.groupId; });
    if (unassigned.length > 0) {
      lines.push('| 未分组 | ' + unassigned.length + ' | ' + unassigned.map(function (m) { return m.title; }).join('、') + ' |');
    }
    lines.push('');

    lines.push('## 3. 关系连线明细（' + state.edges.length + '）');
    lines.push('');
    if (state.edges.length === 0) {
      lines.push('_当前暂无关系连线。_');
    } else {
      lines.push('| 起点 | 关系 | 方向 | 终点 | 所属系统 | 说明 |');
      lines.push('| --- | --- | --- | --- | --- | --- |');
      state.edges.forEach(function (e) {
        const rel = getRelationType(e.relationTypeId);
        const dir = getEffectiveDirection(e, rel);
        const sym = dir === 'forward' ? '→' : (dir === 'backward' ? '←' : (dir === 'both' ? '↔' : '—'));
        const sys = getSystemOfNode(e.from);
        const extra = [e.label, e.notes].filter(Boolean).join('：') || '—';
        lines.push('| ' + names.get(e.from) + ' | ' + (rel ? rel.name : '') + ' | ' + sym + ' | ' + names.get(e.to) + ' | ' + (sys ? sys.name : '—') + ' | ' + extra.replace(/\|/g, '/') + ' |');
      });
    }
    lines.push('');

    lines.push('## 4. 胶囊自定义属性');
    lines.push('');
    state.items.forEach(function (it) {
      const grp = getGroup(it.groupId);
      const uses = instancesOf(it.id);
      const systems = new Set(uses.map(n => getSystemOfNode(n.id)?.name).filter(Boolean));
      lines.push('- **' + it.title + '**（' + (grp ? groupName(grp) : '未分组') + ' · ' + uses.length + ' 个实例' +
        (systems.size ? ' · 系统：' + [...systems].join('、') : '') + '）');
      if (it.summary) lines.push('  - 说明：' + it.summary);
      if (it.notes) lines.push('  - 备注：' + it.notes);
      it.attrs.forEach(function (a) {
        if (a.key || a.value) lines.push('  - ' + (a.key || '属性') + '：' + a.value);
      });
    });

    const slug = state.meta.title.replace(/[^\w\u4e00-\u9fa5-]+/g, '_') || 'capsule_board';
    const c = state.cycle;
    const ref = (list, id) => {
      const a = list.find((r) => r.id === id);
      return a ? (a.title || a.name) + ' (#' + (list.indexOf(a) + 1) + ')' : '未指定';
    };
    const media = (ids) => ids.map((id) => ref(state.items, id)).join('、');
    lines.push('', '## 5. 核心循环', '');
    for (const p of c.phases)
      lines.push(
        '- ' +
          ref(c.phases, p.id) +
          ' · ' +
          { normal: '阶段', choice: '抉择', exit: '出口' }[p.kind] +
          ' · 系统 ' +
          p.systems.map((id) => ref(state.systems, id)).join('、') +
          ' · 胶囊 ' +
          media(p.capsules)
      );
    for (const l of c.loops) {
      lines.push(
        '',
        '### ' +
          ref(c.loops, l.id) +
          ' · ' +
          l.level +
          '循环' +
          (l.parent ? ' · 上层 ' + ref(c.loops, l.parent) : ''),
        '',
        '起点 ' + ref(c.phases, l.start),
        '',
        '参与阶段 ' + l.phases.map((id) => ref(c.phases, id)).join('、'),
        ''
      );
      for (const f of c.flows.filter((f) => l.flows.includes(f.id)))
        lines.push(
          '- ' +
            ref(c.phases, f.from) +
            ' → ' +
            ref(c.phases, f.to) +
            ' · ' +
            f.sign +
            ' ' +
            f.label +
            ' ' +
            media(f.media) +
            (l.defaults.includes(f.id) ? '（默认）' : '')
        );
    }

    downloadFile(slug + '.md', lines.join('\n'), 'text/markdown;charset=utf-8');
    showToast('已导出结构 Markdown');
  }

  function cycleSvg() {
    const {
      bounds: [x, y, w, h],
      html
    } = K.cyclePicture(state);
    const loops = state.cycle.loops,
      top = y - 30 * loops.length;
    const legend = loops
      .map(
        (l, i) =>
          `<text x="${x + 24}" y="${top + 26 + 30 * i}" data-loop="${escapeHtml(l.id)}" font-size="16" fill="${l.color}">● ${escapeHtml(l.name)} · ${escapeHtml(l.level)}循环 · 起点 ${escapeHtml(state.cycle.phases.find((p) => p.id === l.start)?.name || '未设置')}</text>`
      )
      .join('');
    return frameSvg(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${top} ${w} ${h + y - top}">${legend}${html}</svg>`
    );
  }
  function frameSvg(source) {
    const wrap = document.createElement('div');
    wrap.style.cssText = 'position:fixed;visibility:hidden;pointer-events:none';
    wrap.innerHTML = source;
    document.body.append(wrap);
    const svg = wrap.firstElementChild,
      b = svg.getBBox();
    if (b.width && b.height) {
      svg.setAttribute('viewBox', [b.x - 32, b.y - 32, b.width + 64, b.height + 64].join(' '));
      svg.setAttribute('width', Math.ceil(b.width + 64));
      svg.setAttribute('height', Math.ceil(b.height + 64));
    }
    wrap.remove();
    return new XMLSerializer().serializeToString(svg);
  }
  function exportCanvasSvg(origin = false) {
    const source = graphSvg(origin);
    if (!source) return showToast('画布为空，无法导出 SVG');
    downloadFile(state.meta.title + '.svg', source, 'image/svg+xml;charset=utf-8');
    showToast('已导出画布 SVG 矢量图');
  }
  function graphSvg(origin = false) {
    const area = document.getElementById('graph-area'),
      hidden = area.hidden;
    try {
      area.hidden = false;
      return graphMarkup(origin);
    } finally {
      area.hidden = hidden;
    }
  }

  function graphMarkup(origin) {
    const placed = canvasItems();
    if (placed.length === 0) {
      showToast('画布为空，无法导出 SVG');
      return;
    }

    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    const rects = new Map();
    placed.forEach(function (it) {
      const r = getNodeRectWorld(it.id);
      if (!r) return;
      rects.set(it.id, r);
      minX = Math.min(minX, r.x - 36);
      minY = Math.min(minY, r.y - 44);
      maxX = Math.max(maxX, r.x + r.w + 36);
      maxY = Math.max(maxY, r.y + r.h + 36);
    });

    const pad = 40;
    const width = Math.ceil(maxX - minX + pad * 2);
    const height = Math.ceil(maxY - minY + pad * 2);
    const ox = -minX + pad;
    const oy = -minY + pad;

    const parts = [];
    parts.push('<svg xmlns="http://www.w3.org/2000/svg" width="' + width + '" height="' + height + '" viewBox="0 0 ' + width + ' ' + height + '">');
    parts.push('<rect width="100%" height="100%" fill="#f7f8fa"/>');
    parts.push('<defs>' + dom.svgDefs.innerHTML + '</defs>');
    parts.push('<g transform="translate(' + ox.toFixed(1) + ',' + oy.toFixed(1) + ')">');

    if(origin)parts.push(perspectiveLines(true));
    // Systems
    state.systems.forEach(function (sys) {
      const b = computeSystemBounds(sys);
      if (!b) return;
      parts.push('<rect x="' + b.x + '" y="' + b.y + '" width="' + b.w + '" height="' + b.h + '" rx="18" fill="' + hexToRgba(sys.color, 0.06) + '" stroke="' + escapeHtml(sys.color) + '" stroke-width="2" stroke-dasharray="6 4"/>');
      parts.push(`<g data-system="${escapeHtml(sys.id)}"><rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" fill="none"/></g>`);
      if(sys.notes)parts.push(`<text x="${b.x+14}" y="${b.y+b.h-7}" font-size="12" fill="#475569">${escapeHtml(sys.notes)}</text>`);
      const tw = Math.max(60, sys.name.length * 12 + 24);
      parts.push('<rect x="' + (b.x + 14) + '" y="' + (b.y - 12) + '" width="' + tw + '" height="24" rx="12" fill="' + escapeHtml(sys.color) + '"/>');
      parts.push('<text x="' + (b.x + 14 + tw / 2) + '" y="' + b.y + '" fill="#ffffff" font-family="PingFang SC, Microsoft YaHei, sans-serif" font-size="11" font-weight="600" text-anchor="middle" dominant-baseline="central">' + escapeHtml(sys.name) + '</text>');
    });

    // Edges
    const pairBuckets = new Map();
    const visibleEdges = state.edges.filter(function (e) { return rects.has(e.from) && rects.has(e.to); });
    visibleEdges.forEach(function (e) {
      const key = e.from < e.to ? (e.from + '::' + e.to) : (e.to + '::' + e.from);
      if (!pairBuckets.has(key)) pairBuckets.set(key, []);
      pairBuckets.get(key).push(e);
    });

    visibleEdges.forEach(function (edge) {
      const key = edge.from < edge.to ? (edge.from + '::' + edge.to) : (edge.to + '::' + edge.from);
      const bucket = pairBuckets.get(key);
      const geom = computeEdgeGeometry(edge, bucket.indexOf(edge), bucket.length);
      if (!geom) return;
      const rel = getRelationType(edge.relationTypeId);
      const color = rel ? rel.color : '#64748b';
      const dash = rel ? (DASH_MAP[rel.dash] || '') : '';
      const dir = getEffectiveDirection(edge, rel);
      const mUrl = rel ? 'url(#arrow-' + escapeHtml(rel.id) + ')' : '';
      const mStart = (dir === 'backward' || dir === 'both') ? ' marker-start="' + mUrl + '"' : '';
      const mEnd = (dir === 'forward' || dir === 'both') ? ' marker-end="' + mUrl + '"' : '';
      const dAttr = dash ? ' stroke-dasharray="' + dash + '"' : '';
      const labelText = edge.label ? (rel && !document.getElementById('label-mode').selectedIndex ? rel.name + ' · ' + edge.label : edge.label) : (rel ? rel.name : '');
      const lw = Math.max(40, Math.min(200, labelText.length * 10 + 20));

      parts.push('<path d="' + geom.d + '" fill="none" stroke="' + escapeHtml(color) + '" stroke-width="2"' + dAttr + mStart + mEnd + '/>');
      if (labelText) {
        parts.push('<rect x="' + (geom.labelX - lw / 2).toFixed(1) + '" y="' + (geom.labelY - 10).toFixed(1) + '" width="' + lw + '" height="20" rx="10" fill="#ffffff" stroke="' + escapeHtml(color) + '" stroke-width="1"/>');
        parts.push('<text x="' + geom.labelX.toFixed(1) + '" y="' + geom.labelY.toFixed(1) + '" fill="' + escapeHtml(color) + '" font-family="PingFang SC, Microsoft YaHei, sans-serif" font-size="11" font-weight="600" text-anchor="middle" dominant-baseline="central">' + escapeHtml(labelText) + '</text>');
      }
    });

    // Capsules
    placed.forEach(function (it) {
      const r = rects.get(it.id);
      if (!r) return;
      const grp = getGroup(it.groupId);
      const borderColor = grp ? grp.color : '#94a3b8';
      const radius = { event: 0, place: 4, resource: 12 }[grp?.shape] ?? Math.min(22, r.h / 2);
      const { x, y, w, h } = r,
        count = instancesOf(it.capsuleId).length;
      const outline =
        grp?.shape === 'event'
          ? `<path d="M${x} ${y}h${w - 14}l14 14v${h - 14}h${14 - w}l-14 -14Z"`
          : `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${radius}"`;
      parts.push(
        `<g data-owner="${escapeHtml(it.capsuleId)}">${outline} stroke="${borderColor}" stroke-width="2" fill="white"/>`
      );
      if (grp?.shape === 'resource')
        parts.push(
          `<rect x="${x + 4}" y="${y + 4}" width="${w - 8}" height="${h - 8}" rx="8" fill="none" stroke="${borderColor}"/>`
        );
      const chips = it.attrs
        .filter((a) => a.pinned && (a.key || a.value))
        .map((a) => [a.key, a.value].filter(Boolean).join(': '));
      const title = (grp ? '[' + grp.name + '] ' : '') + it.title;
      const label = (str, at, size, color) =>
        `<text x="${x + 12}" y="${at}" font-size="${size}" fill="${color}" ${str.length * size > w - 24 ? 'textLength="' + (w - 24) + '" lengthAdjust="spacingAndGlyphs"' : ''}>${escapeHtml(str)}</text>`;
      const baseline = y + (h - (chips.length ? 20 : 0) - (it.roleTag ? 15 : 0)) / 2 + 5;
      parts.push(label(title, baseline, 13, '#171b22'));
      if (it.roleTag) parts.push(label(it.roleTag, baseline + 15, 11, '#475569'));
      if (chips.length)
        parts.push(
          `<rect x="${x + 9}" y="${y + h - 21}" width="${w - 18}" height="16" rx="6" fill="#e2e8f0"/>` +
            label(chips.join(' · '), y + h - 9, 11, '#334155')
        );
      if (count > 1)
        parts.push(
          `<rect x="${x + w - 29}" y="${y - 10}" width="34" height="18" rx="9" fill="${borderColor}"/><text x="${x + w - 12}" y="${y + 3}" font-size="11" fill="white" text-anchor="middle">×${count}</text>`
        );
      parts.push('</g>');

    });

    parts.push('</g></svg>');
    return frameSvg(parts.join(''));
  }

  // ==================== Global Bindings ====================
  function setupGlobalBindings() {
    let editingTitle = false;
    dom.titleInput.addEventListener('input', () => {
      if (!editingTitle) pushHistory();
      editingTitle = true;
      state.meta.title = dom.titleInput.value.trim() || '未命名工程';
      persistState();
    });
    dom.titleInput.addEventListener('blur', () => {
      editingTitle = false;
      dom.titleInput.value = state.meta.title;
    });

    dom.modeSelect.addEventListener('click', function () { setMode('select'); });
    dom.modeConnect.addEventListener('click', function () { setMode('connect'); });
    dom.btnCancelConnect.addEventListener('click', function () {
      setMode('select');
      showToast('已退出连线模式');
    });

    dom.activeRelSelect.addEventListener('change', function () {
      ui.activeRelationTypeId = dom.activeRelSelect.value;
      renderTopbarControls();
      if (ui.activeTab === 'relations') renderRelationsPane();
    });

    dom.btnUndo.addEventListener('click', undo);
    dom.btnRedo.addEventListener('click', redo);
    dom.btnSnapGrid.addEventListener('click', function () {
      ui.snapToGrid = !ui.snapToGrid;
      renderTopbarControls();
      showToast(ui.snapToGrid ? '已开启 20px 网格吸附' : '已关闭网格吸附');
    });
    document.getElementById('perspective').onchange=renderCanvasEdges;
    document.getElementById('label-mode').onchange=renderCanvasEdges;
    document.getElementById('layout-systems').onclick=layoutSystems;
    dom.btnAutoLayout.addEventListener('click', autoLayoutByGroup);

    // Include the whole component only after an explicit request.
    dom.btnClosureExpand.addEventListener('click', function () {
      if (!ui.violationExpandIds || ui.violationExpandIds.length === 0) return;
      const expanded = ui.violationExpandIds.slice();
      ui.selectedNodeIds = new Set(expanded);
      defineSystemFromIds(expanded);
    });

    // Selection floating bar
    dom.btnSelDefineSystem.addEventListener('click', function () {
      defineSystemFromIds(Array.from(ui.selectedNodeIds));
    });
    dom.btnSelDuplicate.addEventListener('click', function () {
      const placedIds = Array.from(ui.selectedNodeIds).filter(getInstance);
      duplicateNodes(placedIds);
    });
    dom.btnSelReturn.addEventListener('click', function () {
      removeInstances(Array.from(ui.selectedNodeIds));
    });

    // Empty state quick buttons
    dom.btnEmptyNew.addEventListener('click', function () {
      const c = getViewportCenterWorld();
      createNewCapsule(true, { x: c.x - 70, y: c.y - 20 });
    });
    dom.btnEmptyBatch.addEventListener('click', openBatchModal);

    // IO dropdown
    dom.btnIoMenu.addEventListener('click', function (e) {
      e.stopPropagation();
      const willOpen = dom.ioMenu.hidden;
      dom.ioMenu.hidden = !willOpen;
      dom.btnIoMenu.setAttribute('aria-expanded', String(willOpen));
    });

    dom.ioMenu.addEventListener('click', function (e) {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;
      hideIoMenu();
      const act = btn.dataset.action;

      if(act==='showcase')return K.actions.share();
      if(act==='cycle-svg')return downloadFile('核心循环.svg',cycleSvg(),'image/svg+xml;charset=utf-8');
      if(act==='origin-svg')return exportCanvasSvg(true);
      if (act === 'archive-open') return archive.open();
      if (act === 'archive-save' || act === 'archive-as') return archive.save(act==='archive-as');
      if (act === 'snapshots') return archive.history();
      if (act === 'batch-add') {
        openBatchModal();
      } else if (act === 'import-json') {
        openProjectJsonFile();
      } else if (act === 'export-json') {
        saveProjectJsonFile(false);
      } else if (act === 'export-json-as') {
        saveProjectJsonFile(true);
      } else if (act === 'export-md') {
        exportStructureMarkdown();
      } else if (act === 'export-svg') {
        exportCanvasSvg();
      } else if (act === 'clear-board') {
        if (!state.instances.length) return showToast('画布已为空');
        removeInstances(state.instances.map(n => n.id), '从画布移除全部实例、连线和封闭系统，解除相关系统引用。胶囊库及操作映射将保留。');
      }
    });

    dom.fileInputJson.addEventListener('change', function (e) {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = function () {
        loadProjectJsonText(reader.result, file.name);
      };
      reader.readAsText(file, 'utf-8');
    });

    // Batch modal events
    dom.btnCloseBatch.addEventListener('click', closeBatchModal);
    dom.btnCancelBatch.addEventListener('click', closeBatchModal);
    dom.btnConfirmBatch.addEventListener('click', confirmBatchAdd);
    dom.batchModal.addEventListener('click', function (e) {
      if (e.target === dom.batchModal) closeBatchModal();
    });

    // Pool controls
    dom.btnNewCapsule.addEventListener('click', function () { createNewCapsule(false); });
    dom.poolSearch.addEventListener('input', function () {
      ui.poolSearch = dom.poolSearch.value;
      if (ui.poolSearch) ui.collapsed.clear();
      renderPool();
    });
    dom.poolGroupFilter.addEventListener('change', function () {
      ui.poolGroupFilter = dom.poolGroupFilter.value;
      renderPool();
    });

    // Canvas filter chips
    dom.groupLegendFilters.addEventListener('click', function (e) {
      const chip = e.target.closest('[data-filter-group]');
      if (!chip) return;
      const val = chip.dataset.filterGroup;
      ui.canvasGroupFilter = ui.canvasGroupFilter === val ? null : val;
      renderCanvasFilterBar();
      renderCanvasNodes();
      renderCanvasEdges();
    });

    dom.relationLegendFilters.addEventListener('click', function (e) {
      const chip = e.target.closest('[data-filter-rel]');
      if (!chip) return;
      const val = chip.dataset.filterRel;
      ui.canvasRelationFilter = ui.canvasRelationFilter === val ? null : val;
      renderCanvasFilterBar();
      renderCanvasNodes();
      renderCanvasEdges();
    });

    // Scale bar zoom controls
    dom.btnZoomOut.addEventListener('click', function () { zoomByStep(1 / 1.15); });
    dom.btnZoomIn.addEventListener('click', function () { zoomByStep(1.15); });
    dom.btnZoomReset.addEventListener('click', function () {
      state.viewport.zoom = 1;
      applyViewportTransform();
      persistState();
    });
    dom.btnFitView.addEventListener('click', fitView);

    // Inspector tabs
    document.querySelectorAll('#inspector-sidebar .inspector-tab').forEach(function (btn) {
      btn.addEventListener('click', function () {
        switchInspectorTab(btn.dataset.tab);
      });
    });

    // Close menus on outside click
    window.addEventListener('click', function (e) {
      if (!e.target.closest('.dropdown-wrap')) hideIoMenu();
      if (!e.target.closest('.context-menu')) hideContextMenu();
    });

    // Keyboard Shortcuts
    window.addEventListener('keydown', function (e) {
      if (e.defaultPrevented || e.isComposing || e.keyCode === 229 ||
          document.querySelector('dialog[open]') || document.querySelector('#app').inert) return;
      // Escape ALWAYS works regardless of focused control
      if (e.key === 'Escape') {
        if (!dom.batchModal.hidden) {
          e.preventDefault();
          closeBatchModal();
          return;
        }
        hideContextMenu();
        hideIoMenu();
        if (!workspace.isGraph()) return;
        if (ui.mode === 'connect') {
          e.preventDefault();
          if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
          setMode('select');
          showToast('已退出连线模式');
          return;
        }
        clearSelection();
        return;
      }

      const mod = e.metaKey || e.ctrlKey;
      const key = e.key.toLowerCase();

      if (mod && key === 's') {
        e.preventDefault();
        if(document.activeElement.matches('#cycle-detail input, #role-tag, #level-area input, #level-area textarea, #progression-area input, #progression-area textarea, #behavior-area input, #behavior-area textarea'))document.activeElement.blur();
        saveProjectJsonFile(e.shiftKey);
        return;
      }

      const tag = document.activeElement && document.activeElement.tagName;
      const isEditing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || document.activeElement?.isContentEditable;
      if (isEditing) return;

      if (mod && key === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
        return;
      }
      if (mod && key === 'y') {
        e.preventDefault();
        redo();
        return;
      }
      if (!K.acceptsKey('graph', e)) return;
      if (mod && key === 'd') {
        const placedIds = Array.from(ui.selectedNodeIds).filter(getInstance);
        if (placedIds.length > 0) {
          e.preventDefault();
          duplicateNodes(placedIds);
        }
        return;
      }
      if (mod && key === 'c') {
        if (ui.selectedNodeIds.size > 0) {
          e.preventDefault();
          copySelectedToClipboard();
        }
        return;
      }
      if (mod && key === 'v') {
        if (ui.clipboard) {
          e.preventDefault();
          pasteFromClipboard();
        }
        return;
      }

      if (e.code === 'Space') {
        ui.spacePressed = true;
        dom.canvasViewport.classList.add('is-panning');
      } else if (!mod && !e.altKey && key === 'v') {
        setMode('select');
      } else if (!mod && !e.altKey && key === 'c') {
        setMode('connect');
      } else if (!mod && !e.altKey && key === 'f') {
        e.preventDefault();
        fitView();
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        if (ui.selectedEdgeId) {
          e.preventDefault();
          deleteEdge(ui.selectedEdgeId);
        } else if (ui.selectedSystemId) {
          e.preventDefault();
          dissolveSystem(ui.selectedSystemId);
        } else if (ui.selectedNodeIds.size > 0) {
          e.preventDefault();
          removeInstances(Array.from(ui.selectedNodeIds));
        }
      }
    });

    window.addEventListener('keyup', function (e) {
      if (e.code === 'Space') {
        ui.spacePressed = false;
        dom.canvasViewport.classList.remove('is-panning');
      }
    });
  }

  function zoomByStep(factor) {
    const rect = dom.canvasViewport.getBoundingClientRect();
    const cx = rect.width / 2;
    const cy = rect.height / 2;
    const prevZoom = state.viewport.zoom;
    const nextZoom = clamp(prevZoom * factor, 0.25, 2.2);
    state.viewport.x = cx - (cx - state.viewport.x) * (nextZoom / prevZoom);
    state.viewport.y = cy - (cy - state.viewport.y) * (nextZoom / prevZoom);
    state.viewport.zoom = nextZoom;
    applyViewportTransform();
    persistState();
  }

  // ==================== PWA Registration & Install ====================
  function setupPwa() {
    let deferredInstallPrompt = null;

    const isSwSupported = 'serviceWorker' in navigator
      && (window.location.protocol === 'https:'
        || window.location.hostname === 'localhost'
        || window.location.hostname === '127.0.0.1');

    if (isSwSupported) {
      window.addEventListener('load', function () {
        navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(function () {
          // Silently ignore registration errors on unsupported static hosts
        });
      });
    }

    if (dom.btnInstallPwa) {
      window.addEventListener('beforeinstallprompt', function (e) {
        e.preventDefault();
        deferredInstallPrompt = e;
        dom.btnInstallPwa.hidden = false;
      });

      dom.btnInstallPwa.addEventListener('click', async function () {
        if (!deferredInstallPrompt) return;
        const promptEvent = deferredInstallPrompt;
        deferredInstallPrompt = null;
        try {
          await promptEvent.prompt();
          const choice = await promptEvent.userChoice;
          if (choice && choice.outcome === 'accepted') {
            dom.btnInstallPwa.hidden = true;
          }
        } catch (err) {
          // Ignore prompt errors
        }
      });

      window.addEventListener('appinstalled', function () {
        deferredInstallPrompt = null;
        dom.btnInstallPwa.hidden = true;
        showToast('已安装为独立桌面应用');
      });
    }

    window.addEventListener('offline', function () {
      showToast('当前已离线，应用仍可正常使用');
    });
    window.addEventListener('online', function () {
      showToast('网络已恢复');
    });
  }

  // ==================== Full Render & Bootstrap ====================
  function renderAll() {
    workspace.draw();
    drawGraph();
  }
  function drawGraph() {
    syncSystemsIntegrity();
    renderTopbarControls();
    renderCanvasFilterBar();
    renderPool();
    renderCanvasNodes();
    renderCanvasSystems();
    renderCanvasEdges();
    renderInspector();
  }

  K.projectView = { get: () => state, graphSvg, cycleSvg };
  const cycle = K.createCycle({
    getState: () => state,
    toast: showToast,
    locate(kind, id) {
      if (kind === 'system' && getSystem(id)) {
        workspace.navigate({ area: 'graph', kind: 'systems', id });
      } else if (kind === 'item' && capsule(id)) locateCapsule(id);
      else showToast('引用已失效');
    },
    commit(change, keepEditor = false) {
      if (!workspace.canChange('cycle')) return false;
      pushHistory(null, 'cycle');
      change();
      persistState();
      cycle.draw(keepEditor);
    }
  });

  const behavior = window.SB.createEditor({
    get: () => state,
    project: () => current.id,
    switchTo: area => workspace.switchTo(area),
    returnFromReference: () => workspace.backReference(),
    locate: locateCapsule,
    reveal: side => workspace.reveal(side),
    dismiss: () => workspace.dismiss(),
    toast: showToast, undo, redo,
    commit(next) {
      if (!workspace.canChange('behavior')) return false;
      pushHistory(null, 'behavior');
      state.behavior = next.behavior;
      state.items = next.items;
      persistState();
    }
  });

  const level = window.LD.createEditor({
    behavior: openBehavior,
    get: () => state,
    toast: showToast,
    locate: locateCapsule,
    reveal: side => workspace.reveal(side),
    dismiss: () => workspace.dismiss(),
    undo, redo,
    pauseHistory(paused) {
      historyPaused = paused;
      updateHistoryButtons();
    },
    commit(change) {
      if (!workspace.canChange('level')) return false;
      pushHistory(null, 'level');
      change(state);
      persistState();
    },
    importData: (data) => window.WorkspaceIO.openData(data),
    exportData: (ids) => window.WorkspaceIO.openLevels(ids)
  });
  const progression = window.PG.createEditor({
    get: () => state,
    reveal: (side) => workspace.reveal(side),
    dismiss: () => workspace.dismiss(),
    locate: locateCapsule,
    toast: showToast,
    undo, redo,
    source: () => state.exchange?.source || current.id,
    commit(change) {
      if (!workspace.canChange('progression')) return false;
      pushHistory(null, 'progression');
      change(state);
      persistState();
    }
  });
  const drafts = K.createDrafts({ toast: showToast });
  const saves = K.createSaveStatus({ current:()=>current, getState:()=>state, drafts, flush, canSave:()=>!!store });
  const economy = window.EC.createEditor({
    drafts,
    resume: visit => workspace.switchTo('economy', { visit, reveal: 'right' }),
    get: () => state,
    project: () => current.id,
    toast: showToast,
    locate: locateCapsule,
    reveal: side => workspace.reveal(side),
    dismiss: () => workspace.dismiss(),
    commit(change) {
      if (!workspace.canChange('economy')) return false;
      pushHistory(null, 'economy');
      change(state);
      persistState();
    },
    snapshot(name) {
      const { snapshots = [], ...design } = state;
      state.snapshots = [{ id: uid('snapshot'), name, time: Date.now(), data: clone(design) }, ...snapshots];
      persistState();
    },
    importData: data => window.WorkspaceIO.openData(data)
  });
  const interfaceEditor = window.UID.createEditor({
    project: () => current.id,
    trial: id => economy.trial(id),
    locateWriting: (kind, id) => workspace.navigate({
      area: 'writing', kind, id,
      owner: kind === 'revisions' ? window.GW.index(state.writing).revisions.get(id)?.entryId : undefined
    }),
    get: () => state,
    toast: showToast, locate: locateCapsule,
    reveal: side => workspace.reveal(side),
    dismiss: () => workspace.dismiss(),
    commit(change) {
      if (!workspace.canChange('ui')) return false;
      pushHistory(null, 'ui');
      change(state);
      persistState();
    }
  });
  const writingEditor = window.GW.createEditor({
    drafts, locked: () => workspace.locked('writing'),
    get: () => state, project: () => current.id, toast: showToast, download: downloadFile,
    locate: locateCapsule, reveal: side => workspace.reveal(side), dismiss: () => workspace.dismiss(),
    switchTo: area => workspace.switchTo(area),
    undo, redo, flush, revision: () => revision,
    commit(next) {
      window.GW.check(!workspace.locked('writing'), '文案策划为只读参考，解除只读后才能修改');
      if (next.decisions.length > state.writing.decisions.length || window.GW.permanent?.(state.writing, next)) {
        // A human decision is an audit boundary. Preserve undo for adjacent unrelated edits.
        const keep = [];
        for (let i = history.past.length - 1; i >= 0 && history.past[i].writing === state.writing; i--)
          keep.unshift({ ...history.past[i], writing: next });
        history.past = keep;
        history.future = [];
        updateHistoryButtons();
        workspace.changed('writing');
      } else pushHistory(null, 'writing');
      state.writing = next;
      persistState();
    }
  });
  function openBehavior(capsuleId, objectId, beside = false) {
    workspace.switchTo('behavior', {
      beside, temporary: true, visit: () => behavior.open(capsuleId, objectId), reveal: 'right'
    });
  }
  const graphView = K.scene(ui,
    'selectedNodeIds selectedEdgeId selectedSystemId activeTab collapsed locations snapToGrid activeRelationTypeId',
    'poolGroupFilter poolSearch canvasGroupFilter canvasRelationFilter');
  const workspace = window.createWorkspaces({
    drafts, saves, useSnapshot,
    editProject(patch, local) {
      if (historyBlocked()) {
        alert('请先结束关卡走查，再修改工程。');
        return false;
      }
      pushHistory(local, 'project', local ? '调整工程书签' : '修改工程内容');
      Object.assign(state, patch);
      local?.redo();
      persistState();
      renderAll();
      return true;
    },
    graph: {
      current() {
        if (ui.selectedNodeIds.size > 1) return { name: `已选 ${ui.selectedNodeIds.size} 个对象` };
        const [id] = ui.selectedNodeIds;
        const instance = getInstance(id),
          item = capsule(instance?.capsuleId || id);
        if (item)
          return K.paneObject(instance ? 'instances' : 'items', instance || item, [item.id], {
            name: instance?.roleTag || item.title
          });
        if (ui.selectedSystemId) return K.paneObject('systems', getSystem(ui.selectedSystemId));
        if (ui.selectedEdgeId)
          return K.paneObject('edges', getEdge(ui.selectedEdgeId), [], { fallback: '关系' });
      },
      useCapsule(id, point) {
        if (!point) return placeItemAtCenter(id);
        if (!dom.canvasViewport.contains(point.hit)) return showToast('请把胶囊拖到关系画布内');
        const pos = screenToWorld(point.clientX, point.clientY);
        placeItemAt(id, pos.x - 80, pos.y - 22);
      },
      applyField(item, index, value) {
        const label = index === null ? '修改胶囊名称' : '修改基础属性 · ' + item.attrs[index].key;
        pushHistory(null, 'graph', label);
        if (index === null) item.title = value;
        else item.attrs[index].value = value;
        persistState();
        drawGraph();
      },
      sanitize: sanitizeUiSelection,
      draw() { drawGraph(); applyViewportTransform(); },
      leave() {
        for (const cancel of cancelGraphGestures) cancel();
      },
      locate({ kind, id, position }) {
        if (kind === 'board' && position) {
          Object.assign(state.viewport, { x: position.x, y: position.y, zoom: position.z });
          applyViewportTransform();
          return selectSingleNode(null);
        }
        if (ui.canvasGroupFilter || ui.canvasRelationFilter) {
          ui.canvasGroupFilter = ui.canvasRelationFilter = null;
          renderCanvasFilterBar();
          showToast('已暂时取消画布筛选，后退时恢复');
        }
        if (kind === 'systems') return locateSystemOnCanvas(id, false);
        if (kind === 'edges') return selectEdge(id);
        const instance = getInstance(id);
        const item = capsule(instance?.capsuleId || id);
        if (!item) return showToast('目标已不存在');
        ui.poolGroupFilter = 'all';
        ui.poolSearch = dom.poolSearch.value = '';
        ui.collapsed.delete(item.groupId || '');
        if (kind === 'reference' && instancesOf(id).length) return locateNodeOnCanvas(id, false);
        if (instance) {
          const rect = dom.canvasViewport.getBoundingClientRect();
          state.viewport.x = rect.width / 2 - (instance.x + 80) * state.viewport.zoom;
          state.viewport.y = rect.height / 2 - (instance.y + 22) * state.viewport.zoom;
          applyViewportTransform();
        }
        selectSingleNode(id, true);
        if (!instance) dom.poolList.querySelector('.is-selected')?.scrollIntoView({ block: 'nearest' });
        workspace.reveal('right');
      },
      capture(disk) {
        return { ...graphView.capture(disk), viewport: { ...state.viewport } };
      },
      restore(entry) {
        graphView.restore(entry);
        Object.assign(state.viewport, entry.viewport);
        sanitizeUiSelection();
        syncInspectorTabsVisual();
        dom.poolSearch.value = ui.poolSearch || '';
      },
      lost: entry => entry.selectedNodeIds?.some(id => !ui.selectedNodeIds.has(id))
    },
    cycle, level, progression, economy, behavior, interfaceEditor, writingEditor,
    getState: () => state, revision: () => revision, escapeHtml, project: () => current.id, toast: showToast,
    onSwitch(focusOnly = false) {
      updateHistoryButtons();
      ui.spacePressed = false;
      dom.canvasViewport.classList.remove('is-panning');
      hideContextMenu();
      hideIoMenu();
      if (!focusOnly && workspace.isGraph()) {
        drawGraph();
        applyViewportTransform();
      }
    }
  });

  const archive = K.archive.init({
    backup: saves.begin,
    get:()=>state,
    load:(raw,name,handle)=>loadProjectJsonText(raw,name,null,handle),
    snapshot(id, name) {
      if (id) {
        useSnapshot(id);
        return;
      }
      const { snapshots = [], ...data } = state;
      state.snapshots = [{id:uid('snapshot'),name,time:Date.now(),data:clone(data)}, ...snapshots];
      persistState();
      showToast('已创建快照');
    }
  });
  function useSnapshot(id, title) {
    if (!workspace.prepareReplace()) return;
    const owner = current.id;
    projectCommand(async () => {
      const { snapshots = [], ...data } = state;
      const point = snapshots.find(r => r.id === id);
      if (owner !== current.id || !point) throw Error('快照已更改，请重新打开历史与版本');
      const next = normalizeState(clone(point.data));
      next.meta.updatedAt = new Date().toISOString();
      if (title) {
        next.meta.title = title;
        await addProject(next);
        return showToast('已从快照新建工程，原工程保留在工程库');
      }
      const before = {id:uid('snapshot'),name:'恢复前 · ' + state.meta.title,time:Date.now(),data:clone(data)};
      next.snapshots = [before,...snapshots];
      // Store the backup and replacement together. A failed write leaves the current editor intact.
      const saved = await store.commit({...current, data:next});
      restoreProject(saved);
      showToast('已恢复，原版本可从快照找回');
    });
  }

  K.init({
    ...workspace, toast:showToast,
    commit(change) {
      if (!workspace.canChange('mapping')) return false;
      pushHistory(null, 'mapping');
      change(state);
      persistState();
      renderAll();
    },
    locate: locateCapsule
  });
  function locateCapsule(id) {
    workspace.navigate({ area: 'graph', kind: 'reference', id });
  }

  const exchangeHost = {
    state: () => state,
    project: () => current.id,
    blank: createInitialState,
    source: () => state.exchange?.source || current.id,
    rememberSource() {
      if (!state.exchange) {
        state.exchange = { source: current.id, links: [], pending: [], records: [] };
        persistState();
      }
    },
    selection: () => [...ui.selectedNodeIds],
    cycle: () => cycle.capture().loop,
    mapping: () => K.ui.plan,
    level: () => level.selection(),
    progression: () => progression.selection(),
    economy: () => economy.selection(),
    ui: () => interfaceEditor.selection(),
    writing: () => writingEditor.selection(),
    writingProject: () => current.id,
    behavior: () => behavior.selection(),
    system: () => ui.selectedSystemId,
    temporary: () => !store,
    revision: () => revision,
    restore: (id) => archive.history(id),
    backup: () => downloadFile('导入前备份.json', JSON.stringify(state), 'application/json'),
    importLock(area, opt) {
      if (opt.mode === 'new') return '';
      const locked = [opt.fromArea, area].find(id => id && workspace.locked(id));
      return locked ? window.WorkspaceIO.names[locked] + '为只读参考。请先解除只读，再导入当前工程。' : '';
    },
    async apply(ctx, owner, rev) {
      const X = window.WorkspaceIO,
        fresh = ctx.opt.mode === 'new';
      const app = document.querySelector('#app');
      app.inert = true;
      try {
        X.check(owner === state && rev === revision, '工程已变化，请重新预览');
        const checkLock = () => {
          const message = this.importLock(ctx.d.workspace, ctx.opt);
          X.check(!message, message);
        };
        checkLock();
        if (store) X.check(await flush(), '保存失败，未执行导入');
        const next = X.commitData(state, ctx);
        if (next === state) return;
        await window.KapsuleProjects.validateMedia([next]);
        X.check(owner === state && rev === revision, '工程已变化，请重新预览');
        await K.taskJournal.checkExchange(ctx.opt);
        X.check(owner === state && rev === revision, '工程已变化，请重新预览');
        checkLock();
        if (ctx.opt.behaviorTask) behavior.checkTask(ctx.opt.behaviorTask);
        if (ctx.d.workspace === 'writing') window.GW.verifyGrant?.(ctx.d, ctx.opt, state);
        if (fresh) {
          if (store) await addProject(next);
          else restoreProject(newRecord(next));
        } else {
          // Keep the immutable book's identity across independent imports. Approval
          // uses identity to stop undo at the last actual change to the book.
          if (ctx.d.workspace !== 'writing') next.writing = state.writing;
          const saved = store ? await store.commit({ ...current, data: next }) : null;
          const previous = workspace.checkpoint();
          pushHistory(null, ctx.d.workspace, '导入工作区');
          state = next;
          if (saved) current = saved;
          revision++;
          if (saved) committed = revision;
          Object.assign(ui, createUi());
          workspace.reset(previous);
          renderAll();
        }
        if (!store) {
          revision++;
          report('临时会话，请另存', true);
        } else report('已自动保存');
        // The journal is separate from the project store. Never offer to apply a
        // second time when only the local receipt failed after a successful write.
        try {
          if (ctx.opt.behaviorTask) behavior.completeTask(ctx.opt.behaviorTask);
          await K.taskJournal.commit(ctx);
        } catch {
          alert('改动已导入工程，但未能保存本机任务回执。请查看导入记录，勿重复导入。');
        }
        workspace.switchTo(ctx.d.workspace);
        if (ctx.d.workspace === 'writing') {
          writingEditor.imported(ctx);
          writingEditor.draw();
        }
        if (ctx.d.workspace === 'behavior') {
          behavior.imported(ctx);
          behavior.draw();
        }
        if (ctx.d.workspace === 'cycle') document.querySelector('#cycle-tools [data-cmd=fit]')?.click();
        if (ctx.d.workspace === 'graph') fitView();
        if (ctx.d.workspace === 'progression') progression.afterImport(ctx);
        if (ctx.d.workspace === 'economy') economy.imported(ctx);
      } finally {
        app.inert = false;
      }
    }
  };
  window.WorkspaceIO.init(exchangeHost);
  setupPoolInteractions();
  setupCanvasInteractions();
  setupGlobalBindings();
  setupPwa();
  setupProjects();
  bootstrap();
})();

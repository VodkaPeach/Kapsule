'use strict';
(() => {
  const W = window.KapsuleWorkbench, U = window.UID;
  const uid = () => window.WorkspaceIO.uid();
  const key = (space, id) => space + ':' + id;
  const find = (list, id) => list?.find(r => r.id === id);
  function ensure(value, message) {
    if (!value) throw Error(message);
    return value;
  }
  // IDs in the two native stores are unrelated. Equality of file bytes never creates a link.
  function native(s) {
    const rows = new Map();
    const add = (space,id,name,data) => rows.set(key(space,id), { space,id,name:name || id,data });
    for (const m of s.levelDesign.levelMedia) add('level', m.id, m.name, m.data);
    const c = s.controls;
    for (const id of new Set([...Object.keys(c?.media || {}), ...Object.keys(c?.missing || {})]))
      add('controls', id, c.mediaNames?.[id] || c.missing?.[id], c.media?.[id]);
    return rows;
  }
  // A local exchange can remove or change one owner. Do not propagate that change to other workspaces.
  W.reconcileImages = (before, after) => {
    if (!after.workbench?.images?.length) return;
    const prev = native(before), next = native(after);
    for (const image of after.workbench.images) {
      const value = (map, l) => map.get(key(l.space, l.id))?.data;
      const data = image.data || image.links.map(l => value(prev,l)).find(Boolean);
      image.links = image.links.filter(l => next.has(key(l.space,l.id)) && (!data || data === value(next,l)));
      if (!image.links.length && data) image.data = data;
    }
    after.workbench.images = after.workbench.images.filter(r => r.links.length || r.data);
  };
  function catalog(s) {
    const stores = native(s), owners = new Map(), cards = new Map();
    function card(id, name, category, data, links, record) {
      const row = {id,name,category,data,links,record,uses:[],protectedBy:[]};
      cards.set(id,row);
      for (const link of links) owners.set(key(link.space,link.id),row);
      return row;
    }
    for (const r of s.workbench?.images || []) {
      const links = r.links.map(a => ensure(stores.get(key(a.space,a.id)), '图片引用不存在'));
      const data = r.data || links.find(l => l.data)?.data;
      ensure(links.every(l => l.data === data), '同一张工程图片的引用内容不一致');
      card(key('project',r.id),r.name,r.category,data,links,r);
    }
    for (const [id,r] of stores) if (!owners.has(id)) card(id,r.name,'',r.data,[r]);
    return { cards,owners };
  }
  W.validateImages = s => { if (s.workbench?.images?.length) catalog(s); };

  function dependencies(s, cards, owners) {
    const level = s.levelDesign, c = s.controls, ui = s.uiDesign;
    function protect(row,name) {
      if (row && !row.protectedBy.includes(name)) row.protectedBy.push(name);
    }
    function use(space, row, field, label, target, locked) {
      if (!row?.[field]) return;
      owners.get(key(space,row[field]))?.uses.push({ space,row,field,label,target,locked:!!locked });
    }
    const levelRef = (kind,id) => ({ area:'level', kind,id });
    const layers = new Map(level.layers.map(r => [r.id,r]));
    for (const r of level.objects) use('level',r,'imageId',r.name || window.LD.kinds[r.kind],levelRef('objects',r.id),
      r.locked || layers.get(r.layerId)?.locked);
    for (const r of level.layers) use('level',r,'imageId',r.name,levelRef('layers',r.id),r.locked);
    for (const r of s.items) use('level',r.appearance,'imageId',r.title + ' · 胶囊外观',{area:'graph',kind:'items',id:r.id});
    const items = new Map(s.items.map(r => [r.id,r]));
    for (const kit of level.kits) {
      for (const r of kit.members) {
        protect(owners.get(key('level',r.imageId)),'关卡模板 · ' + kit.name);
        protect(owners.get(key('level',items.get(r.capsuleId)?.appearance?.imageId)),'关卡模板 · ' + kit.name);
      }
    }
    for (const v of level.versions)
      for (const a of v.aliases.levelMedia || []) if (a.live) protect(owners.get(key('level',a.live)),'关卡快照 · ' + v.name);
    for (const v of s.snapshots || []) {
      const name = '工程快照 · ' + v.name;
      for (const id of native(v.data).keys()) protect(owners.get(id),name);
      for (const r of v.data.workbench?.images || []) protect(cards.get(key('project',r.id)),name);
    }
    const locks = new Set();
    for (const p of [...(c?.plans || []), ...ui.uiPlans, ...(ui.uiPages || [])]) {
      const page = ui.uiPages?.includes(p);
      const sheet = ui.uiPlans.includes(p) ? p : U.primary(s,p.id);
      const target = sheet ? {area:'ui',kind:'uiPlans',id:sheet.id} : {area:'mapping',kind:'plans',id:p.id};
      for (const field of ['backgrounds','extra']) for (const [id,bg] of Object.entries(p[field] || {})) {
        const scene = find(p.scenes,id) || find(ui.gameScenes,id);
        use('controls',bg,'id',[p.name,scene?.name,'底图'].filter(Boolean).join(' / '),target,bg.locked || bg.assetId);
      }
      const byId = new Map((p.nodes || []).map(n => [n.id,n]));
      for (const n of p.nodes || []) {
        const address = page ? {area:'ui',kind:'page',id:n.id,owner:p.id} : n.hud && sheet ? {area:'ui',kind:'hud',id:n.id,owner:sheet.id} :
          {area:'mapping',kind:'controls',id:n.id,owner:p.id};
        let locked = n.locked || n.assetId;
        for (let parent = byId.get(n.parentId), depth=0; parent && depth<32; depth++) {
          locked ||= parent.locked;
          parent = byId.get(parent.parentId);
        }
        if (locked) locks.add(key(address.owner,n.id));
        const label = p.name + ' / ' + (n.label || n.type);
        use('controls',n,'icon',label,address,locked);
        for (const [size,values] of Object.entries(n.overrides || {}))
          use('controls',values,'icon',label + ' · ' + size,address,locked || values.locked);
      }
    }
    for (const r of ui.uiLayouts) {
      const owner = r.pageId || (r.kind === 'hud' ? r.uiId : r.planId);
      const name = find(ui.uiPages || [],r.pageId)?.name || find(ui.uiPlans,r.uiId)?.name || find(c?.plans,r.planId)?.name;
      use('controls',r.values,'icon',[name,find(ui.gameScenes,r.gameId)?.name,'局部图标'].filter(Boolean).join(' / '),
        {area:'ui',kind:r.kind,id:r.nodeId,owner},r.values.locked || r.values.assetId || locks.has(key(owner,r.nodeId)));
    }
    for (const entry of [...(ui.versions || []), ...(ui.templates || [])]) {
      for (const m of entry.data.media || []) protect(owners.get(key('controls',m.id)),'界面模板或快照 · ' + entry.name);
    }
    for (const k of Object.keys(U.records || {})) if (k !== 'uiPages') {
      for (const r of ui[k] || []) U.references(r,(kind,id) => {
        if (kind==='media' && k!=='uiAssets') protect(owners.get(key('controls',id)),U.records[k].label+' · '+r.name);
      },true);
    }
    for (const a of ui.uiAssets || []) if (a.mediaId) protect(owners.get(key('controls',a.mediaId)),'界面素材 · ' + a.name);
  }

  function destinations(s, entry) {
    const choices = {};
    if (!entry?.scene) return choices;
    const {id,scene} = entry;
    if (id === 'level') {
      const d = s.levelDesign;
      const o = find(d.objects,scene.selected.at(-1));
      if (!o) return choices;
      const locked = o.locked || find(d.layers,o.layerId)?.locked;
      choices.selection = {
        title: '用于' + (o.name || window.LD.kinds[o.kind]), locked, space:'level',
        set(imageId) {
          o.imageId = imageId;
          if (o.kind === 'instance') o.display = 'image';
        }
      };
    }
    if (id === 'graph') {
      const key = scene.selectedNodeIds.at(-1);
      const item = find(s.items,find(s.instances,key)?.capsuleId || key);
      if (item) choices.selection = {
        title:'用于胶囊「' + item.title + '」的默认外观',space:'level',shared:true,
        set(imageId) { item.appearance = { ...item.appearance,display:'image',imageId }; }
      };
    }
    if ((id === 'mapping' || id === 'ui') && s.controls) {
      const settings = id === 'ui' ? scene : scene.settings;
      const game = id === 'mapping' && U.forLocal(s,settings.plan,settings.scene);
      const c = U.context(s,game ? {...settings,game:game.id} : settings);
      if (!c.sheet) return choices;
      const bg = U.background(c,true);
      choices.background = {
        title:'设为' + (c.game?.name || c.sheet.name) + '底图',space:'controls',locked:bg?.locked || bg?.assetId,
        set(id) { U.setBackground(c,{x:0,y:0,left:0,top:0,right:0,bottom:0,scale:100,alpha:100,...bg,id}); }
      };
      const selected = id === 'ui' ? scene.selected.at(-1) : settings.key;
      const n = U.nodes(c).find(n => U.viewId(c,n) === selected);
      if (!n) return choices;
      const scope = id === 'ui' ? scene.scope : settings.editScope || (settings.deviceOverride ? 'device' : 'base');
      const view = U.project(c,n);
      choices.selection = {
        title:'用于' + (n.label || n.type) + '图标',space:'controls',locked:view.locked || view.assetId,
        set(icon) {
          ensure(!U.mask(c,n,['icon'],scope),'当前图标受更具体的布局覆盖，请先在编辑器调整范围。');
          U.edit(c,n,{icon},scope);
          if (U.project(c,n).icon !== icon) throw Error('此处有更具体的布局覆盖，请在编辑器切换到相应范围再使用图片。');
        }
      };
    }
    return choices;
  }
  W.destinations = destinations;
  W.pictures = s => {
    const { cards,owners } = catalog(s);
    dependencies(s,cards,owners);
    const get = id => ensure(cards.get(id),'图片已变化，请重新选择');
    function promote(row) {
      if (row.record) return row.record;
      const links = row.links.map(({space,id}) => ({space,id}));
      row.record = {id:uid(),name:row.name,category:row.category,links};
      (W.data(s).images ??= []).push(row.record);
      return row.record;
    }
    function put(space, id, name, data) {
      if (space === 'level') {
        const previous = find(s.levelDesign.levelMedia,id);
        if (previous) Object.assign(previous,{data,name});
        else s.levelDesign.levelMedia.push({id,name,data});
      } else {
        const c = s.controls;
        (c.media ??= {})[id] = data;
        (c.mediaNames ??= {})[id] = name;
        delete c.missing?.[id];
      }
    }
    function bind(row,space) {
      ensure(row.data,'请先补齐缺图');
      const record = promote(row), existing = record.links.find(l => l.space === space);
      if (existing) return existing.id;
      const id = uid();
      put(space,id,row.name,row.data);
      record.links.push({space,id});
      delete record.data;
      return id;
    }
    function use(id,entry,action) {
      const target = ensure(destinations(s,entry)[action],'请重新选择要使用图片的位置');
      ensure(!target.locked,'请先在原工作区解锁');
      const row = get(id);
      target.set(bind(row,target.space));
      return key('project',row.record.id);
    }

    function create({name,data,category=''}) {
      const record = {id:uid(),name,data,category,links:[]};
      (W.data(s).images ??= []).push(record);
      return {id:key('project',record.id),name,data,category,record};
    }
    function replace(id,index,file) {
      const row = get(id);
      const changes = index === 'all' ? row.uses : [row.uses[index]];
      ensure(changes.length && changes.every(Boolean),'没有可替换的位置');
      ensure(!changes.some(r => r.locked),'有位置已锁定，未替换任何图片');
      const next = create({...file,category:row.category});
      for (const r of changes) r.row[r.field] = bind(next,r.space);
      return next.id;
    }
    function fill(id,data) {
      const row = get(id);
      ensure(!row.data && row.links.length,'已有图片，请选择替换位置');
      for (const a of row.links) put(a.space,a.id,row.name,data);
      return id;
    }
    function rename(id,name,category) {
      const row = get(id);
      ensure(name.trim(),'请填写图片名称');
      const image = promote(row);
      image.name = name.trim();
      image.category = category.trim();
      for (const a of row.links) {
        if (a.space === 'level') find(s.levelDesign.levelMedia,a.id).name = image.name;
        else {
          (s.controls.mediaNames ??= {})[a.id] = image.name;
          if (s.controls.missing?.[a.id]) s.controls.missing[a.id] = image.name;
        }
      }
      return key('project',image.id);
    }
    function clean(ids) {
      const rows = ids.map(get), removed = new Set(), records = new Set();
      ensure(rows.every(r => !r.uses.length && !r.protectedBy.length),'仍在使用或需要保留，未清理');
      for (const row of rows) {
        if (row.record) records.add(row.record);
        for (const a of row.links) {
          if (a.space === 'level') removed.add(a.id);
          else for (const k of ['media','mediaNames','missing']) delete s.controls[k]?.[a.id];
        }
      }
      s.levelDesign.levelMedia = s.levelDesign.levelMedia.filter(m => !removed.has(m.id));
      if (records.size) s.workbench.images = s.workbench.images.filter(r => !records.has(r));
    }
    return { list:[...cards.values()],get,use,add:file => create(file).id,replace,fill,rename,clean };
  };
})();

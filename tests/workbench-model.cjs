'use strict';
const { blank, ship, X, assert } = require('./support/level-model.cjs');
const P = window.KapsuleProjects;
const current = blank();
const v9 = { ...ship(), version: 9 };
assert.equal(P.version, 11);
assert.equal(current.version, 11);
const opened = P.normalize({ ...v9, snapshots: [{ id: 's', name: '旧档', data: v9 }] });
assert.equal(opened.snapshots[0].data.version, 11);
assert.deepEqual(opened.levelDesign, v9.levelDesign);
assert(!Object.hasOwn(opened, 'workbench'));
assert.equal(v9.version, 9);
assert(P.needsUpgrade(v9));
assert(P.needsUpgrade({ ...current, snapshots: [{ data: v9 }] }));
const GW = window.GW, oldWriting = { ...v9, version: 10 };
oldWriting.writing = GW.change(oldWriting, t => {
  t.entry({id:'intro',title:'开始提示'});
  const r = t.revise('intro','开始打捞');
  t.review(r.id,'approve',{by:'林',seen:GW.seen(t.project,r.id,t.idx)});
});
const migrated = P.normalize({...current,snapshots:[{id:'s',name:'历史版本',data:oldWriting}]});
assert.equal(GW.index(migrated.snapshots[0].data.writing).formal('intro').text,'开始打捞');
assert.equal(oldWriting.version,10);
assert.throws(() => P.normalize({ ...current, writing: {entries:[]} }), /文案/);
window.GW = undefined;
try {
  const {writing, ...without} = current;
  for (const unsupported of [current,v9,oldWriting]) {
    assert.throws(() => P.normalize(unsupported), /文案策划/);
    assert.throws(() => P.normalize({ ...without, snapshots: [{id:'s', name:'历史版本', data: unsupported}] }), /文案策划/);
  }
} finally { window.GW = GW; }
assert.throws(() => P.normalize({ ...current, version: 12 }), /版本/);
console.log('PASS 升级 v9 及其快照而不改原件，未接入文案时拒绝未知数据');


const fish = v9.levelDesign.objects.find(o => o.name === '巡游鱼 02');
const mark = {
  id: 'fish-mark', name: '查触发距离', group: '需复查',
  target: { area: 'level', kind: 'objects', id: fish.id }
};
const ready = { ...opened, workbench: { version: 1, bookmarks: [mark] } };
assert.deepEqual(P.normalize(ready), ready);
for (const bad of [
  { ...mark, id: '' }, { ...mark, draft: { foo: 5 } }, { ...mark, target: { ...mark.target, search: '个人搜索' } },
  { ...mark, position: { x: 0, y: 1, z: 0 } }, { ...mark, position: { x: 0, y: 1, z: 1, view: 'other' } }
]) {
  const data = { ...ready, workbench: {version:1, bookmarks:[bad]} };
  assert.throws(() => P.normalize(data), /书签/);
  assert.throws(() => P.normalize({...current, snapshots:[{ id:'s', name:'S', data:{...data,snapshots:undefined} }]}), /书签/);
}
assert.throws(() => P.normalize({...ready, workbench:{version:1, bookmarks:[mark,mark]}}), /书签/);
assert.throws(() => P.normalize({...ready, workbench:{version:2}}), /工作台/);
assert.throws(() => P.normalize({...v9, workbench:ready.workbench}), /工作台/);
assert.equal(P.normalize({ ...current, workbench:ready.workbench }).workbench.bookmarks[0].target.id,fish.id);
console.log('PASS 只接收共享书签身份及受支持的视角，保留已经失效的目标');


const another = ready.levelDesign.objects.find(o => !['巡游鱼 02','巡游鱼 01'].includes(o.name) && o.kind==='instance' && o.id!==fish.id);
const other = { ...mark, id: 'other', target: { ...mark.target, id: another.id } };
const board = { ...mark, id:'board', target:{area:'graph', kind:'board', id:'graph'}, position:{x:0, y:2, z:0.5} };
const project = { ...ready, workbench:{ version:1, bookmarks:[mark, other, board] } };
const scope = {scope:'selection', ids:[fish.id]};
assert(!X.exportData(project,'level',scope).sharedBookmarks);
const selected = X.exportData(project,'level',{...scope, sharedBookmarks:true});
assert.deepEqual(selected.sharedBookmarks, [mark]);
assert.deepEqual(X.exportData(project,'graph',{sharedBookmarks:true}).sharedBookmarks, [board]);
assert.throws(()=>X.parse({...selected, sharedBookmarks:[other]}),/书签/);
assert.throws(()=>X.parse({...selected, sharedBookmarks:[board]}),/书签/);
assert.throws(()=>X.parse({...selected, mode:'delta'}),/书签/);
assert.throws(()=>X.parse({...selected, sharedBookmarks:[{...mark, private:123}]}),/书签/);
const first = X.preview(blank(),selected);
const target = first.result.levelDesign.objects.find(o=>o.name===fish.name);
assert.equal(first.result.workbench.bookmarks[0].target.id,target.id);
assert.equal(first.result.workbench.bookmarks[0].name,mark.name);
assert.equal(first.counts['共享书签'],1);
assert.equal(X.preview(first.result,selected).changed,false);
const existing = {...first.result,workbench:undefined};
const only = X.preview(existing,selected);
assert(only.changed);
assert.deepEqual(only.result.workbench,first.result.workbench);
const conflict = X.preview(first.result,{...selected, sharedBookmarks:[{...mark,name:'覆盖试验'}]});
assert(!conflict.changed);
assert.match(conflict.warnings.join(' '),/保留.*书签/);
const copy = X.preview(first.result,selected,{copy:true,copyId:'second'});
assert.equal(copy.result.workbench.bookmarks.length,2);
assert.notEqual(copy.result.workbench.bookmarks[1].target.id,target.id);
assert.notEqual(copy.result.workbench.bookmarks[1].id,mark.id);
console.log('PASS 局部交换默认不带书签，显式附带限于同区实际范围。首次导入重定向、重放、冲突和独立副本');

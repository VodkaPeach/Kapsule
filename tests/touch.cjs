const {chromium} = require('playwright');
const assert=require('node:assert/strict');
const {open,download,reload,upload,errors}=require('./foundation.cjs');
const {action,change,view,capsule,create,dialog}=require('./mapping.cjs');
const field=k=>'dialog[open] [name="'+k+'"]';
const submit=p=>p.click('dialog[open] [value=ok]');
const plan=async p=>(await download(p)).controls.plans[0];
const drag=async(p,sel,dx,dy)=>{
  const box=await p.locator(sel).first().boundingBox();
  const x=box.x+box.width/2, y=box.y+box.height/2;
  await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x+dx,y+dy,{steps:6});await p.mouse.up();
};
async function layout(p) {
  await view(p,'touch');
  const a=await create(p,'突进'), b=await create(p,'手雷','item');
  await p.dragAndDrop(capsule(a),'[data-screen]');
  await drag(p,'[data-node]',-100,0);
  await p.dragAndDrop(capsule(b),'[data-screen]');
  const initial=await plan(p);
  assert.deepEqual(initial.nodes.map(n=>n.type),['圆形','方形']);
  assert.deepEqual(initial.bindings.map(r=>r.base.targets),[[a],[b]]);
  await p.click(action('style'));
  for (const k of ['hitW','hitH','dx','dy','angle']) await p.fill(field(k),k.startsWith('hit')?'110':k==='angle'?'15':'5');
  await submit(p);
  await p.click(action('hits'));
  const n=(await plan(p)).nodes[1];
  assert.deepEqual([n.w,n.h,n.hitW,n.hitH,n.dx,n.dy,n.angle],[80,80,110,110,5,5,15]);
  await drag(p,'[data-resize]',-20,-20);
  assert((await plan(p)).nodes[1].w>80);
  await p.click('#btn-undo');
  await p.click('[data-value=locked]');
  await drag(p,'[data-node="'+n.id+'"]',50,10);
  assert.equal((await plan(p)).nodes[1].x,n.x);
  await p.click('[data-value=locked]');
  await p.click('[data-value=hidden]');
  assert.equal(await p.locator('[data-node]').count(),1);
  await p.click('[data-value=hidden]');
  await p.click('[data-node="'+initial.nodes[0].id+'"]',{modifiers:['Shift']});
  await p.click('.node-tools summary');
  await p.click('[data-value=alignX]');
  const list=(await plan(p)).nodes;
  assert.equal(list[0].x,list[1].x);
  await p.click('#btn-undo');
  await p.selectOption(change('addNode'),'滑条');
  const before=await plan(p);
  await reload(p);
  assert.deepEqual(await plan(p),before);
  console.log('PASS #11 typed drop, movement, independent hitbox, resize, lock, hide, align, undo and reopen');
  return {a,b};
}
async function main(){
  const browser=await chromium.launch({channel:'chrome'});
  try{
    const page=await open(browser);
    const ids=await layout(page);
    assert.deepEqual(errors,[]);
  }finally{await browser.close();}
}
module.exports={layout,plan,submit,field,drag};
if(require.main===module) main().catch(e=>{console.error(e);process.exitCode=1;});

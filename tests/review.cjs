const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {open,errors,reload,download}=require('./foundation.cjs');
const {action,key,change,dialog,create,view,capsule}=require('./mapping.cjs');
const {field,submit,plan}=require('./touch.cjs');
const row=id=>'#matrix [data-item="'+id+'"]';
async function matrix(p) {
  await view(p,'overview');
  const a=await create(p,'闪避'),b=await create(p,'格挡');
  await view(p,'touch');
  await p.selectOption(change('addNode'),'圆形');
  await view(p,'overview');
  const add=async (id,port,input)=>{
    await p.click(row(id)+' [data-platform='+port+']');
    if(input)await p.selectOption(field('slot'),input);
    await p.click('dialog[open] [value=add]');
    await view(p,'overview');
  };
  await add(a,'keyboard','左Shift');
  await add(a,'gamepad','B');
  await add(a,'touch');
  await p.click(row(a)+' '+action('highlight'));
  assert.equal(await p.locator('.device [data-key].highlight:not(.callout)').count(),3);
  dialog(p,'战斗');
  await p.selectOption(change('sceneCommand'),'new');
  const combat=await p.inputValue(change('scene'));
  await p.click(row(b)+' '+action('require'));
  await p.selectOption(field('status'),'必须映射');
  await p.check(field('scenes')+'[value="'+combat+'"]');
  await submit(p);
  assert.equal(await p.locator(row(b)+' td.save-error').count(),3);
  await p.selectOption(change('scene'),'');
  assert.equal(await p.locator(row(b)+' td.save-error').count(),0);
  await add(b,'keyboard','E');
  await p.selectOption(change('scene'),combat);
  assert.equal(await p.locator(row(b)+' td.save-error').count(),2);
  await p.click(row(b)+' '+action('up'));
  assert.equal(await p.locator('#matrix tbody tr').first().getAttribute('data-item'),b);
  await p.click('#matrix [data-value=onlyGap]');
  assert.equal(await p.locator('#matrix tbody tr').count(),1);
  await reload(p);
  await view(p,'overview');
  const result=await p.evaluate(({b,combat})=>{
    const data=structuredClone(K.ctx.state), scheme=data.controls.plans[0];
    const req=scheme.requirements[b], binding=scheme.bindings.find(r=>r.base.targets.includes(b));
    const gap=(scene,platform='keyboard')=>K.missing(K.context(data,{scene,model:'Xbox'}),b,platform);
    const out=[gap(combat),gap('','touch')];
    binding.changes[combat]=null;out.push(gap(combat));
    req.scenes=[];out.push(gap(combat));
    req.excluded=['touch'];out.push(gap(combat,'touch'));
    data.controls.plans.push(structuredClone(scheme));
    scheme.bindings=[];out.push(gap(''));
    return out;
  },{b,combat});
  assert.deepEqual(result,[false,false,true,false,false,true]);
  console.log('PASS #17 three-platform matrix, highlight, scoped gaps, disable, unspecified scenes, excluded and other plan');
  return {a,b,combat};
}
async function main(){
  const browser=await chromium.launch({channel:'chrome'});
  try{
    const page=await open(browser);
    const ids=await matrix(page);
    assert.deepEqual(errors,[]);
  }finally{await browser.close();}
}
module.exports={matrix,row};
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1;});

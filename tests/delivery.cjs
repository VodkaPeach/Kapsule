const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const {open,errors,download,upload,library,command,ready,reload}=require('./foundation.cjs');
const {action,change,view,dialog}=require('./mapping.cjs');
const {field,submit,plan}=require('./touch.cjs');
async function fileFrom(p,selector){
  const pending=p.waitForEvent('download');
  await p.click(selector);
  const file=await pending;
  return fs.readFile(await file.path());
}
async function templates(p){
  await view(p,'overview');
  const tab=()=>p.click('[data-resource=templates]');
  for(let i=0;i<8;i++){
    await tab();
    await p.click('[data-value=builtin'+i+']'+action('apply'));
    await submit(p);
    assert.equal(await p.locator('#device-drawing .device').count(),3);
    assert((await plan(p)).name);
    assert(await p.locator('#matrix [data-item]').count());
    if(i!==7)await p.click('#btn-undo');
  }
  const data=await download(p);
  const scheme=data.controls.plans.at(-1);
  assert.equal(scheme.name,'移动端单手');
  data.items[1].title=data.items[0].title;
  scheme.bindings[0].base.refs=[data.items[1].id];
  data.controls.media={img:await p.evaluate(()=>document.createElement('canvas').toDataURL())};
  scheme.nodes[0].icon='img';
  await upload(p,data);
  await p.getByText(/已打开工程文件/).waitFor();
  await view(p,'overview');
  await p.selectOption(change('plan'),scheme.id);
  await tab();
  await p.click(action('saveTemplate'));
  await p.fill(field('name'),'跨工程测试');
  await submit(p);
  const custom='.template-row:has-text("跨工程测试")';
  await p.waitForSelector(custom);
  const file=await fileFrom(p,custom+' '+action('exportTemplate'));
  await library(p);
  dialog(p,'新工程');
  await p.click('#new-project');
  await ready(p);
  await library(p);
  dialog(p);
  await p.locator('.project-row').nth(1).locator('[data-command=delete]').click();
  await ready(p);
  await p.keyboard.press('Escape');
  await view(p,'overview');
  await tab();
  await p.click(custom+' '+action('apply'));
  await p.click('dialog[open] [data-cancel]');
  assert.equal((await download(p)).items.length,0);
  await p.click(custom+' '+action('apply'));
  await submit(p);
  const copy=await download(p);
  const applied=copy.controls.plans.at(-1);
  assert.notEqual(copy.items[0].id,data.items[0].id);
  assert.equal(applied.bindings[0].base.refs[0],copy.items[1].id);
  assert.equal(copy.controls.media[applied.nodes[0].icon],data.controls.media.img);
  await tab();
  await p.setInputFiles('#template-file',{name:'template.json',mimeType:'application/json',buffer:file});
  await p.locator(custom).nth(1).waitFor();
  await p.locator(custom+' '+action('apply')).first().click();
  await p.selectOption(field('mode'),'仅布局');
  await submit(p);
  const layout=(await download(p)).controls.plans.at(-1);
  assert.equal(layout.bindings.length,0);
  assert(layout.nodes.length);
  await p.click('#btn-undo');
  console.log('PASS #22 eight starter templates, cross-project reuse, source deletion, refs, media, cancel and layout only');
  return applied.id;
}
async function share(p,id){
  await p.selectOption(change('plan'),id);
  dialog(p,'战斗');
  await p.selectOption(change('sceneCommand'),'new');
  const state=await download(p);
  await p.click(action('share'));
  await p.click('dialog[open] [value=present]');
  const frame=p.frameLocator('.viewer iframe');
  await frame.locator('section:visible tr[data-id] button').first().click();
  assert(await frame.locator('.plate .active').count());
  await p.keyboard.press('Delete');
  await p.keyboard.press('Control+z');
  await p.click('dialog.viewer button');
  assert.deepEqual(await download(p),state);
  await p.click(action('share'));
  const content=await fileFrom(p,'dialog[open] [value=html]');
  const other=await p.context().browser().newContext({offline:true});
  const offline=await other.newPage();
  await offline.setContent(content.toString());
  await offline.selectOption('select',{label:'战斗'});
  await offline.click('button[data-view=gamepad]');
  assert.equal(await offline.locator('[data-device]:visible').count(),1);
  await offline.locator('section:visible [data-key=LS]').first().click();
  assert(await offline.locator('tr.active').count());
  assert.equal(await offline.locator('input,textarea,[contenteditable]').count(),0);
  await other.close();
  console.log('PASS #23 isolated viewer, keyboard read-only, offline HTML scene switching and highlighting');
}
async function main(){
  const browser=await chromium.launch({channel:'chrome'});
  try{
    const page=await open(browser);
    const id=await templates(page);
    await share(page,id);
    assert.deepEqual(errors,[]);
  }finally{await browser.close();}
}
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1;});

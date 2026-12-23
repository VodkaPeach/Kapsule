const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { open, ready, saved, reload, download, upload, errors, edit, pool, node } = require('./foundation.cjs');
const action = name => '[data-do="'+name+'"]';
const key = k => '[data-key="'+k+'"]';
const change = name => '[data-change="'+name+'"]';
const dialog = (p, answer) => p.once('dialog', d => answer === false ? d.dismiss() : d.accept(answer));
async function create(p, title, role = 'action') {
  dialog(p,title);
  await p.click(action('create')+'[data-value="'+role+'"]');
  return p.getAttribute('[data-capsule][aria-pressed=true]','data-capsule');
}
const view = async (p, v) => {
  await p.click('[data-area=mapping]');
  await p.click('[data-view='+v+']');
};
const capsule = id => '[data-capsule="'+id+'"]';
const rows = async p => (await download(p)).controls.plans[0].bindings;
async function first(p) {
  await view(p,'gamepad');
  const dodge = await create(p,'闪避');
  const other = await create(p,'闪避');
  assert.notEqual(dodge,other);
  await p.dragAndDrop(capsule(dodge),key('B'));
  assert.equal((await rows(p))[0].base.targets[0],dodge);
  await p.click('#btn-undo');
  assert.equal(await p.locator('.binding').count(),0);
  await p.click('#btn-redo');
  await p.click(action('remove'));
  await p.click(key('B'));
  await p.selectOption(change('target'),dodge);
  await p.click(action('bind'));
  assert.deepEqual((await rows(p))[0].base.targets,[dodge]);
  dialog(p,'翻滚');
  await p.click(action('rename'));
  await p.click(action('locate'));
  assert(await p.isVisible(pool(dodge)+'.is-selected'));
  assert.match(await p.textContent(pool(other)),/闪避/);
  assert.match(await p.textContent(pool(dodge)),/翻滚/);
  await p.click('#btn-cap-place');
  await p.click('#to-mapping');
  await p.click(action('remove'));
  await p.dragAndDrop(capsule(dodge),key('B'));
  await p.click(action('locate'));
  await p.click(node(dodge));
  await p.keyboard.press('Delete');
  const before = await download(p);
  assert.equal(before.items[0].placed,false);
  assert.equal(before.edges.length,0);
  assert.deepEqual(before.controls.plans[0].bindings[0].base.targets,[dodge]);
  await reload(p);
  assert.deepEqual((await download(p)).controls,before.controls);
  await upload(p,before);
  await p.getByText(/已打开工程文件/).waitFor();
  await view(p,'gamepad');
  await p.click(key('B'));
  assert.match(await p.textContent('.binding'),/翻滚/);
  assert.deepEqual((await download(p)).controls,before.controls);
  console.log('PASS #4 drag, click, duplicate names, locate, return, history, storage and JSON');
  return {dodge,other};
}
async function main() {
  const browser = await chromium.launch({channel:'chrome'});
  try {
    const page = await open(browser);
    const ids = await first(page);
    assert.deepEqual(errors,[]);
  } finally { await browser.close(); }
}
module.exports = {action,key,change,dialog,create,view,capsule,rows};
if (require.main === module) main().catch(e=>{console.error(e);process.exitCode=1;});

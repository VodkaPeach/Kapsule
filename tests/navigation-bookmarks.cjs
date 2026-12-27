'use strict';
const { open, suite, assert, upload, reload, download } = require('./support/behavior.cjs');
const { X, ship } = require('./support/level-model.cjs');
const { activate } = require('./foundation.cjs');

suite(async browser => {
  const { p, ld, state, done } = await open(browser);
  const scene = X.preview(ship(), window.SB.ship()).result;
  const fish = scene.levelDesign.objects.find(o => o.name === '巡游鱼 02');
  scene.levelDesign.bookmarks.push({
    id: 'site', levelId: scene.levelDesign.levels[0].id, floorId: fish.floorId,
    name: '打捞点原始视口', x: 13, y: 42, z: 10
  });
  await upload(p, scene);
  await p.getByText(/已打开工程文件/).waitFor();
  await activate(p, 'level');
  const camera = () => p.evaluate(() => {
    const { x, y, z } = editor.camera();
    return [x, y, z];
  });
  const show = async () => {
    await p.click('#ia-search');
    await p.click('#ia-bookmarks');
  };
  const save = async (text, type = 'object') => {
    await p.click('#ia-search');
    await p.click('#ia-mark-new');
    await p.selectOption('#ia-mark-type', type);
    await p.fill('#ia-mark-name', text);
    await p.fill('#ia-mark-group', '打捞安排');
    await p.click('#ia-mark-save');
    await p.click('#ia-close');
  };
  const row = name => p.locator('.ia-mark').filter({ hasText: name }).first();
  await ld.click([52, 32]);
  await save('核对巡逻对象');
  await save('货舱视角', 'position');
  const before = await camera();
  await show();
  assert.match(await p.innerText('#ia-body'), /打捞安排/);
  await row('货舱视角').locator('[data-mark=up]').click();
  assert.match(await p.locator('.ia-mark').first().innerText(), /货舱视角/);
  await row('打捞点原始视口').locator('[data-mark=open]').click();
  assert.deepEqual(await camera(), [13, 42, 10]);
  await p.click('#ia-back');
  assert.deepEqual(await camera(), before);
  await ld.prop('name', '改名后的守卫');
  await activate(p, 'graph');
  await reload(p);
  assert(!JSON.stringify(await download(p)).includes('核对巡逻对象'));
  await show();
  assert.match(await row('核对巡逻对象').innerText(), /改名后的守卫/);
  await row('核对巡逻对象').locator('[data-mark=open]').click();
  assert.equal((await ld.selected())[0].id, fish.id);
  await p.focus('#ld-board');
  await p.keyboard.press('Delete');
  assert(!(await state()).levelDesign.objects.some(o => o.id === fish.id));
  await show();
  assert.match(await row('核对巡逻对象').innerText(), /目标已不存在/);
  assert(await row('核对巡逻对象').locator('[data-mark=open]').isDisabled());
  await p.click('#ia-close');
  await p.click('#btn-undo');
  await show();
  await row('核对巡逻对象').locator('[data-mark=open]').click();
  assert.equal((await ld.selected())[0].id, fish.id);
  await show();
  await row('货舱视角').locator('[data-mark=open]').click();
  assert.deepEqual(await camera(), before);
  assert.deepEqual(await ld.selected(), []);
  console.log('PASS 个人书签分组排序、改名跟随、删除失效与撤销、独立观察位置、兼容关卡书签、不进入工程文件');

  await ld.click([52, 32]);
  await p.focus('#ld-board');
  await p.keyboard.press('Delete');
  await ld.click([29, 22]);
  const replacement = (await ld.selected())[0];
  assert.notEqual(replacement.id, fish.id);
  await ld.prop('name', '改名后的守卫');
  await show();
  assert.match(await row('核对巡逻对象').innerText(), /目标已不存在/);
  await row('核对巡逻对象').locator('[data-mark=link]').click();
  await p.click('#ia-mark-save');
  await row('核对巡逻对象').locator('[data-mark=open]').click();
  assert.equal((await ld.selected())[0].id, replacement.id);
  await show();
  await row('核对巡逻对象').locator('[data-mark=edit]').click();
  await p.fill('#ia-mark-name', '复核替代守卫');
  await p.fill('#ia-mark-group', '已重连');
  await p.click('#ia-mark-save');
  assert.match(await p.innerText('#ia-body'), /已重连/);
  p.once('dialog', d => d.accept());
  await row('复核替代守卫').locator('[data-mark=remove]').click();
  assert.equal(await row('复核替代守卫').count(), 0);
  await p.click('#ia-close');
  console.log('PASS 同名不自动接替，手动关联后可改组、改名及移除');
  await done();
});

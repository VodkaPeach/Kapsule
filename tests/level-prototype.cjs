// LD-00 review gate. Run with Playwright and a local Chrome. No project fixtures or web server.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
const url = pathToFileURL(path.resolve(__dirname, '../docs/prototypes/level-design.html')).href;
const unexpected = [];
async function open(browser, width = 1440, height = 900, touch = false, dark = false) {
  const p = await browser.newPage({
    viewport: { width, height },
    colorScheme: dark ? 'dark' : 'light',
    hasTouch: touch,
    isMobile: touch,
    offline: browser.browserType().name() !== 'webkit'
  });
  p.on('pageerror', (err) => {
    unexpected.push(err.message);
    console.error(err);
  });
  p.on('request', (r) => {
    if (!r.url().startsWith('file:') && !r.url().startsWith('data:')) unexpected.push(r.url());
  });
  p.setDefaultTimeout(3500);
  await p.goto(url);
  await p.waitForSelector('#scene [data-object=fish1]');
  return p;
}
const action = (p, key, root = '') => p.locator(`${root} [data-act="${key}"]:visible`).first();
const click = async (p, key, root = '') => action(p, key, root).click();
const field = (p, k) => p.locator(`#inspect [data-field="${k}"]`);
const val = async (p, k) => field(p, k).inputValue();
const count = async (p, id) => Number(await p.locator(`[data-cap="${id}"] .counter`).textContent());
const levelCount = async (p) => Number.parseInt(await p.innerText('#libCount'));
async function edit(p, k, v) {
  await field(p, k).fill(String(v));
  await field(p, k).press('Enter');
}
async function xy(p, x, y) {
  return p.evaluate(
    ([x, y]) => {
      const el = document.querySelector('#scene > g');
      const a = new DOMPoint(x, y).matrixTransform(el.getScreenCTM());
      return { x: a.x, y: a.y };
    },
    [x, y]
  );
}
async function center(locator) {
  const b = await locator.boundingBox();
  assert(b, 'element must be visible');
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
}
async function drag(p, from, to) {
  await p.mouse.move(from.x, from.y);
  await p.mouse.down();
  await p.mouse.move(to.x, to.y, { steps: 8 });
  await p.mouse.up();
}
async function at(p, x, y, options) {
  const pos = await xy(p, x, y);
  await p.mouse.click(pos.x, pos.y, options);
}
async function centerHit(p, id) {
  return p
    .locator(`#scene [data-object="${id}"] > g[transform]`)
    .first()
    .evaluate((el) => {
      const a = new DOMPoint(0, 0).matrixTransform(el.getScreenCTM());
      return document.elementFromPoint(a.x, a.y)?.closest('[data-object]')?.dataset.object;
    });
}
async function drawShape(p, key, x1, y1, x2, y2) {
  await click(p, 'tool:' + key, '#toolbox');
  await drag(p, await xy(p, x1, y1), await xy(p, x2, y2));
}
async function desktop(browser) {
  const p = await open(browser);
  assert.equal(await p.title(), '沉船打捞 · Kapsule 关卡设计交互原型');
  assert.equal(await val(p, 'x'), '29');
  assert.equal(await val(p, 'y'), '22');
  assert.equal(await val(p, 'speed'), '1.5');
  assert.equal(await count(p, 'fish'), 3);
  const baseline = await levelCount(p);
  for (const id of ['fish1', 'fish2', 'ray1', 'rock3', 'door1', 'treasure', 'exit1'])
    assert.equal(await centerHit(p, id), id, id);
  await drag(p, await xy(p, 29, 22), await xy(p, 31, 24));
  assert.equal(await val(p, 'x'), '31');
  assert.equal(await val(p, 'y'), '24');
  await click(p, 'undo');
  assert.equal(await val(p, 'x'), '29');
  await click(p, 'redo');
  assert.equal(await val(p, 'y'), '24');
  await p.keyboard.press('Control+z');
  const addFish = async (x, y) => drag(p, await center(action(p, 'pick:fish', '#library')), await xy(p, x, y));
  await addFish(48, 18);
  assert.equal(await val(p, 'x'), '48');
  assert.equal(await val(p, 'y'), '18');
  assert.equal(await count(p, 'fish'), 4);
  assert.equal(await levelCount(p), baseline + 1);
  await addFish(35, 19);
  assert.equal(await count(p, 'fish'), 5);
  assert.equal(await levelCount(p), baseline + 2);
  await edit(p, 'alias', '货舱慢游');
  await edit(p, 'speed', 0.6);
  assert.equal(await val(p, 'speed'), '0.6');
  assert.equal(await val(p, 'radius'), '8');
  await click(p, 'refs:fish', '#library');
  assert.equal(await p.locator('#results .lookup').count(), 5);
  await click(p, 'loc:fish1', '#modal');
  assert.equal(await val(p, 'speed'), '1.5');
  await click(p, 'back');
  assert.equal(await val(p, 'alias'), '货舱慢游');
  await p.locator('[data-fold=inherit] summary').click();
  await click(p, 'defaults:fish', '#inspect');
  await p.fill('[data-default=speed]', '2');
  assert.match(await p.innerText('#impact'), /5 个同源实例，3 个会随修改更新/);
  await click(p, 'close', '#modal');
  assert.equal(await val(p, 'speed'), '0.6');
  await click(p, 'defaults:fish', '#inspect');
  await p.fill('[data-default=speed]', '2');
  await click(p, 'submit');
  assert.equal(await val(p, 'speed'), '0.6');
  await click(p, 'restore:speed');
  assert.equal(await val(p, 'speed'), '2');
  await at(p, 54, 32);
  assert.equal(await val(p, 'speed'), '1.1');
  await at(p, 48, 18);
  assert.equal(await val(p, 'speed'), '2');
  await p.keyboard.press('Control+d');
  assert.equal(await count(p, 'fish'), 6);
  await p.keyboard.press('Delete');
  assert.equal(await count(p, 'fish'), 5);
  await p.keyboard.press('Control+z');
  assert.equal(await count(p, 'fish'), 6);
  await p.keyboard.press('Control+Shift+z');
  assert.equal(await count(p, 'fish'), 5);
  await at(p, 35, 19, { button: 'right' });
  await click(p, 'cloneNew', '#menu');
  await click(p, 'submit');
  assert.equal(await p.locator('[data-cap]').count(), 11);
  assert.equal(await count(p, 'fish'), 5);
  await click(p, 'undo');
  assert.equal(await p.locator('[data-cap]').count(), 10);
  await click(p, 'remove', '#params');
  assert.equal(await count(p, 'fish'), 4);
  await click(p, 'undo');
  assert.equal(await val(p, 'alias'), '货舱慢游');
  console.log(
    'PASS drag twice, locate, local overrides, shared impact/cancel, restore, clone, independent copy, remove and history'
  );
  await at(p, 48, 18);
  const size = await center(p.locator('[data-handle="3"]'));
  await drag(p, size, { x: size.x + 35, y: size.y + 20 });
  assert(Number(await val(p, 'w')) > 5);
  assert(Number(await val(p, 'h')) > 3);
  await click(p, 'restore:size');
  assert.equal(await val(p, 'w'), '3.6');
  const rotate = await center(p.locator('[data-handle="turn"]'));
  await drag(p, rotate, { x: rotate.x + 45, y: rotate.y + 40 });
  assert(Math.abs(Number(await val(p, 'a'))) > 30);
  await edit(p, 'a', 90);
  assert.equal(await val(p, 'a'), '90');
  await edit(p, 'x', 48);
  await edit(p, 'y', 18);
  await p.keyboard.press('Control+c');
  await p.keyboard.press('Control+v');
  assert.equal(await val(p, 'x'), '51');
  assert.equal(await count(p, 'fish'), 6);
  await p.keyboard.down('Shift');
  await at(p, 35, 19);
  await p.keyboard.up('Shift');
  assert.match(await p.innerText('#rightTitle'), /已选 2 项/);
  await edit(p, 'speed', 1);
  assert.equal(await val(p, 'speed'), '1');
  await click(p, 'replace');
  await p.selectOption('#replacement', 'gate');
  assert.match(await p.innerText('#impact'), /移动速度/);
  await click(p, 'close', '#modal');
  assert.equal(await count(p, 'gate'), 3);
  await click(p, 'replace');
  await p.selectOption('#replacement', 'gate');
  await click(p, 'submit');
  assert.equal(await count(p, 'gate'), 5);
  await click(p, 'undo');
  assert.equal(await count(p, 'gate'), 3);
  await p.keyboard.press('Control+g');
  assert(await action(p, 'ungroup', '#inspect').isVisible());
  await p.keyboard.press('Control+Shift+g');
  assert.equal(await action(p, 'ungroup', '#inspect').count(), 0);
  console.log(
    'PASS resize/rotate handles, numeric edit, copy/paste, multiselect, group, batch replacement preview and whole undo'
  );
  await p.close();
}

async function structure(browser) {
  const p = await open(browser, 1366, 850);
  await drawShape(p, 'room', 24, 1, 33, 6);
  assert.equal(await val(p, 'w'), '9');
  assert.equal(await val(p, 'h'), '5');
  await edit(p, 'name', '备件间');
  await click(p, 'view:map');
  assert(await p.locator('[data-node][aria-label="备件间"]').isVisible());
  const cargo = await center(p.locator('[data-node=cargo]'));
  await drag(p, cargo, { x: cargo.x + 55, y: cargo.y + 5 });
  await edit(p, 'name', '遗物货舱');
  await click(p, 'jumpNode', '#params');
  assert.equal(await val(p, 'x'), '32');
  assert.equal(await val(p, 'y'), '23');
  assert.equal(await val(p, 'name'), '遗物货舱');
  await click(p, 'back');
  assert(await p.locator('[data-node][aria-label="遗物货舱"]').isVisible());
  await click(p, 'tool:link', '#toolbox');
  await p.locator('[data-node=bridge]').click();
  await p.locator('[data-node=engine]').click();
  await p.fill('#value', '维修梯');
  await click(p, 'submit');
  assert.match(await p.innerText('#inspect'), /维修梯/);
  await click(p, 'undo');
  assert.doesNotMatch(await p.innerText('#inspect'), /维修梯/);
  await click(p, 'view:plan');
  await drawShape(p, 'wall', 47, 12, 55, 12);
  assert.equal(await val(p, 'w'), '8');
  assert.equal(await val(p, 'h'), '0.6');
  await drawShape(p, 'region', 31, 14, 37, 20);
  await edit(p, 'name', '安全区');
  await click(p, 'pick:stone', '#library');
  await at(p, 33, 17);
  await p.locator('[data-fold=levels] summary').click();
  assert.equal(await field(p, 'zone').locator('option:checked').innerText(), '安全区');
  await edit(p, 'alias', '避险岩石');
  await p.keyboard.press('Control+k');
  await p.fill('#searchAll', '安全区');
  await p.locator('#results button').first().click();
  assert.equal(await val(p, 'name'), '安全区');
  await edit(p, 'x', 36);
  await p.keyboard.press('Control+k');
  await p.fill('#searchAll', '避险岩石');
  await p.locator('#results button').first().click();
  assert.equal(await val(p, 'x'), '35');
  await click(p, 'fit', '#status');
  await click(p, 'view:events');
  await p.locator('[data-node=response]').click();
  await click(p, 'jumpNode', '#params');
  assert.equal(await val(p, 'alias'), '入口水密门');
  await click(p, 'back');
  assert(await p.locator('[data-node=response]').isVisible());
  await click(p, 'wires', '#params');
  assert(await p.locator('#scene path[marker-end="url(#logic)"]').count());
  await p.selectOption('#floor', 'deck');
  assert.equal(await p.locator('[data-object=fish1]').count(), 0);
  await click(p, 'tab:layers');
  await click(p, 'see:enemy');
  assert(!(await p.locator('[data-object=deck-fish]').count()));
  await click(p, 'see:enemy');
  assert(await p.locator('[data-object=deck-fish]').count());
  await click(p, 'lock:enemy');
  await at(p, 35, 24);
  assert(!(await field(p, 'speed').count()));
  await click(p, 'lock:enemy');
  await at(p, 35, 24);
  assert.equal(await val(p, 'speed'), '1.5');
  await p.check('[data-toggle=shadow]');
  assert(await p.isChecked('[data-toggle=shadow]'));
  await p.selectOption('#floor', 'hold');
  await click(p, 'tab:lib');
  assert.equal(await count(p, 'fish'), 3);
  await p.fill('#query', '#巡逻');
  assert.equal(await p.locator('.source').count(), 1);
  await p.fill('#query', '关卡构件');
  assert.equal(await p.locator('.source').count(), 5);
  await p.fill('#query', '不存在的构件');
  assert.match(await p.innerText('#library'), /没有匹配/);
  await click(p, 'clearFilter');
  await click(p, 'tiles');
  await p.selectOption('#filter', 'star');
  assert.equal(await p.locator('.source').count(), 2);
  await click(p, 'star:fish');
  assert.equal(await p.locator('.source').count(), 1);
  await click(p, 'tab:templates');
  const n = await countTemplateCaps(p);
  await click(p, 'pick:ambush');
  await at(p, 35, 15);
  assert.equal(await countTemplateCaps(p), n + 3);
  await click(p, 'undo');
  assert.equal(await countTemplateCaps(p), n);
  await click(p, 'tab:lib');
  await p.selectOption('#filter', 'all');
  await click(p, 'tiles');
  console.log(
    'PASS room, wall, region ownership, topology rename/independent drag/link, event jump/back, layers, filters and templates'
  );
  await p.keyboard.press('1');
  await p.check('[data-toggle=repeat]');
  await at(p, 19, 31);
  await at(p, 19, 16);
  assert.equal(await count(p, 'fish'), 5);
  await p.keyboard.press('2');
  await at(p, 31, 19);
  assert.equal(await count(p, 'ray'), 3);
  await click(p, 'done', '#params');
  assert(await action(p, 'multi', '#params').isVisible());
  await drag(p, await center(action(p, 'pick:gate', '#library')), await center(p.locator('[data-slot="0"]')));
  assert.equal(await p.locator('[data-slot="0"]').getAttribute('data-source'), 'gate');
  await drag(p, await center(p.locator('[data-slot="0"]')), await center(p.locator('[data-slot="2"]')));
  assert.equal(await p.locator('[data-slot="2"]').getAttribute('data-source'), 'gate');
  await drag(p, await center(p.locator('[data-slot="2"]')), await center(p.locator('#left')));
  assert.equal(await p.locator('[data-slot]').count(), 5);
  assert.equal(await count(p, 'gate'), 3);
  await click(p, 'barMenu');
  await click(p, 'bar:1');
  assert.equal(await p.locator('[data-slot="0"]').getAttribute('data-source'), 'tank');
  await click(p, 'focus', '#level');
  assert(!(await p.locator('#left').isVisible()));
  assert(!(await p.locator('#right').isVisible()));
  await click(p, 'focus', '#level');
  assert(await p.locator('#left').isVisible());
  assert(await p.locator('#right').isVisible());
  for (const [key, kind] of [
    ['r', '矩形'],
    ['o', '圆形'],
    ['l', '线条'],
    ['m', '测距']
  ]) {
    await p.keyboard.press(key);
    await drag(p, await xy(p, 18, 21), await xy(p, 23, 25));
    assert.equal(await val(p, 'name'), kind);
  }
  await p.keyboard.press('p');
  await at(p, 16, 22);
  await at(p, 19, 22);
  await at(p, 19, 25);
  await p.keyboard.press('Enter');
  assert.equal(await val(p, 'name'), '多边形');
  await p.keyboard.press('t');
  await at(p, 30, 12);
  await p.fill('#value', '水下检修');
  await click(p, 'submit');
  assert.equal(await val(p, 'name'), '水下检修');
  await p.keyboard.press('?');
  assert(await p.locator('#modal').isVisible());
  await p.keyboard.press('Escape');
  const split = await center(p.locator('[data-size=left]'));
  await drag(p, split, { x: split.x + 25, y: split.y });
  assert((await p.locator('#left').boundingBox()).width > 270);
  await click(p, 'json');
  assert.match(await p.innerText('#dialogBody'), /只读/);
  await p.keyboard.press('Escape');
  console.log(
    'PASS quickbar, continuous switch, reference-only removal, focus, hotkeys, sidebar resizing and read-only JSON'
  );
  await p.close();
}
async function countTemplateCaps(p) {
  return p.locator('#scene [data-object] svg').count();
}
async function simulation(browser) {
  const p = await open(browser, 1280, 800, false, true);
  assert.equal(await p.locator('html').getAttribute('data-theme'), 'dark');
  await click(p, 'theme');
  assert.equal(await p.locator('html').getAttribute('data-theme'), 'light');
  await click(p, 'preview');
  await click(p, 'play', '#params');
  await p.selectOption('#rate', '2');
  await p.locator('#time').fill('3');
  const fish = () =>
    p.locator('#scene [aria-label="巡游鱼 01"] > g[transform]').first().getAttribute('transform');
  const a = await fish();
  await p.locator('#time').fill('9');
  assert.notEqual(await fish(), a);
  await p.locator('#time').fill('3');
  assert.equal(await fish(), a);
  const dh = await center(p.locator('[data-size=dock]'));
  await drag(p, dh, { x: dh.x, y: dh.y - 30 });
  assert((await p.locator('#dockContent').boundingBox()).height > 200);
  await click(p, 'preview');
  assert.equal(await val(p, 'x'), '29');
  assert.equal(await val(p, 'y'), '22');
  await click(p, 'walk');
  await p.keyboard.press('d');
  assert.match(await p.innerText('#dockContent'), /移动 1 m/);
  await at(p, 53, 18);
  await p.keyboard.press('e');
  assert.match(await p.innerText('#dockContent'), /水密门关闭/);
  await click(p, 'walkback', '#params');
  assert.doesNotMatch(await p.innerText('#dockContent'), /水密门关闭/);
  await click(p, 'interact');
  assert.match(await p.innerText('#simValues'), /已取得/);
  await at(p, 63, 26);
  await click(p, 'interact');
  assert.match(await p.innerText('#dockContent'), /携带遗物撤离/);
  await click(p, 'walk');
  assert.equal(await val(p, 'alias'), '巡游鱼 01');
  await at(p, 21, 24);
  assert.equal(await val(p, 'open'), 'true');
  assert(await action(p, 'undo').isDisabled());
  await click(p, 'dock:issues', '#dockTabs');
  assert.match(await p.innerText('#dockContent'), /未检查/);
  await p.reload();
  assert.equal(await count(p, 'fish'), 3);
  assert.deepEqual(
    await p.evaluate(async () => [
      localStorage.length,
      sessionStorage.length,
      (await indexedDB.databases()).length
    ]),
    [0, 0, 0]
  );
  console.log(
    'PASS timeline scrub and deterministic replay, simulated pickup/door/rollback/escape, editor isolation, reset and empty storage'
  );
  await p.close();
}

async function touchscreen(browser) {
  const p = await open(browser, 390, 844, true, true);
  const dev = await p.context().newCDPSession(p);
  const touch = async (type, ...pts) =>
    dev.send('Input.dispatchTouchEvent', {
      type: 'touch' + type,
      touchPoints: pts.map(({ x, y }, i) => ({ x, y, id: i + 1, radiusX: 5, radiusY: 5 }))
    });
  const swipe = async (a, b, end = 'End') => {
    await touch('Start', a);
    for (let i = 1; i <= 8; i++)
      await touch('Move', { x: a.x + ((b.x - a.x) * i) / 8, y: a.y + ((b.y - a.y) * i) / 8 });
    await touch(end);
  };
  const tap = (key, root = '') => action(p, key, root).tap();
  const tapWorld = async (x, y) => {
    const v = await xy(p, x, y);
    await p.touchscreen.tap(v.x, v.y);
  };
  const drawer = async (key) => {
    await tap(key, '#mobile');
    assert(await p.locator('#' + key).isVisible());
    assert(!(await p.locator(key === 'right' ? '#left' : '#right').isVisible()));
  };
  await drawer('left');
  await tap('pick:fish', '#library');
  assert(!(await p.locator('#left').isVisible()));
  await tapWorld(44, 4);
  assert.equal(await count(p, 'fish'), 4);
  await drawer('right');
  assert.equal(await val(p, 'x'), '44');
  assert.equal(await val(p, 'y'), '4');
  await tap('dismiss', '#right');
  await swipe(await xy(p, 44, 4), await xy(p, 39, 5));
  await drawer('right');
  assert.equal(await val(p, 'x'), '39');
  assert.equal(await val(p, 'y'), '5');
  await tap('dismiss', '#right');
  const resize = await center(p.locator('[data-handle="3"] rect'));
  await swipe(resize, { x: resize.x + 21, y: resize.y + 16 });
  await drawer('right');
  assert(Number(await val(p, 'w')) > 6);
  assert(Number(await val(p, 'h')) > 4);
  await tap('dismiss', '#right');
  const turn = await center(p.locator('[data-handle=turn]'));
  await swipe(turn, { x: turn.x + 48, y: turn.y + 58 });
  await drawer('right');
  assert(Math.abs(Number(await val(p, 'a'))) > 50);
  await tap('dismiss', '#right');
  await tap('undo', '#head');
  await tap('redo', '#head');
  const before = await xy(p, 35, 23);
  await touch('Start', { x: 145, y: 420 }, { x: 245, y: 420 });
  await touch('Move', { x: 120, y: 395 }, { x: 300, y: 395 });
  await touch('Move', { x: 95, y: 390 }, { x: 335, y: 390 });
  await touch('End');
  assert.equal(await p.innerText('#zoomLabel'), '240%');
  const after = await xy(p, 35, 23);
  assert(after.x > before.x && after.y < before.y);
  assert.equal(await count(p, 'fish'), 4);
  await tap('fit', '#status');
  await tapWorld(29, 22);
  await drawer('right');
  assert.equal(await val(p, 'alias'), '巡游鱼 01');
  await tap('dismiss', '#right');
  await tap('multi', '#mobile');
  await tapWorld(54, 32);
  assert.match(await p.innerText('#picked'), /2/);
  await drawer('right');
  assert.equal(await field(p, 'speed').getAttribute('placeholder'), '混合');
  assert.equal(await val(p, 'speed'), '');
  await tap('dismiss', '#right');
  await tap('multi', '#mobile');
  await tapWorld(10, 4);
  await touch('Start', await xy(p, 14, 29));
  await p.waitForSelector('#menu:not([hidden])', { timeout: 2000 });
  await touch('End');
  await tap('clone', '#menu');
  assert.equal(await count(p, 'ray'), 3);
  await tap('undo', '#head');
  assert.equal(await count(p, 'ray'), 2);
  await tap('tools', '#mobile');
  await tap('tool:room', '#menu');
  await swipe(await xy(p, 32, 3), await xy(p, 41, 6));
  await drawer('right');
  assert.equal(await val(p, 'name'), '房间');
  await tap('dismiss', '#right');
  await tap('pick:stone', '#quick');
  await tap('cancel', '#params');
  assert.equal(await count(p, 'stone'), 6);
  await drawer('left');
  await tap('pick:gate', '#library');
  await p.locator('#params [data-toggle=repeat]').tap();
  await tapWorld(11, 4);
  await tapWorld(22, 4);
  await tap('done', '#params');
  assert.equal(await count(p, 'gate'), 5);
  await tap('walk', '#level');
  await tapWorld(53, 18);
  await tap('interact');
  await tapWorld(63, 26);
  await tap('interact');
  assert.match(await p.innerText('#dockContent'), /携带遗物撤离/);
  await tap('walk', '#level');
  assert.equal(await count(p, 'gate'), 5);
  console.log(
    'PASS touch drawer, place, move, resize, turn, pinch + pan, independent multiselect, long press, room, cancel, repeat, walk'
  );
  await p.close();
}

async function components(browser) {
  const p = await open(browser);
  await p.keyboard.press('Control+k');
  await p.fill('#searchAll', '敌人 #视野');
  await p.selectOption('#searchScope', 'over');
  assert.equal(await p.locator('#results button').count(), 1);
  await p.selectOption('#searchScope', 'placed');
  assert.equal(await p.locator('#results button').count(), 5);
  await p.click('#selectResults');
  assert.match(await p.innerText('#rightTitle'), /已选 3 项/);
  await at(p, 29, 22);
  await field(p, 'speed').fill('2.4');
  await field(p, 'radius').click();
  assert.equal(await p.evaluate(() => document.activeElement.dataset.field), 'radius');
  await field(p, 'radius').fill('9');
  await click(p, 'rotate');
  assert.equal(await val(p, 'a'), '90');
  await click(p, 'components');
  await click(p, 'copyComp:range');
  await click(p, 'close', '#modal');
  await at(p, 54, 32);
  await click(p, 'components');
  await click(p, 'pasteComp:range');
  assert.equal(await val(p, 'radius'), '9');
  assert.equal(await val(p, 'speed'), '1.1');
  await click(p, 'components');
  await click(p, 'removeComp:range');
  await click(p, 'submit');
  assert.equal(await field(p, 'radius').count(), 0);
  await click(p, 'components');
  await click(p, 'resetComp:range');
  assert.equal(await val(p, 'radius'), '8');
  await click(p, 'components');
  await click(p, 'resetComp:obstacle');
  assert.equal(await val(p, 'blocks'), 'true');
  await field(p, 'sight').selectOption('false');
  assert.equal(await val(p, 'sight'), 'false');
  await at(p, 29, 22);
  assert.equal(await field(p, 'blocks').count(), 0);
  assert.equal(await val(p, 'radius'), '9');
  await field(p, 'alias').fill('本关巡游鱼');
  await click(p, 'view:map');
  assert(await p.locator('[data-node=cargo]').isVisible());
  await click(p, 'view:plan');
  await at(p, 29, 22);
  assert.equal(await val(p, 'alias'), '本关巡游鱼');
  await click(p, 'tool:wall', '#toolbox');
  await p.uncheck('[data-toggle=wallSight]');
  await drag(p, await xy(p, 25, 3), await xy(p, 32, 3));
  assert.equal(await val(p, 'sight'), 'false');
  assert.equal(await val(p, 'blocks'), 'true');
  await click(p, 'tool:route', '#toolbox');
  await at(p, 16, 28);
  await at(p, 14, 30);
  await at(p, 11, 27);
  await click(p, 'done', '#params');
  assert.equal(await val(p, 'name'), '路线');
  await drag(p, await xy(p, 14, 30), await xy(p, 16, 32));
  assert.match(await p.innerText('#inspect'), /16 m, 32 m/);
  await click(p, 'newCap');
  await p.fill('#value', '实验浮标');
  await click(p, 'submit');
  await at(p, 42, 7);
  assert.equal(await levelCount(p), 27);
  await p.keyboard.press('Control+c');
  await p.keyboard.press('Control+z');
  await p.keyboard.press('Control+z');
  await p.keyboard.press('Control+v');
  assert.match(await p.innerText('#toast'), /已撤销/);
  await click(p, 'barMenu');
  await click(p, 'newBar');
  await p.fill('#value', '试用');
  await click(p, 'submit');
  await click(p, 'undo');
  assert.equal(await p.locator('#quick .slot').count(), 5);
  console.log(
    'PASS adjacent field/click, component copy/remove/restore, per-instance scope, independent wall settings, waypoint, new capsule and undo guards'
  );
  await p.close();
}
async function viewportMatrix(browser) {
  for (const [width, height] of [
    [320, 640],
    [375, 812],
    [390, 844],
    [640, 360],
    [768, 1024],
    [844, 390],
    [1024, 768],
    [1280, 800],
    [1440, 900],
    [1920, 1080]
  ]) {
    const phone = width < 940,
      coarse = width <= 1024;
    const p = await open(browser, width, height, coarse);
    const checkLayout = async (label) => {
      const errors = await p.evaluate(() => {
        const issues = [];
        for (const el of document.querySelectorAll(
          '#app,#head,#level,#workspace,#center,#status,#left,#library,#right,#inspect,#params,#mobile,#dockTabs,#dialogBody'
        )) {
          if (el.clientWidth && el.scrollWidth > el.clientWidth + 2)
            issues.push(el.id + ' overflow ' + (el.scrollWidth - el.clientWidth));
        }
        for (const el of document.querySelectorAll('#head button,#level button,#mobile button')) {
          const r = el.getBoundingClientRect();
          if (!r.width || !r.height) continue;
          if (r.x < -1 || r.right > innerWidth + 1) issues.push('clipped ' + el.dataset.act);
        }
        if (
          document.documentElement.scrollWidth > innerWidth ||
          document.documentElement.scrollHeight > innerHeight + 1
        )
          issues.push('page overflow');
        return issues;
      });
      assert.deepEqual(errors, [], width + ' × ' + height + ' ' + label + ' ' + JSON.stringify(errors));
    };
    await checkLayout('plan');
    if (phone) {
      await action(p, 'left', '#mobile').tap();
      await checkLayout('library');
      await action(p, 'pick:fish', '#library').tap();
      const pos = await xy(p, 25, 18);
      await p.touchscreen.tap(pos.x, pos.y);
      assert.equal(await count(p, 'fish'), 4);
      await action(p, 'right', '#mobile').tap();
      await checkLayout('properties');
      assert.equal(await val(p, 'x'), '25');
      if (width === 390) {
        await field(p, 'speed').focus();
        await p.setViewportSize({ width, height: 530 });
        await p.waitForFunction(() => innerHeight === 530);
        assert(await p.locator('#right').isVisible());
        assert.equal(await p.evaluate(() => document.activeElement.dataset.field), 'speed');
        await p.setViewportSize({ width, height });
      }
      await action(p, 'dismiss', '#right').tap();
    }
    await click(p, 'view:map');
    await checkLayout('map');
    await click(p, 'view:events');
    await checkLayout('events');
    await click(p, 'view:plan');
    await click(p, 'preview');
    await checkLayout('preview');
    await click(p, 'preview');
    await click(p, 'walk');
    await checkLayout('walk');
    await click(p, 'walk');
    if (height > 510) {
      await click(p, 'theme');
      await checkLayout('dark');
      assert.equal(await p.locator('html').getAttribute('data-theme'), 'dark');
    }
    await p.close();
  }
  console.log(
    'PASS ten viewport sizes, touch drawers, soft keyboard height, switching views, sessions, light/dark and no shell overflow'
  );
}
async function main() {
  const wk = process.env.LD_WEBKIT === '1';
  const b = wk ? await require('playwright').webkit.launch() : await chromium.launch({ channel: 'chrome' });
  try {
    console.log(b.browserType().name(), b.version());
    await desktop(b);
    await structure(b);
    await components(b);
    await simulation(b);
    if (!wk) await touchscreen(b);
    await viewportMatrix(b);
    assert.deepEqual(unexpected, []);
    console.log('PASS no network requests or script errors');
  } finally {
    await b.close();
  }
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

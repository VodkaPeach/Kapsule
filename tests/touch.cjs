const { chromium, webkit } = require('playwright');
const assert = require('node:assert/strict');
const { open, download, reload, upload, errors, library, command } = require('./foundation.cjs');
const { action, change, view, capsule, create, dialog } = require('./mapping.cjs');
const field = (k) => 'dialog[open] [name="' + k + '"]';
const submit = (p) => p.click('dialog[open] [value=ok]');
const plan = async (p) => (await download(p)).controls.plans[0];
const drag = async (p, sel, dx, dy) => {
  const box = await p.locator(sel).first().boundingBox();
  const x = box.x + box.width / 2,
    y = box.y + box.height / 2;
  await p.mouse.move(x, y);
  await p.mouse.down();
  await p.mouse.move(x + dx, y + dy, { steps: 6 });
  await p.mouse.up();
};
async function layout(p) {
  await view(p, 'touch');
  const a = await create(p, '突进'),
    b = await create(p, '手雷', 'item');
  const drop = async id => {
    await p.dragAndDrop(capsule(id), '[data-screen]');
    // WebKit can finish the native drop without releasing Playwright's primary mouse button.
    if (p.context().browser().browserType().name() === 'webkit') await p.mouse.up();
  };
  await drop(a);
  await drag(p, '[data-node]', -100, 0);
  await drop(b);
  const initial = await plan(p);
  assert.deepEqual(
    initial.nodes.map((n) => n.type),
    ['圆形', '方形']
  );
  assert.deepEqual(
    initial.bindings.map((r) => r.base.targets),
    [[a], [b]]
  );
  await p.click(action('style'));
  for (const k of ['hitW', 'hitH', 'dx', 'dy', 'angle'])
    await p.fill(field(k), k.startsWith('hit') ? '110' : k === 'angle' ? '15' : '5');
  await submit(p);
  await p.click(action('hits'));
  const n = (await plan(p)).nodes[1];
  assert.deepEqual([n.w, n.h, n.hitW, n.hitH, n.dx, n.dy, n.angle], [80, 80, 110, 110, 5, 5, 15]);
  await drag(p, '[data-resize]', -20, -20);
  assert((await plan(p)).nodes[1].w > 80);
  await p.click('#btn-undo');
  await p.click('[data-value=locked]');
  await drag(p, '[data-node="' + n.id + '"]', 50, 10);
  assert.equal((await plan(p)).nodes[1].x, n.x);
  await p.click('[data-value=locked]');
  await p.click('[data-value=hidden]');
  assert.equal(await p.locator('[data-node]').count(), 1);
  await p.click('[data-value=hidden]');
  await p.click('[data-node="' + initial.nodes[0].id + '"]', { modifiers: ['Shift'] });
  await p.click('.node-tools summary');
  await p.click('[data-value=alignX]');
  const list = (await plan(p)).nodes;
  assert.equal(list[0].x, list[1].x);
  await p.click('#btn-undo');
  await p.selectOption(change('addNode'), '滑条');
  const before = await plan(p);
  await reload(p);
  assert.deepEqual(await plan(p), before);
  console.log(
    'PASS #11 typed drop, movement, independent hitbox, resize, lock, hide, align, undo and reopen'
  );
  return { a, b };
}
async function screens(p, ids) {
  await view(p, 'touch');
  const n = (await plan(p)).nodes[1];
  await p.selectOption(change('node'), n.id);
  const current = () => p.evaluate(() => K.touch.project(K.ctx.scheme.nodes[1], K.touch.screen(K.ctx)));
  await p.click(action('pin'));
  await p.selectOption(field('anchor'), '右下');
  await submit(p);
  assert.equal((await current()).x, n.x);
  await p.selectOption(change('screen'), '4:3');
  assert.equal((await current()).x, n.x + 800 - 975);
  assert.equal((await current()).y, n.y + 150);
  await p.click('[data-value=deviceOverride]');
  await p.click(action('style'));
  await p.fill(field('x'), '370');
  await submit(p);
  assert.equal((await current()).x, 370);
  await p.selectOption(change('screen'), '19.5:9');
  assert.equal((await current()).x, n.x);
  await p.selectOption(change('screen'), '4:3');
  await p.click(action('restoreNode'));
  assert.equal((await current()).x, n.x + 800 - 975);
  await p.click(action('turn'));
  await p.click(action('configure'));
  await p.fill(field('left'), '45');
  await p.selectOption(field('cut'), '灵动岛');
  await submit(p);
  await p.click(action('compareScreen'));
  assert.equal(await p.locator('.screen-pair svg').count(), 2);
  await submit(p);
  await reload(p);
  assert.equal((await plan(p)).screen.cut, '灵动岛');
  console.log('PASS #12 safe-area pins, screen switch, local override, restore and comparison');
}
async function gestures(p, ids) {
  await view(p, 'touch');
  await p.selectOption(change('addNode'), '技能轮盘');
  const wheel = (await plan(p)).nodes.at(-1);
  await p.selectOption(change('sector'), wheel.id + '/2');
  await p.selectOption(change('target'), ids.a);
  await p.click(action('bind'));
  await p.selectOption(change('phase'), '瞄准');
  assert.match(await p.textContent('[data-screen]'), /瞄准/);
  await p.selectOption(change('addNode'), '多指手势');
  await p.click(action('gesture'));
  await p.selectOption(field('start'), '排除其他控件');
  await p.selectOption(field('end'), '右半屏');
  await p.selectOption(field('kind'), '双指旋转');
  await p.fill(field('fingers'), '2');
  await p.fill(field('trace'), '20,10 100,150 200,170');
  await submit(p);
  assert(await p.locator('[data-screen] mask').count());
  await p.click(action('scatter'));
  await p.selectOption(field('pattern'), '扇形');
  await p.selectOption(field('items'), [ids.a, ids.b]);
  await submit(p);
  await reload(p);
  const data = await plan(p);
  assert.equal(data.nodes.at(-1).group, data.nodes.at(-2).group);
  assert(data.bindings.some((r) => r.base.keys[0] === wheel.id + '/2'));
  assert.deepEqual(data.nodes.at(-3).trace, [
    [20, 10],
    [100, 150],
    [200, 170]
  ]);
  console.log('PASS #13 sector binding, aiming, gesture exclusions, custom trace and grouped fan');
}
async function media(p, ids) {
  await view(p, 'touch');
  assert.equal(await p.inputValue(change('editScope')), 'device');
  await p.selectOption(change('editScope'), 'base');
  const original = await plan(p);
  const image = await p.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 16;
    canvas.height = 8;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffa200';
    ctx.fillRect(0, 0, 16, 8);
    return canvas.toDataURL();
  });
  const pick = async (value) => {
    const pending = p.waitForEvent('filechooser');
    await p.click(action('picture') + '[data-value="' + value + '"]');
    await (
      await pending
    ).setFiles({
      name: 'image.png',
      mimeType: 'image/png',
      buffer: Buffer.from(image.split(',')[1], 'base64')
    });
  };
  await pick('background');
  await p.click(action('background'));
  await p.fill(field('left'), '10');
  await p.fill(field('x'), '25');
  await submit(p);
  await p.selectOption(change('hud'), '血条');
  await p.click(action('style'));
  await p.fill(field('sample'), '42');
  await submit(p);
  await pick('icon');
  await p.waitForSelector('[data-node] image');
  const data = await download(p);
  const fresh = data.controls.plans[0];
  assert.equal(fresh.nodes.at(-1).sample, '42');
  assert.equal(fresh.bindings.length, original.bindings.length);
  assert.equal(fresh.backgrounds[''].left, 10);
  assert.equal(Object.keys(data.controls.media).length, 2);
  await reload(p);
  assert.deepEqual(await plan(p), fresh);
  await view(p, 'touch');
  assert.equal(await p.locator('[data-screen] image').count(), 2);
  await p.click(action('mediaToggle') + '[data-value=delete]');
  assert.equal(await p.locator('[data-screen] image').count(), 1);
  await p.click('#btn-undo');
  const damaged = structuredClone(data);
  damaged.controls.media = {};
  await upload(p, damaged);
  await p.getByText(/缺少底图/).waitFor();
  assert.deepEqual(await plan(p), fresh);
  await library(p);
  await command(p, '当前', 'copy');
  await library(p);
  await p.locator('.project-row').last().locator('[data-command=open]').click();
  await view(p, 'touch');
  await p.click(action('mediaToggle') + '[data-value=delete]');
  await library(p);
  await command(p, '副本', 'open');
  await view(p, 'touch');
  assert.equal(await p.locator('[data-screen] image').count(), 2);
  for (const type of ['paste', 'drop']) {
    await p.evaluate(async (type) => {
      const dt = new DataTransfer();
      const canvas = document.createElement('canvas');
      // WebKit can decode WebP but canvas.toBlob('image/webp') falls back to PNG.
      const webp = 'UklGRkgAAABXRUJQVlA4WAoAAAAQAAAAAwAAAwAAQUxQSAkAAAABBxAREYiI/gcAVlA4IBgAAAAwAQCdASoEAAQAAUAmJaQAA3AA/v02aAA=';
      const blob = type === 'drop'
        ? await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg'))
        : new Blob([Uint8Array.from(atob(webp), c => c.charCodeAt(0))], { type: 'image/webp' });
      dt.items.add(new File([blob], 'bg', { type: blob.type }));
      const event =
        type === 'paste'
          ? new ClipboardEvent(type, { clipboardData: dt, bubbles: true })
          : new DragEvent(type, { dataTransfer: dt, bubbles: true });
      document.querySelector('#mapping-area').dispatchEvent(event);
    }, type);
    await p.waitForFunction(
      (type) =>
        document
          .querySelector('[data-screen] image')
          .getAttribute('href')
          .startsWith('data:image/' + (type === 'drop' ? 'jpeg' : 'webp')),
      type
    );
  }
  console.log('PASS #15 background crop, HUD without mappings, image, reload, remove, undo, missing asset');
}
async function archive(p, ids) {
  const io = async (page, act) => {
    await page.click('#btn-io-menu');
    await page.click('[data-action=' + act + ']');
  };
  const title = '#board-title-input';
  const name = await p.inputValue(title);
  await io(p, 'snapshots');
  await p.fill(field('name'), '初稿');
  await p.click('dialog[open] [value=create]');
  await p.fill(title, '后续修改');
  await io(p, 'snapshots');
  await p.click('dialog[open] [value=restore]');
  assert.equal(await p.inputValue(title), name);
  await io(p, 'snapshots');
  await p.click('dialog[open] [value=restore]');
  assert.equal(await p.inputValue(title), '后续修改');
  const original = await download(p);
  const pending = p.waitForEvent('download');
  await io(p, 'archive-as');
  const result = await pending;
  const file = await result.path();
  require('node:child_process').execFileSync('unzip', ['-t', file]);
  const buffer = await require('node:fs/promises').readFile(file);
  const clean = await open(p.context().browser());
  const load = (bytes) =>
    clean.setInputFiles('#archive-file', {
      name: 'demo.kapsule',
      mimeType: 'application/zip',
      buffer: bytes
    });
  await load(buffer);
  await clean.getByText(/已打开工程文件/).waitFor();
  await reload(clean);
  assert.deepEqual(await download(clean), original);
  const corrupt = Buffer.from(buffer);
  corrupt[62] ^= 1;
  await load(corrupt);
  await clean.getByText(/工程未打开/).waitFor();
  assert.deepEqual(await download(clean), original);
  await clean.evaluate(() => {
    window.showSaveFilePicker = async () => {
      throw new DOMException('取消', 'AbortError');
    };
  });
  await io(clean, 'archive-as');
  await clean.evaluate(() => {
    window.showSaveFilePicker = undefined;
  });
  assert.deepEqual(await download(clean), original);
  await clean.context().close();
  console.log('PASS #16 snapshot reversal, ZIP integrity, clean import, broken archive and cancelled save');
}
async function main() {
  const browser = await (process.env.LD_WEBKIT ? webkit.launch() : chromium.launch({ channel: 'chrome' }));
  try {
    const page = await open(browser);
    const ids = await layout(page);
    await screens(page, ids);
    await gestures(page, ids);
    await media(page, ids);
    await archive(page, ids);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
}
module.exports = { layout, plan, submit, field, drag };
if (require.main === module)
  main().catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });

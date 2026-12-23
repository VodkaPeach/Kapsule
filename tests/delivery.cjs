const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const { open, errors, download, upload, library, command, ready, reload } = require('./foundation.cjs');
const { action, change, view, dialog } = require('./mapping.cjs');
const { field, submit, plan } = require('./touch.cjs');
async function fileFrom(p, selector) {
  const pending = p.waitForEvent('download');
  await p.click(selector);
  const file = await pending;
  return fs.readFile(await file.path());
}
async function templates(p) {
  await view(p, 'overview');
  const tab = () => p.click('[data-resource=templates]');
  for (let i = 0; i < 8; i++) {
    await tab();
    await p.click('[data-value=builtin' + i + ']' + action('apply'));
    await submit(p);
    assert.equal(await p.locator('#device-drawing .device').count(), 3);
    assert((await plan(p)).name);
    assert(await p.locator('#matrix [data-item]').count());
    if (i !== 7) await p.click('#btn-undo');
  }
  const data = await download(p);
  const scheme = data.controls.plans.at(-1);
  assert.equal(scheme.name, '移动端单手');
  data.items[1].title = data.items[0].title;
  scheme.bindings[0].base.refs = [data.items[1].id];
  data.controls.media = { img: await p.evaluate(() => document.createElement('canvas').toDataURL()) };
  scheme.nodes[0].icon = 'img';
  await upload(p, data);
  await p.getByText(/已打开工程文件/).waitFor();
  await view(p, 'overview');
  await p.selectOption(change('plan'), scheme.id);
  await tab();
  await p.click(action('saveTemplate'));
  await p.fill(field('name'), '跨工程测试');
  await submit(p);
  const custom = '.template-row:has-text("跨工程测试")';
  await p.waitForSelector(custom);
  const file = await fileFrom(p, custom + ' ' + action('exportTemplate'));
  await library(p);
  dialog(p, '新工程');
  await p.click('#new-project');
  await ready(p);
  await library(p);
  dialog(p);
  await p.locator('.project-row').nth(1).locator('[data-command=delete]').click();
  await ready(p);
  await p.keyboard.press('Escape');
  await view(p, 'overview');
  await tab();
  await p.click(custom + ' ' + action('apply'));
  await p.click('dialog[open] [data-cancel]');
  assert.equal((await download(p)).items.length, 0);
  await p.click(custom + ' ' + action('apply'));
  await submit(p);
  const copy = await download(p);
  const applied = copy.controls.plans.at(-1);
  assert.notEqual(copy.items[0].id, data.items[0].id);
  assert.equal(applied.bindings[0].base.refs[0], copy.items[1].id);
  assert.equal(copy.controls.media[applied.nodes[0].icon], data.controls.media.img);
  await tab();
  await p.setInputFiles('#template-file', {
    name: 'template.json',
    mimeType: 'application/json',
    buffer: file
  });
  await p.locator(custom).nth(1).waitFor();
  await p
    .locator(custom + ' ' + action('apply'))
    .first()
    .click();
  await p.selectOption(field('mode'), '仅布局');
  await submit(p);
  const layout = (await download(p)).controls.plans.at(-1);
  assert.equal(layout.bindings.length, 0);
  assert(layout.nodes.length);
  await p.click('#btn-undo');
  console.log(
    'PASS #22 eight starter templates, cross-project reuse, source deletion, refs, media, cancel and layout only'
  );
  return applied.id;
}
async function share(p, id) {
  await p.selectOption(change('plan'), id);
  dialog(p, '战斗');
  await p.selectOption(change('sceneCommand'), 'new');
  const state = await download(p);
  await p.click(action('share'));
  await p.click('dialog[open] [value=present]');
  // Chromium can deny fullscreen in an incognito context. The viewer must still cover the viewport.
  assert(
    await p
      .locator('.viewer-body')
      .evaluate((el) => el.clientWidth === innerWidth && el.clientHeight === innerHeight)
  );
  const frame = p.frameLocator('.viewer iframe');
  await frame.locator('section:visible tr[data-id] button').first().click();
  assert(await frame.locator('.plate .active').count());
  await p.keyboard.press('Delete');
  await p.keyboard.press('Control+z');
  await p.click('dialog.viewer button');
  await p.waitForFunction(() => !document.fullscreenElement && !document.querySelector('dialog.viewer'));
  assert.deepEqual(await download(p), state);
  await p.click(action('share'));
  const content = await fileFrom(p, 'dialog[open] [value=html]');
  const other = await p.context().browser().newContext({ offline: true });
  const offline = await other.newPage();
  const path = require('node:path');
  const directory = await fs.mkdtemp(path.join(require('node:os').tmpdir(), 'kapsule-share-'));
  const html = path.join(directory, '离线展示.html');
  try {
    await fs.writeFile(html, content);
    await offline.goto(require('node:url').pathToFileURL(html).href);
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
  await offline.selectOption('select', { label: '战斗' });
  await offline.click('button[data-view=gamepad]');
  assert.equal(await offline.locator('[data-device]:visible').count(), 1);
  await offline.locator('section:visible [data-key=LS]').first().click();
  assert(await offline.locator('tr.active').count());
  assert.equal(await offline.locator('input,textarea,[contenteditable]').count(), 0);
  await other.close();
  console.log('PASS #23 isolated viewer, keyboard read-only, offline HTML scene switching and highlighting');
}
async function graphics(p, id) {
  const graphic = async (format, platform, background, all = false) => {
    await p.click(action('graphics'));
    await p.selectOption(field('format'), format);
    await p.selectOption(field('platform'), platform);
    await p.selectOption(field('background'), background);
    if (all) await p.selectOption(field('scene'), '*');
    return fileFrom(p, 'dialog[open] button[value=export]');
  };
  const png = await graphic('PNG', 'touch', '透明');
  const pixels = await p.evaluate(async (base64) => {
    const image = new Image();
    image.src = 'data:image/png;base64,' + base64;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(image, 0, 0);
    return [image.width, image.height, ctx.getImageData(0, 0, 1, 1).data[3]];
  }, png.toString('base64'));
  assert.deepEqual(pixels, [1800, 1200, 0]);
  const vector = (await graphic('SVG', '*', '深色', true)).toString();
  assert.match(vector, /战斗/);
  assert.match(vector, /<path/);
  assert.match(vector, /<text/);
  assert(!vector.includes('data-resize'));
  const doc = await graphic('PDF', '*', '浅色', true);
  if (process.env.KAPSULE_ARTIFACTS) await fs.writeFile(process.env.KAPSULE_ARTIFACTS + '/devices.pdf', doc);
  const info = require('node:child_process').execFileSync('pdfinfo', ['-'], { input: doc }).toString();
  assert.match(info, /Pages:\s+2/);
  console.log('PASS #24 transparent PNG, SVG vectors and effective scene titles, two PDF pages');
}
async function reports(p, id) {
  const raw = await download(p);
  const active = raw.controls.plans.find((t) => t.id === id);
  const title = '中文,"换行"\n第二行';
  raw.items[0].title = title;
  const r = active.bindings[0].base;
  Object.assign(r, {
    mode: '组合输入',
    keys: ['左Shift', '鼠标左键'],
    condition: '近处, "有效"',
    priority: 7
  });
  await upload(p, raw);
  await p.getByText(/已打开工程文件/).waitFor();
  await view(p, 'overview');
  await p.selectOption(change('plan'), id);
  const report = async (format) => {
    await p.click(action('report'));
    await p.selectOption(field('format'), format);
    return fileFrom(p, 'dialog[open] [value=export]');
  };
  const json = JSON.parse(await report('JSON'));
  assert.equal(json.type, 'kapsule-mapping-report');
  assert.equal(json.rows[0]['胶囊'], title);
  assert.equal(json.rows[0]['优先级'], 7);
  assert.equal(json.rows[0]['条件文字'], r.condition);
  assert.equal(json.rows[0]['输入位'], '左Shift + 鼠标左键');
  const csv = await report('CSV'),
    xlsx = await report('XLSX');
  const cmd = require('node:child_process').execFileSync;
  const parse = (script, data) => JSON.parse(cmd('python3', ['-c', script], { input: data }).toString());
  const csvRows = parse(
    'import csv,sys,json,io;print(json.dumps(list(csv.reader(io.TextIOWrapper(sys.stdin.buffer,encoding="utf-8-sig",newline="")))))',
    csv
  );
  const excelRows = parse(
    'import openpyxl,sys,json,io;print(json.dumps(list(openpyxl.load_workbook(io.BytesIO(sys.stdin.buffer.read())).active.values)))',
    xlsx
  );
  assert.deepEqual(csvRows, excelRows);
  assert.equal(csvRows[1][5], title);
  assert.equal(csvRows.length, json.rows.length + 1);
  const md = (await report('Markdown')).toString();
  assert.match(md, /第二行/);
  assert.match(md, /继承通用/);
  console.log('PASS #25 JSON and Markdown, CSV and XLSX full cell parity with quotes, commas and newlines');
}
async function fullscreen() {
  const profile = await chromium.launchPersistentContext('', { channel: 'chrome', headless: true });
  try {
    const p = await profile.newPage();
    p.setDefaultTimeout(5000);
    p.on('pageerror', (e) => errors.push(e));
    await p.goto(
      require('node:url').pathToFileURL(require('node:path').join(__dirname, '..', 'index.html')).href
    );
    await ready(p);
    await view(p, 'overview');
    await p.click(action('share'));
    await p.click('dialog[open] [value=present]');
    await p.waitForFunction(() => document.fullscreenElement?.classList.contains('viewer-body'));
    await p.click('dialog.viewer button');
    await p.waitForFunction(() => !document.fullscreenElement && !document.querySelector('dialog.viewer'));
    assert(await p.isVisible('#matrix'));
    console.log('PASS #23 native fullscreen and return to editor in a temporary Chrome profile');
  } finally {
    await profile.close();
  }
}
async function main() {
  await fullscreen();
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    const page = await open(browser);
    const id = await templates(page);
    await share(page, id);
    await graphics(page, id);
    await reports(page, id);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
}
if (require.main === module)
  main().catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });

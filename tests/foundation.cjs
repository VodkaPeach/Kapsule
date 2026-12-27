// Run with Playwright and Chrome. Every scenario uses a disposable browser profile.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const http = require('node:http');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

const root = path.resolve(__dirname, '..');
const file = pathToFileURL(path.join(root, 'index.html')).href;
const capsule = (id, title, groupId, x = 0, y = 0) => ({
  id,
  title,
  groupId,
  x,
  y,
  placed: x !== 0,
  notes: '',
  summary: '',
  attrs: [{ key: '消耗', value: '10', pinned: true }]
});
const legacy = {
  version: 2,
  meta: { title: '旧工程', updatedAt: '2026-01-01T00:00:00.000Z' },
  groups: [
    { id: 'verbs', name: '核心动词', color: '#1144ff' },
    { id: 'objects', name: '道具与能力', color: '#bb7700' },
    { id: 'fixed-action', name: '动作', color: '#cc1111' }
  ],
  items: [
    capsule('a', '跑', 'verbs', 70, 130),
    capsule('b', '跳', 'objects', 310, 130),
    capsule('c', '飞', null, 175, 360),
    capsule('p', '对话', 'fixed-action'),
    capsule('q', '拾取', 'objects'),
    capsule('r', '投掷', 'fixed-action')
  ],
  relationTypes: [{ id: 'dep', name: '依赖', color: '#2277ff', dash: 'solid', direction: 'forward' }],
  edges: [{ id: 'ab', from: 'a', to: 'b', relationTypeId: 'dep', label: '', notes: '' }],
  systems: [{ id: 'sys', name: '移动', nodeIds: ['a', 'b'], edgeIds: ['ab'], notes: '', color: '#2255ee' }],
  viewport: { x: 60, y: 55, zoom: 1 }
};

const errors = [];
async function open(browser, url = file, init) {
  const context = await browser.newContext({ viewport: { width: 1400, height: 850 } });
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  page.on('pageerror', (e) => {
    errors.push(e);
    console.error(e);
  });
  await page.addInitScript(() => {
    window.showSaveFilePicker = window.showOpenFilePicker = undefined;
  });
  if (init) await page.addInitScript(init, legacy);
  await page.goto(url);
  await ready(page);
  return page;
}
// Clicking the current workspace name opens the navigator. Select only when changing workspaces.
async function activate(page, area) {
  await ready(page);
  const trigger = page.locator('[data-area="' + area + '"]');
  if ((await trigger.getAttribute('aria-pressed')) !== 'true') await trigger.click();
  await page.waitForSelector('#' + area + '-area:not([hidden])');
}
const ready = (page) => page.waitForSelector('#app:not([inert])');
const saved = (page) =>
  page.waitForFunction(() => document.querySelector('#save-indicator').textContent === '已自动保存');
async function restoreSnapshot(page) {
  await page.click('dialog[open] button[value=restore]');
  // The dialog closes before the project and its safety copy finish committing.
  await ready(page);
  await page.locator('#toast:text-is("已恢复，原版本可从快照找回")').waitFor();
}
async function reload(page) {
  await saved(page);
  await page.reload();
  await ready(page);
  await saved(page);
}
async function edit(page, selector, value) {
  await page.fill(selector, value);
  await page.press(selector, 'Tab');
}
async function download(page) {
  const result = page.waitForEvent('download');
  await page.click('#btn-io-menu');
  await page.click('[data-action=export-json]');
  return JSON.parse(await fs.readFile(await (await result).path(), 'utf8'));
}
async function upload(page, data) {
  await page.setInputFiles('#file-input-json', {
    name: 'fixture.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(data))
  });
}
const pool = (id) => '.pool-capsule[data-item-id="' + id + '"]';
const node = (id) => '.capsule-node[data-capsule-id="' + id + '"]';
const title = '#board-title-input';
async function library(page) {
  await page.click('#btn-projects');
  await page.waitForSelector('#projects[open]:not([inert]) .project-row');
}
const row = (page, name) => page.locator('.project-row').filter({ hasText: name });
async function command(page, name, cmd) {
  await row(page, name)
    .locator('[data-command=' + cmd + ']')
    .click();
  await ready(page);
}

async function migration(page) {
  const original = await download(page);
  assert.equal(original.version, 12);
  assert.deepEqual(original.groups.slice(0, 3), legacy.groups);
  assert.deepEqual(
    original.items,
    legacy.items.map(({ placed, x, y, ...item }) => ({ ...item, tags: [] }))
  );
  assert.deepEqual(
    original.instances.map(({ capsuleId, x, y }) => [capsuleId, x, y]),
    legacy.items.filter((it) => it.placed).map((it) => [it.id, it.x, it.y])
  );
  const owner = (id) => original.instances.find((n) => n.id === id).capsuleId;
  assert.deepEqual(
    original.edges.map((e) => ({ ...e, from: owner(e.from), to: owner(e.to) })),
    legacy.edges
  );
  assert.deepEqual(
    original.systems.map((s) => ({ ...s, nodeIds: s.nodeIds.map(owner) })),
    legacy.systems
  );
  for (const key of ['viewport', 'relationTypes']) assert.deepEqual(original[key], legacy[key]);
  assert.equal(original.groups.length, 5);
  const fixed = original.groups.find((g) => g.fixedRole === 'action').id;
  assert.notEqual(fixed, 'fixed-action');
  await reload(page);
  assert.equal(await page.evaluate(() => localStorage.getItem('capsuleBoard.v2')), JSON.stringify(legacy));
  await library(page);
  assert.equal(await page.locator('.project-row').count(), 1);
  await page.keyboard.press('Escape');
  await page.click('#tab-groups');
  const group = page.locator('[data-group-id="' + fixed + '"]');
  assert.equal(await group.locator('.grp-name-input').getAttribute('readonly'), '');
  assert.equal(await group.locator('[data-grp-del]').isVisible(), false);
  await group.locator('input[type=color]').evaluate((input) => {
    input.value = '#112233';
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await group.locator('[data-grp-move=up]').click();
  await page.click('[data-group-id="verbs"] [data-grp-del]');
  const changed = await download(page);
  assert.equal(changed.groups[1].color, '#112233');
  assert.equal(changed.groups[1].id, fixed);
  assert.equal(changed.items[0].groupId, null);
  assert.equal(changed.items.length, 6);
  await page.click('#btn-undo');
  await page.click('#tab-props');
  await page.click(pool('p'));
  await page.click(pool('q'), { modifiers: ['Shift'] });
  await page.click('[data-batch-group="' + fixed + '"]');
  const membership = async () => (await download(page)).items.slice(3).map((i) => i.groupId);
  assert.deepEqual(await membership(), [fixed, fixed, 'fixed-action']);
  await page.click('#btn-undo');
  assert.deepEqual(await membership(), ['fixed-action', 'objects', 'fixed-action']);
  await page.click('#btn-redo');
  await page.click(pool('p'));
  await edit(page, '#cap-tags', '战斗，移动 战斗,远程');
  await page.fill('#cap-tags', '#战斗 #移动');
  const shortcut = page.waitForEvent('download');
  await page.keyboard.press('Control+s');
  const draft = JSON.parse(await fs.readFile(await (await shortcut).path(), 'utf8'));
  assert.deepEqual(draft.items[3].tags, ['战斗', '移动']);
  await page.click(pool('q'));
  await edit(page, '#cap-tags', '战斗');
  await page.fill('#pool-search', '#战斗 #移动');
  assert.equal(await page.locator('.pool-capsule').count(), 1);
  assert(await page.isVisible(pool('p')));
  await reload(page);
  const upgraded = await download(page);
  assert.deepEqual(upgraded.items[3].tags, ['战斗', '移动']);
  assert.equal(upgraded.groups.length, 5);
  assert.equal(upgraded.groups[2].color, '#112233');
  assert.deepEqual(await membership(), [fixed, fixed, 'fixed-action']);
  await upload(page, { ...legacy, items: [] });
  await page.getByText(/工程未打开/).waitFor();
  assert.deepEqual(await download(page), upgraded);
  console.log('PASS v2 migration, fixed groups, tag intersection, undo, invalid import');
}

async function workspaces(page) {
  assert(await page.isDisabled('#btn-undo'));
  const left = '#graph-area .sidebar-left';
  const width = async () => (await page.locator(left).boundingBox()).width;
  const before = await width();
  await page.press(left + ' .resize-handle', 'ArrowRight');
  assert.equal(await width(), before + 12);
  const right = page.locator('#graph-area .sidebar-right');
  const initial = await right.boundingBox();
  await page.mouse.move(initial.x + 1, initial.y + 100);
  await page.mouse.down();
  await page.mouse.move(initial.x - 29, initial.y + 100);
  await page.mouse.up();
  assert.equal((await right.boundingBox()).width, initial.width + 30);
  await page.click(node('c'));
  await page.click('#btn-zoom-in');
  const zoom = await page.textContent('#btn-zoom-reset');
  assert.notEqual(zoom, '100%');
  await page.click('#btn-toggle-pool');
  await page.click('[data-area=mapping]');
  assert.equal(await page.locator('.device svg').count(), 3);
  for (const view of ['keyboard', 'gamepad', 'touch']) {
    await page.click('[data-view=' + view + ']');
    assert(await page.isVisible('.device[data-layout=' + view + '] svg'));
  }
  await page.click('[data-resource=templates]');
  await page.click('#resource-list [data-layout=keyboard]');
  await page.click('[data-resource=capsules]');
  await page.click('[data-capsule=p]');
  await page.click('[data-scale=in]');
  await page.click('#btn-toggle-inspector');
  await page.keyboard.press('Delete');
  await page.keyboard.press('c');
  await page.click('[data-area=graph]');
  assert(await page.isVisible(node('c') + '.is-selected'));
  assert(await page.isVisible('#mode-select.is-active'));
  assert(await page.isVisible('#tab-props.is-active'));
  assert(!(await page.isVisible(left)));
  assert.equal(await page.textContent('#btn-zoom-reset'), zoom);
  assert(await page.isDisabled('#btn-undo'));
  await page.click('#btn-toggle-pool');
  assert.equal(await width(), before + 12);
  await page.click('[data-area=mapping]');
  assert(await page.isVisible('[data-capsule=p][aria-pressed=true]'));
  assert(!(await page.isVisible('#mapping-area .sidebar-right')));
  assert.equal(await page.textContent('[data-scale=reset]'), '120%');
  await page.click('#focus-mode');
  assert(!(await page.isVisible('#mapping-area .sidebar-left')));
  await page.click('#focus-mode');
  await page.click('#btn-settings');
  await page.selectOption('#theme', 'dark');
  await page.keyboard.press('Escape');
  await page.setViewportSize({ width: 390, height: 830 });
  for (const area of ['mapping', 'graph']) {
    await activate(page, area);
    await page.click('#btn-toggle-pool');
    assert(await page.isVisible('#' + area + '-area .sidebar-left'));
    await page.click('#btn-toggle-inspector');
    assert(!(await page.isVisible('#' + area + '-area .sidebar-left')));
    assert(await page.isVisible('#' + area + '-area .sidebar-right'));
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  }
  await page.setViewportSize({ width: 1400, height: 850 });
  await page.click('#btn-zoom-reset');
  await reload(page);
  assert.equal(await page.getAttribute('html', 'data-theme'), 'dark');
  console.log('PASS workspace state, keyboard isolation, device views, focus, drawers and theme');
}

async function graph(page) {
  const initial = await download(page);
  const a = await page.locator(node('a')).boundingBox();
  const b = await page.locator(node('b')).boundingBox();
  await page.mouse.move(a.x - 50, a.y - 10);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width + 20, b.y + b.height + 20, { steps: 10 });
  await page.mouse.up();
  assert.equal(await page.locator('.capsule-node.is-selected').count(), 2);
  await page.keyboard.press('Control+d');
  const copy = await download(page);
  assert.equal(copy.items.length, 8);
  assert.deepEqual(
    [copy.edges[1].from, copy.edges[1].to],
    copy.instances.slice(-2).map((it) => it.id)
  );
  await page.keyboard.press('Control+z');
  await page.click('[data-system-header=sys]');
  await page.click('#btn-sys-duplicate');
  const systems = await download(page);
  assert.equal(systems.systems.length, 2);
  assert.deepEqual(systems.systems[1].edgeIds, [systems.edges[1].id]);
  assert.deepEqual(
    systems.systems[1].nodeIds,
    systems.instances.slice(-2).map((it) => it.id)
  );
  await page.click('#btn-undo');
  await page.keyboard.press('c');
  await page.click(node('a'));
  await page.click(node('c'));
  assert.match(await page.textContent('#toast'), /跨边界/);
  assert.equal(await page.locator('.edge-group').count(), 1);
  await page.click(node('b'));
  await page.click(node('a'));
  assert.equal(await page.locator('.edge-group').count(), 2);
  await page.keyboard.press('Escape');
  await page.click('#btn-undo');
  await page.click('#btn-auto-layout');
  assert.notDeepEqual((await download(page)).instances, initial.instances);
  await page.click('#btn-undo');
  await page.click(node('a'));
  await page.keyboard.press('Delete');
  assert(await page.isVisible(pool('a')));
  assert.equal(await page.locator('.edge-group').count(), 0);
  await page.click('#btn-undo');
  const restored = await download(page);
  for (const key of ['items', 'instances', 'systems', 'edges']) assert.deepEqual(restored[key], initial[key]);
  console.log('PASS marquee, duplicate subgraph and system, links, boundary, layout, remove instance');
}

async function projects(page) {
  await library(page);
  page.once('dialog', (d) => d.accept('新设计'));
  await page.click('#new-project');
  await ready(page);
  const fresh = await download(page);
  assert.deepEqual(
    fresh.groups.map((g) => g.name),
    ['动作', '道具']
  );
  assert.equal(fresh.meta.title, '新设计');
  assert(await page.isDisabled('#btn-undo'));
  await library(page);
  page.once('dialog', (d) => d.accept('改名测试'));
  await command(page, '新设计', 'rename');
  await page.fill('#project-search', '改名');
  assert.equal(await page.locator('.project-row').count(), 1);
  await command(page, '改名测试', 'copy');
  assert.equal(await page.inputValue(title), '改名测试 · 副本');
  assert(await page.isDisabled('#btn-undo'));
  await page.click('#btn-new-capsule');
  await page.fill('#cap-title', '仅副本的胶囊');
  await page.fill(title, '仅副本');
  await library(page);
  await command(page, '旧工程', 'open');
  assert(await page.isDisabled('#btn-undo'));
  assert.equal(await page.inputValue(title), '旧工程');
  await reload(page);
  await library(page);
  assert.equal(await page.locator('.project-row strong').first().textContent(), '旧工程 · 当前');
  assert.equal(await row(page, '仅副本').count(), 1);
  page.once('dialog', (d) => d.accept());
  await command(page, '仅副本', 'delete');
  assert.equal(await row(page, '仅副本').count(), 0);
  await command(page, '改名测试', 'open');
  assert.equal(await page.inputValue(title), '改名测试');
  assert.equal(await page.locator('.pool-capsule').count(), 0);
  await library(page);
  page.once('dialog', (d) => d.accept());
  await command(page, '改名测试', 'delete');
  await page.keyboard.press('Escape');
  assert.equal(await page.inputValue(title), '旧工程');
  await upload(page, { ...legacy, meta: { ...legacy.meta, title: '旧文件' } });
  await page.getByText(/已打开工程文件/).waitFor();
  const imported = await download(page);
  assert.equal(imported.meta.title, '旧文件');
  assert.deepEqual(imported.groups.slice(0, 3), legacy.groups);
  assert.equal(imported.groups.length, 5);
  await edit(page, title, '临时标题');
  await upload(page, imported);
  await page.waitForFunction(() => document.querySelector('#board-title-input').value === '旧文件');
  await reload(page);
  assert.deepEqual(await download(page), imported);
  await library(page);
  assert.equal(await page.locator('.project-row').count(), 3);
  await page.keyboard.press('Escape');
  console.log('PASS project CRUD, recent order, search, copy isolation, v2/v12 files, pending save');
}

async function fileTargets(page) {
  // Use memory-backed file handles. Native OS picker dialogs are outside the test.
  await page.evaluate((data) => {
    window.targets = [];
    let number = 0;
    function handle(name) {
      return {
        name,
        getFile: async () => new File([JSON.stringify(data)], name),
        createWritable: async () => ({
          write: async (text) => window.targets.push([name, JSON.parse(text).version]),
          close: async () => {}
        })
      };
    }
    window.showOpenFilePicker = async () => [handle('legacy.json')];
    window.showSaveFilePicker = async () => handle('save-' + ++number);
  }, legacy);
  await page.click('#btn-io-menu');
  await page.click('[data-action=import-json]');
  await page.getByText(/legacy.json/).waitFor();
  await page.keyboard.press('Control+s');
  await page.keyboard.press('Control+s');
  await library(page);
  await command(page, '旧工程 · 当前', 'copy');
  await page.keyboard.press('Control+s');
  assert.deepEqual(await page.evaluate(() => window.targets), [
    ['save-1', 12],
    ['save-1', 12],
    ['save-2', 12]
  ]);
  await page.evaluate(() => {
    const { levelDesign, progression, economy, behavior, uiDesign, writing, ...v6 } = K.projectView.get();
    v6.version = 6;
    v6.meta.title = 'v6 旧文件';
    v6.snapshots = [{ id: 'old', name: '旧工程', time: Date.now(), data: structuredClone(v6) }];
    window.showOpenFilePicker = async () => [
      {
        name: 'old-v6.json',
        getFile: async () => new File([JSON.stringify(v6)], 'old-v6.json'),
        createWritable: () => window.targets.push(['old-v6.json', '禁止覆盖'])
      }
    ];
  });
  await page.click('#btn-io-menu');
  await page.click('[data-action=import-json]');
  await page.getByText(/old-v6.json/).waitFor();
  assert.equal(await page.inputValue(title), 'v6 旧文件');
  assert.equal(await page.evaluate(() => K.projectView.get().snapshots[0].data.version), 12);
  await page.keyboard.press('Control+s');
  assert.deepEqual(await page.evaluate(() => window.targets.slice(3)), [['save-3', 12]]);
  for (const current of [7, 8, 9, 10, 11]) {
    await page.evaluate((version) => {
      const { progression, economy, behavior, uiDesign, writing, snapshots, ...legacy } = K.projectView.get();
      legacy.version = 7;
      legacy.meta.title = '快照升级 ' + version;
      const raw = {...legacy, version, snapshots:[{id:'pg', name:'升级前', data:legacy}]};
      if (version >= 8) Object.assign(raw, { progression, economy, behavior });
      if (version >= 9) {
        raw.uiDesign = uiDesign;
        Object.assign(legacy,{version:8,progression,economy,behavior});
      }
      if (version >= 10) {
        raw.writing = writing;
        Object.assign(legacy, {version: 9, uiDesign});
      }
      if (version === 11) {
        raw.workbench = { version: 1, bookmarks: [] };
        Object.assign(legacy, {version: 10, writing});
      }
      window.showOpenFilePicker = async () => [{
        name: 'old-' + version + '.json',
        getFile: async () => new File([JSON.stringify(raw)], 'old-' + version + '.json'),
        createWritable: () => window.targets.push(['old-file', '禁止覆盖'])
      }];
    }, current);
    await page.click('#btn-io-menu');
    await page.click('[data-action=import-json]');
    await page.getByText('已打开工程文件：old-' + current + '.json', {exact:false}).waitFor();
    await page.keyboard.press('Control+s');
    assert.deepEqual(await page.evaluate(() => window.targets.at(-1)), ['save-' + (current-3), 12]);
  }
  console.log('PASS legacy file protection including v7/v8/v9/v10/v11 snapshots and per-project target isolation (mock handles)');
}

async function writeFailures(page) {
  await page.evaluate(() => {
    const transaction = IDBDatabase.prototype.transaction;
    IDBDatabase.prototype.transaction = function (...args) {
      if (args[1] === 'readwrite' && window.failure) throw new DOMException('测试', window.failure);
      return transaction.apply(this, args);
    };
  });
  for (const [failure, message] of [
    ['UnknownError', /本地保存失败/],
    ['QuotaExceededError', /空间不足/]
  ]) {
    await page.evaluate((name) => {
      window.failure = name;
    }, failure);
    await edit(page, title, failure);
    await page.waitForSelector('#save-indicator.save-error');
    assert.match(await page.textContent('#save-indicator'), message);
    assert.equal((await download(page)).meta.title, failure);
    await page.click('#btn-projects');
    await page
      .locator('#project-status')
      .getByText(/请先另存/)
      .waitFor();
    await page.keyboard.press('Escape');
    assert.equal(await page.inputValue(title), failure);
  }
  // A successful individual request does not guarantee a committed transaction.
  await page.evaluate(() => {
    window.failure = null;
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args) {
      IDBObjectStore.prototype.put = put;
      const request = put.apply(this, args);
      request.onsuccess = () => this.transaction.abort();
      return request;
    };
  });
  await edit(page, title, '事务中止');
  await page.waitForSelector('#save-indicator.save-error');
  assert.equal((await download(page)).meta.title, '事务中止');
  await page.fill(title, '重新保存');
  await reload(page);
  assert.equal(await page.inputValue(title), '重新保存');
}

async function storage(browser) {
  const page = await open(browser);
  await writeFailures(page);
  const other = await page.context().newPage();
  await other.goto(file);
  await ready(other);
  await edit(other, title, '另一窗口');
  await saved(other);
  await edit(page, title, '冲突副本');
  await page.waitForSelector('#save-indicator.save-error');
  assert.match(await page.textContent('#toast'), /已在其他窗口更改/);
  assert.equal((await download(page)).meta.title, '冲突副本');
  await reload(other);
  assert.equal(await other.inputValue(title), '另一窗口');
  await page.context().close();
  const temporary = await open(browser, file, () => {
    Object.defineProperty(window, 'indexedDB', {
      get() {
        throw new Error('不可用');
      }
    });
  });
  assert(await temporary.isVisible('#save-indicator.save-error'));
  await edit(temporary, title, '临时会话');
  assert.match(await temporary.textContent('#save-indicator'), /请另存/);
  assert.equal((await download(temporary)).meta.title, '临时会话');
  await temporary.context().close();
  console.log('PASS file URL, quota, write failure, recovery, multi-window conflict, unavailable storage');
}

// Opt in only. Chrome installs and removes the app in an isolated temporary profile.
async function installed(manifestId) {
  const context = await chromium.launchPersistentContext('', { channel: 'chrome', headless: true });
  context.setDefaultTimeout(8000);
  let cdp,
    installed = false;
  try {
    const page = context.pages()[0];
    await page.goto(manifestId);
    await page.waitForFunction(() => !!navigator.serviceWorker.controller);
    cdp = await context.newCDPSession(page);
    const { manifest } = await cdp.send('Page.getAppManifest');
    manifestId = manifest.id;
    await cdp.send('PWA.install', { manifestId, installUrlOrBundleUrl: manifest.startUrl });
    installed = true;
    await cdp.send('PWA.changeAppUserSettings', { manifestId, displayMode: 'standalone' });
    const launch = async () => {
      const [app] = await Promise.all([context.waitForEvent('page'), cdp.send('PWA.launch', { manifestId })]);
      await ready(app);
      assert(await app.evaluate(() => matchMedia('(display-mode: standalone)').matches));
      return app;
    };
    const app = await launch();
    await edit(app, title, '独立窗口');
    await app.click('[data-area=level]');
    await app.click('[data-ld=sample]');
    await app.click('[data-io=apply]');
    await app.locator('#exchange').waitFor({ state: 'hidden' });
    const ship = await app.evaluate(() => K.projectView.get());
    const fish = ship.items.find((i) => i.title === '巡游鱼').id;
    const floor = '#level-tools [data-bind=floor]';
    assert.equal(ship.levelDesign.floors.length, 2);
    for (const f of ship.levelDesign.floors) {
      await app.selectOption(floor, f.id);
      await app.click('#ld-left [data-ld=cap][data-val="' + fish + '"]');
      const board = app.locator('#ld-board');
      const { width, height } = await board.boundingBox();
      await board.click({ position: { x: width / 2, y: height / 2 } });
      await app.keyboard.press('Escape');
      await edit(app, '#ld-right [data-bind=attr]', '0.75');
    }
    const design = await app.evaluate(() => K.projectView.get().levelDesign);
    for (const f of design.floors) {
      const rows = design.objects.filter((o) => o.floorId === f.id && o.capsuleId === fish);
      assert.equal(rows.filter((o) => o.attrs?.移动速度 === '0.75').length, 1);
    }
    await app.click('[data-area=progression]');
    await app.click('#pg-empty [data-pg=new]');
    await app.fill('.pg-dialog [name=name]', '离线打捞');
    await app.click('.pg-dialog button[type=submit]');
    await app.locator('#pg-left [data-cap="' + fish + '"]').click();
    await app.locator('#pg-board').click({position:{x:85,y:110}});
    const growth = await app.evaluate(() => K.projectView.get().progression);
    assert.equal(growth.growthItems[0].capsuleId, fish);
    await app.click('[data-area=economy]');
    await require('./support/economy-pwa.cjs').sample(app);
    await app.waitForSelector('.ec-node');
    await app.locator('#ec-list [data-id="' + fish + '"][data-ec=pick]').click();
    await app.click('#ec-right [data-ec=promote]');
    await app.fill('#ec-form [name=newName]', '巡游速度');
    await app.fill('#ec-form [name=newUnit]', '米/秒');
    await app.click('#ec-form button[type=submit]');
    const economy = await app.evaluate(() => K.projectView.get().economy);
    assert.equal(economy.ecBindings.at(-1).capsuleId, fish);
    await app.click('[data-area=behavior]');
    await app.click('#behavior-tools [data-sb=more]');
    await app.click('.sb-menu [data-sb=combination]');
    await app.click('#exchange [data-io=apply]');
    await app.locator('#exchange').waitFor({ state: 'hidden' });
    const behavior = await app.evaluate(() => K.projectView.get().behavior);
    assert.equal(behavior.behaviorBindings[0].capsuleId, fish);
    const combined = await app.evaluate(() => K.projectView.get());
    assert.equal(combined.items.filter(item => item.title === '巡游鱼').length, 1);
    assert.deepEqual(combined.economy, economy);
    assert.deepEqual(combined.progression, growth);
    assert.deepEqual(combined.levelDesign, design);
    const start = '#sb-controls [data-sb=bottom][data-val=run]';
    await app.click(start);
    await app.click('#sb-bottom [data-sb=fire]');
    assert.match(await app.innerText('#sb-bottom .sb-record strong'), /调查/);
    await app.click('[data-area=ui]');
    await app.click('#ui-stage [data-ui=insert][data-id="血条"]');
    await app.click('#ui-tools [data-ui=gameAdd]');
    await app.fill('dialog[open] [name=name]', '甲板搜索');
    await app.click('dialog[open] [value=ok]');
    const hud = await app.evaluate(() => K.projectView.get().uiDesign);
    await saved(app);
    await app.close();
    const failures = [];
    context.on('requestfailed', request => {
      if (/\.(js|css)$/.test(request.url())) failures.push(request.url());
    });
    await context.setOffline(true);
    const reopened = await launch();
    assert.deepEqual(failures, [], '断网页面应直接读取已安装的脚本和样式');
    assert.equal(await reopened.inputValue(title), '独立窗口');
    await reopened.click('#ia-search');
    await reopened.fill('#ia-query','jiabansousuo');
    await reopened.waitForSelector('#ia-count[data-complete=true]');
    await reopened.locator('[data-hit][data-kind=gameScenes]').filter({hasText:'甲板搜索'}).click();
    assert(await reopened.isVisible('#ui-area'));
    await reopened.click('#ia-back');
    await reopened.click('#ia-stop-check');
    assert.deepEqual(await reopened.evaluate(() => K.projectView.get().uiDesign), hud);
    console.log('PASS installed PWA finds a committed scene using offline pinyin and returns without changes');
    await reopened.click('#ia-search');
    await reopened.click('#ia-panel [data-go=ui][aria-current]');
    assert(await reopened.isVisible('#ui-area'));
    assert.deepEqual(await reopened.evaluate(() => K.projectView.get().uiDesign), hud);
    await reopened.selectOption('[data-ui-setting=game]', { label:'甲板搜索' });
    await reopened.click('#ui-board [data-kind="血条"]');
    await edit(reopened, '[data-ui-field=w]', '167');
    assert.equal(await reopened.getAttribute('#ui-board [data-kind="血条"]', 'data-w'), '167');
    await saved(reopened);
    console.log('PASS installed PWA reopens the game scene and edits a HUD width offline');
    const beforeHandoff = await reopened.evaluate(() => K.projectView.get().uiDesign);
    await reopened.click('#ui-views [data-ui=delivery]');
    await reopened.click('dialog[open] [value=review]');
    await reopened.waitForSelector('dialog[open] .ui-delivery-report');
    assert.equal(await reopened.getAttribute('dialog[open] .ui-delivery-art [data-kind="血条"]', 'data-w'), '167');
    assert(await reopened.isEnabled('dialog[open] [value=download]'));
    await reopened.click('dialog[open] [data-cancel]');
    assert.deepEqual(await reopened.evaluate(() => K.projectView.get().uiDesign), beforeHandoff);
    assert.deepEqual(failures, []);
    console.log('PASS installed PWA verifies the current game HUD offline without saving a preset');
    await reopened.click('[data-area=economy]');
    assert.deepEqual(await reopened.evaluate(() => K.projectView.get().economy), economy);
    await reopened.click('#ec-bar [data-ec=run]');
    assert.match(await reopened.innerText('.ec-summary'), /655 金币/);
    await reopened.click('#ec-bar [data-id=values]');
    await reopened.locator('#ec-content button').filter({hasText:'补给费用'}).first().click();
    await reopened.fill('#ec-form [name=value]', '110');
    await reopened.click('#ec-form button[type=submit]');
    await reopened.click('#ec-bar [data-ec=run]');
    assert.match(await reopened.innerText('.ec-summary'), /645 金币/);
    await reopened.click('#btn-undo');
    assert.deepEqual(await reopened.evaluate(() => K.projectView.get().economy), economy);
    assert.deepEqual(await reopened.evaluate(() => K.projectView.get().progression), growth);
    console.log('PASS installed offline numeric workbench, linked capsule, edit, settlement and undo');
    await require('./support/economy-pwa.cjs').offline(reopened,economy);
    await reopened.click('[data-area=behavior]');
    assert.deepEqual(await reopened.evaluate(() => K.projectView.get().behavior), behavior);
    assert(await reopened.locator('#sb-bottom').isHidden());
    await reopened.click(start);
    assert.match(await reopened.innerText('#sb-bottom .sb-record strong'), /巡逻/);
    await reopened.click('#sb-bottom [data-sb=fire]');
    assert.match(await reopened.innerText('#sb-bottom .sb-record strong'), /调查/);
    await reopened.click('#sb-bottom [data-sb=closeBottom]');
    await edit(reopened, '#sb-right [name=name]', '断网巡逻');
    assert.equal(await reopened.evaluate(() => K.projectView.get().behavior.states[0].name), '断网巡逻');
    await reopened.click('#btn-undo');
    assert.deepEqual(await reopened.evaluate(() => K.projectView.get().behavior), behavior);
    assert.deepEqual(await reopened.evaluate(() => K.projectView.get().economy), economy);
    const openChart = async name => {
      const id = behavior.machines.find(m => m.name === name).id;
      await reopened.click('#sb-left [data-sb=machine][data-val="' + id + '"]');
    };
    await openChart('搜索附近');
    await reopened.click(start);
    await reopened.click('#sb-bottom [data-sb=treeStep]');
    assert.match(await reopened.innerText('#sb-bottom'), /成功搜索/);
    await openChart('水密门通行');
    await reopened.click(start);
    await reopened.click('#sb-bottom [data-sb=ruleTry]');
    assert.match(await reopened.innerText('#sb-bottom'), /保持锁定/);
    await openChart('警报与关门');
    assert.match(await reopened.innerText('#sb-chart'), /等待撤离/);
    assert.deepEqual(await reopened.evaluate(() => K.projectView.get().behavior), behavior);
    console.log('PASS installed PWA preserves four linked behavior diagrams, clears temporary runs and supports offline editing');
    await require('./support/behavior-pwa.cjs').offline(reopened,behavior);
    await reopened.click('[data-area=progression]');
    await reopened.locator('.pg-node').first().waitFor();
    assert.deepEqual(await reopened.evaluate(() => K.projectView.get().progression), growth);
    await reopened.click('.pg-node');
    await edit(reopened,'#pg-right [data-field=name]','断网后修改');
    await reopened.click('#btn-undo');
    assert.deepEqual(await reopened.evaluate(() => K.projectView.get().progression), growth);
    await reopened.click('#progression-tools [data-pg=walk]');
    await reopened.click('dialog.pg-sim-launch[open] [type=submit]');
    await reopened.click('#pg-right [data-pg=walkTake]');
    await reopened.click('dialog.pg-walk-preview[open] [type=submit]');
    assert.match(await reopened.innerText('#pg-right'), /已取得/);
    await reopened.click('#pg-bottom [data-pg=walkSave]');
    await reopened.click('.pg-dialog[open] button[type=submit]');
    await reopened.click('[data-pg=walkLeave]');
    const savedRun = await reopened.evaluate(() => K.projectView.get().progression.growthRuns[0]);
    assert.equal(savedRun.log.length, 1);
    await reopened.click('#progression-tools [data-pg=verify]');
    await reopened.click('.pg-verify [data-pg=search]');
    await reopened.waitForSelector('.pg-verify [data-outcome=reachable]');
    await reopened.click('.pg-verify [data-pg=save]');
    await reopened.click('dialog.map-dialog[open] button[type=submit]');
    await reopened.click('.pg-verify [data-pg=tab][data-value=compare]');
    await reopened.click('.pg-verify [data-pg=capture]');
    await reopened.click('dialog.map-dialog[open] button[type=submit]');
    await reopened.click('.pg-verify [data-pg=one]');
    await reopened.waitForSelector('.pg-verify [data-outcome=pass]');
    await reopened.click('.pg-verify [data-pg=close]');
    await reopened.click('#btn-undo');
    await reopened.click('#btn-undo');
    await reopened.click('#btn-undo');
    assert.deepEqual(await reopened.evaluate(() => K.projectView.get().progression), growth);
    console.log('PASS installed PWA reopens, edits, walks and saves growth data without a connection');
    await require('./support/progression-pwa.cjs')(reopened, growth);
    await reopened.click('[data-area=level]');
    await reopened.selectOption(floor, design.floors[1].id);
    assert.deepEqual(await reopened.evaluate(() => K.projectView.get().levelDesign), design);
    assert.equal(await reopened.locator('#ld-left [data-ld=cap][data-val="' + fish + '"]').count(), 1);
    console.log(
      'PASS two floors, shared capsule and two local overrides survive installed PWA offline relaunch'
    );
    await reopened.selectOption(floor, design.floors[0].id);
    await reopened.click('#level-tools [data-ld=preview]');
    await reopened.locator('#ld-bottom [name=scrub]').fill('5');
    assert.equal(await reopened.locator('#ld-bottom .ld-track').count(), 2);
    await reopened.getByText('临时生成 4 组', {exact: false}).first().waitFor();
    await reopened.click('#ld-bottom [data-ld=closeDock]');
    assert.deepEqual(await reopened.evaluate(() => K.projectView.get().levelDesign), design);
    console.log('PASS offline patrol preview, time seek and seeded generation leave initial placements intact');
    await reopened.click('#level-tools [data-ld=walk]');
    await reopened.selectOption('#ld-bottom [name=walkRate]', '8');
    await reopened.click('#ld-bottom [data-ld=walkPlay]');
    await reopened.locator('.ld-walk-success').waitFor({timeout:11000});
    assert.match(await reopened.innerText('.ld-walk-gauges'),/84.87/);
    await reopened.click('#ld-bottom [data-ld=closeDock]');
    assert.deepEqual(await reopened.evaluate(() => K.projectView.get().levelDesign), design);
    console.log('PASS offline walk, pickup, delayed close, exit and unchanged design');
    await reopened.click('#level-tools [data-ld=checks]');
    await reopened.locator('#ld-bottom [data-ld=checkNow]').waitFor();
    await reopened.click('#ld-bottom [data-ld=path]');
    await reopened.click('#ld-bottom [data-ld=findPath]');
    await reopened.locator('#ld-bottom [data-ld=savePath]').waitFor();
    await reopened.click('#ld-bottom [data-ld=openDock][data-val=cases]');
    await reopened.click('#ld-bottom [data-ld=runCases]');
    await reopened.locator('#ld-bottom [data-ld=caseReport]').first().click();
    await reopened.click('#ld-bottom [data-ld=reportTab][data-val=curves]');
    await reopened.locator('#ld-bottom .ld-rhythm-chart').waitFor();
    await reopened.click('#ld-bottom [data-ld=closeDock]');
    assert.deepEqual(await reopened.evaluate(() => K.projectView.get().levelDesign), design);
    console.log('PASS offline checks, assisted routing, validation and rhythm report without a design edit');
    await reopened.click('#level-tools [data-ld=outputs]');
    const reader = reopened.waitForEvent('download');
    await reopened.click('.ld-delivery [data-ld=deliver]');
    const html = await fs.readFile(await (await reader).path(), 'utf8');
    assert(html.includes('readOnlyViewer') && html.includes('沉船残骸'));
    await reopened.click('.ld-delivery [data-ld=closeOutput]');
    await reopened.click('#ld-right [data-ld=levelTask]');
    assert.match(await reopened.inputValue('.ld-task-window textarea'), /本次任务数据/);
    await reopened.keyboard.press('Escape');
    assert.deepEqual(await reopened.evaluate(() => K.projectView.get().levelDesign), design);
    console.log('PASS installed PWA builds the offline reader and AI handoff locally without modifying the design');
    await reopened.evaluate(() => {
      window.showSaveFilePicker = undefined;
    });
    await writeFailures(reopened);
    assert.deepEqual(await reopened.evaluate(() => K.projectView.get().levelDesign), design);
    console.log('PASS installed standalone PWA offline launch, edits, error states and recovery');

    await reopened.click('#ia-search');
    await reopened.click('#ia-mark-new');
    await reopened.fill('#ia-mark-name','离线巡检');
    await reopened.click('#ia-mark-save');
    reopened.once('dialog',d=>d.accept());
    await reopened.click('[data-mark=share]');
    await reopened.click('#ia-close');
    await reopened.click('#ia-project');
    await reopened.click('[data-tool=media]');
    const wait = reopened.waitForEvent('filechooser');
    await reopened.click('#ia-image-upload');
    const image = await reopened.evaluate(()=>document.createElement('canvas').toDataURL().split(',')[1]);
    await (await wait).setFiles({name:'离线图片.png',mimeType:'image/png',buffer:Buffer.from(image,'base64')});
    await reopened.waitForSelector('#ia-image-save');
    await reopened.click('#ia-home');
    await reopened.click('[data-tool=templates]');
    await reopened.waitForSelector('#ia-template-results[data-ready=true]');
    await reopened.locator('[data-template]').filter({hasText:'货舱掩体'}).first().click();
    await reopened.waitForSelector('.ia-kit-preview svg');
    await reopened.click('#ia-close');
    await saved(reopened);
    await reopened.close();
    const again = await launch();
    const check = await again.evaluate(()=>{
      const w=K.projectView.get().workbench;
      return [w.bookmarks[0].name,w.images[0].name];
    });
    assert.deepEqual(check,['离线巡检','离线图片.png']);
    await again.click('#ia-search');
    await again.fill('#ia-query','离线巡检');
    await again.locator('[data-hit]').filter({hasText:'离线巡检'}).first().click();
    await again.waitForSelector('#level-area:visible');
    assert.deepEqual(failures, []);
    console.log('PASS 断网时共享书签、上传图片和预览工程模板，关闭应用后再次断网启动并定位');
  } finally {
    try {
      await context.setOffline(false);
      if (installed) await cdp.send('PWA.uninstall', { manifestId });
    } finally {
      await context.close();
    }
  }
}

async function serve(use, interrupt) {
  const mime = {
    '.html': 'text/html',
    '.js': 'text/javascript',
    '.css': 'text/css',
    '.webmanifest': 'application/manifest+json',
    '.png': 'image/png',
    '.svg': 'image/svg+xml',
    '.py': 'text/plain'
  };
  const server = http.createServer(async (req, res) => {
    const asset = req.url === '/Kapsule/' ? 'index.html' : req.url.replace(/^\/Kapsule\//, '');
    try {
      if (!/^(assets\/)?[\w.-]+$/.test(asset) || !mime[path.extname(asset)]) throw new Error();
      if (interrupt?.(asset)) return res.writeHead(503, { 'Cache-Control': 'no-store' }).end();
      const content = await fs.readFile(path.join(root, asset));
      res.writeHead(200, { 'Content-Type': mime[path.extname(asset)] }).end(content);
    } catch {
      res.writeHead(404).end();
    }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const url = 'http://127.0.0.1:' + server.address().port + '/Kapsule/';
    await use(url);
  } finally {
    server.close();
  }
}

async function offline(browser) {
  await serve(async url => {
    if (process.env.KAPSULE_PWA_TEST) await installed(url);
    const page = await open(browser, url);
    await page.waitForFunction(() => !!navigator.serviceWorker.controller);
    await edit(page, title, '离线前');
    await saved(page);
    await page.context().setOffline(true);
    const response = await page.reload();
    assert(response.fromServiceWorker());
    await ready(page);
    assert.equal(await page.inputValue(title), '离线前');
    await page.click('#btn-guide');
    await page.fill('#guide-search', '等比例');
    assert.match(await page.textContent('#guide-results'), /拖角/);
    await page.click('#guide-close');
    await page.click('[data-area=mapping]');
    assert.equal(await page.locator('.device svg').count(), 3);
    await page.click('[data-area=ui]');
    await page.click('#ui-stage [data-ui=example]');
    await page.waitForSelector('#ui-board [data-kind="地图"]');
    await activate(page, 'writing');
    await page.click('#writing-tools [data-key=delivery]');
    await page.click('#writing-stage [data-gw=scan-help]');
    const scanner = page.waitForEvent('download');
    await page.click('.gw-dialog a[download]');
    const script = await scanner;
    assert.equal(script.suggestedFilename(), 'scan-writing-unity.py');
    assert.deepEqual(await fs.readFile(await script.path()), await fs.readFile(path.join(root, 'assets/scan-writing-unity.py')));
    await page.keyboard.press('Escape');
    await page.click('#writing-tools [data-key=library]');
    await page.click('#writing-stage [data-gw=sample]');
    await page.click('#exchange [data-io=apply]');
    await page.click('#writing-stage [data-gw=approve]');
    await page.fill('.gw-dialog [name=by]', '离线审核');
    await page.check('.gw-dialog [name=positions]');
    await page.click('.gw-dialog [data-gw=submit]');
    await reload(page);
    const original = await download(page);
    assert.equal(original.writing.decisions[0].by, '离线审核');
    const archive = page.waitForEvent('download');
    await page.click('#btn-io-menu');
    await page.click('[data-action=archive-as]');
    const buffer = await fs.readFile(await (await archive).path());
    const other = await open(browser);
    await other.context().setOffline(true);
    await other.setInputFiles('#archive-file', { name:'沉船.kapsule', mimeType:'application/zip', buffer });
    await other.click('.gw-dialog [data-gw=trust]');
    await other.getByText(/已打开工程文件/).waitFor();
    await reload(other);
    assert.deepEqual(await download(other), original);
    await other.click('[data-area=ui]');
    await other.selectOption('[data-ui-setting=game]', { label:'打捞' });
    assert.equal(await other.locator('#ui-board [data-kind="道具栏"]').count(), 0);
    await other.waitForSelector('#ui-board [data-kind="进度条"]');
    await other.context().close();
    console.log('PASS offline human writing approval, HUD, shared controls, media and scenes round-trip through a .kapsule archive');
    await edit(page, title, '断网修改');
    await reload(page);
    assert.equal(await page.inputValue(title), '断网修改');
    await writeFailures(page);
    await page.context().close();
    console.log('PASS offline Service Worker reload, offline edit, quota warning, export and recovery');
  });
}

async function main() {
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    const page = await open(browser, file, (data) => {
      if (!localStorage.getItem('capsuleBoard.v2'))
        localStorage.setItem('capsuleBoard.v2', JSON.stringify(data));
    });
    await migration(page);
    await workspaces(page);
    await graph(page);
    await projects(page);
    await fileTargets(page);
    await page.context().close();
    await storage(browser);
    await offline(browser);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
}
if (require.main === module)
  main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
module.exports = { serve, open, activate, ready, saved, restoreSnapshot, reload, download, upload, library, command, errors, edit, pool, node };

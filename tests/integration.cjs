const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const { chromium } = require('playwright');
const { open, reload, download, errors, pool, node, upload } = require('./foundation.cjs');
const { action, key, change, dialog, create, view, capsule } = require('./mapping.cjs');
const { field, submit } = require('./touch.cjs');

async function exercise(browser) {
  const p = await open(browser, undefined, (data) => {
    if (!localStorage.getItem('capsuleBoard.v2'))
      localStorage.setItem('capsuleBoard.v2', JSON.stringify(data));
  });
  const initial = await download(p);
  assert.equal(initial.groups.filter((g) => g.name === '动作').length, 2);
  await view(p, 'keyboard');
  assert.equal(await p.locator(capsule('p')).count(), 0);
  const dodge = await create(p, '闪避');
  await p.dragAndDrop(capsule(dodge), key('左Shift'));
  assert.deepEqual(
    await p
      .locator(capsule(dodge) + ' [data-status]')
      .evaluateAll((nodes) => nodes.map((n) => n.getAttribute('aria-label'))),
    ['键鼠 已映射', '手柄 未配', '触屏 未配']
  );
  await p.fill('#mapping-search', '不存在的动作');
  assert(await p.getByText(/没有匹配的胶囊/).isVisible());
  await p.fill('#mapping-search', '');
  assert.equal(await p.locator(action('locate')).textContent(), '定位到待处理池');
  await view(p, 'gamepad');
  await p.dragAndDrop(capsule(dodge), key('B'));
  await p.selectOption(change('model'), 'PlayStation');
  assert.match(await p.textContent(key('B')), /闪避/);
  await p.selectOption(change('model'), 'Xbox');
  await view(p, 'touch');
  await p.dragAndDrop(capsule(dodge), '[data-screen]');
  await p.selectOption(change('screen'), '4:3');
  const image = await p.evaluate(() => document.createElement('canvas').toDataURL());
  const chooser = p.waitForEvent('filechooser');
  await p.click(action('picture') + '[data-value=background]');
  await (
    await chooser
  ).setFiles({
    name: 'scene.png',
    mimeType: 'image/png',
    buffer: Buffer.from(image.split(',')[1], 'base64')
  });
  await p.waitForSelector('[data-screen] image');
  await p.click(action('locate'));
  await p.click('#btn-cap-place');
  await p.click(node(dodge));
  await p.keyboard.press('Delete');
  assert(await p.isVisible(pool(dodge)));
  await view(p, 'overview');
  const row = '#matrix [data-item="' + dodge + '"]';
  await p.click(row + ' ' + action('highlight'));
  assert.equal(await p.locator('.device [data-key].highlight:not(.callout)').count(), 3);
  const original = await p.inputValue(change('plan'));
  const make = async (type, name, cmd = 'new') => {
    dialog(p, name);
    await p.selectOption(change(type + 'Command'), cmd);
    return p.inputValue(change(type));
  };
  const explore = await make('scene', '探索');
  const combat = await make('scene', '战斗');
  const edit = async (k) => {
    await p.click(row + ' [data-platform=keyboard]');
    await p.click('dialog[open] [value=edit]');
    await p.selectOption(field('key'), k);
    await submit(p);
    await view(p, 'overview');
  };
  await edit('F');
  await p.selectOption(change('scene'), explore);
  assert.match(await p.textContent(row), /Shift/);
  await p.selectOption(change('scene'), combat);
  assert.match(await p.textContent(row), /F/);
  const copy = await make('plan', '对照', 'copy');
  await edit('G');
  await p.selectOption(change('plan'), original);
  await p.selectOption(change('compare'), copy);
  assert.match(await p.textContent(row), /变更.*G/);
  await p.selectOption(change('compare'), '');
  await view(p, 'keyboard');
  const another = await create(p, '翻滚');
  await p.dragAndDrop(capsule(another), key('F'));
  await p.click('button[value=append]');
  await p.click('[data-value=checks]');
  const conflict = p.locator('#checks article').filter({ hasText: '重复绑定' }).first();
  assert.equal(await conflict.getAttribute('data-level'), '错误');
  dialog(p, '设计保留');
  await conflict.locator(action('ignore')).click();
  assert.match(await conflict.textContent(), /设计保留/);
  await p.click('#btn-undo');
  assert.doesNotMatch(await conflict.textContent(), /设计保留/);
  await p.click('#btn-undo');
  assert.equal(await conflict.count(), 0);
  const io = async (act) => {
    await p.click('#btn-io-menu');
    await p.click('[data-action=' + act + ']');
  };
  await io('snapshots');
  await p.fill(field('name'), '完整方案');
  await p.click('dialog[open] [value=create]');
  const expected = await download(p);
  assert.deepEqual(expected.systems, initial.systems);
  assert.deepEqual(expected.edges, initial.edges);
  assert.equal(expected.items.find((i) => i.id === 'p').groupId, 'fixed-action');
  assert.equal(expected.controls.plans.length, 2);
  assert.equal(expected.snapshots.length, 1);
  const pending = p.waitForEvent('download');
  await io('archive-as');
  const buffer = await fs.readFile(await (await pending).path());
  const clean = await open(browser);
  await clean.context().setOffline(true);
  await clean.setInputFiles('#archive-file', { name: '工作台.kapsule', mimeType: 'application/zip', buffer });
  await clean.getByText(/已打开工程文件/).waitFor();
  await reload(clean);
  assert.deepEqual(await download(clean), expected);
  await view(clean, 'overview');
  await clean.selectOption(change('plan'), original);
  await clean.selectOption(change('scene'), combat);
  assert.match(await clean.textContent(row), /F/);
  await clean.selectOption(change('scene'), explore);
  assert.match(await clean.textContent(row), /Shift/);
  await clean.selectOption(change('scene'), '');
  await view(clean, 'touch');
  await clean.waitForSelector('[data-screen] image');
  // A failed open must also leave the already persisted copy intact.
  for (const [mutate, message] of [
    [
      (s) => {
        s.plans[0].requirements = { [dodge]: { status: '必须映射' } };
      },
      /映射要求无效/
    ],
    [
      (s) => {
        s.plans[0].nodes[0].trace = [[0, 1]];
      },
      /手势轨迹无效/
    ],
    [
      (s) => {
        s.media[Object.keys(s.media)[0]] = 'data:image/png;base64,AAAA';
      },
      /图片素材损坏/
    ]
  ]) {
    const bad = structuredClone(expected);
    mutate(bad.controls);
    await upload(clean, bad);
    await clean.getByText(message).waitFor();
    assert.deepEqual(await download(clean), expected);
  }
  await reload(clean);
  assert.deepEqual(await download(clean), expected);
  for (const [width, theme] of [
    [1440, 'light'],
    [390, 'dark']
  ]) {
    await clean.setViewportSize({ width, height: 900 });
    await clean.click('#btn-settings');
    await clean.selectOption('#theme', theme);
    await clean.keyboard.press('Escape');
    for (const device of ['overview', 'keyboard', 'gamepad', 'touch']) {
      await view(clean, device);
      assert.equal(await clean.locator('.device > svg').count(), device === 'overview' ? 3 : 1);
      assert(await clean.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      assert.equal(await clean.isVisible('#mapping-area .sidebar-left'), width === 1440);
      if (device === 'overview') {
        assert(await clean.locator('#matrix').evaluate((el) => el.scrollWidth <= el.clientWidth));
      }
      if (process.env.KAPSULE_ARTIFACTS) {
        const file = width + '-' + theme + '-' + device + '.png';
        await clean.screenshot({
          path: require('node:path').join(process.env.KAPSULE_ARTIFACTS, file),
          animations: 'disabled'
        });
      }
    }
  }
  assert.deepEqual(errors, []);
  console.log(
    'PASS #26 legacy to three devices, pool, scene, comparison, conflict undo, snapshot and clean offline archive'
  );
}
async function main() {
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    await exercise(browser);
  } finally {
    await browser.close();
  }
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

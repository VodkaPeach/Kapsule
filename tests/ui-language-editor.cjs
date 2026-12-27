'use strict';
const { assert } = require('./support/level-model.cjs');
const { chromium, webkit } = require('playwright');
const { open, errors, reload, download, upload } = require('./foundation.cjs');
const { enter, choose, state, layer } = require('./ui-editor.cjs');
const { example, cmd, key, submit, D } = require('./ui-system.cjs');
const data = (p) => p.evaluate(() => K.projectView.get().uiDesign);
const tab = (p, id) => p.click('#ui-tabs [data-id="' + id + '"]');
const preview = (p, id) => p.click('#ui-views [data-id="' + id + '"]');
const left = (p, k) => cmd(p, k, '#ui-left');
const modal = (p, k) => cmd(p, k, D);
async function language(p) {
  await example(p);
  await choose(p, 'page', '缺氧告警');
  await p.click('#ui-board [aria-label=氧气不足]');
  await cmd(p, 'playerCopy');
  await p.fill(key('sample'), '**缺氧**，剩余 {比例}。请立即补氧，停止作业。');
  await p
    .locator(D + ' summary')
    .first()
    .click();
  await p.click('[data-copy-act=variable]');
  await p.fill(key('v-0-key'), '比例');
  await p.fill(key('v-0-value'), '12%');
  await p.fill(key('limit'), '12');
  await p.fill(key('feedback'), '请提供 12 字短版');
  await submit(p);
  const label = '#ui-board [aria-label=氧气不足]';
  assert.match(await p.textContent(label), /12%/);
  assert.equal(await p.locator(label + ' [font-weight="700"]').count(), 1);
  const copyId = (await data(p)).uiCopyLinks[0].id;
  await cmd(p, 'playerCopy');
  await p.fill(key('feedback'), '12 字以内');
  await submit(p);
  assert.deepEqual(
    (await data(p)).uiCopyLinks.map((r) => r.id),
    [copyId]
  );
  await cmd(p, 'languageCompare');
  await p.click('[data-lang-add]');
  await p.fill(key('name'), '阿拉伯语');
  await p.fill(key('locale'), 'ar');
  await p.press(key('locale'), 'Tab');
  await submit(p);
  const position = (k) =>
    p.locator(D + ' [data-figure=' + k + '] [data-kind="地图"]').getAttribute('transform');
  const a = await position('a'),
    b = await position('b');
  assert.notEqual(a, b);
  assert.equal(await p.locator('[data-figure=b] [data-print=rtl]').count(), 1);
  await p.selectOption(key('bstress'), 'subtitle');
  await p.locator('[data-figure=b] details').last().locator('summary').click();
  assert.match(await p.innerText('[data-figure=b]'), /求救信号/);
  await submit(p);
  assert.equal(await p.getAttribute('#ui-board [data-kind="地图"]', 'transform'), b);
  await preview(p, 'canvas');
  assert.equal(await p.getAttribute('#ui-board [data-kind="地图"]', 'transform'), a);
  const d = await data(p);
  assert.equal(d.uiCopyLinks[0].variables[0].value, '12%');
  assert.equal(d.uiLanguages[0].mirror, true);
  assert.equal(d.uiPages.find((r) => r.name === '缺氧告警').nodes[0].sample, '氧气不足，请尽快补氧');
  await choose(p, 'page', '游戏画面');
  await tab(p, 'assets');
  await left(p, 'audit');
  await p.fill(key('name'), '水下告警');
  await p.selectOption(key('which'), 'text');
  await p.locator(key('language')).last().check();
  await p.locator(key('device')).last().check();
  for (const el of await p.locator(key('input')).all()) await el.check();
  const condition = d.uiPreviews.find((v) => v.name === '背包打开时缺氧');
  await p.locator(key('preview')).first().uncheck();
  await p.locator(key('preview') + '[value="' + condition.id + '"]').check();
  await submit(p, 'save');
  const group = (await data(p)).uiChecks[0];
  assert.equal(group.situations.length, 12);
  await reload(p);
  await enter(p);
  await tab(p, 'assets');
  await left(p, 'audit');
  assert.match(await p.innerText(D), /未验证/);
  await modal(p, 'runChecks');
  await p.fill(key('filter'), '长度');
  await p.fill(key('filter'), '氧气');
  assert.match(await p.innerText(D), /背包打开时缺氧/);
  await modal(p, 'auditLocate');
  assert.equal(await p.locator('#ui-area').getAttribute('data-view'), 'preview');
  assert.equal(await p.locator(label).count(), 1);
  await left(p, 'auditHistory');
  assert.match(await p.innerText(D), /水下告警/);
  await p.keyboard.press('Escape');
  await preview(p, 'canvas');
  await tab(p, 'assets');
  await left(p, 'copyPlaces');
  await p.fill('[data-copy-search]', '普通拾取');
  await p.locator('.ui-copy-slot:visible [data-ui=copyAt]').first().click();
  await p.fill(key('sample'), '收到新材料');
  await submit(p);
  const picks = (await data(p)).uiFeedback.find((o) => o.name === '普通拾取');
  assert(picks.tracks[0].copyId);
  console.log(
    'PASS UI copy formatting and variable, paired RTL comparison, stress text, save and reload check groups, rerun historical summary, jump to preview and bind feedback'
  );
}
async function repair(p) {
  const file = await download(p);
  const full = require('../docs/ai/examples/full.ui.json');
  const imported = await p.evaluate((doc) => {
    const X = window.WorkspaceIO,
      base = K.projectView.get();
    const project = X.preview(base, doc).result,
      c = UID.context(project);
    const img = doc.media[0].data;
    for (const plan of project.controls.plans) delete plan.backgrounds;
    const a = UID.storeAsset(c, { kind: '图片', name: '氧气', filename: 'air.png', data: img });
    UID.edit(c, UID.nodes(c)[0], { assetId: a.id });
    const payload = X.exportData(project, 'ui', { light: true });
    return X.preview(base, payload).result;
  }, full);
  await upload(p, imported);
  await p.getByText(/已打开工程文件/).waitFor();
  await enter(p);
  await tab(p, 'assets');
  const wait = p.waitForEvent('filechooser');
  await left(p, 'repairAssets');
  const png = Buffer.from(full.media[0].data.split(',')[1], 'base64');
  await (
    await wait
  ).setFiles([
    { name: 'air.png', mimeType: 'image/png', buffer: png },
    { name: 'other.png', mimeType: 'image/png', buffer: png }
  ]);
  await p.waitForSelector(key('m0'));
  assert.equal(await p.inputValue(key('m0')), '0');
  await submit(p);
  const id = imported.uiDesign.uiAssets[0].id;
  assert.equal((await data(p)).uiAssets[0].id, id);
  assert.equal(await p.locator('[data-ui=repairAssets]').count(), 0);
  await p.click('#btn-undo');
  await tab(p, 'assets');
  await p.waitForSelector('[data-ui=repairAssets]');
  console.log(
    'PASS named file matching, repair missing image without new reference and undo the whole batch'
  );
}
(async () => {
  const b = await (process.env.LD_WEBKIT ? webkit.launch() : chromium.launch({ channel: 'chrome' }));
  try {
    for (const fn of [language, repair]) {
      const p = await open(b);
      p.setDefaultTimeout(4500);
      await fn(p);
    }
    assert.deepEqual(errors, []);
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

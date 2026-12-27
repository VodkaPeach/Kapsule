'use strict';
const {
  browserTest,
  assert,
  action,
  book,
  view,
  confirm,
  field,
  form,
  snapshot,
  fromJson,
  official,
  activate,
  upload
} = require('./support/writing-browser.cjs');
const { example, cmd, key, submit } = require('./ui-system.cjs');
const { choose } = require('./ui-editor.cjs');
browserTest(async (p) => {
  p.setDefaultTimeout(6300);
  await fromJson(p, require('../docs/ai/examples/full.writing.json'));
  await view(p, 'review');
  await action(p, 'approve');
  await confirm(p);
  await view(p, 'usage');
  await action(p, 'confirm');
  await confirm(p);
  const original = await book(p);
  await example(p);
  await choose(p, 'page', '缺氧告警');
  await p.click('#ui-board [aria-label=氧气不足]');
  await cmd(p, 'playerCopy');
  await p.selectOption(key('entryId'), 'oxygen');
  await p.selectOption(key('usageId'), 'explore-low');
  await p.fill(key('limit'), '9');
  const note = '需要窄屏短句 <b>保留撤离方向</b>';
  await p.fill(key('feedback'), note);
  await submit(p);
  await cmd(p, 'sourceText');
  await p.waitForSelector('#writing-stage .gw-paper');
  assert.deepEqual(await book(p), original);
  const stage = () => p.innerText('#writing-stage');
  assert.match(await stage(), /氧气不足，请尽快返回/);
  assert.doesNotMatch(await stage(), /尚无正式稿/);
  assert.equal(await p.locator('.gw-comparison > section').count(), 1);
  assert.equal(await p.locator('#writing-actions [data-gw=next]').count(), 0);
  assert.match(await p.innerText('#writing-actions'), /当前正式稿/);
  await snapshot(p, 'from-ui');
  assert((await stage()).includes(note));
  assert.match(await stage(), /9 字/);
  assert.equal(await p.locator('#writing-stage .gw-paper b:has-text("保留撤离方向")').count(), 0);
  const external = await p.evaluate((img) => {
    const q = structuredClone(K.projectView.get());
    const c = UID.context(q);
    const asset = UID.storeAsset(c, { kind: '图片', name: '面罩贴纸', filename: 'oxygen.png', data: img });
    asset.copyRefs = [
      {
        where: '右下角',
        usageId: 'explore-low',
        entryId: 'oxygen',
        revisionId: 'oxygen-v1',
        lang: 'zh-CN',
        variant: 'default'
      }
    ];
    return q;
  }, require('../docs/ai/examples/full.ui.json').media[0].data);
  await upload(p, external);
  await form(p, 'trust');
  await p.getByText(/已打开工程文件/).waitFor();
  await activate(p, 'writing');
  await view(p, 'library');
  await action(p, 'row', 'oxygen');
  const detail = () => p.innerText('#writing-right');
  assert((await detail()).includes(note));
  assert.match(await detail(), /面罩贴纸[\s\S]*右下角[\s\S]*V1/);
  assert.doesNotMatch(await detail(), /已过期/);
  const oldUi = await p.evaluate(() => K.projectView.get().uiDesign);
  await fromJson(p, {
    type: 'kapsule-workspace',
    version: 1,
    workspace: 'writing',
    scope: 'all',
    mode: 'delta',
    texts: [
      { id: 'oxygen-v2', entryId: 'oxygen', baseId: 'oxygen-v1', source: 'rewrite', text: '低氧，立即撤离。' }
    ]
  });
  await view(p, 'review');
  assert((await stage()).includes(note));
  assert.equal((await official(p, 'oxygen')).id, 'oxygen-v1');
  assert.equal(await p.locator('.gw-comparison > section').count(), 2);
  await action(p, 'ai-task');
  await form(p, 'submit');
  const raw = await field(p, 'packet').inputValue();
  assert(!raw.includes('保留撤离方向') && !raw.includes('面罩贴纸'));
  assert.equal(JSON.parse(raw).targets[0].baseId, 'oxygen-v2');
  await form(p, 'cancel');
  await field(p, 'goal').waitFor();
  await form(p, 'cancel');
  const after = await book(p);
  assert.deepEqual(after.decisions, original.decisions);
  await action(p, 'approve');
  await confirm(p);
  await view(p, 'library');
  await action(p, 'row', 'oxygen');
  assert.match(await detail(), /面罩贴纸[\s\S]*V1[\s\S]*已过期/);
  assert.equal((await official(p, 'oxygen')).id, 'oxygen-v2');
  assert.deepEqual(await p.evaluate(() => K.projectView.get().uiDesign), oldUi);
  await p.evaluate(() => document.querySelector('.topbar .brand')?.style.setProperty('visibility', 'hidden'));
  if (process.env.GW_SCREENSHOTS) await p.locator('#toast').waitFor({ state: 'hidden' });
  await snapshot(p, 'new-copy');
  await p.evaluate(() => (document.documentElement.dataset.theme = 'dark'));
  await p.setViewportSize({ width: 390, height: 844 });
  await action(p, 'aside', 'right');
  await p.locator('#writing-right .gw-interface').scrollIntoViewIfNeeded();
  await snapshot(p, 'new-copy-mobile');
  console.log('PASS 界面试排意见、原文定位、素材内旧版本提醒和人工批准边界');
});

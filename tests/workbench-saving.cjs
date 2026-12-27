'use strict';
const { open, suite, assert, upload, reload, download } = require('./support/behavior.cjs');
const { edit, activate, saved } = require('./foundation.cjs');
const { ship } = require('./support/level-model.cjs');
suite(async (browser) => {
  const { p, done } = await open(browser);
  const show = async () => {
    await p.click('#save-indicator');
    assert.equal(await p.locator('#ia-save-detail').count(), 1);
    return p.innerText('#ia-save-detail');
  };
  const close = () => p.click('#ia-close');
  await upload(p, ship());
  await p.getByText(/已打开工程文件/).waitFor();
  await saved(p);
  assert.match(await show(), /上次保存到本机[\s\S]*\d+:\d+[\s\S]*没有完整文件记录/);
  await close();
  await p.evaluate(() => {
    const signature = WorkspaceIO.fingerprint;
    WorkspaceIO.fingerprint = () => {
      WorkspaceIO.fingerprint = signature;
      throw new RangeError('无法比较大文件');
    };
  });
  await download(p);
  assert.match(await show(), /未能比较设计改动/);
  await close();
  const backup = await download(p);
  assert(!JSON.stringify(backup).includes('backupAt'));
  assert.match(await show(), /已请求下载.*JSON[\s\S]*尚无设计改动/);
  await close();
  await edit(p, '#board-title-input', '沉船打捞 · 有改动');
  await reload(p);
  assert.match(await show(), /已请求下载.*JSON[\s\S]*有新的设计改动/);
  await close();
  const wait = p.waitForEvent('download');
  await p.click('#btn-io-menu');
  await p.click('[data-action=archive-as]');
  assert((await wait).suggestedFilename().endsWith('.kapsule'));
  assert.match(await show(), /已请求下载.*kapsule[\s\S]*尚无设计改动/);
  await close();
  await p.evaluate(() => {
    window.showSaveFilePicker = async () => ({
      name: '交付.json',
      createWritable: async () => ({
        write: () => new Promise((r) => (window.finishWrite = r)),
        close: async () => {}
      })
    });
  });
  await p.keyboard.press(process.platform === 'darwin' ? 'Meta+s' : 'Control+s');
  await p.waitForFunction(() => !!window.finishWrite);
  assert(!/已写入/.test(await show()));
  await close();
  await edit(p, '#board-title-input', '写入期间又修改');
  await p.evaluate(() => window.finishWrite());
  await p.getByText(/已保存工程文件/).waitFor();
  assert.match(await show(), /已写入.*交付.json[\s\S]*有新的设计改动/);
  await close();
  await activate(p, 'economy');
  await p.click('#economy-tools [data-ec=new][data-k=ecDefinitions]');
  await p.fill('#ec-form [name=name]', '潜水补给量');
  await activate(p, 'level');
  assert.match(await show(), /草稿.*1[\s\S]*数值推演/);
  await p.click('#ia-view-drafts');
  await p.click('[data-draft=resume]');
  assert.equal(await p.inputValue('#ec-form [name=name]'), '潜水补给量');
  await p.setViewportSize({ width: 320, height: 568 });
  await p.waitForSelector('#save-indicator:visible');
  await show();
  await close();
  await p.setViewportSize({ width: 1440, height: 900 });
  await upload(p, ship());
  await p.getByText(/已打开工程文件/).waitFor();
  assert.match(await show(), /没有完整文件记录/);
  await close();
  console.log('PASS 本机保存与文件记录隔离，下载与真实写入完成区分，异步写入期间改动仍可见，未提交草稿可恢复');
  await done();
});

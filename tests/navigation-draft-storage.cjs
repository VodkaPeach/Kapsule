'use strict';
const { chromium, webkit } = require('playwright');
const { open, activate, errors, library, command } = require('./foundation.cjs');
const assert = require('node:assert/strict');
(async () => {
  const b = await (process.env.LD_WEBKIT ? webkit.launch() : chromium.launch({ channel: 'chrome' }));
  try {
    const p = await open(b);
    await p.evaluate(() => {
      const orig = Storage.prototype.setItem;
      Storage.prototype.setItem = function (key, data) {
        if (key.startsWith('kapsule.drafts.v1.')) throw new DOMException('空间不足','QuotaExceededError');
        return orig.call(this, key, data);
      };
      window.restoreSpace = () => Storage.prototype.setItem = orig;
    });
    await activate(p, 'economy');
    await p.click('#economy-tools [data-ec=new][data-k=ecDefinitions]');
    await p.fill('#ec-form [name=name]', '只在内存的潜水时长');
    await activate(p, 'level');
    assert.match(await p.innerText('#ia-drafts'), /临时草稿 1/);
    await library(p);
    await command(p, '当前', 'copy');
    assert(await p.isHidden('#ia-drafts'));
    await library(p);
    await p.locator('.project-row').filter({hasNotText: '副本'}).first().locator('[data-command=open]').click();
    await p.waitForSelector('#level-area');
    assert(await p.isVisible('#ia-drafts'), '回到原工程时，应仍能找回临时草稿');
    await p.click('#ia-drafts');
    assert.match(await p.innerText('#ia-panel'), /只在内存的潜水时长/);
    await p.evaluate(() => window.restoreSpace());
    await p.click('[data-draft=resume]');
    assert.equal(await p.inputValue('#ec-form [name=name]'), '只在内存的潜水时长');
    await activate(p, 'graph');
    await p.reload();
    await p.waitForSelector('#ia-drafts');
    await p.click('#ia-drafts');
    assert.match(await p.innerText('#ia-panel'), /只在内存的潜水时长/);
    await p.click('#ia-close');
    await library(p);
    p.once('dialog', d => d.accept());
    await p.locator('.project-row').filter({hasText: '当前'}).locator('[data-command=delete]').click();
    await p.waitForFunction(() => !Object.keys(localStorage).some(k => k.startsWith('kapsule.drafts.v1.')));
    assert.deepEqual(errors, []);
    console.log('PASS 存储满时跨工程保留临时草稿，恢复空间后再次保存');
  } finally {
    await b.close();
  }
})().catch(e => { console.error(e); process.exitCode = 1; });

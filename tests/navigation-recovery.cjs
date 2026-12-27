'use strict';
const { chromium, webkit } = require('playwright');
const assert = require('node:assert/strict');
const { open, activate, errors, reload, saved } = require('./foundation.cjs');

(async () => {
  const b = await (process.env.LD_WEBKIT ? webkit.launch() : chromium.launch({ channel: 'chrome' }));
  try {
    const p = await open(b);
    await p.fill('#board-title-input', '潜水员的工程');
    await p.keyboard.press('Tab');
    await activate(p, 'ui');
    await saved(p);
    await p.waitForFunction(() => Object.keys(localStorage).some(k =>
      k.startsWith('kapsule.scenes.v1.') && JSON.parse(localStorage.getItem(k)).last?.id === 'ui'
    ));
    // Simulate a damaged personal preference on the next launch, without changing IndexedDB.
    await p.addInitScript(() => {
      const key = Object.keys(localStorage).find(k => k.startsWith('kapsule.scenes.v1.'));
      const value = JSON.parse(localStorage.getItem(key));
      value.last.scene.selected = 'retired';
      localStorage.setItem(key, JSON.stringify(value));
    });
    await reload(p);
    assert.equal(await p.inputValue('#board-title-input'), '潜水员的工程');
    assert(await p.isVisible('#ui-area'));
    assert(await p.isVisible('#ui-stage'));
    assert.equal(await p.innerText('#save-indicator'), '已自动保存');
    assert.deepEqual(errors, []);
    console.log('PASS 本机编辑偏好损坏时仍打开原工程，继续正常保存');
  } finally {
    await b.close();
  }
})().catch(e => { console.error(e); process.exitCode = 1; });

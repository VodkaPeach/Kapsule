'use strict';
const { chromium, webkit } = require('playwright');
const { open, download, errors, activate } = require('./foundation.cjs');
const assert = require('node:assert/strict');

(async () => {
  const b = await (process.env.LD_WEBKIT ? webkit.launch() : chromium.launch({ channel:'chrome' }));
  try {
    const p = await open(b, undefined, legacy => localStorage.setItem('capsuleBoard.v2', JSON.stringify(legacy)));
    const find = async (text, kind) => {
      if (!await p.isVisible('#ia-panel')) await p.click('#ia-search');
      await p.fill('#ia-query', text);
      if (kind) await p.selectOption('#ia-type', '@' + kind);
      await p.waitForSelector('#ia-count[data-complete=true]');
      return p.locator('#ia-results [data-hit]');
    };
    const hits = await find('整理','command');
    assert.equal(await hits.count(), 2);
    assert.match(await hits.first().innerText(), /关系画布/);
    await p.focus('#ia-query');
    await p.keyboard.press('ArrowDown');
    assert.equal(await p.getAttribute('.ia-point','data-hit'),'1');
    await p.evaluate(() => document.querySelector('#ia-query').dispatchEvent(
      new KeyboardEvent('keydown',{key:'Enter',isComposing:true,bubbles:true})));
    assert(await p.isVisible('#ia-panel'));
    await p.keyboard.press('ArrowUp');
    assert.equal(await p.getAttribute('.ia-point','data-hit'),'0');
    await p.keyboard.press('Escape');
    assert.equal(await p.inputValue('#ia-query'),'');
    await p.keyboard.press('Escape');
    assert(await p.evaluate(() => document.activeElement.id === 'ia-search'));
    const before = await download(p);
    let message;
    p.once('dialog', d => { message = d.message(); d.dismiss(); });
    await (await find('清空关系画布','command')).first().click();
    assert.match(message, /确认继续/);
    assert.deepEqual(await download(p), before);
    assert.match(await (await find('保存工程 JSON','command')).first().innerText(), /(?:⌘|Ctrl).*S/);
    await p.click('#ia-close');
    await activate(p,'level');
    const run = (await find('导入工作区 JSON','command')).first();
    assert.match(await run.innerText(), /关卡设计/);
    await run.click();
    await p.waitForSelector('#exchange[open]');
    await p.fill('#io-input', JSON.stringify(require('../docs/ai/examples/minimal.level.json')));
    await p.click('#exchange [data-io=check]');
    await p.waitForSelector('#exchange [data-io=apply]');
    assert.match(await p.innerText('#exchange'),/关卡|码头/);
    await p.click('#exchange [data-io=close]');
    assert.deepEqual(await download(p), before);
    await (await find('导出工作区 JSON','command')).first().click();
    assert.equal(await p.inputValue('#exchange select[name=workspace]'),'level');
    await p.click('#exchange [data-io=close]');
    console.log('PASS 在当前区整理和导入、显示快捷键、危险操作沿用原确认');
    await (await find('恢复继承','guide')).filter({hasText:'关卡设计'}).first().click();
    assert(await p.isVisible('#guide'));
    assert.match(await p.innerText('#guide-results'), /先选中/);
    await p.click('#guide-close');
    await (await find('快捷键','guide')).filter({hasText: '状态与行为'}).first().click();
    await p.locator('#guide-results [data-guide-link=behavior]').first().click();
    assert(await p.isVisible('#behavior-area'));
    await p.click('#guide-close');
    await (await find('地图','workspace')).first().click();
    assert(await p.isVisible('#level-area'));
    assert.deepEqual(errors, []);
    console.log('PASS 从导航器到 Guide、操作前置条件和工作区别名');
  } finally {
    await b.close();
  }
})().catch(e => { console.error(e); process.exitCode = 1; });

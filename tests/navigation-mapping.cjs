'use strict';
const { chromium, webkit } = require('playwright');
const { open, activate, errors, reload, download } = require('./foundation.cjs');
const { action, change } = require('./mapping.cjs');
const assert = require('node:assert/strict');

(async () => {
  const b = await (process.env.LD_WEBKIT ? webkit.launch() : chromium.launch({ channel: 'chrome' }));
  try {
    const p = await open(b);
    await activate(p, 'mapping');
    await p.click('[data-view=touch]');
    await p.selectOption(change('screen'), '4:3');
    await p.selectOption(change('editScope'), 'device');
    await p.selectOption(change('hud'), '血条');
    const style = async n => {
      await p.click(action('style'));
      await p.fill('dialog[open] [name=sample]', n);
      await p.click('dialog[open] [value=ok]');
    };
    await style('42');
    const value = () => p.evaluate(() => K.touch.project(K.ctx.scheme.nodes[0], K.touch.screen(K.ctx)).sample);
    assert.equal(await value(), '42');
    await activate(p, 'level');
    await p.click('#ia-back');
    await reload(p);
    assert(await p.isVisible('#mapping-area'));
    assert.equal(await p.inputValue(change('editScope')), 'device');
    assert.equal(await value(), '42');
    await p.selectOption(change('editScope'), 'base');
    await p.selectOption(change('hud'), '血条');
    await style('31');
    const project = await download(p);
    assert.deepEqual(project.controls.plans[0].nodes.map(n => n.sample), ['75','31']);
    assert.equal(project.uiDesign.uiLayouts.find(r => r.values.sample)?.values.sample, '42');
    assert.deepEqual(errors, []);
    console.log('PASS', b.browserType().name(), '切换和重开保留当前设备，独立导出通用布局及设备覆盖');
  } finally { await b.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });

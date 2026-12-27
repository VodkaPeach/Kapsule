'use strict';
const { chromium, webkit } = require('playwright');
const { open, errors } = require('./foundation.cjs');
const assert = require('node:assert/strict');
const files = ['writing', 'graph', 'cycle', 'mapping', 'ui', 'level', 'behavior', 'progression', 'economy'];
(async () => {
  const browser = await (process.env.LD_WEBKIT ? webkit.launch() : chromium.launch({ channel: 'chrome' }));
  try {
    const p = await open(browser);
    for (const key of files) {
      const project = require('../docs/ai/examples/full.' + key + '.json');
      const check = await p.evaluate(doc => {
        const options = WorkspaceIO.preview(K.projectView.get(), doc);
        const before = JSON.stringify(options.result);
        const all = [...K.eachTarget(options.result)];
        const selected = all.filter(t => t.area === doc.workspace);
        return {
          rows: selected.length, total: all.length, count: new Set(all.map(K.addressKey)).size,
          intact: JSON.stringify(options.result) === before,
          bad: all.filter(t => !t.id || !t.name || !t.label || t.refs.some(id =>
            !options.result.items.some(i => i.id === id))).map(K.address),
          uses: new Set(all.flatMap(t => t.refs)).size
        };
      }, project);
      assert.deepEqual(check.bad, [], key);
      assert(check.intact && check.total === check.count && check.rows > 0, JSON.stringify([key,check]));
      console.log('PASS', key, check.rows, '个可定位对象，工程内容未变，按身份去重');
    }
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });

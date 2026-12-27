'use strict';
const { chromium, webkit } = require('playwright');
const { open, errors, upload } = require('./foundation.cjs');
const assert = require('node:assert/strict');

(async () => {
  const b = await (process.env.LD_WEBKIT ? webkit.launch() : chromium.launch({ channel: 'chrome' }));
  try {
    const p = await open(b);
    const areas = await p.locator('[data-area]').evaluateAll(nodes => nodes.map(el => [el.dataset.area, el.textContent]));
    for (const [key,label] of areas) {
      const example = require('../docs/ai/examples/full.' + key + '.json');
      const data = await p.evaluate(doc => WorkspaceIO.preview(K.projectView.get(), doc).result, example);
      await upload(p, data);
      if (key === 'writing') await p.click('.gw-dialog [data-gw=trust]');
      await p.getByText(/已打开工程文件/).waitFor();
      await p.click('#ia-search');
      await p.fill('#ia-query', label);
      await p.selectOption('#ia-scope', key);
      await p.selectOption('#ia-type', '@object');
      await p.waitForSelector('#ia-count[data-complete=true]');
      const results = await p.evaluate(async key => {
        const $ = selector => document.querySelector(selector);
        const count = +$('#ia-count').dataset.total;
        const ids = [...K.eachTarget(K.projectView.get(), key)].filter(t => !t.bookmark);
        const before = structuredClone(K.projectView.get());
        const unexpected = [];
        for (let i = 0; i < count; i++) {
          $(i ? '#ia-next-hit' : '[data-hit]').click();
          if ($('#' + key + '-area').hidden || $('#ia-number').textContent !== `${i+1} / ${count}` ||
              $('dialog[open]')) {
            unexpected.push([i, $('#ia-check-name').textContent, $('dialog[open]')?.id]);
            break;
          }
          if (i % 12 === 0) await new Promise(requestAnimationFrame);
        }
        const after = K.projectView.get();
        const changes = Object.keys(before).filter(k => k !== 'viewport' && k !== 'meta' &&
          JSON.stringify(after[k]) !== JSON.stringify(before[k]));
        return { count, expected: ids.length, unexpected, changes };
      }, key);
      console.log(key, results);
      assert.equal(results.count, results.expected);
      assert(results.count > 0);
      assert.deepEqual(results.unexpected, []);
      assert.deepEqual(results.changes, []);
      assert.deepEqual(errors, []);
      await p.click('#ia-stop-check');
      const locations = key === 'progression' ? { growthCurves: ['view','curves','curve'] } : key === 'level' ? {
        routes: ['view','plane','routeId'], generators: ['dock','generators','generatorId'],
        triggers: ['view','events','graphId'], cases: ['dock','cases','caseId'],
        journeys: ['dock','trips','journeyId']
      } : {};
      for (const [kind,[field,mode,idField]] of Object.entries(locations)) {
        const item = await p.evaluate(({key,kind}) => {
          const t = [...K.eachTarget(K.projectView.get(),key)].find(t => t.kind === kind);
          return { name: t.name, id: t.id };
        }, { key,kind });
        await p.click('#ia-search');
        await p.fill('#ia-query', '"' + item.name + '"');
        await p.locator('[data-hit][data-kind="' + kind + '"]').first().click();
        await p.waitForFunction(({key,field,mode,idField,id}) => Object.keys(localStorage)
          .filter(k => k.startsWith('kapsule.scenes.v1.')).map(k => JSON.parse(localStorage.getItem(k)).last)
          .some(r => r.id === key && r.scene[field] === mode && r.scene[idField] === id),
        { key,field,mode,idField,id:item.id }, { timeout: 2500 });
        await p.click('#ia-stop-check');
      }
      await p.reload();
      // Start each sample with an independent empty project.
      await p.waitForSelector('#app:not([inert])');
      if (key !== areas.at(-1)[0]) {
        await p.click('#btn-projects');
        await p.waitForSelector('#projects[open]:not([inert]) .project-row');
        p.once('dialog', d => d.accept(key + ' 完成'));
        await p.click('#new-project');
        await p.waitForSelector('#projects', { state: 'hidden' });
      }
    }
  } finally { await b.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });

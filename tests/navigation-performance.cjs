'use strict';
// Run alone with KAPSULE_NAV_PERF=1 to measure rendering on a disposable, offline project.
const { chromium } = require('playwright');
const { open, errors } = require('./foundation.cjs');
const assert = require('node:assert/strict');

async function measure(page, size) {
  return page.evaluate(async size => {
    const state = K.projectView.get();
    const { levelDesign: d, economy } = state;
    const level = LD.addLevel(d, { name: '沉船打捞' });
    const floor = d.floors.find(x => x.levelId === level.id);
    const layer = d.layers.find(x => x.floorId === floor.id);
    const resources = ['巡游鱼', '氧气瓶', '海鳗', '补给箱', '扳手'];
    state.items = resources.map((title, i) => ({
      id: 'resource' + i, title, tags: ['打捞'], groupId: null, attrs: [], notes: '', summary: ''
    }));
    const n = Math.floor(size / 5);
    for (let i = 0; i < n; i++) {
      economy.ecDefinitions.push({
        id: 'def' + i, name: '耗氧参数 ' + i, unit: '点', value: i + 1, role: 'parameter'
      });
    }
    for (let i = 0; i < size - n - resources.length; i++)
      d.objects.push({
        id: 'point' + i, floorId: floor.id, layerId: layer.id,
        name: '补给点 ' + String(i).padStart(5, '0'), kind: 'instance',
        capsuleId: 'resource' + (i % resources.length), x: (i % 160) * 3, y: Math.floor(i / 160) * 3
      });
    const frame = () => new Promise(resolve => requestAnimationFrame(resolve));
    const times = [];
    const menu = document.querySelector('#ia-panel');
    for (let i = 0; i < 24; i++) {
      await frame();
      const start = performance.now();
      document.querySelector('#ia-search').click();
      if (!menu.open || !menu.querySelector('[data-go=level]')) throw Error('导航器未打开');
      await frame();
      if (i >= 4) times.push(performance.now() - start);
      document.querySelector('#ia-close').click();
    }

    const visits = [], backs = [], lists = [];
    const click = selector => document.querySelector(selector).click();
    const elapsed = async start => {
      await frame();
      return performance.now() - start;
    };

    // Cold catalog construction and warm text searches have separate timing budgets.
    const query = document.querySelector('#ia-query');
    const searches = [];
    click('#ia-search');
    const lookup = async q => {
      const start = performance.now();
      query.value = q;
      query.dispatchEvent(new Event('input', { bubbles: true }));
      while (!document.querySelector('#ia-count[data-complete=true]')) {
        await frame();
        if (performance.now() - start > 15000) throw Error('未完成查找 ' + q);
      }
      const count = +document.querySelector('#ia-count').dataset.total;
      if (!count || !document.querySelector('#ia-results [data-hit]')) throw Error('没有首批结果 ' + q);
      await frame();
      return performance.now() - start;
    };
    const first = await lookup('补给点');
    const built = +document.querySelector('#ia-count').dataset.indexTime;
    if (!Number.isFinite(built) || !built) throw Error('未记录首次建立索引的用时');
    const terms = ['补给点','沉船 补给','bjd','耗氧参数','补给点 00','buji','haoyang','氧气瓶','沉船 01','补给点 0'];
    for (let i = 0; i < 20; i++) {
      await frame();
      searches.push(await lookup(terms[i % terms.length]));
    }
    click('#ia-close');
    for (let i = 0; i < 24; i++) {
      click('#ia-project');
      click('[data-tool=capsules]');
      await frame();
      let start = performance.now();
      click(`#ia-capsules [data-item="resource${i % 5}"] [data-references]`);
      const list = await elapsed(start);
      const row = document.querySelectorAll('[data-references-in=level] [data-visit]')[i];
      if (!row) throw Error('缺少补给点');
      start = performance.now();
      row.click();
      const visit = await elapsed(start);
      if (document.querySelector('#level-area').hidden || menu.open) throw Error('未定位');
      start = performance.now();
      click('#ia-back');
      const back = await elapsed(start);
      if (document.querySelector('#graph-area').hidden) throw Error('未返回');
      if (i >= 4) {
        visits.push(visit);
        backs.push(back);
        lists.push(list);
      }
    }
    const p95 = values => +values.sort((a,b) => a-b)[Math.ceil(values.length * 0.95)-1].toFixed(1);
    return {
      size, samples: times.length, indexMs: +built.toFixed(1), firstSearchMs: +first.toFixed(1),
      openP95: p95(times), searchP95: p95(searches), referenceListP95: p95(lists),
      locateP95: p95(visits), returnP95: p95(backs)
    };
  }, size);
}


// Report split and phone timings separately. The single-editor targets above apply only to the desktop.
async function measurePair(page, size) {
  await page.click('#ia-search');
  await page.click('[data-beside=level]');
  for (const width of [1400, 390]) {
    await page.setViewportSize({ width, height: 850 });
    await page.waitForFunction(n => document.querySelectorAll('.ia-pane:not([hidden])').length === n,
      width === 390 ? 1 : 2);
    const result = await page.evaluate(async narrow => {
      const frame = () => new Promise(resolve => requestAnimationFrame(resolve));
      const samples = [];
      const current = () => document.querySelector('.ia-pane.ia-focused')?.dataset.pane;
      for (let i = 0; i < 24; i++) {
        await frame();
        const id = current() === 'level' ? 'graph' : 'level';
        const target = document.querySelector(narrow ? '#ia-flip' : `.ia-pane[data-pane="${id}"] .ia-object`);
        const start = performance.now();
        target.click();
        await frame();
        if (current() !== id || !document.getElementById(id + '-area').clientWidth)
          throw Error('并排未切到 ' + id);
        if (i >= 4) samples.push(performance.now() - start);
      }
      return { samples: samples.length,
        switchP95: +samples.sort((a,b) => a-b)[Math.ceil(samples.length * 0.95)-1].toFixed(1) };
    }, width === 390);
    console.log('split', { size, width, ...result });
  }
}

async function main() {
  const b = await chromium.launch({ channel: 'chrome' });
  try {
    for (const size of [10000, 50000]) {
      const page = await open(b);
      await page.context().setOffline(true);
      const result = await measure(page, size);
      console.log(b.version(), result);
      assert(result.openP95 <= (size === 10000 ? 100 : 150));
      assert(result.searchP95 <= (size === 10000 ? 100 : 300));
      assert(result.locateP95 <= (size === 10000 ? 300 : 500));
      assert(result.returnP95 <= (size === 10000 ? 200 : 400));
      if (process.env.KAPSULE_SPLIT_PERF) await measurePair(page, size);
      await page.context().close();
    }
    assert.deepEqual(errors, []);
  } finally {
    await b.close();
  }
}
if (process.env.KAPSULE_NAV_PERF) main().catch(err => { console.error(err); process.exitCode = 1; });

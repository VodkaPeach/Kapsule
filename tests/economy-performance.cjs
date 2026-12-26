// Disposable in-browser fixtures. KAPSULE_ECONOMY_PERF=1 measures the editor without other running suites.
'use strict';
const { chromium } = require('playwright');
const { open, errors } = require('./foundation.cjs');
const assert = require('node:assert/strict');
async function measure(p, counts) {
  await p.exposeFunction('startDrag', async (x, y) => {
    await p.mouse.move(x, y);
    await p.mouse.down();
  });
  await p.exposeFunction('endDrag', () => p.mouse.up());
  return p.evaluate(async ([definitions, nodes, rules]) => {
    const frame = () => new Promise(requestAnimationFrame);
    const now = () => performance.now();
    const round = (n) => Math.round(n * 10) / 10;
    const report = { definitions, nodes, rules };
    const peak = () => performance.memory?.usedJSHeapSize || 0;
    let peakBytes = peak();
    const sample = () => (peakBytes = Math.max(peakBytes, peak()));
    const s = K.projectView.get(),
      d = (s.economy = EC.empty()),
      modelId = 'voyage';
    s.items = [{ id: 'air', title: '氧气', attrs: [], tags: [], groupId: null, notes: '', summary: '' }];
    d.ecResources = [{ id: 'oxygen', capsuleId: 'air', unit: '点' }];
    d.ecModels = [{ id: modelId, name: '连续转移' }];
    for (let i = 0; i < definitions - 1; i++)
      d.ecDefinitions.push({
        id: 'def' + i,
        name: '参数' + i,
        unit: '点',
        ...(i % 5 === 1 ? { formula: '[def:def0] * 2', role: 'result' } : { value: 1, role: 'parameter' })
      });
    const cols = Math.ceil(Math.sqrt(nodes / 2));
    for (let i = 0; i < nodes / 2; i++) {
      const stockId = 'tank' + i;
      d.ecStocks.push({
        id: stockId,
        resourceId: 'oxygen',
        name: '气瓶' + i,
        modelId,
        initial: 1000,
        capacity: 2000
      });
      d.ecNodes.push({ id: 'a' + i, modelId, stockId, x: (i % cols) * 460, y: Math.floor(i / cols) * 155 });
      d.ecNodes.push({
        id: 'b' + i,
        modelId,
        ruleId: 'rule' + i,
        x: (i % cols) * 460 + 230,
        y: Math.floor(i / cols) * 155
      });
    }
    for (let i = 0; i < rules; i++) {
      const leg = (n) => ({ stockId: 'tank' + (n % (nodes / 2)), amount: '[def:def1]' });
      d.ecRules.push({
        id: 'rule' + i,
        modelId,
        order: i,
        name: '转移' + i,
        kind: 'transfer',
        inputs: [leg(i)],
        outputs: [leg(i + 1)]
      });
    }
    let start = now();
    const normalized = KapsuleProjects.normalize(s);
    report.normalizeMs = round(now() - start);
    report.jsonBytes = new Blob([JSON.stringify(normalized)]).size;
    const db = await KapsuleProjects.openStore();
    const record = { id: 'bench' + nodes, revision: 0, data: normalized, lastOpenedAt: Date.now() };
    start = now();
    await db.commit(record);
    report.idbCommitMs = round(now() - start);
    sample();
    const sc = EC.scene(s, modelId);
    const n = rules === 3000 ? 12 : rules === 300 ? 60 : 200;
    let result;
    EC.simulate(sc);
    start = now();
    for (let i = 0; i < n; i++) {
      result = EC.simulate(sc);
      if (i % 4 === 0) sample();
    }
    report.runsPerSec = round((n * 1000) / (now() - start));
    if (result.issues.length || [...result.balances.values()].some((a) => a !== 1000))
      throw Error('transfer not balanced');
    const $ = (sel) => document.querySelector(sel),
      click = (sel) => $(sel).click();
    click('[data-area=graph]');
    const flush = () => $('#ec-stage').getBoundingClientRect().width;
    start = now();
    click('[data-area=economy]');
    flush();
    report.openMs = round(now() - start);
    sample();
    await frame();
    await frame();
    const fps = async (fn, m = 42) => {
      const start = await frame();
      let t;
      for (let i = 0; i < m; i++) {
        fn(i);
        t = await frame();
      }
      return round((m * 1000) / (t - start));
    };
    const stage = $('#ec-stage');
    const rect = stage.getBoundingClientRect(),
      scene = $('#ec-scene');
    const x = rect.left + 6,
      y = rect.top + 6;
    const initial = scene.style.transform;
    await startDrag(x, y);
    report.panFPS = await fps((i) =>
      stage.dispatchEvent(
        new PointerEvent('pointermove', {
          bubbles: true,
          pointerId: 1,
          pointerType: 'mouse',
          buttons: 1,
          clientX: x + 10 + i,
          clientY: y + 10 + i
        })
      )
    );
    if (scene.style.transform === initial) throw Error('pan did not move');
    await endDrag();
    report.zoomFPS = await fps((i) =>
      stage.dispatchEvent(
        new WheelEvent('wheel', { deltaY: i % 2 ? -22 : 22, bubbles: true, clientX: 520, clientY: 420 })
      )
    );
    const picks = nodes > 300 ? 8 : 20;
    report.selectFPS = await fps((i) => click('[data-node="a' + (i % 6) + '"]'), picks);
    click('#ec-left [data-id=values]');
    click('#ec-left [data-id=def1]');
    const formula = $('#ec-form [name=formula]');
    const latencies = [];
    for (let i = 1; i <= 40; i++) {
      const t = now();
      formula.value = '[参数0] * ' + i;
      formula.dispatchEvent(new Event('input', { bubbles: true }));
      $('#ec-form .ec-live').getBoundingClientRect();
      latencies.push(now() - t);
    }
    if (!$('.ec-live').textContent.includes('40 点')) throw Error('incorrect feedback');
    report.formulaP95ms = round(latencies.sort((a, b) => a - b)[37]);
    sample();
    start = now();
    click('#ec-form [type=submit]');
    flush();
    report.applyMs = round(now() - start);
    sample();
    if (!s.economy.ecDefinitions[1].formula.endsWith('* 40')) throw Error('formula not applied');
    if (nodes === 300) {
      const edits = [];
      for (let i = 1; i <= 20; i++) {
        const input = $('#ec-form [name=formula]');
        const t = now();
        input.value = '[参数0] * ' + i;
        input.dispatchEvent(new Event('input', { bubbles: true }));
        click('#ec-form [type=submit]');
        flush();
        if (!s.economy.ecDefinitions[1].formula.endsWith('* ' + i)) throw Error('edit not committed');
        edits.push(now() - t);
        sample();
        await frame();
      }
      report.editP95ms = round(edits.sort((a, b) => a - b)[18]);
    }
    report.peakHeapMiB = round(peakBytes / 1048576);
    return report;
  }, counts);
}
async function main() {
  const b = await chromium.launch({ channel: 'chrome', args: ['--enable-precise-memory-info'] });
  try {
    console.log('Chrome', b.version());
    for (const size of [
      [50, 30, 30],
      [500, 300, 300],
      [5000, 2000, 3000]
    ]) {
      const p = await open(b);
      await p.bringToFront();
      console.log(JSON.stringify(await measure(p, size)));
      await p.context().close();
    }
    assert.deepEqual(errors, []);
  } finally {
    await b.close();
  }
}
if (process.env.KAPSULE_ECONOMY_PERF)
  main().catch((err) => {
    console.error(err);
    process.exitCode = 1;
  });
else console.log('SKIP set KAPSULE_ECONOMY_PERF=1 to measure numeric editor timing in isolation');

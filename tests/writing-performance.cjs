'use strict';
// Opt in to stress data. Each run uses an isolated browser profile, with no user project or account.
const { browserTest, assert, snapshot, view } = require('./support/writing-browser.cjs');
const samples = { small: [1000, 2, 3], medium: [10000, 3, 5], large: [50000, 3, 6] };
const size = process.env.GW_SCALE || 'small';
if (!samples[size]) throw Error('GW_SCALE=small|medium|large');
const stats = (values) => {
  const sorted = values.slice().sort((a, b) => a - b);
  const quantile = (q) => Math.round(sorted[Math.ceil(sorted.length * q) - 1] * 10) / 10;
  return { n: values.length, p50: quantile(0.5), p95: quantile(0.95), max: quantile(1) };
};
browserTest(async (p, browser) => {
  p.setDefaultTimeout(90000);
  const [total, uses, versions] = samples[size];
  await p.setViewportSize({ width: 1440, height: 900 });
  const metrics = await p.evaluate(([total, uses, versions]) => {
    const state = K.projectView.get();
    if (state.writing.entries.length) throw Error('Only for an empty test project');
    const start = performance.now();
    const w = GW.change(state, (t) => {
      for (let i = 0; i < total; i++) {
        const id = 'route-' + i;
        t.entry({
          id,
          title: '沉船气闸 ' + i,
          category: '操作提示',
          tags: ['探索', '打捞'],
          folder: '打捞/船舱' + (i % 8)
        });
        const positions = [];
        for (let j = 0; j < uses; j++) {
          const key = 'hud-' + i + '-' + j;
          t.usage({
            id: key,
            name: ['探索面罩', '无线电', '水密门'][j] + ' ' + i,
            condition: '到达 ' + (i % 70) + ' 米',
            entryId: id
          });
          positions.push(key);
        }
        for (let j = 0; j < versions; j++) {
          const r = t.revise(id, '第 ' + i + ' 号气闸，确认供氧后再开门。第 ' + (j + 1) + ' 稿。', {
            id: id + '-' + j,
            source: j === versions - 1 ? 'rewrite' : 'human',
            submit: true
          });
          if (j !== versions - 1) {
            const action = j === versions - 2 ? 'approve' : 'close';
            t.review(r.id, action, {
              by: '性能样本',
              note: '离线回归样本',
              positions: action === 'approve' ? positions : [],
              seen: GW.seen(t.project, r.id, t.idx)
            });
          }
        }
      }
    });
    const generated = performance.now();
    GW.validate({ ...state, writing: w });
    // Seed only the benchmark book. All measured work runs against the actual editor.
    state.writing = w;
    return {
      entries: w.entries.length,
      uses: w.usages.length,
      revisions: w.revisions.length,
      decisions: w.decisions.length,
      generation: Math.round(generated - start),
      validation: Math.round(performance.now() - generated)
    };
  }, samples[size]);
  console.log('SAMPLE', size, browser.version(), JSON.stringify(metrics));
  assert.equal(metrics.revisions, total * versions);
  assert.equal(metrics.uses, total * uses);
  await view(p, 'library');
  await p.waitForSelector('#writing-stage tr[data-key="route-0"]');
  const timing = await p.evaluate(async () => {
    const $ = (sel) => document.querySelector(sel);
    const frame = () => new Promise((next) => requestAnimationFrame(next));
    const paint = async () => {
      await frame();
      await frame();
    };
    const measure = async (fn, n) => {
      const timings = [];
      for (let i = 0; i < n; i++) {
        const start = performance.now();
        fn(i);
        await paint();
        timings.push(performance.now() - start);
      }
      return timings;
    };
    const stage = $('#writing-stage');
    const count = stage.querySelectorAll('tr[data-key]').length;
    const scroll = await measure((i) => {
      stage.scrollTop = ((stage.scrollHeight - stage.clientHeight) * i) / 11;
    }, 12);
    const moved = stage.scrollTop;
    stage.scrollTop = 0;
    const td = stage.querySelector('[data-col=text][data-editable]');
    td.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    const area = td.querySelector('textarea');
    if (!area) throw Error('cell editor unavailable');
    const initial = area.value;
    area.setSelectionRange(initial.length, initial.length);
    const letters = '低氧时暂停打捞，确认舱门方向，检查剩余气量。';
    const input = await measure((i) => {
      area.setRangeText(letters[i], area.selectionStart, area.selectionEnd, 'end');
      area.dispatchEvent(
        new InputEvent('input', { data: letters[i], inputType: 'insertText', bubbles: true })
      );
    }, letters.length);
    const exact = area.value === initial + letters;
    area.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await paint();
    const queries = ['沉船气闸 99', '无线电 73', '供氧', '第 15 号气闸', '不存在的正文', ''];
    const counts = [];
    const search = await measure((i) => {
      const box = $('#writing-actions input[name=search]');
      box.focus();
      box.value = queries[i % queries.length];
      box.dispatchEvent(new Event('input', { bubbles: true }));
      counts.push(stage.querySelectorAll('tr[data-key]').length);
    }, queries.length * 2);
    const filter = await measure(
      (i) => $('#writing-left [data-gw=folder][data-key="打捞/船舱' + (i % 8) + '"]').click(),
      8
    );
    const grouped = [...stage.querySelectorAll('tr[data-key]')].every(
      (row) => Number(row.dataset.key.split('-')[1]) % 8 === 7
    );
    $('#writing-left [data-gw=home]').click();
    await paint();
    const entry = await measure(() => $('#writing-tools [data-key=review]').click(), 1);
    const active = () => stage.querySelector('.gw-strip [aria-pressed=true]')?.dataset.key;
    const first = active();
    const next = await measure(() => $('#writing-actions [data-gw=next]').click(), 12);
    return {
      count,
      moved,
      exact,
      grouped,
      filter,
      input,
      counts,
      search,
      scroll,
      entry,
      next,
      first,
      last: active()
    };
  });
  await snapshot(p, 'review-' + size);
  assert(timing.count <= 60 && timing.moved > 0 && timing.exact && timing.grouped);
  assert(timing.counts[0] > 0 && timing.counts[4] === 0 && timing.counts[5] === 60);
  assert(timing.first && timing.last && timing.first !== timing.last);
  const results = Object.fromEntries(
    ['input', 'search', 'filter', 'next', 'scroll', 'entry'].map((k) => [k, stats(timing[k])])
  );
  console.log('RESPONSE-MS', JSON.stringify(results));
  if (size === 'medium') {
    for (const [k, limit] of Object.entries({ input: 100, search: 500, filter: 500, next: 200 }))
      assert(results[k].p95 < limit, k + ' latency');
  }
  console.log('PASS bounded table, scrolling, uninterrupted input, search and review navigation');
});

// Optional private fixture. Read bytes only. No original file handles are passed to the editor.
const { chromium } = require('playwright');
const fs = require('node:fs/promises'),
  assert = require('node:assert/strict');
const { open, errors, upload, download, reload } = require('./foundation.cjs');
async function run(root) {
  const [json, zip] = await Promise.all(['.json', '.kapsule'].map((ext) => fs.readFile(root + ext)));
  const base = JSON.parse(json),
    browser = await chromium.launch({ channel: 'chrome' });
  try {
    const fresh = async () => {
      const p = await open(browser);
      await p.context().setOffline(true);
      return p;
    };
    const load = async (buffer) => {
      const p = await fresh();
      await p.setInputFiles('#archive-file', { name: 'sample.kapsule', mimeType: 'application/zip', buffer });
      await p.getByText(/已打开工程文件/).waitFor();
      return p;
    };
    const p = await fresh();
    await upload(p, base);
    await p.getByText(/已打开工程文件/).waitFor();
    const v5 = await download(p),
      a = await load(zip);
    assert.deepEqual(await download(a), v5);
    assert.deepEqual(v5, { ...base, version: 5, cycle: { loops: [], flows: [], phases: [] } });
    assert.deepEqual(
      [base.items, base.instances, base.edges, base.systems, base.relationTypes].map((a) => a.length),
      [25, 51, 50, 6, 18]
    );
    console.log('PASS both v4 imports, all original fields identical');
    const owner = base.items.find((i) => base.instances.filter((n) => n.capsuleId === i.id).length > 1);
    const data = structuredClone(v5),
      c = data.cycle;
    c.phases = ['开始', '抉择', '回收', '成长', '中断'].map((name, i) => ({
      name,
      id: 'p' + i,
      kind: i === 1 ? 'choice' : i === 4 ? 'exit' : 'normal',
      x: [0, 370, 790, 370, 800][i],
      y: [180, 30, 180, 410, 460][i],
      systems: [base.systems[i].id],
      capsules: [owner.id]
    }));
    c.phases[3].systems.push(base.systems[5].id);
    for (const [i, pairs] of [
      [
        [0, 1],
        [1, 0],
        [1, 4]
      ],
      [
        [0, 1],
        [1, 2],
        [2, 0]
      ],
      [
        [0, 2],
        [2, 3],
        [3, 0]
      ]
    ].entries()) {
      const l = {
        id: 'l' + i,
        level: '微中外'[i],
        name: '循环 ' + i,
        parent: i === 2 ? '' : 'l' + (i + 1),
        start: 'p0',
        phases: [],
        flows: [],
        defaults: [],
        color: ['#2563eb', '#02886e', '#7c3aed'][i]
      };
      c.loops.push(l);
      for (const [a, b] of pairs) {
        const f = {
          id: 'f' + c.flows.length,
          from: 'p' + a,
          to: 'p' + b,
          sign: b === 4 ? '!' : b === 3 ? '+' : b === 2 ? '−' : '→',
          label: '路径 ' + a + b,
          media: [owner.id]
        };
        l.phases = [...new Set([...l.phases, f.from, f.to])];
        l.flows.push(f.id);
        c.flows.push(f);
        if (b === 0) l.defaults.push(f.id);
      }
    }
    data.snapshots = [{ id: 'old', time: Date.now(), name: 'v4', data: base }];
    data.instances[0].roleTag = '限定角色';
    data.systems[0].notes = '系统说明样本';
    await upload(a, data);
    await a.waitForSelector('.role-tag');
    const save = async (action) => {
      const ready = a.waitForEvent('download');
      await a.click('#btn-io-menu');
      await a.click('[data-action=' + action + ']');
      return fs.readFile(await (await ready).path());
    };
    const svg = (await save('export-svg')).toString();
    for (const word of [
      '限定角色',
      '系统说明样本',
      '×4',
      base.items.flatMap((i) => i.attrs).find((t) => t.pinned).key
    ])
      assert(svg.includes(word));
    await a.click('#layout-systems');
    await a.click('#btn-undo');
    assert.deepEqual((await download(a)).instances, data.instances);
    await a.click('[data-area=cycle]');
    await a.click('[data-cmd=fit]');
    if (process.env.KAPSULE_ARTIFACTS)
      await a.screenshot({ path: process.env.KAPSULE_ARTIFACTS + '/local-cycle.png' });
    await a.click('[data-cmd=restart]');
    await a.keyboard.press('ArrowRight');
    await a.click('#cycle-detail [data-ref=item]');
    await a.waitForSelector('#graph-area:not([hidden])');
    await a.click('[data-area=cycle]');
    assert.match(await a.textContent('#cycle-detail [data-id=f1]'), /^默认\s+路径 10 → /);
    assert.match(await a.textContent('#cycle-detail [data-id=f2]'), /^! 路径 14 → /);
    await a.click('#cycle-detail [data-cmd=next][data-id=f2]');
    assert.match(await a.textContent('#cycle-tools'), /已到终点/);
    await a.keyboard.press('ArrowLeft');
    await a.keyboard.press('ArrowRight');
    assert.match(await a.textContent('#cycle-tools'), /已完成一轮/);
    const updated = await download(a);
    assert.deepEqual(updated.cycle, c);
    assert.deepEqual(updated.snapshots[0].data, v5);
    const saved = await save('archive-as');
    await a.context().close();
    const b = await load(saved);
    await reload(b);
    assert.deepEqual(await download(b), updated);
    const d = await fresh();
    await upload(d, updated);
    await d.waitForSelector('.role-tag');
    assert.deepEqual(await download(d), updated);
    assert.deepEqual(await fs.readFile(root + '.json'), json);
    assert.deepEqual(await fs.readFile(root + '.kapsule'), zip);
    assert.deepEqual(errors, []);
    console.log(
      'PASS three loops, branch and return, references, SVG, legacy snapshot, offline ZIP/JSON reload and original byte comparison'
    );
  } finally {
    await browser.close();
  }
}
if (process.env.KAPSULE_SAMPLE)
  run(process.env.KAPSULE_SAMPLE).catch((e) => {
    console.error(e.stack.slice(0, 500));
    process.exitCode = 1;
  });
else console.log('SKIP set KAPSULE_SAMPLE to the shared file stem');

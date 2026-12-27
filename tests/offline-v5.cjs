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
    const v11 = await download(p),
      a = await load(zip);
    assert.deepEqual(await download(a), v11);
    const { uiDesign, ...rest } = v11;
    const plans = base.controls?.plans || [];
    assert.equal(uiDesign.uiPlans.length, plans.length);
    assert.equal(uiDesign.gameScenes.length, plans.reduce((total,p)=>total+p.scenes.length,0));
    assert.deepEqual(uiDesign.uiLayouts,[]);
    assert.deepEqual(uiDesign.uiDevices,[]);
    for (const p of plans) {
      assert(uiDesign.uiPlans.some(s=>s.sourceId===p.id && s.legacy));
      for (const scene of p.scenes) assert(uiDesign.gameScenes.some(g=>g.name===scene.name &&
        g.links.length===1 && g.links[0].sceneId===scene.id && g.links[0].planId===p.id));
    }
    assert.deepEqual(rest, {
      ...base,
      version: 11,
      writing: await p.evaluate(() => GW.empty()),
      progression: await p.evaluate(() => PG.empty()),
      economy: await p.evaluate(() => EC.empty()),
      behavior: await p.evaluate(() => SB.empty()),
      levelDesign: await p.evaluate(() => LD.empty()),
      cycle: base.cycle || { loops: [], flows: [], phases: [] }
    });
    assert.deepEqual(
      [base.items, base.instances, base.edges, base.systems, base.relationTypes].map((a) => a.length),
      [25, 51, 50, 6, 18]
    );
    console.log('PASS both legacy imports, all original fields identical');
    const incoming = async (page, file, replay = false) => {
      await page.click('#btn-io-menu');
      await page.click('[data-action=workspace-import]');
      await page.fill('#io-input', JSON.stringify(file));
      await page.click('#exchange [data-io=check]');
      if (replay) assert.match(await page.innerText('#exchange'), /内容已是最新/);
      const button = '#exchange [data-io=' + (replay ? 'done' : 'apply') + ']';
      if (!(await page.isVisible(button)) || (await page.isDisabled(button)))
        throw Error('预览未通过 · ' + (await page.textContent('#exchange [role=alert]')));
      await page.click(button);
      await page.waitForSelector('#exchange', { state: 'hidden' });
    };
    const draft = require('../docs/ai/examples/minimal.cycle.json');
    draft.phases[0].systems = ['one', 'waiting'];
    draft.refs = [
      { kind: 'system', name: base.systems[0].name, id: 'one' },
      { kind: 'system', name: '待设计系统', id: 'waiting' }
    ];
    draft.phases.push({ id: '躲', name: '躲避', kind: 'choice' });
    draft.loops[0].phases.splice(1, 0, '躲');
    draft.loops[0].flows[0].to = '躲';
    draft.loops[0].flows.push({ id: 'escape', from: '躲', to: '撤' });
    draft.loops.push({
      id: 'inner',
      name: '避险',
      phases: ['躲', '撤'],
      flows: ['escape'],
      start: '躲',
      parent: 'outer'
    });
    await incoming(p, draft);
    const original = await download(p);
    assert.deepEqual(original.cycle.phases[0].systems, [base.systems[0].id]);
    assert.equal(original.exchange.pending.length, 1);
    const shared = p.locator('#cycle-area [data-phase]').nth(2);
    const bounds = await shared.boundingBox();
    await p.mouse.move(bounds.x + 20, bounds.y + 20);
    await p.mouse.down();
    await p.mouse.move(bounds.x + 65, bounds.y + 41, { steps: 8 });
    await p.mouse.up();
    const moved = await download(p);
    assert.notEqual(moved.cycle.phases[2].x, original.cycle.phases[2].x);
    await p.click('#cycle-tools [data-cmd=arrange]');
    await p.click('#btn-undo');
    assert.deepEqual((await download(p)).cycle, moved.cycle);
    await p.click('#btn-workspace');
    await p.selectOption('#exchange [name=scope]', 'loops');
    await p.locator('#exchange [name=ids]').first().check();
    const part = JSON.parse(await p.inputValue('#exchange textarea'));
    assert.equal(part.loops.length, 1);
    await p.click('#exchange [data-io=close]');
    const patch = {
      type: part.type,
      workspace: 'cycle',
      version: 1,
      mode: 'delta',
      source: part.source,
      scope: 'loops',
      phases: [
        { id: 'buy', name: '购买装备' },
        { id: 'deep', name: '深海探索' }
      ],
      flows: [
        { id: 'shop', from: part.phases[1].id, to: 'buy' },
        { id: 'reinvest', from: 'buy', to: 'deep', sign: '+' }
      ],
      loops: [
        {
          id: part.loops[0].id,
          phases: [...part.loops[0].phases, 'buy', 'deep'],
          flows: [...part.loops[0].flows, 'shop', 'reinvest']
        }
      ]
    };
    await incoming(p, patch);
    const changed = await download(p);
    assert.deepEqual(changed.cycle.phases.slice(0, 3), moved.cycle.phases);
    assert.equal(changed.cycle.phases.length, 5);
    assert.equal(changed.cycle.loops[1].phases[0], changed.cycle.phases[2].id);
    for (const k of ['items', 'instances', 'edges', 'systems', 'relationTypes', 'controls'])
      assert.deepEqual(changed[k], v11[k]);
    await incoming(p, patch, true);
    assert.deepEqual(await download(p), changed);
    const zipEvent = p.waitForEvent('download');
    await p.click('#btn-io-menu');
    await p.click('[data-action=archive-as]');
    const reopened = await load(await fs.readFile(await (await zipEvent).path()));
    assert.deepEqual(await download(reopened), changed);
    await incoming(reopened, { ...patch, phases: [{ id: 'deep', name: '继续探索' }], loops: [], flows: [] });
    assert.equal((await download(reopened)).cycle.phases.at(-1).name, '继续探索');
    await reopened.click('#btn-workspace');
    await reopened.click('#exchange [data-io=history]');
    await reopened.click('#exchange [data-io=restore-0]');
    await reopened.click('dialog[open] [value=restore]');
    assert.deepEqual((await download(reopened)).exchange, changed.exchange);
    console.log(
      'PASS workspace v1 shared phase, manual layout, scoped export, delta, repeated input and offline recovery'
    );
    const owner = base.items.find((i) => base.instances.filter((n) => n.capsuleId === i.id).length > 1);
    const data = structuredClone(v11),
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
    data.snapshots = [{ id: 'old', time: Date.now(), name: 'v' + base.version, data: base }];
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
    assert.deepEqual(updated.snapshots[0].data, v11);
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

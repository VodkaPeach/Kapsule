const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const { open, edit, saved, reload, download, upload, errors, pool, node } = require('./foundation.cjs');
const { dialog, view, capsule, key, action } = require('./mapping.cjs');

const group = (id) => '[data-library-group="' + id + '"]';
const shot = async (p, name) => {
  if (process.env.KAPSULE_ARTIFACTS)
    await p.screenshot({ path: process.env.KAPSULE_ARTIFACTS + '/' + name + '.png' });
};
const center = async (loc) => {
  const box = await loc.boundingBox();
  assert(box);
  return [box.x + box.width / 2, box.y + box.height / 2];
};
async function drag(p, loc, point, alt = false) {
  if (alt) await p.keyboard.down('Alt');
  await p.mouse.move(...(await center(loc)));
  await p.mouse.down();
  await p.mouse.move(...point, { steps: 10 });
  await p.mouse.up();
  if (alt) await p.keyboard.up('Alt');
}
async function add(p, groupId, name) {
  await p.click(group(groupId) + ' [data-add-in-group]');
  assert.equal(await p.evaluate(() => document.activeElement.id), 'cap-title');
  await edit(p, '#cap-title', name);
  return p.getAttribute('.pool-capsule.is-selected', 'data-item-id');
}
const graph = ({ items, instances, edges, systems, controls }) => ({
  items,
  instances,
  edges,
  systems,
  controls
});

async function library(p) {
  assert.equal(await p.isVisible('#closure-banner'), false);
  assert.equal(await p.locator('#btn-closure-dismiss, [data-pool-filter]').count(), 0);
  assert.equal(await p.locator('.pool-group').count(), 3);
  await p.click('#btn-new-capsule');
  assert.equal((await download(p)).items[0].groupId, null);
  await p.click('#btn-undo');
  await p.selectOption('#pool-group-filter', 'fixed-item');
  await p.click('#btn-new-capsule');
  assert.equal((await download(p)).items[0].groupId, 'fixed-item');
  await p.click('#btn-undo');
  await p.selectOption('#pool-group-filter', 'all');
  const attack = await add(p, 'fixed-action', '攻击');
  const dodge = await add(p, 'fixed-action', '闪避');
  assert.equal(await p.isVisible('#closure-banner'), false);
  await p.click(group('fixed-action') + ' [data-toggle-group]');
  assert.equal(await p.locator('.pool-capsule').count(), 0);
  await p.click(group('fixed-action') + ' [data-toggle-group]');
  await p.click(pool(attack));
  await p.click(pool(dodge), { modifiers: ['Shift'] });
  await p.dragAndDrop(pool(attack), group('fixed-item') + ' .pool-group-title');
  assert.equal(await p.locator(group('fixed-item') + ' .pool-capsule').count(), 2);
  await p.click('#btn-undo');
  await reload(p);
  assert.equal(await p.isVisible('#closure-banner'), false);
  await p.dblclick(pool(dodge));
  assert.equal(await p.locator(node(dodge)).count(), 1);
  await p.keyboard.press('Backspace');
  assert.equal(await p.locator(node(dodge)).count(), 0);
  assert(await p.isVisible(pool(dodge)));
  assert.equal(await p.isVisible('#closure-banner'), false);
  console.log('PASS empty canvas, groups, inline creation, collapse, multi-drag, double click and Backspace');
  return { attack, dodge };
}

async function place(p, { attack, dodge }) {
  const box = await p.locator('#canvas-viewport').boundingBox();
  const source = p.locator(pool(attack));
  const nodes = p.locator(node(attack));
  await drag(p, source, [box.x + 200, box.y + 200]);
  await drag(p, source, [box.x + 540, box.y + 200]);
  await nodes.first().click({ button: 'right' });
  await p.click('[data-ctx=instance]');
  assert.equal(await nodes.count(), 3);
  assert.equal(await p.locator('.pool-capsule').count(), 2);
  assert.equal(await source.locator('.pool-capsule-action').textContent(), '×3');
  await nodes.first().locator('.instance-count').hover();
  assert.equal(await p.locator('.is-peer').count(), 3);
  await source.click();
  assert.equal(await p.locator('.capsule-node.is-related').count(), 3);
  assert.equal(await p.locator('.capsule-node.is-selected').count(), 0);
  await p.keyboard.press('Delete');
  assert.equal(await nodes.count(), 3);
  await nodes.nth(1).click();
  await edit(p, '#cap-title', '普攻');
  assert.deepEqual(await nodes.locator('.node-title').allTextContents(), ['普攻', '普攻', '普攻']);
  await nodes.first().click();
  await p.click('#btn-add-attr');
  await edit(p, '.attr-key-input', '体力');
  await edit(p, '.attr-val-input', '5');
  assert.equal(await p.locator('.node-attr-chip').count(), 3);
  await p.click('[data-attr-pin]');
  assert(await p.isVisible('#btn-cap-return'));
  assert.equal(await p.locator('.node-attr-chip').count(), 0);
  await p.dragAndDrop(pool(attack), group('fixed-item') + ' .pool-group-title');
  assert((await nodes.locator('.node-group-pill').allTextContents()).every((t) => t.includes('道具')));
  await p.click('#btn-undo');
  await drag(p, p.locator(pool(dodge)), [box.x + 530, box.y + 430]);
  const state = await download(p);
  await drag(p, nodes.first(), await center(p.locator(group('fixed-item') + ' .pool-group-title')));
  assert.deepEqual((await download(p)).items, state.items);
  await p.click('#btn-undo');
  await reload(p);
  assert.deepEqual(graph(await download(p)), graph(state));
  console.log(
    'PASS repeated placement, context menu, highlight isolation, shared properties, regroup and reload'
  );
}

async function relations(p, { attack }) {
  const nodes = p.locator(node(attack));
  await p.keyboard.press('c');
  for (const i of [0, 0, 0, 1, 0, 1]) await nodes.nth(i).click();
  await p.keyboard.press('Escape');
  assert.equal(await p.locator('.edge-group').count(), 1);
  await nodes.first().click();
  await p.click('#btn-sel-define-system');
  assert(await p.isVisible('#closure-banner'));
  assert.match(await p.textContent('#closure-banner-title'), /1 条/);
  await shot(p, 'boundary');
  await p.click('#btn-closure-expand');
  assert.equal(await p.isVisible('#closure-banner'), false);
  await nodes.last().click();
  await p.click('#btn-sel-define-system');
  assert.equal((await download(p)).systems.length, 2);
  await p.press('#sys-name-input', 'Tab');
  await p.keyboard.press('c');
  await nodes.first().click();
  await nodes.last().click();
  await p.keyboard.press('Escape');
  assert.equal((await download(p)).edges.length, 1);
  await reload(p);
  assert.equal((await download(p)).systems.length, 2);
  console.log(
    'PASS self and duplicate rejection, same-origin edges, real warning, closure and independent systems'
  );
}

async function copy(p, { attack }) {
  const nodes = p.locator(node(attack));
  const original = await download(p);
  for (const method of ['duplicate', 'paste', 'alt']) {
    await nodes.first().click();
    await nodes.nth(1).click({ modifiers: ['Shift'] });
    assert.match(await p.textContent('#selection-bar-count'), /2 个实例，涉及 1 枚胶囊/);
    if (method === 'duplicate') await p.keyboard.press('Control+d');
    if (method === 'paste') {
      await p.keyboard.press('Control+c');
      await p.keyboard.press('Control+v');
    }
    if (method === 'alt') await drag(p, nodes.first(), [540, 550], true);
    const data = await download(p);
    assert.equal(data.items.length, 3);
    assert.equal(data.instances.length, 6);
    assert.deepEqual(
      data.instances.slice(-2).map((n) => n.capsuleId),
      [data.items[2].id, data.items[2].id]
    );
    assert.deepEqual(
      [data.edges[1].from, data.edges[1].to],
      data.instances.slice(-2).map((n) => n.id)
    );
    await p.click('#btn-undo');
    assert.deepEqual(graph(await download(p)), graph(original));
  }
  console.log(
    'PASS independent copy via Ctrl+D, clipboard and Alt-drag, preserving shared identity and internal edges'
  );
}

async function removal(p, { attack, dodge }) {
  const original = await download(p);
  const nodes = p.locator(node(attack));
  const zone = p.locator('#remove-zone');
  await nodes.first().click();
  await nodes.nth(1).click({ modifiers: ['Shift'] });
  await p.click(node(dodge), { modifiers: ['Shift'] });
  assert.match(await p.textContent('#selection-bar-count'), /3 个实例，涉及 2 枚胶囊/);
  for (const cancel of [true, false]) {
    await p.mouse.move(...(await center(nodes.first())));
    await p.mouse.down();
    await p.mouse.move(680, 480, { steps: 6 });
    await p.mouse.move(...(await center(zone)), { steps: 8 });
    assert(await zone.evaluate((el) => el.classList.contains('is-hot')));
    if (cancel) await p.keyboard.press('Escape');
    else await shot(p, 'remove');
    await p.mouse.up();
    assert(!(await zone.isVisible()));
    if (cancel) {
      assert.deepEqual(graph(await download(p)), graph(original));
      await nodes.first().click();
      await nodes.nth(1).click({ modifiers: ['Shift'] });
      await p.click(node(dodge), { modifiers: ['Shift'] });
    }
  }
  const reduced = await download(p);
  assert.equal(reduced.instances.length, 1);
  assert.equal(reduced.edges.length, 0);
  assert.equal(reduced.systems.length, 1);
  assert.deepEqual(reduced.items, original.items);
  assert.equal(await p.locator('.instance-count').count(), 0);
  await p.click('#btn-undo');
  assert.deepEqual(graph(await download(p)), graph(original));
  await nodes.first().click();
  let warning;
  p.once('dialog', (d) => {
    warning = d.message();
    return d.dismiss();
  });
  await p.click('#btn-cap-delete');
  assert.match(warning, /3 个实例、1 条关系/);
  assert.deepEqual(graph(await download(p)), graph(original));
  dialog(p);
  await p.click('#btn-cap-delete');
  const removed = await download(p);
  assert.equal(removed.instances.length, 1);
  assert.equal(removed.items.length, 1);
  assert.equal(removed.systems.length, 0);
  await p.click('#btn-undo');
  assert.deepEqual(graph(await download(p)), graph(original));
  console.log('PASS mixed selection, cancelled drag, remove zone, deletion preview, cancel and atomic undo');
}

async function locate(p, { attack }) {
  const locator = pool(attack) + ' .pool-capsule-action';
  for (const i of [1, 2, 3, 1]) {
    await p.click(locator);
    assert((await p.textContent('#toast')).includes(i + '/3'));
  }
  await view(p, 'keyboard');
  assert.equal(await p.locator(capsule(attack)).count(), 1);
  await p.dragAndDrop(capsule(attack), key('F'));
  await p.click(action('locate'));
  assert.match(await p.textContent('#toast'), /2\/3/);
  const original = await download(p);
  const target = group('fixed-item') + ' .pool-group-title';
  dialog(p, false);
  await p.dragAndDrop(pool(attack), target);
  assert.deepEqual(graph(await download(p)), graph(original));
  dialog(p);
  await p.dragAndDrop(pool(attack), target);
  assert.equal((await download(p)).controls.plans[0].bindings.length, 0);
  await p.click('#btn-undo');
  assert.deepEqual(graph(await download(p)), graph(original));
  const bad = structuredClone(original);
  bad.instances[0].capsuleId = 'missing';
  await upload(p, bad);
  await p.getByText(/工程未打开/).waitFor();
  assert.deepEqual(graph(await download(p)), graph(original));
  console.log('PASS cyclic locate, mapping identity, regroup impact, invalid instance rejection');
}

async function exportsAndArchive(p) {
  const expected = await download(p);
  const file = async (action) => {
    const result = p.waitForEvent('download');
    await p.click('#btn-io-menu');
    await p.click('[data-action=' + action + ']');
    return fs.readFile(await (await result).path());
  };
  const md = (await file('export-md')).toString();
  assert.match(md, /普攻（实例 1）.*普攻（实例 2）/);
  const svg = (await file('export-svg')).toString();
  assert.equal((svg.match(/普攻/g) || []).length, 3);
  const buffer = await file('archive-as');
  const clean = await open(p.context().browser());
  await clean.context().setOffline(true);
  await clean.setInputFiles('#archive-file', {
    name: 'instances.kapsule',
    mimeType: 'application/zip',
    buffer
  });
  await clean.getByText(/已打开工程文件/).waitFor();
  await reload(clean);
  assert.deepEqual(await download(clean), expected);
  await clean.context().close();
  console.log('PASS instance-aware Markdown, SVG and offline .kapsule round trip');
}

async function compatibility(p, { attack, dodge }) {
  const current = await download(p);
  const data = structuredClone(current);
  const plan = data.controls.plans[0];
  plan.requirements = { [attack]: { status: '必须映射', scenes: [], excluded: [] } };
  plan.frequency = { [attack]: 3 };
  plan.combos = [{ id: 'combo', name: '攻防', ids: [attack, dodge] }];
  data.groups.push({ id: 'plain', name: '机制', color: '#008877' });
  data.groups.push({ id: 'plain2', name: '规则', color: '#aa5522' });
  await upload(p, data);
  await p.getByText(/已打开工程文件/).waitFor();
  const original = await download(p);
  let warning;
  p.once('dialog', (d) => {
    warning = d.message();
    return d.accept();
  });
  await p.dragAndDrop(pool(attack), group('plain') + ' .pool-group-title');
  for (const part of ['映射目标', '操作组合', '攻防', '映射要求', '预期使用频率'])
    assert(warning.includes(part));
  const changed = await download(p);
  assert.deepEqual(changed.instances, original.instances);
  assert.deepEqual(changed.systems, original.systems);
  assert.deepEqual(changed.controls.plans[0].combos, []);
  await p.dragAndDrop(pool(attack), group('plain2') + ' .pool-group-title');
  assert.equal((await download(p)).items.find((i) => i.id === attack).groupId, 'plain2');
  await p.click('#btn-undo');
  await p.click('#btn-undo');
  assert.deepEqual(graph(await download(p)), graph(original));

  await p.click('#btn-io-menu');
  dialog(p);
  await p.click('[data-action=clear-board]');
  const cleared = await download(p);
  assert.deepEqual(cleared.controls, original.controls);
  assert.deepEqual(cleared.items, original.items);
  for (const field of ['instances', 'systems', 'edges']) assert.deepEqual(cleared[field], []);
  assert(!(await p.isVisible('#closure-banner')));
  await p.click('#btn-undo');
  assert.deepEqual(graph(await download(p)), graph(original));
  await p.setViewportSize({ width: 390, height: 830 });
  await p.click('#btn-toggle-pool');
  await shot(p, 'library-narrow');
  assert.equal(await p.evaluate(() => document.body.scrollWidth), 390);
  await p.setViewportSize({ width: 1400, height: 850 });
  console.log('PASS mapping configuration impact, ordinary groups, clear canvas, narrow library and undo');

  const legacy = structuredClone(original);
  delete legacy.instances;
  legacy.version = 3;
  legacy.items = legacy.items.map((item, i) => ({ ...item, placed: true, x: 250 * i, y: 150 }));
  legacy.items.push({ ...legacy.items[0], id: 'instance-1', placed: false });
  legacy.edges = [{ ...legacy.edges[0], from: attack, to: dodge }];
  legacy.systems = [{ ...legacy.systems[0], nodeIds: [attack, dodge] }];
  const { snapshots, ...snapshot } = legacy;
  legacy.snapshots = [{ id: 'old', name: '旧版本', data: structuredClone(snapshot) }];
  await upload(p, legacy);
  await p.getByText(/已打开工程文件/).waitFor();
  await reload(p);
  const upgraded = await download(p);
  for (const version of [upgraded, upgraded.snapshots[0].data]) {
    assert.equal(version.version, 10);
    assert.equal(version.items.length, 3);
    assert.equal(version.instances.length, 2);
    const owner = (id) => version.instances.find((n) => n.id === id).capsuleId;
    assert.deepEqual(version.systems[0].nodeIds.map(owner), [attack, dodge]);
    assert.equal(owner(version.edges[0].from), attack);
    assert.equal(owner(version.edges[0].to), dodge);
    assert.deepEqual(version.controls, original.controls);
  }
  console.log('PASS v3 migration with snapshots, colliding ID, relationships, membership and mappings');
}

(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    const p = await open(browser);
    const ids = await library(p);
    for (const test of [place, relations, copy, removal, locate, exportsAndArchive, compatibility])
      await test(p, ids);
    await saved(p);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

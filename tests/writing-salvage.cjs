'use strict';
const { assert, P, X, blank } = require('./support/level-model.cjs');
const { salvage } = require('../scripts/writing-sample.cjs');
const G = window.GW;
for (const project of [salvage(), require('../docs/samples/game-writing-salvage.json')]) {
  const p = P.normalize(project),
    w = p.writing,
    idx = G.index(w);
  assert(p.levelDesign.levels.length);
  assert.equal(idx.entries.get('gauge').refs.length, 2);
  for (const [raw, expected] of [
    [96, '正常'],
    [80, '正常'],
    [18, '偏低'],
    [17.952, '立即撤离'],
    [0, '耗尽']
  ]) {
    const result = G.renderCopy(p, idx.formal('gauge'), { values: { 余量: raw } });
    assert(result.text.includes(expected), result.text);
  }
  assert.equal(w.previewCases.length, 8);
  for (const test of w.previewCases)
    assert(G.evaluateCase(p, test, () => ({ notes: [], lines: 1 })).passed, test.name);
  const door = idx.formal('door');
  assert.equal(G.renderCopy(p, door).text, '长按 F 1 秒打开舱门');
  assert.equal(G.renderCopy(p, door, { scene: '' }).text, '按 E 打开舱门');
  assert.equal(G.renderCopy(p, door, { platform: 'gamepad', model: 'Xbox' }).text, '按 A 打开舱门');
  assert(idx.hasAI(idx.newest('term-trap')));
  for (const [id, topic] of [
    ['term-trap', 'terms'],
    ['story-trap', 'spoiler']
  ]) {
    assert(G.issues(p, idx.newest(id)).some((a) => a.topic === topic));
    assert(!idx.formal(id));
  }
  const checklist = G.productionImpact(p, 'radio');
  assert.equal(checklist.filter((a) => a.kind === 'translation').length, 2);
  assert.equal(checklist.filter((a) => a.kind === 'captions').length, 2);
  assert.equal(checklist.filter((a) => a.kind === 'voice').length, 1);
  assert(G.gap(p, idx.usages.get('unwritten')));
  assert(!G.assess(p, w.deliveryPlans[0]).ready);
  const transfer = G.exportFile(p);
  const missing = X.preview(blank(), transfer);
  assert(missing.rows.some((v) => v.kind === 'entries' && v.conflict && v.message.includes('胶囊')));
  assert(missing.result.writing.revisions.length < w.revisions.length);
  const incoming = X.preview({ ...p, writing: G.empty() }, transfer);
  assert.equal(incoming.result.writing.decisions.length, 0);
  assert.equal(incoming.result.writing.hearings.length, 0);
  assert.equal(incoming.result.writing.revisions.length, w.revisions.length);
  assert(!X.preview(incoming.result, transfer).changed);
  assert.equal(p.items.find((i) => i.id === idx.usages.get('air-meter').owner).title, '氧气瓶');
  console.log(
    'PASS salvage fixture',
    p.version,
    w.entries.length,
    'entries',
    w.usages.length,
    'positions',
    w.revisions.length,
    'revisions'
  );
}

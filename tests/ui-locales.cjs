'use strict';
const { assert, P, X, blank } = require('./support/level-model.cjs');
const U = window.UID;
function fixture() {
  const project = X.preview(blank(), require('../docs/ai/examples/full.ui.json')).result;
  const c = U.context(project, { game: '', input: 'touch' });
  const lang = U.create(c.design.uiLanguages, '阿拉伯语', { locale: 'ar', direction: 'rtl', mirror: true });
  const zh = U.create(c.design.uiLanguages, '简体中文', { locale: 'zh-CN' });
  const copy = U.create(c.design.uiCopyLinks, '仪表警告', {
    entryId: 'alarm',
    usageId: 'hud',
    revisionId: 'r2',
    shortVariant: 'short',
    fit: { order: ['wrap', 'shrink', 'short', 'strict'], min: 12, lines: 2 },
    variables: [{ key: 'pct', kind: 'literal', value: '12%' }]
  });
  const node = {
    ...U.nodes(c)[0],
    id: 'warn',
    type: '提示',
    copyId: copy.id,
    label: '氧气提醒',
    sample: '试排文字',
    w: 160,
    h: 32,
    x: 130,
    y: 100,
    font: 18
  };
  U.add(c, node);
  U.create(c.design.uiLanguages, 'English', { locale: 'en' });
  const v = U.create(c.design.uiPreviews, '长文案', {
    types: { languageId: zh.id, edition: 'candidate', growth: 50 }
  });
  const old = window.GW,
    original = project.writing;
  const entry = { id: 'alarm', title: '氧气告警' },
    usage = { id: 'hud', name: '低氧横幅', entryId: 'alarm' };
  const text = (id, text, lang, variant = 'default') => ({ id, text, entryId: 'alarm', lang, variant });
  const [formal, draft, short] = [
    text('r1', '供氧 {pct}', 'zh-CN'),
    text('r2', '氧气储量不足，请及时补充氧气，目前仅剩 {pct}', 'zh-CN'),
    text('r3', '补氧', 'zh-CN', 'short')
  ];
  const w = (project.writing = {
    language: 'zh-CN',
    entries: [entry],
    usages: [usage],
    revisions: [formal, draft, short]
  });
  w.revisions.push(text('en1', 'Oxygen {pct}', 'en'));
  const approved = new Set(['r1', 'en1']);
  const idx = () => ({
    entries: new Map(w.entries.map((e) => [e.id, e])),
    usages: new Map(w.usages.map((e) => [e.id, e])),
    revisions: new Map(w.revisions.map((e) => [e.id, e])),
    formal: (id, l, v) =>
      w.revisions.findLast((e) => e.entryId === id && e.lang === l && e.variant === v && approved.has(e.id)),
    newest: (id, l, v) => w.revisions.findLast((e) => e.entryId === id && e.lang === l && e.variant === v),
    confirmed: () => true
  });
  window.GW = { index: idx, gap: () => '' };
  return {
    c,
    project,
    copy,
    node,
    lang,
    zh,
    formal,
    draft,
    short,
    approved,
    v,
    restore() {
      window.GW = old;
      if (original) project.writing = original;
      else delete project.writing;
    }
  };
}
function run() {
  const { project, copy, node, lang, zh, draft, approved, v, restore } = fixture();
  const data = JSON.stringify(project.writing);
  const c = U.context(project),
    read = (types = {}) => U.compose(U.context(project, { types })).find((r) => r.n.id === node.id).a;
  const def = read();
  assert.equal(def.print.full, '供氧 12%');
  assert.equal(def.copy.status, '正式稿');
  assert.equal(read({ languageId: c.design.uiLanguages[2].id }).print.full, 'Oxygen 12%');
  const candidate = read({ edition: 'candidate' });
  assert(candidate.print.overflow);
  assert(candidate.print.value.includes('及时'));
  assert(!candidate.copy.approved);
  assert.equal(
    read({ edition: 'candidate', growth: 50 }).print.full.length,
    Math.ceil(candidate.print.full.length * 1.5)
  );
  const missing = read({ languageId: lang.id });
  assert.equal(missing.x, U.screen(c).w - def.x);
  assert(missing.copy.missing);
  assert.equal(missing.print.direction, 'rtl');
  assert.equal(missing.print.full, '供氧 12%');
  assert.equal(node.x, 130);
  assert.equal(node.sample, '试排文字');
  const ref = { entryId: 'alarm', usageId: 'hud', revisionId: 'r1', lang: 'zh-CN' };
  assert(!U.embeddedStatus(c, ref).stale);
  approved.add('r2');
  assert(U.embeddedStatus(c, ref).stale);
  assert.equal(read().copy.revision.id, draft.id);
  approved.add('r3');
  assert.equal(read().print.value, '补氧');
  assert.equal(JSON.stringify(project.writing), data);
  restore();
  assert.equal(read().print.full, '试排文字');
  assert(read().copy.missing);
  const out = P.normalize(project);
  const fresh = X.preview(blank(), X.exportData(out, 'ui'));
  assert.deepEqual(fresh.problems, []);
  const d = fresh.result.uiDesign;
  assert.equal(
    d.uiPreviews.find((o) => o.name === v.name).types.languageId,
    d.uiLanguages.find((o) => o.name === zh.name).id
  );
  assert.equal(d.uiCopyLinks[0].entryId, copy.entryId);
  assert.equal(U.nodes(U.context(fresh.result)).find((a) => a.id === 'warn').copyId, d.uiCopyLinks[0].id);
  const bad = structuredClone(out);
  bad.uiDesign.uiCopyLinks[0].fit.order = ['arbitrary'];
  assert.throws(() => P.normalize(bad), /文字适配/);
  console.log(
    'PASS linked formal/candidate/short text, fallback locale and mirror, data variables, stale embedded text, read-only authority and portable interface references'
  );
}
if (require.main === module) run();
module.exports = { fixture };

function writingIntegration() {
  const G = window.GW;
  const project = X.preview(blank(), require('../docs/ai/examples/full.ui.json')).result;
  project.writing = G.empty();
  const c = U.context(project);
  function save(mutate) {
    project.writing = G.change(project, mutate);
  }
  let entry, place, r1, r2;
  save((t) => {
    entry = t.entry({ title: '低氧告警', category: '状态警告' });
    place = t.usage({ name: '上方横幅', entryId: entry.id });
    r1 = t.revise(entry.id, '请补氧。');
  });
  const link = U.create(c.design.uiCopyLinks, '低氧警告', {
    entryId: entry.id,
    usageId: place.id,
    fit: { order: ['strict'] }
  });
  const read = () => U.resolveCopy(c, link);
  assert(!read().approved);
  const approve = (r) =>
    save((t) => t.review(r.id, 'approve', { by: '测试审校', seen: G.seen(project, r.id) }));
  approve(r1);
  assert.equal(read().gap, '使用位置待确认');
  save((t) => t.confirm(place.id, r1.id, { by: '测试审校', seen: G.seen(project, r1.id) }));
  assert(!read().gap);
  save((t) => {
    r2 = t.revise(entry.id, '氧气不足，请立即撤离。', { source: 'ai', baseId: r1.id, author: '测试助手' });
  });
  link.revisionId = r2.id;
  const before = JSON.stringify(project.writing);
  assert.equal(read().revision.id, r1.id);
  assert.equal(U.resolveCopy(c, link, { edition: 'candidate', locale: 'zh-CN' }).text, r2.text);
  assert.equal(before, JSON.stringify(project.writing));
  const embedded = { ...link, revisionId: r1.id, lang: 'zh-CN' };
  assert(!U.embeddedStatus(c, embedded).stale);
  approve(r2);
  assert(U.embeddedStatus(c, embedded).stale);
  assert.equal(read().revision.id, r2.id);
  assert(read().gap);
  console.log(
    'PASS writing authority, active formal version, pending candidate, separately confirmed usage and stale asset after a new approval'
  );
}
if (require.main === module && window.GW) writingIntegration();
module.exports.writingIntegration = writingIntegration;

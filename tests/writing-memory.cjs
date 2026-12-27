'use strict';
const { assert, P } = require('./support/level-model.cjs');
const { p, en, zh, entry, by, decide, v4 } = require('./writing-locales.cjs');
const G = window.GW,
  q = structuredClone(p),
  save = (fn) => (q.writing = G.change(q, fn));
const idx = () => G.index(q.writing);
let match, close, bottle, unusual, bad;
save((t) => {
  const make = (id, text) => {
    t.entry({ id, title: id });
    const r = t.revise(id, text);
    decide(t, r, []);
    return r;
  };
  match = make('matching', '立即撤离。');
  close = make('near', '请立即撤离！');
  bottle = make('tank', '获得氧气瓶。');
  G.standard(t, { id: 'tank-zh', kind: 'term', name: '氧气瓶', language: zh }, { by, reason: '设备用语' });
  G.standard(
    t,
    {
      id: 'tank-en',
      kind: 'term',
      name: 'Oxygen Tank',
      language: en,
      related: ['tank-zh'],
      aliases: ['O₂ Tank'],
      hard: true,
      banned: ['Gas Bottle']
    },
    { by, reason: '英文标准译法' }
  );
  bad = t.revise('tank', 'Obtained a Gas Bottle.', { lang: en, baseId: bottle.id });
  unusual = t.revise('tank', 'Obtained a Diving Tank.', { lang: en, baseId: bottle.id });
});
const exact = G.translationMemory(q, match, en);
assert.equal(exact[0].score, 1);
assert.equal(exact[0].revision.id, v4.id);
assert.equal(exact[0].positions[0].name, '潜水面罩');
assert.ok(!exact[0].example);
assert.ok(G.translationMemory(q, close, en).some((m) => m.score < 1 && m.score > 0.5));
assert.throws(() => save((t) => G.bilingual(t, bad.id, { by, note: '待审核不可入选' })), /批准/);
save((t) => G.bilingual(t, v4.id, { by, note: '警告要直接明确' }));
assert.equal(G.translationMemory(q, match, en)[0].example.note, '警告要直接明确');
save((t) => G.useMemory(t, match.id, v4.id, { by }));
assert.equal(idx().newest('matching', en).text, v4.text);
assert.equal(idx().status(idx().newest('matching', en)), 'pending');
assert(!idx().formal('matching', en));
assert.equal(idx().newest('matching', en).translationOf, match.id);
assert.ok(G.issues(q, bad).some((a) => a.level === 'block' && a.message.includes('Gas Bottle')));
assert.ok(G.issues(q, unusual).some((a) => a.message.includes('Oxygen Tank') && a.level === 'warn'));
const correct = { ...unusual, text: 'Obtained an O₂ Tank.' };
assert(!G.issues(q, correct).some((a) => a.topic === 'terms'));
P.normalize(q);
console.log(
  'PASS exact and near approved memories, selected pairs, changed context, language-specific term rules'
);
const request = { name: '翻译', type: 'translate', lang: en, revisions: [match.id] };
const pairs = G.readingList(q, [match], 'translate', en);
const reference = pairs.find((a) => a.value.part === 'pair');
assert(reference && !reference.selected);
assert(!G.prepare(q, 'owner', request).packet.references.length);
const packet = G.prepare(q, 'owner', { ...request, references: [reference.value] }).packet;
assert.equal(packet.references[0].target, v4.text);
assert(!JSON.stringify(packet).includes('警告要直接明确'));
assert.throws(() => G.prepare(q, 'owner', { ...request, lang: 'ja', references: [reference.value] }), /授权/);
console.log(
  'PASS selected bilingual example available only to the chosen translation task without private notes'
);

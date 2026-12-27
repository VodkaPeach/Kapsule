'use strict';
const { assert, X, P, blank } = require('./support/level-model.cjs');
const G = window.GW,
  { p, old, crew, leak, truth } = require('./writing-standards.cjs');
const opt = { owner: 'me', name: '无线电', type: 'rewrite', revisions: [old.id] };
const prepare = (request) => G.prepare(p, opt.owner, { ...opt, ...request });
const suggested = G.readingList(p, [old], 'rewrite');
assert(suggested.some((v) => v.name.includes('事故') && v.selected));
const { packet } = prepare({ references: suggested.filter((r) => r.selected).map((r) => r.value) });
assert.match(JSON.stringify(packet), /研究站曾发生事故/);
assert.match(JSON.stringify(packet), /长期独自打捞/);
assert.doesNotMatch(JSON.stringify(packet), /私密笔记|事故由主管|打开舱门|结局|普通船员|主管打开/);
const secret = G.readingList(p, [crew], 'inspect').find((r) => r.restricted);
assert(secret && !secret.selected);
assert.throws(() => prepare({ references: [secret.value] }), /授权|审校/);
assert.throws(() => prepare({ type: 'inspect', references: [secret.value] }), /授权/);
const check = prepare({
  type: 'inspect',
  revisions: [crew.id],
  references: [secret.value],
  allowSecrets: true,
  topics: ['spoiler']
});
assert.match(JSON.stringify(check.packet), /事故由主管/);
assert.doesNotMatch(JSON.stringify(check.packet), /私密笔记/);
assert.deepEqual(check.grant.rights[0].fields, ['feedback']);
assert.ok(check.packet.rules.some((r) => r.includes('剧情泄露')));
const draft = structuredClone(check.packet.reply);
draft.texts = [{ id: 'cheat', entryId: 'crew', text: '事故由主管引发' }];
draft.materials = [
  {
    id: 'standards/accident',
    kind: 'standards',
    entryId: '',
    value: { id: 'accident', name: '无事故', kind: 'world' }
  }
];
const authorized = X.preview(p, draft, { targetProject: 'me', grant: check.grant });
assert(!authorized.changed);
assert.equal(authorized.result.writing.standardOffers.length, 0);
assert(G.ruleNotes(p, leak).some((v) => v.topic === 'spoiler'));
console.log(
  'PASS unshared truth, no private notes, explicit read-only spoiler inspection, no grant escalation'
);
const full = G.exportFile(p);
assert.ok(full.materials.some((a) => a.kind === 'standards'));
assert.doesNotMatch(JSON.stringify(full), /私密笔记|事故由主管手动打开舱门引发/);
const selected = G.exportFile(p, { scope: 'selection', ids: ['old'] });
assert(!selected.materials.some((a) => a.kind === 'standards'));
assert(selected.materials.every((a) => a.entryId === 'old'));
const copy = X.preview(blank(), full);
assert.equal(copy.result.writing.standards.length, 0);
assert.equal(copy.result.writing.standardOffers.length, p.writing.standards.length);
assert.equal(copy.result.writing.waivers.length, 0);
assert.equal(X.preview(copy.result, full).changed, false);
const offer = copy.result.writing.standardOffers.find((x) => x.value.id === 'term');
assert.throws(() => G.change(copy.result, (t) => G.adopt(t, offer.id, { by: '', reason: '' })), /署名/);
const next = G.change(copy.result, (t) => G.adopt(t, offer.id, { by: '罗', reason: '接受规范建议' }));
assert.equal(next.standards.length, 1);
P.normalize({ ...copy.result, writing: next });
assert.equal(X.preview({ ...copy.result, writing: next }, full).changed, false);
const delta = G.deltaFile({ ...p, snapshots: [{ id: 'start', data: blank() }] }, { snapshot: 'start' });
assert(delta.materials.some((v) => v.kind === 'standards'));
assert.throws(
  () =>
    X.preview(p, {
      ...selected,
      materials: [
        { id: 'standards/term', kind: 'standards', entryId: 'old', value: { ...truth, id: 'term' } }
      ]
    }),
  /规范|越界/
);
console.log(
  'PASS review-only inbound standards, scope and privacy guards, explicit adoption and repeat import'
);

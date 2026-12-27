'use strict';
const { assert, P, X, blank } = require('./support/level-model.cjs');
const G = window.GW,
  p = blank(),
  save = (fn) => (p.writing = G.change(p, fn)),
  by = '文林';
let src, en, ja, arabic, actor, english, arabicCount, calendar;
const entryId = 'tank',
  lang = 'en-US';
const unit = (t, id, name, type, example) =>
  G.variable(t, { id, entryId, name, type, example, timing: 'runtime', field: id });
const form = (t, variableId, name, extra = {}) =>
  G.languageForm(t, { entryId, variableId, lang, alias: name, ...extra });
const approve = (t, r) =>
  t.review(r.id, 'approve', { by, note: '已核对', seen: G.seen(t.project, r.id, t.idx) });
save((t) => {
  G.locale(t, { id: lang, name: '英语' });
  G.locale(t, { id: 'ja', name: '日本語' });
  G.locale(t, { id: 'ar', name: 'العربية', size: 22, direction: 'rtl', font: 'Tahoma' });
  t.entry({ id: entryId, title: '物品入手' });
  unit(t, 'num', '数量', 'number', '2');
  form(t, 'num', 'count', { grammar: 'plural' });
  form(t, 'num', '個数', { lang: 'ja' });
  form(t, 'num', 'عدد', { lang: 'ar', grammar: 'plural' });
  src = t.revise(entryId, '获得氧气瓶 × {数量}');
  approve(t, src);
  en = t.revise(entryId, 'Obtained {count} {count|plural|one:oxygen tank|other:oxygen tanks}.', { lang });
  ja = t.revise(entryId, '酸素ボンベを{個数}本入手した。', { lang: 'ja' });
  arabic = t.revise(entryId, '{عدد} {عدد|plural|one:زجاجة|other:زجاجات}', { lang: 'ar' });
  approve(t, en);
  approve(t, ja);
});
const render = (r, values) => G.renderCopy(p, r, { values });
assert.equal(render(en, { num: 1 }).text, 'Obtained 1 oxygen tank.');
assert.equal(render(en, { num: 2 }).text, 'Obtained 2 oxygen tanks.');
assert.equal(render(ja, { num: 2 }).text, '酸素ボンベを2本入手した。');
assert.equal(render(src, { num: 2 }).text, '获得氧气瓶 × 2');
const problems = (r) =>
  G.issues(p, r)
    .filter((a) => a.level === 'block')
    .map((a) => a.message)
    .join(',');
assert.match(problems(arabic), /zero/);
assert.match(problems({ ...en, text: 'Obtained {count} tanks.' }), /语法分支/);
assert.match(problems({ ...en, text: 'Obtained tanks.' }), /数量|count/);
assert.match(problems({ ...en, text: 'Obtained {count|plural|one:tank|other:tanks}.' }), /数量|count/);
assert.match(problems({ ...en, text: '{count} {count|plural|one:tank|one:tank|other:tanks}' }), /重复/);
assert.throws(() => save((t) => form(t, 'num', 'count', { grammar: 'plural', id: 'new' })), /重复/);
save((t) => {
  unit(t, 'person', '角色', 'state', 'female');
  unit(t, 'polite', '语体', 'state', 'formal');
  unit(t, 'call', '称谓', 'state', 'captain');
  form(t, 'person', 'sex', { grammar: 'gender' });
  form(t, 'polite', 'tone', { grammar: 'polite' });
  form(t, 'call', 'role', { grammar: 'address', choices: ['captain', 'doctor', 'other'] });
  actor = t.revise(
    entryId,
    '{角色|gender|female:她|male:他|other:对方}{称谓|address|captain:船长|doctor:医生|other:客人}{语体|polite|formal:您好|other:好}'
  );
  english = t.revise(
    entryId,
    '{sex|gender|male:He|female:She|other:They} · {role|address|captain:Captain|doctor:Doctor|other:Guest} · {tone|polite|formal:Good morning|other:Hi}',
    { lang, translationOf: actor.id }
  );
  unit(t, 'time', '时间', 'time', '0');
  unit(t, 'price', '售价', 'number', '12.5');
  form(t, 'time', 'day', { format: 'date' });
  form(t, 'price', 'cost', { format: 'currency', currency: 'USD' });
  calendar = t.revise(entryId, '{day} · {cost}', { lang });
});
assert.equal(render(english, {}).text, 'She · Captain · Good morning');
assert.equal(render(english, { person: 'male', call: 'doctor', polite: 'casual' }).text, 'He · Doctor · Hi');
assert.match(render(calendar, {}).text, /1970.*\$12\.50/);
assert.equal(G.projectLayout(p, {}, 'ar').size, 22);
assert.equal(G.projectLayout(p, {}, 'ar').dir, 'rtl');
assert.equal(G.projectLayout(p, {}, 'ar').family, 'Tahoma');
const full = G.exportFile(p);
const received = X.preview(blank(), full);
assert.equal(received.result.writing.languageForms.length, p.writing.languageForms.length);
assert(!X.preview(received.result, full).changed);
P.normalize(p);
P.normalize(received.result);
console.log(
  'PASS stable variable IDs, required grammar, plural categories, gender, address, politeness, currency, calendar, CJK and RTL'
);

const removed = G.change(p, (t) => t.remove('variables', 'num'));
assert(!removed.languageForms.some((row) => row.variableId === 'num'));
P.normalize({ ...p, writing: removed });
assert.throws(
  () => save((t) => G.variable(t, { id: 'new', entryId, name: 'count', type: 'number' })),
  /变量标签/
);
assert.throws(() => save((t) => G.variable(t, { id: 'num', entryId, name: '数量', type: 'state' })), /数量/);
const forked = G.change(p, (t) => {
  const duplicate = t.entry({ id: 'new', title: '卡片' });
  for (const f of G.features) f.fork?.(t, entryId, duplicate.id);
});
assert.equal(forked.languageForms.filter((a) => a.entryId === 'new').length, p.writing.languageForms.length);
P.normalize({ ...p, writing: forked });

const approvedSource = G.index(p.writing).formal(entryId);
const without = G.change(p, (t) => {
  const next = t.revise(entryId, '已获得氧气瓶', { submit: true });
  approve(t, next);
});
const outdated = { ...p, writing: without };
assert.equal(G.translationState(outdated, en).kind, 'variables');
assert(G.issues(outdated, en).some((v) => v.level === 'block' && v.message.includes('变量')));
assert.equal(G.index(without).formal(entryId, lang), en);
const altered = G.change(p, (t) => {
  G.variable(t, { ...t.idx.variables.get('num'), required: true });
  const next = t.revise(entryId, '已获得氧气瓶', { submit: true });
  assert.throws(() => approve(t, next), /变量/);
});
assert.equal(G.index(altered).formal(entryId).id, approvedSource.id);
const ai = G.prepare(p, 'owner', { name: '取得提示', type: 'translate', lang, revisions: [src.id] });
const count = ai.packet.targets[0].variables.find((v) => v.name === '数量');
assert.deepEqual(count.branches, ['one', 'other']);
assert.equal(count.label, 'count');
console.log('PASS deleted variable holds, original retained and AI language-form instructions');

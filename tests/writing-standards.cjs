'use strict';
const { assert, X, P, blank } = require('./support/level-model.cjs');
const G = window.GW;
const by = '沈',
  p = blank(),
  save = (fn) => (p.writing = G.change(p, fn));
const idx = () => G.index(p.writing);
const rule = (t, raw) => G.standard(t, raw, { by, reason: '文案规范首版' });
const accept = (t, r) =>
  t.review(r.id, 'approve', {
    by,
    note: '核对剧情与语气',
    seen: G.seen(t.project, r.id, t.idx),
    positions: t.idx.positions(r.entryId).map((u) => u.id)
  });
const inspect = (r) => G.issues(p, r);
const tags = (r) => inspect(r).map((x) => x.topic);
let term, truth, old, crew, liar, leak, device, history, hard;
save((t) => {
  term = rule(t, {
    id: 'term',
    kind: 'term',
    name: '撤离',
    subject: '撤离方式',
    meaning: '携带打捞所得离开当前区域',
    aliases: ['返回基地'],
    avoid: ['逃脱', '撤退', '赶紧上去'],
    banned: ['传送回城'],
    hard: true
  });
  rule(t, {
    id: 'casual',
    kind: 'voice',
    name: '老潜水员',
    speaker: '老潜水员',
    subject: '撤离方式',
    identity: '长期独自打捞',
    phrases: ['赶紧上去'],
    avoid: ['兹通知']
  });
  truth = rule(t, {
    id: 'accident',
    kind: 'world',
    name: '七号站事故',
    meaning: '第七深海研究站于 2046 年关闭',
    secret: '事故由主管手动打开舱门引发',
    clues: ['手动打开舱门', '人为事故'],
    disclosure: [
      { stage: '第一章', public: '研究站曾发生事故。' },
      { stage: '结局', public: '主管打开了舱门。', reveal: true }
    ],
    knowledge: [
      { speaker: '普通船员', stage: '第一章', belief: '设备故障' },
      { speaker: '主管', stage: '第一章', knows: true, belief: '人为事故' }
    ],
    notes: '私密笔记 · 剧情底稿'
  });
  rule(t, { id: 'station', kind: 'term', name: '第七深海研究站', aliases: ['七号站'] });
  const make = (id, text, speaker = '普通船员', intent = 'honest', links = ['accident']) => {
    t.entry({ id, title: id, category: '角色与对话', speaker });
    t.usage({ id: 'u' + id, entryId: id, name: '无线电' + id });
    G.writingContext(t, { entryId: id, stage: '第一章', scene: '沉船', intent, links });
    return t.revise(id, text, { source: 'ai' });
  };
  old = make('old', '赶紧上去，别贪了！', '老潜水员');
  crew = make('crew', '应该是设备故障。');
  liar = make('liar', '只是一场设备故障。', '主管', 'lie');
  leak = make('leak', '听说是主管手动打开舱门引发的。');
  device = make('hud', '请赶紧上去。', '设备');
  hard = make('bad', '赶紧传送回城。', '老潜水员');
  history = make('history', '第七深海研究站工作日志。', '船长', 'honest', ['station']);
  accept(t, old);
  accept(t, crew);
  accept(t, liar);
  accept(t, history);
  accept(t, device);
});
assert(!tags(old).includes('terms'));
assert(tags(device).includes('terms'));
assert(!tags(crew).includes('spoiler') && !tags(crew).includes('knowledge'));
assert(!tags(liar).includes('knowledge'));
assert(tags(leak).includes('spoiler') && tags(leak).includes('knowledge'));
const flag = inspect(leak).find((a) => a.topic === 'spoiler');
assert.equal(leak.text.slice(flag.start, flag.end), '手动打开舱门');
assert.equal(flag.ruleId, truth.id);
assert.ok(flag.suggestion && flag.basis && flag.confidence && flag.level === 'warn');
assert.ok(inspect(hard).some((a) => a.level === 'block'));
assert.throws(() => save((t) => accept(t, hard)), /禁用/);
assert.throws(() => save((t) => G.waive(t, term.id, 'bad', { by, note: '' })), /原因/);
save((t) => G.waive(t, term.id, 'bad', { by, note: '这是故意展示的错误说法' }));
save((t) => accept(t, hard));
assert.equal(G.gap(p, idx().usages.get('ubad')), '');
const approved = idx().approvals.get(G.track(history));
assert.ok(approved.standards.some((a) => a.id === 'station' && a.number === 1));
const stamp = G.seen(p, hard.id);
save((t) => rule(t, { ...term, meaning: '仅限船上撤离' }));
assert.notEqual(stamp, G.seen(p, hard.id));
assert.match(G.gap(p, idx().usages.get('ubad')), /禁用/);
assert.equal(idx().formal('bad').id, hard.id);
console.log(
  'PASS contextual precedence, scoped hard exceptions, speaker knowledge, deception and exact spoiler span'
);
let a, b, c, example;
save((t) => {
  t.entry({ id: 'maybe', title: '场景名称' });
  a = t.revise('maybe', '第七深海研究站欢迎您。');
  accept(t, a);
  t.entry({ id: 'announce', title: '设备播报' });
  b = t.revise('announce', '恭喜你！成功获得了珍贵的深海资源！');
  c = t.revise('announce', '已回收深海样本。');
  accept(t, c);
  example = G.chooseExample(t, c.id, { name: '设备成功提示', original: b.id, reason: '应保持冷静', by });
});
assert.equal(example.after, '已回收深海样本。');
assert.equal(example.before, b.text);
assert.throws(
  () => save((t) => G.chooseExample(t, leak.id, { by, name: '未经通过', reason: '测试' })),
  /批准/
);
const before = idx().standards.get('station');
const proposed = { ...before, name: '海沟观测站', historic: ['第七深海研究站'] };
const list = G.impact(p, proposed);
assert(list.some((x) => x.revisionId === history.id && x.direct));
assert(list.some((x) => x.revisionId === a.id && !x.direct));
save((t) => rule(t, proposed));
assert.equal(G.impact(p, idx().standards.get('station')).length, 2);
save((t) => G.keepWording(t, 'station', history.id, { by, note: '这是更名前的船长日志' }));
assert.equal(G.impact(p, idx().standards.get('station')).length, 1);
save((t) => G.applyTerms(t, 'station', [a.id], { from: before.name, by }));
assert.equal(idx().formal('maybe').id, a.id);
assert.equal(idx().newest('maybe').text, '海沟观测站欢迎您。');
assert.equal(idx().status(idx().newest('maybe')), 'pending');
assert.equal(idx().formal('history').text, history.text);
assert.equal(approved.standards.find((v) => v.id === 'station').number, 1);
P.normalize(p);
console.log(
  'PASS rule history, old-name impact, keep reason, opt-in examples and pending-only terminology changes'
);
module.exports = { p, old, crew, leak, truth };

{
  const copy = structuredClone(p);
  const use = (w) => G.index(w).usages.get('ucrew');
  const stamp = use(copy.writing).stamp;
  copy.writing = G.change(copy, (t) => {
    t.entry({ id: 'crew', title: '无线电 · 船员' });
    G.writingContext(t, { entryId: 'crew' });
  });
  assert.equal(use(copy.writing).stamp, stamp);
  copy.writing = G.change(copy, (t) => G.writingContext(t, { entryId: 'crew', stage: '结局' }));
  assert.match(G.gap(copy, use(copy.writing)), /位置待确认/);
  assert.equal(G.index(copy.writing).formal('crew').id, crew.id);
  copy.writing = G.change(copy, (t) => t.confirm('ucrew', crew.id, { by, seen: G.seen(copy, crew.id) }));
  copy.writing = G.change(copy, (t) => t.entry({ id: 'crew', speaker: '主管' }));
  assert.match(G.gap(copy, use(copy.writing)), /位置待确认/);
  assert.equal(
    G.replaceWording('离开{旧站}，前往旧站', '旧站', '新站{按键}'),
    '离开{旧站}，前往新站{{按键}}'
  );
  assert.equal(G.replaceWording('{旧站}', '旧站', '新站'), '{旧站}');
  P.normalize(copy);
  console.log(
    'PASS context changes require positional review and literal substitutions preserve binding slots'
  );
}

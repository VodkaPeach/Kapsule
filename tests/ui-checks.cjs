'use strict';
const { assert, blank, P, X } = require('./support/level-model.cjs');
const { fixture } = require('./ui-locales.cjs');
const U = window.UID;
const { project, restore, c, node, lang, v } = fixture();
const similar = { ...node, id: 'plate', type: '矩形面板', label: '仪表底色' };
delete similar.copyId;
U.add(c, similar);
const plan = U.create(c.design.uiChecks, '告警检查', {
  which: 'all',
  situations: U.situations(c, {
    game: ['', ...c.design.gameScenes.slice(0, 1).map((r) => r.id)],
    device: ['', '4:3'],
    language: ['', lang.id],
    preview: ['', v.id]
  })
});
assert(plan.situations.length >= 8);
const base = plan.situations[0];
const review = (m) => U.checkSituation(project, m, 'all');
const report = review(base);
const match = (event) =>
  event.problems.find((p) => p.type === '遮挡' && [p.id, p.other].includes(similar.id));
const overlap = match(report);
assert.equal(overlap.severity, '警告');
assert.equal(overlap.result, '未通过');
U.create(c.design.uiWaivers, '有意衬底', { stamp: overlap.stamp });
assert.equal(match(review(base)).result, '已通过');
assert.equal(match(review({ ...base, languageId: lang.id })).result, '未通过');
similar.x -= 4;
assert.equal(match(review(base)).result, '未通过');
const missing = review({ ...base, languageId: 'lost' });
assert.equal(missing.result, '未验证');
assert.match(missing.problems[0].message, /语言/);
const ar = review({ ...base, languageId: lang.id });
assert(ar.problems.some((r) => r.type === '文案' && r.result === '未验证' && r.severity !== '未验证'));
const issue = U.createPage(c, '信息', 'panel');
const stacked = { ...base, pageId: issue.id };
issue.nodes.push({ ...similar, pageId: issue.id });
assert.notEqual(match(review(stacked)).stamp, match(review(base)).stamp);
restore();
const out = X.preview(blank(), X.exportData(P.normalize(project), 'ui'));
assert.deepEqual(out.problems, []);
const d = out.result.uiDesign;
assert.equal(d.uiChecks[0].situations.length, plan.situations.length);
assert(d.uiChecks[0].situations.some((r) => r.languageId === d.uiLanguages[0].id));
assert(d.uiChecks[0].situations.some((r) => r.previewId === d.uiPreviews[0].id));
assert.equal(
  U.checkSituation(out.result, d.uiChecks[0].situations[0]).problems.some((r) =>
    /引用已移除/.test(r.message)
  ),
  false
);
console.log(
  'PASS saved matrix combines scenes, devices, preview conditions and languages, scoped waiver invalidation, unverified missing input and remapped checks'
);

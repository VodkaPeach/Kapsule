'use strict';
const { assert, P, X, blank } = require('./support/level-model.cjs');
const { dive } = require('./ui-walk.cjs');
const U = window.UID;
function run() {
  const { c, state, action, other, alert, pack } = dive();
  const lesson = U.create(c.design.uiLessons, '补氧教学', {
    repeat: 'unfinished',
    interrupt: 'resume',
    steps: [
      {
        id: 'read',
        name: '氧气表',
        complete: 'read',
        text: '关注氧气余量',
        mask: true,
        arrow: true,
        target: { pageId: pack.id, nodeId: pack.nodes[0].id }
      },
      {
        id: 'use',
        name: '补氧',
        complete: 'action',
        capsuleId: action,
        only: true,
        independent: true,
        skip: true,
        text: '使用补氧物品'
      }
    ]
  });
  const w = U.startWalk(c, { startPageId: pack.id });
  const step = (type, extra = {}) => U.walkStep(c, w, { type, ...extra });
  const teach = (op) => step('lesson', { op, lessonId: lesson.id });
  teach('begin');
  assert.equal(U.lessonView(c, w).step.id, 'read');
  teach('seen');
  assert.equal(U.lessonView(c, w).step.id, 'use');
  assert.deepEqual(w.lesson.seen, ['read']);
  assert.equal(w.lesson.independent.length, 0);
  step('action', { capsuleId: other });
  assert.match(w.trace.at(-1).message, /教学/);
  step('action', { capsuleId: action });
  assert(!w.lesson.finished);
  step('event', { event: '紧急' });
  assert(w.lesson.suspended);
  step('action', { capsuleId: action });
  assert(!w.lesson.finished);
  step('event', { event: '安全' });
  assert(!w.lesson.suspended);
  teach('retry');
  teach('practice');
  step('action', { capsuleId: action });
  assert(w.lesson.finished);
  assert(w.lesson.independent.includes('use'));
  teach('begin');
  assert(w.lesson.finished);
  teach('restart');
  teach('seen');
  teach('skip');
  assert(!w.lesson.independent.length);
  assert.deepEqual(w.lesson.skipped, ['use']);
  const saved = U.saveWalk(c, w, '教学检查');
  const ctx = X.preview(blank(), X.exportData(P.normalize(state), 'ui'));
  assert.deepEqual(ctx.problems, []);
  const result = U.replayWalk(U.context(ctx.result), ctx.result.uiDesign.uiCases[0]);
  assert(result.pass);
  assert.equal(result.walk.lesson.skipped[0], 'use');
  assert.equal(
    ctx.result.uiDesign.uiLessons[0].steps[1].capsuleId,
    ctx.result.items.find((o) => o.title === state.items.find((t) => t.id === action).title).id
  );
  console.log(
    'PASS guided vs independent completion, restrictions, interruption, resume, retry, skipping, saved walk and new project identity'
  );
}
run();

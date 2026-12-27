'use strict';
const { assert } = require('./support/level-model.cjs');
const { setup } = require('./ui-motion.cjs');
const U = window.UID;
function run() {
  const { c, pack } = setup();
  const fx = (name, ...tracks) =>
    U.create(c.design.uiFeedback, name, {
      trigger: 'event',
      event: name,
      tracks: tracks.map((t, i) => ({
        id: 'lane' + i,
        name,
        channel: 'message',
        group: 'info',
        duration: 2,
        ...t
      }))
    });
  fx(
    '废金属',
    { text: '废金属', policy: 'merge', important: true },
    { channel: 'sound', cooldown: 1, policy: 'drop', important: true },
    { channel: 'haptic', cooldown: 2, wave: 'double', strength: 0.4 }
  );
  fx('稀有遗物', { text: '稀有遗物', policy: 'queue', priority: 2, ttl: 3, important: true });
  fx(
    '缺氧',
    { text: '氧气不足', policy: 'preempt', priority: 80, important: true },
    { channel: 'screen', effect: 'shade', strength: 0.6 },
    { channel: 'camera', effect: 'shake', strength: 0.2 }
  );
  fx('普通', { text: '普通', policy: 'queue', ttl: 1 });
  const w = U.startWalk(c),
    step = (type, more = {}) => U.walkStep(c, w, { type, ...more }),
    send = (event) => step('event', { event }),
    tick = (seconds) => step('tick', { seconds });
  const frame = () => U.feedbackFrame(U.walkContext(c, w));
  send('废金属');
  send('废金属');
  send('废金属');
  assert.equal(frame().messages.length, 1);
  assert.equal(frame().messages[0].count, 3);
  assert.equal(frame().haptic.length, 1);
  assert.equal(frame().sound[0].missing, true);
  assert(w.fx.journal.some((v) => v.note.includes('冷却')));
  assert(w.fx.journal.some((v) => v.note.includes('合并')));
  assert(w.fx.journal.some((v) => v.channel === 'sound' && v.note.includes('缺少音频')));
  assert(w.fx.journal.some((v) => v.channel === 'haptic' && v.note.includes('模拟')));
  send('稀有遗物');
  assert.equal(w.fx.jobs.filter((v) => v.queued).length, 1);
  send('缺氧');
  send('普通');
  assert.equal(frame().messages[0].text, '氧气不足');
  assert(w.fx.journal.some((v) => v.note.includes('抢占')));
  tick(1.2);
  assert(w.fx.journal.some((v) => v.note.includes('失效')));
  assert.equal(frame().screen[0].effect, 'shade');
  assert.equal(frame().camera.length, 1);
  w.preview.access = {
    muted: true,
    noShake: true,
    noHaptic: true,
    noFlash: true,
    captions: true,
    contrast: true
  };
  assert(frame().sound[0].muted);
  assert.equal(frame().camera.length, 0);
  assert.equal(frame().haptic[0].strength, 0);
  tick(0.9);
  assert.equal(frame().messages[0].text, '稀有遗物');
  assert(w.fx.important.some((v) => v.name === '缺氧'));
  const one = fx('一', { channel: 'screen', effect: 'flash', interrupt: 'reverse', until: '取消' });
  send('一');
  assert(!frame().screen.some((t) => t.effect === 'flash'));
  w.preview.access = {};
  tick(0.7);
  assert(frame().screen.some((t) => t.effect === 'flash'));
  send('取消');
  const backward = frame().screen.find((t) => t.effect === 'flash');
  tick(0.4);
  assert(frame().screen.find((t) => t.effect === 'flash').progress < backward.progress);
  tick(0.4);
  assert.equal(frame().screen.length, 0);
  assert(U.feedbackIssues(c).some((v) => v.message.includes('声音')));
  const only = fx('颜色提示', {
    channel: 'motion',
    motionId: U.create(c.design.uiMotions, '色彩变化', { frames: U.preset('pulse').frames }).id,
    important: true
  });
  assert(
    U.feedbackIssues(c).some(
      (v) => v.feedbackId === only.id && v.severity === '警告' && v.message.includes('可见提示')
    )
  );
  const { P } = require('./support/level-model.cjs');
  const data = structuredClone(c.state);
  U.create(data.uiDesign.uiPreviews, '异常字体', { access: { fontScale: 0 } });
  assert.throws(() => P.normalize(data), /文字缩放/);
  const { X, blank } = require('./support/level-model.cjs');
  const imported = X.preview(blank(), require('../docs/ai/examples/feedback.ui.json'));
  assert.deepEqual(imported.problems, []);
  const design = imported.result.uiDesign;
  const t = design.uiFeedback[0].tracks[0];
  assert.equal(design.uiLessons[0].steps[0].target.sheetRef, t.targets[0].sheetRef);
  assert.equal(design.uiPlans.find((p) => p.name === '控制舱').id, t.targets[0].sheetRef);
  console.log(
    'PASS pickup merge, queue expiry, priority, independent audio/haptic cooldown, important history, reverse cancel, reduced stimulation and missing local audio'
  );
}
run();

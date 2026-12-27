'use strict';
const { assert, X, P, blank } = require('./support/level-model.cjs');
const { fixture } = require('./ui-pages.cjs');
const U = window.UID;
function dive() {
  const state = fixture(),
    c = U.context(state),
    d = c.design,
    pack = d.uiPages[0],
    flow = d.uiFlows[0];
  const page = (title, kind = 'panel', more = {}) => U.createPage(c, title, kind, more);
  const base = page('基地', 'page'),
    detail = page('详情'),
    confirm = page('丢弃', 'popup'),
    alert = page('缺氧', 'alert');
  const meter = pack.nodes[0],
    item = (p, id, x = 200, opt = {}) =>
      p.nodes.push({ ...meter, id, pageId: p.id, label: id, x, interaction: { focus: true, ...opt } });
  const action = state.items[0].id,
    other = state.items[1]?.id || 'other';
  item(pack, 'b', 200);
  item(pack, '遗物', 300);
  item(pack, '售出', 400);
  item(detail, '丢弃');
  item(confirm, '确定');
  item(confirm, '取消', 310, { cancel: true });
  item(base, '访问');
  alert.nodes.push({ ...meter, id: 'oxygen', pageId: alert.id, interaction: {} });
  for (const [i, p] of [null, base, detail, confirm, alert].entries()) U.attachPage(flow, p, 160 * i, 100);
  const route = (trigger, effect, from, target, extra = {}) =>
    U.create(d.uiRoutes, '规则 ' + d.uiRoutes.length, {
      flowId: flow.id,
      trigger,
      effect,
      ...(from ? { fromPageId: from.id } : {}),
      ...(target ? { targetPageId: target.id } : {}),
      ...extra
    });
  route('event', 'open', null, base, { event: '基地' });
  route('click', 'open', base, pack, { nodeId: '访问' });
  route('click', 'open', pack, detail, { nodeId: '遗物', originPageId: '' });
  route('click', 'tip', pack, null, { nodeId: '遗物', originPageId: base.id, text: '售出' });
  route('click', 'open', detail, confirm, { nodeId: '丢弃' });
  route('click', 'back', confirm, null, { nodeId: '取消' });
  route('click', 'request', confirm, null, { nodeId: '确定', request: '丢弃遗物' });
  route('result', 'close', confirm, null, { result: 'success', request: '丢弃遗物', closeCount: 2 });
  route('result', 'tip', confirm, null, { result: 'failure', request: '丢弃遗物', text: '不能丢弃' });
  route('event', 'open', null, alert, { anyPage: true, event: '紧急' });
  route('event', 'close', null, alert, { anyPage: true, event: '安全' });
  route('action', 'tip', null, null, { capsuleId: action, text: '已补氧' });
  route('action', 'tip', null, null, { capsuleId: other, text: '使用道具' });
  pack.allow = [{ capsuleId: action }];
  return { state, c, flow, pack, base, detail, confirm, alert, action, other, route };
}
function run() {
  const { state, c, pack, base, detail, confirm, alert, action, other, route } = dive();
  const original = structuredClone(state);
  const w = U.startWalk(c),
    fire = (type, extra = {}) => U.walkStep(c, w, { type, ...extra }),
    nav = (nav) => fire('nav', { nav }),
    event = (event) => fire('event', { event }),
    top = () => U.walkFrame(c, w);
  event('打开行囊');
  assert.equal(top().pageId, pack.id);
  assert.equal(top().focus, 'slot');
  fire('tick', { seconds: 4 });
  assert.equal(w.gameTime, 1);
  fire('action', { capsuleId: other });
  assert.match(w.trace.at(-1).message, /阻断/);
  fire('action', { capsuleId: action });
  assert.equal(w.notice, '已补氧');
  nav('right');
  nav('right');
  assert.equal(top().focus, '遗物');
  nav('confirm');
  assert.equal(top().pageId, detail.id);
  nav('confirm');
  assert.equal(top().focus, '取消');
  event('紧急');
  assert.equal(top().pageId, confirm.id);
  assert.equal(w.stack.at(-1).pageId, alert.id);
  fire('action', { capsuleId: action });
  assert.match(w.trace.at(-1).message, /阻断/);
  nav('back');
  assert.equal(top().pageId, detail.id);
  U.walkUndo(w);
  assert.equal(top().focus, '取消');
  assert.equal(w.stack.at(-1).pageId, alert.id);
  nav('left');
  nav('confirm');
  assert.equal(w.pending.request, '丢弃遗物');
  fire('result', { result: 'waiting' });
  assert(w.pending);
  fire('result', { result: 'failure' });
  assert.equal(w.notice, '不能丢弃');
  assert.equal(top().pageId, confirm.id);
  nav('confirm');
  fire('result', { result: 'success' });
  assert.equal(top().pageId, pack.id);
  assert.equal(top().focus, '遗物');
  fire('remove', { nodeId: '遗物', pageId: pack.id });
  assert.equal(top().focus, 'b');
  event('安全');
  nav('back');
  assert.equal(w.stack.length, 1);
  assert.deepEqual(state, original);
  const saved = U.saveWalk(c, w, '失败后重试');
  assert.equal(U.replayWalk(c, saved).pass, true);
  const otherProject = X.preview(blank(), X.exportData(P.normalize(state), 'ui'));
  assert.deepEqual(otherProject.problems, []);
  assert.equal(
    U.replayWalk(U.context(otherProject.result), otherProject.result.uiDesign.uiCases[0]).pass,
    true
  );
  const w2 = U.startWalk(c);
  const f = (cmd) => U.walkStep(c, w2, cmd);
  f({ type: 'event', event: '基地' });
  assert.equal(U.walkFrame(c, w2).pageId, base.id);
  f({ type: 'nav', nav: 'confirm' });
  f({ type: 'click', pageId: pack.id, nodeId: '遗物' });
  assert.equal(w2.notice, '售出');
  f({ type: 'nav', nav: 'back' });
  assert.equal(U.walkFrame(c, w2).pageId, base.id);
  confirm.group = 'dialog';
  detail.group = 'dialog';
  confirm.policy = 'queue';
  const w3 = U.startWalk(c, { startPageId: detail.id });
  U.walkStep(c, w3, { type: 'nav', nav: 'confirm' });
  assert.equal(w3.queue.length, 1);
  U.walkStep(c, w3, { type: 'nav', nav: 'back' });
  assert.equal(U.walkFrame(c, w3).pageId, confirm.id);
  assert.equal(w3.queue.length, 0);
  alert.passive = false;
  alert.policy = 'interrupt';
  alert.input = 'block';
  alert.time = 'pause';
  alert.group = 'dialog';
  U.walkStep(c, w3, { type: 'event', event: '紧急' });
  assert(w3.stack.some((r) => r.suspended));
  U.walkStep(c, w3, { type: 'tick', seconds: 1 });
  assert.equal(w3.gameTime, 0);
  U.walkStep(c, w3, { type: 'nav', nav: 'back' });
  assert.equal(U.walkFrame(c, w3).focus, '取消');
  route('timer', 'tip', confirm, null, { delay: 1, text: '倒计时结束' });
  U.walkStep(c, w3, { type: 'tick', seconds: 1 });
  assert.equal(w3.notice, '倒计时结束');
  assert(U.flowIssues(c).some((v) => v.pageId === alert.id && /焦点/.test(v.message)));
  console.log(
    'PASS underwater vs base, scoped actions, stacked nonblocking alarm, default cancel, simulation undo, fallback focus, result, replay across exchange, queues and interrupt'
  );
}
if (require.main === module) run();
module.exports = { dive };

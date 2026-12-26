const { suite, open, assert, reload } = require('./support/level.cjs');
const shot = async (p, name) => {
  if (!process.env.LD_SHOTS) return;
  await p.waitForTimeout(100);
  await p.screenshot({ path: process.env.LD_SHOTS + '/' + name + '.png' });
};
async function events(b) {
  const { page: p, cmd, sample, drag, state, point, click, ok, selected, done } = await open(b);
  await sample();
  const initial = await state(),
    d = initial.levelDesign,
    [pickup, alarm] = d.triggers;
  const design = async () => (await state()).levelDesign;
  const form = 'dialog[open]';
  const set = (key, v) => p.selectOption(form + ' [name="' + key + '"]', v);
  const fill = (key, v) => p.fill(form + ' [name="' + key + '"]', v);
  await p.selectOption('#level-tools [name=view]', 'events');
  const start = await point(pickup.node);
  await drag(start, [start[0] + 24, start[1] + 18]);
  const moved = await design();
  assert.notDeepEqual(moved.triggers[0].node, pickup.node);
  assert.deepEqual(moved.objects, d.objects);
  await cmd('eventJump', alarm.id, '#ld-right');
  assert.match(await p.innerText('#ld-right'), /延迟后续响应/);
  await shot(p, 'events-graph');
  await cmd('locate', d.passages[0].doorId, '#ld-right');
  assert.equal((await selected())[0].id, d.passages[0].doorId);
  await cmd('eventLines');
  assert(await p.evaluate(() => editor.ui.eventLines));
  await cmd('back');
  assert.equal(await p.inputValue('#level-tools [name=view]'), 'events');
  assert.equal(await p.evaluate(() => editor.ui.graphId), alarm.id);
  await cmd('trigger', alarm.id, '#ld-right');
  await set('condition.op', 'all');
  await set('condition.args.0.op', 'item');
  await set('condition.args.0.itemId', pickup.responses[0].itemId);
  await cmd('addCondition', 'condition.args', form);
  await set('condition.args.1.op', 'not');
  await set('condition.args.1.args.0.op', 'text');
  await fill('condition.args.1.args.0.text', '已切断警报电源');
  await cmd('addResponse', '', form);
  await set('responses.3.type', 'hide');
  await set('responses.3.target.kind', 'area');
  await set('responses.3.target.ref', d.passages[0].to);
  await set('responses.3.target.capsuleId', initial.items.find((a) => a.title === '巡游鱼').id);
  await cmd('earlier', 'responses.3', form);
  await shot(p, 'events-rule');
  await ok();
  const updated = (await design()).triggers[1];
  assert.equal(updated.condition.args[1].args[0].text, '已切断警报电源');
  assert.equal(updated.responses[2].target.ref, d.passages[0].to);
  assert.equal(updated.responses[3].target.ref, d.passages[0].doorId);
  assert.equal(updated.responses[0].value, true);
  await cmd('cloneTrigger', alarm.id, '#ld-right');
  await fill('name', '封舱演练');
  await set('event.type', 'timer');
  await ok();
  assert.equal((await design()).triggers.at(-1).event.seconds, 1);
  await p.click('#btn-undo');
  assert.equal((await design()).triggers.length, d.triggers.length);
  await p.click('#btn-redo');
  assert.equal((await design()).triggers.at(-1).name, '封舱演练');
  await p.selectOption('#level-tools [name=view]', 'plane');
  await cmd('fit', '', '#ld-status');
  await p.evaluate(() => editor.fit([]));
  await click([51, 18]);
  assert.equal((await selected())[0].id, pickup.event.objectId);
  await cmd('copyTrigger', pickup.id);
  await cmd('pasteTrigger', pickup.event.objectId);
  await fill('name', '收取备份');
  await ok();
  const copy = (await design()).triggers.at(-1);
  assert.equal(copy.event.objectId, pickup.event.objectId);
  assert.equal(copy.responses[1].target.ref, pickup.event.objectId);
  assert.deepEqual((await state()).items, initial.items);
  await reload(p);
  assert.equal((await design()).triggers.at(-1).name, '收取备份');
  console.log(
    'PASS shared event graph, independent node layout, jump, plane overlay, nested conditions, scoped targets, reorder, copy and save'
  );
  await done();
}
async function trips(b) {
  const { page: p, cmd, sample, state, point, ok, selected, click, done } = await open(b);
  await sample();
  const initial = await state(),
    d = initial.levelDesign;
  const form = 'dialog[open]';
  await cmd('walk');
  await cmd('openDock', 'trips');
  await cmd('clonePlayer', d.players[0].id);
  await p.fill(form + ' [name=name]', '回收队员');
  await p.selectOption(form + ' [name=shape]', 'capsule');
  await p.fill(form + ' [name=h]', '1.3');
  await p.fill(form + ' [name="resources.0.rate"]', '1.5');
  await cmd('addEntry', 'resources', form);
  await p.fill(form + ' [name="resources.1.key"]', '电池');
  await shot(p, 'events-player');
  await ok();
  const player = (await state()).levelDesign.players.at(-1);
  assert.equal(player.name, '回收队员');
  assert.equal(player.h, 1.3);
  assert.equal(player.resources[0].rate, 1.5);
  assert.equal(player.resources[1].key, '电池');
  await cmd('drawJourney');
  await click([12, 24]);
  await click([15, 24]);
  await cmd('finish', null, '#ld-options');
  await p.fill(form + ' [name=name]', '回收试走');
  await p.selectOption(form + ' [name=playerId]', player.id);
  await cmd('addStep', 'wait', form);
  await cmd('addStep', 'route', form);
  await p.selectOption(form + ' [name="steps.3.routeId"]', d.routes[1].id);
  await cmd('addStep', 'choice', form);
  await p.fill(form + ' [name="steps.4.options.0.label"]', '返回入口');
  await shot(p, 'events-plan');
  await ok();
  const design = (await state()).levelDesign,
    trip = design.journeys.at(-1);
  assert.equal(trip.steps.length, 5);
  assert.equal(trip.steps[3].routeId, d.routes[1].id);
  assert.equal(trip.steps[4].options[0].next, trip.steps[0].id);
  assert.equal(trip.playerId, player.id);
  await cmd('testJourney', trip.id);
  assert.equal(await p.inputValue('[name=walkPlayer]'), player.id);
  assert.equal(await p.inputValue('[name=walkJourney]'), trip.id);
  assert.equal(await p.evaluate(() => editor.ui.walk.w.model.name), '回收队员');
  await cmd('closeDock');
  assert.deepEqual((await state()).levelDesign, design);
  console.log(
    'PASS model editing, custom resource, hand-drawn journey, shared segment, branch, default player and run'
  );
  await done();
}
async function mobile(b) {
  const {
    page: p,
    cmd,
    sample,
    state,
    done
  } = await open(b, { hasTouch: true, viewport: { width: 390, height: 844 } });
  await sample();
  await p.evaluate(() => {
    document.documentElement.dataset.theme = 'dark';
    editor.render();
  });
  await p.selectOption('#level-tools [name=view]', 'events');
  await p.tap('#ld-touch [data-ld=trigger]');
  await p.selectOption('dialog[open] [name="event.type"]', 'custom');
  await p.fill('dialog[open] [name="event.key"]', '扳手');
  await p.selectOption('dialog[open] [name="responses.0.type"]', 'delay');
  await p.tap('dialog[open] [data-ld=addResponse]');
  await p.fill('dialog[open] [name="responses.1.key"]', '浮升');
  await shot(p, 'events-phone');
  assert(
    await p.evaluate(() =>
      [...document.querySelectorAll('dialog[open],dialog[open] .modal-body')].every(
        (a) => a.scrollWidth <= a.clientWidth + 2
      )
    )
  );
  await p.tap('dialog[open] button[type=submit]');
  assert.equal((await state()).levelDesign.triggers.at(-1).responses.at(-1).key, '浮升');
  console.log('PASS narrow touch rule creation and ordered responses');
  await done();
}
suite(async (b) => {
  await events(b);
  await trips(b);
  await mobile(b);
}).catch((err) => {
  console.error(err);
  process.exitCode = 1;
});

const { assert, suite, open, saved } = require('./support/behavior.cjs');
suite(async (browser) => {
  const { p, top, cmd, form, apply, done, behavior, reloadHere } = await open(browser);
  const lab = (key, id) => cmd(key, id, '.sb-lab');
  const launch = () => cmd('lab', null, '#sb-controls');
  const close = () => p.click('.sb-lab [data-ld=close]');
  const modal = '.map-dialog[open]';
  const scene = async () =>
    p.evaluate(() => {
      const l = sb.lab,
        { o, r } = l.active();
      return {
        at: l.sim.map.states.get(r?.at)?.name,
        name: l.draft.scene.name,
        actor: o?.name,
        time: l.sim.q.time,
        paused: !l.playing,
        stop: l.sim.q.stop?.reason,
        inputs: l.draft.signals.length,
        dirty: l.dirty,
        actors: l.draft.objects.length,
        player: l.sim.q.actors.find((a) => a.kind === 'player')?.x
      };
    });
  const select = (key, val) => p.selectOption('.sb-lab [name=' + key + ']', val);
  const step = async (n) => {
    await p.fill('.sb-lab [name=amount]', String(n));
    await p.press('.sb-lab [name=amount]', 'Tab');
    await lab('step');
  };
  await top('more');
  await cmd('labSample', null, '.sb-menu');
  await apply();
  const start = await behavior();
  await launch();
  await step(2);
  assert.equal((await scene()).at, '调查');
  assert.match(await p.innerText('.sb-lab-scene'), /6 ≤ 10/);
  await lab('timer');
  await form({ seconds: 1 });
  await step(1);
  assert.equal((await scene()).at, '返回');
  await lab('restart');
  await step(5);
  assert.equal((await scene()).at, '追踪');
  assert.match(await p.innerText('.sb-lab-log'), /取消.*剩余 1 秒/);
  await select('unit', 'transition');
  await lab('step');
  assert.equal((await scene()).at, '搜索');
  await lab('back');
  await lab('restart');
  await select('unit', 'time');
  await lab('send');
  await form({ payload: '强度 = 3' }, 'send');
  assert.equal((await scene()).at, '调查');
  const power = start.behaviorInputs.find((i) => i.name === '已供电');
  await lab('temp', 'value');
  await form({ inputId: power.id, value: 'false' }, 'send');
  assert.equal(
    await p.evaluate(() => sb.lab.active().r.values.get(sb.d.behaviorInputs.find((i) => i.name === '已供电').id)),
    false
  );
  assert.deepEqual(await behavior(), start);
  await lab('write');
  assert.match(await p.innerText(modal), /巡游鱼 01.*|初始状态/);
  await form();
  const written = await behavior();
  assert.equal(written.behaviorObjects[0].initialId, start.states.find((n) => n.name === '调查').id);
  assert.equal(written.behaviorObjects[0].values.find((a) => a.inputId === power.id).value, false);
  await close();
  await p.click('#btn-undo');
  assert.deepEqual(await behavior(), start);
  await p.click('#btn-redo');
  assert.deepEqual(await behavior(), written);
  await p.click('#btn-undo');
  console.log(
    'PASS scene launch, time and transition stepping, timer overrides, typed inputs and explicit write-back'
  );
  await launch();
  await select('scene', start.behaviorScenes[1].id);
  await step(6.1);
  assert.equal((await scene()).at, '搜索');
  assert.match(await p.innerText('.sb-lab-side'), /13, 9/);
  assert.equal(await p.locator('.sb-space-memory').count(), 1);
  const before = await scene();
  await p.focus('.sb-lab-scene');
  await p.keyboard.press('ArrowRight');
  assert((await scene()).player > before.player);
  const player = p.locator('.sb-map-unit.is-player .sb-pos');
  const b = await player.boundingBox();
  await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await p.mouse.down();
  await p.mouse.move(b.x + 100, b.y - 90, { steps: 4 });
  await p.mouse.up();
  assert((await scene()).player > before.player + 1);
  await lab('restart');
  assert.equal((await scene()).time, 0);
  await select('speed', '2');
  await lab('play');
  await p.waitForFunction(() => sb.lab.sim.q.time > 0);
  await lab('pause');
  assert((await scene()).paused);
  assert.deepEqual(await behavior(), start);
  await lab('tab', 'objects');
  await lab('addObject');
  await form({ kind: 'wall', name: '船尾隔板', x: 3, y: 4, w: 2, h: 1, blockSight: true });
  assert.equal((await scene()).actors, before.actors + 1);
  await lab('tab', 'inputs');
  await lab('send');
  await form({ kind: 'position', x: 4, y: 5, name: '临时位移', time: 1, count: 2, interval: 1 });
  assert.equal((await scene()).inputs, before.inputs + 1);
  await lab('batch');
  await form();
  await lab('copyScene');
  await form({ value: '残骸北侧' });
  const copied = await behavior();
  assert.equal(copied.behaviorScenes.length, 3);
  assert.equal(copied.behaviorScenes.at(-1).name, '残骸北侧');
  assert.equal(copied.behaviorObjects.at(-1).name, '船尾隔板');
  await close();
  await saved(p);
  await reloadHere();
  await launch();
  const restored = (await behavior()).behaviorScenes.at(-1);
  await select('scene', restored.id);
  assert.equal((await scene()).name, '残骸北侧');
  assert.equal((await scene()).time, 0);
  await lab('deleteScene');
  await form();
  await close();
  assert.deepEqual(await behavior(), start);
  console.log(
    'PASS real range overlays, keyboard and drag, pause, batch inputs, independent scene, reload and deletion'
  );
  await done();
  const phone = await open(browser, { viewport: { width: 390, height: 844 }, hasTouch: true });
  const tap = (key, v, root = '.sb-lab') => phone.locator(key, v, root).tap();
  await phone.sample();
  await tap('more', null, '#behavior-tools');
  await tap('lab', null, '.sb-menu');
  await tap('setup');
  await phone.form({ mode: 'space', name: '触屏走查', width: 24, seed: '355' });
  await tap('tab', 'objects');
  await tap('addObject');
  await phone.form({ kind: 'player', name: '试游者', x: 7, y: 8 });
  await tap('saveScene');
  await tap('step');
  const snap = await phone.behavior();
  assert.equal(snap.behaviorScenes[0].name, '触屏走查');
  assert.equal(snap.behaviorObjects.length, 2);
  assert.equal(await phone.p.evaluate(() => sb.lab.sim.q.time), 1);
  assert(
    await phone.p.evaluate(() =>
      [
        ...document.querySelectorAll('.sb-lab,.sb-lab-body,.sb-lab .ld-content,.sb-lab-controls,.sb-lab-side')
      ].every((el) => el.scrollWidth <= el.clientWidth + 1)
    )
  );
  await phone.done();
  console.log('PASS touch-sized independent scene authoring, temporary player, save and live stepping');
});

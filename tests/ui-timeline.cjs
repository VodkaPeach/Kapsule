'use strict';
const assert = require('node:assert/strict');
const { chromium, webkit } = require('playwright');
const { open, errors, reload } = require('./foundation.cjs');
const { enter, layer, state } = require('./ui-editor.cjs');
const { example, cmd, key, submit, D } = require('./ui-system.cjs');
const fx = '#ui-views [data-id=feedback]';
const clock = '#ui-fx-time';
const bench = (p, k) => cmd(p, k, '#ui-workbench');
const pick = (p, title) => p.click('[data-ui=pickTrack][title="' + title + '"]');
const track = async (p, k) => (await state(p)).uiDesign.uiFeedback[0].tracks.find((t) => t.channel === k);
async function move(p, sel, dx) {
  const r = await p.locator(sel).boundingBox();
  const x = r.x + r.width / 2,
    y = r.y + r.height / 2;
  await p.mouse.move(x, y);
  await p.mouse.down();
  await p.mouse.move(x + dx, y, { steps: 5 });
  await p.mouse.up();
}
async function edit(p) {
  await example(p);
  // WebKit's simulated offline mode also rejects FileReader on file:// fixtures.
  if (process.env.LD_WEBKIT) await p.route(/^https?:/, (route) => route.abort());
  else await p.context().setOffline(true);
  await p.click(fx);
  await cmd(p, 'editMotion');
  await p.fill(key('f-0-y'), '-32');
  await submit(p);
  assert.equal((await state(p)).uiDesign.uiMotions[0].frames[0].values.y, -32);
  await cmd(p, 'copyMotion');
  await p.fill(key('name'), '浮现');
  await submit(p);
  let d = (await state(p)).uiDesign;
  assert.equal(d.uiMotions.length, 2);
  assert.equal(d.uiMotions[1].id, (await track(p, 'motion')).motionId);
  const clip = '.ui-track[data-channel=screen] [data-clip]';
  await move(p, clip, 40);
  assert((await track(p, 'screen')).delay > 0.25);
  await move(p, clip + ' [data-tail]', -65);
  assert((await track(p, 'screen')).duration < 2.5);
  await p.click('#ui-workbench [data-ui=fxFrame][data-id="1"]');
  assert.equal(await p.innerText(clock), '0.02 s');
  await bench(p, 'fxPlay');
  await p.waitForFunction(() => Number.parseFloat(document.querySelector('#ui-fx-time').textContent) > 0.6);
  await bench(p, 'fxPlay');
  const time = await p.innerText(clock);
  await p.waitForTimeout(110);
  assert.equal(await p.innerText(clock), time);
  await cmd(p, 'access', '#ui-actions');
  for (const k of ['captions', 'direction', 'muted', 'noHaptic', 'noShake']) await p.check(key(k));
  await p.selectOption(key('vision'), 'mono');
  await submit(p);
  await p.locator('#ui-time-range').evaluate((e) => {
    e.value = '0.7';
    e.dispatchEvent(new Event('input', { bubbles: true }));
    e.dispatchEvent(new Event('change', { bubbles: true }));
  });
  assert.match(await p.textContent('#ui-board [data-feedback]'), /四周 · 氧气不足/);
  assert.equal(await p.locator('#ui-board #fx-vision').count(), 1);
  await pick(p, '短促双振');
  await cmd(p, 'vibrate');
  await p.locator('#ui-right').getByText('已关闭振动').waitFor();
  await cmd(p, 'access', '#ui-actions');
  await submit(p, 'reset');
  await p.evaluate(() => {
    window.motors = [];
    Object.defineProperty(navigator, 'getGamepads', {
      value: () => [
        {
          connected: true,
          vibrationActuator: {
            playEffect: (type, o) => {
              window.motors.push(o.weakMagnitude);
              return Promise.resolve('complete');
            }
          }
        }
      ]
    });
  });
  assert.deepEqual(await p.evaluate(() => window.motors), []);
  await cmd(p, 'vibrate');
  await p
    .locator('#ui-right')
    .getByText(/已执行试振/)
    .waitFor();
  const wave = await p.evaluate(() => window.motors);
  assert(wave.length > 4 && Math.max(...wave) > 0.35 && Math.min(...wave) < 0.05);
  console.log(
    'PASS edit keyframes and shared presets, move and resize tracks, advance one frame, pause, simulated vision and sound alternatives, explicit mock haptics'
  );
  // Half a second of silent mono PCM. Exercise the decoder without relying on speakers.
  const buffer = Buffer.alloc(8044);
  buffer.write('RIFF');
  buffer.writeUInt32LE(buffer.length - 8, 4);
  buffer.write('WAVEfmt ', 8);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(1, 22);
  buffer.writeUInt32LE(8000, 24);
  buffer.writeUInt32LE(16000, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write('data', 36);
  buffer.writeUInt32LE(buffer.length - 44, 40);
  await pick(p, '低氧警报');
  const ready = p.waitForEvent('filechooser');
  await cmd(p, 'assetAdd', '#ui-left');
  await (await ready).setFiles({ name: '低氧.wav', mimeType: 'audio/wav', buffer });
  await p.waitForSelector(key('name'), { timeout: 3500 }).catch(async (err) => {
    throw Error(String(err) + ' ' + (await p.textContent('#toast')));
  });
  await submit(p);
  const asset = (await state(p)).uiDesign.uiAssets.at(-1);
  await cmd(p, 'editTrack');
  await p.selectOption(key('assetId'), asset.id);
  await p.fill(key('delay'), '0');
  await p.check(key('loopAudio'));
  await submit(p);
  assert.equal((await track(p, 'sound')).assetId, asset.id);
  await p.evaluate(() => {
    window.heard = [];
    const base = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () {
      window.heard.push(this);
      return base.call(this);
    };
  });
  await bench(p, 'fxReset');
  await bench(p, 'fxPlay');
  await p.waitForFunction(() => window.heard.some((a) => a.currentTime > 0 && a.readyState >= 2));
  await bench(p, 'fxPlay');
  assert(await p.evaluate(() => window.heard.every((a) => a.paused && a.loop && a.volume === 0.65)));
  await reload(p);
  await enter(p);
  await p.click(fx);
  assert.equal((await track(p, 'sound')).assetId, asset.id);
  console.log('PASS offline audio import, live media element playback and pause on timeline, local reload');
}
async function teach(p) {
  await example(p);
  await p.click(fx);
  await cmd(p, 'lessonSettings', '#ui-left');
  await cmd(p, 'lessonRun', D);
  const mask = p.locator('#ui-board [data-teaching]');
  await mask.waitFor();
  await p.click('#ui-workbench [data-id=seen]');
  await p.click('#ui-left [data-id=缺氧]');
  await mask.waitFor({ state: 'detached' });
  assert.match(await p.innerText('#ui-workbench'), /教学已暂停/);
  await p.click('#ui-left [data-id=已补氧]');
  await mask.waitFor();
  await p.click('#ui-workbench [data-id=practice]');
  await mask.waitFor({ state: 'detached' });
  const bar = await p.locator(layer('道具栏')).boundingBox();
  await p.mouse.click(bar.x + bar.width / 10, bar.y + bar.height / 2);
  await p.click('#ui-right [data-id=success]');
  assert.match(await p.innerText('#ui-right'), /教学已结束/);
  await bench(p, 'saveWalk');
  await p.fill(key('name'), '独立补氧');
  await submit(p);
  const d = (await state(p)).uiDesign;
  assert(d.uiCases[0].steps.some((x) => x.op === 'practice'));
  console.log(
    'PASS alert interrupts and resumes lesson, tap first real touch slot independently, external success and saved case'
  );
}
(async () => {
  const b = await (process.env.LD_WEBKIT ? webkit.launch() : chromium.launch({ channel: 'chrome' }));
  try {
    for (const fn of [edit, teach]) {
      const p = await open(b);
      p.setDefaultTimeout(5000);
      await fn(p);
    }
    assert.deepEqual(errors, []);
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

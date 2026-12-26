const { suite, open, assert, reload } = require('./support/level.cjs');
const shot = async (p, key) => {
  if (!process.env.LD_SHOTS) return;
  await p.waitForTimeout(130);
  await p.screenshot({ path: process.env.LD_SHOTS + '/' + key + '.png' });
};
const form = 'dialog[open] ';
const waitForChecks = (p) =>
  p.waitForFunction(() => editor.ui.report?.running === false, null, { timeout: 14000 });
const waitResults = (p) => p.waitForFunction(() => !!editor.ui.caseStatus, null, { timeout: 14000 });
async function paths(b) {
  const { page: p, cmd, done, sample, state, ok, click } = await open(b);
  await sample();
  const initial = (await state()).levelDesign;
  await cmd('checks', null, '#level-tools');
  await waitForChecks(p);
  await cmd('path', null, '#ld-bottom');
  const query = async (v) => {
    await p.selectOption('[name=queryKind]', v);
    await cmd('findPath');
    await p.waitForFunction(() => !editor.ui.queryPath.running);
    return p.evaluate(() => {
      const a = editor.ui.queryPath.result;
      return [a?.distance, a?.exposure, a?.reached.length, a?.points];
    });
  };
  const a = await query('distance'),
    low = await query('stealth');
  assert(low[1] < a[1]);
  const reach = await query('reach'),
    timed = await query('timed');
  assert(timed[2] < reach[2]);
  await shot(p, 'ld05-reachable');
  await cmd('pathSettings');
  await p.fill(form + '[name=time]', '2');
  await p.fill(form + '[name=step]', '.5');
  await cmd('addSetup', '', 'dialog[open]');
  await p.selectOption(form + '[name="setup.0.type"]', 'passage');
  await p.selectOption(form + '[name="setup.0.ref"]', initial.passages[0].id);
  await p.selectOption(form + '[name="setup.0.value"]', 'closed');
  await cmd('addEnemy', '', 'dialog[open]');
  await p.fill(form + '[name="enemies.0.x"]', '36');
  await shot(p, 'ld05-path-settings');
  await ok();
  await query('time');
  assert.match(await p.innerText('#ld-bottom'), /没有找到路线/);
  await cmd('pathSettings');
  await cmd('removeRow', 'setup.0', form);
  await ok();
  await cmd('pickEndpoint', 'end');
  await click([52, 18]);
  const info = await query('time');
  assert(info[0] > 0);
  assert(Math.abs(info[3].at(-1)[0] - 52) < 0.2);
  await shot(p, 'ld05-path');
  await cmd('savePath');
  await p.fill(form + '[name=value]', '另一条潜行路线');
  await ok();
  const current = (await state()).levelDesign;
  assert.equal(current.routes.at(-1).name, '另一条潜行路线');
  assert.deepEqual(current.routes.slice(0, -1), initial.routes);
  await p.click('#btn-undo');
  assert.deepEqual((await state()).levelDesign, initial);
  const dock = await p.evaluate(() => editor.ui.dock);
  if (!dock) await cmd('walk');
  await cmd('openDock', 'path', '#ld-bottom');
  await cmd('pathSettings');
  await p.fill(form + '[name=step]', '.19');
  await ok();
  await p.selectOption('[name=queryKind]', 'reach');
  await cmd('findPath');
  await cmd('cancelPath');
  assert(!(await p.evaluate(() => editor.ui.queryPath.result || editor.ui.queryPath.running)));
  await cmd('closeDock');
  assert.deepEqual((await state()).levelDesign, initial);
  await done();
  console.log(
    'PASS five assisted path queries, obstacles, override doors and enemy, cancel, board endpoint, save a separate polyline and undo'
  );
}
async function review(b) {
  const { page: p, sample, done, cmd, state, ok } = await open(b);
  await sample();
  const d = (await state()).levelDesign;
  await cmd('checks', null, '#level-tools');
  await waitForChecks(p);
  await cmd('issue', 0);
  await shot(p, 'ld05-checks');
  assert.equal(await p.evaluate(() => editor.ui.problem.code), 'case-failed');
  await cmd('reviewIssue', 0);
  await p.selectOption(form + '[name=decision]', 'ignore');
  await p.fill(form + '[name=reason]', '保留提前潜入方案');
  await ok();
  assert.equal((await state()).levelDesign.reviews[0].decision, 'ignore');
  await cmd('checkNow');
  await waitForChecks(p);
  assert(!(await p.locator('.ld-issue').count()));
  await p.selectOption('[name=issueState]', 'ignore');
  await cmd('reviewIssue', 0);
  await p.selectOption(form + '[name=decision]', 'confirm');
  await ok();
  await p.selectOption('[name=issueState]', 'confirm');
  await cmd('reviewIssue', 0);
  await p.selectOption(form + '[name=decision]', 'reset');
  await ok();
  assert.deepEqual((await state()).levelDesign.reviews, []);
  await p.selectOption('[name=issueState]', 'new');
  await p.selectOption('[name=issueCategory]', 'space');
  assert(!(await p.locator('.ld-issue').count()));
  await p.selectOption('[name=issueCategory]', 'journey');
  await cmd('checkOptions');
  await p.fill(form + '[name=seed]', '17');
  await ok();
  await waitForChecks(p);
  await cmd('levelTask', 'analysis');
  const text = () => p.locator('.ld-task-window textarea').inputValue();
  const data = async () => JSON.parse((await text()).split('本次任务数据').at(-1));
  const task = await data();
  assert.equal(task.levelId, d.levels[0].id);
  assert.equal(task.issues[0].code, 'case-failed');
  assert.equal(task.seed, '17');
  assert(!task.data.runs && !task.data.versions && !task.data.reviews);
  assert.deepEqual(task.allowed, []);
  assert(task.data.objects.length === 98);
  await p.selectOption(form + '[name=task]', 'repair');
  assert((await data()).allowed.includes('objects'));
  await shot(p, 'ld05-ai');
  await p.selectOption(form + '[name=task]', 'cases');
  assert.deepEqual((await data()).allowed, ['cases']);
  const dl = p.waitForEvent('download');
  await cmd('file', null, form);
  const downloaded = await dl;
  if (!process.env.LD_WEBKIT)
    assert.equal(require('node:fs').readFileSync(await downloaded.path(), 'utf8'), await text());
  await cmd('apply', null, form);
  assert(await p.locator('#io-input').isVisible());
  await p.click('[data-io=close]');
  await done();
  console.log(
    'PASS all-layer checks, jump, filter, ignore, confirm and reset, recheck seed, offline AI diagnosis, repair scope and case export'
  );
}
suite(async (b) => {
  await paths(b);
  await review(b);
}).catch((err) => {
  console.error(err);
  process.exitCode = 1;
});

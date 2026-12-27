const { assert, suite, open: level, ready, saved, reload, download, upload } = require('./level.cjs');
const observe = () => {
  // Mirror the level tests. Capture only in the browser context under test.
  let model;
  Object.defineProperty(window, 'SB', {
    get: () => model,
    set(value) {
      model = value;
      let modules;
      Object.defineProperty(value, 'modules', {
        get: () => modules,
        set(list) {
          modules = list;
          modules.push((e) => (window.sb = e));
        }
      });
    }
  });
};
async function open(browser, settings = {}) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, ...settings });
  await context.addInitScript(observe);
  const ld = await level(browser, settings, undefined, context),
    p = ld.page;
  const tab = () => require('../foundation.cjs').activate(p, 'behavior');
  await tab();
  const locator = (cmd, v, root = '#behavior-area') =>
    p
      .locator(root + ' [data-sb="' + cmd + '"]' + (v != null ? '[data-val="' + v + '"]' : '') + ':visible')
      .first();
  const cmd = (k, v, root) => locator(k, v, root).click();
  const top = (k, v) => cmd(k, v, '#behavior-tools');
  const dialog = 'dialog[open]';
  const input = (k, root = '#sb-right') => p.locator(root + ' [name="' + k + '"]:visible').first();
  const fill = async (k, v, root) => {
    const el = input(k, root);
    await el.fill(String(v));
    await el.press('Tab');
  };
  const form = async (values = {}, choice = 'ok') => {
    for (const [key, v] of Object.entries(values)) {
      const el = input(key, dialog);
      const type = await el.evaluate((t) => t.type);
      if (type === 'checkbox') await el.setChecked(v);
      else if (type === 'select-one') await el.selectOption(v);
      else await el.fill(String(v));
    }
    await p
      .locator(dialog + ' button[type=submit][value="' + choice + '"]')
      .last()
      .click();
  };
  const point = (xy) =>
    p.evaluate((pt) => {
      const box = sb.board.getBoundingClientRect(),
        [x, y] = sb.screen(pt);
      return [box.x + x, box.y + y];
    }, xy);
  const click = async (xy) => p.mouse.click(...(await point(xy)));
  const node = async (name, dx = 60, dy = 22) => {
    const obj = await p.evaluate((n) => sb.sc.states.find((a) => a.name === n), name);
    assert(obj, '状态不存在 · ' + name);
    return point([obj.x + dx, obj.y + dy]);
  };
  const pick = async (name) => p.mouse.click(...(await node(name)));
  const status = () =>
    p.evaluate(() => ({
      plan: sb.plan?.name,
      view: sb.ui.view,
      machine: sb.machine?.name,
      selected: sb.nodes.map((a) => a.name),
      lines: sb.edges.map((t) => t.id),
      pose: sb.pose(),
      live: sb.sc.stateMap.get(sb.ui.run?.at)?.name,
      time: sb.ui.run?.time,
      reason: sb.ui.run?.log.at(-1)?.reason,
      bottom: sb.ui.bottom
    }));
  const behavior = () => p.evaluate(() => K.projectView.get().behavior);
  const apply = async () => {
    await p.click('#exchange [data-io=apply]');
    await p.waitForSelector('#exchange', { state: 'hidden' });
  };
  const sample = async (mode = 'merge') => {
    if (await p.locator('#sb-empty [data-sb=sample]').isVisible()) await cmd('sample', null, '#sb-empty');
    else {
      await top('more');
      await cmd('sample', null, '.sb-menu');
    }
    if (mode !== 'merge') await p.selectOption('#exchange [name=mode]', mode);
    await apply();
  };
  const reloadHere = async () => {
    await reload(p);
    await tab();
  };
  return {
    ...ld,
    p,
    ld,
    cmd,
    top,
    form,
    locator,
    point,
    click,
    node,
    pick,
    input,
    fill,
    behavior,
    status,
    sample,
    apply,
    tab,
    reloadHere
  };
}
module.exports = { assert, suite, open, observe, ready, saved, reload, download, upload };

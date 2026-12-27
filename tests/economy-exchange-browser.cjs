'use strict';
const { chromium, webkit } = require('playwright'),
  assert = require('node:assert/strict');
const { open, errors, reload } = require('./foundation.cjs');
const apply = async (p) => {
  const button = p.locator('#exchange [data-io=apply]');
  if (await button.isDisabled()) throw Error((await p.innerText('#exchange')).slice(-620));
  await button.click();
  await p.waitForSelector('#exchange', { state: 'hidden' });
};
async function check(p) {
  await p.click('[data-area=economy]');
  const inputs = await p.evaluate(() => {
    const X = window.WorkspaceIO,
      E = window.EC,
      b = K.projectView.get(),
      s = X.commitData(b, X.preview(b, E.deliveryMinimal()));
    const d = s.economy;
    d.ecDefinitions.push({
      id: 'newPrice',
      name: '回收价',
      unit: '金币/件',
      formula: '[def:' + d.ecDefinitions[1].id + '] * [def:' + d.ecDefinitions[0].id + ']'
    });
    const group = (ids) =>
      X.exportData(s, 'economy', {
        source: 'receipt-scope',
        scope: 'selection',
        ids: ids.map((n) => E.token('ecDefinitions', d.ecDefinitions[n].id)),
        dependencies: 'picked'
      });
    return { lean: group([3, 2]), rest: group([1, 0]) };
  });
  const start = async (data) => {
    await p.evaluate((data) => window.WorkspaceIO.openData(data), data);
    await p.waitForSelector('#exchange [data-io=apply]');
  };
  const inspect = () =>
    p.evaluate(() => {
      const s = K.projectView.get(),
        E = window.EC;
      return {
        pending: s.exchange.economyPending?.length || 0,
        definitions: s.economy.ecDefinitions.map((r) => r.name),
        value: s.economy.ecDefinitions.some((r) => r.name === '回收价')
          ? E.context(E.scene(s)).resolve(
              'def:' + s.economy.ecDefinitions.find((r) => r.name === '回收价').id
            ).value
          : null
      };
    });
  await start(inputs.lean);
  assert.equal(await p.locator('[name=mode] option').count(), 1);
  assert.match(await p.innerText('#exchange'), /等待关联/);
  await apply(p);
  assert.deepEqual(await inspect(), { pending: 1, definitions: ['本次出售件数'], value: null });
  await reload(p);
  assert(await p.isVisible('#economy-area'));
  await start(inputs.rest);
  await apply(p);
  assert.equal((await inspect()).pending, 1);
  await p.click('#btn-workspace');
  await p.click('[data-io=history]');
  assert.match(await p.innerText('#exchange'), /数值推演 · 待解析/);
  await p.click('[data-io=resolve-0]');
  await apply(p);
  assert.equal((await inspect()).pending, 0);
  assert.equal((await inspect()).value, 9.35);
  await p.click('#btn-undo');
  assert.equal((await inspect()).pending, 1);
  await p.click('#btn-redo');
  assert.equal((await inspect()).value, 9.35);
  console.log(
    'PASS merge-only selection, unaffected rows, held formula, resolution after offline reload, undo and redo'
  );
  const q = await open(p.context().browser());
  await require('./economy-delivery-editor.cjs').sample(q);
  await q.evaluate(() => {
    const X = window.WorkspaceIO,
      s = K.projectView.get(),
      r = s.economy.ecPlans[0];
    const part = X.exportData(s, 'economy', { scope: 'ecPlans', ids: [r.id] });
    part.ecDefinitions.find((a) => a.name === '回收率').value = 84;
    X.openData(part);
  });
  await q.waitForSelector('[name=conflict-0]');
  assert.match(await q.textContent('#exchange'), /仅在所选数值方案覆盖/);
  await q.selectOption('[name=conflict-0]', 'override');
  await apply(q);
  const rates = () =>
    q.evaluate(() => {
      const s = K.projectView.get(),
        E = window.EC;
      return [undefined, ...s.economy.ecPlans.map((r) => r.id)].map(
        (id) =>
          E.context(E.scene(s, null, id)).resolve(
            'def:' + s.economy.ecDefinitions.find((r) => r.name === '回收率').id
          ).value
      );
    });
  assert.deepEqual(await rates(), [85, 84, 95]);
  await q.click('#btn-undo');
  assert.deepEqual(await rates(), [85, 75, 95]);
  console.log('PASS named plan import preserves shared value and second plan, undo');
  await q.evaluate(() => {
    const X = window.WorkspaceIO,
      s = K.projectView.get();
    for (let i = 0; i < 520; i++)
      s.economy.ecDefinitions.push({ id: 'note-' + i, name: '收购价 ' + i, value: i });
    X.openEconomy({ scope: 'all' });
  });
  await q.locator('[data-economic-lists]>summary').click();
  const group = q.locator('details[data-economic-list=ecDefinitions]');
  await group.locator('summary').click();
  await group.locator('[data-io=later]').waitFor();
  assert.match(await group.innerText(), /回收率/);
  assert(!/收购价 519/.test(await group.innerText()));
  await group.getByText('下一页', { exact: true }).click();
  assert.match(await group.innerText(), /收购价/);
  assert(!/回收率/.test(await group.innerText()));
  assert.equal(JSON.parse(await q.inputValue('#exchange textarea')).ecDefinitions.at(-1).name, '收购价 519');
  console.log('PASS paged manifest includes all names and preserves the complete file');
}
(async () => {
  const b = await (process.env.LD_WEBKIT ? webkit : chromium).launch(
    process.env.LD_WEBKIT ? {} : { channel: 'chrome' }
  );
  try {
    await check(await open(b));
    assert.deepEqual(errors, []);
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

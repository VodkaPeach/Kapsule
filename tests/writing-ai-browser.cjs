'use strict';
const {
  browserTest,
  assert,
  action,
  form,
  field,
  book,
  snapshot,
  fromJson,
  view,
  download
} = require('./support/writing-browser.cjs');
const fs = require('node:fs/promises');
browserTest(async (p) => {
  const click = (key, id, scope) => action(p, key, id, scope);
  await fromJson(p, require('../docs/ai/examples/full.writing.json'));
  const summary = await p.evaluate(() => {
    const project = K.projectView.get();
    const variant = {
      ...project,
      writing: GW.change(project, (t) => t.revise('oxygen', '低氧！', { id: 'short', variant: 'compact' }))
    };
    const { grant, packet } = GW.prepare(variant, 'device', {
      type: 'inspect',
      name: '检查长短版',
      revisions: ['oxygen-v1', 'short']
    });
    const data = {
      ...packet.reply,
      feedback: [
        { id: 'a', entryId: 'oxygen', message: '检查语气' },
        { id: 'b', entryId: 'oxygen', message: '请核实撤离路径' },
        { id: 'c', entryId: 'oxygen', variant: 'compact', message: '检查长度' },
        { id: 'd', entryId: 'oxygen', variant: 'other', message: '超出范围' }
      ]
    };
    const ctx = WorkspaceIO.preview(variant, data, { grant, targetProject: 'device' });
    return GW.taskSummary(data, ctx.opt, ctx);
  });
  assert.match(summary, /授权 2 项 · 本次可接收 2 项/);
  await click('ai-task');
  await field(p, 'type').selectOption('inspect');
  assert.equal(await field(p, 'name').inputValue(), '审校 · 低氧告警 V1');
  await field(p, 'scope').selectOption('chosen');
  assert.match(await field(p, 'name').inputValue(), /审校 · 选中条目/);
  await field(p, 'name').fill('核对面罩上的低氧提醒');
  await field(p, 'scope').selectOption('review');
  await field(p, 'type').selectOption('rewrite');
  await field(p, 'type').selectOption('inspect');
  assert.equal(await field(p, 'name').inputValue(), '核对面罩上的低氧提醒');
  await field(p, 'goal').fill('仅报告问题，不改写');
  await form(p, 'submit');
  const preview = JSON.parse(await field(p, 'packet').inputValue());
  assert.deepEqual(preview.fields, ['feedback']);
  const wait = p.waitForEvent('download');
  await form(p, 'submit');
  const data = JSON.parse(await fs.readFile(await (await wait).path(), 'utf8'));
  assert.deepEqual(data, preview);
  const reply = {
    ...data.reply,
    feedback: [
      {
        id: 'r',
        entryId: 'oxygen',
        message: '语气不清楚',
        quote: '尽快',
        basis: 'HUD 字数有限',
        suggestion: '改成「立即」'
      }
    ],
    texts: [{ id: 'intruder', entryId: 'oxygen', text: '不应回写正文' }]
  };
  await fromJson(p, reply, false);
  assert.match(await p.innerText('#exchange'), /超出本机任务/);
  assert.match(await p.innerText('#exchange'), /审校建议 · 低氧告警 · V1/);
  assert.match(await p.innerText('#exchange'), /HUD 字数有限/);
  assert.match(await p.innerText('#exchange'), /将接收 1 条审校建议。正文和审核记录保持不变/);
  await snapshot(p, 'ai');
  await p.setViewportSize({ width: 390, height: 844 });
  await snapshot(p, 'ai-compact');
  await p.locator('#exchange .gw-change:last-child').scrollIntoViewIfNeeded();
  await snapshot(p, 'ai-note-compact');
  assert(await p.locator('.gw-import').evaluate((el) => el.scrollWidth <= el.clientWidth + 1));
  await p.setViewportSize({ width: 1440, height: 900 });
  await p.click('#exchange [data-io=apply]');
  await p.locator('#exchange').waitFor({ state: 'hidden' });
  const result = await book(p);
  assert.equal(result.revisions.length, 1);
  assert.equal(result.batches.at(-1).feedback[0].message, '语气不清楚');
  await view(p, 'review');
  assert.match(await p.innerText('#writing-stage'), /语气不清楚/);
  await click('ai-history');
  p.once('dialog', (d) => d.accept());
  await form(p, 'revoke', data.taskId);
  await p.keyboard.press('Escape');
  await fromJson(p, reply, false);
  assert.match(await p.innerText('#exchange .io-report'), /本机/);
  await p.keyboard.press('Escape');
  const file = await download(p);
  assert.equal(JSON.stringify(file).includes('"rights"'), false);
  console.log('PASS AI task preview, download, report-only scope, revocation, local-only authorizations');
});

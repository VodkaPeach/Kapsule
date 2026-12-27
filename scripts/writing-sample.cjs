'use strict';
// Isolated acceptance project. The production application never seeds this book or its simulated decisions.
const { X, ship, P } = require('../tests/support/level-model.cjs');
const fs = require('node:fs'),
  path = require('node:path'),
  vm = require('node:vm');
const G = window.GW;
function salvage() {
  const code = ['mapping', 'rules', 'controller']
    .map((s) => fs.readFileSync(path.join(__dirname, '../assets/' + s + '.js'), 'utf8'))
    .join('\n');
  global.K = vm.runInNewContext(code + '\nK', { window });
  const mapping = structuredClone(require('../docs/ai/examples/full.mapping.json'));
  mapping.items[0].title = '交互';
  mapping.plans[0].name = '潜水操作';
  mapping.plans[0].scenes[0].name = '探索';
  const p = X.preview(
    X.preview(ship(), mapping).result,
    require('../docs/ai/examples/dynamic.writing.json')
  ).result;
  // The reusable project is independent of the source fixture IDs and its provisional import history.
  delete p.exchange;
  p.meta.title = '沉船打捞 · 文案验收样本（含模拟记录）';
  const plan = p.controls.plans[0],
    button = plan.bindings[0];
  button.changes.s = { ...button.base, keys: ['F'], trigger: '长按', duration: 1 };
  const capsule = (name) => p.items.find((v) => v.title === name).id;
  const by = '验收样本 · 模拟核对',
    note = '仅用于测试，无真实审批或接入效力';
  p.writing = G.change(p, (t) => {
    const approve = (r, where = t.idx.positions(r.entryId).map((u) => u.id)) =>
      t.review(r.id, 'approve', { by, note, positions: where, seen: G.seen(t.project, r.id, t.idx) });
    const rule = (raw) => G.standard(t, raw, { by, reason: note });
    const entry = (id, title, category, folder, refs = [], speaker = '') =>
      t.entry({ id, title, category, folder, speaker, refs: refs.map(capsule) });
    const position = (id, entryId, name, owner = '', media = '界面', variant = 'default') => {
      t.usage({ id, entryId, name, owner: owner ? capsule(owner) : '' });
      G.destination(t, id, { media, variant });
    };
    const write = (entryId, text, opts = {}) => {
      const r = t.revise(entryId, text, { author: by, ...opts });
      approve(r);
      return r;
    };
    G.locale(t, { id: 'en', name: '英语', media: ['界面', '字幕'] });
    G.locale(t, { id: 'ja', name: '日语', media: ['界面'] });
    rule({
      id: 'exit',
      kind: 'term',
      name: '撤离',
      subject: '离开沉船',
      meaning: '携带打捞物离开当前水域',
      avoid: ['逃脱', '撤退'],
      banned: ['传送回城'],
      hard: true
    });
    rule({
      id: 'station',
      kind: 'world',
      name: '第七深海研究站',
      meaning: '研究站于 2046 年关闭',
      secret: '主管手动打开舱门引发事故',
      clues: ['手动打开舱门', '人为事故'],
      disclosure: [
        { stage: '第一章', public: '研究站曾发生事故。' },
        { stage: '结局', public: '主管打开了舱门。', reveal: true }
      ],
      knowledge: [{ speaker: '接线员', stage: '第一章', belief: '设备故障' }]
    });
    rule({
      id: 'old-diver',
      kind: 'voice',
      name: '老潜水员',
      speaker: '老潜水员',
      identity: '熟悉沉船的老潜水员',
      phrases: ['气不够了'],
      avoid: ['兹通知']
    });
    t.entry({
      id: 'gauge',
      folder: '生存/氧气',
      refs: [capsule('氧气瓶'), capsule('潜水员')],
      purpose: '按原始氧气比例发出分级提醒'
    });
    t.usage({ id: 'air-meter', owner: capsule('氧气瓶'), condition: '下潜后实时显示' });
    for (let i = 0; i < 4; i++) {
      t.entry({ id: 'status-' + i, folder: '生存/氧气', category: '状态告警' });
      approve(t.idx.revisions.get('branch-' + i));
    }
    approve(t.idx.revisions.get('screen'));
    for (const [id, name, text] of [
      ['tap', '单击', '按 {按键} '],
      ['hold', '长按', '长按 {按键} {时长} 秒'],
      ['touch', '触摸', '点击{按键}'],
      ['touch-button', '触摸按钮', '交互按钮']
    ]) {
      entry(id, name, '操作提示', '交互/按键');
      write(id, text);
    }
    entry('door', '水密门交互', '操作提示', '交互', ['水密门', '交互']);
    position('at-door', 'door', '接近水密门', '水密门');
    G.variable(t, {
      entryId: 'door',
      name: '交互',
      type: 'action',
      plan: plan.id,
      scene: 's',
      action: capsule('交互'),
      platform: 'keyboard',
      touch: 'touch-button',
      templates: [
        { trigger: '单击', entryId: 'tap' },
        { trigger: '长按', entryId: 'hold' },
        { trigger: '点击', entryId: 'touch' }
      ]
    });
    write('door', '{交互}打开舱门');
    for (const [name, env, expected] of [
      ['通用键盘', { scene: '' }, '按 E 打开舱门'],
      ['探索键盘', {}, '长按 F 1 秒打开舱门'],
      ['手柄', { platform: 'gamepad', model: 'Xbox' }, '按 A 打开舱门']
    ])
      G.previewCase(t, { entryId: 'door', name, formal: true, env, expected, checkText: true });
    const objects = [
      ['pickup', '拾取提示', '操作提示', '交互', '拾取深海样本。', '遗物宝箱'],
      ['cutter', '切割器', '物品与技能', '物品', '切割器', '货箱'],
      ['sample', '深海样本', '物品与技能', '物品', '深海样本', '遗物宝箱'],
      ['mission', '带回样本', '任务', '任务', '在撤离前回收一份深海样本。', '撤离点'],
      ['station-fact', '研究站说明', '世界观与叙事', '档案', '第七深海研究站，2046 年停用。', '岩石'],
      ['log', '船长日志', '世界观与叙事', '档案/船长', '又听见三下敲击。舱门那边还有人吗？', '水密门'],
      ['letter', '未寄出的信', '世界观与叙事', '档案/船长', '等这次回来，我会把深海的蓝画给你看。', '货箱'],
      ['lesson1', '下潜前', '教学', '教学', '下潜前检查氧气瓶。', '潜水员'],
      ['lesson2', '潜入货舱', '教学', '教学', '靠近货箱，留意返程所需的氧气。', '货箱'],
      ['lesson3', '撤离', '教学', '教学', '到达撤离点，带回打捞物。', '撤离点']
    ];
    for (const [id, name, category, folder, text, owner] of objects) {
      entry(id, name, category, folder, [owner]);
      for (const use of id === 'sample' ? ['背包', '商店', '图鉴'] : [name])
        position(id + '-' + use, id, use, owner);
      write(id, text);
    }
    entry('radio', '通话中的返航指令', '字幕与配音', '对话/无线电', ['潜水员', '氧气瓶'], '老潜水员');
    position('radio-text', 'radio', '面罩字幕', '潜水员', '字幕');
    position('radio-voice', 'radio', '无线电发声', '潜水员', '配音');
    G.expression(t, { entryId: 'radio', key: 'short', name: '界面短版', media: '界面' });
    position('radio-hud', 'radio', '面罩短提示', '潜水员', '界面', 'short');
    const old = write('radio', '气不够了，立即返回补给站。');
    write('radio', '返回补给站。', { variant: 'short' });
    const en = write('radio', 'Low oxygen. Return to the supply station.', { lang: 'en' });
    write('radio', '酸素が不足しています。補給所に戻ってください。', { lang: 'ja' });
    const line = { entryId: 'radio', revisionId: old.id };
    G.voicePlan(t, {
      ...line,
      character: '老潜水员',
      actor: '示例演员',
      expected: 4600,
      direction: '压低声音，语速稍快'
    });
    const take = G.take(t, {
      ...line,
      source: 'human',
      fileName: 'example-radio.wav',
      duration: 4510,
      actor: '示例演员',
      note: '模拟外部引用，无实际录音'
    });
    G.hearing(t, take.id, 'adopt', {
      by,
      heard: true,
      via: 'external',
      note,
      seen: G.voiceSeen(t.project, take, t.idx)
    });
    for (const r of [old, en]) {
      const track = G.captionTrack(t, {
        entryId: r.entryId,
        revisionId: r.id,
        takeId: take.id,
        name: '面罩字幕 · ' + r.lang,
        cues: [{ id: 'opening', start: 0, end: 4510, speaker: '老潜水员', text: r.text }]
      });
      G.signCaptions(t, track.id, { by, note, seen: G.captionSeen(t.project, track, t.idx) });
    }
    write('radio', '气不够了，立即撤离。');
    entry('operator', '接线员回应', '角色与对话', '对话/无线电', [], '接线员');
    write('operator', '收到。保持通话。');
    G.manuscript(t, {
      name: '面罩无线电',
      mode: 'dialogue',
      parts: [
        { entryId: 'radio', direction: '稍急' },
        { entryId: 'operator', direction: '镇定' }
      ]
    });
    for (const [id, title, text] of [
      ['term-trap', '撤离方式', '请传送回城。'],
      ['story-trap', '第一章的事故传言', '听说是主管手动打开舱门引发的。']
    ]) {
      entry(id, title, '角色与对话', '待核对', [], '接线员');
      position(id + '-use', id, '无线电 · ' + title);
      G.writingContext(t, { entryId: id, stage: '第一章', scene: '沉船', links: ['station'] });
      t.revise(id, text, { source: 'ai', author: '演示回传' });
    }
    t.usage({
      id: 'unwritten',
      name: '临时的背包已满提示',
      condition: '尝试拾取且背包容量不足',
      owner: capsule('货箱')
    });
    G.savePlan(t, {
      name: '沉船演示 · 尚未接入',
      project: 'test-salvage',
      revision: 'sample-1',
      lang: 'zh-CN',
      requiredSources: ['script', 'scene', 'locale']
    });
  });
  return P.normalize(p);
}
if (require.main === module) process.stdout.write(JSON.stringify(salvage(), null, 2) + '\n');
module.exports = { salvage };

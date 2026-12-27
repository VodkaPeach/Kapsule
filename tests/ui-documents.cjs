'use strict';
const { assert } = require('./support/level-model.cjs');
const { sample } = require('./ui-delivery.cjs');
const U = window.UID,
  { c, opt, privatePng, source, bag, voice, png } = sample();
opt.notes = '临界值 < 6% | 检查\n</script><img src=x> ![图](https://invalid.invalid/remote)';
opt.name = ' =2+2';
voice.name = '@网络()';
bag.name = '不应污染原工程';
c.design.uiPages[0].name = '背包 | +2';
source.name = '  +外来函数()\n"氧气"';
opt.situations.push({ ...opt.situations[0], gameRef: c.design.gameScenes[0].id });
const pkg = U.delivery(c, opt);
assert.deepEqual(
  pkg.frames.map((f) => f.bindings.map((b) => b.id)),
  [[], ['use']]
);
const table = U.deliverySheet(pkg);
assert(table.every((r) => r.length === table[0].length));
assert.equal(table[0][0], '类别');
for (const group of [
  '画面',
  '图层',
  '显示数据',
  '素材',
  '游戏页面',
  '界面跳转',
  '反馈轨道',
  '待核对',
  '游戏接入',
  '界面走查用例'
])
  assert(
    table.some((r) => r[0] === group),
    group
  );
assert(table.some((r) => r.includes(voice.name)));
assert(table.some((r) => r.includes(source.name)));
assert(table.some((r) => r.join('').includes('spent-tank')));
assert(table.some((r) => r.join('').includes('请求确认')));
const csv = U.deliveryCSV(table);
assert(csv.startsWith('\ufeff"类别"'));
assert(csv.includes('"\'@网络()"'));
assert(csv.includes('"\'  +外来函数()\n""氧气"""'));
assert.equal(U.deliveryCSV([['-7', -7, '\t=1', ' @ab']]), '\ufeff"\'-7","-7","\'\t=1","\' @ab"');
const md = U.deliveryMarkdown(pkg);
for (const str of [
  '缺氧',
  '游戏接入',
  '核对',
  '随身氧气',
  '请求确认',
  '背包',
  '呼救',
  '上浮',
  '未验证',
  '操作映射',
  '指引',
  '阻断',
  '走查用例',
  '安全区'
])
  assert(md.includes(str), str);
for (const str of [md, csv]) {
  for (const never of [
    png,
    privatePng,
    'data:audio/',
    '作者私人信息',
    '私人读数',
    '只在本地',
    '其他工程信息',
    'base64,'
  ])
    assert(!str.includes(never), never);
}
assert(!md.includes('</script>') && !md.includes('<img') && !md.includes('![图]('));
assert(md.includes('\\|'));
const prose = U.deliverySections(pkg);
assert(prose.some((p) => p.rows.some((r) => r.join(' ').includes('relic'))));
assert(!JSON.stringify(prose).includes('[object Object]'));
console.log(
  'PASS scoped design specification, attributes, integrations, review findings and markup-safe Markdown, CSV guards, literal workbook values'
);

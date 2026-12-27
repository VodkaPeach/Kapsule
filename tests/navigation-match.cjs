'use strict';
const assert = require('node:assert/strict');
global.K = {};
require('../assets/navigation-pinyin.js');
require('../assets/navigation-match.js');
const { terms, document: build, match, compare } = K.search;
const point = (id, name, extra = {}, area = 'level') => build({
  id, name, area, kind: 'objects', path: '沉船 / 底层', label: '实例', row: { id, name, ...extra }
}, '关卡设计');
const a = point('a', '氧气瓶', {
  alias: '备用 Oxygen', tags: ['资源', '海底 道具'], summary: '可以补充',
  notes: '氧气耗尽后允许紧急上浮', attrs: [{ key: '耐压', value: '深水 99 级' }],
  formula: 'time * 3', capsuleId: 'unsearchable', snapshots: [{ name: '以前的设计' }]
});
const find = (q, full = false, item = a) => match(item, terms(q), full);
for (const q of ['氧气', '沉船 氧气', '＃资源', '#"海底 道具"', '"氧气瓶"', '“氧气瓶”', 'ＯＸｙＧＥＮ', '可以补充'])
  assert(find(q), q);
for (const q of ['#资源站', '#资', '"氧气"', '沉船 海鳗', '紧急上浮', '深水 99', 'time']) assert(!find(q), q);
for (const q of ['紧急上浮','深水 99', 'time * 3']) assert(find(q, true), q);
for (const q of ['unsearchable','以前的设计']) assert(!find(q, true), q);
const candidates = [
  point('n', '瓶子', { notes: '氧气' }), point('r', '潜水', { tags: ['氧气'] }),
  point('c', '补充氧气'), a, point('g','氧气',{},'graph'), point('o','氧气'), point('p','氧气')
];
const recent = new Map([['p', 2], ['g', 3]]);
const ranked = candidates.map((doc, index) => ({
  ...find('氧气', true, doc), target: doc.target, order: index, recent: recent.get(doc.target.id) || 0
})).sort(compare('level')).map(r => r.target.id);
assert.deepEqual(ranked, ['p','o','g','a','c','r','n']);
console.log('PASS 离线匹配、全半角、完整标签与名称、正文范围、路径与最近排序');


for (const q of ['yangqiping','YQP','chenchuan yqp','cc 氧气','ziyuan','yangqi']) assert(find(q),q);
assert(!find('"yangqiping"'));
assert(find('chongxin',false,point('c','重新检查')));
assert(find('chengzhang',false,point('z','成长曲线')));
assert(find('cxjc',false,point('x','重新检查')));
assert(find('yuanshi',false,point('s','原石')));
assert(find('lüse',false,point('l','绿色')));
assert(find('lvse',false,point('v','绿色')));
assert(find('yangqi',false,point('e','yangqi')).rank < find('yangqi').rank);
console.log('PASS 断网全拼、首字母、多音词和原文优先');


const snippet = find('紧急上浮',true);
assert.equal(snippet.excerpt,'备注 · 氧气耗尽后允许紧急上浮');
assert.equal(find('深水 99',true).excerpt,'耐压 · 深水 99 级');
assert.equal(find('time',true).excerpt,'公式 · time * 3');
assert.equal(find('oxygen',true,point('r','过滤器',{ notes:'Store +12 OXYGEN per dive' })).excerpt,'备注 · Store +12 OXYGEN per dive');
console.log('PASS 摘录保留原文大小写，按命中字段显示');

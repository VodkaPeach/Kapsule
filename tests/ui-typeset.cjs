'use strict';
const { assert, blank, P, X } = require('./support/level-model.cjs');
const U = window.UID;
const box = { w: 72, h: 22, font: 16 },
  fit = (text, options = {}, more = {}) => U.typeset(text, box, { ...options }, more);
{
  const over = '检测到氧气余量过低，请立即补氧';
  const result = fit(
    over,
    { order: ['wrap', 'shrink', 'short', 'strict'], min: 12, lines: 2 },
    { short: '缺氧', approved: false }
  );
  assert.equal(result.size, 12);
  assert(result.overflow);
  assert.equal(result.full, over);
  assert.equal(result.value, over);
  const fixed = fit(
    over,
    { order: ['wrap', 'shrink', 'short', 'strict'], min: 12, lines: 2 },
    { short: '缺氧', approved: true }
  );
  assert.equal(fixed.value, '缺氧');
  assert.equal(fixed.applied.at(-1), 'short');
  assert(!fixed.overflow);
  const wrap = fit('快速补氧', { order: ['wrap', 'grow'], maxH: 76, maxW: 72, lines: 3 });
  assert(!wrap.overflow);
  const more = fit('快速补氧氧气', { order: ['wrap', 'grow'], maxH: 76, maxW: 72, lines: 3 });
  assert(more.h > box.h && !more.overflow && more.lines.length === 2);
  const cut = fit('泄漏警报🚨 '.repeat(4), { order: ['ellipsis'] });
  assert(cut.truncated && cut.lines[0].at(-1).text.endsWith('…'));
  assert.equal(cut.full, '泄漏警报🚨 '.repeat(4));
  const scroll = fit(over, { order: ['scroll'] }, { elapsed: 2 });
  assert(scroll.scroll > 0 && scroll.full === over);
  const rich = U.typeset(
    '**氧气** {氧气值} {使用} {瓶子}',
    { w: 480, h: 40, font: 18 },
    { order: ['wrap'] },
    {
      tokens: {
        氧气值: { text: '7.5%' },
        使用: { text: 'E', kind: 'key' },
        瓶子: { text: '瓶', kind: 'icon', assetId: 'bottle' }
      }
    }
  );
  assert(rich.lines[0].some((t) => t.emphasis));
  assert(rich.lines[0].some((t) => t.kind === 'key'));
  assert(rich.lines[0].some((t) => t.kind === 'icon'));
  assert(rich.full.includes('7.5%'));
  assert.equal(fit('{空值}').unknown[0], '空值');
  assert.equal(Array.from(fit('四个汉字', {}, { growth: 50 }).full).length, 6);
  assert(fit('第一行\n第二行').overflow);
  assert.equal(fit('النجاة', { direction: 'rtl' }).direction, 'rtl');
}
console.log(
  'PASS ordered wrapping/growing/shrinking, approved short versions only, explicit overflow, scroll and full labels, variables, icons, buttons, emphasis and RTL'
);

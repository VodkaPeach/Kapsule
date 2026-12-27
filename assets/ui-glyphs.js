'use strict';
window.UID.readerModule(() => {
  const U = window.UID;
  // Check cmap only. A mapped code point does not guarantee correct shaping or line breaks.
  function glyphCoverage(data) {
    if (!/^data:font\/(ttf|otf);base64,/.test(data)) return;
    try {
      const buf = Uint8Array.from(atob(data.slice(data.indexOf(',') + 1)), (c) => c.charCodeAt(0));
      const view = new DataView(buf.buffer),
        u16 = (i) => view.getUint16(i),
        u32 = (i) => view.getUint32(i);
      let at;
      for (let i = 0; i < u16(4); i++)
        if (u32(12 + i * 16) === 0x636d6170) {
          at = u32(20 + i * 16);
          break;
        }
      if (!at) return;
      const checks = [];
      for (let i = 0; i < u16(at + 2); i++) {
        const row = at + 4 + i * 8,
          platform = u16(row),
          encoding = u16(row + 2);
        if (platform !== 0 && !(platform === 3 && [1, 10].includes(encoding))) continue;
        const pos = at + u32(row + 4),
          format = u16(pos);
        if (format === 12 || format === 13) {
          const n = u32(pos + 12),
            base = pos + 16;
          if (!n || base + n * 12 > buf.length) continue;
          checks.push((cp) => {
            let lo = 0,
              hi = n - 1;
            while (lo <= hi) {
              const mid = (lo + hi) >>> 1,
                r = base + mid * 12;
              if (cp < u32(r)) hi = mid - 1;
              else if (cp > u32(r + 4)) lo = mid + 1;
              else return u32(r + 8) + (format === 12 ? cp - u32(r) : 0) !== 0;
            }
            return false;
          });
        } else if (format === 4) {
          const n = u16(pos + 6) / 2,
            ends = pos + 14,
            starts = ends + n * 2 + 2,
            deltas = starts + n * 2,
            offsets = deltas + n * 2;
          if (!Number.isInteger(n) || !n || offsets + n * 2 > buf.length) continue;
          checks.push((cp) => {
            if (cp > 65535) return false;
            let lo = 0,
              hi = n;
            while (lo < hi) {
              const mid = (lo + hi) >>> 1;
              if (u16(ends + mid * 2) < cp) lo = mid + 1;
              else hi = mid;
            }
            if (lo === n) return false;
            const index = lo * 2,
              start = u16(starts + index);
            if (cp < start) return false;
            const offset = u16(offsets + index),
              delta = u16(deltas + index);
            const point = offsets + index + offset + 2 * (cp - start);
            if (offset && point + 2 > buf.length) return false;
            const glyph = offset ? u16(point) : cp;
            return !!glyph && ((glyph + delta) & 65535) !== 0;
          });
        }
      }
      if (checks.length) return (char) => checks.some((f) => f(char.codePointAt(0)));
    } catch {
      return;
    }
  }
  U.glyphCoverage = glyphCoverage;
});

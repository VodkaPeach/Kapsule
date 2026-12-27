'use strict';
(() => {
  const U = window.UID,
    { esc } = K;
  const cardW = 188,
    cardH = 100;
  function flowScene(c, flow = U.activeFlow(c), selected = '', interactive = false) {
    const points = flow?.nodes || [];
    const spot = new Map(points.map((n) => [n.pageId || '', n]));
    const links = U.routes(c).filter((r) => !r.disabled);
    const iw = Math.max(380, ...points.map((v) => v.x + cardW + 40));
    const ih = Math.max(240, ...points.map((v) => v.y + cardH + (v.y < 70 ? 74 : 45)));
    const dark = interactive && document.documentElement.dataset.theme === 'dark';
    const palette = dark
      ? ['#1c212b', '#e7edf6', '#99a7ba', '#353f4d', '#66aefa', '#233b55', '#394557']
      : ['#ffffff', '#1b2636', '#58677b', '#cdd8e4', '#1969cf', '#e7f2ff', '#9eafc5'];
    const [white, ink, muted, line, blue, accent, wire] = palette;
    const short = (v, len) =>
      Array.from(v || '').length <= len
        ? v
        : Array.from(v)
            .slice(0, len - 1)
            .join('') + '…';
    const text = (x, y, str, size = 13, color = ink, weight = 400, align = 'start') =>
      `<text x="${x}" y="${y}" font-size="${size}" font-weight="${weight}" text-anchor="${align}" fill="${color}">${esc(str)}</text>`;
    const pairs = new Map();
    for (const r of links) {
      const from = r.anyPage ? '' : r.fromPageId || '',
        to = r.targetPageId;
      if (!['open', 'replace'].includes(r.effect) || !spot.has(from) || !spot.has(to) || from === to)
        continue;
      const key = JSON.stringify([from, to, !!r.anyPage]);
      if (!pairs.has(key)) pairs.set(key, { from, to, rules: [] });
      pairs.get(key).rules.push(r);
    }
    const edges = [],
      labels = [];
    for (const { from, to, rules } of pairs.values()) {
      const a = spot.get(from),
        b = spot.get(to);
      if (rules[0].anyPage) {
        const x = b.x + cardW / 2,
          y = b.y < 70 ? b.y + cardH : b.y,
          side = b.y < 70 ? 1 : -1;
        const title = '任意页面 · ' + rules.length + ' 个入口';
        edges.push(
          `<path d="M${x} ${y + 46 * side}V${y}" stroke="${wire}" fill="none" stroke-width="1.8" stroke-dasharray="5 4" marker-end="url(#ui-arr-0)"/>`
        );
        labels.push(
          `<g ${interactive ? 'role="button" tabindex="0" data-ui="editRoute" data-id="' + esc(rules[0].id) + '"' : ''}><rect x="${x - 70}" y="${y + 50 * side - 14}" width="140" height="28" rx="14" stroke="${line}" fill="${white}"/>${text(x, y + 50 * side + 4, title, 12, muted, 500, 'middle')}</g>`
        );
        continue;
      }
      const left = b.x < a.x,
        top = b.y < a.y;
      const vertical = Math.abs(a.y - b.y) > 120 && Math.abs(a.x - b.x) < 200;
      const long = Math.abs(b.y - a.y) > 295;
      const ax = a.x + (vertical ? cardW / 2 : long ? cardW * 0.67 : left ? 0 : cardW),
        ay = a.y + (vertical || long ? (top ? 0 : cardH) : cardH / 2);
      const bx = b.x + (vertical ? cardW / 2 : long ? (left ? cardW : 0) : left ? cardW : 0),
        by = b.y + (vertical ? (top ? cardH : 0) : cardH / 2);
      const mx = long ? ax : (ax + bx) / 2,
        my = (ay + by) / 2;
      const d = vertical
        ? `M${ax} ${ay}C${ax} ${my} ${bx} ${my} ${bx} ${by}`
        : long
          ? `M${ax} ${ay}V${by}H${bx}`
          : `M${ax} ${ay}C${mx} ${ay} ${mx} ${by} ${bx} ${by}`;
      const active = interactive && (from === selected || to === selected);
      const r = rules[0];
      const descriptor =
        rules.length > 1 ? rules.length + ' 个入口' : r.anyPage ? '任意页面' : U.triggers[r.trigger];
      edges.push(
        `<path d="${d}" stroke="${active ? blue : wire}" fill="none" stroke-width="${active ? 2.6 : 1.75}" ${r.anyPage ? 'stroke-dasharray="5 4"' : ''} marker-end="url(#ui-arr-${+active})"/>`
      );
      const tx = long ? ax : mx,
        ty = long ? by - 54 : my;
      const bw = descriptor.length * 11 + 16;
      labels.push(
        `<g ${interactive ? 'role="button" tabindex="0" data-ui="editRoute" data-id="' + esc(r.id) + '"' : ''}><title>${esc(rules.map((v) => v.name).join('、'))}</title><rect x="${tx - bw / 2}" y="${ty - 12}" rx="6" width="${bw}" height="24" fill="${white}" stroke="${line}"/>${text(tx, ty + 4, descriptor, 11.5, active ? blue : muted, 450, 'middle')}</g>`
      );
    }
    const cards = points.map((v) => {
      const id = v.pageId || '',
        p = U.pageOf(c, id),
        title = U.pageName(c, id),
        kind = p ? U.pageKinds[p.kind] : '场景 HUD';
      const out = links.filter((r) => !r.anyPage && (r.fromPageId || '') === id);
      const active = interactive && id === selected;
      const mark = active ? blue : muted;
      const start = (flow.startPageId || '') === id;
      const count = p
        ? p.nodes.length
        : U.nodes({ ...c, settings: { ...c.settings, walk: null, page: '' } }).filter((n) => !n.pageId)
            .length;
      return `<g transform="translate(${v.x} ${v.y})" ${interactive ? 'data-flow-page="' + esc(id) + '" tabindex="0" role="button" aria-label="' + esc(title) + '"' : ''}>
        <title>${esc(title + ' · ' + kind)}</title>
        <rect width="${cardW}" height="${cardH}" rx="12" fill="${white}" stroke="${active ? blue : line}" stroke-width="${active ? 2.4 : 1.5}"/>
        <circle cx="18" cy="21" r="4.5" fill="${p?.kind === 'alert' ? '#e0644e' : p?.kind === 'popup' ? '#cb8b26' : p?.passive ? '#71b291' : blue}"/>
        ${text(30, 25, kind, 12, mark)}
        ${start ? '<rect x="134" y="10" width="41" height="23" rx="11" fill="' + accent + '"/>' + text(154, 26, '起点', 12, blue, 550, 'middle') : ''}
        ${text(15, 55, short(title, 10), 16, active ? blue : ink, 600)}
        <path d="M15 66 H173" stroke="${line}"/>
        ${text(15, 87, count + ' 个图层', 12, muted)}
        ${text(171, 87, out.length + ' 条响应', 12, muted, 400, 'end')}
       </g>`;
    });
    const defs = [wire, blue]
      .map(
        (color, i) =>
          `<marker id="ui-arr-${i}" markerWidth="9" markerHeight="8" refX="8" refY="4" orient="auto" markerUnits="userSpaceOnUse"><path fill="${color}" d="M0 0L8 4 0 8Z"/></marker>`
      )
      .join('');
    const body = '<defs>' + defs + '</defs>' + edges.join('') + labels.join('') + cards.join('');
    return { w: iw, h: ih, body };
  }
  U.flowScene = flowScene;
})();

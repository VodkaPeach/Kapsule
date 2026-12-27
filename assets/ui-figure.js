'use strict';
window.UID.readerModule(() => {
  const U = window.UID,
    { esc, touch: T } = K;
  function sceneBody(c, rows, mapping, d, s, overlay = '') {
    function renderNode({ n, a, i }) {
      if (a.hidden || (!a.hud && s.input && s.input !== 'touch')) return '';
      // The editor keeps clipped children addressable for batch selection and alignment.
      if (
        a.hud &&
        a.clipBox &&
        (s.view !== 'canvas' || s.player) &&
        !U.visibleBounds(a, Math.max(a.font || 0, 8))
      )
        return '';
      const hit =
        !a.hud && s.hits && !s.player
          ? `<g transform="translate(${a.dx} ${a.dy})" fill="#1cf59522" stroke="#22db99" stroke-dasharray="6 3">${T.shape(a, true)}</g>`
          : '';
      const opacity = a.transparent ? (s.view === 'canvas' && !s.player ? 0.28 : 0) : a.dimmed ? 0.52 : 1;
      const ring = a.focused
        ? `<rect x="${-a.w / 2 - 2}" y="${-a.h / 2 - 2}" width="${a.w + 4}" height="${a.h + 4}" rx="${(a.radius || 0) + 2}" fill="#83f7ff18" stroke="#80f6ff" stroke-width="3"/>`
        : '';
      return U.clipSVG(
        a,
        'ui-clip-' + i,
        `<g data-ui-node="${esc(U.viewId(c, n))}" data-kind="${esc(n.type)}" data-w="${a.w}" transform="translate(${a.x} ${a.y}) rotate(${a.angle})"
        aria-label="${esc(a.label || mapping.item(a.capsuleId)?.title || a.type)}" ${a.locked ? 'class="ui-locked"' : ''} opacity="${opacity}" ${a.blurred ? 'filter="url(#ui-blur)"' : ''} ${a.focused ? 'data-focused="true"' : ''}>${U.masked(a, i, U.graphic(a, mapping, i, s.wire && !s.player))}${hit}${ring}</g>`
      );
    }

    const b = U.background(c, true);
    const liveImage = !s.omitBackdrop && (s.player || s.image === 'game') && b && !b.hidden;
    const pages = U.openPages(c);
    const picture =
      liveImage && !pages.some((p) => p.under === 'hide') ? U.backdrop(c, d, T.background(mapping, d)) : '';
    const shade = liveImage && picture ? `<rect width="100%" height="100%" fill="url(#shade)"/>` : '';
    const safe =
      s.safe && !s.player
        ? `<rect x="${d.left + 0.5}" y="${d.top + 0.5}" width="${d.w - d.left - d.right - 1}" height="${d.h - d.top - d.bottom - 1}" class="ui-safe"/>
        <path class="ui-axis" d="M${d.w / 2} 0v${d.h} M0 ${d.h / 2}h${d.w}"/>`
        : '';
    const cut = d.cut === '无' ? '' : T.guides({ settings: {} }, d);
    return (
      U.art.defs() +
      '<defs><filter id="ui-blur"><feGaussianBlur stdDeviation="4"/></filter></defs>' +
      U.accessibleScene(
        c,
        (pages.some((p) => p.under === 'blur') ? '<g filter="url(#ui-blur)">' + picture + '</g>' : picture) +
          (pages.some((p) => p.under === 'dim')
            ? '<rect width="100%" height="100%" fill="#0213218c"/>'
            : '') +
          shade +
          rows
            .map(
              (r) =>
                renderNode(r) +
                (r.a.copies || [])
                  .map((copy, i) => renderNode({ ...r, a: { ...r.a, ...copy }, i: r.i + '-' + i }))
                  .join('')
            )
            .join('') +
          U.visualFeedback(c, d, rows) +
          overlay
      ) +
      cut +
      safe
    );
  }
  // SVG fragment IDs live in the surrounding document, including inline side-by-side figures.
  function isolate(svg, prefix) {
    const safe = prefix.replace(/[^\w-]/g, '');
    return svg.replace(/<[^>]+>/g, (tag) =>
      tag.replace(/(\s(?:id="|href="#)|url\(#)([\w-]+)/g, (_, head, id) => head + safe + '-' + id)
    );
  }
  function figure(
    c,
    {
      rows,
      title = '',
      prefix = U.uid(),
      safe = false,
      hits = false,
      background = true,
      backdrop = true
    } = {}
  ) {
    const d = U.screen(c),
      state = c.state;
    const m = c.scheme
      ? U.mappingFor(c)
      : {
          settings: c.settings,
          state,
          controls: state.controls || {},
          item: (id) => U.find(state.items, id),
          rows: []
        };
    m.layout = c;
    c.mapping = m;
    const painted = rows || U.compose(c, d);
    const body = sceneBody(c, painted, m, d, {
      ...c.settings,
      safe,
      player: !safe && !hits,
      omitBackdrop: !backdrop,
      view: 'figure',
      image: 'game',
      hits,
      wire: false
    });
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${esc(title)}" width="${d.w}" height="${d.h}" viewBox="0 0 ${d.w} ${d.h}">${background ? '<rect width="100%" height="100%" fill="#0b2536"/>' : ''}${body}</svg>`;
    return { svg: isolate(svg, prefix), rows: painted, d, mapping: m };
  }
  Object.assign(U, { sceneBody, figure, isolate });
});

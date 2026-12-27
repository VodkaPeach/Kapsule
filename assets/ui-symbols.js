'use strict';
window.UID.readerModule(() => {
  const { esc } = K;
  const paths = {
    rhythm: 'M2 13h5l3-10 4 18 3-11 2 3h3',
    report: 'M3 3v18h18M7 16v-4m5 4V6m5 10V9',
    cases: 'M9 4h6v4H9zM7 6H5v15h14V6h-2M8 14l3 3 5-6',
    download: 'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
    close: 'M5 5l14 14M19 5 5 19',
    add: 'M5 12h14M12 5v14',
    minus: 'M5 12h14',
    arrow: 'M5 12h14m-6-6 6 6-6 6',
    back: 'M19 12H5m6-6-6 6 6 6',
    up: 'M5 15l7-7 7 7',
    down: 'M5 9l7 7 7-7',
    right: 'M9 5l7 7-7 7',
    left: 'M15 5l-7 7 7 7',
    undo: 'M4 8h10a6 6 0 0 1 0 12H8M9 3 4 8l5 5',
    redo: 'M20 8H10a6 6 0 0 0 0 12h6M15 3l5 5-5 5',
    book: 'M12 6Q7 2 2 5v14q5-3 10 1 5-4 10-1V5q-5-3-10 1v14',
    search: 'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0m-2 5 6 6',
    sun: 'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1',
    moon: 'M20.5 14A9 9 0 0 1 10 3.5 9 9 0 1 0 20.5 14Z',
    more: 'M4 12h.2m7.7 0h.2m7.7 0h.2',
    panelL: 'M4 4h16q1 0 1 1v14q0 1-1 1H4q-1 0-1-1V5q0-1 1-1ZM9 4v16',
    panelR: 'M4 4h16q1 0 1 1v14q0 1-1 1H4q-1 0-1-1V5q0-1 1-1Zm11 0v16',
    play: 'M6 4v16l14-8Z',
    pause: 'M7 5v14m10-14v14',
    reset: 'M4 10a8 8 0 1 1 1 7M4 4v6h6',
    walk: 'M13 5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 1 0 0 3ZM5 13l2-4 5-1 3 4 4 1M12 8l-2 6 5 2 1 5m-6-7-2 5-4 2',
    check: 'M4 12l5 5L20 6',
    inspect: 'M20 14a8 8 0 1 1-5-10M9 11l3 3 9-10',
    fit: 'M3 9V4h5m8 0h5v5m0 6v5h-5m-8 0H3v-5M7 8h10v8H7Z',
    focus: 'M3 9V4h5m8 0h5v5m0 6v5h-5m-8 0H3v-5',
    json: 'M9 3H7v7l-3 2 3 2v7h2m6-18h2v7l3 2-3 2v7h-2',
    point: 'M4 3l16 8-7 2-3 7Z',
    pan: 'M7 11V5a1.5 1.5 0 013 0v6-8a1.5 1.5 0 0 1 3 0v8-6a1.5 1.5 0 013 0v6-3a1.5 1.5 0 013 0v7a7 7 0 0 1-13 3l-4-6q0-3 3-2l2 2Z',
    room: 'M12 20H3V4h18v16h-4M10 4v7H3m13 9a4 4 0 0 0-4-4v4',
    wall: 'M3 5h18v14H3ZM3 12h18M9 5v7m6 0v7',
    region: 'M3 9V4h6m6 0h6v5m0 6v5h-6m-6 0H3v-5m5-7h8v8H8Z',
    rect: 'M4 4h16v16H4Z',
    circle: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z',
    polygon: 'M4 9l9-6 8 7-3 10H6Z',
    line: 'M4 20 20 4M3 19h2v2H3ZM19 3h2v2h-2Z',
    text: 'M4 7V4h16v3M12 4v16m-4 0h8',
    measure: 'M3 15 15 3l6 6L9 21Zm4-4 3 3m1-7 2 2m1 7 2 2',
    route:
      'M8 6a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0ZM8 6h8a3 3 0 0 1 0 6H8a3 3 0 0 0 0 6h8M21 18a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0Z',
    link: 'M9 15l6-6m-5-2 2-2a5 5 0 0 1 7 7l-2 2m-3 3-2 2a5 5 0 0 1-7-7l2-2',
    pin: 'M19 10q0 5-7 12-7-7-7-12a7 7 0 1 1 14 0Zm-4 0a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
    event: 'M14 2 4 14h7l-1 8 10-12h-7Z',
    layers: 'M2 7l10-5 10 5-10 5Zm0 5 10 5 10-5M2 17l10 5 10-5',
    multi: 'M4 7V4h3m4 0h3m4 0h2v3m0 4v3m0 4v2h-2m-4 0h-3m-4 0H4v-2m0-4v-3m4 0 3 3 5-5',
    list: 'M4 5h.5M4 12h.5M4 19h.5M9 5h12M9 12h12M9 19h12',
    tiles: 'M3 3h7v7H3Zm11 0h7v7h-7ZM3 14h7v7H3Zm11 0h7v7h-7Z',
    grid: 'M3 8h18M3 16h18M8 3v18M16 3v18',
    magnet: 'M4 4v10a8 8 0 0 0 16 0V4h-5v10a3 3 0 0 1-6 0V4ZM4 9h5m6 0h5',
    star: 'm12 3 3 6 6.5 1-4.8 4.5 1.2 6.5-5.9-3-5.9 3 1.2-6.5L2.5 10 9 9Z',
    eye: 'M2 12q10-15 20 0-10 15-20 0Zm13 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
    off: 'M3 3l18 18M9 5q7-2 13 7l-3 4M5 8l-3 4q6 9 13 7M10 10l4 4',
    lock: 'M5 10h14v11H5ZM8 10V7a4 4 0 0 1 8 0v3M12 14v3',
    unlock: 'M5 10h14v11H5ZM8 10V7a4 4 0 0 1 8-1M12 14v3',
    copy: 'M8 8h12v13H8ZM4 16H3V3h12v1',
    remove: 'M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15m-8 4v7m4-7v7',
    sliders: 'M3 6h6m4 0h8M3 18h11m4 0h3M9 3h4v6H9Zm5 12h4v6h-4Z',
    clock: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM12 7v5l4 2',
    map: 'M3 5l6-2 6 2 6-2v16l-6 2-6-2-6 2Zm6-2v16M15 5v16',
    box: 'M3 7l9-5 9 5v10l-9 5-9-5Zm0 0 9 5 9-5m-9 5v10',
    capsule: 'M5 11l6-6a5.65 5.65 0 0 1 8 8l-6 6a5.65 5.65 0 0 1-8-8ZM8 8l8 8',
    bookmark: 'M6 3h12v18l-6-4-6 4Z',
    timeline: 'M3 6h18M4 11h5m8 0h3M4 17h8m6-1h2M14 3v18',
    tool: 'M14 3a6 6 0 0 0-6 8L3 16a3.5 3.5 0 0 0 5 5l5-5a6 6 0 0 0 8-7l-4 4-5-5 4-4Z',
    plus: 'M5 12h14M12 5v14',
    x: 'M5 5l14 14M19 5 5 19',
    wave: 'M2 13h5l3-10 4 18 3-11 2 3h3',
    safe: 'M3 9V4h6m6 0h6v5m0 6v5h-6m-6 0H3v-5m5-7h8v8H8Z',
    move: 'M4 3l16 8-7 2-3 7Z',
    hand: 'M7 11V5a1.5 1.5 0 013 0v6-8a1.5 1.5 0 0 1 3 0v8-6a1.5 1.5 0 013 0v6-3a1.5 1.5 0 013 0v7a7 7 0 0 1-13 3l-4-6q0-3 3-2l2 2Z',
    full: 'M3 9V4h5m8 0h5v5m0 6v5h-5m-8 0H3v-5',
    hidden: 'M3 3l18 18M9 5q7-2 13 7l-3 4M5 8l-3 4q6 9 13 7M10 10l4 4',
    trash: 'M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15m-8 4v7m4-7v7',
    setup: 'M3 6h6m4 0h8M3 18h11m4 0h3M9 3h4v6H9Zm5 12h4v6h-4Z',
    type: 'M4 7V4h16v3M12 4v16m-4 0h8',
    marker: 'M19 10q0 5-7 12-7-7-7-12a7 7 0 1 1 14 0Zm-4 0a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
    cap: 'M5 11l6-6a5.65 5.65 0 0 1 8 8l-6 6a5.65 5.65 0 0 1-8-8ZM8 8l8 8',
    shapes: 'M3 3h7v7H3Zm11 0h7v7h-7ZM3 14h7v7H3Zm11 0h7v7h-7Z',
    light: 'M14 2 4 14h7l-1 8 10-12h-7Z'
  };
  Object.assign(paths, {
    screen: 'M3 4h18v13H3zM8 21h8m-4-4v4',
    canvas: 'M4 3v18M20 3v18M2 6h20M2 18h20M9 10h6v4H9z',
    flow: 'M3 3h7v6H3zM14 15h7v6h-7zM6.5 9v7a2 2 0 002 2H14m-3-3 3 3-3 3M15 4h6v5h-6zM10 6h5',
    help: 'M22 12a10 10 0 11-20 0 10 10 0 0120 0M9 9a3 3 0 116 0c0 2.2-3 2.5-3 5m0 3h.01',
    pad: 'M8.5 6h7c3.5 0 4.5 2 5.5 7s-1.3 8-5.5 3h-7c-4.2 5-6.5 2-5.5-3S5 6 8.5 6ZM6 11h4M8 9v4m7-1h.1m2.4-2h.1',
    rotate: 'M7 7h10v15H7zM3 12a9 9 0 0116-6l2 3m-5-1 5 1 1-5m-11 15h2',
    alignL: 'M4 3v18M8 6h12v4H8zM8 14h8v4H8z',
    alignX: 'M12 2v4m0 4v4m0 4v4M3 6h18v4H3zM6 14h12v4H6z',
    alignR: 'M20 3v18M4 6h12v4H4zM8 14h8v4H8z',
    alignT: 'M3 4h18M6 8h4v12H6zM14 8h4v8h-4z',
    alignY: 'M2 12h4m4 0h4m4 0h4M6 3h4v18H6zM14 6h4v12h-4z',
    alignB: 'M3 20h18M6 4h4v12H6zM14 8h4v8h-4z',
    group: 'M3 3h4v4H3zM17 3h4v4h-4zM3 17h4v4H3zM17 17h4v4h-4zM7 5h10m2 2v10M7 19h10M5 7v10M9 9h6v6H9z',
    wire: 'M3 4h18v16H3zM3 4l18 16M21 4 3 20',
    photo: 'M3 4h18v16H3zM3 17l6-6 5 5 3-3 4 4M17 9a2 2 0 11-4 0 2 2 0 014 0',
    folder: 'M3 5h7l2 3h9v12H3z',
    file: 'M5 3h10l4 4v14H5zM14 3v5h5',
    oxygen: 'M8 6h8l2 4v8q0 3-3 3H9q-3 0-3-3v-8ZM10 6V3h4v3M6 12h12M6 17h12M9 3h6',
    heart: 'M12 21 3.5 12a5.7 5.7 0 018.5-7.5A5.7 5.7 0 0120.5 12Z',
    compass: 'M22 12a10 10 0 11-20 0 10 10 0 0120 0M16.5 7.5 14 14l-6.5 2.5L10 10Z',
    depth: 'M12 2v13m-5-5 5 5 5-5M2 18q2-2 5 0t5 0 5 0 5 0M2 22q2-2 5 0t5 0 5 0 5 0',
    bag: 'M5 20a2 2 0 01-2-2v-7a8 8 0 018-7h2a8 8 0 018 7v7a2 2 0 01-2 2ZM9 4V2h6v2M5 12h14v6H5zM9 8h6M15 12v2',
    stick: 'M21.5 12a9.5 9.5 0 11-19 0 9.5 9.5 0 0119 0M16 12a4 4 0 11-8 0 4 4 0 018 0',
    slots: 'M3 5h18v14H3zM9 5v14m6-14v14',
    progress: 'M3 8h18v8H3zM6 11v2m3-2v2m3-2v2',
    checks: 'm2 7 2 2 4-4M2 16l2 2 4-4M11 7h11M11 16h11',
    warning: 'M12 3 1.5 21h21ZM12 9v5m0 3h.01',
    diamond: 'M12 2 22 12 12 22 2 12Z',
    sound: 'M3 9h4l5-5v16l-5-5H3ZM16 8q4 4 0 8m3-11q6 7 0 14',
    next: 'm5 5 10 7L5 19ZM19 5v14',
    flag: 'M5 22V4q3-2 7 0t8 0v10q-3 2-8 0t-7 0',
    spark: 'M10 3l2.8 7.2L20 13l-7.2 2.8L10 23l-2.8-7.2L0 13l7.2-2.8ZM19 1v6m-3-3h6'
  });
  const I = (k) =>
    k
      ? `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[k] || paths.diamond}" ${k === 'play' ? 'fill="currentColor"' : k === 'more' ? 'stroke-width="3.25"' : ''}/></svg>`
      : '';
  const textS = (x, y, txt, size = 18, color = '#f2fbff', anchor = 'start', other = '') =>
    `<text x="${x}" y="${y}" font-size="${size}" fill="${color}" text-anchor="${anchor}" ${other}>${esc(txt)}</text>`;
  const numS = (x, y, txt, size = 20, color = '#fff', anchor = 'start', other = '') =>
    textS(x, y, txt, size, color, anchor, 'class="digits" ' + other);
  const lineS = (x, y, x2, y2, col = '#fff', w = 1, attrs = '') =>
    `<path d="M${x} ${y}L${x2} ${y2}" stroke="${col}" stroke-width="${w}" ${attrs}/>`;
  const boxS = (x, y, w, h, r, fill = 'none', stroke = 'none', sw = 1, extra = '') =>
    `<rect x="${x}" y="${y}" width="${Math.max(0, w)}" height="${Math.max(0, h)}" rx="${r}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" ${extra}/>`;
  const ringS = (x, y, r, fill = 'none', stroke = 'none', sw = 1, extra = '') =>
    `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" ${extra}/>`;
  const pathS = (k, x, y, size, tint = '#eafaff', w = 1.7, fill = 'none') =>
    `<g transform="translate(${x} ${y})scale(${size / 24})"><path d="${paths[k] || paths.diamond}" fill="${fill}" stroke="${tint}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"/></g>`;
  const repeat = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join('');
  const groupS = (attrs, inner) => `<g ${attrs}>${inner}</g>`;
  const at = (x, y, inner) => groupS(`transform="translate(${x} ${y})"`, inner);
  const baseFill = 'rgba(3,23,36,.76)',
    edgeFill = 'rgba(179,232,245,.56)',
    teal = '#71ecf6',
    gold = '#ffd589';
  const itemPaths = {
    bottle: `<g transform="rotate(25 25 25)"><path d="M21 2h9v9h-9z" fill="#95bfc7"/><path d="M17 3h14m-5 1h6v4" stroke="#e0f2f4" stroke-width="3"/><rect x="14" y="9" width="22" height="38" rx="7" fill="url(#gas)" stroke="#a9e6ee" stroke-width="1.2"/><path d="M14 17h22M14 39h22" stroke="#24485c" stroke-width="4"/><path d="M18 21v13" stroke="#c3f6f6" stroke-width="2" opacity=".75"/><path d="M20 45h10" stroke="#4b737b" stroke-width="3"/><text x="26" y="33" font-size="11" text-anchor="middle" fill="#092d43" font-weight="800">O₂</text></g>`,
    med: `<g transform="rotate(-12 25 25)"><path d="M18 17V8h15v9" fill="none" stroke="#bbc7c4" stroke-width="4"/><rect x="5" y="13" width="40" height="30" rx="5" fill="#c5524b" stroke="#f6937c" stroke-width="2"/><path d="M6 20h38M11 36h28" stroke="#642c30" stroke-width="2"/><path d="M11 14v27m28-27v27" stroke="#dfb994" stroke-width="4"/><path d="M25 20v15m-7-7.5h14" stroke="#fff" stroke-width="5"/></g>`,
    lamp: `<g transform="rotate(40 25 25)"><path d="M11 5h28v10L32 23v23H18V23l-7-8z" fill="url(#metal)" stroke="#b7c8ce" stroke-width="1.3"/><path d="M12 7h26m-26 5h26M18 24h14M19 43h12" stroke="#f8bf65" stroke-width="4"/><path d="M20 29h10m-10 5h10m-10 5h10" stroke="#344852" stroke-width="2"/><path d="M13 4h24" stroke="#fff4c7" stroke-width="3"/></g>`,
    tool: `<g transform="rotate(38 25 25)"><path d="M18 3h15v22H18z" fill="#e1e9ed" stroke="#54819b"/><path d="M15 20h21v25H15z" fill="url(#metal)" stroke="#c9d6d7"/><path d="M18 25h13M18 39h13" stroke="#f5ad49" stroke-width="5"/><path d="M20 30h10v6H20z" fill="#0b2d42"/><path d="M21 3v15m7-15v15" stroke="#426574" stroke-width="2"/></g>`,
    sonar: `<g transform="rotate(14 25 25)"><rect x="14" y="13" width="22" height="33" rx="3" fill="url(#metal)" stroke="#b4cecc"/><path d="M15 16h20m-20 25h20" stroke="#f9ae61" stroke-width="4"/><path d="M19 5h12v9H19Z" fill="#8aead0"/><circle cx="25" cy="28" r="6" fill="#102e45" stroke="#a5cbbf" stroke-width="2"/><path d="M15 12a11 11 0 0120 0M10 10a17 17 0 0130 0" stroke="#9ceec8" fill="none" stroke-width="1.7"/></g>`,
    relic: `<path d="M25 13a6 6 0 110-12 6 6 0 010 12z" fill="none" stroke="#ffd488" stroke-width="3"/><circle cx="25" cy="28" r="18" stroke="#ebbb76" fill="#664228" stroke-width="3"/><circle cx="25" cy="28" r="14" fill="#f6ddad" stroke="#b97737" stroke-width="1.5"/><path d="m17 39 6-13 10-10-6 14z" fill="#b72c22"/><path d="m17 39 6-13 4 4z" fill="#174861"/><circle cx="25" cy="28" r="2" fill="#daa241"/>`
  };
  const itemArt = (k, x, y, s) =>
    groupS(`transform="translate(${x} ${y}) scale(${s / 50})"`, itemPaths[k] || '');
  function defs() {
    return `<defs>
   <linearGradient id="gas"><stop stop-color="#366377"/><stop offset=".35" stop-color="#b6e4ea"/><stop offset=".65" stop-color="#60cede"/><stop offset="1" stop-color="#337f90"/></linearGradient>
   <linearGradient id="metal"><stop stop-color="#4f6577"/><stop offset=".4" stop-color="#c7dcdd"/><stop offset="1" stop-color="#44657b"/></linearGradient>
   <linearGradient id="glass" x1="0" x2="0" y1="0" y2="1"><stop stop-color="#162d3b" stop-opacity=".86"/><stop offset="1" stop-color="#021724" stop-opacity=".86"/></linearGradient>
   <radialGradient id="shade"><stop offset=".45" stop-color="#021428" stop-opacity="0"/><stop offset="1" stop-color="#00091a" stop-opacity=".35"/></radialGradient>
   <radialGradient id="rededge"><stop offset=".45" stop-color="#da271e" stop-opacity="0"/><stop offset="1" stop-color="#db322f" stop-opacity=".8"/></radialGradient>
   <radialGradient id="sonar"><stop stop-color="#235367"/><stop offset="1" stop-color="#02141f"/></radialGradient>
   <pattern id="grid" width="32" height="32" patternUnits="userSpaceOnUse"><path d="M32 0H0V32" fill="none" stroke="#d3faff" opacity=".43" stroke-width="1"/></pattern>
   <pattern id="hatch" width="9" height="9" patternUnits="userSpaceOnUse"><path d="M0 0 9 9" stroke="#fbbf24" opacity=".47" stroke-width="2"/></pattern>
   <clipPath id="radarCut"><circle cx="86" cy="86" r="71"/></clipPath>
  </defs>`;
  }
  function makeMap(edge, stroke, marker) {
    const lines =
      'M-3 94Q22 71 19 46T57 28L48 60 38 67 51 79 22 98 48 112 54 132 83 141 88 178H0ZM88 -5L106 30 94 39 109 53 133 54 137 67 127 87 156 96 123 105 118 132 146 156H181V-5Z';
    return (
      ringS(86, 86, 84, '#071d2bd9', edge, stroke) +
      ringS(86, 86, 72, 'url(#sonar)', '#85bfc7', 1.2) +
      groupS(
        'clip-path="url(#radarCut)"',
        `<path d="${lines}" fill="#33606b" stroke="#72b4b7" stroke-width="1.3"/><path d="${lines}" fill="none" stroke="#427883" transform="translate(9 7) scale(.9)" stroke-width="2"/><path d="M86 86L112 16 153 46Z" fill="#7edcee22"/><path d="M86 86 142 33" stroke="#8ef4ef" stroke-width="1"/><path d="M63 103 43 119 65 149M94 57l11-29M30 94l24-9 5-18M147 122l-25-4-4 19" fill="none" stroke="#72aeab" stroke-width="1.6"/>` +
          repeat(2, (i) => ringS(86, 86, 24 * (i + 1), 'none', '#abfaff42', 1)) +
          `<path d="m85 38 34 15-3 8-7-3-4 16-20-8 3-9-9-4z" stroke="#aad2ce" fill="#446772"/><path d="M16 86H156M86 16V156" stroke="#bce7f242" stroke-dasharray="4 4"/>
   <path d="M80 96 89 74 95 96 87 91Z" fill="${marker}" stroke="#d3fcff" stroke-width="1.4" transform="rotate(36 86 86)"/>
   <path d="m119 77 5-5 5 5-5 5z" fill="#ffce6d" stroke="#ffe4b5"/>` +
          ringS(53, 112, 3, marker) +
          ringS(53, 112, 7, 'none', marker, 1)
      ) +
      repeat(40, (i) =>
        groupS(
          `transform="rotate(${i * 9} 86 86)"`,
          lineS(86, 6, 86, i % 5 ? 9 : 12, '#c9edf4a8', i % 5 ? 1 : 2)
        )
      ) +
      boxS(74, 0, 24, 18, 3, '#102833') +
      numS(86, 14, 'N', 15, '#fff', 'middle')
    );
  }
  function makeCompass() {
    return (
      `<path d="M37 6h284l29 18H8Z" fill="#07243688"/>` +
      repeat(29, (i) =>
        lineS(
          11 + i * 12,
          20,
          11 + i * 12,
          i % 7 === 0 ? 6 : i % 2 === 0 ? 10 : 14,
          '#e9fbff',
          i % 7 === 0 ? 2 : 1.3
        )
      ) +
      ['W', 'NW', 'N', 'NE', 'E']
        .map((v, i) =>
          numS(11 + 84 * i, 40, v, 15, '#f5fcff', 'middle', 'stroke="#082432" stroke-width="2.5"')
        )
        .join('') +
      `<path d="m174 1 10 0-5 9z" fill="#ffd389"/>`
    );
  }
  Object.assign(window.UID, {
    icon: I,
    art: {
      textS,
      numS,
      lineS,
      boxS,
      ringS,
      pathS,
      repeat,
      groupS,
      at,
      baseFill,
      edgeFill,
      teal,
      gold,
      itemArt,
      defs,
      makeMap,
      makeCompass
    }
  });
});

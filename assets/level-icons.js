'use strict';
window.LD.readerModule(() => {
  const L = window.LD;
  const pathIcons = {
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
    tool: 'M14 3a6 6 0 0 0-6 8L3 16a3.5 3.5 0 0 0 5 5l5-5a6 6 0 0 0 8-7l-4 4-5-5 4-4Z'
  };
  const glyphs = {
    fish: `<path d="M9 16 2 9l1 7-1 7Z" fill="#9e3022"/><path d="m11 12 4-6 6 6m-6 8 3 6 5-6" fill="#9e3022"/><path d="M7 16q10-13 23-1v2Q17 28 7 16Z" fill="@" stroke="#9e3022"/><path d="M20 12q-3 5 0 9m-4-6-5 2" stroke="#9e3022" fill="none" stroke-width="1.3"/><circle cx="24" cy="15" r="2.15" fill="#fff"/><circle cx="24.5" cy="15" r="1.25" fill="#232b39"/>`,
    ray: `<path d="M13 16Q9 19 2 13" stroke="#553375" stroke-width="1.8" fill="none"/><path d="M11 16Q17 10 13 3q9 1 14 11l3 2-3 2Q22 28 13 29q4-7-2-13Z" fill="@" stroke="#553375" stroke-width="1.4"/><path d="M12 16h12l-6-6 3 6-3 6" fill="#553375"/><circle cx="24" cy="13" r="1.2" fill="#232b39"/><circle cx="24" cy="19" r="1.2" fill="#232b39"/>`,
    rock: `<path d="m2 21 4-12 10-6 12 6 2 13-9 7-13-2Z" fill="@" stroke="#465e78" stroke-linejoin="round" stroke-width="1.5"/><path d="m6 10 10-6 11 5-11 6Z" fill="#aabed4"/><path d="m16 15 5 13 8-6-2-12Z" fill="#465e78" opacity=".75"/><path d="m2 21 14-6-8 11Z" fill="#465e78" opacity=".5"/><path d="m8 10 8-5 6 3" stroke="#eff6ff" stroke-width="1.6" fill="none" opacity=".65"/>`,
    door: `<rect x="2" y="7" width="28" height="18" rx="2" fill="#465e78"/><rect x="5" y="9" width="22" height="14" fill="@" rx="1"/><path d="M16 9v14M7 14l4 2-4 2m18-4-4 2 4 2" stroke="#eff6ff" stroke-width="1.6" fill="none"/>`,
    chest: `<path d="M3 25V12q0-5 5-5h16q5 0 5 5v13Z" stroke="#915b17" stroke-width="2" fill="#ffc661"/><path d="M3 16h26M8 8v16M24 8v16" stroke="#915b17" stroke-width="2"/><path d="M5 12q0-3 3-3h16" stroke="#fff" opacity=".8" stroke-width="2" fill="none"/><rect x="13" y="14" width="6" height="6" rx="1" fill="#fff4bd" stroke="#915b17" stroke-width="1.5"/>`,
    box: `<rect x="4" y="4" width="24" height="24" rx="2" fill="#c9d9e9" stroke="#465e78" stroke-width="1.5"/><path d="M8 8h16v16H8Zm0 0 16 16M8 24 24 8" stroke="@" stroke-width="2" fill="none"/>`,
    bottle: `<rect x="12" y="2" width="8" height="6" fill="#465e78" rx="1"/><rect x="9" y="6" width="14" height="23" fill="#78d4ca" stroke="@" stroke-width="2" rx="5"/><path d="M9 13h14M9 22h14" stroke="#465e78" stroke-width="3"/><path d="M13 9v16" stroke="#fff" stroke-width="1.5" opacity=".7"/>`,
    exit: `<circle cx="16" cy="16" r="13" fill="@"/><path d="M9 16h14m-6-6 6 6-6 6" fill="none" stroke="#fff" stroke-width="2.5"/>`,
    stairs: `<rect x="2" y="3" width="28" height="26" rx="4" fill="@"/><path d="M6 23h5v-5h5v-5h5V8h5" stroke="#fff" stroke-width="2.4" fill="none"/>`,
    arrow: `<circle cx="16" cy="16" r="13" fill="@" stroke="#fff" stroke-width="2"/><path d="m11 9 13 7-13 7 3-7Z" fill="#fff"/>`,
    basic: `<g transform="rotate(-38 16 16)" stroke="@" stroke-width="2"><rect x="3" y="10" width="26" height="12" rx="6" fill="#fff"/><path d="M16 10v12H9a6 6 0 1 1 0-12Z" fill="@"/></g>`,
    circle: '<circle cx="16" cy="16" r="12" fill="@" /><circle cx="16" cy="16" r="5" fill="#fff"/>',
    diamond: '<path d="M16 2 30 16 16 30 2 16Z" fill="@" /><path d="M16 10 22 16 16 22 10 16Z" fill="#fff"/>',
    pin: '<path d="M16 31Q-5 3 16 2Q37 3 16 31" fill="@"/><circle cx="16" cy="12" r="4" fill="#fff"/>',
    star: '<path d="M16 1l5 10 10 1-8 8 2 11-9-6-9 6 2-11-8-8 10-1Z" fill="@"/>'
  };

  const mark = (name, color) => (glyphs[name] || glyphs.basic).replaceAll('@', color);
  L.mark = mark;
  L.symbol = (name, color) =>
    '<svg viewBox="0 0 32 32" aria-hidden="true" class="ld-symbol">' + mark(name, color) + '</svg>';
  L.icon = (name) =>
    name
      ? '<svg viewBox="0 0 24 24" aria-hidden="true" class="ld-icon" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="' +
        (pathIcons[name] || pathIcons.more) +
        '"/></svg>'
      : '';
});

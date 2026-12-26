'use strict';
// Original workbench illustrations. Only a symbol key is saved with the growth item.
(() => {
  const P = window.PG;
  const picture = {
    cutter: `<g transform="rotate(-35 24 24)"><path d="M9 23h12l-1 17H8l2-11z" fill="#47617c"/><path d="M13 28h5l-1 8h-6m10-6h4l3-8" fill="none"/><rect x="5" y="13" width="26" height="14" rx="4" fill="#f3a332"/><path d="M7 16h20v3H7" fill="#ffda7b" stroke="none"/><path d="M5 17h5v6H5m21-10v14" fill="#f9c65d"/><path d="M14 20v3m4-3v3m4-3v3"/><path d="M30 15h6v10h-6z" fill="#96abc1"/><path d="M36 17h5v6h-5" fill="#40536a"/><path d="M42 20h4" stroke="#e86f20" stroke-width="3.2"/></g>`,
    tank: `<g transform="rotate(14 24 24)"><path d="M20 9V3h8v7m-4-4h9" fill="#a1b4c6"/><path d="M32 4v4" stroke="#d85e49" stroke-width="3"/><rect x="13" y="9" width="22" height="35" rx="8" fill="#44c7c2"/><path d="M16 36h16m-3-24q4 1 4 7v15q0 6-4 7" fill="none" stroke="#16959c" stroke-width="3"/><path d="M19 15v21" stroke="#b4f8f4" stroke-width="3.5"/><path d="M13 20h22v4H13zm0 12h22v4H13z" fill="#536e87"/><path d="M17 44h14" stroke-width="3"/></g>`,
    suit: `<path d="M5 42q1-8 9-10h20q8 2 9 10z" fill="#659699"/><path d="M7 23H4v-8h4m32 0h4v8h-4" fill="#c78538"/><path d="M8 24C8-2 40-2 40 24l-5 9 3 5H10l3-5Z" fill="#ecab4c"/><path d="M11 17q4-11 17-9" fill="none" stroke="#ffe29b" stroke-width="3"/><circle cx="24" cy="22" r="12" fill="#ffda8c"/><circle cx="24" cy="22" r="9" fill="#366182"/><path d="M18 21q2-6 8-5" stroke="#9be3ed" stroke-width="3" fill="none"/><path d="M21 15v14m6-14v14m-10-7h14" stroke="#c59a56" stroke-width="1.3"/><path d="M10 35h28M17 38v4m14-4v4" fill="none"/>`,
    basics: `<g transform="rotate(-12 24 24)"><path d="M7 7h31v34H7q-4-3 0-7z" fill="#5f93df"/><path d="M7 7q-4-3 1-5h31q-4 2-1 5zM7 34h32q-5 3-1 7H7q-5-3 0-7" fill="#d9e8ff"/><path d="M13 11h19v19H13zM23 12v17m-9-8h17" fill="none" stroke="#a4caff" stroke-width="1.3"/><circle cx="23" cy="21" r="6" fill="none" stroke="white"/><path d="M41 32V9l-2-4-2 4v23z" fill="#ffbb4d"/></g>`,
    shop: `<path d="M7 15h34v26H7Z" fill="#f8e2b3"/><path d="M12 25h10v16H12zm15 0h9v9h-9z" fill="#8ccfe7"/><path d="M4 15 9 6h30l5 9v3q-4 7-10 0-5 7-10 0-5 7-10 0-6 7-10 0Z" fill="#ed7860"/><path d="M14 15l3-9h6l1 9v3q-5 7-10 0ZM34 15l-3-9h-7l0 9v3q5 7 10 0" fill="#fff7e6"/><path d="M4 15h40M5 42h38"/>`,
    rescue: `<rect x="7" y="7" width="34" height="34" rx="11" fill="none" stroke="#947652"/><circle cx="24" cy="24" r="17" fill="#f4f7ff"/><path d="M16 9a17 17 0 0 1 16 0L28 17H20ZM39 16a17 17 0 0 1 0 16L31 28V20ZM32 39a17 17 0 0 1-16 0L20 31H28ZM9 32a17 17 0 0 1 0-16L17 20V28Z" fill="#f3735c" stroke="#b75242"/><circle cx="24" cy="24" r="8" fill="#92dbe4"/><path d="M9 14q9-13 22-7" fill="none" stroke="#fff" opacity=".7"/>`,
    metal: `<path d="M5 33 16 21l13 4-6 15-18-2Z" fill="#8a9fb7"/><path d="m23 40 16-6 4-12-14 3Z" fill="#5b7087"/><path d="m8 23 5-12 10-4 10 6 2 11-14 7Z" fill="#acbfce"/><path d="m8 23 12-5 1 13m-1-13 13-5M20 18l-7-7" fill="none"/><path d="M29 29 36 15l6 6-6 12z" fill="#d4885e"/>`,
    alloy: `<path d="m4 29 20-8 20 8v6l-20 9-20-9Z" fill="#6e89a8"/><path d="m4 23 20-9 20 9v6l-20 9-20-9Z" fill="#a1b7cb"/><path d="m4 13 20-9 20 9v7l-20 9-20-9Z" fill="#bdd1e2"/><path d="m4 13 20 9 20-9-20-9Z" fill="#e3eff9"/><path d="M24 22v7m0 4v5M14 16l18-8" fill="none"/>`,

    hold: `<path d="m3 23 21-12 21 12v6H3z" fill="#546d89"/><path d="M6 23h36v18H6z" fill="#93b3c7"/><path d="M11 41V26h26v15" fill="#415a74"/><path d="M7 23v-7l17-9 17 9v7M19 16h10" fill="none"/><path d="M5 41h38M12 29h23" fill="none"/><path d="M14 32h10v9H14zm11-4h9v13h-9" fill="#ffbf61"/><path d="M29 30v4M19 33v3M3 44h42" stroke="#417c98"/>`,
    engine: `<path d="M11 14V4h6v10m14 0V4h6v10" fill="#a5b6c6"/><rect x="5" y="12" width="38" height="27" rx="5" fill="#7693b3"/><circle cx="24" cy="25" r="11" fill="#d3e1ef"/><circle cx="24" cy="25" r="7" fill="#627d9a"/><path d="m25 16-6 11h5l-1 7 7-12h-5Z" fill="#ffd16d" stroke="#fff0bc" stroke-width="1"/><path d="M10 39v4h28v-4M9 17v11m30-11v11"/>`,
    bridge: `<path d="M5 38h38l-5-16H10Z" fill="#6186a9"/><path d="M6 22 3 9h42l-3 13Z" fill="#a9dbe8"/><path d="M11 9 9 22m15 0V9m12 0 2 13M10 5h28" fill="none"/><circle cx="24" cy="32" r="8" fill="#efd196"/><path d="M24 22v20M14 32h20m-17-7 14 14m0-14L17 39" stroke="#92643c"/>`,
    vault: `<rect x="5" y="4" height="40" width="38" rx="6" fill="#8da2b5"/><circle cx="24" cy="24" r="14" fill="#4a6480"/><circle cx="24" cy="24" r="10" fill="#b9cfe4"/><path d="M24 14v20m-10-10h20M8 12h4M8 36h4" stroke-width="3" stroke="#d5803e"/><circle cx="24" cy="24" r="4" fill="#fccc87"/>`,
    cut: `<g transform="rotate(39 24 24)"><path d="M21 5h6v7h-6zm-3 9h12v14H18Z" fill="#84a6c1"/><path d="M17 11h14v7H17zM20 27h8v5h-8Z" fill="#e8a644"/><path d="M24 32v12" stroke="#328ad3" stroke-width="4"/><path d="M24 33v10m-8-10-4 5m20-5 4 5" stroke="#71d7f7"/><path d="m14 18-4 6 5 5" fill="none"/></g>`,
    dive: `<path d="M38 26V7q0-4 6-4v19q1 18-17 18h-5" fill="none" stroke-width="5"/><path d="M40 7h4" stroke="#ea7156" stroke-width="5"/><path d="M6 13h28l5 4-2 12q-6 7-14 1l-3-4-4 4q-9 6-13-1L2 18Z" fill="#397e97"/><path d="M8 17h9v7Q8 35 6 25v-5ZM23 17h9l3 3v5q-2 9-12-1Z" fill="#a4e5f3"/><path d="M10 19l-2 4m21-4-2 4" stroke="white"/>`,
    silent: `<path d="m9 5 15 10-1 14 15 4 6 9H24Q4 35 7 15Z" fill="#4085b7"/><path d="m9 5 5 15 7 5-3-13" fill="#96d5e5"/><path d="M3 33q4-5 8 0t8 0m-14 7q4-5 8 0t8 0" fill="none" stroke="#4292c0" stroke-width="2.5"/>`,
    rush: `<g transform="rotate(37 24 24)"><path d="M15 20h18l6 15-9-2H18l-10 2Z" fill="#f18a61"/><path d="M24 3q12 6 7 28H17Q12 10 24 3Z" fill="#b7d6e9"/><path d="M18 31h12v5H18z" fill="#8b9fb1"/><circle cx="24" cy="16" r="4" fill="#5199dc"/><path d="M21 38v4m6-4v6" stroke="#ec9641" stroke-width="3"/></g>`,
    salvage: `<path d="M5 40V18q0-7 8-7h22q8 0 8 7v22Z" fill="#f8bf59"/><path d="M5 23h38M13 12v27m22-27v27" stroke="#945c1e" stroke-width="3"/><rect x="20" y="20" width="8" height="9" rx="2" fill="#fff2bb"/><path d="M8 18q1-4 6-4h18" fill="none" stroke="white"/>`,
    breath: `<path d="M23 7v14m-8 13 8-13 10 13" fill="none" stroke="#587e92" stroke-width="4"/><path d="M18 14Q6 13 4 34q0 11 16 1V17zm12 0q12-1 14 20 0 11-16 1V17Z" fill="#6ed2d6"/><path d="M14 19 9 32M33 19l5 13" stroke="#baf7ed"/>`,
    balance: `<circle cx="24" cy="8" r="5" fill="#b4cada"/><path d="M24 13v26M13 18h22M7 29q4 10 17 12 13-2 17-12M4 32l2-7 7 4m22 0 7-4 2 7" fill="none" stroke="#5e96bf" stroke-width="5"/>`,
    light: `<g transform="rotate(40 24 24)"><path d="M16 16h16v23H16Z" fill="#667e9e"/><path d="M10 6h28v8l-6 9H16l-6-9ZM16 34h16v6H16Z" fill="#faaf47"/><path d="M10 12h28M20 28h8" fill="none"/></g>`,
    sonar: `<circle cx="24" cy="24" r="20" fill="#346c7b"/><circle cx="24" cy="24" r="14" stroke="#6ccdb8" fill="none"/><path d="M24 7v34M7 24h34" stroke="#80c9c4"/><path d="M24 24 24 6q9 0 14 7Z" fill="#50bc97" stroke="#8de0ba"/><circle cx="15" cy="29" r="3" fill="#e6fbbf" stroke="none"/>`,
    gold: `<ellipse cx="24" cy="33" rx="18" ry="9" fill="#f0a52d"/><path d="M6 27v6q17 13 36 0v-6" fill="#eaa32f"/><ellipse cx="24" cy="26" rx="18" ry="8" fill="#ffe9a2"/><circle cx="25" cy="18" r="13" fill="#ffc85b"/><path d="m25 10 6 8-6 8-6-8Z" fill="#ffe8a3" stroke="#bf711c"/>`,
    points: `<path d="M24 3 42 13v22L24 45 6 35V13Z" fill="#83a7ee"/><path d="m24 9 12 7v15l-12 8-12-8V16Z" fill="#426ec6"/><path d="m24 15 3 6 7 2-7 3-3 7-3-7-7-3 7-2Z" fill="#f5f7ff" stroke="#c2d8fd"/>`
  };

  P.pictures = {
    '': '沿用胶囊',
    basics: '图纸',
    cutter: '切割器',
    tank: '气瓶',
    suit: '潜水服',
    shop: '商店',
    rescue: '救援',
    metal: '金属',
    alloy: '合金',
    hold: '货舱',
    engine: '引擎',
    bridge: '驾驶室',
    vault: '保险箱',
    cut: '切割',
    dive: '潜水',
    silent: '潜行',
    rush: '推进',
    salvage: '打捞',
    breath: '呼吸',
    balance: '平衡',
    light: '照明',
    sonar: '声呐',
    gold: '金币',
    points: '点数'
  };
  P.art = (n, a, size = 30) => {
    const cap = a.items.get(n.capsuleId),
      g = a.groups.get(cap?.groupId);
    if (!n.art && cap) {
      const src = cap.appearance?.imageId && a.media?.get(cap.appearance.imageId)?.data;
      if (src) return '<img alt="" width="' + size + '" height="' + size + '" src="' + K.esc(src) + '">';
      const glyph = cap.appearance?.glyph || 'basic';
      const symbol = Object.hasOwn(window.LD.glyphs, glyph) ? glyph : 'basic';
      return (
        '<span class="pg-art" style="width:' +
        size +
        'px;height:' +
        size +
        'px">' +
        window.LD.symbol(symbol, g?.color || '#4176cf') +
        '</span>'
      );
    }
    return (
      '<svg width="' +
      size +
      '" height="' +
      size +
      '" class="pg-art" viewBox="0 0 48 48" stroke="#374f68" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">' +
      (Object.hasOwn(picture, n.art) ? picture[n.art] : picture.basics) +
      '</svg>'
    );
  };
})();

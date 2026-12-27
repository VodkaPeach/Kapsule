'use strict';
(() => {
  const L = window.LD;
  const style = `
    :root{color-scheme:light;--page:#edf3f8;--ink:#25415e;--muted:#506b88;--panel:white;--line:#d5e2ee;--blue:#1759d0;--soft:#eaf1ff;--teal:#08746f}
    :root[data-theme=dark]{color-scheme:dark;--page:#101c2a;--ink:#e5f0ff;--muted:#a5bad2;--panel:#192a3e;--line:#324a65;--blue:#9dc2ff;--soft:#233f65;--teal:#58d9ce}
    *{box-sizing:border-box}html,body{height:100%;margin:0}body{font:14px/1.55 system-ui,"PingFang SC",sans-serif;color:var(--ink);background:var(--page);display:flex;flex-direction:column}
    [hidden]{display:none!important}button,select,input{font:inherit;color:inherit;accent-color:var(--blue);max-width:100%;min-width:0}
    button,select,input:not([type=range],[type=checkbox]){padding:6px 10px;background:var(--panel);border:1px solid var(--line);border-radius:7px;min-height:35px}
    button,select,input[type=range]{cursor:pointer}button:hover,button[aria-pressed=true],button:focus-visible{background:var(--soft);color:var(--blue);border-color:var(--blue)}
    button:disabled,select:disabled{opacity:.52;cursor:default}button{font-weight:550;white-space:nowrap}select{text-overflow:ellipsis}
    header,nav,footer,#bar,section,.flow,#legend,#coords,#options{display:flex;align-items:center;gap:8px}
    header,nav,aside,footer,#bar{background:var(--panel)}header,nav,#bar{border-bottom:1px solid var(--line)}
    header{min-height:56px;padding:8px 18px;gap:16px}header strong{font-size:17px;text-overflow:ellipsis;white-space:nowrap;overflow:hidden}
    #mark{width:25px;height:14px;border-radius:12px;background:linear-gradient(90deg,#326cec 49%,#a8cdfa 49%);transform:rotate(-35deg);flex-shrink:0}
    #mode,#view,nav button[aria-pressed=true]{color:var(--blue);font-weight:650}#theme{margin-left:auto}header small{white-space:nowrap}
    #bar{padding:8px 14px;flex-wrap:wrap}#bar select{max-width:23vw}.tools{margin-left:auto;display:flex;gap:4px}.tools button{min-width:36px}
    main{flex:1;min-height:0;display:grid;grid-template-columns:minmax(0,1fr) minmax(285px,22vw)}
    #mid,aside{display:flex;flex-direction:column;min-height:0;min-width:0}aside{border-left:1px solid var(--line)}
    #stage{position:relative;flex:1;min-height:0}canvas,#graph{position:absolute;inset:0;display:block;width:100%;height:100%}
    #graph{overflow:auto;background:#edf3f8}#graph svg{width:100%;height:auto;min-width:710px;max-width:none;display:block}
    #graph [data-node]{cursor:pointer}#graph [data-node]:is(:focus,:hover) rect{stroke:#2363dc;stroke-width:3}
    canvas{touch-action:none;cursor:grab}canvas:active{cursor:grabbing}
    #legend,#coords{padding:4px 9px;background:var(--panel);font-size:12px;position:absolute;border-radius:6px;pointer-events:none;opacity:.93;color:var(--muted);white-space:pre}
    #legend{top:10px;left:10px}#coords{bottom:10px;right:10px}#coords:empty{display:none}
    nav{padding:8px 12px}nav button{border-color:transparent;flex:1}
    #content{overflow:auto;overflow-wrap:anywhere;flex:1;padding:15px 16px;overscroll-behavior:contain}
    h2,h3{font-size:16px;margin:0 0 9px}h3{font-size:13px;color:var(--muted);margin-top:16px}
    small,p{color:var(--muted);font-size:13px}p{margin:4px 0 10px;white-space:pre-wrap}
    #content button{display:block;width:100%;margin-bottom:6px;text-align:left;font-weight:500;white-space:normal}
    label.toggle,article,.pair{display:flex;align-items:center;border-bottom:1px solid var(--line);gap:8px;padding:10px 0}
    article{align-items:flex-start;flex-direction:column;gap:4px}article small{color:var(--teal)}.pair{justify-content:space-between}.pair span{color:var(--muted);flex-shrink:0}.pair b{text-align:right;font-weight:550}.pair+button{margin-top:16px}
    label.toggle{cursor:pointer}input[type=checkbox]{width:18px;height:18px}
    footer{padding:10px 14px;flex-direction:column;align-items:stretch;border-top:1px solid var(--line)}
    footer .flow,footer section,#options{flex-wrap:wrap}footer select{max-width:240px}#seed{width:83px}#play{background:#205dd3;color:white;min-width:62px}
    #clock,#status,#coords{font-variant-numeric:tabular-nums}#clock{min-width:72px;text-align:right}#status{font-size:13px;color:var(--teal);font-weight:550}
    #scrub{flex:1;min-width:80px}#options p{margin:0}#options{max-height:118px;overflow:auto}
    @media(max-width:960px){
      header{padding:5px 10px;min-height:47px;gap:10px}header strong{font-size:15px}
      #bar{padding:6px 10px;gap:6px}#bar select{flex:1;max-width:32%}main{display:flex;flex-direction:column;overflow:auto}
      #mid{flex:1 0 auto;min-height:49dvh}#stage{min-height:34dvh}aside{flex:0 0 34dvh;min-height:210px;border:0;border-top:1px solid var(--line)}
      #content{padding:10px 13px}#content button{width:auto;display:inline-block;margin:2px}
      nav{padding:5px 10px}button,select,input:not([type=range],[type=checkbox]){min-height:39px;padding:5px 8px}
      footer{padding:7px 10px;gap:5px}footer .flow,footer section{gap:5px}#plan{flex:1 0 100%}
      #journey,#player{flex:1;min-width:85px}#run{max-width:100%}#past{flex:1;min-width:0}
    }
    @media(max-width:620px){
      #bar select{max-width:unset;width:0}#bar{position:relative}#bar .tools{position:absolute;z-index:1;top:calc(100% + 10px);right:10px}
      #legend{left:8px;top:auto;bottom:9px;font-size:10px;white-space:normal;max-width:63%;right:8px;margin-left:auto}
      #coords{top:10px;bottom:auto;left:8px;right:auto}#graph svg{padding-top:44px}
      #play{min-width:48px}#scrub{order:3;flex-basis:100%;margin:0}#clock{min-width:64px;margin-left:auto}#speed{max-width:74px}
      #status{font-size:12px}#options{max-height:94px}
    }
    @media(max-height:580px) and (orientation:landscape){#stage{min-height:58vh}#mid{flex:0 0 auto}aside{min-height:300px}}
  `;
  // Only static, local function bodies become executable. All project text is carried in an inert JSON element.
  const escape = (value) =>
    String(value ?? '').replace(
      /[&<>"']/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
    );
  function readerFile(pkg) {
    const { state: s, opt, full, issues } = pkg,
      graphs = [];
    for (const level of s.levelDesign.levels) {
      const sc = L.scene(s, level.id);
      for (const view of opt.views)
        if (view !== 'plane' && (view !== 'world' || level === s.levelDesign.levels[0])) {
          const { svg, nodes } = L.deliveryNetwork(sc, view, opt);
          graphs.push({ view, levelId: level.id, svg, nodes });
        }
    }
    const records = L.sheetRows(pkg).filter((r) => ['节奏', '检查', '走查'].includes(r.type));
    const state = {
      ...s,
      items: s.items.map(({ engineRefs, ...rest }) => rest),
      levelDesign: {
        ...s.levelDesign,
        cases: [],
        reviews: [],
        runs: s.levelDesign.runs.map(({ id, name, levelId, floors, seed, result }) => ({
          id,
          name,
          levelId,
          floors,
          seed,
          result
        }))
      }
    };
    const data = JSON.stringify({ state, opt, full, views: L.outputViews, graphs, records, issues }).replace(
      /</g,
      '\\u003c'
    );
    const joint = state.behavior ? [L.pathQuery, ...window.SB.readerModules] : [];
    const code = L.readerModules
      .concat(joint, L.readOnlyViewer)
      .map((fn) => '(' + fn.toString() + ')();')
      .join('\n');
    const title = escape(opt.name);
    const nonce = L.id().replaceAll('-', '');
    return `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'nonce-${nonce}'; style-src 'unsafe-inline'; img-src data: blob:; base-uri 'none'; form-action 'none'">
<title>${title} · Kapsule</title><style>${style}</style></head>
<body>
<header><span id="mark"></span><strong>${title}</strong><small>只读 · 离线</small><button id="theme">深色</button></header>
<div id="bar"><select id="level" aria-label="关卡"></select><select id="floor" aria-label="空间层"></select><select id="view" aria-label="视图"></select>
<div class="tools"><button id="out" aria-label="缩小">−</button><button id="fit">适应</button><button id="in" aria-label="放大">＋</button></div></div>
<main><div id="mid"><div id="stage"><canvas id="board" aria-label="关卡平面"></canvas><div id="graph" hidden></div><div id="legend"></div><div id="coords"></div></div>
<footer id="transport"><div class="flow"><select id="mode" aria-label="预览方式"></select>
<section id="plan" hidden><select id="journey" aria-label="走查方案"></select><select id="player" aria-label="玩家模型"></select><input id="seed" value="7" placeholder="种子" aria-label="种子"></section>
<section id="past" hidden><select id="run" aria-label="走查记录"></select></section><span id="status"></span></div>
<div id="options" hidden></div>
<div class="flow"><button id="play" aria-pressed="false">播放</button><button id="back">上一步</button><button id="next">下一步</button><button id="restart">重置</button>
<input type="range" id="scrub" min="0" step="any" value="0" aria-label="时间轴"><span id="clock">0 秒</span>
<select id="speed" aria-label="倍速"><option value=".5">0.5×</option><option value="1" selected>1×</option><option value="2">2×</option><option value="4">4×</option><option value="8">8×</option></select></div></footer></div>
<aside><nav><button data-tab="info">属性</button><button data-tab="layers" id="layers">图层</button><button data-tab="report">记录</button></nav><div id="content"></div></aside></main>
<noscript>请在启用 JavaScript 的浏览器中打开这份离线交付稿。</noscript>
<script type="application/json" id="data">${data}</script><script nonce="${nonce}">'use strict';const K={esc:${escape.toString()}};
${state.behavior ? 'window.WorkspaceIO={canonical:' + window.WorkspaceIO.canonical.toString() + '};' : ''}
${code}</script></body></html>`;
  }
  L.readerFile = readerFile;
})();

'use strict';
(() => {
  const B = window.SB,
    L = window.LD;
  const css = `
 *{box-sizing:border-box}
 body{margin:0;font:14px/1.55 system-ui,sans-serif;background:var(--bg);color:var(--ink);height:100dvh;display:flex;flex-direction:column}
 h1,h2,h3,p{margin:0;overflow-wrap:anywhere}h1{font-size:19px;line-height:1.4}h2{font-size:18px;margin:6px 0}h3{font-size:14px;font-weight:650}
 [hidden]{display:none!important}
 header,.row,.controls,nav,.value{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
 header{padding:14px 20px;border-bottom:1px solid var(--line);background:var(--paper);justify-content:space-between;gap:12px}
 header>div:first-child{min-width:0;flex:1 1 220px}
 .muted,label{color:var(--sub);font-size:13px}.tiny{font-size:12px;margin-top:12px}
 button,input,select{font:inherit;min-height:36px;color:var(--ink);background:var(--paper);border:1px solid var(--line);border-radius:7px;padding:5px 10px;max-width:100%;min-width:0}
 input,select,label{width:100%;display:block}label{margin:8px 0 4px}
 label>select,label>input{margin-top:5px}
 button,summary,select{cursor:pointer;font-weight:550}
 button:hover,button[aria-pressed=true]{border-color:var(--accent);background:var(--tint);color:var(--accent)}
 button:disabled{opacity:.55;cursor:default}
 :focus-visible,svg g[data-id]:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
 .primary{color:var(--paper);background:var(--accent);border-color:var(--accent)}
 main{display:grid;grid-template-columns:minmax(0,1fr) clamp(350px,30vw,485px);min-height:0;flex:1}
 .canvas{display:flex;flex-direction:column;min-width:0}
 .controls{padding:12px 18px;border-bottom:1px solid var(--line);background:var(--paper)}
 #chart{max-width:min(435px,100%);flex:1 1 230px}
 #kinds{gap:4px}#kinds button,nav button{border-color:transparent;white-space:nowrap}
 .viewport{min-height:0;flex:1;position:relative;overflow:hidden;background-image:radial-gradient(var(--line) .8px,transparent .8px);background-size:22px 22px}
 #stage{position:absolute;inset:0;width:100%;height:100%;touch-action:none;user-select:none;cursor:grab}
 #stage:active{cursor:grabbing}
 #stage [data-id]{cursor:pointer}
 #stage .selected rect,#stage [data-id]:focus rect{stroke:var(--ok);stroke-width:3px}#stage g.selected text:first-of-type{fill:var(--ok)}
 #stage .selected polyline,#stage [data-id]:hover polyline{stroke:var(--accent);stroke-width:2.6px}
 #stage [data-id]:hover rect{stroke:var(--accent)}
 footer{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:10px 18px;border-top:1px solid var(--line);background:var(--paper)}
 #diagramName{font-weight:650}footer>div:first-child{min-width:0}
 #caption,#diagramName{overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
 footer .row{flex-wrap:nowrap;flex-shrink:0}footer button{min-width:37px}
 aside{border-left:1px solid var(--line);background:var(--paper);min-height:0;display:flex;flex-direction:column;min-width:0}
 nav{border-bottom:1px solid var(--line);padding:12px 12px;gap:3px;flex-wrap:nowrap;overflow:auto}
 #side{padding:13px 18px 30px;overflow:auto;flex:1;overscroll-behavior:contain}
 article,.entry{padding:10px 0;border-bottom:1px solid var(--line)}
 article p{color:var(--sub);margin-top:5px}
 details{border-top:1px solid var(--line);margin:10px 0}
 details:first-child{border-top:0;margin-top:0}
 summary{padding:10px 0;font-weight:650}
 details article{background:var(--bg);padding:10px 12px}
 details article:first-of-type{border-radius:8px 8px 0 0}
 details article:last-of-type{border:0;border-radius:0 0 8px 8px}
 .row>select,.row>input{flex:1;width:0}
 #state{color:var(--accent);font-size:22px;margin:8px 0 0}
 #clock{margin-bottom:12px}
 #question,#notice:not(:empty){background:var(--soft);color:var(--warm);margin:8px 0;padding:12px;border-radius:8px}
 #question p{margin-bottom:10px}
 #arguments{margin-bottom:8px}
 #play,#step,#restart{flex:1}
 #unit{width:100%;margin-top:6px}
 .value{justify-content:space-between;overflow-wrap:anywhere;border-bottom:1px solid var(--line);padding:7px 0}
 .entry{font-size:13px;padding:7px 0}
 #results [data-status=pass]{color:var(--ok)}#results [data-status=fail]{color:var(--warm)}
 #at{font-variant-numeric:tabular-nums;color:var(--sub)}
 .log-line{text-align:left;width:100%;margin-top:6px;overflow-wrap:anywhere}
 @media(max-width:850px){
   body{height:auto;min-height:100dvh}main{display:flex;flex-direction:column}
   .canvas{height:58dvh;min-height:380px}aside{border:0;border-top:1px solid var(--line)}
   header{padding:10px 14px}h1{font-size:17px}.controls{padding:8px 12px;gap:6px}
   #side{overflow:visible;padding:12px 15px 32px}
   #kinds{width:100%;flex-wrap:nowrap;overflow:auto}#chart{max-width:none}
   #kinds button,nav button{padding:6px 9px;flex-grow:1;font-size:13px}
   nav{padding:8px;position:sticky;top:0;background:var(--paper);z-index:2}footer{padding:7px 12px}
   button,select,input{min-height:40px}input,select{font-size:16px}
 }
 `;
  const player = `
 <div id="panel-live">
   <p class="muted">推演只在本页生效。重启后恢复初始值。</p>
   <label>测试场景<select id="scene"></select></label>
   <div class="row"><select id="actor" aria-label="推演对象"></select><select id="solution" aria-label="运行方案"></select></div>
   <h2 id="state"></h2><p class="muted" id="clock"></p>
   <div class="row"><button id="play" class="primary">播放</button><button id="step">单步</button><button id="restart">重启</button></div>
   <select id="unit" aria-label="单步方式"><option value="time">推进 1 秒</option><option value="operation">一个操作</option><option value="event">下个事件</option><option value="decision">一轮决策</option><option value="transition">下次转换</option></select>
   <div id="notice" role="alert"></div>
   <div id="question" hidden><p id="ask"></p><div class="row"><button id="yes">成立</button><button id="no">不成立</button></div></div>
   <div id="eventBox"><label for="event">可注入的事件</label><div class="row"><select id="event"></select><button id="inject">发送</button></div><div id="arguments"></div></div>
   <div id="parameterBox"><label>临时参数<select id="parameter"></select></label><div class="row"><input id="value" aria-label="临时值"><button id="apply">应用</button></div></div>
   <div id="testBox"><details><summary>随附用例</summary><p class="muted">按用例原始设置独立运行，不采用本次临时输入。</p><button id="tests">运行随附用例</button><div id="results" role="status"></div></details></div>
   <details open><summary>决策解释</summary><div id="decisions"></div></details>
   <details open><summary>变量与参数</summary><div id="vars"></div></details>
 </div>`;
  const escape = (value) =>
    String(value ?? '').replace(
      /[&<>"']/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
    );
  function readerFile(a, graphs, sections) {
    const live = !!a.simulation.scenes.length;
    const data = JSON.stringify({ a, graphs, sections, live }).replaceAll('<', '\\u003c');
    const nonce = B.id().replaceAll('-', '');
    const modules = live ? [...L.readerModules, L.pathQuery, ...B.readerModules, B.caseModule] : [];
    const runtime = modules.map((fn) => '(' + fn.toString() + ')();').join('\n');
    const setup = live
      ? 'const K={esc:' +
        escape.toString() +
        '};window.WorkspaceIO={canonical:' +
        window.WorkspaceIO.canonical.toString() +
        '};' +
        runtime +
        '\nwindow.SB.plain=' +
        B.plain.toString() +
        ';'
      : '';
    const style = Object.entries(B.plate.themes[a.theme])
      .map(([k, v]) => '--' + k + ':' + v)
      .join(';');
    const title = B.plate.esc(a.name);
    return `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'nonce-${nonce}'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'">
<title>${title} · 行为设计</title><style>:root{${style};color-scheme:${a.theme}}${css}</style></head><body>
<header><div><h1>${title}</h1><p class="muted">${a.behavior.behaviorPlans.length} 份方案 · ${graphs.length} 张图表 · ${live ? '交互推演版' : '设计浏览版'}</p></div><span class="muted">只读交付稿</span></header>
<main><section class="canvas"><div class="controls"><select id="chart" aria-label="切换图表"></select><div id="kinds" class="row"></div></div>
<div class="viewport"><svg id="stage" tabindex="0" role="group" aria-label="行为图表，可拖动或双指缩放"><g id="graph"></g></svg></div>
<footer><div><p id="diagramName"></p><p class="muted" id="caption"></p></div><div class="row"><button id="minus" aria-label="缩小">−</button><button id="zoom" title="适应全图">100%</button><button id="plus" aria-label="放大">＋</button></div></footer>
</section><aside><nav aria-label="内容">${live ? '<button data-tab="live">推演</button>' : ''}<button data-tab="details">详情</button><button data-tab="params">参数与关联</button>${a.records.length ? '<button data-tab="replay">回看</button>' : ''}<button data-tab="docs">说明</button></nav>
<div id="side"><div id="panel-details"><div id="info"></div></div><div id="panel-params"><div id="params"></div></div>
<div id="panel-replay" hidden><label>推演记录<select id="record"></select></label><div class="row"><button id="playRecord">播放</button><span id="at"></span></div><input type="range" id="time" min="0" step="1" aria-label="回看记录"><div id="log"></div></div>
${live ? player : ''}<div id="panel-docs"><div id="docs"></div></div></div></aside></main>
<noscript>请在启用 JavaScript 的浏览器中打开这份离线交付稿。</noscript>
<script type="application/json" id="data">${data}</script><script nonce="${nonce}">'use strict';
${setup}
(${B.readBehavior.toString()})();
</script></body></html>`;
  }
  B.readerFile = readerFile;
})();

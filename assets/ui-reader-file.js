'use strict';
(() => {
  const U = window.UID,
    { esc } = K;
  function readerData(pkg) {
    const { opt, state, frames, integrations, problems, checks, result } = pkg;
    const displays = frames.map((f) => {
      const out = U.strip(f, ['context', 'rows', 'layers', 'bindings', 'background']);
      out.worlds = f.worlds.map((m) => {
        if (!opt.embed || m.error) return m;
        const r = U.find(state.uiDesign.uiWorlds, m.id);
        if (r.mode !== 'map') return m;
        const a = f.rows.find(({ a }) => a.worldId === r.id)?.a;
        const walk = U.worldView(f.context, r);
        return { ...m, terrain: U.captureTerrain(walk, m, r, a?.w || 320, a?.h || 320) };
      });
      return out;
    });
    const design = U.designData(state, true);
    return U.readable({
      name: opt.name,
      mode: opt.mode,
      safe: opt.safe,
      hits: opt.hits,
      background: opt.background,
      instructions: opt.notes,
      design,
      controls: state.controls,
      items: state.items,
      groups: state.groups,
      frames: displays,
      result,
      checks,
      integrations,
      problems
    });
  }
  function readerFile(pkg) {
    U.check(pkg.frames.length, '没有可走查的画面，请先补齐情境');
    const data = JSON.stringify(readerData(pkg)).replaceAll('<', '\\u003c');
    const nonce = U.uid().replaceAll('-', ''),
      title = esc(pkg.opt.name);
    const L = window.LD;
    // Only functions shipped with this build are executable. The project is inert JSON.
    const code = U.readerModules.map((fn) => '(' + fn.toString() + ')();').join('\n');
    const setup = `'use strict';
      const K={esc:${esc.toString()},touch:{types:[]},describe:(...args)=>window.UID.controlAction(...args)};
      const L=window.LD={camera:${L.camera.toString()},box:${L.box.toString()},dist:${L.dist.toString()},heading:${L.heading.toString()}};
      ${code}
      const U=window.UID;
      U.frameContext=${U.frameContext.toString()};
      (${U.readOnlyViewer.toString()})();`;
    return `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'nonce-${nonce}'; style-src 'unsafe-inline'; img-src data: blob:; media-src data:; font-src data:; base-uri 'none'; form-action 'none'">
<title>${title} · Kapsule</title><style>${U.readerStyle}</style></head>
<body>
<header><span class="brand" aria-hidden="true"></span><h1>${title}</h1><small>${pkg.opt.mode === 'formal' ? '正式交付' : '草稿'} · 离线走查</small><button id="theme">浅色</button><button id="full">全屏</button></header>
<main>
  <section id="preview">
    <div id="options">
      <select id="scene" aria-label="交付画面"></select>
      <select id="device" aria-label="画面设备"></select>
      <button id="rotate" aria-pressed="false">旋转</button>
      <select id="input" aria-label="输入方式"><option value="touch">触屏</option><option value="keyboard">键鼠</option><option value="gamepad">手柄</option></select>
    </div>
    <div id="surface"><div id="stage" tabindex="0" role="group" aria-label="可操作的游戏画面"></div></div>
    <footer>
      <div class="buttons"><button id="play">播放</button><button id="tick">前进 0.1 秒</button><button id="undo">上一步</button><button id="reset">重置</button><span id="clock"></span><span id="size"></span></div>
      <div class="state"><span id="status" role="status"></span><span id="holding"></span></div>
    </footer>
  </section>
  <aside>
    <nav aria-label="走查面板"><button data-panel="walk" aria-pressed="true">操作</button><button data-panel="rules">规则</button><button data-panel="review">复核</button></nav>
    <div id="scroll">
      <section id="walk">
        <h2>当前画面</h2><div id="stack"></div>
        <div id="decision"></div>
        <div id="events"><h2>模拟游戏事件</h2><div class="row"><select id="event" aria-label="游戏事件"></select><button id="send">触发</button></div></div>
        <div id="values"><h2>模拟读数</h2><div class="row"><select id="display" aria-label="显示数据"></select><input id="reading" aria-label="当前值" title="可输入当前值或百分比"><button id="change">应用</button></div></div>
        <h2>焦点导航</h2><div id="pad"></div><p class="tip">用方向键移动，Enter 确认，Esc 返回。点击画面也能操作。</p>
        <div id="practice"></div>
        <details><summary>画面和声音</summary><div class="checks">
          <label><input type="checkbox" id="safe">安全区</label><label><input type="checkbox" id="hits">触控范围</label>
          <label><input type="checkbox" id="gentle">减弱刺激</label><label><input type="checkbox" id="captions">字幕</label>
          <label><input type="checkbox" id="audio">试听声音</label>
        </div><p id="sound"></p></details>
        <h2>操作记录</h2><div id="history"></div>
      </section>
      <section id="info" hidden></section>
    </div>
  </aside>
</main>
<noscript>请在启用 JavaScript 的浏览器中打开这份交互稿。</noscript>
<script type="application/json" id="data">${data}</script><script nonce="${nonce}">${setup}</script></body></html>`;
  }
  Object.assign(U, { readerData, readerFile });
})();

'use strict';
(() => {
  const { ui, esc, button, choice, platforms, context, ports } = K;
  const styles = `
    .plate{fill:var(--panel,#fff);stroke:var(--line,#98a6ba);stroke-width:1.5}
    .plate text{fill:var(--ink,#182337);stroke:none;font-family:system-ui,sans-serif;text-anchor:middle;dominant-baseline:central;font-weight:550}
    .plate .shell{fill:var(--shell,#e4e9f3)}
    .plate .occupied{stroke:var(--tint);fill:var(--pale);stroke-width:2}
    .plate .callout path{stroke-width:1.2;pointer-events:none}
  `;
  function device(c, p) {
    const s = c.settings;
    const doc = new DOMParser().parseFromString(K.devices[p](c), 'image/svg+xml');
    const svg = doc.documentElement;
    if (svg.localName !== 'svg') throw Error('设备图内容无效');
    svg.setAttribute('class', 'plate');
    const style = doc.createElementNS(svg.namespaceURI, 'style');
    style.textContent = styles;
    svg.prepend(style);
    for (const el of svg.querySelectorAll('[data-key]')) {
      const key = el.dataset.key;
      const matches = c.rows.filter((r) => r.platform === p && r.keys.some((k) => K.physical(p, k) === key));
      el.setAttribute('data-ids', JSON.stringify([...new Set(matches.flatMap((r) => r.targets))]));
      if (!matches.length) continue;
      const ink = K.color(c, matches[0].targets[0]);
      el.classList.add('occupied');
      el.style.setProperty('--tint', ink);
      el.style.setProperty('--pale', s.background === '深色' ? '#263953' : '#e4edff');
      const tip = doc.createElementNS(svg.namespaceURI, 'title');
      tip.textContent = matches
        .map((r) => K.position(c, r) + ' · ' + K.describe(c, r) + ' · ' + K.summary(c, r))
        .join('\n');
      el.append(tip);
    }
    K.mark(c, svg, p);
    return new XMLSerializer().serializeToString(svg);
  }
  function contexts(opts) {
    const c = K.ctx;
    const settings = {
      plan: opts.plan,
      model: ui.model,
      layout: ui.layout,
      density: opts.density,
      editing: false,
      background: opts.background,
      hideBackground: !opts.backdrop,
      shoulders: ui.shoulders
    };
    if (opts.helpers)
      for (const k of [
        'heat',
        'fingerLayer',
        'safe',
        'hit',
        'reach',
        'occlusion',
        'protect',
        'overlap',
        'guides',
        'phase'
      ])
        settings[k] = ui[k];
    const base = context(c.state, settings);
    return (opts.scene === '*' ? ['', ...base.scheme.scenes.map((s) => s.id)] : [opts.scene]).map((scene) =>
      context(c.state, { ...settings, scene })
    );
  }
  function fields(c, all = true, visual = true) {
    return (
      choice(
        'plan',
        '控制方案',
        c.controls.plans.map((p) => [p.id, p.name]),
        c.scheme.id
      ) +
      choice(
        'scene',
        '场景',
        [['*', '全部场景'], ['', '通用'], ...c.scheme.scenes.map((s) => [s.id, s.name])],
        all ? '*' : c.scene
      ) +
      choice('platform', '设备', [['*', '三端并排'], ...Object.entries(platforms)], '*') +
      (visual
        ? choice('density', '标注密度', ['精简', '标准', '详细'], ui.density || '标准') +
          '<label><input type="checkbox" name="backdrop" checked> 包含底图</label>' +
          '<label><input type="checkbox" name="helpers"> 包含当前开启的辅助层</label>'
        : '')
    );
  }
  function watch(f) {
    f.elements.plan.onchange = () => {
      const p = K.ctx.controls.plans.find((p) => p.id === f.elements.plan.value);
      f.elements.scene.innerHTML = K.options(
        [['*', '全部场景'], ['', '通用'], ...p.scenes.map((s) => [s.id, s.name])],
        '*'
      );
    };
    return f;
  }
  const selectedPorts = (opts) => (opts.platform === '*' ? ports : [opts.platform]);
  const caption = (c, p) =>
    platforms[p] +
    ' · ' +
    (p === 'gamepad'
      ? c.settings.model
      : p === 'keyboard'
        ? c.settings.layout || '104 键'
        : K.touch.screen(c).id);
  function frame(c, list) {
    const table = K.ordered(c)
      .map((n) => {
        const cells = list
          .map((p) => {
            const { rows, status } = K.cell(c, n.id, p);
            const detail = rows.map((r) =>
              esc(
                K.position(c, r) +
                  ' · ' +
                  K.describe(c, r) +
                  ' · ' +
                  K.summary(c, r) +
                  ' · ' +
                  r.source +
                  ' · 优先级 ' +
                  r.priority
              )
            );
            return '<td>' + (status === '不适用' ? status : detail.join('<br>') || status) + '</td>';
          })
          .join('');
        return (
          '<tr data-id="' +
          esc(n.id) +
          '"><th><button>' +
          esc(c.title(n.id)) +
          '</button></th>' +
          cells +
          '</tr>'
        );
      })
      .join('');
    return (
      '<div class="devices">' +
      list
        .map(
          (p) => '<div data-device="' + p + '"><h3>' + esc(caption(c, p)) + '</h3>' + device(c, p) + '</div>'
        )
        .join('') +
      '</div><p class="info" aria-live="polite">点选设备或矩阵，查看同一胶囊的三端输入。</p><table><thead><tr><th>胶囊</th>' +
      list.map((p) => '<th data-col="' + p + '">' + platforms[p] + '</th>').join('') +
      '</tr></thead><tbody>' +
      table +
      '</tbody></table>'
    );
  }
  // This isolated viewer has no editor scripts, application data store or network dependencies.
  function viewer() {
    const scenes = [...document.querySelectorAll('section')];
    const select = document.querySelector('#mapping select');
    select.onchange = () => scenes.forEach((el, i) => (el.hidden = i !== select.selectedIndex));
    document.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-view]');
      if (btn) {
        for (const el of document.querySelectorAll('[data-device]'))
          el.hidden = !!btn.dataset.view && el.dataset.device !== btn.dataset.view;
        for (const item of document.querySelectorAll('[data-view]'))
          item.setAttribute('aria-pressed', item === btn);
        return;
      }
      const target = e.target.closest('[data-ids],tr[data-id]');
      if (!target) return;
      const ids = target.dataset.id ? [target.dataset.id] : JSON.parse(target.dataset.ids);
      const pane = target.closest('section');
      for (const el of pane.querySelectorAll('[data-ids]'))
        el.classList.toggle(
          'active',
          JSON.parse(el.dataset.ids).some((id) => ids.includes(id))
        );
      for (const row of pane.querySelectorAll('tr[data-id]'))
        row.classList.toggle('active', ids.includes(row.dataset.id));
      pane.querySelector('.info').textContent =
        target.querySelector('title')?.textContent || target.textContent || '未绑定';
    });
    document.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && ['s', 'd', 'z', 'y'].includes(e.key.toLowerCase())) e.preventDefault();
    });
  }
  // Standalone viewer. Only the selected surfaces and the loop navigation data travel with it.
  function browse(c, step, branchLabel) {
    const $ = (s) => document.querySelector(s);
    const tabs = [...document.querySelectorAll('[data-page]')];
    function open(page) {
      for (const t of tabs) {
        const chosen = t.dataset.page === page;
        t.setAttribute('aria-pressed', chosen);
        $('#' + t.dataset.page).hidden = !chosen;
      }
    }
    tabs.forEach((t) => (t.onclick = () => open(t.dataset.page)));
    open(tabs[0].dataset.page);
    const graph = $('#graph svg');
    for (const svg of document.querySelectorAll('main>svg')) {
      const original = svg.getAttribute('viewBox');
      svg.parentElement.querySelector('.fit').onclick = () => svg.setAttribute('viewBox', original);
      svg.onwheel = (ev) => {
        ev.preventDefault();
        const { x, y, width, height } = svg.viewBox.baseVal;
        const p = new DOMPoint(ev.clientX, ev.clientY).matrixTransform(svg.getScreenCTM().inverse());
        const k = ev.deltaY < 0 ? 0.85 : 1 / 0.85;
        svg.setAttribute(
          'viewBox',
          [p.x + (x - p.x) * k, p.y + (y - p.y) * k, width * k, height * k].join(' ')
        );
      };
      svg.onpointerdown = (ev) => {
        if (ev.target.closest('[data-ref]')) return;
        const { x, y, width, height } = svg.viewBox.baseVal,
          s = svg.getScreenCTM().a;
        svg.setPointerCapture(ev.pointerId);
        svg.onpointermove = (m) =>
          svg.setAttribute(
            'viewBox',
            [x + (ev.clientX - m.clientX) / s, y + (ev.clientY - m.clientY) / s, width, height].join(' ')
          );
        svg.onlostpointercapture = () => (svg.onpointermove = null);
      };
    }
    if (!c) return;
    let loop = c.loops[0],
      w = null,
      focus = false;
    const controls = $('#steps');
    function render() {
      controls.replaceChildren();
      function button(t, click, active, disabled = false) {
        const b = document.createElement('button');
        b.textContent = t;
        b.onclick = click;
        if (active != null) b.setAttribute('aria-pressed', active);
        b.disabled = disabled;
        controls.append(b);
      }
      for (const l of c.loops)
        button(
          l.name,
          () => {
            loop = l;
            w = null;
            focus = true;
            render();
          },
          loop === l
        );
      if (!loop) {
        controls.textContent = '暂无环路';
        return;
      }
      button(
        '聚焦',
        () => {
          focus = !focus;
          render();
        },
        focus
      );
      const go = (cmd, id) => {
        w = step(c, loop, w, cmd, id);
        focus = true;
        render();
        if (!w) controls.append(' 此环路尚未设置有效起点。');
      };
      button(w ? '重新开始' : '开始走查', () => go('restart'));
      if (w) {
        button('← 后退', () => go('back'), null, w.history.length === 1);
        button('前进 →', () => go('next'), null, !w.choices.length);
        button('结束', () => {
          w = null;
          render();
        });
        controls.append(w.complete ? ' 已完成一轮 ' : w.choices.length ? ' ' : ' 已到终点 ');
        for (const f of w.choices)
          button(branchLabel(w, f, c.phases.find((p) => p.id === f.to).name), () => go('next', f.id));
      }
      for (const el of document.querySelectorAll(
        '#cycle [data-phase],#cycle [data-flow],#cycle [data-label]'
      )) {
        const d = el.dataset;
        el.style.opacity =
          focus && !(loop.phases.includes(d.phase) || loop.flows.includes(d.flow || d.label)) ? 0.15 : 1;
        el.classList.toggle('current', !!w && d.phase === w.at);
      }
    }
    document.addEventListener('keydown', (ev) => {
      if (!w || $('#cycle').hidden || !['ArrowRight', 'ArrowLeft'].includes(ev.key)) return;
      ev.preventDefault();
      w = step(c, loop, w, ev.key === 'ArrowRight' ? 'next' : 'back');
      render();
    });
    if (graph) {
      const counters = new Map();
      for (const ref of document.querySelectorAll('#cycle [data-ref]')) {
        const system = ref.dataset.ref === 'system',
          key = system ? 'system' : 'owner';
        const matches = [...graph.querySelectorAll('[data-' + key + ']')].filter(
          (el) => el.dataset[key] === ref.dataset.id
        );
        if (!matches.length) continue;
        ref.style.cursor = 'pointer';
        ref.onclick = () => {
          open('graph');
          const idx = counters.get(ref) || 0,
            target = matches[idx % matches.length];
          counters.set(ref, idx + 1);
          for (const g of graph.querySelectorAll('.current')) g.classList.remove('current');
          target.classList.add('current');
          const b = target.getBBox(),
            t = target.parentNode.transform.baseVal.getItem(0).matrix;
          graph.setAttribute(
            'viewBox',
            [b.x + t.e - 84, b.y + t.f - 84, b.width + 168, b.height + 168].join(' ')
          );
        };
      }
    }
    render();
  }
  function html(opts) {
    const contextsList = contexts(opts),
      list = selectedPorts(opts),
      c = contextsList[0];
    const state = c.state;
    if (!opts.cycle && !opts.mapping && !opts.graph) throw Error('至少选择一个工作区');
    const loopData = opts.cycle ? JSON.stringify(state.cycle).replaceAll('<', '\\u003c') : 'null';
    const tabs = [
      ['mapping', '操作映射'],
      ['cycle', '核心循环'],
      ['graph', '关系画布']
    ].filter(([k]) => opts[k]);
    return `<!doctype html><html lang="zh-Hans"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'">
    <title>${esc(c.state.meta.title)}</title><style>
    *{box-sizing:border-box}body{margin:0 auto;max-width:1800px;background:#f4f6fa;color:#202d42;font:14px/1.6 system-ui;padding:20px}
    header,.devices{display:flex;gap:12px;align-items:center}header{flex-wrap:wrap}header strong{font-size:18px;margin-right:auto}
    .devices{margin:20px 0}.devices>div{background:white;border-radius:12px;text-align:center;flex:1;min-width:0;padding:12px}
    .devices>div>svg{width:100%;height:43vh} table{background:white;width:100%;border-collapse:collapse}th,td{padding:10px;border:1px solid #e1e6ef;overflow-wrap:anywhere}
    button,select{padding:7px 12px;border:1px solid #d7ddea;border-radius:7px;background:white;color:inherit}
    button:disabled{opacity:.45}button:focus-visible{outline:2px solid currentColor}button{overflow-wrap:anywhere}nav strong,header strong{overflow-wrap:anywhere}
    [data-ids],button:enabled,tr[data-id]{cursor:pointer}tr.active,button[aria-pressed=true]{background:#dbeafe;color:#1d4ed8}
    .plate .active{stroke:#2563eb;stroke-width:4;filter:drop-shadow(0 1px 3px #2563eb66)}
    .info{white-space:pre-wrap} @media(max-width:720px){.devices{display:block}.devices>div>svg{height:28vh}}
    main>svg{display:block;width:100%;height:75vh;touch-action:none;background:white}
    .current>:first-child{stroke:#ea580c;stroke-width:4}#steps,nav{display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin:10px 0}
    </style><nav><strong>${esc(state.meta.title)} · 只读</strong>${tabs.map(([k, t]) => '<button data-page="' + k + '">' + t + '</button>').join('')}</nav>
    ${
      opts.mapping
        ? `<main id="mapping"><header><strong>${esc(c.scheme.name)}</strong>
    <select aria-label="场景">${contextsList.map((x) => '<option>' + esc(K.sceneName(x.scheme, x.scene)) + '</option>').join('')}</select>
    <button data-view="" aria-pressed="true">总览</button>${list.map((p) => '<button data-view="' + p + '">' + platforms[p] + '</button>').join('')}</header>
    ${contextsList.map((ctx, i) => '<section ' + (i ? 'hidden' : '') + '>' + frame(ctx, list) + '</section>').join('')}
    </main><script>(${viewer.toString()})()</script>`
        : ''
    }
    ${opts.cycle ? '<main id="cycle"><div id="steps"></div><button class="fit">适应画布</button>' + K.projectView.cycleSvg() + '</main>' : ''}
    ${opts.graph ? '<main id="graph"><button class="fit">适应画布</button>' + (K.projectView.graphSvg() || '暂无画布实例') + '</main>' : ''}
    <script>(${browse.toString()})(${loopData},${K.walkStep.toString()},${K.branchLabel.toString()})</script></html>`;
  }
  function present(source) {
    const d = document.createElement('dialog');
    d.className = 'viewer';
    d.innerHTML =
      '<button class="text-btn">退出展示</button><iframe title="只读展示" sandbox="allow-scripts"></iframe>';
    d.querySelector('iframe').srcdoc = source;
    d.querySelector('button').onclick = () => d.close();
    d.onclose = () => {
      if (document.fullscreenElement === d.firstChild) document.exitFullscreen();
      d.remove();
    };
    document.body.append(d);
    d.showModal();
    const wrapper = document.createElement('div');
    wrapper.className = 'viewer-body';
    wrapper.append(...d.childNodes);
    d.append(wrapper);
    wrapper.requestFullscreen?.().catch(() => {});
  }
  K.actions.share = () => {
    const fromMapping = !document.querySelector('#mapping-area').hidden;
    if (!fromMapping) K.ctx = context(K.projectView.get());
    const areas = [
      ['mapping', '操作映射'],
      ['graph', '关系画布'],
      ['cycle', '核心循环']
    ]
      .map(
        ([k, t]) =>
          `<label><input type="checkbox" name="${k}" ${!fromMapping || k === 'mapping' ? 'checked' : ''}> ${t}</label>`
      )
      .join('');
    const form = watch(
      K.form(
        '只读展示',
        '<fieldset class="share-areas"><legend>展示工作区</legend>' +
          areas +
          '</fieldset><div class="share-mapping">' +
          fields(K.ctx) +
          '</div>',
        (v, cmd) => {
          try {
            const source = html(v);
            if (cmd === 'present') present(source);
            else
              K.archive.download(
                K.ctx.state.meta.title + '-展示.html',
                new Blob([source], { type: 'text/html;charset=utf-8' })
              );
          } catch (e) {
            return e.message;
          }
        },
        [
          ['present', '进入展示'],
          ['html', '下载离线 HTML']
        ]
      )
    );
    form.querySelector('.share-areas').onchange = () => {
      form.querySelector('[role=alert]').textContent = '';
      form.querySelector('.share-mapping').hidden = !form.elements.mapping.checked;
    };
  };
  K.panels.push(() => K.$('#checks .map-row').insertAdjacentHTML('beforeend', button('share', '只读展示')));
  K.output = { device, contexts, fields, watch, selectedPorts, caption, html };
})();

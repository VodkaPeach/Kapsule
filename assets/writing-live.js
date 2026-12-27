'use strict';
(() => {
  const G = window.GW,
    { btn, esc, actions, select, stamp, status, when, revName } = G.ui;
  const related = (c, name) => G.related(c.idx, name, c.s.id);
  const empty = { settings: {}, env: { values: {} } };
  function liveInputs(c) {
    const source = c.s.preview || empty;
    return { settings: G.layoutSettings(source.settings), env: G.environment(source.env) };
  }
  function liveRevision(c, text) {
    const r =
      c.s.view === 'review'
        ? c.r
        : c.s.view === 'write'
          ? G.working(c.idx, c.s.id, c.lang, c.s.variant)
          : c.r || G.candidate(c, c.e) || c.formal() || c.latest();
    if (text == null && c.s.view === 'write') text = c.writeField()?.value;
    if (text == null) return r;
    return { entryId: c.s.id, lang: c.lang, variant: c.s.variant, ...r, text };
  }
  function renderPanel(c, text) {
    const { settings, env } = liveInputs(c);
    const rev = liveRevision(c, text),
      selected = c.idx.revisions.get(c.s.previewRevision);
    const r = selected?.entryId === c.s.id ? selected : rev;
    if (!r && c.lang !== c.w.language) {
      const preview = G.languagePreview?.(c.p, c.s.id, c.lang, c.s.variant);
      if (preview?.fallback)
        return `<p class="gw-warn">${esc(preview.label)}</p>${G.previewBlock(c, preview.revision, settings, env)}`;
    }
    if (!r) return '<p>写下正文后可查看预览。</p>';
    const formal = c.idx.formal(r.entryId, r.lang, r.variant);
    const compare = c.s.previewCompare && formal && (formal.id !== r.id || formal.text !== r.text);
    return `<h3>${selected === r ? esc(revName(c.idx, r)) : c.s.view === 'write' ? '正在编辑' : esc(stamp(r) + ' ' + status(c.idx, r))}${formal && (formal.id !== r.id || formal.text !== r.text) ? btn('compare-preview', c.s.previewCompare ? '收起对照' : '对照正式稿') : ''}</h3>${G.previewBlock(c, r, settings, env)}${compare ? '<h3>正式稿 ' + stamp(formal) + '</h3>' + G.previewBlock(c, formal, settings, env, { compare: true }) : ''}`;
  }
  function livePanel(c) {
    const v = related(c, 'variables'),
      versions = related(c, 'variants'),
      s = c.s,
      rows = c.idx.all(c.e.id);
    const active = c.s.view === 'review' && c.r ? c.r.variant : c.s.variant;
    const forms = [
      ['default', '标准'],
      ...versions.filter((a) => a.key !== 'default').map((a) => [a.key, a.name])
    ];
    const current = versions.find((a) => a.key === active);
    const proofs =
      c.w.proofs?.filter((x) => x.type === 'device' && c.idx.usages.get(x.usageId)?.entryId === c.s.id) || [];
    const selector =
      rows.length > 1
        ? select(
            'preview-rev',
            '对照版本',
            [
              ['', '跟随当前稿'],
              ...rows
                .slice()
                .reverse()
                .map((r) => [
                  r.id,
                  revName(c.idx, r) +
                    ' · ' +
                    r.lang +
                    ' · ' +
                    (versions.find((v) => v.key === r.variant)?.name || '标准')
                ])
            ],
            s.previewRevision
          )
        : '';
    return `<div class="gw-section gw-live">${actions(btn('preview-settings', '设备与输入'), btn('preview-pin', s.previewPin ? '已固定' : '固定预览', '', '', 'aria-pressed="' + !!s.previewPin + '"'))}
   ${selector}<div data-live-preview></div>
   <div class="gw-live-tools"><h3>变量 ${btn('variable', '＋ 变量')}</h3>
   ${v.length ? v.map((a) => `<div class="gw-var">${btn('variable', '{' + a.name + '}', a.id)}<small>${esc(G.variableTypes[a.type])}</small>${s.view === 'write' && !s.reading ? btn('insert-var', '插入', a.id) : ''}</div>`).join('') : '<small>可引用玩家显示名、操作按键或动态数值。</small>'}
   <h3>表达版本 ${btn('expression', '＋ 表达')}</h3>
   ${actions(...forms.map(([k, t]) => btn('use-expression', t, k, '', 'aria-pressed="' + (active === k) + '"')), current ? btn('expression', '修改要求', current.id) : '')}
   ${current ? '<small>' + esc([current.device, current.media, current.limit ? current.limit + ' 字以内' : ''].filter(Boolean).join(' · ')) + '</small>' : ''}
   ${G.caseTools?.(c) || ''}
   <h3>实机对照</h3>${
     proofs.length
       ? proofs
           .slice(-4)
           .reverse()
           .map(
             (a) =>
               `<p>${esc(a.condition)} · ${esc(stamp(c.idx.revisions.get(a.revisionId)))} · ${a.passed ? '记录通过' : '未通过'}<br><small>${esc(a.revision)} · ${when(a.at)}</small></p>`
           )
           .join('')
       : '<small>暂无实机核验记录。排版按本机浏览器与字体测量。</small>'
   }
   ${actions(btn('proof-location', '查看交付核验'))}</div></div>`;
  }
  function update(c, text) {
    const node = c.right.querySelector('[data-live-preview]');
    if (!node || !c.e) return;
    try {
      const { settings } = liveInputs(c);
      node.innerHTML = renderPanel(c, text);
      const l = G.projectLayout(c.p, settings, node.querySelector('[data-rendered]')?.lang || c.lang);
      G.fitPreview(node, l);
      c.liveResize?.disconnect();
      let width = node.clientWidth;
      c.liveResize = new ResizeObserver(() => {
        const next = node.clientWidth;
        if (width === next) return;
        width = next;
        requestAnimationFrame(() => {
          if (node.isConnected) G.fitPreview(node, l);
        });
      });
      c.liveResize.observe(node);
    } catch (e) {
      node.textContent = e.message;
    }
  }
  function setup(c) {
    let frame;
    c.updatePreview = (text) => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => update(c, text));
    };
    c.area.addEventListener('click', (ev) => {
      const action = ev.target.closest('[data-enlarge]');
      if (!action) return;
      G.ui.dialog({
        title: '界面设计预览',
        content: '<div class="gw-zoom">' + action.previousElementSibling.outerHTML + '</div>',
        wide: true,
        submit: '',
        cancel: '关闭'
      });
    });
    c.right.addEventListener('change', (ev) => {
      if (ev.target.name === 'preview-rev') {
        c.s.previewRevision = ev.target.value;
        update(c);
      }
    });
    Object.assign(c.handlers, {
      'toggle-preview': () => {
        c.s.detail = c.s.detail === 'preview' ? 'context' : 'preview';
        c.s.previewRevision = '';
        if (c.s.detail !== 'preview') c.s.previewPin = false;
        c.draw();
        if (c.narrow) c.host.reveal('right');
      },
      'preview-pin': () => {
        c.s.previewPin = !c.s.previewPin;
        c.draw();
      },
      'compare-preview': () => {
        c.s.previewCompare = !c.s.previewCompare;
        update(c);
      },
      'proof-location': () => {
        c.s.deliveryTab = 'coverage';
        c.go('delivery');
      }
    });
  }
  const tool = (c) => btn('toggle-preview', c.s.detail === 'preview' ? '收起预览' : '预览');
  G.plugins.push({
    setup,
    draw(c) {
      c.liveResize?.disconnect();
      c.updatePreview();
    },
    reviewTools: tool
  });
  Object.assign(G, { livePanel, liveInputs, liveRevision, pluginTools: tool });
})();

'use strict';
(() => {
  const { ui, uid, esc, button, select, field, number, rect, circle, text, touch: T, update, redraw } = K;
  const { bars, backdrop, current } = window.UID.readerModule(() => {
    const { esc, touch: T, rect, circle, text } = K;
    const bars = ['血条', '体力', '能量'];
    T.hudTypes = [
      ...bars,
      '头像',
      '地图',
      '伤害数字',
      '任务提示',
      '状态',
      '准星',
      '对话框',
      '文字',
      '图片',
      '几何占位'
    ];
    const backdrop = c => window.UID.background(c.layout);
    const current = (c, n) => n && T.project(n, T.screen(c), false, c);
    const image = (url, x, y, w, h) =>
      `<image href="${esc(url)}" x="${x}" y="${y}" width="${w}" height="${h}" preserveAspectRatio="xMidYMid meet"/>`;
    T.background = (c, d) => {
      const b = window.UID.background(c.layout, true);
      if (!b || b.hidden || c.settings.hideBackground) return '';
      if (!c.controls.media?.[b.id]) return text(d.w / 2, 28, '缺少底图 · ' + c.controls.missing[b.id], 16);
      const size = b.scale / 100;
      return `<svg x="0" y="0" width="${d.w}" height="${d.h}" overflow="hidden" opacity="${b.alpha / 100}">
        <svg x="${b.x}" y="${b.y}" width="${d.w * size}" height="${d.h * size}" viewBox="${b.left} ${b.top} ${100 - b.left - b.right} ${100 - b.top - b.bottom}" preserveAspectRatio="none" overflow="hidden">
          <image width="100" height="100" href="${esc(c.controls.media[b.id])}" preserveAspectRatio="none"/></svg></svg>`;
    };
    const parts = T.parts;
    T.parts = (c, n) => {
      let out = parts(c, n);
      if (n.hud) {
        if (bars.includes(n.type))
          out +=
            '<g fill="#22c55e">' +
            rect(
              -n.w / 2,
              -n.h / 2,
              (n.w * Math.min(100, Math.max(0, parseFloat(n.sample) || 0))) / 100,
              n.h,
              n.radius
            ) +
            '</g>';
        if (n.type === '准星') out += '<path stroke="white" d="M-20 0h40M0 -20v40"/>';
        if (n.type === '地图' || n.type === '头像') out += circle(0, 0, Math.min(n.w, n.h) * 0.42, 'shell');
        if (n.sample) out += text(0, n.h * 0.28, n.sample, n.font * 0.8);
      }
      if (n.icon && c.controls.missing?.[n.icon]) out += text(0, -n.h / 3, '缺图', 11);
      if (n.icon && c.controls.media?.[n.icon]) out += image(c.controls.media[n.icon], -n.w * 0.43, -n.h * 0.43, n.w * 0.86, n.h * 0.86);
      return out;
    };
    return { bars, backdrop, current };
  });
  T.extraFields = (c, n) => (n.hud ? field('sample', '示例值 · 条形图用 0 至 100', n.sample) : '');
  T.afterStyle = (c, n, d) => {
    if (n.hud) n.sample = d.sample;
  };
  K.changes.hud = (type) => {
    if (!type) return;
    const c = K.ctx,
      d = T.screen(c),
      n = T.create(type, d.w / 2, d.h / 2);
    Object.assign(n, {
      hud: true,
      ref: { ...d },
      sample: bars.includes(type) ? '75' : '',
      w: bars.includes(type) ? 220 : 100,
      h: bars.includes(type) ? 44 : 100
    });
    update(() => {
      window.UID.add(c.layout, n, T.scope(c));
    });
    K.show('touch', null, n.id);
  };
  function collect(c) {
    const used = window.UID.mediaIds(c.state);
    for (const row of c.state.workbench?.images || [])
      for (const ref of row.links) if (ref.space === 'controls') used.add(ref.id);
    for (const key of ['media', 'missing', 'mediaNames'])
      for (const id in c.controls[key]) if (!used.has(id)) delete c.controls[key][id];
  }
  async function receive(file, icon = false) {
    const c = K.ctx,
      n = icon && T.owner(c, ui.key);
    if (!file) return;
    if (icon && (!n || T.blocked(c, [n], ['icon']))) return;
    if (icon ? current(c, n).locked : backdrop(c)?.locked) return K.toast('请先解锁');
    try {
      if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) throw Error('格式不支持');
      const data = await new Promise((resolve, reject) => {
        const f = new FileReader();
        f.onload = () => resolve(f.result);
        f.onerror = () => reject(f.error);
        f.readAsDataURL(file);
      });
      const img = new Image();
      img.src = data;
      await img.decode();
      if (K.ctx !== c || K.$('#mapping-area').hidden) return K.toast('工作区已变化，请重新导入');
      const previous = n ? current(c, n).icon : backdrop(c)?.id;
      const missing = c.controls.missing?.[previous];
      const id = missing ? previous : uid();
      update(() => {
        (c.controls.media ??= {})[id] = data;
        (c.controls.mediaNames ??= {})[id] = file.name || missing || id;
        delete c.controls.missing?.[id];
        if (n) T.store(n, { icon: id }, T.screen(c), c);
        else if (!missing)
          window.UID.setBackground(c.layout, {
            x: 0,
            y: 0,
            alpha: 65,
            scale: 100,
            left: 0,
            right: 0,
            top: 0,
            bottom: 0,
            ...backdrop(c),
            id
          });
        collect(c);
      });
    } catch (e) {
      K.toast('无法读取图片，请使用有效 PNG、JPG 或 WebP');
    }
  }
  const picker = document.createElement('input');
  picker.type = 'file';
  picker.id = 'image-file';
  picker.accept = 'image/png,image/jpeg,image/webp';
  picker.hidden = true;
  document.body.append(picker);
  K.actions.picture = (type) => {
    picker.value = '';
    picker.onchange = () => receive(picker.files[0], type === 'icon');
    picker.click();
  };
  K.actions.background = () => {
    const b = backdrop(K.ctx);
    if (b.locked) return K.toast('请先解锁');
    const f = K.form(
      '调整场景底图',
      '<div class="form-grid">' +
        Object.entries({
          x: '平移 X',
          y: '平移 Y',
          scale: '缩放 %',
          alpha: '透明度 %',
          left: '左裁剪 %',
          top: '上裁剪 %',
          right: '右裁剪 %',
          bottom: '下裁剪 %'
        })
          .map(([k, v]) => number(k, v, b[k], ['x', 'y'].includes(k) ? -10000 : k === 'scale' ? 1 : 0))
          .join('') +
        '</div>',
      (d) => {
        if (+d.left + +d.right >= 100 || +d.top + +d.bottom >= 100) return '裁剪后需要保留可见区域';
        update(() => {
          for (const k in d) b[k] = +d[k];
        });
      }
    );
    f.elements.alpha.max = 100;
  };
  K.actions.mediaToggle = (k) => {
    const c = K.ctx,
      n = T.owner(c, ui.key),
      b = backdrop(c);
    if (k === 'icon' && (!n || T.blocked(c, [n], ['icon']))) return;
    if (k === 'icon' ? current(c, n).locked : b.locked && k !== 'locked') return K.toast('请先解锁');
    update(() => {
      if (k === 'delete') window.UID.setBackground(c.layout, null);
      else if (k === 'icon') T.store(n, { icon: '' }, T.screen(c), c);
      else b[k] = !b[k];
      collect(c);
    });
  };
  const area = K.$('#mapping-area');
  area.addEventListener('dragover', (e) => {
    if (e.dataTransfer.types.includes('Files')) e.preventDefault();
  });
  area.addEventListener(
    'drop',
    (e) => {
      if (!e.dataTransfer.files.length) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (ui.view === 'touch') receive(e.dataTransfer.files[0]);
      else K.toast('请在触屏视图导入底图');
    },
    true
  );
  window.addEventListener('paste', (e) => {
    if (area.hidden || ui.view !== 'touch' || !e.clipboardData.files.length || K.$('dialog[open]')) return;
    e.preventDefault();
    receive(e.clipboardData.files[0]);
  });
  K.panels.push((c) => {
    if (ui.view !== 'touch') return;
    const b = backdrop(c),
      n = T.owner(c, ui.key);
    K.$('#map-bar').insertAdjacentHTML(
      'beforeend',
      select('hud', [['', '＋ HUD'], ...T.hudTypes], '', '') + button('picture', '导入底图', 'background')
    );
    const detail = K.$('#resource-detail');
    if (n)
      detail
        .querySelector('.node-tools')
        .insertAdjacentHTML(
          'beforeend',
          button('picture', '图标 / 图片', 'icon') + (current(c, n).icon ? button('mediaToggle', '移除图片', 'icon') : '')
        );
    if (b)
      detail.insertAdjacentHTML(
        'afterbegin',
        '<section>' +
          button('background', '调整底图') +
          button('mediaToggle', b.hidden ? '显示底图' : '隐藏底图', 'hidden') +
          button('mediaToggle', b.locked ? '解锁底图' : '锁定底图', 'locked') +
          button('mediaToggle', '删除底图', 'delete') +
          '</section>'
      );
  });
  Object.assign(T, { collect, backdrop });
})();

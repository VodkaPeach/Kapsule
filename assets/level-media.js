'use strict';
(() => {
  const L = window.LD;
  function install(e) {
    const { ui, actions } = e;
    async function imageFile(file, kind, p, replace) {
      const sc = e.sc;
      try {
        if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type))
          throw Error('请选择 PNG、JPEG 或 WebP 图片');
        const data = await new Promise((resolve, reject) => {
          const r = new FileReader();
          r.onload = () => resolve(r.result);
          r.onerror = () => reject(r.error);
          r.readAsDataURL(file);
        });
        const image = new Image();
        image.src = data;
        await image.decode();
        if (e.sc !== sc || !e.active()) throw Error('关卡已切换，请重新选择图片');
        const existing = sc.d.levelMedia.find((m) => m.data === data);
        const media = existing || { id: L.id(), name: file.name || '粘贴的图片', data };
        const save = (d) => {
          if (!existing) d.levelMedia.push(media);
        };
        if (replace) {
          e.edit((d) => {
            save(d);
            replace.imageId = media.id;
            if (replace.kind === 'instance') replace.display = 'image';
            if (replace.kind === 'background') replace.h = (replace.w * image.height) / image.width;
            delete replace.crop;
          }, '已替换图片');
          return;
        }
        const c = e.camera(),
          ratio =
            (Math.min(c.w / image.width, c.h / image.height) * (kind === 'background' ? 0.85 : 0.35)) / c.z;
        e.addObject(
          {
            kind,
            name: media.name,
            x: p?.[0] ?? c.x,
            y: p?.[1] ?? c.y,
            w: image.width * ratio,
            h: image.height * ratio,
            imageId: media.id,
            opacity: kind === 'background' ? 0.65 : 1,
            label: 'never'
          },
          save
        );
      } catch (error) {
        e.toast('图片未添加 · ' + error.message);
      }
    }
    function loadImage(kind, replace) {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'image/png,image/jpeg,image/webp';
      input.onchange = () => {
        if (input.files[0]) imageFile(input.files[0], kind, null, replace);
      };
      input.click();
    }
    window.addEventListener('paste', (ev) => {
      if (
        !e.active() ||
        !e.sc?.level ||
        document.querySelector('dialog[open]') ||
        ev.target.closest('input,textarea,[contenteditable=true]')
      )
        return;
      const files = ev.clipboardData.files;
      if (files?.[0]?.type.startsWith('image/')) {
        ev.preventDefault();
        imageFile(files[0], 'background');
      }
    });
    actions.image = () => loadImage('image');
    actions.background = () => loadImage('background');
    actions.replaceImage = () => {
      const o = e.editable()[0];
      if (o) loadImage(o.kind, o);
    };
    actions.crop = () => {
      const o = e.editable()[0];
      if (!o) return;
      const before = o.crop || [0, 0, 0, 0];
      L.form(
        '裁剪图片',
        L.note('从原图四边各裁去的百分比。填 0 可恢复。') +
          ['左', '上', '右', '下']
            .map((v, i) => L.field('side' + i, v, before[i] * 100, 'number', 'required min="0" max="99.99"'))
            .join(''),
        (d) => {
          const a = before.map((_, i) => +d['side' + i] / 100);
          if (a[0] + a[2] >= 1 || a[1] + a[3] >= 1) return '请保留一部分图片';
          const w = o.w / (1 - before[0] - before[2]),
            h = o.h / (1 - before[1] - before[3]);
          const dx = (w * (a[0] - a[2] - before[0] + before[2])) / 2,
            dy = (h * (a[1] - a[3] - before[1] + before[3])) / 2;
          const delta = L.rotate([dx * (o.flipX ? -1 : 1), dy * (o.flipY ? -1 : 1)], o.angle);
          e.edit(() =>
            Object.assign(o, {
              crop: a,
              w: w * (1 - a[0] - a[2]),
              h: h * (1 - a[1] - a[3]),
              x: o.x + delta[0],
              y: o.y + delta[1]
            })
          );
        },
        '应用裁剪'
      );
    };
    actions.calibrate = () => {
      const o = e.editable()[0];
      if (!o) return;
      ui.calibrate = o.id;
      e.tool('calibrate');
    };
    Object.assign(e, { loadImage, imageFile });
  }
  L.modules.push(install);
})();

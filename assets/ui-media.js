'use strict';
(() => {
  const U = window.UID,
    { esc, field, number, choice, $ } = K;
  const { line, grid, checkBox, note, rgb, list, button, bind, decide, B, selector, part, names, find } = U;
  const image = (a) => U.imageKinds.includes(a?.kind);
  const kinds = (a) => (image(a) ? U.imageKinds : a.kind === '字体' ? ['字体'] : U.fileKinds.slice(1));
  const mimeByExt = {
    png: 'image/png',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    webp: 'image/webp',
    woff: 'font/woff',
    woff2: 'font/woff2',
    otf: 'font/otf',
    ttf: 'font/ttf',
    wav: 'audio/wav',
    mp3: 'audio/mpeg',
    ogg: 'audio/ogg',
    m4a: 'audio/mp4',
    webm: 'audio/webm',
    aac: 'audio/aac',
    flac: 'audio/flac'
  };
  async function readFile(file) {
    const filename = file.name;
    const ext = filename.split('.').pop().toLowerCase();
    U.check(Object.hasOwn(mimeByExt, ext), '请选择图片、字体或声音文件');
    const mime = mimeByExt[ext];
    const data = await new Promise((resolve, reject) => {
      const f = new FileReader();
      f.onload = () => resolve(f.result.replace(/^data:[^,]+,/, 'data:' + mime + ';base64,'));
      f.onerror = () => reject(Error('文件读取失败'));
      f.readAsDataURL(file);
    });
    const options = { data, filename, name: filename.replace(/\.[^.]+$/, '') };
    if (mime.startsWith('image/')) {
      const pic = new Image();
      pic.src = data;
      await pic.decode();
      return { ...options, width: pic.naturalWidth, height: pic.naturalHeight, kind: '图片' };
    }
    if (mime.startsWith('font/')) {
      await new FontFace('UiImport', 'url("' + data + '")').load();
      return { ...options, kind: '字体' };
    }
    const audio = document.createElement('audio');
    const duration = await new Promise((resolve, reject) => {
      audio.onloadedmetadata = () => resolve(audio.duration);
      audio.onerror = () => reject(Error('无法读取声音文件，请检查格式'));
      audio.preload = 'metadata';
      audio.src = data;
      audio.load();
    });
    return { ...options, kind: '音效', ...(Number.isFinite(duration) ? { duration } : {}) };
  }
  function pickFile(accept, done, fail) {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = Object.entries(mimeByExt)
      .filter(([, v]) => accept.some((s) => v.startsWith(s)))
      .map(([ext]) => '.' + ext)
      .join(',');
    input.onchange = async () => {
      try {
        if (input.files[0]) await done(await readFile(input.files[0]));
      } catch (e) {
        fail(e.message || '无法读取文件，请检查类型和内容');
      }
    };
    input.click();
  }
  function readRegions(text, a) {
    return text.trim()
      ? text
          .trim()
          .split('\n')
          .map((line) => {
            const [name, ...values] = line.trim().split(/[,，]/);
            const [x, y, w, h] = values.map(Number);
            U.check(
              name.trim() &&
                values.length === 4 &&
                x >= 0 &&
                y >= 0 &&
                w > 0 &&
                h > 0 &&
                x + w <= a.width &&
                y + h <= a.height,
              '请按 名称，左，上，宽，高 填写，区域不能超出原图'
            );
            return { name: name.trim(), x, y, w, h };
          })
      : [];
  }
  Object.assign(U, { readFile, pickFile });
  U.editors.push((E) => {
    const { s, host, commit, main, row } = E;
    const assets = () => E.c.design.uiAssets;
    const byId = (id) => find(assets(), id);
    const options = (filter, none = '未关联') => [['', none], ...names(assets().filter(filter))];
    const font = (a) => a.kind === '字体';
    const src = (a) => U.fileFor(E.c.state, a);
    const media = (a, small = false) => {
      const data = a.data || src(a);
      if (!data) return '<small>缺文件</small>';
      if (image(a))
        return `<img class="ui-thumb${small ? '' : ' ui-asset-preview'}" draggable="false" alt="${esc(a.name)}" src="${esc(data)}">`;
      if (small) return U.icon(font(a) ? 'text' : 'wave');
      if (font(a))
        return `<span class="ui-font-sample" style="font-family:${a.id ? U.fontName(E.mapping, { fontId: a.id }) || 'inherit' : 'inherit'}">${esc(a.name)} Aa 123</span>`;
      return `<audio controls preload="metadata" src="${esc(data)}"></audio>`;
    };
    const gallery = () => {
      const q = (s.assetQuery || '').trim().toLowerCase();
      const rows = assets().filter(
        (a) =>
          (!s.assetKind || s.assetKind === a.kind) &&
          [a.name, a.source, a.author, a.filename, ...(a.tags || [])].join(' ').toLowerCase().includes(q)
      );
      return (
        rows
          .map(
            (a) =>
              `<div class="ui-asset"><button type="button" class="ui-resource" data-ui="${image(a) ? 'placeAsset' : 'assetEdit'}" data-id="${esc(a.id)}" draggable="${image(a)}" title="${esc(a.name)}">${media(a, true)}<span>${esc(a.name)}<small>${esc(a.kind)}${a.width ? ' · ' + a.width + ' × ' + a.height : ''}</small></span></button>${B('assetEdit', 'sliders', '', a.id, '详情与使用位置')}</div>`
          )
          .join('') ||
        '<p class="ui-note">' +
          (assets().length ? '没有符合条件的素材。' : '可添加图片、字体和声音。拖动图片即可放置。') +
          '</p>'
      );
    };
    E.extend('assets', () =>
      part(
        '工程素材',
        `<input id="ui-asset-search" class="ui-search" type="search" aria-label="搜索素材" placeholder="名称、标签、作者" value="${esc(s.assetQuery)}">` +
          repairButton() +
          selector('assetKind', '类别', [['', '全部'], ...U.assetKinds], s.assetKind || '') +
          '<div id="ui-gallery">' +
          gallery() +
          '</div>',
        B('assetAdd', 'plus', '添加')
      )
    );
    $('#ui-left').addEventListener('input', (e) => {
      if (e.target.id === 'ui-asset-search') {
        s.assetQuery = e.target.value;
        $('#ui-gallery').innerHTML = gallery();
      }
    });
    E.extend('partAssets', (a) =>
      grid(
        choice('assetId', '图片素材', options(image), a.assetId || ''),
        choice('fontId', '字体文件', options(font), a.fontId || '')
      )
    );
    E.extend('appearance', ({ a }) =>
      part(
        '素材',
        selector('asset', '图片素材', options(image), a.assetId || '') +
          (a.assetId
            ? B('assetHere', 'photo', '仅替换此处') + B('assetEdit', 'sliders', '素材详情', a.assetId)
            : '') +
          (a.icon ? B('imageMode', 'grid', '图片呈现') : '') +
          (assets().some(font)
            ? selector('typeface', '字体文件', options(font, '内置字体'), a.fontId || '')
            : '') +
          (a.fontId ? '<span class="ui-note">' + U.fontStatus(a.fontId) + '</span>' : '')
      )
    );
    function editAsset(original, file, target) {
      const a = {
        ...original,
        ...file,
        kind: original?.kind || file.kind,
        name: original?.name || file.name
      };
      if (original && file && !kinds(original).includes(file.kind)) return host.toast('请选择相同类型的素材');
      const uses = original ? U.assetUses(E.c.state, a.id) : [];
      const update = original && file;
      const impact = original ? line('使用位置 · ' + uses.length + ' 处') + list(uses) : '';
      const text = target ? '仅替换此处' : update ? '更新所有引用' : file ? '添加素材' : '素材详情';
      const variants = assets().filter((v) => image(v) && v.id !== a.id);
      const detail = image(a)
        ? note(
            'regions',
            '图集区域，每行填写 名称，左，上，宽，高',
            (a.regions || []).map((r) => [r.name, r.x, r.y, r.w, r.h].join(',')).join('\n')
          ) +
          (variants.length
            ? '<details><summary>按分辨率选择清晰度</summary>' +
              line('按显示宽度，优先使用能清晰显示的最小图片。') +
              variants
                .map((v) =>
                  checkBox(
                    'resolution',
                    v.name + ' · ' + v.width + ' × ' + v.height,
                    a.resolutions?.some((r) => r.assetId === v.id),
                    v.id
                  )
                )
                .join('') +
              '</details>'
            : '')
        : '';
      const menu =
        original && !file
          ? button('assetUpdate', '更新所有引用', a.id) +
            (image(a) ? button('assetBackground', '设为当前底图', a.id) : '')
          : '';
      const f = decide(
        text,
        `<div class="ui-asset-media">${media(a)}<div>${esc(a.filename || a.name)}${a.width ? ' · ' + a.width + ' × ' + a.height : a.duration ? ' · ' + U.fmt(a.duration) + ' 秒' : ''}<div>${menu}</div></div></div>` +
          (update ? impact : '') +
          grid(
            field('name', '名称', a.name),
            choice('kind', '类别', kinds(a), a.kind),
            field('author', '作者', a.author),
            field('source', '来源', a.source)
          ) +
          field('tags', '标签，用逗号分隔', (a.tags || []).join('，')) +
          field('license', '授权说明', a.license) +
          checkBox('distribute', '允许随交付文件分发', a.distribute) +
          note('notes', '备注', a.notes) +
          detail +
          E.section('assetFields', a) +
          (!update ? impact : ''),
        (d, cmd, fd) => {
          if (!d.name.trim()) return '请填写素材名称';
          const meta = {
            name: d.name.trim(),
            kind: d.kind,
            tags: [
              ...new Set(
                d.tags
                  .split(/[,，]/)
                  .map((s) => s.trim())
                  .filter(Boolean)
              )
            ],
            author: d.author,
            source: d.source,
            license: d.license,
            notes: d.notes,
            distribute: !!d.distribute
          };
          if (image(a))
            Object.assign(meta, {
              regions: readRegions(d.regions, a),
              resolutions: fd.getAll('resolution').map((assetId) => ({ assetId }))
            });
          E.readAsset?.(meta, d, fd);
          commit((c) => {
            const fresh = file
              ? U.storeAsset(c, { ...file, ...meta }, original)
              : Object.assign(original, meta);
            if (target) U.edit(c, target, { assetId: fresh.id }, s.scope);
          });
        },
        file ? text : '保存'
      );
      bind(f, E);
    }
    function repairButton() {
      const total = U.missingFiles(E.c.state).length;
      return total ? B('repairAssets', 'folder', '补齐文件 · ' + total) : '';
    }
    function repairAssets() {
      E.dispatch('freeze');
      const state = host.get(),
        ctx = E.c;
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = Object.keys(mimeByExt)
        .map((v) => '.' + v)
        .join(',');
      input.multiple = true;
      input.onchange = async () => {
        const files = [],
          errors = [];
        for (const f of input.files) {
          try {
            files.push(await readFile(f));
          } catch (e) {
            errors.push(f.name + ' · ' + (e.message || '无法读取'));
          }
        }
        if (state !== host.get() || ctx !== E.c || E.area.hidden)
          return host.toast('工程已变化，请重新选择文件');
        const rows = U.missingFiles(state);
        const selected = U.matchFiles(rows, files);
        decide(
          '补齐缺失文件',
          line('同名且类型一致的文件已选中。逐项确认后补齐原文件，全部引用会一起恢复。') +
            (errors.length ? list(errors) : '') +
            rows
              .map((r, i) => {
                const uses = r.assets.flatMap((a) => U.assetUses(state, a.id));
                return (
                  choice(
                    'm' + i,
                    esc((r.names[0] || r.id) + ' · ' + r.type),
                    [
                      ['-1', '稍后补齐'],
                      ...files.flatMap((f, k) =>
                        U.mediaKind(f.kind) === r.type
                          ? [
                              [
                                String(k),
                                f.filename +
                                  (f.width
                                    ? ' · ' + f.width + ' × ' + f.height
                                    : f.duration
                                      ? ' · ' + U.fmt(f.duration) + ' 秒'
                                      : '')
                              ]
                            ]
                          : []
                      )
                    ],
                    String(selected[i])
                  ) +
                  (uses.length
                    ? line(
                        uses.slice(0, 3).join('、') + (uses.length > 3 ? ' 等 ' + uses.length + ' 处' : '')
                      )
                    : '')
                );
              })
              .join(''),
          (d) => {
            const pairs = rows.flatMap((r, i) =>
              files[d['m' + i]] ? [{ key: r.key, file: files[d['m' + i]] }] : []
            );
            if (!pairs.length) return '请至少为一项选择文件';
            if (host.get() !== state) return '工程已变化，请重新选择文件';
            commit((c) => U.repairFiles(c, pairs));
            host.toast('已补齐 ' + pairs.length + ' 个文件');
          },
          files.length ? '补齐所选' : []
        );
      };
      input.click();
    }
    function upload(previous, target) {
      const ctx = E.c;
      const types =
        target || image(previous)
          ? ['image/']
          : !previous
            ? ['image/', 'font/', 'audio/']
            : font(previous)
              ? ['font/']
              : ['audio/'];
      pickFile(
        types,
        (file) => {
          if (E.c !== ctx || E.area.hidden) return host.toast('画布已变化，请重新选择文件');
          if (target && !image(file)) return host.toast('请选择图片文件');
          editAsset(previous, file, target);
        },
        host.toast
      );
    }
    function imageMode() {
      const a = row().a,
        m = a.imageMode || {},
        asset = byId(a.assetId);
      const regions = asset?.regions || [];
      const f = decide(
        '图片呈现',
        grid(
          choice('fit', '缩放方式', Object.entries(U.fitModes), m.fit || 'contain'),
          choice(
            'mask',
            '遮罩',
            [
              ['none', '矩形'],
              ['round', '圆角'],
              ['circle', '椭圆']
            ],
            m.mask || 'none'
          )
        ) +
          (regions.length
            ? choice(
                'region',
                '图集区域',
                [['', '手动裁剪'], ...regions.map((r, i) => [String(i), r.name])],
                ''
              )
            : '') +
          grid(
            ...['x', 'y', 'w', 'h'].map((k, i) =>
              number(k, ['左', '上', '裁剪宽', '裁剪高'][i], m[k] || 0, 0)
            )
          ) +
          line('按原图像素裁剪。宽或高设为 0 时保留到边缘。') +
          grid(
            number('border', '九宫格边距', m.border || 12, 1),
            number('cols', '每行帧数', m.cols || 1, 1, 1),
            number('rows', '行数', m.rows || 1, 1, 1),
            number('rate', '每秒帧数', m.rate || 12, 1, 1),
            rgb('overlay', '叠加颜色', m.overlay || '#103f73'),
            number('amount', '颜色浓度 %', m.amount || 0, 0)
          ),
        (d) => {
          const config = { fit: d.fit, mask: d.mask, overlay: d.overlay };
          for (const k of ['border', 'rows', 'cols', 'rate', 'amount', 'x', 'y', 'w', 'h']) config[k] = +d[k];
          U.validateMode(config);
          if (asset && (config.x >= asset.width || config.y >= asset.height)) return '裁剪起点超出图片范围';
          E.patch('imageMode', config);
        }
      );
      if (f.elements.region)
        f.elements.region.onchange = () => {
          const v = regions[f.elements.region.value];
          if (v) for (const k of ['x', 'y', 'w', 'h']) f.elements[k].value = v[k];
        };
    }
    Object.assign(E.settings, {
      assetKind(v) {
        s.assetKind = v;
        $('#ui-gallery').innerHTML = gallery();
      },
      asset: (id) => E.patch('assetId', id),
      typeface: (id) => E.patch('fontId', id)
    });
    Object.assign(E.actions, {
      repairAssets,
      assetAdd: () => upload(),
      assetEdit: (id) => editAsset(byId(id)),
      assetUpdate: (id) => upload(byId(id)),
      assetHere() {
        if (E.canEdit(main(), ['assetId'])) upload(null, main());
      },
      imageMode,
      assetBackground(id) {
        const a = byId(id);
        const prev = U.background(E.c, true);
        commit((c) => {
          U.setBackground(c, {
            x: 0,
            y: 0,
            left: 0,
            right: 0,
            top: 0,
            bottom: 0,
            alpha: 100,
            scale: 100,
            ...prev,
            id: a.mediaId,
            assetId: a.id
          });
          s.image = 'game';
        });
      },
      placeAsset(id, e, point) {
        const a = byId(id);
        if (!image(a)) return;
        if (!point) {
          s.pending = { type: a.name, action: 'placeAsset', id };
          s.mode = 'select';
          host.dismiss();
          E.refresh();
          return;
        }
        const n = Object.assign(U.createNode('图片', E.d), point, { assetId: id, label: a.name });
        if (a.width && a.height) n.h = Math.max(1, Math.min(E.d.h, (n.w * a.height) / a.width));
        Object.assign(s, { selected: [n.id], pending: null, mode: 'select', tab: 'layers' });
        host.dismiss();
        commit((c) => U.add(c, n, s.scope));
      }
    });
  });
})();

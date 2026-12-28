'use strict';
(() => {
  const L = window.LD,
    { esc } = K,
    { btn, ib, primary, check, field, select, pairs, section, row, note, divider, dialog, bind } = L;
  const suggestions = (items) => [...new Set(items.flatMap((r) => r.engineRefs?.map((a) => a.engine) || []))];
  function resourceEditor(e, id, after) {
    const root = dialog('胶囊与引擎资源', '', 'ld-resource-dialog');
    const items = e.sc.s.items;
    let current, refs;
    const content = root.querySelector('.ld-content');
    const refresh = () => {
      const { rows, names } = L.usage(e.sc.s, current.id);
      content.innerHTML =
        select('capsule', '共享胶囊', pairs(items), current.id) +
        note(
          rows.length +
            ' 个关卡实例' +
            (names.length ? ' · ' + names.join('、') : '') +
            '。修改后，引用这个胶囊的实例都将采用新标识。'
        ) +
        '<div class="ld-resources">' +
        refs
          .map((v, i) =>
            row(
              field('engine', '引擎', v.engine, 'text', 'placeholder="Godot"', i),
              field('key', '资源标识', v.key, 'text', 'placeholder="资源路径、GUID 或资源名"', i),
              ib('removeRef', 'remove', '移除这项对应', i, 'danger')
            )
          )
          .join('') +
        '</div>' +
        row(btn('addRef', '添加引擎', 'add')) +
        note('只保存文字标识。不会读取资源、检查路径或生成引擎场景。') +
        '<p role="alert" hidden></p>' +
        row(primary('saveRef', '更新共享资源标识'), btn('closeEditor', '取消'));
    };
    function choose(id) {
      current = items.find((t) => t.id === id) || items[0];
      refs = structuredClone(current.engineRefs || []);
      if (!refs.length) refs.push({ engine: '', key: '' });
      refresh();
    }
    function read() {
      for (const el of root.querySelectorAll('.ld-resources input'))
        refs[Number(el.dataset.key)][el.name] = el.value.trim();
    }
    choose(id);
    bind(
      root,
      {
        addRef: () => {
          read();
          refs.push({ engine: '', key: '' });
          refresh();
          root.querySelectorAll('[name=engine]')[refs.length - 1].focus();
        },
        removeRef: (i) => {
          read();
          refs.splice(Number(i), 1);
          refresh();
        },
        closeEditor: () => root.close(),
        saveRef: () => {
          read();
          try {
            const engineRefs = refs.filter((a) => a.engine || a.key);
            L.assetRefs(engineRefs);
            if (JSON.stringify(current.engineRefs || []) === JSON.stringify(engineRefs)) {
              root.close();
              return;
            }
            if (!e.confirmShared(current, { engineRefs }, '更新共享的引擎资源标识')) return;
            root.close();
            after?.();
          } catch (err) {
            const p = root.querySelector('[role=alert]');
            p.hidden = false;
            p.textContent = err.message;
          }
        }
      },
      {
        capsule: (value) => {
          read();
          if (
            JSON.stringify(refs.filter((r) => r.engine || r.key)) !==
              JSON.stringify(current.engineRefs || []) &&
            !confirm('放弃未保存的资源标识，切换胶囊？')
          ) {
            root.querySelector('[name=capsule]').value = current.id;
            return;
          }
          choose(value);
        }
      }
    );
  }
  function mappingProof(pkg) {
    const { engine, missing, mapped, placed, unplaced } = L.deliveryMapping(pkg);
    const total = missing.length + mapped.length;
    const keys = (item) =>
      engine ? L.engineKey(item, engine) : item.engineRefs.map((r) => r.engine + ' · ' + r.key).join('，');
    let info = divider(
      (engine || '任一引擎') +
        ' · ' +
        (total ? '已对应 ' + mapped.length + ' / ' + total + ' 种胶囊' : '未涉及胶囊')
    );
    info += note('关卡实例已布置 ' + placed + ' 个，待布置 ' + unplaced + ' 个。');
    if (missing.length)
      info +=
        note(missing.length + ' 种胶囊未对应，点选补填外部资源标识。') +
        '<div class="ld-unmapped">' +
        missing.map((i) => btn('resource', i.title, '', i.id)).join('') +
        '</div>';
    if (mapped.length)
      info += section(
        missing.length ? '已对应的外部资源标识' : engine ? '外部资源标识已填齐' : '每种胶囊都有外部资源标识',
        '<div class="ld-mapped">' +
          mapped.map((i) => btn('resource', i.title + ' · ' + keys(i), '', i.id)).join('') +
          '</div>',
        false,
        '查看或修改'
      );
    for (const l of pkg.state.levelDesign.levels) {
      const meters = l.unit === '米' && l.meters === 1 ? '' : ' = ' + l.meters + ' 米';
      const scale = Number((l.meters * pkg.opt.unit).toPrecision(12));
      info += note(l.name + ' · 1 ' + l.unit + meters + ' = ' + scale + ' 引擎单位');
    }
    return (
      info +
      note(
        '原点 (0, 0)，X 向右，Y 向下。以对象中心定位，向右为 0°，顺时针为正。空间层高度单独计算，向上为正。'
      )
    );
  }
  const assign = (array, key, on) => (on ? [...new Set([...array, key])] : array.filter((id) => id !== key));
  function openDelivery(e, initialFormat = 'html') {
    const root = dialog('交付资料', '', 'ld-delivery');
    const main = root.querySelector('.ld-content');
    let id = '',
      opt = L.deliveryOptions(e.sc),
      format = initialFormat,
      busy = false,
      approved = false,
      cancelled = false;
    const presets = () => e.sc.d.deliveries.filter((r) => r.levelId === e.sc.level.id);
    const preset = () => presets().find((a) => a.id === id);
    const exportFlags = () => !['project', 'engine', 'json'].includes(format);
    const proof = () => root.querySelector('.ld-proof');
    const error = (msg) => {
      const p = root.querySelector('[role=alert]');
      p.hidden = !msg;
      p.textContent = msg;
    };
    const chosenLayers = () => e.sc.d.layers.filter((a) => opt.floorIds.includes(a.floorId));
    const count = () =>
      opt.floorIds.length +
      ' 层 · ' +
      chosenLayers().filter((a) => opt.layerIds.includes(a.id)).length +
      ' 个图层';
    const engines = () => suggestions(e.sc.s.items);
    const scope = () => {
      const d = e.sc.d;
      const levels = d.levels.filter((l) => l.id !== opt.levelId);
      const ordered = opt.levelIds.map((k) => d.levels.find((l) => l.id === k));
      const current = ordered
        .map((l) => {
          const floors = d.floors.filter((f) => f.levelId === l.id);
          return (
            (ordered.length > 1 ? divider(l.name) : '') +
            floors
              .map((f) => {
                const list = d.layers.filter((a) => a.floorId === f.id);
                const n = list.filter((a) => opt.layerIds.includes(a.id)).length;
                const active = opt.floorIds.includes(f.id);
                return `<div class="ld-floor-pick">${check('takeFloor', f.name, active, f.id)}
              <details ${active && n !== list.length ? 'open' : ''}><summary>${active ? n + ' / ' + list.length + ' 个图层' : '未选'}</summary>
              <div class="ld-flag-list">${list.map((a) => check('takeLayer', a.name, opt.layerIds.includes(a.id), a.id)).join('')}</div></details></div>`;
              })
              .join('')
          );
        })
        .join('');
      return section(
        '交付范围',
        current +
          (levels.length
            ? section(
                '添加其他关卡',
                levels.map((l) => check('takeLevel', l.name, opt.levelIds.includes(l.id), l.id)).join(''),
                false
              )
            : ''),
        true,
        count()
      );
    };
    const choices = (name, options, selected) =>
      '<div class="ld-flag-list">' +
      Object.entries(options)
        .map(([k, label]) => check(name, label, selected(k), k))
        .join('') +
      '</div>';
    const formats = Object.entries(L.deliveryFormats);
    function refresh() {
      const scroll = main.scrollTop;
      const open = new Map([...main.querySelectorAll('.ld-section')].map((el) => [el.dataset.part, el.open]));
      const display = exportFlags(),
        project = format === 'project',
        resources = ['engine', 'bundle'].includes(format);
      const title = preset();
      main.innerHTML = `<fieldset><div class="ld-delivery-cols"><div>
        ${select('format', '文件格式', formats, format)}
        ${project ? '' : row(select('preset', '交付配置', [['', '当前选择'], ...pairs(presets())], id), btn('savePreset', title ? '保存修改' : '存为配置'), title ? ib('removePreset', 'remove', '移除这份配置', '', 'danger') : '')}
        ${!project ? field('name', '文件名与配置名', opt.name, 'text', 'maxlength="90"') : ''}
        ${!project ? scope() : note('工程包包含整个工程的所有工作区、图片、胶囊、历史快照和导入对应。') + check('approveProject', '我已核对整份工程的交付范围', approved)}
        ${
          display
            ? section(
                '视图',
                choices('takeView', L.outputViews, (k) => opt.views.includes(k))
              )
            : ''
        }
        ${
          display
            ? section(
                '显示与附表',
                choices('takeFlag', L.outputFlags, (k) => opt.include[k])
              )
            : ''
        }
        ${
          resources
            ? section(
                '引擎对应',
                row(
                  field('engine', '目标引擎', opt.engine, 'text', 'list="ld-engines" placeholder="全部引擎"'),
                  field('unit', '引擎单位 / 米', opt.unit, 'number', 'required min="0"')
                ) +
                  '<datalist id="ld-engines">' +
                  engines()
                    .map((n) => '<option value="' + esc(n) + '"></option>')
                    .join('') +
                  '</datalist>' +
                  btn('resource', '编辑胶囊资源标识', 'link') +
                  note('目标引擎留空时，填过任一引擎的外部资源标识就计为已对应，并导出全部标识。')
              )
            : ''
        }
      </div><div class="ld-proof"></div></div></fieldset>
      <div class="ld-delivery-foot"><p role="alert" hidden></p><div class="ld-progress" hidden><progress></progress><span></span></div>
      <div class="ld-row">${primary('deliver', '下载', 'download')}${btn('cancelFile', '取消生成')}${btn('closeOutput', '关闭')}</div></div>`;
      for (const el of main.querySelectorAll('.ld-section'))
        if (open.has(el.dataset.part)) el.open = open.get(el.dataset.part);
      main.scrollTop = scroll;
      update();
    }
    const hint = {
      html: '单文件，断网也能查看属性、播放巡逻、回看记录和走查。接收者可以读取文件中的设计数据。',
      pdf: '每张图纸独占一页，文字随图保存。',
      png: '每页一张图片，多页将打包为 ZIP。',
      svg: '所有图纸和附表按页纵向排列，可放大查看。',
      md: '按关卡和空间层分节，适合附在设计文档中。',
      csv: '带 UTF-8 标记，首行是字段名。',
      xlsx: '首行冻结，可按关卡、图层和类别筛选。',
      engine: '导出变换、轮廓、属性、覆盖、规则与资源标识。引擎侧需自行接入。',
      bundle: '包含 HTML、PDF、PNG、SVG、Markdown、CSV、XLSX 和引擎 JSON。不会附带工程包或可编辑关卡。',
      json: '可重新导入的关卡设计，带必要依赖、资源标识和图片。保留设计数据，不附历史快照与走查记录。',
      project: '交付前请先确认收件人可以接收所有内容。'
    };
    function update() {
      if (busy || !root.open) return;
      error('');
      const project = format === 'project',
        show = opt.include;
      const save = main.querySelector('[data-ld=deliver]');
      save.disabled = project && !approved;
      main.querySelector('[data-ld=cancelFile]').hidden = true;
      let info = divider(L.deliveryFormats[format]) + note(hint[format]);
      try {
        if (!project) {
          const pkg = L.deliverySlice(e.sc.s, opt),
            s = pkg.state,
            d = s.levelDesign;
          if (format === 'json') {
            const data = L.editableLevel(e.sc.s, opt);
            info += note(
              '实际包含 ' +
                data.levels.length +
                ' 关 · ' +
                data.floors.length +
                ' 层 · ' +
                data.objects.length +
                ' 个对象 · ' +
                data.items.length +
                ' 个胶囊。'
            );
            if (data.objects.length > d.objects.length)
              info += note('为保留引用，会附带所选图层以外的依赖。局部文件导入时只能合并。');
          } else {
            info += note(
              d.levels.length +
                ' 关 · ' +
                d.floors.length +
                ' 层 · ' +
                d.objects.length +
                ' 个对象 · ' +
                s.items.length +
                ' 个胶囊'
            );
            if (['engine', 'bundle'].includes(format)) info += mappingProof(pkg);
            const sc = L.scene(s, opt.levelId),
              v = opt.views[0];
            if (v === 'plane' && sc.visible.length < 1800) {
              info += L.boardSVG(sc, {
                w: 760,
                h: 430,
                t: L.palette(),
                namedOnly: true,
                compactNames: true,
                names: show.names,
                hideNames: !show.names,
                pose: L.deliveryFit(sc, opt, 760, 430)
              });
              info += note(sc.floor.name + ' · 范围预览');
            } else if (v !== 'plane' && exportFlags() && d.objects.length < 1800)
              info += '<div class="ld-graph-proof">' + L.deliveryNetwork(sc, v, opt).svg + '</div>';
            if (format === 'html' || format === 'bundle')
              info += note(
                d.runs.length +
                  ' 条可回看记录 · ' +
                  d.journeys.length +
                  ' 个走查方案。路线、范围和名称开关控制图面显示。'
              );
            for (const msg of pkg.issues) info += note(msg);
          }
          if (opt.levelIds.length > 1) info += note('配置仅保存当前关卡的选择。其他关卡只附在本次下载中。');
        }
      } catch (err) {
        save.disabled = true;
        error(err.message);
      }
      proof().innerHTML =
        info +
        section(
          '快速下载当前空间层',
          note(e.sc.level.name + ' · ' + e.sc.floor.name) +
            row(btn('file', 'PNG', '', 'png'), btn('file', 'SVG', '', 'svg')),
          true
        );
    }

    function savePreset() {
      if (!opt.name.trim()) return error('请填写配置名');
      const floors = new Set(e.sc.floors.map((a) => a.id));
      const floorIds = opt.floorIds.filter((key) => floors.has(key));
      const layerIds = e.sc.d.layers
        .filter((a) => floors.has(a.floorId) && opt.layerIds.includes(a.id))
        .map((a) => a.id);
      const next = {
        id: id || L.id(),
        levelId: opt.levelId,
        name: opt.name.trim(),
        views: opt.views.slice(),
        include: { ...opt.include },
        floorIds,
        layerIds,
        engine: opt.engine.trim(),
        unit: opt.unit
      };
      try {
        L.deliverySlice(e.sc.s, { ...opt, levelIds: [opt.levelId], floorIds, layerIds });
      } catch (err) {
        return error(err.message);
      }
      e.edit((d) => {
        const index = d.deliveries.findIndex((a) => a.id === id);
        if (index < 0) d.deliveries.push(next);
        else d.deliveries[index] = next;
      }, '已保存交付配置');
      id = next.id;
      refresh();
    }
    async function deliver() {
      if (busy || (format === 'project' && !approved)) return;
      const invalid = [...main.querySelectorAll('input')].find((el) => !el.checkValidity());
      if (invalid) return invalid.reportValidity();
      cancelled = false;
      busy = true;
      error('');
      const progress = main.querySelector('.ld-progress');
      const toggle = (on) => {
        main.querySelector('fieldset').disabled = on;
        main.querySelector('[data-ld=deliver]').hidden = on;
        main.querySelector('[data-ld=cancelFile]').hidden = !on;
        progress.hidden = !on;
      };
      toggle(true);
      const alive = () => root.open && !cancelled;
      const report = ({ step, count, size }) => {
        progress.querySelector('span').textContent = step || '正在检查';
        const meter = progress.querySelector('progress');
        if (size && count) {
          meter.max = size;
          meter.value = count;
        } else meter.removeAttribute('value');
      };
      try {
        const settings = { ...opt, name: format === 'project' ? e.sc.s.meta.title : opt.name };
        const result = await L.deliveryFile(e.sc.s, settings, format, report, alive);
        if (alive() && result) {
          K.archive.download(result.name, result.blob);
          e.toast('已生成 ' + result.name);
        } else if (root.open) e.toast('已取消生成');
      } catch (err) {
        if (alive()) error('未生成文件 · ' + err.message);
      } finally {
        busy = false;
        toggle(false);
      }
    }
    bind(
      root,
      {
        deliver,
        savePreset,
        cancelFile: () => {
          cancelled = true;
        },
        removePreset: () => {
          if (!preset() || !confirm('移除交付配置「' + preset().name + '」？')) return;
          e.edit((d) => {
            d.deliveries = d.deliveries.filter((r) => r.id !== id);
          }, '已移除交付配置');
          id = '';
          refresh();
        },
        resource: (key) => {
          if (!e.sc.s.items.length) return error('请先在胶囊库中添加胶囊');
          resourceEditor(e, key || e.picked()[0]?.capsuleId, refresh);
        },
        file: (ext) => {
          root.close();
          e.actions.export(ext);
        },
        closeOutput: () => root.close()
      },
      {
        preset: (value) => {
          id = value;
          opt = L.deliveryOptions(e.sc, preset());
          refresh();
        },
        format: (v) => {
          format = v;
          approved = false;
          refresh();
        },
        approveProject: (v) => {
          approved = v;
          update();
        },
        name: (v) => {
          opt.name = v;
        },
        takeLevel: (v, k) => {
          opt.levelIds = assign(opt.levelIds, k, v);
          const ids = new Set(e.sc.d.floors.filter((f) => f.levelId === k).map((f) => f.id));
          for (const f of ids) opt.floorIds = assign(opt.floorIds, f, v);
          for (const a of e.sc.d.layers) if (ids.has(a.floorId)) opt.layerIds = assign(opt.layerIds, a.id, v);
          refresh();
        },
        takeFloor: (v, k) => {
          opt.floorIds = assign(opt.floorIds, k, v);
          refresh();
        },
        takeLayer: (v, k) => {
          opt.layerIds = assign(opt.layerIds, k, v);
          const f = e.sc.d.layers.find((a) => a.id === k).floorId;
          if (v) opt.floorIds = assign(opt.floorIds, f, true);
          refresh();
        },
        takeView: (v, k) => {
          opt.views = assign(opt.views, k, v);
          update();
        },
        takeFlag: (v, k) => {
          opt.include[k] = v;
          update();
        },
        engine: (v) => {
          opt.engine = v;
          update();
        },
        unit: (v) => {
          opt.unit = v;
          update();
        }
      }
    );
    refresh();
  }
  L.openDelivery = openDelivery;
  L.modules.push((e) => {
    e.actions.engineRefs = (key) => resourceEditor(e, key);
    L.hook(
      e,
      'extraParts',
      (o) => {
        if (!o?.capsuleId) return '';
        const item = e.sc.items.get(o.capsuleId);
        if (!item) return '';
        const refs = item.engineRefs || [];
        return section(
          '引擎资源',
          refs.map((a) => note(a.engine + ' · ' + a.key)).join('') +
            btn('engineRefs', '编辑共享资源标识', 'link', item.id),
          false,
          String(refs.length)
        );
      },
      'html'
    );
  });
})();

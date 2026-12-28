'use strict';
(() => {
  const U = window.UID,
    { esc, field, choice, options } = K;
  const { names, checkBox, line, find } = U;
  const action = (k, label, off = false) =>
    '<button type="button" class="text-btn" data-deliver="' +
    k +
    '" ' +
    (off ? 'disabled' : '') +
    '>' +
    esc(label) +
    '</button>';
  const pair = (...rows) => '<div class="ui-out-pair">' + rows.join('') + '</div>';
  const row = (...items) => '<div class="ui-out-row">' + items.join('') + '</div>';
  const group = (t, body) => '<section><h3>' + esc(t) + '</h3>' + body + '</section>';
  const list = (items, empty) => [...(empty ? [['', empty]] : []), ...names(items)];
  const pick = (k, title, items, value) => {
    const lost = value && !items.some(([id]) => id === value);
    return choice(k, title, lost ? [...items, [value, '已移除，请重选']] : items, value || '');
  };
  const fields = [
    'sheetRef',
    'planRef',
    'gameRef',
    'previewId',
    'pageId',
    'input',
    'flowId',
    'languageId',
    'themeId',
    'edition',
    'model',
    'stress'
  ];
  function contextFields(d, state, v, devices) {
    const extra = [
      pair(
        pick('themeId', '游戏主题', list(d.uiThemes, '沿用方案'), v.themeId),
        pick(
          'model',
          '手柄型号',
          ['Xbox', 'PlayStation', 'Switch Pro'].map((k) => [k, k]),
          v.model || 'Xbox'
        )
      ),
      pair(
        pick('languageId', '语言', list(d.uiLanguages, '沿用工程'), v.languageId),
        pick('edition', '文案版本', Object.entries(U.editions), v.edition || 'formal')
      ),
      pair(
        pick('stress', '极端内容', Object.entries(U.extremes), v.stress || 'normal'),
        choice(
          'growth',
          '文字增长',
          [
            ['0', '设计长度'],
            ['30', '增长 30%'],
            ['50', '增长 50%'],
            ['100', '增长 100%']
          ],
          String(v.growth || 0)
        )
      )
    ];
    return (
      pair(
        pick('sheetRef', '界面方案', names(d.uiPlans), v.sheetRef),
        pick('planRef', '控制方案', names(U.plans(state)), v.planRef)
      ) +
      pair(
        pick('gameRef', '游戏场景', list(d.gameScenes, '通用'), v.gameRef),
        pick('previewId', '预览条件', list(d.uiPreviews, '设计值'), v.previewId)
      ) +
      pair(
        pick('flowId', '界面流程', d.uiFlows.length ? names(d.uiFlows) : [['', '未设置']], v.flowId),
        pick('pageId', '起始页面', list(d.uiPages, '游戏画面'), v.pageId)
      ) +
      pair(
        pick('device', '设备', devices, v.deviceRef || v.device),
        pick('input', '输入方式', Object.entries(K.platforms), v.input || 'touch')
      ) +
      row(checkBox('rotated', '旋转屏幕', v.rotated)) +
      '<details data-types><summary>主题、手柄与文案</summary>' +
      extra.join('') +
      '</details>'
    );
  }
  function settings(opt, d, id) {
    const select = (key, title) => choice(key, title, Object.entries(U.deliveryOptions[key]), opt[key]);
    return (
      '<div class="ui-out-settings">' +
      '<section>' +
      row(
        pick('saved', '已保存的设置', list(d.uiDeliveries, '本次交付'), id),
        ...(id ? [action('copy', '另存为'), action('delete', '删除')] : [])
      ) +
      field('name', '交付名称', opt.name) +
      pair(
        choice('format', '文件格式', Object.entries(U.deliveryFormats), opt.format),
        select('mode', '交付状态')
      ) +
      '<div data-format-note></div></section>' +
      group(
        '交付内容',
        row(checkBox('all', '附带整个界面工作区', opt.all)) +
          '<div data-range></div>' +
          '<div data-config="bundle engine">' +
          select('layout', '引擎 JSON', opt.layout) +
          '</div>' +
          '<div data-config="bundle png svg pdf">' +
          pair(
            select('images', '图片内容'),
            choice(
              'width',
              '导出宽度',
              U.deliveryWidths.map((n) => [String(n), n + ' px']),
              String(opt.width)
            )
          ) +
          '</div>' +
          '<div data-config="bundle html png svg pdf">' +
          select('background', '画面背景') +
          row(checkBox('safe', '安全区', opt.safe), checkBox('hits', '触控范围', opt.hits)) +
          '</div>' +
          '<div data-config="bundle html png svg pdf engine workspace">' +
          checkBox('embed', '附带允许分发的文件', opt.embed) +
          '<div data-ack>' +
          checkBox('legacyImages', '我有权在本次交付中附带尚未登记许可的操作映射图片', opt.legacyImages) +
          '</div></div>' +
          '<div data-config="bundle html md pdf workspace engine csv xlsx">' +
          U.note('notes', '交付说明', opt.notes || '') +
          '</div>'
      ) +
      '</div>'
    );
  }
  const help = {
    bundle: '包含离线交互稿、引擎数据、文档、清单和图片。可编辑文件请单独导出。',
    html: '单文件，只读。离线可切换设备、操作背包并模拟游戏事件。',
    engine: '供程序接入，附带读数、页面栈、映射和接入要求。',
    workspace: '可回到界面设计继续编辑。仅保留引用的文件需要重新补齐。',
    svg: '保留矢量路径和文字。多张图片自动打包为 ZIP。',
    png: '按画面比例导出。多张图片自动打包为 ZIP。',
    pdf: '分页面列出界面效果、交互规则、用例与待核对内容。',
    md: '包含画面条件、设计说明、交互规则和复核结果。',
    xlsx: '清单包含图层、素材、属性、引用和待核对内容。',
    csv: '用 UTF-8 保存图层、素材、属性、引用和待核对内容。'
  };
  U.editors.push((E) => {
    const { host, commit } = E;
    function edit(id = '', format) {
      E.dispatch('freeze');
      const project = host.project(),
        source = E.c,
        draft = U.deliveryDraft(source),
        { c, temporary } = draft;
      const { state, design: d } = c;
      if (format) draft.opt.format = format;
      let opt,
        at,
        existing,
        pkg,
        lock = false;
      const f = U.decide('界面交付', '<div class="ui-delivery"></div>', null, [
        ['save', '保存设置'],
        ['review', '核对交付']
      ]);
      const dialog = f.parentElement,
        box = f.querySelector('.ui-delivery'),
        footer = f.querySelector('footer');
      const q = (key) => box.querySelector('[data-' + key + ']');
      const alive = () => dialog.open && host.project() === project;
      const error = (err) => {
        footer.querySelector('[role=alert]').textContent = err?.message || err || '';
      };
      const el = (name) => f.elements.namedItem(name);
      const submit = (k, t, off = false) =>
        '<button type="submit" class="' +
        (k === 'save' ? 'text-btn' : 'primary-sm-btn') +
        '" value="' +
        k +
        '" ' +
        (off ? 'disabled' : '') +
        '>' +
        esc(t) +
        '</button>';
      function commands(...items) {
        footer.innerHTML =
          '<span role="alert"></span><button type="button" class="text-btn" data-cancel>取消</button>' +
          items.join('');
        footer.querySelector('[data-cancel]').onclick = () => dialog.close();
      }
      function title(v) {
        const gone = U.missingFrame(state, v);
        if (gone.length) return '请补齐' + gone.join('、');
        return U.scenarioTitle(U.frameContext(state, v, c.trial));
      }
      function caption(v, i) {
        const label = title(v);
        if (!matchMedia('(max-width: 814px)').matches) return i + 1 + '　' + label;
        const parts = label.split(' · ');
        if (parts.length > 3) parts.splice(-2);
        const text = Array.from(parts.join(' · '));
        return i + 1 + '　' + (text.length > 21 ? text.slice(0, 20).join('') + '…' : text.join(''));
      }
      function fieldsView() {
        const v = opt.situations[at],
          m = opt.situations.length;
        const expanded = q('types')?.open;
        q('configuration').innerHTML = contextFields(d, state, v, E.devices());
        if (expanded) q('types').open = true;
        q('frames').innerHTML = row(
          choice(
            'frame',
            '画面 ' + (at + 1) + ' / ' + m,
            opt.situations.map((r, i) => [String(i), caption(r, i)]),
            String(at)
          ),
          action('up', '上移', at === 0),
          action('down', '下移', at === m - 1),
          action('remove', '移除', m < 2)
        );
        preview();
      }
      function controls() {
        const format = opt.format;
        for (const group of box.querySelectorAll('[data-config]'))
          group.hidden = !group.dataset.config.split(' ').includes(format);
        q('format-note').innerHTML = line(help[format]) +
          (opt.mode === 'formal' && d.uiCopyLinks.length && format !== 'workspace'
            ? line('交付使用文案正式稿，排除试排示例。')
            : '');
        q('range').innerHTML = line(
          opt.all ? '未选中的方案、页面、预览条件和素材也会包含在内。' : '范围限于所选画面、流程和关联内容。'
        );
        q('ack').hidden = !opt.embed;
      }
      function sync() {
        const v = opt.situations[at];
        opt.name = el('name').value.trim();
        opt.notes = el('notes').value;
        for (const k of ['format', 'layout', 'images', 'mode', 'background']) opt[k] = el(k).value;
        opt.width = Number(el('width').value);
        for (const k of ['all', 'safe', 'hits', 'embed', 'legacyImages']) opt[k] = el(k).checked;
        for (const k of fields) v[k] = el(k).value;
        v.growth = Number(el('growth').value);
        v.rotated = el('rotated').checked;
        const device = el('device').value;
        delete v.device;
        delete v.deviceRef;
        if (!device || Object.hasOwn(U.presets, device)) v.device = device;
        else v.deviceRef = device;
      }
      function preview() {
        controls();
        const v = opt.situations[at],
          node = q('sample');
        const gone = U.missingFrame(state, v);
        el('frame').options[at].textContent = caption(v, at);
        el('frame').title = title(v);
        if (gone.length) {
          node.innerHTML = line('已移除' + gone.join('、') + '，请重选或移除本画面。');
          return;
        }
        try {
          const ctx = U.frameContext(state, v, c.trial);
          if (opt.mode === 'formal') U.freezeCopy(ctx, state);
          const walk = U.startWalk(ctx, {
            flowId: v.flowId,
            startPageId: v.pageId || U.preview(ctx).page || ''
          });
          const live = U.walkContext(ctx, walk),
            flow = U.activeFlow(live);
          const onlyFlow = opt.images === 'flow' && ['pdf', 'svg', 'png', 'bundle'].includes(opt.format);
          const img =
            onlyFlow && flow
              ? U.flowFigure(live, flow)
              : U.figure(live, {
                  safe: opt.safe,
                  hits: opt.hits,
                  background: opt.background !== 'transparent',
                  backdrop: opt.background === 'game',
                  title: title(v)
                });
          const { w, h } = img.d || img;
          node.innerHTML =
            (onlyFlow && !flow ? line('还没有界面流程。') : img.svg) +
            line(w + ' × ' + h + ' · 本机预览。下一步核对可分发的内容。');
        } catch (e) {
          node.innerHTML = line(e.message);
        }
      }
      function show() {
        dialog.querySelector('h2').textContent = '界面交付';
        commands(submit('save', existing ? '更新设置' : '保存设置'), submit('review', '核对交付'));
        const extra = d.uiChecks.length
          ? row(
              choice('group', '从检查组合添加', list(d.uiChecks, '选择组合'), ''),
              action('group', '添加组合')
            )
          : '';
        box.innerHTML =
          '<div class="ui-out-grid">' +
          settings(opt, d, existing) +
          '<div class="ui-out-frames"><div data-frames></div>' +
          row(action('duplicate', '复制画面'), action('current', '添加当前画面')) +
          extra +
          '<div data-configuration></div><div data-sample class="ui-delivery-art"></div>' +
          (temporary && opt.situations.some((x) => x.previewId === temporary.id)
            ? line('保存设置时，将此次读数、页面和焦点一并保存为预览条件。')
            : '') +
          '</div></div>';
        fieldsView();
      }
      function choose(saved) {
        const item = find(d.uiDeliveries, saved);
        existing = item?.id || '';
        opt = U.newDelivery(c, item || draft.opt);
        // An imported preset cannot acknowledge distribution rights on the author's behalf.
        opt.legacyImages = false;
        at = 0;
        pkg = null;
        show();
      }
      function busy(step) {
        lock = true;
        commands();
        box.innerHTML =
          '<div class="ui-out-progress" role="status"><strong></strong><progress></progress></div>';
        report({ step });
      }
      function report({ step, total = 0, current = 0 }) {
        if (!alive()) return;
        const value = box.querySelector('progress');
        if (!value) return;
        box.querySelector('strong').textContent = step + (total > 1 ? ' · ' + current + ' / ' + total : '');
        if (total > 1) {
          value.max = total;
          value.value = current;
        } else value.removeAttribute('value');
      }
      function reviewPicture() {
        const entry = pkg.figures[Number(el('picture')?.value || 0)];
        if (!entry) {
          q('figure').innerHTML = line('没有可展示的画面。');
          return;
        }
        const { svg } = U.deliveryGraphic(pkg, entry);
        q('figure').innerHTML = svg;
      }
      function review() {
        const { frames, problems, workspace } = pkg;
        const count = frames.length;
        const formal = problems.length && opt.mode === 'formal';
        const blocked = !count && opt.format !== 'workspace';
        const files = [...workspace.media, ...workspace.uiFiles];
        const images = ['bundle', 'pdf', 'svg', 'png'].includes(opt.format);
        pkg.figures = U.deliveryArt({ ...pkg, opt: images ? opt : { ...opt, images: 'scene' } });
        const noImage = ['svg', 'png'].includes(opt.format) && !pkg.figures.length;
        const off = blocked || noImage;
        const title = U.deliveryFormats[opt.format];
        commands(action('return', '调整设置'), submit('download', '导出', formal || off));
        const groups = new Map();
        for (const p of problems) {
          const label = p.type + ' · ' + p.result;
          if (!groups.has(label)) groups.set(label, []);
          groups.get(label).push(p);
        }
        const issues = [...groups]
          .map(
            ([label, items], i) =>
              '<details ' +
              (i < 2 ? 'open' : '') +
              '><summary>' +
              esc(label + '（' + items.length + '）') +
              '</summary>' +
              items
                .map(
                  (t) =>
                    '<p>' + esc((t.frameId ? '画面 ' + t.frameId.slice(6) + ' · ' : '') + t.message) + '</p>'
                )
                .join('') +
              '</details>'
          )
          .join('');
        const cards =
          group(
            opt.name,
            line(title + ' · ' + U.deliveryOptions.mode[opt.mode]) +
              line(
                '画面 ' +
                  count +
                  ' / ' +
                  opt.situations.length +
                  '，游戏页面 ' +
                  workspace.uiPages.length +
                  ' 个，内嵌文件 ' +
                  files.filter((f) => f.data).length +
                  ' / ' +
                  files.length +
                  '。'
              ) +
              (opt.all ? line('包含整个界面工作区。') : '')
          ) +
          (off
            ? line(
                noImage ? '未选中有效的界面流程。请调整图片内容或选择流程。' : '请返回设置，补齐画面引用。'
              )
            : '') +
          group(
            problems.length ? '待核对 · ' + problems.length + ' 项' : '交付检查已通过',
            issues || line('当前检查未发现问题。目标设备上的显示、声音和触感仍需实际体验。')
          );
        box.innerHTML =
          '<div class="ui-delivery-report"><div class="ui-out-summary">' +
          cards +
          '</div><div class="ui-out-proof">' +
          (pkg.figures.length
            ? choice(
                'picture',
                '交付预览',
                pkg.figures.map((r, i) => [
                  String(i),
                  r.flow ? i + 1 + '　' + r.title : caption(r.frame.situation, i)
                ]),
                '0'
              )
            : '') +
          '<div data-figure class="ui-delivery-art"></div>' +
          (formal && !off ? checkBox('confirm', '已查看待核对项，保留这些问题并正式导出') : '') +
          (pkg.integrations.length
            ? '<details><summary>游戏需接入 ' +
              pkg.integrations.length +
              ' 项</summary>' +
              pkg.integrations.map((r) => line((r.label || r.id) + ' · ' + r.need)).join('') +
              '</details>'
            : '') +
          '</div></div>';
        dialog.querySelector('h2').textContent = '核对交付';
        reviewPicture();
        f.querySelector('.modal-body').scrollTop = 0;
      }
      f.onchange = (e) => {
        if (lock) return;
        const k = e.target.name;
        error('');
        if (k === 'confirm') {
          footer.querySelector('[value=download]').disabled = !el('confirm').checked;
          return;
        }
        if (k === 'picture') {
          reviewPicture();
          return;
        }
        if (k === 'saved') {
          choose(el('saved').value);
          return;
        }
        if (pkg) return;
        sync();
        if (k === 'frame') {
          at = Number(el('frame').value);
          fieldsView();
        } else if (!['notes', 'name', 'group'].includes(k)) preview();
      };
      function buttons(op) {
        if (op === 'return') {
          pkg = null;
          show();
          return;
        }
        sync();
        const items = opt.situations;
        if (op === 'delete') {
          U.decide(
            '删除交付设置',
            line('删除「' + find(d.uiDeliveries, existing).name + '」？关联的预览条件和界面内容都会保留。'),
            () => {
              if (!alive()) return;
              commit((c) => (c.design.uiDeliveries = c.design.uiDeliveries.filter((i) => i.id !== existing)));
              dialog.close();
            },
            [['delete', '删除设置']]
          );
          return;
        }
        if (op === 'copy') {
          existing = '';
          opt.id = U.uid();
          opt.name += ' · 副本';
          show();
          el('name').select();
          return;
        }
        if (op === 'group') {
          const group = find(d.uiChecks, el('group').value);
          if (!group) return error('请先选择检查组合');
          const incoming = group.situations.map((v) => ({
            ...structuredClone(v),
            flowId: items[at].flowId,
            model: items[at].model
          }));
          at = items.length;
          items.push(...incoming);
        }
        if (op === 'current') {
          items.push(structuredClone(draft.opt.situations[0]));
          at = items.length - 1;
        }
        if (op === 'duplicate') {
          items.splice(at + 1, 0, structuredClone(items[at]));
          at++;
        }
        if (op === 'remove' && items.length > 1) {
          items.splice(at, 1);
          at = Math.min(at, items.length - 1);
        }
        if (op === 'up' || op === 'down') {
          const to = at + (op === 'up' ? -1 : 1);
          if (to >= 0 && to < items.length) {
            [items[to], items[at]] = [items[at], items[to]];
            at = to;
          }
        }
        fieldsView();
      }
      f.addEventListener('click', (e) => {
        const b = e.target.closest('[data-deliver]');
        if (!b || b.disabled || lock) return;
        error('');
        try {
          buttons(b.dataset.deliver);
        } catch (e) {
          error(e);
        }
      });
      f.onsubmit = async (e) => {
        e.preventDefault();
        if (lock || !alive()) return;
        error('');
        const op = e.submitter?.value || 'review';
        try {
          if (pkg) {
            if (op !== 'download' || footer.querySelector('[value=download]').disabled) return;
            busy('准备文件');
            const file = await U.renderDelivery(pkg, report, alive);
            if (file && alive()) {
              U.downloadFile(file.name, file.blob);
              dialog.close();
            }
            return;
          }
          sync();
          U.validateDelivery(opt);
          if (op === 'save') {
            commit((c) => U.saveDelivery(c, opt, temporary));
            dialog.close();
            host.toast('已保存交付设置「' + opt.name + '」');
            return;
          }
          const selected = temporary && opt.situations.some((v) => v.previewId === temporary.id) ? c : source;
          busy('核对画面');
          pkg = await U.buildDelivery(selected, opt, report, alive);
          if (pkg && alive()) review();
        } catch (e) {
          if (alive()) {
            pkg = null;
            show();
            error(e);
          }
        } finally {
          lock = false;
        }
      };
      choose(id);
    }
    E.actions.delivery = (id) => edit(id);
    U.deliverFromProject = (format) => edit('', format);
    E.extend('viewHeader', () => U.B('delivery', 'download', '交付', '', '界面交付'));
    E.extend('assets', () =>
      U.part(
        '界面交付',
        U.B('delivery', 'download', '准备交付') +
          E.c.design.uiDeliveries.map((o) => U.B('delivery', 'report', o.name, o.id)).join('')
      )
    );
  });
})();

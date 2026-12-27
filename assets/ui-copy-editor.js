'use strict';
(() => {
  const U = window.UID,
    { esc, choice, options, field, number } = K;
  const { B, button, grid, part, bind, decide, line, uiNote: note, readingRow: value, names, checkBox } = U;
  const defaultOrder = ['wrap', 'shrink', 'short', 'strict'];
  const eligible = (n) =>
    n.copyId ||
    U.textual.has(n.type) ||
    ['进度条', '横条', '环形仪表', '任务提示', '对话框'].includes(n.type);
  const caption = (o) => o.text || o.sample || o.label || '';
  const act = (k, label, v = '') =>
    `<button type="button" class="text-btn" data-copy-act="${k}" data-value="${esc(v)}">${esc(label)}</button>`;
  const revisionName = (r) => r.lang + ' · ' + r.variant + ' · V' + r.number + ' ' + r.text.slice(0, 48);
  const keepId = (opts, id, text = '引用暂缺') =>
    id && !opts.some((v) => v[0] === id) ? [...opts, [id, text + ' · ' + id]] : opts;
  const entries = (w, current) =>
    keepId(
      [
        ['', '暂用示例'],
        ...(w?.entries || [])
          .filter((e) => !e.deleted && !e.archived)
          .map((e) => [e.id, [e.folder, e.title || e.id].filter(Boolean).join(' / ')])
      ],
      current
    );
  const positionList = (idx, entryId, current) =>
    keepId(
      [
        ['', '尚未关联使用位置'],
        ...(idx?.positions(entryId) || []).map((u) => [
          u.id,
          u.name + (u.condition ? ' · ' + u.condition : '')
        ])
      ],
      current
    );
  const fitRow = (k) =>
    `<div class="ui-order"><select aria-label="适配方式" name="fit">${options(Object.entries(U.fitting), k)}</select>${act('up', '上移') + act('remove', '移除')}</div>`;
  function surfaces(c) {
    const result = [];
    for (const { n, name, sheet, plan, page } of U.uses(c.state, eligible))
      result.push({ source: n, node: true, title: name + ' / ' + (n.label || n.type), sheet, plan, page });
    for (const o of c.design.uiRoutes)
      if (o.effect === 'tip') result.push({ source: o, title: '操作提示 / ' + o.name });
    for (const o of c.design.uiFeedback)
      for (const t of o.tracks)
        if (['message', 'sound'].includes(t.channel))
          result.push({ source: t, title: o.name + ' / ' + t.name });
    for (const o of c.design.uiLessons)
      for (const step of o.steps) result.push({ source: step, title: o.name + ' / ' + step.name });
    return result;
  }
  function variables(E, values) {
    let next = 0;
    const row = (v = { kind: 'literal' }) => {
      const k = 'v-' + next++ + '-';
      const group = (kinds, html) => '<div data-kinds="' + kinds + '">' + html + '</div>';
      return `<div class="ui-variable" data-var="${k}">${
        grid(
          field(k + 'key', '变量名', v.key || ''),
          choice(k + 'kind', '替换内容', Object.entries(U.varTypes), v.kind)
        ) +
        group('literal', field(k + 'value', '示例值', v.value ?? '')) +
        group(
          'data',
          choice(
            k + 'displayId',
            '显示数据',
            [['', '选择数据'], ...names(E.c.design.uiDisplays)],
            v.displayId
          )
        ) +
        group(
          'name key',
          choice(
            k + 'capsuleId',
            '动作或道具',
            [['', '选择胶囊'], ...E.c.state.items.map((i) => [i.id, i.title || i.id])],
            v.capsuleId
          )
        ) +
        group(
          'icon',
          choice(
            k + 'assetId',
            '图片素材',
            [['', '选择图标'], ...names(E.c.design.uiAssets.filter((r) => U.imageKinds.includes(r.kind)))],
            v.assetId
          )
        )
      }
        <div>${act('remove', '移除变量')}</div></div>`;
    };
    const html =
      '<details ' +
      (values?.length ? 'open' : '') +
      '><summary>变量、图标与按键</summary>' +
      line('正文中使用 {变量名}。用 **文字** 强调。示例值只用于试排。') +
      '<div data-vars>' +
      (values || []).map(row).join('') +
      '</div>' +
      act('variable', '＋ 变量') +
      '</details>';
    function show(f) {
      for (const el of f.querySelectorAll('[data-var]')) {
        const kind = f.elements[el.dataset.var + 'kind'].value;
        for (const sub of el.querySelectorAll('[data-kinds]'))
          sub.hidden = !sub.dataset.kinds.split(' ').includes(kind);
      }
    }
    function read(f, d) {
      const result = [];
      for (const el of f.querySelectorAll('[data-var]')) {
        const k = el.dataset.var,
          key = d[k + 'key'].trim(),
          kind = d[k + 'kind'];
        U.check(
          key && !/[{}]/.test(key) && !result.some((v) => v.key === key),
          '请填写不重复的变量名，不需要花括号'
        );
        const ref = {
          literal: 'value',
          key: 'capsuleId',
          icon: 'assetId',
          name: 'capsuleId',
          data: 'displayId'
        }[kind];
        if (ref) U.check(d[k + ref], '请补齐变量「' + key + '」的替换内容');
        result.push({ key, kind, ...(ref ? { [ref]: d[k + ref] } : {}) });
      }
      return result;
    }
    return { html, show, read, row };
  }
  U.editors.push((E) => {
    const { s, host, commit } = E;

    // Writing transactions share unchanged rows. Keep the original book without copying recordings.
    E.captureWriting = (state) => {
      if (!state.writing || !state.uiDesign.uiCopyLinks.length) return;
      const uses = U.copyUsage(state);
      const links = state.uiDesign.uiCopyLinks.filter((link) => uses.has(link.id));
      if (!links.length) return;
      const book = state.writing,
        original = window.GW.index(book);
      const different = (a = [], b = []) => a.length !== b.length || a.some((row, i) => row !== b[i]);
      let last = book,
        stale = false;
      return {
        book,
        changed(next) {
          if (next === last) return stale;
          last = next;
          if (next === book || !next || book.language !== next.language) {
            stale = next !== book;
            return stale;
          }
          const now = window.GW.index(next);
          stale = links.some((link) => {
            const usage = original.usages.get(link.usageId);
            if (usage !== now.usages.get(link.usageId)) return true;
            const id = usage ? usage.entryId : link.entryId;
            return (
              id &&
              (original.entries.get(id) !== now.entries.get(id) ||
                different(original.all(id), now.all(id)) ||
                different(original.decisions.get(id), now.decisions.get(id)))
            );
          });
          return stale;
        }
      };
    };
    E.writingSource = (data) => {
      if (!data?.entry || data.entry.deleted) return;
      if (data.revision) return { kind: 'revisions', id: data.revision.id };
      if (data.usage) return { kind: 'usages', id: data.usage.id };
      return { kind: 'entries', id: data.entry.id };
    };
    function openSource(data) {
      const source = E.writingSource(data);
      if (!source) return host.toast('请先在文案策划中登记条目');
      host.locateWriting(source.kind, source.id);
    }
    function copyDialog(place) {
      const c = E.c,
        w = c.state.writing,
        idx = U.writingIndex(c.state),
        target = place.source;
      if (place.selected && !E.canEdit(place.node, ['copyId'])) return;
      const old = U.copyOf(c, target),
        link = old || {},
        style = link.fit || {};
      const entryId = idx?.usages.get(link.usageId)?.entryId || link.entryId || '';
      const vars = variables(E, link.variables);
      const title = place.title;
      const f = decide(
        '文案与文字适配',
        '<div class="ui-copy-form">' +
          line(title) +
          grid(
            choice('entryId', '文案条目', entries(w, entryId), entryId),
            choice('usageId', '使用位置', positionList(idx, entryId, link.usageId), link.usageId || '')
          ) +
          '<div data-sample-box></div>' +
          grid(choice('variant', '表达版本', [], ''), choice('revisionId', '试排候选', [], '')) +
          grid(
            choice('shortVariant', '短版', [], ''),
            number('limit', '长度建议，0 为不限', link.limit || 0, 0, 1)
          ) +
          U.note('sample', '示例占位', link.sample ?? caption(target)) +
          vars.html +
          (place.node
            ? '<details open><summary>放不下时按顺序尝试</summary><div data-order>' +
              (style.order || defaultOrder).map(fitRow).join('') +
              '</div>' +
              act('add', '＋ 适配方式') +
              grid(
                number('min', '最小字号', style.min || 12, 1),
                number('lines', '最多行数', style.lines || 3, 1, 1),
                number('maxW', '最大宽度', style.maxW || Math.round(target.w * 1.5), 1),
                number('maxH', '最大高度', style.maxH || Math.round(target.h * 2), 1)
              ) +
              line('只有正式短版可替换原文。省略时保留全文入口。') +
              '</details>'
            : '') +
          U.note('feedback', '给文案策划的修改建议', link.feedback || '') +
          line('保存此处的呈现设置和建议。改稿、批准与位置确认在文案策划中完成。') +
          '</div>',
        (d, k, fd) => {
          const fit = place.node
            ? { order: fd.getAll('fit'), lines: +d.lines, min: +d.min, maxW: +d.maxW, maxH: +d.maxH }
            : { order: ['strict'] };
          if (!fit.order.length || new Set(fit.order).size !== fit.order.length)
            return '请至少设置一项适配方式，每项只需一次';
          if (fit.order.slice(0, -1).some((v) => ['strict', 'scroll', 'ellipsis'].includes(v)))
            return '保留全文、滚动或省略号只能放在最后';
          const cfg = {
            fit,
            limit: +d.limit,
            variables: vars.read(f, d),
            feedback: d.feedback,
            sample: d.sample
          };
          for (const key of ['entryId', 'usageId', 'variant', 'shortVariant', 'revisionId'])
            if (d.entryId && d[key]) cfg[key] = d[key];
          commit((c) => {
            let fresh;
            const src = place.selected ? U.values(c, place.node, s.scope, U.screen(c)) : target;
            if (old && src?.copyId === old.id && U.copyUsage(c.state).get(old.id) === 1) {
              fresh = { id: old.id, name: title, ...cfg };
              c.design.uiCopyLinks[c.design.uiCopyLinks.indexOf(old)] = fresh;
            } else fresh = U.create(c.design.uiCopyLinks, title, cfg);
            if (place.selected) U.edit(c, place.node, { copyId: fresh.id }, s.scope);
            else target.copyId = fresh.id;
          });
        },
        '保存设置'
      );
      const fieldValue = (k) => f.elements[k].value;
      const update = (reset = false) => {
        const entry = fieldValue('entryId');
        if (reset) f.elements.usageId.innerHTML = options(positionList(idx, entry, ''), '');
        const variants = [...new Set(['default', ...(idx?.all(entry) || []).map((r) => r.variant)])];
        const list = variants.map((k) => [k, k === 'default' ? '默认' : k]);
        f.elements.variant.innerHTML = options(
          keepId(list, reset ? '' : link.variant),
          reset ? 'default' : link.variant || 'default'
        );
        f.elements.shortVariant.innerHTML = options(
          keepId([['', '未指定'], ...list.filter((v) => v[0] !== 'default')], reset ? '' : link.shortVariant),
          reset ? '' : link.shortVariant || ''
        );
      };
      const revisions = (id = '') => {
        const rows = (idx?.all(fieldValue('entryId')) || []).filter(
          (r) => r.variant === fieldValue('variant')
        );
        f.elements.revisionId.innerHTML = options(
          keepId([['', '未指定候选'], ...rows.map((r) => [r.id, revisionName(r)])], id),
          id
        );
      };
      function sample() {
        const data = U.resolveCopy(c, Object.fromEntries(new FormData(f)), {
          ...U.types(c),
          edition: 'formal'
        });
        const candidate = idx?.revisions.get(fieldValue('revisionId'));
        f.querySelector('[data-sample-box]').innerHTML =
          (data.entry
            ? line([data.status, data.gap].filter(Boolean).join(' · '))
            : line('尚未关联正式文案。可以先指定适配规则和示例。')) +
          (data.revision ? '<p class="ui-copy-reading">' + esc(data.revision.text) + '</p>' : '') +
          (candidate ? line('候选 · ' + candidate.text) : '');
      }
      f.addEventListener('change', (e) => {
        const k = e.target.name;
        if (k === 'entryId') {
          update(true);
          revisions();
        }
        if (k === 'variant') revisions();
        vars.show(f);
        sample();
      });
      f.addEventListener('click', (e) => {
        const b = e.target.closest('[data-copy-act]');
        if (!b) return;
        const row = b.closest('.ui-order,.ui-variable');
        if (b.dataset.copyAct === 'up' && row?.previousElementSibling) row.previousElementSibling.before(row);
        if (b.dataset.copyAct === 'remove') row?.remove();
        if (b.dataset.copyAct === 'add')
          f.querySelector('[data-order]').insertAdjacentHTML('beforeend', fitRow('grow'));
        if (b.dataset.copyAct === 'variable') {
          f.querySelector('[data-vars]').insertAdjacentHTML('beforeend', vars.row());
          vars.show(f);
        }
      });
      update();
      revisions(link.revisionId);
      vars.show(f);
      sample();
    }
    function places(id) {
      const c = E.c,
        rows = surfaces(c);
      const list = rows
        .map(({ source, title }, i) => {
          const data = U.resolveCopy(c, U.copyOf(c, source));
          return (
            '<div class="ui-copy-slot"><div>' +
            esc(title) +
            '<small>' +
            esc([data.status, data.gap].filter(Boolean).join(' · ')) +
            '</small></div><div>' +
            (data.entry ? button('copyOpen', '原文', i) : '') +
            button('copyAt', '设置', i) +
            '</div></div>'
          );
        })
        .join('');
      E.actions.copyAt = (i) => {
        const p = rows[i];
        if (!p.node) return copyDialog(p);
        const plan = p.plan || U.find(U.plans(c.state), p.sheet?.recommendedId || p.sheet?.sourceId);
        const sheet = p.sheet || U.primary(c.state, plan?.id) || c.sheet;
        const ctx = U.context(c.state, {
          ...s,
          plan: plan?.id || s.plan,
          sheet: sheet.id,
          page: p.page?.id || '',
          view: 'canvas',
          walk: null
        });
        if (U.project(ctx, p.source).locked) return host.toast('请先解锁该图层');
        if (p.source.componentId || s.scope !== 'base') return locateNode(p, ctx);
        copyDialog({ ...p, node: p.source });
      };
      E.actions.copyOpen = (i) => openSource(U.resolveCopy(c, U.copyOf(c, rows[i].source)));
      const f = bind(
        decide(
          '文案使用位置',
          '<div class="ui-copy-form">' +
            line('图层设置使用通用布局。场景覆盖请在对应画布选择图层。') +
            '<input type="search" placeholder="搜索页面、图层、反馈或教学" aria-label="搜索使用位置" data-copy-search>' +
            (list || line('还没有可关联的文字图层、提示或教学。')) +
            '</div>',
          null,
          '关闭'
        ),
        E
      );
      const active = rows.findIndex((r) => r.source.copyId === id && id);
      if (active >= 0) {
        const box = f.querySelectorAll('.ui-copy-slot')[active];
        box.scrollIntoView({ block: 'center' });
        box.querySelector('button').focus();
      }
      f.querySelector('[data-copy-search]').oninput = (e) => {
        const q = e.target.value.trim().toLowerCase();
        Array.from(f.querySelectorAll('.ui-copy-slot')).forEach(
          (el, i) => (el.hidden = !rows[i].title.toLowerCase().includes(q))
        );
      };
    }
    function locateNode(p, c) {
      E.changeView('canvas');
      Object.assign(s, {
        sheet: c.sheet.id,
        plan: c.scheme.id,
        page: c.settings.page,
        selected: [U.viewId(c, p.source)],
        tab: 'layers'
      });
      E.draw();
      host.reveal('right');
    }
    function assetRefs(id) {
      const asset = U.find(E.c.design.uiAssets, id),
        idx = U.writingIndex(E.c.state),
        w = E.c.state.writing;
      let i = 0;
      const row = (v) => {
        const k = 'r' + i++ + '-';
        return `<div class="ui-variable" data-ref="${k}">${
          grid(
            choice(k + 'entry', '原文条目', entries(w, v.entryId), v.entryId || ''),
            choice(k + 'revision', '素材实际使用的版本', [], '')
          ) +
          grid(field(k + 'where', '画面区域或时间段', v.where || ''), choice(k + 'usage', '使用位置', [], ''))
        }<div data-ref-info></div><div>${act('remove', '移除本处')}</div></div>`;
      };
      const refs = asset.copyRefs || [];
      const f = decide(
        '登记素材内文案',
        '<div class="ui-copy-form">' +
          line(asset.name + ' · ' + asset.kind) +
          line('按图片、语音和动画中的实际内容登记。原文变更后会标出旧版本。') +
          '<div data-refs>' +
          refs.map(row).join('') +
          '</div>' +
          act('add', '＋ 登记一处') +
          (!w ? line('此工程暂未接入文案库。原有登记仍可查阅。') : '') +
          '</div>',
        (d, k, fd) => {
          const list = Array.from(f.querySelectorAll('[data-ref]'), (el) => {
            const p = el.dataset.ref;
            const revisionId = d[p + 'revision'],
              entryId = d[p + 'entry'],
              usageId = d[p + 'usage'],
              r = idx?.revisions.get(revisionId);
            if (!r) {
              const prev = refs.find((x) => x.revisionId === revisionId && x.entryId === entryId);
              U.check(prev, '请从文案策划选择实际使用的版本');
              return { ...prev, where: d[p + 'where'] };
            }
            U.check(entryId === r.entryId, '条目与版本不匹配');
            return {
              entryId,
              revisionId,
              lang: r.lang,
              variant: r.variant,
              ...(usageId ? { usageId } : {}),
              where: d[p + 'where']
            };
          });
          commit(() => (asset.copyRefs = list));
        },
        '保存登记'
      );
      function refresh(el, v = {}) {
        const key = el.dataset.ref,
          entryId = f.elements[key + 'entry'].value;
        f.elements[key + 'revision'].innerHTML = options(
          keepId(
            [['', '选择版本'], ...(idx?.all(entryId) || []).map((r) => [r.id, revisionName(r)])],
            v.revisionId
          ),
          v.revisionId || ''
        );
        f.elements[key + 'usage'].innerHTML = options(positionList(idx, entryId, v.usageId), v.usageId || '');
        hint(el, v);
      }
      function hint(el, v = {}) {
        const k = el.dataset.ref,
          r = idx?.revisions.get(f.elements[k + 'revision'].value);
        el.querySelector('[data-ref-info]').innerHTML = r
          ? line(
              r.text +
                ' · ' +
                U.embeddedStatus(E.c, {
                  entryId: r.entryId,
                  lang: r.lang,
                  variant: r.variant,
                  revisionId: r.id,
                  usageId: f.elements[k + 'usage'].value
                }).status
            )
          : v.entryId
            ? line('版本未找到，请核对引用')
            : '';
      }
      Array.from(f.querySelectorAll('[data-ref]')).forEach((el, i) => refresh(el, refs[i]));
      f.onchange = (e) => {
        const el = e.target.closest('[data-ref]');
        if (!el) return;
        if (e.target.name.endsWith('-entry')) refresh(el);
        else hint(el);
      };
      f.addEventListener('click', (e) => {
        const k = e.target.closest('[data-copy-act]')?.dataset.copyAct;
        if (k === 'remove') e.target.closest('[data-ref]').remove();
        if (k === 'add') {
          const group = f.querySelector('[data-refs]');
          group.insertAdjacentHTML('beforeend', row({}));
          refresh(group.lastElementChild);
        }
      });
    }
    function copyFeedback() {
      const a = E.row()?.a,
        link = U.copyOf(E.c, a);
      if (!link) return;
      const data = U.resolveCopy(E.c, link);
      const text = [
        data.entry?.title || link.name,
        data.revision ? 'V' + data.revision.number : '',
        data.usage?.name || '',
        link.limit ? '建议最多 ' + link.limit + ' 字' : '',
        link.feedback
      ]
        .filter(Boolean)
        .join(' · ');
      const f = decide(
        '转交试排意见',
        U.note('msg', '可复制到文案策划的修改意见', text),
        () => {
          openSource(data);
        },
        data.entry ? '定位原文' : '关闭'
      );
      f.elements.msg.select();
    }
    E.extend('assetFields', (a) => {
      if (!a.id) return '';
      const refs = a.copyRefs || [];
      return (
        '<div>' +
        button('assetRefs', '素材内文案 · ' + refs.length, a.id) +
        refs
          .map((ref) =>
            line([ref.where, ref.lang, U.embeddedStatus(E.c, ref).status].filter(Boolean).join(' · '))
          )
          .join('') +
        '</div>'
      );
    });
    E.extend('inspector', ({ a, n }) => {
      if (!eligible(a)) return '';
      const link = U.copyOf(E.c, a),
        data = a.copy;
      return part(
        '玩家文字',
        (data
          ? value('来源', data.entry?.title || data.status) +
            value('当前版本', data.status + (data.revision ? ' · V' + data.revision.number : '')) +
            (data.gap ? note(data.gap) : '')
          : '') +
          (a.print ? note(a.print.value) + (a.print.overflow ? note('当前尺寸放不下全文。') : '') : '') +
          B('playerCopy', 'text', '文案与适配') +
          (data?.entry ? B('sourceText', 'book', '定位原文') : '') +
          (link?.feedback || link?.limit ? B('copyFeedback', 'file', '转交意见') : '') +
          B('languageCompare', 'eye', '试排') +
          (a.print?.truncated || a.print?.overflow || a.print?.applied.includes('short')
            ? B('fullCopy', 'book', '查看全文')
            : '')
      );
    });
    E.extend('trackExtra', (t) =>
      ['message', 'sound'].includes(t.channel) ? part('玩家提示', B('trackCopy', 'text', '文案与字幕')) : ''
    );
    Object.assign(E.actions, {
      copyPlaces: places,
      assetRefs,
      copyFeedback,
      sourceText: () => openSource(E.row().a.copy),
      playerCopy() {
        const r = E.row();
        if (r)
          copyDialog({
            node: r.n,
            source: r.a,
            selected: true,
            title: (r.a.label || r.a.type) + ' · ' + U.range[s.scope]
          });
      },
      trackCopy() {
        const t = E.currentTrack();
        if (t) copyDialog({ source: t, title: E.currentFeedback().name + ' / ' + t.name });
      },
      fullCopy() {
        const a = E.row()?.a;
        if (a?.print)
          decide('完整文字', '<p class="ui-copy-reading">' + esc(a.print.full) + '</p>', null, '关闭');
      }
    });
  });
  U.copySurfaces = surfaces;
})();

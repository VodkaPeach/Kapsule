'use strict';
(() => {
  const P = window.PG;
  const { btn, ib, dialog, note, input, select, check, pairs, bind, heading, esc } = P.ui;
  const grid = (...body) => '<div class="pg-delivery-grid">' + body.join('') + '</div>';
  const choice = (field, label, items, opt) => select(field, label, Object.entries(items), opt[field]);
  const selected = (field, label, opts, values) =>
    '<div class="pg-delivery-picks" role="group" aria-label="' +
    label +
    '">' +
    opts.map(([id, name]) => check(field, name, values.includes(id), id)).join('') +
    '</div>';
  const num = (key, label, v) => input(key, label, v, 'number', '', 'min="0" step="1" required');
  const inputKind = (opt) => P.scopeKind(opt.scope, opt);
  function initial(e) {
    const opt = P.defaults.growthPresets();
    opt.name = e.graph?.name || e.s.meta.title || '成长与解锁';
    if (e.graph) {
      opt.scope = 'growthGraphs';
      opt.ids = [e.graph.id];
    }
    if (e.ui.density !== 'auto') opt.density = e.ui.density;
    opt.foldedIds = e.d.growthZones.filter((z) => z.collapsed && z.graphId === e.graph?.id).map((z) => z.id);
    opt.fold = 'saved';
    return opt;
  }
  const graphic = (opt) => ['png', 'svg', 'pdf'].includes(opt.format);
  function message(opt) {
    if (opt.format === 'json')
      return (
        '可重新导入。保留所选设计的原始备注和必要依赖。' +
        (opt.scope === 'all' ? '整个工作区还会包含快照、交付设置和走查历史。' : '')
      );
    if (opt.format === 'engine')
      return '保留稳定标识、成本、效果、结算与重置规则。排除布局、备注和走查历史。';
    const hints = [];
    if (opt.scope === 'growthRange') hints.push('逐级明细只列所选区间。');
    else if (opt.scope !== 'all') hints.push('包含所需的上游依赖。');
    if (opt.format === 'html') {
      if (opt.scope === 'growthRange' || opt.scope === 'growthCurves' || !opt.effects || !opt.costs)
        hints.push('当前范围仅供阅读。');
      else hints.push('断网可读。只带完整可用的起点与方案，操作不写回工程。');
    }
    if (graphic(opt) && opt.density === 'compact') hints.push('紧凑图纸只列成长项概览及选定报告。');
    if (opt.format === 'png') hints.push('多页 PNG 会打包成 ZIP。');
    if (opt.report && opt.costs && opt.effects && opt.scope === 'all') hints.push('包含已保存走查的摘要。');
    if (opt.includeNotes) hints.push('已包含设计备注，请核对分享范围。');
    return hints.join('');
  }
  function open(e,format) {
    const d = dialog('交付成长设计', '', 'pg-delivery');
    const root = d.querySelector('.pg-content');
    const footer = document.createElement('footer');
    d.append(footer);
    const a = e.a.root || e.a;
    let opt = {...initial(e), ...(format ? {format} : {})},
      key = '',
      active = null;
    const setInfo = (text, warn = false) => {
      const out = footer.querySelector('[role=status]');
      out.textContent = text;
      out.classList.toggle('pg-warning', warn);
    };
    function scopes() {
      const k = inputKind(opt);
      const choices = choice('scope', '交付范围', P.deliveryScopes, opt);
      const range = opt.scope === 'growthRange';
      const rangeTypes = Object.fromEntries(P.rangeKinds.map((k) => [k, P.labels[k]]));
      const switches = range
        ? grid(choices, choice('rangeKind', '逐级对象', rangeTypes, opt)) +
          grid(num('from', '从哪一级', opt.from), num('to', '到哪一级', opt.to))
        : choices;
      if (k === 'all') return switches;
      const list = e.d[k].map((r) => [
        r.id,
        [a.caption('growthGraphs', r.graphId), r.name].filter(Boolean).join(' / ')
      ]);
      const picked =
        k === 'growthItems' && e.ui.selected.size
          ? btn('useSelected', '使用当前选区', '', '', 'pg-flat')
          : '';
      const actions =
        btn('selectAll', '全选', '', '', 'pg-flat') + btn('clearAll', '清空', '', '', 'pg-flat');
      return (
        switches +
        (list.length
          ? heading(
              P.labels[k] + ' · 已选 ' + opt.ids.length,
              '<div class="pg-row">' + picked + actions + '</div>'
            ) + selected('ids', P.labels[k], list, opt.ids)
          : note('暂无可选的' + P.labels[k] + '。'))
      );
    }
    function presentation() {
      const help = message(opt);
      const description = help
        ? note(
            help,
            opt.format === 'json' || (opt.includeNotes && opt.format !== 'engine') ? 'pg-warning' : ''
          )
        : '';
      if (opt.format === 'json') return description;
      let body = '';
      if (opt.format === 'engine') body += choice('values', '曲线与单级覆盖', P.deliveryValues, opt);
      else {
        const show = opt.costs && opt.effects && !['growthRange', 'growthCurves'].includes(opt.scope);
        body += grid(
          choice('density', '信息密度', P.deliveryDensities, opt),
          choice('levels', '等级显示', P.deliveryLevels, opt)
        );
        if (
          (graphic(opt) || opt.format === 'html') &&
          e.d.growthZones.length &&
          opt.scope !== 'growthRange'
        ) {
          const zones = e.d.growthZones.filter(
            (r) =>
              opt.scope === 'all' ||
              (opt.scope === 'growthGraphs' && opt.ids.includes(r.graphId)) ||
              (opt.scope === 'growthZones' && opt.ids.includes(r.id)) ||
              (inputKind(opt) === 'growthItems' &&
                opt.ids.some((id) => a.growthItems.get(id)?.zoneId === r.id))
          );
          if (zones.length)
            body +=
              choice('fold', '分区显示', P.deliveryFolds, opt) +
              (opt.fold === 'saved' ? selected('foldedIds', '折叠分区', pairs(zones), opt.foldedIds) : '');
        }
        body +=
          '<div class="pg-delivery-flags">' +
          Object.entries(P.deliverySwitches)
            .filter(([k]) => show || !['checks', 'report'].includes(k))
            .map(([k, label]) => check(k, label, opt[k]))
            .join('') +
          '</div>';
      }
      if (
        opt.scope !== 'growthRange' &&
        (e.d.growthTracks.some((t) => !t.max) ||
          e.d.growthItems.some((n) => !Number.isFinite(P.ceiling(P.config(a, n))))) &&
        (opt.format !== 'engine' || opt.values === 'levels')
      )
        body += num('to', '无限等级展开至', opt.to);
      return body + description;
    }
    function validate() {
      let ok = true;
      try {
        P.deliveryOptions(e.s, opt);
        const n =
          opt.scope === 'all'
            ? e.d.growthItems.length + ' 个成长项'
            : '已选 ' + opt.ids.length + ' 个' + P.labels[inputKind(opt)];
        setInfo(n + (opt.scope === 'growthRange' ? ' · ' + opt.from + '–' + opt.to + ' 级' : ''));
      } catch (err) {
        setInfo(err.message, true);
        ok = false;
      }
      for (const el of d.querySelectorAll('[data-pg=download],[data-pg=savePreset],[data-pg=copyPreset]'))
        el.disabled = !ok;
      return ok;
    }
    function render() {
      const focus = document.activeElement;
      const cursor = focus?.dataset.field;
      const before = root.scrollTop,
        left = root.querySelector('.pg-delivery-picks')?.scrollTop || 0;
      const presets = [['', '本次设置'], ...pairs(e.d.growthPresets)];
      const head =
        '<div class="pg-presets">' +
        select('preset', '已存设置', presets, key) +
        btn('savePreset', key ? '更新设置' : '保存设置') +
        (key ? btn('copyPreset', '另存') + ib('removePreset', '删除设置', 'remove', '', 'pg-danger') : '') +
        '</div>';
      root.innerHTML =
        head +
        grid(input('name', '交付名称', opt.name), choice('format', '文件格式', P.deliveryFormats, opt)) +
        '<div class="pg-delivery-columns"><section>' +
        scopes() +
        '</section><section>' +
        presentation() +
        '</section></div>';
      footer.innerHTML =
        '<span role="status"></span>' + btn('download', '下载文件', 'download', '', 'pg-primary');
      validate();
      if (cursor && focus.closest('dialog') !== d) {
        const target = [...root.querySelectorAll('[data-field]')].find(
          (el) => el.dataset.field === cursor && el.dataset.key === focus.dataset.key
        );
        target?.focus({ preventScroll: true });
      }
      root.scrollTop = before;
      const picks = root.querySelector('.pg-delivery-picks');
      if (picks) picks.scrollTop = left;
    }
    function choose(k) {
      key = k;
      opt = key ? structuredClone(e.d.growthPresets.find((v) => v.id === key)) : initial(e);
      render();
    }
    function store(copy = false) {
      if (!validate()) return;
      const name = opt.name.trim();
      if (e.d.growthPresets.some((v) => v.name === name && (v.id !== key || copy))) {
        setInfo('名称已使用，请换一个交付名称。', true);
        root.querySelector('[name=name]').select();
        return;
      }
      const id = copy || !key ? P.id() : key;
      if (
        !e.edit((design) => {
          const v = structuredClone({ ...opt, name, id });
          const i = design.growthPresets.findIndex((r) => r.id === id);
          if (i < 0) design.growthPresets.push(v);
          else design.growthPresets[i] = v;
        }, false)
      )
        return setInfo('请先结束正在进行的操作。', true);
      choose(id);
      setInfo('已将「' + name + '」保存到当前工程。');
    }
    function remove() {
      const current = e.d.growthPresets.find((v) => v.id === key);
      if (!current || !confirm('从工程中删除交付设置「' + current.name + '」？')) return;
      if (
        e.edit((d) => {
          d.growthPresets = d.growthPresets.filter((r) => r.id !== key);
        }, false)
      )
        choose('');
    }
    const stop = () => {
      if (!active) return;
      active = null;
      root.inert = false;
      render();
      setInfo('已取消，未下载文件。');
    };
    async function download() {
      if (active || !validate()) return;
      const ticket = (active = {});
      const alive = () => d.open && active === ticket;
      footer.innerHTML = '<span role="status"></span><progress></progress>' + btn('cancelFile', '取消');
      root.inert = true;
      footer.querySelector('button').focus({ preventScroll: true });
      const progress = ({ step, count, size }) => {
        if (!alive()) return;
        setInfo(step);
        const bar = footer.querySelector('progress');
        bar.max = size || 1;
        bar.value = count || 0;
      };
      let result,
        error = '';
      try {
        result = await P.growthFile(e.s, opt, progress, alive);
        if (alive() && result) K.archive.download(result.name, result.blob);
      } catch (err) {
        error = err.message;
      }
      if (!alive()) return;
      active = null;
      root.inert = false;
      render();
      if (error) setInfo(error, true);
      else if (result) setInfo('已生成 ' + result.name);
    }
    const resetIds = () => {
      const k = inputKind(opt);
      opt.ids =
        k === 'growthGraphs' && e.graph
          ? [e.graph.id]
          : k === 'growthItems' && e.ui.selected.size
            ? [...e.ui.selected]
            : k !== 'all' && e.d[k].length
              ? [e.d[k][0].id]
              : [];
      opt.foldedIds = [];
    };
    const change = {
      preset: choose,
      scope: (v) => {
        opt.scope = v;
        if (v !== 'growthRange') {
          opt.from = 1;
          if (!Number.isSafeInteger(opt.to) || opt.to < 1) opt.to = 100;
        }
        resetIds();
        render();
      },
      rangeKind: (v) => {
        opt.rangeKind = v;
        resetIds();
        render();
      }
    };
    for (const k of ['density', 'levels', 'format', 'values', 'fold', ...Object.keys(P.deliverySwitches)])
      change[k] = (v) => {
        opt[k] = v;
        render();
      };
    for (const k of ['ids', 'foldedIds'])
      change[k] = (on, id) => {
        opt[k] = on ? [...new Set([...opt[k], id])] : opt[k].filter((v) => v !== id);
        if (k === 'ids') opt.foldedIds = [];
        render();
      };
    root.addEventListener('input', (ev) => {
      const el = ev.target,
        k = el.dataset.field;
      if (!['name', 'from', 'to'].includes(k)) return;
      opt[k] = k === 'name' ? el.value : el.valueAsNumber;
      validate();
    });
    bind(
      d,
      {
        savePreset: () => store(),
        copyPreset: () => store(true),
        removePreset: remove,
        download,
        cancelFile: stop,
        useSelected: () => {
          opt.ids = [...e.ui.selected];
          opt.foldedIds = [];
          render();
        },
        selectAll: () => {
          opt.ids = e.d[inputKind(opt)].map((r) => r.id);
          render();
        },
        clearAll: () => {
          opt.ids = [];
          opt.foldedIds = [];
          render();
        }
      },
      change
    );
    render();
  }
  P.modules.push((e) => {
    P.deliverFromProject = format => open(e,format);
    e.actions.deliver = () => open(e);
  });
})();

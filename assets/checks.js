'use strict';
(() => {
  const { ui, esc, button, select, update, redraw, ports, platforms, context } = K;
  function compare(c) {
    if (!c.controls.plans.some((p) => p.id === ui.compare)) return;
    return context(c.state, { ...ui, plan: ui.compare, scene: ui.compareScene ?? c.scene });
  }
  function signature(c, r) {
    return JSON.stringify([
      r.keys,
      r.targets,
      r.mode,
      r.trigger,
      r.priority,
      r.policy,
      r.condition,
      r.refs,
      r.duration,
      r.interval,
      r.custom,
      r.threshold,
      r.directions,
      r.platform === 'touch'
        ? r.keys.map((k) => {
            const n = K.touch.owner(c, k);
            return n && K.touch.project(n, K.touch.screen(c), false, c);
          })
        : null
    ]);
  }
  function diff(c, id, p) {
    const other = compare(c);
    if (!other) return '';
    const a = K.cell(c, id, p),
      b = K.cell(other, id, p);
    if (!a.rows.length && b.rows.length) return '新增';
    if (a.rows.length && !b.rows.length) return '缺失';
    return a.status === b.status &&
      a.rows.map((r) => signature(c, r)).join() === b.rows.map((r) => signature(other, r)).join()
      ? '相同'
      : '变更';
  }
  K.diffClass = (c, id, p) => (['新增', '缺失', '变更'].includes(diff(c, id, p)) ? 'different' : '');
  K.diffText = (c, id, p) => {
    const state = diff(c, id, p);
    if (!state) return '';
    const other = compare(c);
    return (
      '<small>对照 · ' +
      state +
      ' ' +
      esc(
        K.cell(other, id, p)
          .rows.map((r) => K.position(other, r))
          .join('、')
      ) +
      '</small>'
    );
  };
  K.changes.compare = (id) => {
    ui.compare = id;
    ui.compareScene = undefined;
    redraw();
  };
  K.changes.compareScene = (id) => {
    ui.compareScene = id;
    redraw();
  };
  K.matrixTools = (c) => {
    const other = compare(c);
    return (
      button('toggleMatrix', ui.onlyConflict ? '全部状态' : '只看冲突', 'onlyConflict') +
      select(
        'compare',
        [['', '不比较'], ...c.controls.plans.map((p) => [p.id, p.name])],
        ui.compare,
        '对照'
      ) +
      (other
        ? select(
            'compareScene',
            [['', '通用'], ...other.scheme.scenes.map((s) => [s.id, s.name])],
            other.scene,
            ''
          )
        : '')
    );
  };
  function suggest(c) {
    const id = ui.selected;
    if (!id) return;
    const owners = new Map(c.state.instances.map((n) => [n.id, n.capsuleId]));
    const related = c.state.edges
      .map((e) => ({ ...e, from: owners.get(e.from), to: owners.get(e.to) }))
      .filter((e) => e.from !== e.to && (e.from === id || e.to === id));
    if (!related.length) return;
    K.$('#resource-detail').insertAdjacentHTML(
      'beforeend',
      '<section><h3>关联机制</h3>' +
        related
          .map((e) => {
            const other = e.from === id ? e.to : e.from;
            const type = c.state.relationTypes.find((r) => r.id === e.relationTypeId);
            const links = c.rows
              .filter((r) => r.targets.includes(other))
              .map((r) => platforms[r.platform] + ' ' + K.position(c, r));
            return (
              '<p>' +
              esc(type?.name) +
              ' · ' +
              esc(c.title(other)) +
              '<br>' +
              esc(links.join('、') || '无直接映射') +
              '</p>' +
              button('suggestIndirect', '若由关联机制触发，标为间接', other) +
              button('suggestPair', '加入协同检查', other)
            );
          })
          .join('') +
        '</section>'
    );
  }
  K.actions.suggestIndirect = (other) => {
    const c = K.ctx,
      id = ui.selected;
    if (
      !confirm(
        '若「' +
          c.title(id) +
          '」仅由「' +
          c.title(other) +
          '」间接触发，可取消直接映射要求。确认标为间接触发？'
      )
    )
      return;
    update(() => {
      (c.scheme.requirements ??= {})[id] = { ...K.requirement(c, id), status: '间接触发' };
    });
  };
  K.actions.suggestPair = (other) => {
    const c = K.ctx,
      id = ui.selected;
    if (!K.role(c.state, c.item(other))) return K.toast('关联胶囊需要先归入动作或道具');
    if (confirm('两个机制有关联。加入操作组合以检查同时操作的占用？'))
      update(() => {
        (c.scheme.combos ??= []).push({
          id: K.uid(),
          name: c.title(id) + '＋' + c.title(other),
          ids: [id, other]
        });
      });
  };
  // Free text is descriptive. Only a declared policy can rule out competition.
  function competition(a, b) {
    if ([a.policy, b.policy].includes('允许同时触发')) return ['提示', '已允许同时触发'];
    if ([a.policy, b.policy].includes('条件互斥')) return ['提示', '已声明条件互斥'];
    if (a.mode === '组合输入' || b.mode === '组合输入') {
      if (a.keys.join() !== b.keys.join()) return ['警告', '组合输入与其他操作竞争'];
    } else if (a.keys.join() !== b.keys.join()) return ['警告', '共用部分输入位'];
    if (
      a.trigger !== b.trigger ||
      (a.mode !== b.mode && !!(a.mode !== '单输入' && b.mode !== '单输入')) ||
      a.duration !== b.duration ||
      a.interval !== b.interval
    )
      return ['警告', '触发时间或顺序可能竞争'];
    if (a.condition || b.condition || JSON.stringify(a.refs || []) !== JSON.stringify(b.refs || []))
      return ['警告', '条件是否互斥需要确认'];
    return ['错误', '互斥操作在相同条件下重复绑定'];
  }
  const extensions = [];
  function checks(c) {
    const result = [];
    function issue(level, reason, advice, platform, id, key = '', signature = '') {
      const token = JSON.stringify([
        c.scheme.id,
        c.scene,
        platform,
        platform === 'gamepad' ? c.settings.model : '',
        id,
        key,
        reason,
        signature
      ]);
      result.push({
        token,
        level,
        reason,
        advice,
        platform,
        id,
        key,
        plan: c.scheme.id,
        scene: c.scene,
        model: c.settings.model,
        ...c.controls.reviews?.[token]
      });
    }
    for (const p of ports) {
      const slots = new Set(K.visible(c, p));
      const rows = c.rows.filter((r) => r.platform === p);
      for (const i of c.items)
        if (K.missing(c, i.id, p)) issue('错误', '必须映射缺失', '补齐绑定或更新适用范围', p, i.id);
      for (const [i, r] of rows.entries()) {
        const id = r.targets[0],
          key = r.keys[0];
        const report = (level, reason, advice) => issue(level, reason, advice, p, id, key, r.id);
        if (r.targets.some((t) => !K.role(c.state, c.item(t))) || r.refs?.some((t) => !c.item(t)))
          report('错误', '引用缺失', '检查目标及条件引用');
        if (r.keys.some((k) => !slots.has(k))) report('警告', '布局缺少输入位', '切换设备布局或重新分配');
        if (r.source.endsWith('覆盖')) report('提示', '已设置局部覆盖', '核对覆盖来源和适用范围');
        for (const b of rows.slice(i + 1)) {
          const shared = r.keys.find((k) => b.keys.includes(k));
          if (!shared) continue;
          const [level, reason] = competition(r, b);
          issue(level, reason, '与「' + K.describe(c, b) + '」共用，核对优先级、条件或换键', p, id, shared, [
            r.id,
            b.id
          ]);
          result.at(-1).also = b.targets;
        }
      }
    }
    for (const ext of extensions) ext(c, issue);
    return result;
  }
  const cache = new WeakMap();
  function current(c) {
    if (!cache.has(c)) cache.set(c, checks(c));
    return cache.get(c);
  }
  K.conflict = (c, id) =>
    current(c).some((x) => x.level !== '提示' && !x.resolution && (x.id === id || x.also?.includes(id)));
  let entries = [];
  const isActive = (r) => !r.resolution;
  function panel(c) {
    suggest(c);
    const own = current(c);
    entries = ui.allChecks
      ? c.controls.plans.flatMap((p) =>
          ['', ...p.scenes.map((s) => s.id)].flatMap((scene) =>
            checks(context(c.state, { ...ui, plan: p.id, scene }))
          )
        )
      : own;
    const levels = ['错误', '警告', '提示'];
    const count =
      levels
        .map((level) => [level, entries.filter((x) => x.level === level && isActive(x)).length])
        .filter(([, n]) => n)
        .map(([level, n]) => n + ' 项' + level)
        .join('，') || '无待处理项';
    const panel = K.$('#checks');
    panel.innerHTML =
      '<div class="map-row">' +
      button('toggleMatrix', (ui.checks ? '收起检查' : '检查') + '　' + count, 'checks') +
      button('toggleMatrix', ui.markersOff ? '显示标记' : '隐藏标记', 'markersOff') +
      (ui.checks ? button('toggleMatrix', ui.allChecks ? '当前场景' : '所有方案与场景', 'allChecks') : '') +
      '</div>' +
      (ui.checks
        ? '<div class="issues">' +
          (entries.length ? '' : '<p class="section-note">当前检查范围内没有发现问题。</p>') +
          entries
            .map((r, i) => {
              const p = c.controls.plans.find((p) => p.id === r.plan);
              const where = [
                p.name,
                K.sceneName(p, r.scene),
                platforms[r.platform],
                r.platform === 'gamepad' ? r.model : '',
                K.label(c, r.platform, r.key),
                c.title(r.id)
              ]
                .filter(Boolean)
                .join(' / ');
              return `<article data-level="${r.level}"><strong>${r.level} · ${esc(r.reason)}</strong>　${esc(where)}
        <div>${esc(r.advice)}</div>${button('spot', '定位', i)}
        ${r.resolution ? esc(r.resolution + ' ' + r.note) + button('resumeCheck', '恢复检查', i) : button('ack', '确认', i) + button('ignore', '忽略', i)}</article>`;
            })
            .join('') +
          '</div>'
        : '');
    const other = compare(c);
    for (const el of document.querySelectorAll('#device-drawing [data-key]')) {
      const p = el.closest('[data-layout]').dataset.layout,
        k = el.dataset.key;
      if (
        !ui.markersOff &&
        own.some((r) => isActive(r) && r.level !== '提示' && r.platform === p && K.physical(p, r.key) === k)
      )
        el.classList.add('issue-mark');
      if (other) {
        const fingerprint = (ctx) =>
          ctx.rows
            .filter((r) => r.platform === p && r.keys.includes(k))
            .map((r) => signature(ctx, r))
            .join();
        if (fingerprint(c) !== fingerprint(other)) el.classList.add('different');
      }
    }
  }
  K.actions.spot = (i) => {
    const r = entries[i];
    Object.assign(ui, { plan: r.plan, scene: r.scene, model: r.model, checks: false });
    K.show(r.platform, r.id, r.key);
    K.reveal('right');
  };
  function review(i, resolution) {
    const r = entries[i];
    const note = resolution === '忽略' ? prompt('填写忽略理由')?.trim() : '';
    if (resolution === '忽略' && !note) return K.toast('未填写理由，检查保留');
    update((c) => {
      const reviews = (c.controls.reviews ??= {});
      if (resolution) reviews[r.token] = { resolution, note };
      else delete reviews[r.token];
    });
  }
  K.actions.ack = (i) => review(i, '已确认');
  K.actions.ignore = (i) => review(i, '忽略');
  K.actions.resumeCheck = (i) => review(i, '');
  K.panels.push(panel);
  Object.assign(K, { diff, checks, extensions, competition });
})();

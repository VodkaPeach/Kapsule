'use strict';
(() => {
  const P = window.PG,
    { esc, icon, options, btn, ib, row, note, heading, input, select, memo, pairs, form, narrow } = P.ui;
  const tab = (cmd, k, label, active) =>
    btn(cmd, label, '', k, 'pg-flat', '', `aria-pressed="${active === k}"`);
  const head = (title, html = '') =>
    heading(title, html + ib('dismiss', '收起侧栏', 'close', '', 'pg-mobile'));
  const drop = (slot, title, body, add = '') =>
    `<section class="pg-section" data-drop="${slot}">${heading(title, add)}${body}</section>`;
  const add = (slot, label) => ib('rule', '添加' + label, 'add', slot);
  const text = (v, cls = '') => `<span class="pg-cut ${cls}" title="${esc(v)}">${esc(v)}</span>`;
  P.ui.drop = drop;
  P.ui.text = text;
  P.modules.push((e) => {
    const { ui, actions, fields, host } = e;
    e.top = [];
    e.tools = [];
    e.sections = [];
    e.footer = [];
    function chrome() {
      const g = e.graph,
        views = Object.entries(e.views),
        has = !!g;
      const title = g
        ? `<select class="pg-switch" aria-label="切换成长图" data-field="graph">${options(pairs(e.d.growthGraphs), g.id)}</select>`
        : '<strong>成长与解锁</strong>';
      e.bar.innerHTML =
        (ui.past.length ? ib('back', '返回原位置', 'back') : '') +
        title +
        ib('manage', '管理成长图', 'tiles') +
        ib('new', '新建成长图', 'add') +
        (has && views.length > 1
          ? `<div class="pg-tabs">${views.map(([k, v]) => tab('view', k, v, ui.view)).join('')}</div>`
          : '') +
        (has ? e.top.map((f) => f()).join('') : '') +
        '<span class="pg-spacer"></span>' +
        btn('import', '导入', 'download', '', '', '导入成长 JSON') +
        (has ? btn('json', '导出本图', 'json', '', '', '导出当前成长图 JSON') : '') +
        btn('deliver', '交付', 'box', '', '', '交付成长设计') +
        btn('task', 'AI 任务', 'list', '', '', 'AI 任务') +
        ib('ai', 'AI 规范', 'book', '', 'pg-ai-doc') +
        btn('more', '更多', 'more', '', 'pg-mobile', '更多操作');
      const tool = (k, title, ic) => ib('tool', title, ic, k, '', `aria-pressed="${ui.tool === k}"`);
      e.empty.style.pointerEvents = ui.placing ? 'none' : '';
      e.toolbar.innerHTML = has
        ? tool('select', '选择与框选 (V)', 'point') +
          tool('pan', '平移 (空格)', 'pan') +
          tool('link', '添加前置连线 (L)', 'link') +
          '<i></i>' +
          btn('add', '添加成长项', 'add', '', 'pg-primary') +
          ib('batch', '批量添加', 'list') +
          ib('snap', '网格吸附', 'magnet', '', '', `aria-pressed="${ui.snap}"`) +
          e.tools.map((f) => f()).join('')
        : '';
      e.status.innerHTML =
        btn('left', ui.tab === 'capsules' ? '胶囊库' : '目录', 'panelL', '', 'pg-mobile') +
        (has
          ? `<span class="pg-cut pg-count">${ui.selected.size ? '选中 ' + ui.selected.size + ' / ' : ''}${e.nodes.length} 项</span>`
          : '') +
        e.footer.map((f) => f()).join('') +
        '<span class="pg-spacer"></span>' +
        (has && ui.view === 'graph'
          ? `<select aria-label="信息密度" data-field="density">${options(
              [
                ['auto', '自动密度'],
                ['compact', '精简'],
                ['standard', '标准'],
                ['detail', '详细']
              ],
              ui.density
            )}</select>
          ${ib('zoom', '缩小', 'minus', '0.8')}${btn('actual', '100%', '', '', 'pg-percent', '原始大小')}${ib('zoom', '放大', 'add', '1.25')}${ib('fit', '显示整张成长图 (F)', 'fit')}`
          : '') +
        btn('right', '属性', 'panelR', '', 'pg-mobile');
    }
    function library() {
      const tabs = Object.entries(e.tabs);
      const list = ui.tab === 'capsules';
      e.left.innerHTML =
        head(
          '成长资源',
          btn('shelf', '模板与快照', '', '', 'pg-flat') + ib('manage', '管理成长图', 'tiles')
        ) +
        `<div class="pg-tabs">${tabs.map(([k, v]) => tab('tab', k, v, ui.tab)).join('')}</div>
        <label class="pg-search">${icon('search')}<input type="search" placeholder="${list ? '搜索胶囊或分组' : ui.tab === 'levels' ? '搜索体系、曲线或规则' : '跨图搜索成长项'}" aria-label="搜索成长资源" value="${esc(ui.search)}"></label>
        <div id="pg-library"></div>`;
      const search = e.left.querySelector('input[type=search]');
      search.oninput = () => {
        ui.search = search.value;
        listRows();
      };
      listRows();
    }
    function listRows() {
      const a = e.a,
        q = ui.search.trim().toLowerCase(),
        root = e.left.querySelector('#pg-library');
      const matches = (...v) => !q || v.join(' ').toLowerCase().includes(q);
      if (ui.tab === 'capsules') {
        const buckets = P.group(
          e.s.items.map((r) => ({ ...r, bucket: r.groupId || '' })),
          'bucket'
        );
        const content = [...e.s.groups, { id: '', name: '未分组' }]
          .map((g) => {
            const rows = buckets(g.id).filter((r) => matches(g.name, r.title, r.tags));
            if (!rows.length) return '';
            return `<details open><summary><span>${esc(g.name)}</span> <small>${rows.length}</small></summary>
            ${rows
              .map((r) => {
                const count = a.uses('items', r.id).length;
                return `<div class="pg-lib-row"><button class="pg-source" data-cap="${esc(r.id)}" aria-pressed="${ui.placing === r.id}" type="button" title="${esc(r.title)} · 拖动或点选后放置">${P.art({ capsuleId: r.id }, a, 24)}${text(r.title)}</button>
                ${count ? btn('uses', String(count), '', r.id, 'pg-count-btn', r.title + ' 的 ' + count + ' 处引用') : ''}</div>`;
              })
              .join('')}</details>`;
          })
          .join('');
        root.innerHTML =
          (e.s.items.length ? btn('generate', '从胶囊生成科技树', 'layers', '', 'pg-wide') : '') +
          (content || (q ? note('没有匹配的胶囊。') : note('工程还没有胶囊。可先建成长项，稍后关联。'))) +
          btn('makeCapsule', '新建胶囊', 'add', '', 'pg-wide');
      } else if (ui.tab === 'items') {
        const groups = e.d.growthGraphs
          .map((g) => {
            const rows = a
              .nodes(g.id)
              .filter(
                (n) =>
                  matches(n.name, n.notes, g.name, a.items.get(n.capsuleId)?.title) &&
                  (!e.filterNode || e.filterNode(n))
              );
            if (!rows.length) return '';
            return `<details ${ui.folded.has(g.id) && !q ? '' : 'open'} data-section="${esc(g.id)}"><summary>${esc(g.name)} <small>${rows.length}</small></summary>
            ${rows.map((n) => `<button type="button" class="pg-source" data-pg="jump" data-value="${esc(n.id)}" aria-pressed="${ui.selected.has(n.id)}">${P.art(n, a, 24)}${text(n.name)}</button>`).join('')}</details>`;
          })
          .join('');
        root.innerHTML =
          (e.itemTools?.() || '') +
          (groups || note(q ? '没有匹配的成长项。' : '从图上添加第一项。')) +
          (e.graph ? btn('batch', '批量添加', 'list', '', 'pg-wide') : '');
        for (const section of root.querySelectorAll('details'))
          section.ontoggle = () => {
            if (section.open) ui.folded.delete(section.dataset.section);
            else ui.folded.add(section.dataset.section);
          };
      } else e.tabContent?.[ui.tab]?.(root, matches);
    }
    function targetTitle(k, r) {
      const t = P.target(k, r);
      return r.pending ? '待解析 · ' + r.pending.name : t ? e.a.caption(t[1], r[t[0]]) : '';
    }
    function conditionText(r) {
      if (P.conditionText) return P.conditionText(e.a, r);
      const label = targetTitle('growthConditions', r);
      return r.kind === 'item'
        ? label + (r.amount > 1 ? ' ≥ ' + r.amount + ' 级' : '')
        : r.kind === 'holding'
          ? '持有 ' + label + ' × ' + r.amount
          : e.extraConditionText?.(r) || '';
    }
    function effectText(r, level) {
      const label = targetTitle('growthEffects', r);
      return (
        e.extraEffectText?.(r, level) ||
        P.effects[r.kind] + ' · ' + label + (['resource', 'grant'].includes(r.kind) ? ' × ' + r.amount : '')
      );
    }
    function ruleLine(k, r) {
      const a = e.a,
        source = r.kind === 'item' && a.growthItems.get(r.targetId);
      const label =
        k === 'growthCosts' ? targetTitle(k, r) : k === 'growthEffects' ? effectText(r) : conditionText(r);
      const actual = k === 'growthCosts' ? e.atValue?.(r) || r : r;
      const origin = source && source.graphId !== ui.graphId ? a.caption('growthGraphs', source.graphId) : '';
      return `<div class="pg-rule ${r.pending ? 'pg-unresolved' : ''}" data-rule="${esc(r.id)}">
        <div class="pg-row"><button class="pg-rule-label" data-pg="editRule" data-value="${esc(r.id)}" data-kind="${k}" title="${esc(label)}">${esc(label)}</button>
          ${k === 'growthCosts' ? `<input type="number" data-field="price" aria-label="${esc(label)}成本" value="${actual.error ? '' : actual.amount}" ${r.curveId || r.overrides ? 'readonly title="选择规则可编辑曲线和单级覆盖"' : ''} data-key="${esc(r.id)}" min="0.00000001" step="any" required>` : ''}
          ${source ? ib('jump', '定位前置', 'focus', source.id) : ''}
          ${ib('deleteRule', '移除' + P.labels[k], 'remove', r.id, 'pg-danger', `data-kind="${k}"`)}
        </div>
        ${origin ? note('来自 ' + origin + (e.progressText?.(source) || '')) + btn('upstream', '展开上游', 'link', source.id, 'pg-flat') : ''}
        ${r.pending ? note('来源 ' + r.pending.source + ' · ' + r.pending.key) + btn('editRule', '重新指定目标', 'link', r.id, 'pg-wide', '', `data-kind="${k}"`) : ''}
        ${e.bindingLine?.(k, r) || ''}
        ${r.notes ? note(r.notes) : ''}
      </div>`;
    }
    function rules(n, p) {
      const a = e.a,
        conditions = a.conditions(p.id),
        costs = a.costs(p.id),
        effects = a.effects(n.id);
      return (
        (e.conditionList?.(p) ||
          drop(
            'condition',
            '前置条件',
            conditions.length
              ? conditions.map((r) => ruleLine('growthConditions', r)).join('')
              : note('无前置。拖入胶囊可要求持有。'),
            add('condition', '前置条件')
          )) +
        drop(
          'cost',
          '资源成本',
          costs.length
            ? costs.map((r) => ruleLine('growthCosts', r)).join('')
            : note('无需支付。拖入胶囊可添加消耗。'),
          add('cost', '资源成本')
        ) +
        drop(
          'effect',
          '取得效果',
          (effects.length
            ? effects.map((r) => ruleLine('growthEffects', r)).join('')
            : note('拖入胶囊添加奖励，或选关卡与区域。')) +
            (effects.some((r) => ['level', 'area', 'access'].includes(r.kind))
              ? note('只授予探索资格。实际通行由关卡判断。')
              : ''),
          add('effect', '成长效果')
        )
      );
    }
    function inspector() {
      const n = e.item,
        a = e.a,
        g = e.graph;
      if (e.renderInspector?.()) return;
      if (!g) {
        e.right.innerHTML =
          head('关联规则') +
          heading('前置条件') +
          note('先取得基础工程学，再制造切割器。') +
          heading('资源成本') +
          note('每次制造消耗 10 块废金属。') +
          heading('取得效果') +
          note('取得切割器后可开放货舱探索资格。实际通行由关卡判断。');
        return;
      }
      if (ui.selected.size > 1) {
        e.right.innerHTML =
          head('已选择 ' + ui.selected.size + ' 项') +
          row(btn('duplicate', '复制选区', 'copy'), btn('remove', '移除', 'remove', '', 'pg-danger')) +
          (e.multiPanel?.() || '') +
          e.nodes
            .filter((n) => ui.selected.has(n.id))
            .map((n) => btn('jump', n.name, 'point', n.id, 'pg-wide pg-flat'))
            .join('');
        return;
      }
      if (!n) {
        const pending = e.unresolved(g.id);
        e.right.innerHTML =
          head('成长图', ib('settings', '编辑成长图', 'sliders', g.id)) +
          heading(g.name) +
          note(g.description || P.statuses[g.status]) +
          note(e.nodes.length + ' 个成长项 · ' + pending.length + ' 处待解析') +
          pending
            .map((v) => btn('jump', P.referenceName(a, v), 'link', v.item.id, 'pg-wide pg-warning'))
            .join('') +
          btn('add', '添加成长项', 'add', '', 'pg-wide pg-primary') +
          btn('batch', '批量添加', 'list', '', 'pg-wide') +
          btn('manage', '管理成长图', 'tiles', '', 'pg-wide') +
          btn('sample', '打开沉船示例', 'book', '', 'pg-wide') +
          (e.graphPanel?.() || '');
        return;
      }
      const cap = a.items.get(n.capsuleId);
      e.right.innerHTML =
        head(
          '成长项',
          ib('duplicate', '复制成长项', 'copy') + ib('remove', '移除成长项', 'remove', '', 'pg-danger')
        ) +
        `<div class="pg-node-name">${P.art(n, a, 36)}${input('name', '成长项名称', n.name, 'text', n.id, 'required')}</div>` +
        drop(
          'associate',
          '关联胶囊',
          (n.pending ? note('待解析 · ' + n.pending.name + ' · ' + n.pending.source, 'pg-warning') : '') +
            row(
              select('associate', '胶囊', [['', '暂不关联'], ...pairs(e.s.items)], n.capsuleId, n.id),
              cap ? ib('locate', '在胶囊库定位', 'focus', cap.id) : ib('makeCapsule', '新建胶囊', 'add')
            ) +
            (cap
              ? note(
                  [
                    a.groups.get(cap.groupId)?.name || '未分组',
                    ...cap.attrs.map((v) => v.key + ' ' + v.value + (v.unit || ''))
                  ].join(' · ')
                )
              : '') +
            select('art', '图标', Object.entries(P.pictures), n.art || '', n.id)
        ) +
        (e.tierPanel?.(n) || '') +
        (e.pathPanel?.(n, e.path) ||
          select('mode', '取得方式', Object.entries(P.modes), e.path.mode, e.path.id)) +
        (e.rules?.(n, e.path) || rules(n, e.path)) +
        (e.activationPanel?.(n) || '') +
        e.sections.map((fn) => fn(n)).join('') +
        memo('notes', '备注', n.notes, 2, n.id) +
        btn('lock', n.locked ? '解除位置锁定' : '锁定位置', n.locked ? 'check' : 'pin', n.id, 'pg-wide');
    }
    Object.assign(e, {
      chrome,
      library,
      inspector,
      targetTitle,
      conditionText,
      effectText,
      ruleLine,
      baseRules: rules,
      listRows
    });
    Object.assign(actions, {
      tab: (k) => {
        ui.tab = k;
        ui.search = '';
        library();
      },
      snap: () => {
        ui.snap = !ui.snap;
        chrome();
      },
      lock: (key) =>
        e.edit(() => {
          const n = e.a.growthItems.get(key);
          n.locked = !n.locked;
        }),
      more: () => {
        const d = P.ui.dialog(
          '成长与解锁',
          e.bar.innerHTML +
            e.toolbar.innerHTML +
            (e.status.querySelector('[data-field=density]')?.outerHTML || ''),
          'pg-more'
        );
        d.querySelector('[data-pg=more]')?.remove();
        d.querySelector('.pg-content').addEventListener('change', () => d.close());
        d.querySelector('.pg-content').addEventListener('click', (ev) => {
          if (ev.target.closest('[data-pg]')) d.close();
        });
        P.ui.bind(d.querySelector('.pg-content'), actions, fields);
      }
    });
    const set = (kind, key, field, value) => {
      const r = e.a[kind].get(key);
      if (r && value !== r[field])
        e.edit(() => {
          r[field] = value;
        });
    };
    Object.assign(fields, {
      graph: (key) => e.open(key),
      density: (v) => {
        ui.density = v;
        e.refreshCards();
      },
      name: (v, k) => (v.trim() ? set('growthItems', k, 'name', v.trim()) : e.render()),
      price: (v, k) => {
        const r = e.a.growthCosts.get(k);
        if (r?.curveId || r?.overrides) return e.render();
        if (e.canEditTier && !e.canEditTier('costs', r.pathId)) return e.render();
        if (v > 0 && Number.isFinite(v)) set('growthCosts', k, 'amount', v);
      },
      associate: (v, k) =>
        e.edit(() => {
          const n = e.a.growthItems.get(k);
          n.capsuleId = v;
          delete n.pending;
        }),
      art: (v, k) => set('growthItems', k, 'art', v),
      notes: (v, k) => set('growthItems', k, 'notes', v),
      mode: (v, k) =>
        !e.canEditTier || e.canEditTier('paths', k) ? set('growthPaths', k, 'mode', v) : e.render()
    });
  });
})();

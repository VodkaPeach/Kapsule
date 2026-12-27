'use strict';
(() => {
  const P = window.PG,
    { esc, btn, ib, heading, note, input, check, memo, row, pairs, select, form, dialog, bind } = P.ui;
  function protect(s, removed, accept) {
    if (!s.progression?.growthGraphs.length) return accept(() => {});
    const impact = P.removal(s, removed);
    if (!impact.rows.length) return accept(() => {});
    const fields = impact.rows.map((entry, i) => {
      const kind = entry.kind,
        a = impact.a;
      const targets = [...a[kind].keys()]
        .filter((id) => !removed[kind].has(id))
        .map((id) => [id, a.caption(kind, id)]);
      return select('pick' + i, P.referenceName(a, entry), [['', '保留为待解析引用'], ...targets], '');
    });
    form(
      '成长解锁目标受影响',
      note('下列探索资格引用了将被移除的目标。可以改指其他目标，或保留规则稍后解析。') + fields.join(''),
      (v) => {
        accept(() => impact.apply(fields.map((_, i) => v['pick' + i])));
      },
      '确认并继续'
    );
  }
  P.protect = protect;
  P.modules.push((e) => {
    const { ui, host, actions } = e;
    const unresolved = (id) => {
      const result = [];
      for (const map of e.a.links.values())
        for (const ref of map.get('') || []) if (ref.r.pending && ref.item?.graphId === id) result.push(ref);
      return result;
    };
    function settings(g, done = () => {}) {
      const current = g || P.defaults.growthGraphs();
      const f = form(
        g ? '编辑成长图' : '新建成长图',
        input('name', '成长图名称', g?.name || '', 'text', '', 'required autofocus') +
          memo('description', '说明', current.description, 2) +
          row(
            input('folder', '文件夹', current.folder),
            select('status', '设计状态', Object.entries(P.statuses), current.status)
          ) +
          input('tags', '标签（用逗号分隔）', current.tags.join('，')) +
          select(
            'retention',
            '本局新增进度',
            Object.entries(P.retention).slice(1),
            current.retention || 'outcome'
          ) +
          check('favorite', '收藏', current.favorite) +
          (g
            ? ''
            : select(
                'template',
                '起始模板',
                [
                  ['', '空白成长图'],
                  ['tech', '科技树 · 一项研究分两路'],
                  ['gear', '装备升级 · 依次强化'],
                  ['access', '区域解锁 · 准备与探索'],
                  ...(e.newGraphTemplates?.() || [])
                ],
                ''
              )),
        (v) => {
          const name = v.name.trim();
          if (!name) return '请填写成长图名称';
          const props = {
            name,
            description: v.description.trim(),
            status: v.status,
            retention: v.retention,
            tags: window.KapsuleProjects.parseTags(v.tags),
            folder: v.folder.trim(),
            favorite: !!v.favorite,
            updated: Date.now()
          };
          let id;
          const templates = {
            tech: ['基础研究', '装备制造', '材料改良'],
            gear: ['取得装备', '一级强化', '二级强化'],
            access: ['准备装备', '学习能力', '取得探索资格']
          };
          if (!g && v.template && !Object.hasOwn(templates, v.template))
            return e.applyGraphTemplate(v.template, props, done);
          e.edit((d) => {
            if (g) Object.assign(g, props);
            else {
              id = P.makeGraph(d, name, props).id;
              if (v.template) {
                const fork = v.template === 'tech';
                const nodes = templates[v.template].map((t, i) =>
                  P.makeItem(d, id, t, (fork && i === 2 ? 1 : i) * 264, fork ? [76, 0, 152][i] : 0)
                );
                const paths = d.growthPaths.slice(-nodes.length);
                for (let i = 1; i < nodes.length; i++)
                  d.growthConditions.push(
                    P.create('growthConditions', {
                      pathId: paths[i].id,
                      targetId: nodes[fork ? 0 : i - 1].id
                    })
                  );
              }
            }
          }, false);
          if (id) {
            ui.view = 'graph';
            e.open(id);
          }
          done();
        },
        g ? '保存' : '创建'
      );
      f.elements.name.select();
    }
    function generate() {
      const items = e.s.items;
      if (!items.length) return e.toast('请先在胶囊库新建胶囊');
      form(
        '从胶囊生成科技树',
        input('name', '新成长图名称', '装备科技树', 'text', '', 'required') +
          select(
            'layout',
            '前置关系',
            [
              ['chain', '按勾选顺序逐步取得'],
              ['fan', '第一项是其他项的共同前置'],
              ['free', '独立取得']
            ],
            'chain'
          ) +
          note('每枚选中的胶囊生成一个成长项。下一步可预览并取消。') +
          '<div class="pg-picks">' +
          items.map((r) => check('items', r.title, false, r.id)).join('') +
          '</div>',
        (v, action, data) => {
          if (!v.name.trim()) return '请填写成长图名称';
          const selected = data.getAll('items');
          if (!selected.length) return '请至少选择一枚胶囊';
          const keys = order.filter((key) => selected.includes(key));
          for (const key of selected) if (!keys.includes(key)) keys.push(key);
          const graph = P.id(),
            nodes = keys.map((key) => ({
              id: P.id(),
              name: e.a.items.get(key).title,
              capsuleId: key,
              graphId: graph
            }));
          const file = {
            ...window.WorkspaceIO.defaults,
            workspace: 'progression',
            source: host.source(),
            mode: 'full',
            scope: 'growthGraphs',
            growthGraphs: [{ id: graph, name: v.name.trim() }],
            growthItems: nodes,
            growthConditions:
              v.layout === 'free'
                ? []
                : nodes.slice(1).map((n, i) => ({
                    id: P.id(),
                    kind: 'item',
                    pathId: n.id,
                    targetId: nodes[v.layout === 'fan' ? 0 : i].id
                  }))
          };
          window.WorkspaceIO.openData(file);
        },
        '预览科技树'
      );
      const order = [];
      const picks = document.querySelector('dialog[open]:last-of-type .pg-picks');
      picks.onchange = (ev) => {
        const key = ev.target.value;
        if (ev.target.checked) order.push(key);
        else order.splice(order.indexOf(key), 1);
      };
    }
    function manage() {
      const d = dialog('管理成长图', '', 'pg-manager'),
        root = d.querySelector('.pg-content');
      let q = '',
        status = '',
        folder = '',
        starred = false,
        tiles = false;
      const picked = new Set();
      const graphs = () => e.d.growthGraphs;
      const find = (id) => e.a.growthGraphs.get(id);
      const filtered = () =>
        graphs().filter(
          (g) =>
            (!q ||
              [g.name, g.description, g.folder, ...g.tags]
                .join(' ')
                .toLowerCase()
                .includes(q.toLowerCase())) &&
            (!status || g.status === status) &&
            (!folder || g.folder === folder) &&
            (!starred || g.favorite)
        );
      function list() {
        const a = e.a;
        const items = filtered();
        const grid = root.querySelector('.pg-graphs');
        grid.classList.toggle('pg-tiles', tiles);
        grid.innerHTML =
          items
            .map((g) => {
              const nodes = a.nodes(g.id),
                other = new Set();
              for (const n of nodes)
                for (const p of a.paths(n.id))
                  for (const c of a.conditions(p.id)) {
                    if (c.kind === 'item' && c.targetId && a.growthItems.get(c.targetId)?.graphId !== g.id)
                      other.add(c.targetId);
                  }
              const count = unresolved(g.id).length;
              const updated = g.updated
                ? new Date(g.updated).toLocaleString('zh-CN', { dateStyle: 'short', timeStyle: 'short' })
                : '尚未记录时间';
              return `<article draggable="true" data-graph-id="${esc(g.id)}">
            <div class="pg-row">${check('pick', g.name, picked.has(g.id), g.id)}
            ${ib('star', g.favorite ? '取消收藏' : '收藏', 'star', g.id, g.favorite ? 'pg-on' : '')}</div>
            ${tiles ? P.miniature(a, g.id) : ''}
            ${g.description ? note(g.description) : ''}${note([g.folder, P.statuses[g.status], g.tags.join(' · ')].filter(Boolean).join(' · '))}
            ${note(nodes.length + ' 项 · ' + other.size + ' 个跨图前置 · ' + (count ? count + ' 处待解析' : '引用完整') + ' · ' + updated, count ? 'pg-warning' : '')}
            ${e.graphSummary?.(g) || ''}
            <div class="pg-row pg-wrap">${btn('open', '打开', '', g.id, 'pg-primary')}
              ${ib('settings', '编辑成长图', 'sliders', g.id)}${ib('duplicateGraph', '复制成长图', 'copy', g.id)}
              ${ib('up', '向前移动', 'up', g.id)}${ib('down', '向后移动', 'down', g.id)}
              ${ib('remove', '删除成长图', 'remove', g.id, 'pg-danger')}</div></article>`;
            })
            .join('') || note(graphs().length ? '没有符合条件的成长图。' : '还没有成长图。');
        root.querySelector('[data-pg=bulk]').textContent = '批量操作（' + picked.size + '）';
      }
      function render() {
        const folders = [
          ...new Set(
            graphs()
              .map((g) => g.folder)
              .filter(Boolean)
          )
        ];
        if (!folders.includes(folder)) folder = '';
        root.innerHTML = `<div class="pg-row pg-wrap">${btn('new', '新建成长图', 'add', '', 'pg-primary')}
          ${btn('shelf', '模板与快照', 'book')}
          ${btn('view', tiles ? '列表' : '缩略图', tiles ? 'list' : 'tiles')}
          ${check('starred', '只看收藏', starred)}${btn('bulk', '批量操作')}</div>
          <div class="pg-row pg-wrap">${input('search', '搜索图名、标签或说明', q, 'search')}
          ${select('folder', '文件夹', [['', '全部文件夹'], ...folders], folder)}
          ${select('status', '设计状态', [['', '全部状态'], ...Object.entries(P.statuses)], status)}</div>
          <div class="pg-graphs"></div>`;
        root.querySelector('[name=search]').oninput = (ev) => {
          q = ev.target.value;
          list();
        };
        list();
      }
      function move(id, to) {
        const i = graphs().findIndex((g) => g.id === id);
        if (i < 0 || to < 0 || to >= graphs().length || i === to) return;
        e.edit(() => graphs().splice(to, 0, graphs().splice(i, 1)[0]), false);
        list();
      }
      root.ondragstart = (ev) =>
        ev.dataTransfer.setData('text/plain', ev.target.closest('article').dataset.graphId);
      root.ondragover = (ev) => ev.preventDefault();
      root.ondrop = (ev) => {
        ev.preventDefault();
        const id = ev.target.closest('article')?.dataset.graphId;
        move(
          ev.dataTransfer.getData('text/plain'),
          graphs().findIndex((g) => g.id === id)
        );
      };
      function remove(set) {
        e.remove(new Set(), set, () => {
          picked.clear();
          render();
        });
      }
      bind(
        root,
        {
          new: () => settings(null, () => d.close()),
          shelf: () => {
            d.close();
            actions.shelf();
          },
          open: (id) => {
            d.close();
            e.open(id);
          },
          view: () => {
            tiles = !tiles;
            render();
          },
          settings: (id) => settings(find(id), render),
          up: (id) => move(id, graphs().indexOf(find(id)) - 1),
          down: (id) => move(id, graphs().indexOf(find(id)) + 1),
          star: (id) => {
            e.edit(() => {
              const g = find(id);
              g.favorite = !g.favorite;
            }, false);
            list();
          },
          duplicateGraph: (id) => {
            const g = find(id),
              source = P.copyRows(
                e.d,
                e.a.nodes(id).map((n) => n.id),
                id
              );
            const f = form(
              '复制成长图',
              input('name', '副本名称', g.name + ' 副本', 'text', '', 'required') +
                note('成长项和内部依赖使用新标识，外部前置、关联胶囊、关卡与区域目标沿用原有对象。'),
              (v) => {
                if (!v.name.trim()) return '请填写副本名称';
                e.edit((data, s) => {
                  const next = {
                    ...structuredClone(g),
                    id: P.id(),
                    name: v.name.trim(),
                    updated: Date.now(),
                    favorite: false
                  };
                  data.growthGraphs.push(next);
                  P.pasteRows(s, source, next.id, { dx: 0, dy: 0, rename: false, fromGraph: g.id });
                }, false);
                render();
              },
              '复制'
            );
            f.elements.name.select();
          },
          remove: (id) => remove(new Set([id])),
          bulk: () => {
            if (!picked.size) return e.toast('请先勾选成长图');
            form(
              '批量操作 · ' + picked.size + ' 张成长图',
              note([...picked].map((id) => find(id).name).join('、')) +
                select('status', '设计状态', [['', '保持原样'], ...Object.entries(P.statuses)], '') +
                select(
                  'star',
                  '收藏',
                  [
                    ['', '保持原样'],
                    ['yes', '全部收藏'],
                    ['no', '取消收藏']
                  ],
                  ''
                ) +
                input('folder', '移入文件夹（留空保持原样）', '') +
                check('top', '移到根目录') +
                input('tags', '追加标签', ''),
              (v, action) => {
                if (action === 'delete') {
                  remove(picked);
                  return;
                }
                e.edit(() => {
                  for (const id of picked) {
                    const g = find(id);
                    if (v.status) g.status = v.status;
                    if (v.star) g.favorite = v.star === 'yes';
                    if (v.top || v.folder.trim()) g.folder = v.top ? '' : v.folder.trim();
                    g.tags = [...new Set([...g.tags, ...window.KapsuleProjects.parseTags(v.tags)])];
                    g.updated = Date.now();
                  }
                }, false);
                picked.clear();
                render();
              },
              [
                ['save', '应用修改'],
                ['delete', '预览删除']
              ]
            );
          }
        },
        {
          folder: (v) => {
            folder = v;
            list();
          },
          status: (v) => {
            status = v;
            list();
          },
          starred: (v) => {
            starred = v;
            list();
          },
          pick: (v, id) => {
            if (v) picked.add(id);
            else picked.delete(id);
            list();
          }
        }
      );
      render();
    }
    Object.assign(e, { unresolved });
    Object.assign(actions, {
      new: () => settings(null),
      settings: (id) => settings(e.a.growthGraphs.get(id)),
      manage,
      generate
    });
  });
})();

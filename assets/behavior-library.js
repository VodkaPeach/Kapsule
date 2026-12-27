'use strict';
(() => {
  const B = window.SB,
    { btn, ib, primary, on, field, select, check, row, note, section, pairs, form, ask, heading } = B,
    { esc, $ } = K;
  const listEntry = (cmd, id, title, icon, hint = '', active = false, drag = '') =>
    `<button type="button" data-sb="${cmd}" data-val="${esc(id)}" class="sb-entry ${on(active)}" title="${esc(title)}" ${drag ? 'draggable="true" data-drag="' + drag + '"' : ''}>${icon}<span>${esc(title)}</span>${hint ? '<small>' + esc(hint) + '</small>' : ''}</button>`;
  const icon = window.LD.icon;
  const types = { event: '事件', flag: '布尔', number: '数值' };
  const nodes = [
    ['normal', '普通状态', 'circle'],
    ['final', '结束状态', 'check'],
    ['draft', '待完善状态', 'sliders']
  ];
  function install(e) {
    const { ui, actions: A, changes: C, edit, host, toast } = e,
      left = $('#sb-left');
    const entry = (cmd, r, kind, extra = '', active = false, drag = '') =>
      listEntry(cmd, r.id, r.name, icon(kind), extra, active, drag);
    const line = (content, actions = '') => '<div class="sb-list-line">' + content + actions + '</div>';
    function library() {
      const query = ui.query.trim().toLowerCase();
      const has = (...vals) =>
        !query || query.split(/\s+/).every((q) => vals.join(' ').toLowerCase().includes(q));
      const { d, sc } = e;
      const tabs = [
        ['plans', '行为库'],
        ['caps', '胶囊库'],
        ['nodes', '节点库'],
        ['outline', '层级']
      ];
      let html =
        '<nav class="sb-tabs">' +
        tabs.map(([v, label]) => btn('tab', label, '', v, on(ui.tab === v))).join('') +
        ib('dismiss', 'close', '收起资源栏', '', 'sb-mini') +
        '</nav>';
      html +=
        '<div class="sb-pad">' +
        row(
          field('query', '搜索', ui.query, 'search', '', 'placeholder="名称、标签、说明"'),
          ib('search', 'search', '查找与定位')
        ) +
        '</div>';
      let body = '';
      if (ui.tab === 'plans') {
        const plans = d.behaviorPlans.filter((p) => has(p.name, p.notes));
        const card = (p) => {
          const bound = d.behaviorBindings.filter((b) => b.planId === p.id).length;
          return line(
            entry('choosePlan', p, 'layers', bound ? '关联 ' + bound : '', ui.planId === p.id),
            ib('starPlan', 'star', p.favorite ? '取消收藏' : '收藏方案', p.id, on(p.favorite))
          );
        };
        const favorites = plans.filter((p) => p.favorite);
        if (e.plan) body += '<div class="sb-pad">' + row(primary('newPlan', '新建方案', 'add')) + '</div>';
        if (favorites.length) body += section('收藏', favorites.map(card).join(''));
        const recent = ui.recent.map((key) => B.find(plans, key)).filter(Boolean);
        if (recent.length > 1) body += section('最近使用', recent.map(card).join(''), false);
        body += section(
          '工程方案 · ' + plans.length,
          plans.map(card).join('') || note(d.behaviorPlans.length ? '没有匹配的方案。' : '还没有行为方案。'),
          true,
          'plans'
        );
        if (e.plan) {
          const folders = new Map();
          for (const m of e.machines)
            if (has(m.name, m.folder, m.notes)) {
              const k = m.folder || '未分目录';
              if (!folders.has(k)) folders.set(k, []);
              folders.get(k).push(m);
            }
          body +=
            '<div class="sb-pad">' +
            heading('图表', ib('newMachine', 'add', '新建图表')) +
            [...folders]
              .map(
                ([key, ms]) =>
                  '<div class="sb-folder">' +
                  btn('folder', key, ui.collapsed.has(key) ? 'right' : 'down', key, 'sb-plain') +
                  (ui.collapsed.has(key)
                    ? ''
                    : ms
                        .map((m) =>
                          line(
                            entry(
                              'machine',
                              m,
                              m.favorite ? 'star' : B.chartIcon(m),
                              m.id === e.plan.mainId ? '主图' : '',
                              m.id === ui.machineId,
                              'machine'
                            ),
                            ib('detailsFor', 'sliders', '图属性', m.id)
                          )
                        )
                        .join('')) +
                  '</div>'
              )
              .join('') +
            row(btn('details', '方案属性', 'sliders', 'plan'), btn('copyPlan', '复制方案', 'copy')) +
            '</div>';
          body += section(
            '行为主体 · ' + e.linked.length,
            e.linked
              .map((b) =>
                line(
                  b.capsuleRef
                    ? listEntry('showPending', '', b.capsuleRef.name, icon('link'), '待解析')
                    : listEntry(
                        'subject',
                        b.capsuleId,
                        e.caps.get(b.capsuleId)?.title || '',
                        icon('capsule'),
                        b.primary ? '默认' : '',
                        b.capsuleId === ui.subject
                      ),
                  ib('unlink', 'close', '解除关联', b.id)
                )
              )
              .join('') + btn('attach', '关联已有胶囊', 'link', '', 'ld-wide-btn')
          );
        }
      }
      if (ui.tab === 'caps') {
        const used = new Set();
        if (ui.used)
          for (const k of B.collections)
            for (const a of d[k]) if (a.capsuleId && e.owners.plan(k, a) === ui.planId) used.add(a.capsuleId);
        body +=
          '<div class="sb-pad">' +
          row(
            select('group', '分组', [['', '全部分组'], ['none', '未分组'], ...pairs(e.s.groups)], ui.group),
            ib('newCapsule', 'add', '新建胶囊')
          ) +
          check('used', '仅看本方案引用', ui.used) +
          '</div>';
        let count = 0;
        for (const g of [...e.s.groups, { id: 'none', name: '未分组', color: '#64748b' }]) {
          if (ui.group && g.id !== ui.group) continue;
          const list = e.s.items.filter(
            (a) =>
              (a.groupId || 'none') === g.id &&
              (!ui.used || used.has(a.id)) &&
              has(a.title, g.name, a.summary, ...a.tags.map((x) => '#' + x))
          );
          if (!list.length) continue;
          count += list.length;
          body += section(
            g.name + ' · ' + list.length,
            list
              .map((a) =>
                line(
                  listEntry(
                    'capsule',
                    a.id,
                    a.title,
                    window.LD.symbol(a.appearance?.glyph || 'basic', g.color),
                    a.tags[0] ? '#' + a.tags[0] : '',
                    a.id === ui.subject,
                    'capsule'
                  ),
                  ib('locateCap', 'pin', '在关系画布定位', a.id)
                )
              )
              .join(''),
            true,
            'group' + g.id
          );
        }
        if (!count) body += note('没有匹配的胶囊。可新建胶囊或调整筛选。');
      }
      if (ui.tab === 'nodes') {
        if (e.view) body += e.view.palette(has);
        else {
          const list = nodes
            .filter(([, v]) => has(v))
            .sort(([a], [b]) => Number(ui.favorites.includes(b)) - Number(ui.favorites.includes(a)));
          body += section(
            '状态',
            list
              .map(([id, name, glyph]) =>
                line(
                  listEntry('place', id, name, icon(glyph), '', ui.placing?.[id], 'node'),
                  ib('starNode', 'star', '收藏节点', id, on(ui.favorites.includes(id)))
                )
              )
              .join('') + check('continuous', '连续创建', ui.continuous)
          );
          body += section(
            '图上标记',
            btn('addMark', '注释', 'text', 'note') +
              btn('addMark', '分区', 'region', 'zone') +
              btn('addMark', '书签', 'bookmark', 'bookmark')
          );
        }
        body += section(
          '行为事件与参数',
          btn('newInput', '新建事件', 'event', 'event') + btn('newInput', '新建参数', 'add', 'number')
        );
      }
      if (ui.tab === 'outline') {
        if (e.view) body += e.view.outline(has);
        else
          body += section(
            '状态 · ' + sc.states.length,
            sc.states
              .filter((n) => has(n.name, n.notes, n.description))
              .map((n) =>
                entry(
                  'locateNode',
                  n,
                  n.final ? 'check' : 'circle',
                  n.id === e.machine?.initialId ? '初始' : '',
                  ui.ids.has(n.id)
                )
              )
              .join('') + btn('add', '添加状态', 'add')
          );
        body += section(
          '事件与参数',
          sc.inputs
            .filter((a) => has(a.name, a.notes))
            .map((a) =>
              line(
                entry('input', a, a.kind === 'event' ? 'event' : 'sliders', types[a.kind]),
                ib('inputRefs', 'link', '查找所有引用', a.id)
              )
            )
            .join('') + row(btn('newInput', '事件', 'add', 'event'), btn('newInput', '参数', 'add', 'number'))
        );
        if (!e.view)
          body += section(
            '分区、注释与书签',
            sc.marks
              .filter((r) => has(r.name, r.notes))
              .map((r) =>
                entry('mark', r, r.kind === 'bookmark' ? 'bookmark' : r.kind === 'zone' ? 'region' : 'text')
              )
              .join('') + btn('addMark', '收藏当前位置', 'bookmark', 'bookmark')
          );
      }
      e.replace(left, html + '<div class="sb-scroll" data-scroll>' + body + '</div>', ui.tab);
    }
    const bind = (cap, p) => {
      edit((d) => {
        B.bind(d, cap, p);
        ui.subject = cap;
        ui.detail = 'subject';
      }, '已关联行为方案');
      host.reveal('right');
    };
    function capsuleForm(title, fn, initial = '') {
      form(
        title,
        field('title', '胶囊名称', initial, 'text', '', 'required') +
          select(
            'groupId',
            '所属分组',
            [['', '未分组'], ...pairs(e.s.groups)],
            ui.group === 'none' ? '' : ui.group
          ),
        ({ title, groupId }) => {
          if (!title.trim()) return '请填写胶囊名称';
          const a = {
            id: B.id(),
            title: title.trim(),
            groupId: groupId || null,
            notes: '',
            summary: '',
            tags: [],
            attrs: []
          };
          edit((d, s) => {
            s.items.push(a);
            fn(d, a.id);
          }, '已加入胶囊库');
        },
        '新建胶囊'
      );
    }
    function dropCapsule(id, o) {
      if (!e.plan) return toast('请先创建行为方案');
      const item = e.caps.get(id);
      if (!item) return;
      const action = e.groups.get(item.groupId)?.fixedRole === 'action';
      ui.tool = 'select';
      ui.placing = null;
      if (!o || o.kind === 'behaviorMarks') return bind(id, ui.planId);
      const state = o.kind === 'states',
        key = o.id;
      const use = (role) => {
        if (role === 'subject') return bind(id, ui.planId);
        edit(
          (d) => {
            if (role === 'reference') B.find(d[o.kind], key).capsuleId = id;
            else B.step(d, key, role, '', id);
            ui.ids = new Set(state ? [key] : []);
            ui.lines = new Set(state ? [] : [key]);
            ui.detail = '';
          },
          '已引用「' + item.title + '」'
        );
        host.reveal('right');
      };
      if (action) return use(state ? 'during' : 'effect');
      const opts = state
        ? [
            ['reference', '关联对象'],
            ['enter', '进入步骤'],
            ['during', '持续步骤'],
            ['exit', '离开步骤']
          ]
        : [
            ['reference', '条件引用'],
            ['effect', '转换步骤']
          ];
      form(
        '引用「' + item.title + '」',
        select('role', '用途', [...opts, ['subject', '行为主体']], 'reference'),
        (v) => use(v.role),
        '建立引用'
      );
    }
    function newInput(kind) {
      if (!e.plan) return toast('请先创建行为方案');
      const event = kind === 'event';
      const f = form(
        event ? '新建行为事件' : '新建行为参数',
        field('name', '名称', '', 'text', '', 'required') +
          (event
            ? ''
            : select(
                'kind',
                '类型',
                [
                  ['number', '数值'],
                  ['flag', '布尔']
                ],
                kind
              ) +
              field('value', '默认值', 0, 'number') +
              check('flag', '默认开启', false)),
        (v) => {
          if (!v.name.trim()) return '请填写名称';
          if (e.sc.inputs.some((a) => a.name === v.name.trim())) return '本方案已使用该名称';
          edit((d) => {
            ui.inputId = B.input(
              d,
              ui.planId,
              v.name.trim(),
              event ? 'event' : v.kind,
              v.kind === 'flag' ? !!v.flag : +v.value
            ).id;
            ui.detail = 'input';
            ui.tab = 'outline';
          });
          host.reveal('right');
        },
        '新建'
      );
      if (!event) {
        const sync = () => {
          f.elements.flag.closest('label').hidden = f.elements.kind.value !== 'flag';
          f.elements.value.closest('label').hidden = f.elements.kind.value === 'flag';
        };
        f.elements.kind.onchange = sync;
        sync();
      }
    }
    function choosePlan(id) {
      e.trail();
      ui.instance = '';
      ui.subject = e.d.behaviorBindings.find((b) => b.planId === id && b.capsuleId)?.capsuleId || '';
      e.goto(id);
      host.dismiss();
    }
    Object.assign(A, {
      tab: (v) => {
        ui.tab = v;
        ui.query = '';
        e.render();
      },
      choosePlan,
      folder: (v) => {
        if (ui.collapsed.has(v)) ui.collapsed.delete(v);
        else ui.collapsed.add(v);
        e.render();
      },
      starPlan: (v) =>
        edit((d) => {
          const p = B.find(d.behaviorPlans, v);
          p.favorite = !p.favorite;
        }),
      starNode: (v) => {
        ui.favorites = ui.favorites.includes(v) ? ui.favorites.filter((a) => a !== v) : [...ui.favorites, v];
        e.render();
      },
      machine: (id) => {
        e.openTab(id);
        host.dismiss();
      },
      detailsFor: (id) => {
        e.goto(ui.planId, id, true);
        A.details('machine');
      },
      copyPlan: () =>
        ask(
          '复制行为方案',
          '名称',
          e.plan.name + ' 副本',
          (name) =>
            edit((d) => {
              const p = B.copyPlan(d, ui.planId, name);
              ui.planId = p.id;
              ui.machineId = p.mainId;
              ui.subject = '';
              ui.instance = '';
              ui.detail = 'plan';
              ui.origin = '';
              ui.trail = [];
            }, '已复制，胶囊引用保持不变'),
          '复制'
        ),
      subject: (id) => {
        ui.subject = id;
        ui.instance = '';
        A.details('subject');
      },
      attach: () => {
        if (!e.plan) return toast('请先创建行为方案');
        const list = e.s.items.filter((a) => !e.linked.some((r) => r.capsuleId === a.id));
        if (!list.length)
          return capsuleForm('新建行为主体', (d, id) => {
            B.bind(d, id, ui.planId);
            ui.subject = id;
            ui.detail = 'subject';
          });
        form(
          '关联行为主体',
          select('subject', '胶囊', pairs(list), ui.subject) + note('多个主体可以共用当前方案。'),
          (v) => bind(v.subject, ui.planId),
          '关联'
        );
      },
      bindPlan: (key) => bind(ui.subject, key || ui.planId),
      unlink: (id) => e.remove({ behaviorBindings: new Set([id]) }),
      default: (id) => {
        const b = B.find(e.d.behaviorBindings, id),
          apply = () => edit((d) => B.makeDefault(d, b), '已设为默认方案');
        const all = e.s.levelDesign.objects.filter(
          (o) => o.kind === 'instance' && o.capsuleId === b.capsuleId && !B.effective(e.s, o).local?.planId
        );
        const local = e.d.behaviorOverrides.filter((o) => o.capsuleId === b.capsuleId && !o.planId);
        if (!all.length && !local.length) return apply();
        form(
          '切换默认方案',
          note(e.caps.get(b.capsuleId).title + ' · ' + B.find(e.d.behaviorPlans, b.planId).name) +
            note(all.length + ' 个关卡实例会跟随新的默认方案。单独指定方案的实例保持不变。') +
            (local.length ? note('将清除 ' + local.length + ' 份原方案的参数或初始状态覆盖。可一次撤销。') : ''),
          apply,
          '切换默认方案'
        );
      },
      capsule: (id) => {
        const a = e.nodes[0] || e.edges[0];
        if (!e.plan) {
          ui.subject = id;
          return A.newPlan();
        }
        if (a) dropCapsule(id, { kind: e.nodes.length ? 'states' : 'transitions', id: a.id });
        else
          form(
            '引用「' + e.caps.get(id).title + '」',
            select(
              'use',
              '用途',
              [
                ['subject', '行为主体'],
                ['place', '在图上点选引用位置']
              ],
              'subject'
            ),
            (v) => {
              if (v.use === 'place') {
                e.tool('capsule');
                ui.placing = id;
                e.render();
              } else bind(id, ui.planId);
            },
            '确定'
          );
      },
      newCapsule: () =>
        capsuleForm('新建胶囊', (d, id) => {
          ui.tab = 'caps';
          ui.query = '';
          ui.used = false;
          ui.group = '';
        }),
      locateCap: (id) => host.locate(id),
      place: (key) => {
        if (!e.machine) return toast('请先新建图表');
        e.tool('place');
        ui.placing = { [key]: true };
        e.render();
      },
      locateNode: (id) => e.locate(ui.machineId, id),
      newInput,
      input: (id) => {
        ui.inputId = id;
        A.details('input');
      },
      inputRefs: (id) => {
        ui.refId = id;
        ui.bottom = 'refs';
        e.render();
        host.dismiss();
      },
      mark: (id) => {
        const m = B.find(e.d.behaviorMarks, id);
        e.select([], [], id);
        if (m.kind === 'bookmark') e.setPose({ x: m.x, y: m.y, z: m.zoom || 1 }, true);
        else e.fit([id]);
        host.dismiss();
      },
      collapse: (id) =>
        edit((d) => {
          const m = B.find(d.behaviorMarks, id);
          m.collapsed = !m.collapsed;
        }),
      rename: (id) => {
        const k = ui.mark ? 'behaviorMarks' : 'states',
          r = B.find(e.d[k], id);
        if (r) ask('改名', '名称', r.name, (name) => edit((d) => (B.find(d[k], id).name = name)));
      }
    });
    Object.assign(C, {
      group: (v) => {
        ui.group = v;
        e.render();
      },
      used: (v) => {
        ui.used = v;
        e.render();
      },
      continuous: (v) => (ui.continuous = v)
    });
    left.oninput = (ev) => {
      if (ev.target.name === 'query') {
        ui.query = ev.target.value;
        library();
      }
    };
    left.ondragstart = (ev) => {
      const b = ev.target.closest('[data-drag]');
      if (!b) return;
      e.dragging = { type: b.dataset.drag, key: b.dataset.val };
      ev.dataTransfer.setData('text/plain', b.textContent);
    };
    left.ondragover = (ev) => {
      if (e.dragging?.type === 'machine' && ev.target.closest('[data-drag=machine]')) ev.preventDefault();
    };
    left.ondrop = (ev) => {
      const b = ev.target.closest('[data-drag=machine]');
      if (!b || e.dragging?.type !== 'machine') return;
      ev.preventDefault();
      const id = e.dragging.key;
      if (id === b.dataset.val) return;
      edit((d) => {
        const m = B.find(d.machines, id),
          anchor = B.find(d.machines, b.dataset.val);
        const list = B.ordered(d.machines.filter((x) => x.planId === ui.planId && x.id !== id));
        list.splice(list.indexOf(anchor), 0, m);
        m.folder = anchor.folder || '';
        list.forEach((v, i) => (v.order = i));
      });
    };
    left.ondragend = () => (e.dragging = null);
    left.oncontextmenu = (ev) => {
      const b = ev.target.closest('[data-sb=input],[data-sb=capsule]');
      if (!b) return;
      ev.preventDefault();
      A.inputRefs(b.dataset.val);
    };
    Object.assign(e, { library, dropCapsule, capsuleForm });
  }
  B.inputLabels = types;
  B.entry = listEntry;
  B.modules.push(install);
})();

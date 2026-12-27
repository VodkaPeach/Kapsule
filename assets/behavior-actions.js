'use strict';
(() => {
  const B = window.SB,
    { btn, ib, on, field, select, check, form, ask, note, pairs, fill, mini } = B,
    { esc } = K;
  function install(e) {
    const { ui, actions: A, changes: C, edit, toast, host } = e;
    function newPlan() {
      const attach = ui.subject && e.caps.has(ui.subject);
      form(
        '新建行为方案',
        field('name', '方案名称', '', 'text', '', 'required') +
          select('kind', '主图类型', Object.entries(B.chartNames), 'state') +
          (attach ? check('attach', '关联「' + e.caps.get(ui.subject).title + '」', true) : ''),
        ({ name, attach, kind }) => {
          if (!name.trim()) return '请填写方案名称';
          edit((d) => {
            const p = B.plan(d, name.trim(), kind);
            if (attach) B.bind(d, ui.subject, p.id);
            ui.planId = p.id;
            ui.machineId = p.mainId;
            ui.view = 'graph';
            ui.tab = 'plans';
            ui.bottom = '';
            ui.detail = '';
            ui.ids.clear();
            ui.lines.clear();
          });
          host.dismiss();
        },
        '创建方案'
      );
    }
    function addAt(pos, source = '', preset = {}) {
      if (!e.machine) return e.plan ? A.newMachine() : newPlan();
      const p = pos || [e.pose().x - 96, e.pose().y - 50];
      if (!pos)
        for (
          let i = 0;
          i < 30 && e.sc.states.some((n) => Math.abs(n.x - p[0]) < 16 && Math.abs(n.y - p[1]) < 16);
          i++
        ) {
          p[0] += 32;
          p[1] += 32;
        }
      const x = ui.snap ? Math.round(p[0] / 20) * 20 : Math.round(p[0]),
        y = ui.snap ? Math.round(p[1] / 20) * 20 : Math.round(p[1]);
      const src = B.find(e.d.states, source);
      const body =
        field('name', '状态名称', '', 'text', '', 'required') +
        (src
          ? field('event', '触发事件', '', 'text', '', 'placeholder="可稍后填写"') +
            note('创建从「' + src.name + '」出发的转换。')
          : '') +
        check('final', '结束状态', preset.final) +
        check('draft', '待完善', preset.draft) +
        check('repeat', '连续创建', ui.continuous);
      form(
        src ? '连到新状态' : '添加状态',
        body,
        ({ name, event, final, draft, repeat }) => {
          if (!name.trim()) return '请填写状态名称';
          edit((d) => {
            const a = B.state(d, ui.machineId, name.trim(), x, y, { final: !!final, draft: !!draft });
            if (src) B.transition(d, src, a, { eventId: B.event(d, ui.planId, event) });
            ui.ids = new Set([a.id]);
            ui.lines.clear();
            ui.mark = '';
            ui.from = '';
            ui.detail = '';
            ui.continuous = !!repeat;
            ui.tool = repeat ? 'place' : 'select';
          });
          host.dismiss();
          if (!pos || ui.view === 'list') e.fit([...ui.ids]);
        },
        '添加'
      );
    }
    function connect(from, to) {
      const a = e.sc.stateMap.get(from),
        b = e.sc.stateMap.get(to);
      if (!a || !b) return;
      const f = form(
        '新建转换',
        note(a.name + ' → ' + b.name) +
          e.eventField('event', '触发事件', '') +
          select(
            'kind',
            '触发方式',
            [
              ['event', '收到事件'],
              ['condition', '检查条件'],
              ['timeout', '状态超时'],
              ['delay', '事件延迟']
            ],
            'event'
          ) +
          field('seconds', '等待秒数', 1, 'number', '', 'min="0"') +
          field('description', '人工判断', '', 'text', '', 'placeholder="选填，留空无需确认"'),
        ({ kind, event, seconds, description }) => {
          if (['timeout', 'delay'].includes(kind) && !seconds) return '请填写秒数';
          edit((d) => {
            const r = B.transition(d, a, b, {
              trigger: kind,
              condition: description.trim() ? 'manual' : 'always'
            });
            if (['event', 'delay'].includes(kind)) r.eventId = B.event(d, ui.planId, event);
            if (['timeout', 'delay'].includes(kind)) r.seconds = +seconds;
            if (description.trim()) r.description = description.trim();
            ui.lines = new Set([r.id]);
            ui.ids.clear();
            ui.mark = '';
            ui.detail = '';
            ui.from = '';
            ui.tool = 'select';
          }, '已创建转换');
          if (!mini()) host.reveal('right');
          else host.dismiss();
        },
        '创建转换'
      );
      const adjust = () => {
        const kind = f.elements.kind.value;
        f.elements.seconds.closest('label').hidden = !['timeout', 'delay'].includes(kind);
        f.elements.event.closest('label').hidden = !['event', 'delay'].includes(kind);
      };
      f.elements.kind.onchange = adjust;
      adjust();
    }
    function remove(removed) {
      const d = e.d,
        before = structuredClone(d),
        sets = B.remove(before, removed);
      const targets = Object.entries(sets).filter(([, ids]) => ids.size);
      if (!targets.length) return;
      let desc = targets.map(([k, ids]) => B.labels[k] + ' ' + ids.size + ' 项').join('、');
      const inputRefs = [...before.behaviorSteps, ...before.transitions].filter(
        (a) => a.draft && ![...d.behaviorSteps, ...d.transitions].find((o) => o.id === a.id)?.draft
      ).length;
      if (inputRefs) desc += '。' + inputRefs + ' 项引用将标为待完善';
      const copy = { ...e.s, behavior: before };
      B.reconcile(copy);
      const count = d.behaviorOverrides.length - before.behaviorOverrides.length;
      if (count > 0) desc += '。将解除 ' + count + ' 份实例覆盖';
      const names = targets
        .flatMap(([k, ids]) =>
          d[k].filter((r) => ids.has(r.id)).map((r) => r.name || e.caps.get(r.capsuleId)?.title)
        )
        .filter(Boolean);
      form(
        '移除行为内容',
        note(desc + '。') + note(names.slice(0, 8).join('、')) + note('保留胶囊库与关卡中的对象。可一次撤销。'),
        () => {
          edit((data) => {
            B.remove(data, sets);
            ui.detail = '';
            ui.mark = '';
            ui.from = '';
            ui.filter = '';
          }, '已移除所选内容');
        },
        '确认移除'
      );
    }
    function copy() {
      if (!ui.ids.size) return toast('请先选择状态');
      const clip = (ui.clipboard = B.selection(e.sc, ui.ids));
      toast(
        '已复制 ' +
          clip.states.length +
          ' 个状态和 ' +
          clip.transitions.length +
          ' 条内部转换' +
          (clip.outside.length ? '。粘贴时需重新指定外部目标。' : '')
      );
    }
    function paste(delta = [32, 32], clip = ui.clipboard) {
      if (!clip || !e.machine) return toast('请先复制状态并打开目标图');
      const missing = clip.behaviorInputs.filter((i) => !e.sc.inputMap.has(i.id));
      const detached = [...clip.states, ...clip.behaviorSteps, ...clip.transitions, ...missing].filter(
        (r) => r.capsuleId && !e.caps.has(r.capsuleId)
      );
      if (detached.length) return toast('引用的胶囊已移除，请重新复制');
      const apply = () => {
        edit((d) => {
          ui.ids = new Set(B.paste(d, clip, ui.machineId, true, ...delta));
          ui.lines.clear();
          ui.mark = '';
          ui.detail = '';
        }, '已粘贴独立状态');
        if (missing.length) e.fit([...ui.ids]);
      };
      if (missing.length || clip.outside.length) {
        form(
          '粘贴状态',
          (missing.length ? note('此图缺少事件或参数 · ' + missing.map((i) => i.name).join('、')) : '') +
            (clip.outside.length ? note('以下外部目标未复制，请补连转换 · ' + clip.outside.join('、')) : ''),
          apply,
          missing.length ? '连同依赖一起复制' : '粘贴内部内容'
        );
      } else apply();
    }
    function move(ids, delta, duplicate = false) {
      if (duplicate) return paste(delta, B.selection(e.sc, ids));
      edit((d) => {
        for (const n of d.states)
          if (ids.has(n.id) && !n.locked) {
            n.x += delta[0];
            n.y += delta[1];
          }
        for (const t of d.transitions)
          if (
            t.bends &&
            ids.has(t.from) &&
            ids.has(t.to) &&
            !e.sc.stateMap.get(t.from)?.locked &&
            !e.sc.stateMap.get(t.to)?.locked
          )
            t.bends = t.bends.map(([x, y]) => [x + delta[0], y + delta[1]]);
      });
    }
    function tool(key) {
      ui.from = '';
      ui.tool = key;
      ui.view = 'graph';
      ui.placing = null;
      ui.detail = '';
      host.dismiss();
      e.render();
    }
    function arrange(v) {
      const chosen = v === 'selected';
      if (chosen && !ui.ids.size) return toast('请先选择要整理的状态');
      edit((d) => {
        const sc = B.scene(d, ui.machineId);
        if (v === 'edges') {
          for (const t of sc.transitions)
            if (!ui.lines.size || ui.lines.has(t.id)) {
              delete t.bends;
              delete t.curve;
            }
        } else if (v === 'all' || chosen) B.arrange(sc, chosen ? ui.ids : new Set(sc.stateMap.keys()));
        else
          B.align(
            sc.states.filter((a) => ui.ids.has(a.id)),
            v.at(-1),
            v.startsWith('space')
          );
      }, '已整理，可撤销');
      if (chosen || v === 'all') e.fit();
    }
    function addMark(kind) {
      if (!e.machine) return toast('请先创建状态图');
      const zone = kind === 'zone',
        bookmark = kind === 'bookmark';
      const list = e.geo().nodes.filter((r) => ui.ids.has(r.n.id)),
        b = B.bounds(list),
        p = e.pose();
      ask(
        '添加' + (zone ? '分区' : bookmark ? '画布书签' : '注释'),
        '名称',
        '',
        (name) =>
          edit((d) => {
            const m = { id: B.id(), machineId: ui.machineId, kind, name, x: p.x, y: p.y };
            if (zone && list.length)
              Object.assign(m, { x: b.x - 24, y: b.y - 42, w: b.w + 48, h: b.h + 66, members: [...ui.ids] });
            else if (bookmark) m.zoom = p.z;
            else
              Object.assign(m, { x: p.x - 105, y: p.y - 45, ...(zone ? { w: 350, h: 220, members: [] } : {}) });
            d.behaviorMarks.push(m);
            ui.mark = m.id;
            ui.ids.clear();
            ui.lines.clear();
            ui.detail = '';
          }),
        '添加'
      );
    }
    function toolbar() {
      const count = ui.ids.size + ui.lines.size,
        table = ui.view === 'list',
        pending = e.unreviewed();
      e.replace(
        e.bar,
        (ui.origin
          ? btn(
              'return',
              '返回' + (ui.origin === 'level' ? '关卡' : '画布'),
              'back',
              '',
              '',
              ui.origin === 'level' ? '返回关卡' : '返回画布'
            )
          : '') +
          (e.plan ? select('plan', '行为方案', pairs(e.d.behaviorPlans), ui.planId, '', true) : '') +
          ib('newPlan', 'add', '新建行为方案') +
          (e.plan && !e.view
            ? btn('view', '状态图', 'route', 'graph', on(!table)) +
              btn('view', '转换列表', 'list', 'list', on(table))
            : '') +
          ib('search', 'search', '查找与定位 (⌘/Ctrl K)') +
          (e.plan ? btn('settings', '行为设置', 'sliders') : '') +
          btn('task', 'AI 任务', 'json') +
          (e.plan ? btn('deliver', '交付', 'download') : '') +
          ib('more', 'more', '更多操作')
      );
      e.replace(
        '#sb-controls',
        e.view
          ? e.view.controls() +
              fill +
              ib(
                'bottom',
                'inspect',
                '检查行为' + (pending ? ' · 待处理 ' + pending + ' 项' : ''),
                'checks',
                on(ui.bottom === 'checks') + (pending ? ' sb-warning' : '')
              ) +
              btn('lab', '独立推演', 'clock') +
              e.view.runButton()
          : !e.machine
            ? btn('import', '导入行为方案', 'json') + fill + btn('task', '从描述新建', 'book', 'new')
            : (!table
                ? '<div class="sb-seg">' +
                  btn('tool', '选择', 'point', 'select', on(ui.tool === 'select')) +
                  btn('tool', '连线', 'line', 'connect', on(ui.tool === 'connect')) +
                  '</div>' +
                  btn('add', '状态', 'add') +
                  ib('toggle', 'multi', '多选', 'multi', on(ui.multi)) +
                  ib('layout', 'tiles', '整理图表') +
                  ib('viewMenu', 'eye', '显示选项')
                : btn('newLine', '添加转换', 'add') + btn('view', '回到状态图', 'route', 'graph')) +
              (count
                ? '<span class="sb-subtle sb-hide">' +
                  count +
                  ' 项</span>' +
                  ib('details', 'sliders', '属性') +
                  ib('remove', 'remove', '移除所选', '', 'danger')
                : '') +
              fill +
              ib(
                'bottom',
                'inspect',
                '检查行为' + (pending ? ' · 待处理 ' + pending + ' 项' : ''),
                'checks',
                on(ui.bottom === 'checks') + (pending ? ' sb-warning' : '')
              ) +
              btn('lab', '独立推演', 'clock') +
              btn('bottom', '推演', 'play', 'run', ui.bottom === 'run' ? 'is-on' : 'ld-primary')
      );
    }
    function status() {
      const label = ui.run
        ? '推演中 · ' + e.sc.stateMap.get(ui.run.at)?.name
        : ui.ids.size + ui.lines.size
          ? '选中 ' + (ui.ids.size + ui.lines.size) + ' 项'
          : '编辑中';
      e.replace(
        '#sb-status',
        btn('left', '资源', 'panelL', '', 'sb-mini') +
          btn('details', '属性', 'panelR', '', 'sb-mini') +
          '<span class="sb-label sb-hide">' +
          (e.view
            ? esc(e.view.status())
            : esc(label) + ' · ' + e.sc.states.length + ' 个状态 · ' + e.sc.transitions.length + ' 条转换') +
          '</span>' +
          fill +
          [
            ['run', e.view?.label || '推演', 'play'],
            ['log', '记录', 'list'],
            ['inputs', '变量', 'sliders'],
            ['checks', '检查' + (e.unreviewed() ? ' ' + e.unreviewed() : ''), 'inspect'],
            ['refs', '引用', 'link']
          ]
            .map(([v, n, i]) => btn('bottom', n, i, v, 'sb-plain ' + on(ui.bottom === v)))
            .join('')
      );
    }
    Object.assign(A, {
      newPlan,
      newMachine: (kind) =>
        form(
          '新建图表',
          field('value', '图名', '', 'text', '', 'required') +
            select('kind', '图表类型', Object.entries(B.chartNames), kind || 'state'),
          ({ value, kind }) => {
            if (!value.trim()) return '请填写图名';
            e.rememberChart();
            edit((d) => {
              const p = B.find(d.behaviorPlans, ui.planId);
              ui.machineId = B.machine(d, p, value.trim(), kind).id;
              ui.detail = 'machine';
              ui.view = 'graph';
              ui.bottom = '';
              ui.ids.clear();
              ui.lines.clear();
            });
            host.dismiss();
          },
          '创建'
        ),
      add: () => addAt(),
      tool,
      copy,
      paste: () => paste(),
      duplicate: () => {
        if (ui.ids.size) {
          copy();
          paste();
        } else if (ui.lines.size)
          edit((d) => {
            ui.lines = new Set(
              e.edges.map((t) => {
                const copy = B.transition(d, e.sc.stateMap.get(t.from), e.sc.stateMap.get(t.to), {
                  ...structuredClone(t),
                  id: B.id(),
                  order: (t.order || 0) + 1
                });
                for (const step of e.sc.actions(t.id, 'effect'))
                  d.behaviorSteps.push({ ...structuredClone(step), id: B.id(), transitionId: copy.id });
                return copy.id;
              })
            );
          });
      },
      newLine: () => {
        if (!e.sc.states.length) return toast('请先添加状态');
        const opts = pairs(e.sc.states);
        form(
          '选择起点和目标',
          select('from', '起点', opts, e.nodes[0]?.id) +
            select('to', '目标', opts, e.nodes[1]?.id || e.sc.states.at(-1).id),
          (v) => {
            setTimeout(() => connect(v.from, v.to), 0);
          },
          '下一步'
        );
      },
      remove: () =>
        remove({
          states: new Set(ui.ids),
          transitions: new Set(ui.lines),
          behaviorMarks: new Set(ui.mark ? [ui.mark] : [])
        }),
      view: (v) => {
        ui.view = v;
        ui.tool = 'select';
        ui.from = '';
        e.render();
      },
      zoom: (v) => e.zoom(+v),
      one: () => e.zoom(1 / e.pose().z),
      fit: () => e.fit(),
      focus: () => e.fit([...ui.ids]),
      back: e.back,
      undo: host.undo,
      redo: host.redo,
      arrange,
      addMark,
      toggle: (v) => {
        ui[v] = !ui[v];
        e.render();
      },
      left: () => host.reveal('left'),
      dismiss: host.dismiss,
      details: (v) => {
        if (v) {
          ui.detail = v;
          ui.filter = '';
        }
        host.reveal('right');
        e.render();
      },
      cancel: () => {
        e.cancel();
        tool('select');
      },
      combination: () => window.WorkspaceIO.openData(B.combination()),
      sample: () => window.WorkspaceIO.openData(B.ship()),
      import: () => window.WorkspaceIO.openImport(),
      export: () =>
        window.WorkspaceIO.openBehavior({
          scope: (e.view ? e.v.ids : ui.ids).size ? 'selection' : e.plan ? 'behaviorPlans' : 'all',
          ids: (e.view ? e.v.ids : ui.ids).size ? [...(e.view ? e.v.ids : ui.ids)] : [ui.planId]
        }),
      return: () => {
        if (host.returnFromReference()) return;
        const from = ui.origin;
        ui.origin = '';
        if (from === 'graph' && ui.originCapsule) host.locate(ui.originCapsule);
        else host.switchTo(from || 'graph');
      },
      selectAll: () =>
        ui.view === 'list'
          ? e.select(
              [],
              e.filtered().map((t) => t.id)
            )
          : e.select(e.sc.states.map((n) => n.id))
    });
    C.plan = (id) => A.choosePlan(id);
    Object.assign(e, { toolbar, status, addAt, connect, remove, copy, paste, move, tool });
  }
  B.modules.push(install);
})();

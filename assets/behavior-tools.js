'use strict';
(() => {
  const B = window.SB,
    { btn, row, field, select, check, dialog, note } = B;
  function install(e) {
    const { ui, host, actions: A } = e;
    let menu;
    function closeMenu() {
      if (!menu) return false;
      menu.close();
      menu.remove();
      menu = null;
      return true;
    }
    function popup(title, html, anchor, custom = {}) {
      closeMenu();
      const d = (menu = document.createElement('dialog'));
      d.className = 'sb-menu ld-dialog sb-dialog';
      d.setAttribute('aria-label', title);
      d.innerHTML = html;
      d.oncancel = closeMenu;
      // A long press can synthesize a click over the menu on finger-up. Only a new press selects an action.
      let armed = false;
      d.onpointerdown = (ev) => {
        armed = true;
        if (ev.target === d) {
          const r = d.getBoundingClientRect();
          if (ev.clientX < r.left || ev.clientX > r.right || ev.clientY < r.top || ev.clientY > r.bottom) {
            ev.preventDefault();
            closeMenu();
          }
        }
      };
      d.onclick = (ev) => {
        if (ev.detail && !armed) return;
        const b = ev.target.closest('[data-sb]');
        if (!b || b.disabled) return;
        const fn = custom[b.dataset.sb] || A[b.dataset.sb];
        closeMenu();
        fn?.(b.dataset.val || '', b);
      };
      d.onchange = (ev) => {
        const el = ev.target;
        if (!el.dataset.bfield) return;
        ui[el.dataset.bfield] = el.type === 'checkbox' ? el.checked : el.value;
        e.render();
      };
      document.body.append(d);
      d.showModal();
      const r = Array.isArray(anchor)
        ? { left: anchor[0], bottom: anchor[1], top: anchor[1] }
        : anchor.getBoundingClientRect();
      d.style.left = Math.max(6, Math.min(r.left, window.innerWidth - d.offsetWidth - 6)) + 'px';
      d.style.top =
        Math.max(
          6,
          r.bottom + 6 + d.offsetHeight > innerHeight
            ? Math.min(r.top - d.offsetHeight - 4, innerHeight - d.offsetHeight - 6)
            : r.bottom + 6
        ) + 'px';
    }
    function more(_, b) {
      popup(
        '行为工具',
        btn('newPlan', '新建行为方案', 'add') +
          btn('search', '查找与定位', 'search') +
          (e.plan
            ? btn('details', '方案属性', 'sliders', 'plan') +
              btn('copyPlan', '复制方案', 'copy') +
              btn('newMachine', '新建图表', 'route')
            : '') +
          (e.plan
            ? btn('settings', '行为设置', 'sliders') + btn('settings', '版本与派生', 'layers', 'versions')
            : '') +
          btn('settings', '个人行为库', 'book', 'library') +
          (e.plan ? btn('lab', '独立推演', 'clock') : '') +
          btn('labSample', '异响与追踪示例', 'fish') +
          btn('salvage', '沉船打捞验收', 'route') +
          btn('testSample', '巡游鱼验证示例', 'inspect') +
          btn('jointSample', '引擎室联合推演', 'route') +
          btn('advanced', '两种巡游鱼示例', 'fish') +
          btn('sample', '沉船打捞示例', 'fish') +
          btn('combination', '沉船行为组合示例', 'layers') +
          '<hr>' +
          (e.plan ? btn('deliver', '交付行为设计', 'download') : '') +
          btn('import', '导入 JSON', 'json') +
          btn('export', '导出 JSON', 'download') +
          btn('task', 'AI 任务', 'book') +
          btn('storage', '历史占用与清理', 'layers') +
          (e.plan
            ? '<hr>' +
              btn('bottom', '检查行为', 'inspect', 'checks') +
              btn('bottom', '查找引用', 'link', 'refs') +
              (e.view ? btn('chartZoom', '适应全图', 'fit', 'fit') : btn('fit', '适应全图', 'fit'))
            : '') +
          '<hr>' +
          row(btn('undo', '撤销', 'undo'), btn('redo', '重做', 'redo')),
        b
      );
    }
    function layout(_, b) {
      popup(
        '整理图表',
        btn('arrange', '整理整图', 'route', 'all') +
          btn('arrange', '整理选区', 'multi', 'selected') +
          btn('arrange', '仅整理连线', 'line', 'edges') +
          (ui.ids.size >= 2
            ? '<hr>' + btn('arrange', '左对齐', 'left', 'alignx') + btn('arrange', '顶对齐', 'up', 'aligny')
            : '') +
          (ui.ids.size >= 3
            ? btn('arrange', '水平等距', 'line', 'spacex') + btn('arrange', '垂直等距', 'line', 'spacey')
            : '') +
          '<hr>' +
          btn('addMark', '添加注释', 'text', 'note') +
          btn('addMark', ui.ids.size ? '将选区设为分区' : '添加分区', 'region', 'zone') +
          btn('addMark', '收藏当前位置', 'bookmark', 'bookmark') +
          note('整理时保留已锁定的位置。'),
        b
      );
    }
    function viewMenu(_, b) {
      popup(
        '显示选项',
        select(
          'density',
          '状态信息',
          [
            ['small', '精简'],
            ['normal', '标准'],
            ['detail', '详细']
          ],
          ui.density
        ) +
          select(
            'labels',
            '连线标签',
            [
              ['event', '触发方式'],
              ['condition', '条件'],
              ['priority', '优先级'],
              ['steps', '执行摘要'],
              ['none', '隐藏']
            ],
            ui.labels
          ) +
          select(
            'highlight',
            '突出显示',
            [
              ['all', '所有转换'],
              ['upstream', '上游'],
              ['downstream', '下游'],
              ['path', '推演路径']
            ],
            ui.highlight
          ) +
          '<hr>' +
          [
            ['auto', '缩小时简化'],
            ['showNotes', '显示备注'],
            ['grid', '显示网格'],
            ['snap', '吸附网格'],
            ['guides', '对齐辅助线'],
            ['map', '小地图']
          ]
            .map(([k, v]) => check(k, v, ui[k]))
            .join(''),
        b
      );
    }
    function context(target, point, x, y) {
      const state = target?.kind === 'states',
        edge = target?.kind === 'transitions';
      const common = btn('paste', '粘贴', 'copy', '', '', '', ui.clipboard ? '' : 'disabled');
      const at = () => e.addAt([point[0] - 96, point[1] - 50]);
      popup(
        '图表操作',
        target
          ? btn('details', '编辑属性', 'sliders') +
              (state
                ? btn('rename', '改名', 'text', target.id) +
                  btn('linkFrom', '从这里连线', 'line', target.id) +
                  btn('focus', '聚焦选区', 'focus') +
                  btn('copy', '复制所选', 'copy') +
                  common
                : edge
                  ? btn('quick', '编辑转换', 'sliders', target.id)
                  : btn('rename', '改名', 'text', target.id)) +
              (state || edge ? btn('duplicate', '创建副本', 'copy') + btn('task', 'AI 任务', 'json') : '') +
              '<hr>' +
              btn('remove', '移除', 'remove', '', 'danger')
          : btn('at', '在此添加状态', 'add') +
              common +
              btn('selectAll', '全选状态', 'multi') +
              btn('addMark', '添加注释', 'text', 'note') +
              (e.view ? btn('chartZoom', '适应全图', 'fit', 'fit') : btn('fit', '适应全图', 'fit')),
        [x, y],
        {
          at,
          linkFrom: (id) => {
            e.tool('connect');
            ui.from = id;
            e.render();
          }
        }
      );
    }
    function openInstance(r) {
      const o = B.find(e.s.levelDesign.objects, r.objectId);
      if (!o || o.capsuleId !== r.capsuleId) return host.toast('实例已变化，请重新选择');
      const p = B.effective(e.s, o).plan;
      e.trail();
      ui.instance = o.id;
      ui.subject = o.capsuleId;
      ui.bottom = '';
      e.goto(p?.id || ui.planId);
      A.details('instance');
    }
    function search() {
      const d = dialog(
        '查找与定位',
        row(
          field('query', '关键词', '', 'search', '', 'placeholder="名称、说明、备注、胶囊…"'),
          select(
            'scope',
            '查找范围',
            [
              ['all', '全部行为'],
              ['plan', '当前方案'],
              ['here', '当前图']
            ],
            'all'
          )
        ) + '<div class="sb-results"></div>',
        'sb-wide'
      );
      const root = d.querySelector('.sb-results'),
        input = d.querySelector('input'),
        scope = d.querySelector('select');
      const states = B.byId(e.d.states),
        events = B.byId(e.d.behaviorInputs),
        charts = B.byId(e.d.machines),
        plans = B.byId(e.d.behaviorPlans);
      const rows = [];
      const currentInputs = new Set(
        e.sc.steps.concat(e.sc.transitions).flatMap((a) => [a.eventId, a.inputId, a.compareId])
      );
      for (const k of B.collections)
        for (const r of e.d[k]) {
          const p = e.owners.plan(k, r),
            m = e.owners.chart(k, r);
          const cap = e.caps.get(r.capsuleId),
            ev = events.get(r.eventId);
          const title =
            r.name ||
            (k === 'transitions'
              ? states.get(r.from)?.name + ' → ' + states.get(r.to)?.name
              : r.text || cap?.title || r.reason || events.get(r.inputId)?.name || B.labels[k]);
          const details = [B.labels[k], plans.get(p)?.name, charts.get(m)?.name, ev?.name, cap?.title]
            .filter(Boolean)
            .join(' / ');
          const text = [
            title,
            details,
            r.description,
            r.notes,
            r.folder,
            r.reason,
            events.get(r.inputId)?.name,
            events.get(r.compareId)?.name
          ]
            .join(' ')
            .toLowerCase();
          rows.push({ k, r, p, m, title, details, text });
        }
      let found,
        limit = 80;
      function render() {
        const words = input.value.trim().toLowerCase().split(/\s+/);
        found = rows.filter(
          (a) =>
            (scope.value === 'all' ||
              (scope.value === 'plan'
                ? a.p === ui.planId
                : a.m === ui.machineId || (a.k === 'behaviorInputs' && currentInputs.has(a.r.id)))) &&
            words.every((q) => a.text.includes(q))
        );
        root.innerHTML =
          note(found.length + ' 项') +
          found
            .slice(0, limit)
            .map((a, i) => B.entry('result', i, a.title, window.LD.icon('pin'), a.details))
            .join('') +
          (found.length > limit ? btn('next', '查看更多', 'down') : '');
      }
      function pick({ k, r, p, m }) {
        d.close();
        host.dismiss();
        if (k === 'behaviorOverrides') return r.objectSource ? host.toast('此实例还未解析') : openInstance(r);
        if (k === 'behaviorBindings') {
          if (r.capsuleRef) return A.showPending();
          e.goto(p, '', true);
          return A.subject(r.capsuleId);
        }
        if (k === 'behaviorInputs') {
          e.goto(p, p === ui.planId ? ui.machineId : '', true);
          return A.input(r.id);
        }
        if (k === 'behaviorPlans' || k === 'machines') {
          e.goto(p, m, true);
          return A.details(k === 'machines' ? 'machine' : 'plan');
        }
        e.locate(
          m,
          r.transitionId || r.stateId || r.id,
          r.transitionId ? 'transitions' : r.stateId ? 'states' : k
        );
        if (k === 'behaviorMarks' && r.kind === 'bookmark') A.mark(r.id);
      }
      root.onclick = (ev) => {
        const b = ev.target.closest('[data-sb]');
        if (!b) return;
        if (b.dataset.sb === 'next') {
          limit += 80;
          render();
        } else pick(found[b.dataset.val]);
      };
      input.oninput = scope.onchange = () => {
        limit = 80;
        render();
      };
      input.onkeydown = (ev) => {
        if (ev.key === 'Enter' && !ev.isComposing && found[0]) pick(found[0]);
      };
      render();
      input.focus();
    }
    Object.assign(A, { more, layout, viewMenu, search });
    Object.assign(e, { context, closeMenu, openInstance });
  }
  B.modules.push(install);
})();

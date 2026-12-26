'use strict';
(() => {
  const L = window.LD,
    { esc } = K;
  const { btn, ib, select, field, row, pairs, note, primary, check, form, bind, dialog, hook } = L;
  function install(e) {
    const { ui, actions } = e;
    const root = document.createElement('div');
    root.id = 'ld-hotbar';
    K.$('#ld-overlay').append(root);
    const current = () => e.sc.d.palettes.find((p) => p.id === ui.barId) || e.sc.d.palettes[0];
    const source = (slot) =>
      slot && (slot.type === 'kit' ? e.sc.d.kits.find((a) => a.id === slot.ref) : e.sc.items.get(slot.ref));
    const name = (slot) => (slot?.type === 'kit' ? source(slot)?.name : source(slot)?.title);
    const slots = () => Array.from({ length: 9 }, (_, i) => current()?.slots[i] || null);
    const hidden = () => ui.barHidden ?? L.compact();
    function barEdit(i, value, from = -1) {
      const list = slots(),
        bar = current() || { id: L.id(), name: '快捷栏 1' };
      if (from >= 0) list[from] = list[i];
      list[i] = value;
      ui.barId = bar.id;
      e.edit(
        (d) => {
          bar.slots = list;
          if (!d.palettes.includes(bar)) d.palettes.push(bar);
        },
        '',
        false
      );
    }
    function slotEdit(i) {
      const slot = slots()[i];
      const choices = [
        ['', '移出引用'],
        ...e.sc.s.items.map((a) => ['c' + a.id, a.title]),
        ...e.sc.d.kits.map((a) => ['k' + a.id, '模板 · ' + a.name])
      ];
      form(
        '快捷栏 · ' + (i + 1),
        select('entry', '放置内容', choices, slot ? (slot.type === 'kit' ? 'k' : 'c') + slot.ref : '') +
          note('移出只清除这个位置的引用。'),
        ({ entry }) =>
          barEdit(i, entry ? { type: entry[0] === 'k' ? 'kit' : 'cap', ref: entry.slice(1) } : null),
        '保存'
      );
    }
    function use(i) {
      const slot = slots()[i];
      if (!source(slot)) return slotEdit(i);
      if (slot.type === 'kit') actions.placeKit(slot.ref);
      else actions.cap(slot.ref);
    }
    function settings() {
      const d = e.sc.d,
        bar = current();
      const content =
        select('bar', '切换配置', [...pairs(d.palettes), ['@new', '新增快捷栏']], bar?.id || '@new') +
        field('name', '配置名', bar?.name || '快捷栏 1', 'text', 'required') +
        '<div id="ld-slots"></div>' +
        note('用数字 1–9 切换放置对象。选择空位可移出引用，原胶囊或模板保留。');
      const f = form(
        '关卡快捷栏',
        content,
        (v, action) => {
          const old = d.palettes.find((a) => a.id === v.bar);
          if (action === 'delete') {
            if (!old) return '请选择要删除的快捷栏';
            if (!confirm('删除这套快捷栏？胶囊和模板保留。')) return '已保留';
            e.edit(
              () => {
                d.palettes = d.palettes.filter((r) => r !== old);
              },
              '已移除快捷栏',
              false
            );
            return;
          }
          if (!v.name.trim()) return '请填写配置名';
          const item = old || { id: L.id() };
          ui.barId = item.id;
          ui.barHidden = false;
          const entries = Array.from({ length: 9 }, (_, i) => v['slot' + i]).map((s) =>
            s ? { type: s[0] === 'k' ? 'kit' : 'cap', ref: s.slice(1) } : null
          );
          e.edit(
            () => {
              item.name = v.name.trim();
              item.slots = entries;
              if (!old) d.palettes.push(item);
            },
            '已保存快捷栏',
            false
          );
        },
        bar
          ? [
              ['save', '保存并切换'],
              ['delete', '删除配置']
            ]
          : [['save', '保存']]
      );
      const refresh = () => {
        const a = d.palettes.find((r) => r.id === f.elements.bar.value);
        const choices = [
          ['', '空位'],
          ...e.sc.s.items.map((i) => ['c' + i.id, i.title]),
          ...d.kits.map((i) => ['k' + i.id, '模板 · ' + i.name])
        ];
        f.elements.name.value = a?.name || '快捷栏 ' + (d.palettes.length + 1);
        f.querySelector('#ld-slots').innerHTML = Array.from({ length: 9 }, (_, i) => {
          const s = a?.slots[i];
          return select(
            'slot' + i,
            '位置 ' + (i + 1),
            choices,
            s ? (s.type === 'kit' ? 'k' : 'c') + s.ref : ''
          );
        }).join('');
      };
      f.elements.bar.onchange = refresh;
      refresh();
    }
    const draw = () => {
      root.hidden = !e.sc.level || ui.view !== 'plane' || e.hideTools?.() || false;
      if (root.hidden) return;
      root.classList.toggle('ld-collapsed', hidden());
      if (hidden()) {
        root.innerHTML = btn('barToggle', '快捷栏', 'grid');
        return;
      }
      root.innerHTML =
        ib('barToggle', 'down', '收起快捷栏') +
        slots()
          .map((s, i) => {
            const found = source(s),
              style = L.def(found, e.sc.groups.get(found?.groupId)?.color);
            const active =
              s &&
              (s.type === 'kit'
                ? ui.tool === 'kit' && ui.kitId === s.ref
                : ui.cap === s.ref && ['place', 'brush', 'along', 'array', 'matrix'].includes(ui.tool));
            const img =
              s?.type === 'kit' ? L.icon('tiles') : found ? L.symbol(style.glyph, style.color) : L.icon('add');
            return `<button class="ld-btn ld-slot ${L.on(active)}" draggable="${!!found}" data-ld="barSlot" data-val="${i}" title="${esc(name(s) || '绑定胶囊或模板')} · ${i + 1}" aria-label="${i + 1} ${esc(name(s) || '空位')}"><small>${i + 1}</small>${img}</button>`;
          })
          .join('') +
        ib('bars', 'sliders', '配置快捷栏 · ' + (current()?.name || '新建'));
    };
    const payload = 'application/x-kapsule';
    root.addEventListener('dragstart', (ev) => {
      const target = ev.target.closest('.ld-slot');
      if (!target) return;
      const i = +target.dataset.val,
        slot = slots()[i];
      if (!slot) return;
      ev.dataTransfer.setData(payload, JSON.stringify({ slot: i }));
      ev.dataTransfer.effectAllowed = 'move';
      root.classList.add('ld-sorting');
    });
    root.addEventListener('dragend', () => root.classList.remove('ld-sorting'));
    root.addEventListener('dragover', (ev) => {
      ev.preventDefault();
    });
    root.addEventListener('drop', (ev) => {
      ev.preventDefault();
      root.classList.remove('ld-sorting');
      const target = ev.target.closest('.ld-slot');
      let data;
      try {
        data = JSON.parse(ev.dataTransfer.getData(payload));
      } catch {
        return;
      }
      if (!target) return;
      const i = +target.dataset.val;
      if (Number.isInteger(data.slot) && slots()[data.slot]) barEdit(i, slots()[data.slot], data.slot);
      else if (data.item && e.sc.items.has(data.item)) barEdit(i, { type: 'cap', ref: data.item });
      else if (data.kit && e.sc.d.kits.some((k) => k.id === data.kit))
        barEdit(i, { type: 'kit', ref: data.kit });
    });
    root.oncontextmenu = (ev) => {
      const t = ev.target.closest('.ld-slot');
      if (!t) return;
      ev.preventDefault();
      slotEdit(+t.dataset.val);
    };
    hook(e, 'dropExtra', (data) => {
      if (Number.isInteger(data.slot) && slots()[data.slot]) {
        root.classList.remove('ld-sorting');
        barEdit(data.slot, null);
        e.toast('已移出快捷栏，源内容保留');
      }
    });
    Object.assign(actions, {
      barSlot: (i) => use(+i),
      barToggle: () => {
        ui.barHidden = !hidden();
        draw();
      },
      bars: settings
    });
    hook(e, 'renderExtra', draw);
    hook(
      e,
      'specialKey',
      (ev, k, mod) => {
        if (
          mod ||
          ui.view !== 'plane' ||
          !e.sc.level ||
          ev.altKey ||
          !/^[1-9]$/.test(k) ||
          !source(slots()[+k - 1])
        )
          return false;
        use(+k - 1);
        return true;
      },
      'first'
    );
    matchMedia('(max-width:960px)').addEventListener('change', () => {
      if (e.active() && e.sc) draw();
    });
  }
  L.modules.push(install);
})();

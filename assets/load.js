'use strict';
(() => {
  const { ui, button, esc, update, choice, field, select, platforms, ports, touch: T } = K;
  const frequencies = ['未设', '极低频', '低频', '中频', '高频', '持续'];
  const palette = ['', '#60a5fa', '#14b8a6', '#eab308', '#f97316', '#ef4444'];
  const digits = ['左', '右'].flatMap((h) => ['拇指', '食指', '中指', '无名指', '小指'].map((f) => h + f));
  const freq = (c, id) => c.scheme.frequency?.[id] || 0;
  function finger(c, p, k) {
    const key = K.physical(p, k);
    const override = c.scheme.fingers?.[p]?.[key];
    if (override) return override;
    if (p === 'touch')
      return T.metrics(c).list.find((x) => T.keys(x.v).includes(k))?.closest.name || '未分配';
    if (p === 'gamepad') {
      if (['LT', 'LB', 'RT', 'RB'].includes(key))
        return (key[0] === 'L' ? '左' : '右') + (key[1] === 'T' ? '中指' : '食指');
      return ['LS', '十字键', 'View'].includes(key) ? '左拇指' : '右拇指';
    }
    if (key === 'Space' || key.includes('左Alt')) return '左拇指';
    if (/侧键/.test(key)) return '右拇指';
    if (/右键|中键|滚轮/.test(key)) return '右中指';
    if (/左键|移动/.test(key)) return '右食指';
    if (/^[QAZ1]$|左Shift|左Ctrl|Caps|Tab/.test(key)) return '左小指';
    if (/^[WSX2]$/.test(key)) return '左无名指';
    if (/^[EDC3]$/.test(key)) return '左中指';
    return /^[RFVTGB45]$/.test(key) ? '左食指' : '右食指';
  }
  function loads(c) {
    const out = [];
    for (const p of ports) {
      const coords =
        p === 'keyboard' ? K.keyboard(c, '104 键').slots : p === 'gamepad' ? K.pad(c).slots : null;
      for (const r of c.rows.filter((r) => r.platform === p)) {
        for (const key of r.keys) {
          const slot = K.physical(p, key);
          const n = p === 'touch' ? T.owner(c, key) : null;
          const pt = n ? T.project(n, T.screen(c), false, c) : coords?.find((el) => el.key === slot);
          const name = finger(c, p, key);
          const home = coords?.find(
            (el) =>
              el.key ===
              (p === 'keyboard'
                ? name.startsWith('左')
                  ? 'D'
                  : '鼠标左键'
                : name.startsWith('左')
                  ? 'LS'
                  : 'RS')
          );
          const distance =
            p === 'touch'
              ? T.metrics(c).list.find((m) => m.v.id === n?.id)?.closest.distance
              : pt && home
                ? Math.round(Math.hypot(pt.x - home.x, pt.y - home.y))
                : null;
          out.push({
            platform: p,
            key,
            slot,
            finger: name,
            hand: name[0],
            distance,
            frequency: Math.max(...r.targets.map((id) => freq(c, id))),
            complexity: r.keys.length,
            stick: /^(LS|RS)$/.test(slot) || !!n?.type.includes('摇杆'),
            id: r.id,
            targets: r.targets,
            mode: r.mode
          });
        }
      }
    }
    return out;
  }
  function combinations(c) {
    const all = loads(c);
    const touch = T.metrics(c).list;
    return (c.scheme.combos || []).flatMap((combo) =>
      ports.map((p) => {
        const risks = new Set(),
          held = new Map(),
          keys = new Set(),
          nodes = new Set();
        const inputs = combo.ids.map((id) => {
          const r = c.rows.find((row) => row.platform === p && row.targets.includes(id));
          if (!r) {
            risks.add('缺少 ' + c.title(id) + ' 的输入');
            return '未配';
          }
          const slots = all.filter((v) => v.id === r.id);
          for (const slot of slots) {
            if (keys.has(slot.slot)) risks.add('共用 ' + K.label(c, p, slot.slot));
            keys.add(slot.slot);
            if (held.has(slot.finger) && held.get(slot.finger) !== r.id) risks.add(slot.finger + ' 同时占用');
            held.set(slot.finger, r.id);
            if (p === 'touch') {
              const n = T.owner(c, slot.key);
              if (n) {
                const m = touch.find((a) => a.v.id === n.id);
                if (m?.overlaps.some((k) => nodes.has(k))) risks.add('触控范围重叠');
                nodes.add(n.id);
              }
            }
          }
          return K.position(c, r) + ' · ' + slots.map((v) => v.finger).join('/');
        });
        if (p === 'touch' && nodes.size > T.hands(c).length) risks.add('同时指数量超出握持参考');
        return {
          id: combo.id,
          name: combo.name,
          platform: p,
          inputs,
          risks: [...risks],
          count: p === 'touch' ? nodes.size : keys.size
        };
      })
    );
  }
  K.extensions.push((c, issue) => {
    if (!c.scheme.combos?.length) return;
    for (const g of combinations(c)) {
      const combo = c.scheme.combos.find((x) => x.id === g.id);
      const first = c.rows.find((r) => r.platform === g.platform && r.targets.includes(combo.ids[0]));
      if (g.risks.length)
        issue(
          '警告',
          g.name + ' · ' + g.risks.join('、'),
          '核对同时输入的手指职责与备选键',
          g.platform,
          combo.ids[0],
          first?.keys[0],
          g.id
        );
    }
  });
  K.actions.combo = () => {
    const c = K.ctx;
    K.form(
      '新增操作组合',
      field('name', '组合名称') +
        '<label>选择至少两个动作或道具<select multiple name="items">' +
        K.options(c.items.map((i) => [i.id, c.title(i.id)])) +
        '</select></label>',
      (v, _, data) => {
        const ids = data.getAll('items');
        if (!v.name.trim() || ids.length < 2) return '需要名称和至少两枚胶囊';
        update(() => {
          (c.scheme.combos ??= []).push({ id: K.uid(), name: v.name.trim(), ids });
        });
      }
    );
  };
  K.actions.removeCombo = (id) =>
    update((c) => {
      c.scheme.combos = c.scheme.combos.filter((v) => v.id !== id);
    });
  K.actions.assign = () => {
    const c = K.ctx;
    K.form(
      '手指职责',
      choice('digit', '手指', digits) +
        '<label>选择输入位<select multiple name="slots">' +
        K.options(
          K.inputs(c, ui.view).map((k) => [k, K.label(c, ui.view, k) + ' · ' + finger(c, ui.view, k)])
        ) +
        '</select></label>',
      (v, _, fd) => {
        update(() => {
          const map = ((c.scheme.fingers ??= {})[ui.view] ??= {});
          for (const k of fd.getAll('slots')) map[K.physical(ui.view, k)] = v.digit;
        });
      }
    );
  };
  K.changes.frequency = (value) =>
    update((c) => {
      (c.scheme.frequency ??= {})[ui.selected] = frequencies.indexOf(value);
    });
  K.actions.analysis = () => {
    const c = K.ctx,
      rows = loads(c);
    const burden = ports
      .map((p) => {
        const part = rows.filter((v) => v.platform === p);
        const counts = (items) => items.filter((v) => v.frequency).length + '/' + items.length;
        return (
          '<h3>' +
          platforms[p] +
          ' · 左 ' +
          counts(part.filter((v) => v.hand === '左')) +
          '　右 ' +
          counts(part.filter((v) => v.hand === '右')) +
          '　摇杆 ' +
          part.filter((v) => v.stick).length +
          '</h3>' +
          [...new Set(part.map((v) => v.finger))]
            .map(
              (f) =>
                '<p>' +
                esc(f) +
                ' · ' +
                part
                  .filter((v) => v.finger === f)
                  .map(
                    (v) =>
                      esc(K.label(c, p, v.key)) +
                      ' ' +
                      frequencies[v.frequency] +
                      ' · 距离 ' +
                      (v.distance ?? '—') +
                      ' · ' +
                      v.complexity +
                      ' 步'
                  )
                  .join('，') +
                '</p>'
            )
            .join('')
        );
      })
      .join('');
    K.form(
      '预期操作负担',
      '<p>左右手分别显示已设频率的输入数和总输入数。距离从 D 键、鼠标左键、手柄摇杆或触屏握持中心算起。数据来自设计预设，不含实测或综合评分。</p>' +
        burden +
        '<h3>操作组合 · 按优先级取第一条生效映射</h3>' +
        combinations(c)
          .map(
            (v) =>
              '<p>' +
              esc(v.name) +
              ' · ' +
              platforms[v.platform] +
              ' · ' +
              v.count +
              (v.platform === 'touch' ? ' 指' : ' 位') +
              '<br>' +
              esc(v.inputs.join('，')) +
              '<br>' +
              esc(v.risks.join('、') || '未发现占用') +
              '</p>'
          )
          .join(''),
      () => {},
      [['ok', '完成']]
    );
  };
  function mark(c, svg, p) {
    const s = c.settings;
    if (!s.heat && !s.fingerLayer) return;
    const all = loads(c);
    for (const el of svg.querySelectorAll('[data-key]:not(.callout)')) {
      const key = el.dataset.key;
      const f = finger(c, p, key);
      const level = Math.max(
        0,
        ...all.filter((v) => v.platform === p && v.slot === key).map((v) => v.frequency)
      );
      const ink = s.heat
        ? palette[level]
        : ['#0891b2', '#7c3aed', '#65a30d', '#ea580c', '#db2777'][digits.indexOf(f) % 5];
      if (ink) {
        el.style.fill = ink;
        el.style.stroke = f.startsWith('左') ? '#075985' : '#9f1239';
        if (p === 'touch' && el.firstElementChild) el.firstElementChild.style.fill = ink;
      }
      const tip = el.querySelector('title');
      if (tip) tip.textContent += ' · ' + f + ' · ' + frequencies[level];
    }
  }
  K.panels.push((c) => {
    const box = K.$('#resource-detail');
    if (ui.selected)
      box.insertAdjacentHTML(
        'beforeend',
        select('frequency', frequencies, frequencies[freq(c, ui.selected)], '预期使用频率')
      );
    box.insertAdjacentHTML(
      'beforeend',
      '<section><h3>操作组合与预期负担</h3>' +
        button('combo', '＋ 操作组合') +
        button('analysis', '查看负担') +
        button('toggleMatrix', ui.heat ? '关闭热力' : '预期热力', 'heat') +
        button('toggleMatrix', ui.fingerLayer ? '隐藏手指分布' : '手指分布', 'fingerLayer') +
        (['keyboard', 'gamepad'].includes(ui.view) ? button('assign', '分配手指') : '') +
        (ui.heat || ui.fingerLayer
          ? '<p class="section-note">悬停在输入位上可查看负责的手指。' +
            (ui.heat ? '热力只显示已设预期频率的输入位。' : '') +
            '</p>'
          : '') +
        (ui.heat
          ? frequencies
              .slice(1)
              .map((v, i) => '<span style="border-bottom:3px solid ' + palette[i + 1] + '">' + v + '</span>')
              .join(' ')
          : '') +
        (c.scheme.combos || [])
          .map((g) => '<p>' + esc(g.name) + ' ' + button('removeCombo', '删除', g.id) + '</p>')
          .join('') +
        '</section>'
    );
    for (const el of document.querySelectorAll('#device-drawing .device')) mark(c, el, el.dataset.layout);
  });
  Object.assign(K, { finger, loads, combinations, frequencies, mark });
})();

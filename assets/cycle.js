'use strict';
// This renderer also supplies the standalone vector export.
K.cyclePicture = function (state, u = {}) {
  const { esc: e } = K,
    { phases, loops, flows } = state.cycle;
  const list = (ids, rows) => ids.map((id) => rows.find((r) => r.id === id)).filter(Boolean);
  const legend = { normal: '常规阶段', choice: '抉择 / 风险', exit: '中断 / 出口' };
  const boxes = new Map(),
    bounds = [];
  const add = (x, y, w, h) => bounds.push([x, y, x + w, y + h]);
  const text = (x, y, t, size = 12, color = '#475569', weight = 400) =>
    `<text x="${x}" y="${y}" fill="${color}" font-size="${size}" font-weight="${weight}">${e(t)}</text>`;
  const width = (t) => Array.from(t).length * 14;
  let cards = '',
    paths = '';
  for (const p of phases) {
    const owners = loops.filter((l) => l.phases.includes(p.id)),
      ink = owners.find((l) => l.id === u.loop)?.color || owners[0]?.color || '#64748b';
    const refs = [
      ...list(p.systems, state.systems).map((s) => ['system', s.id, '▣ ' + s.name]),
      ...list(p.capsules, state.items).map((i) => ['item', i.id, '◇ ' + i.title])
    ];
    const w = Math.max(
        184,
        width(p.name) * 1.2 + 36,
        ...refs.map((r) => width(r[2]) + 32),
        owners.length * 24 + 125
      ),
      h = 76 + refs.length * 22;
    const { x, y } = p;
    boxes.set(p.id, { x: x + w / 2, y: y + h / 2, w, h });
    add(x, y, w, h);
    const active = u.phase === p.id;
    const outline =
      p.kind === 'choice'
        ? `<path d="M14 0H${w - 14}l14 14V${h - 14}l-14 14H14L0 ${h - 14}V14Z"`
        : `<rect width="${w}" height="${h}" rx="${p.kind === 'exit' ? h / 4 : 10}"`;
    cards += `<g transform="translate(${x} ${y})" data-phase="${e(p.id)}" opacity="${u.focus && !owners.some((l) => l.id === u.loop) ? 0.23 : 1}">
 ${outline} fill="${active ? '#eff6ff' : '#fff'}" stroke="${active ? '#2563eb' : ink}" stroke-width="${active ? 3 : 1.6}"/>
 ${text(15, 23, legend[p.kind], 11, p.kind === 'exit' ? '#be123c' : ink, 600)}
 ${owners.map((l, i) => `<circle cx="${w - 18 - i * 23}" cy="19" r="${l.start === p.id ? 7 : 4}" fill="${l.color}"><title>${e(l.name)}</title></circle>` + (l.start === p.id ? text(w - 21 - i * 23, 22, '▶', 8, 'white') : '')).join('')}
 ${text(15, 51, p.name, 16, '#172554', 600)}
 ${refs.map(([k, id, t], i) => `<g data-ref="${k}" data-id="${e(id)}">${text(15, 75 + i * 22, t, 12, '#1d4ed8')}</g>`).join('')}
 ${u.edit ? `<circle data-port="${e(p.id)}" cx="${w}" cy="${h / 2}" r="7" fill="${ink}" stroke="white" stroke-width="2"><title>拖到目标阶段建立流转</title></circle>` : ''}</g>`;
  }
  // Reserve node and label rectangles, then place labels along each actual curve.
  const reserved = bounds.slice();
  const measure = document.createElement('canvas').getContext('2d');
  measure.font = '600 12px system-ui,sans-serif';
  let labels = '';
  for (const f of flows) {
    const a = boxes.get(f.from),
      b = boxes.get(f.to);
    if (!a || !b) continue;
    const l = loops.find((l) => l.flows.includes(f.id)),
      color = l?.color || '#64748b';
    const siblings = flows.filter((g) => g.from === f.from && g.to === f.to);
    const dx = b.x - a.x,
      dy = b.y - a.y,
      len = Math.hypot(dx, dy) || 1;
    const offset = 55 + siblings.indexOf(f) * 84;
    const cx = (a.x + b.x) / 2 - (dy / len) * offset,
      cy = (a.y + b.y) / 2 + (dx / len) * offset;
    const edge = (p) => {
      const scale = Math.max(0.01, (Math.abs(cx - p.x) * 2) / p.w, (Math.abs(cy - p.y) * 2) / p.h);
      return [p.x + (cx - p.x) / scale, p.y + (cy - p.y) / scale];
    };
    const [x, y] = edge(a),
      [X, Y] = edge(b);

    const label = [f.sign, f.label, ...list(f.media, state.items).map((i) => '◇ ' + i.title)]
      .filter(Boolean)
      .join(' ');
    const w = Math.ceil(measure.measureText(label).width) + 22;
    let tx,
      ty,
      leader = '';
    const overlaps = () =>
      reserved.some(
        ([left, top, right, bottom]) =>
          tx + w / 2 + 6 > left && tx - w / 2 - 6 < right && ty + 18 > top && ty - 18 < bottom
      );
    for (const t of [0.5, 0.4, 0.6, 0.3, 0.7, 0.2, 0.8]) {
      const q = 1 - t;
      tx = q * q * x + 2 * q * t * cx + t * t * X;
      ty = q * q * y + 2 * q * t * cy + t * t * Y;
      if (!overlaps()) break;
    }
    if (overlaps()) {
      tx = (x + 2 * cx + X) / 4;
      const mid = (y + 2 * cy + Y) / 4;
      ty = mid;
      for (let i = 1; i < 2 * reserved.length + 32 && overlaps(); i++)
        ty = mid + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 32;
      leader = `<path d="M${tx} ${mid}V${ty}" fill="none" stroke="${color}" stroke-dasharray="3 3"/>`;
    }
    reserved.push([tx - w / 2, ty - 14, tx + w / 2, ty + 14]);
    add(tx - w / 2, ty - 14, w, 28);
    add(cx, cy, 1, 1);
    const d = `M${x} ${y} Q${cx} ${cy} ${X} ${Y}`;
    paths += `<g data-flow="${e(f.id)}" opacity="${u.focus && l?.id !== u.loop ? 0.15 : 1}">
 <path d="${d}" stroke="transparent" stroke-width="18" fill="none"/>
 <path d="${d}" stroke="${color}" stroke-width="${u.flow === f.id ? 4 : 2}" fill="none"/>
 <path transform="translate(${X} ${Y}) rotate(${(Math.atan2(Y - cy, X - cx) * 180) / Math.PI})" d="M0 0L-11 -5V5Z" fill="${color}"/></g>`;
    labels += `<g data-label="${e(f.id)}" opacity="${u.focus && l?.id !== u.loop ? 0.13 : 1}">${leader}
 <rect x="${tx - w / 2}" y="${ty - 13}" width="${w}" height="26" rx="13" fill="white" stroke="${color}"/>
 <g text-anchor="middle">${text(tx, ty + 4, label, 12, color, 600)}</g></g>`;
  }
  const min = (i) => Math.min(...bounds.map((b) => b[i])) - 44,
    max = (i) => Math.max(...bounds.map((b) => b[i])) + 44;
  return {
    html: `<g font-family="system-ui,sans-serif">${paths}${labels}${cards}</g>`,
    bounds: bounds.length ? [min(0), min(1), max(2) - min(0), max(3) - min(1)] : [0, 0, 600, 400]
  };
};
K.inlineText = function (x, y, value, save) {
  const input = document.createElement('input');
  input.className = 'field-input inline-edge';
  input.placeholder = '输入说明，回车确认';
  input.value = value || '';
  input.style.left = Math.max(8, Math.min(innerWidth - 250, x - 120)) + 'px';
  input.style.top = Math.max(8, Math.min(innerHeight - 44, y - 16)) + 'px';
  document.body.append(input);
  input.select();
  input.onkeydown = (ev) => {
    ev.stopPropagation();
    if (ev.isComposing) return;
    if (ev.key === 'Escape') {
      input.onblur = null;
      input.remove();
    } else if (ev.key === 'Enter') input.blur();
  };
  input.onblur = () => {
    input.remove();
    if (input.value !== (value || '')) save(input.value);
  };
};
K.createCycle = function ({ getState, commit, locate, toast }) {
  const { esc: e, options, uid } = K,
    $ = (s) => document.querySelector(s),
    area = $('#cycle-area'),
    board = $('#cycle-board'),
    svg = $('#cycle-svg'),
    tools = $('#cycle-tools');
  const cycle = () => getState().cycle;
  const initial = () => ({ loop: '', phase: '', flow: '', edit: true, focus: false, x: 0, y: 0, z: 1 });
  let u = initial();
  const by = (rows, id) => rows.find((r) => r.id === id);
  const current = () => by(cycle().loops, u.loop),
    phase = () => by(cycle().phases, u.phase),
    flow = () => by(cycle().flows, u.flow);
  const btn = (cmd, label, id = '', active, hint = '', disabled = false) =>
    `<button class="text-btn" data-cmd="${cmd}" data-id="${e(id)}"${active == null ? '' : ` aria-pressed="${active}"`}${hint ? ` title="${e(hint)}" aria-label="${e(hint)}"` : ''}${disabled ? ' disabled' : ''}>${e(label)}</button>`;
  const field = (label, key, v, choices) =>
    `<label>${label}${choices ? `<select class="field-input" data-field="${key}">${options(choices, v)}</select>` : `<input class="field-input" type="${key === 'color' ? 'color' : 'text'}" data-field="${key}" value="${e(v)}">`}</label>`;
  const pick = () => {
    const l = current();
    return cycle().phases.filter((p) => l?.phases.includes(p.id));
  };
  const name = (id) => by(cycle().phases, id)?.name || '？';
  const choose = (phase = '', flow = '') => Object.assign(u, { phase, flow });
  function position() {
    svg.style.transform = `translate(${u.x}px,${u.y}px) scale(${u.z})`;
  }
  function paint() {
    svg.innerHTML = K.cyclePicture(getState(), u).html;
    position();
    $('#cycle-empty').hidden = !!cycle().phases.length;
  }
  function fit() {
    const [x, y, w, h] = K.cyclePicture(getState(), u).bounds;
    u.z = Math.min(1.2, board.clientWidth / w, board.clientHeight / h) || 1;
    u.x = (board.clientWidth - w * u.z) / 2 - x * u.z;
    u.y = (board.clientHeight - h * u.z) / 2 - y * u.z;
    paint();
  }
  function draw(keepEditor = false) {
    if (area.hidden) return;
    const c = cycle();
    if (!current()) u.loop = c.loops[0]?.id || '';
    if (u.walk) u.walk = current() ? K.walkStep(c, current(), u.walk, 'refresh') : null;
    const l = current(),
      p = phase(),
      f = flow();
    if (!keepEditor)
      tools.innerHTML =
        btn('new', '＋ 环路') +
        btn('add', '＋ 阶段') +
        btn('focus', '聚焦', '', u.focus, '聚焦当前环路', !l) +
        btn('arrange','按环路整理','',null,'按环路整理',!c.phases.length||!!u.walk)+
        btn('fit', '适应画布', '', null, '', !c.phases.length) +
        walkTools();
    $('#loop-list').innerHTML =
      '<h3>环路</h3>' +
      c.loops
        .map(
          (a) =>
            `<button class="loop-row" data-cmd="loop" data-id="${e(a.id)}" aria-pressed="${a === l}"><i style="background:${a.color}"></i>${e(a.name)}<small>${e(a.level)}循环</small></button>`
        )
        .join('') +
      (l
        ? '<h3>阶段</h3>' +
          c.phases
            .map(
              (a) =>
                `<div class="cycle-member">${btn('member', l.phases.includes(a.id) ? '✓' : '＋', a.id, l.phases.includes(a.id), (l.phases.includes(a.id) ? '从当前环路移出' : '加入当前环路') + '「' + a.name + '」')}${btn('select', (a.id === l.start ? '▶ ' : '') + a.name, a.id, a === p)}</div>`
            )
            .join('') +
          (c.phases.length
            ? '<p>＋ 加入当前环路，✓ 移出当前环路。</p>'
            : '<p>添加阶段后，可在这里选择起点。</p>')
        : '') +
      checks();
    if (keepEditor) {
      paint();
      return;
    }
    let body = '';
    if (p) {
      body =
        '<h3>阶段</h3>' +
        field('名称', 'name', p.name) +
        field('形态', 'kind', p.kind, [
          ['normal', '常规阶段'],
          ['choice', '抉择 / 风险'],
          ['exit', '中断 / 失败出口']
        ]) +
        refs(p) +
        (l?.phases.includes(p.id)
          ? btn('start', l.start === p.id ? '当前起点' : '设为起点', '', l.start === p.id)
          : '') +
        btn('delete', '删除阶段');
    } else if (f) {
      body =
        '<h3>流转</h3><p>' +
        e(name(f.from) + ' → ' + name(f.to)) +
        '</p>' +
        field('驱动说明', 'label', f.label) +
        field('反馈极性', 'sign', f.sign, [
          ['→', '→ 流程推进'],
          ['+', '+ 正反馈'],
          ['−', '− 负反馈'],
          ['!', '! 风险打断']
        ]) +
        refs(f) +
        btn(
          'default',
          l?.defaults.includes(f.id) ? '默认分支' : '设为默认分支',
          '',
          l?.defaults.includes(f.id)
        ) +
        btn('delete', '删除流转');
    } else if (l) {
      body =
        '<h3>环路设置</h3>' +
        field('名称', 'name', l.name) +
        field('颜色', 'color', l.color) +
        field('层级', 'level', l.level, ['微', '中', '外']) +
        field('父环路', 'parent', l.parent, [
          ['', '无'],
          ...c.loops.filter((a) => a !== l).map((a) => [a.id, a.name])
        ]) +
        field('起点', 'start', l.start, [['', '未设置'], ...pick().map((a) => [a.id, a.name])]) +
        btn('delete', '删除环路');
    }
    $('#cycle-detail').innerHTML =
      body + pendingFields(p||(!f&&l)) +
      '<h3>画布操作</h3><p>从阶段右侧的圆点拖到下一阶段，双击曲线填写流转说明。</p><p>拖动空白处平移画布，用滚轮缩放。</p>';
    paint();
    afterDraw();
  }
  function pendingFields(owner) {
    if (!owner) return '';
    const state = getState();
    return (state.exchange?.pending || [])
      .map((r, i) => {
        if (r.owner !== owner.id) return '';
        const candidates = r.kind === 'system' ? state.systems : state.cycle.loops.filter((l) => l !== owner);
        return (
          '<label>待关联' +
          (r.kind === 'system' ? '封闭系统' : '父环路') +
          ' · ' +
          e(r.name) +
          '<select class="field-input" data-pending="' +
          i +
          '">' +
          options([['', '选择关联对象'], ...candidates.map((a) => [a.id, a.name])], '') +
          '</select></label>'
        );
      })
      .join('');
  }
  function refs(obj, readOnly = false) {
    const state = getState();
    return (obj.media ? ['media'] : ['systems', 'capsules'])
      .map((k) => {
        if (readOnly && !obj[k].length) return '';
        const rows = k === 'systems' ? state.systems : state.items;
        const available = rows.filter((a) => !obj[k].includes(a.id));
        const type = k === 'systems' ? '封闭系统' : '胶囊';
        const counts = new Map(),
          ordinals = new Map();
        for (const row of rows) {
          const name = row.title || row.name;
          counts.set(name, (counts.get(name) || 0) + 1);
          ordinals.set(row.id, counts.get(name));
        }
        const display = (a) => {
          const name = a.title || a.name;
          return counts.get(name) > 1 ? name + '（' + ordinals.get(a.id) + '）' : name;
        };
        return (
          `<h3>${{ systems: '封闭系统', capsules: '关键胶囊', media: '流转媒介 · 最多两枚' }[k]}</h3>` +
          obj[k]
            .map((id) => {
              const a = by(rows, id);
              return `<div class="cycle-member"><button class="text-btn" data-ref="${k === 'systems' ? 'system' : 'item'}" data-id="${e(id)}">${a ? e(display(a)) + ' ↗' : '引用失效'}</button>${readOnly ? '' : btn('drop-' + k, '×', id, null, '解除引用' + (a ? '「' + display(a) + '」' : ''))}</div>`;
            })
            .join('') +
          (readOnly || (k === 'media' && obj[k].length >= 2) || (!available.length && obj[k].length)
            ? ''
            : !available.length
              ? `<p>先在关系画布${k === 'systems' ? '定义封闭系统' : '新建胶囊'}。</p>`
              : `<select class="field-input" data-add="${k}" aria-label="引用${type}">${options([['', '选择' + type], ...available.map((a) => [a.id, display(a)])], '')}</select>`)
        );
      })
      .join('');
  }
  area.addEventListener('click', (ev) => {
    const ref = ev.target.closest('[data-ref]');
    if (ref) locate(ref.dataset.ref, ref.dataset.id);
  });
  function checks() {
    const issues = K.cycleChecks(getState());
    if (!cycle().loops.length && !issues.length) return '';
    return (
      '<h3>闭环检查 · ' +
      issues.length +
      '</h3>' +
      issues.map((a, i) => btn('issue', a.severity + ' · ' + a.msg, i)).join('')
    );
  }
  function walkTools() {
    if (!u.walk) {
      const l = current();
      const ready = l?.phases.includes(l.start) && by(cycle().phases, l.start);
      return btn('restart', '开始走查', '', null, ready ? '' : '请先设置环路起点', !ready);
    }
    const w = u.walk;
    return (
      btn('back', '← 后退', '', null, '', w.history.length === 1) +
      btn('next', '前进 →', '', null, '', !w.choices.length) +
      btn('restart', '重新开始') +
      btn('end', '结束') +
      (w.complete ? ' 已完成一轮' : w.choices.length ? '' : ' 已到终点')
    );
  }
  function afterDraw() {
    if (!u.walk) return;
    const w = u.walk;
    $('#cycle-detail').innerHTML =
      '<h3>走查 · ' +
      e(phase()?.name || '路径失效') +
      '</h3>' +
      w.choices.map((f) => btn('next', K.branchLabel(w, f, name(f.to)), f.id)).join('') +
      (phase() ? refs(phase(), true) : '');
  }
  function center() {
    const p = phase();
    if (!p) return;
    u.x = board.clientWidth / 2 - (p.x + 90) * u.z;
    u.y = board.clientHeight / 2 - (p.y + 40) * u.z;
  }
  // Returning from a reference should preserve a manually zoomed or fitted view.
  let lastWidth, lastHeight;
  new ResizeObserver(([entry]) => {
    const { width, height } = entry.contentRect;
    if (area.hidden || !width || !height || (width === lastWidth && height === lastHeight)) return;
    lastWidth = width;
    lastHeight = height;
    if (!u.walk) return;
    center();
    position();
  }).observe(board);
  window.addEventListener('keydown', (ev) => {
    if (!K.acceptsKey('cycle', ev)) return;
    if (
      area.hidden ||
      !u.walk ||
      ev.target.matches('input,select,textarea') ||
      document.querySelector('dialog[open]')
    )
      return;
    const cmd = { ArrowRight: 'next', ArrowLeft: 'back', Escape: 'end' }[ev.key];
    if (cmd) {
      ev.preventDefault();
      extra(cmd);
    }
  });
  function removeFlows(ids) {
    const c = cycle();
    c.flows = c.flows.filter((f) => !ids.includes(f.id));
    for (const l of c.loops)
      for (const k of ['flows', 'defaults']) l[k] = l[k].filter((id) => !ids.includes(id));
  }
  function detach(l, id) {
    l.phases = l.phases.filter((x) => x !== id);
    if (l.start === id) l.start = '';
    removeFlows(
      cycle()
        .flows.filter((f) => l.flows.includes(f.id) && [f.from, f.to].includes(id))
        .map((f) => f.id)
    );
  }
  function newLoop() {
    const n = cycle().loops.length,
      l = {
        id: uid(),
        name: '环路 ' + (n + 1),
        level: ['微', '中', '外'][n % 3],
        parent: '',
        start: '',
        color: ['#2563eb', '#0d9488', '#9333ea', '#c2410c'][n % 4],
        phases: [],
        flows: [],
        defaults: []
      };
    cycle().loops.push(l);
    u.loop = l.id;
    choose();
    return l;
  }
  function action(cmd, id, placement) {
    const c = cycle(),
      l = current(),
      p = phase(),
      f = flow();
    if (cmd.startsWith('drop-')) {
      const k = cmd.slice(5),
        obj = p || f;
      return commit(() => (obj[k] = obj[k].filter((x) => x !== id)));
    }
    if (extra(cmd, id)) return;
    if (cmd === 'arrange') {
      commit(() => window.WorkspaceIO.arrange(c, new Set(c.phases.map((p) => p.id))));
      return fit();
    }
    if (cmd === 'fit') return fit();
    if (cmd === 'loop') {
      u.loop = id;
      choose();
      draw();
      return;
    }
    if (cmd === 'select') {
      choose(id);
      center();
      draw();
      return;
    }
    if (cmd === 'focus') {
      u.focus = !u.focus;
      draw();
      return;
    }
    if (
      cmd === 'delete' &&
      !confirm(
        p
          ? `删除阶段「${p.name}」及所有相关流转？涉及 ${c.loops.filter((a) => a.phases.includes(p.id)).length} 条环路。`
          : f
            ? `删除从「${name(f.from)}」到「${name(f.to)}」的流转？`
            : `删除环路「${l.name}」及其流转？阶段将保留。`
      )
    )
      return;
    if (
      cmd === 'member' &&
      l.phases.includes(id) &&
      c.flows.some((a) => l.flows.includes(a.id) && [a.from, a.to].includes(id)) &&
      !confirm('移出阶段会删除当前环路与其相连的流转，继续？')
    )
      return;
    commit(() => {
      if (cmd === 'new') newLoop();
      if (cmd === 'add') {
        const owner = l || newLoop(),
          id = uid();
        let x = placement?.x ?? (60 - u.x) / u.z,
          y = placement?.y ?? (70 - u.y) / u.z;
        while (c.phases.some((a) => Math.abs(a.x - x) < 200 && Math.abs(a.y - y) < 95)) {
          x += 280;
          if (x * u.z + u.x + 190 > board.clientWidth) {
            x = (60 - u.x) / u.z;
            y += 160;
          }
        }
        c.phases.push({
          id,
          x,
          y,
          name: '阶段 ' + (c.phases.length + 1),
          kind: 'normal',
          systems: [],
          capsules: placement ? [placement.cap] : []
        });
        owner.phases.push(id);
        owner.start ||= id;
        choose(id);
        if (y * u.z + u.y + 90 > board.clientHeight) center();
      }
      if (cmd === 'member') {
        if (l.phases.includes(id)) detach(l, id);
        else {
          l.phases.push(id);
          l.start ||= id;
        }
      }
      if (cmd === 'start') l.start = p.id;
      if (cmd === 'default' && l?.flows.includes(f.id))
        l.defaults = [...l.defaults.filter((id) => by(c.flows, id)?.from !== f.from), f.id];
      if (cmd === 'delete') {
        if (p) {
          for (const a of c.loops) detach(a, p.id);
          c.phases = c.phases.filter((a) => a !== p);
        } else if (f) removeFlows([f.id]);
        else if (l) {
          removeFlows([...l.flows]);
          c.loops = c.loops.filter((a) => a !== l);
          for (const a of c.loops) if (a.parent === l.id) a.parent = '';
        }
        choose();
      }
    });
    if (['new', 'add'].includes(cmd)) $('#cycle-detail input')?.select();
  }
  function extra(cmd, id) {
    if (cmd === 'issue') {
      const issue = K.cycleChecks(getState())[id];
      if (issue.kind === 'system') {
        locate('system', issue.id);
        return true;
      }
      u.loop = issue.loop || u.loop;
      u.focus = false;
      u.walk = null;
      choose(issue.kind === 'phase' ? issue.id : '', issue.kind === 'flow' ? issue.id : '');
      center();
      draw();
      return true;
    }
    if (['next', 'back', 'restart', 'end'].includes(cmd)) {
      u.walk = cmd === 'end' || !current() ? null : K.walkStep(cycle(), current(), u.walk, cmd, id);
      if (!u.walk && cmd !== 'end') toast('请先设置有效的环路起点');
      u.focus = !!u.walk;
      choose(u.walk?.at);
      if (u.walk) center();
      draw();
      return true;
    }
    if (u.walk && cmd !== 'fit') {
      u.walk = null;
      u.focus = false;
    }
    return false;
  }
  tools.onclick = area.onclick = (ev) => {
    const b = ev.target.closest('[data-cmd]');
    if (b) action(b.dataset.cmd, b.dataset.id);
  };
  area.onkeydown = (ev) => {
    if (ev.target.type === 'text' && !ev.isComposing && ev.key === 'Enter') ev.target.blur();
  };
  area.onchange = (ev) => {
    const { field: k } = ev.target.dataset,
      v = ev.target.value,
      obj = phase() || flow() || current();
    if (ev.target.hasAttribute('data-pending') && v) {
      const pending = getState().exchange.pending;
      const index = Number(ev.target.dataset.pending),
        r = pending[index];
      if (r.kind === 'parent')
        for (let a = by(cycle().loops, v); a; a = by(cycle().loops, a.parent))
          if (a === obj) return toast('父环路不能形成循环');
      return commit(() => {
        if (r.kind === 'system') obj.systems = [...new Set([...obj.systems, v])];
        else obj.parent = v;
        window.WorkspaceIO.bindReference(getState().exchange, r, v);
        pending.splice(index, 1);
      });
    }
    const add = ev.target.dataset.add;
    if (add && v) return commit(() => obj[add].push(v));
    if (!k) return;
    if (k === 'parent')
      for (let a = by(cycle().loops, v); a; a = by(cycle().loops, a.parent))
        if (a === obj) {
          toast('父环路不能形成循环');
          draw();
          return;
        }
    if (ev.target.type === 'text') {
      const text = k === 'name' ? v.trim() || obj.name : v;
      ev.target.value = text;
      if (text !== obj[k]) commit(() => (obj[k] = text), true);
    } else commit(() => (obj[k] = v));
  };
  function connect(from, to) {
    const l = current();
    if (!l || from === to) return;
    commit(() => {
      for (const id of [from, to]) if (!l.phases.includes(id)) l.phases.push(id);
      const id = uid();
      cycle().flows.push({ id, from, to, label: '', sign: '→', media: [] });
      l.flows.push(id);
      choose('', id);
    });
  }
  board.onpointerdown = (ev) => {
    if (u.walk || ev.target.closest('button,[data-ref],select,input') || ev.button !== 0) return;
    const port = ev.target.closest('[data-port]')?.dataset.port,
      id = ev.target.closest('[data-phase]')?.dataset.phase,
      fid =
        ev.target.closest('[data-flow]')?.dataset.flow || ev.target.closest('[data-label]')?.dataset.label;
    const p = by(cycle().phases, id),
      origin = p || u,
      { x, y } = origin;
    let moved = false;
    board.setPointerCapture(ev.pointerId);
    board.onpointermove = (m) => {
      const dx = m.clientX - ev.clientX,
        dy = m.clientY - ev.clientY;
      if (!moved && Math.hypot(dx, dy) < 4) return;
      moved = true;
      if (port) {
        $('#cycle-draft')?.remove();
        const r = board.getBoundingClientRect();
        svg.insertAdjacentHTML(
          'beforeend',
          `<line id="cycle-draft" stroke="#2563eb" pointer-events="none" stroke-dasharray="5 3" x1="${(ev.clientX - r.left - u.x) / u.z}" y1="${(ev.clientY - r.top - u.y) / u.z}" x2="${(m.clientX - r.left - u.x) / u.z}" y2="${(m.clientY - r.top - u.y) / u.z}"/>`
        );
        return;
      }
      origin.x = x + dx / (p ? u.z : 1);
      origin.y = y + dy / (p ? u.z : 1);
      paint();
    };
    board.onpointercancel = () => {
      board.onpointermove = board.onpointerup = board.onpointercancel = null;
      Object.assign(origin, { x, y });
      paint();
    };
    board.onpointerup = (m) => {
      board.onpointermove = board.onpointerup = board.onpointercancel = null;
      if (port) {
        $('#cycle-draft')?.remove();
        const target = document.elementFromPoint(m.clientX, m.clientY)?.closest('[data-phase]');
        if (target) connect(port, target.dataset.phase);
        return;
      }
      if (fid) {
        u.loop = cycle().loops.find((a) => a.flows.includes(fid))?.id || u.loop;
      }
      choose(id, fid);
      if (moved && p) {
        const end = { x: p.x, y: p.y };
        Object.assign(p, { x, y });
        commit(() => Object.assign(p, end));
      } else draw();
      if (fid && !moved) {
        if (u.last === fid && Date.now() - u.at < 480) {
          const f = flow();
          K.inlineText(m.clientX, m.clientY, f.label, (v) => commit(() => (f.label = v)));
          u.last = null;
        } else {
          u.last = fid;
          u.at = Date.now();
        }
      }
    };
  };
  board.onwheel = (ev) => {
    ev.preventDefault();
    const r = board.getBoundingClientRect(),
      z = Math.max(0.1, Math.min(3, u.z * Math.exp(-ev.deltaY * 0.0015)));
    u.x += (ev.clientX - r.left - u.x) * (1 - z / u.z);
    u.y += (ev.clientY - r.top - u.y) * (1 - z / u.z);
    u.z = z;
    paint();
  };
  return {
    useCapsule(cap, point) {
      if (u.walk || !u.edit) return toast('请回到核心循环编辑视图再使用胶囊');
      const item = getState().items.find(r => r.id === cap),
        c = cycle(),
        loop = current();
      const place = { cap };
      if (point) {
        if (!board.contains(point.hit)) return toast('请把胶囊拖到阶段、流转或环路画布内');
        const b = board.getBoundingClientRect();
        place.x = (point.clientX - b.x - u.x) / u.z - 95;
        place.y = (point.clientY - b.y - u.y) / u.z - 40;
      }
      const phaseId = point ? point.hit.closest('[data-phase]')?.dataset.phase : u.phase;
      const flowId = point ? point.hit.closest('[data-flow]')?.dataset.flow : u.flow;
      const rows = [
        ...c.phases
          .filter(p => loop?.phases.includes(p.id))
          .map(p => ({ p, field: 'capsules', label: '阶段引用 · ' + p.name })),
        ...c.flows
          .filter(f => loop?.flows.includes(f.id))
          .map(p => ({ p, field: 'media', label: '流转媒介 · ' + name(p.from) + ' → ' + name(p.to) }))
      ];
      const choices = [['new', '新增阶段并引用'], ...rows.map(({ label }, i) => [String(i), label])];
      const index = rows.findIndex(r => r.p.id === (r.field === 'media' ? flowId : phaseId));
      K.form(
        '在核心循环中使用「' + item.title + '」',
        K.choice('use', '用途', choices, index < 0 ? 'new' : String(index)),
        ({ use }) => {
          if (c !== cycle() || current() !== loop) return '环路已变化，请重新选择';
          if (use === 'new') {
            action('add', null, place);
            return;
          }
          const { p, field } = rows[Number(use)];
          if (p[field].includes(cap)) return '这里已经引用了这枚胶囊，请选择其他位置';
          commit(() => {
            p[field].push(cap);
            if (field === 'media') choose('', p.id);
            else choose(p.id);
          });
        },
        [['ok', '添加引用']]
      );
    },
    current() {
      if (phase()) return K.paneObject('phases', phase(), phase().capsules, { systems: phase().systems });
      if (flow()) return K.paneObject('flows', flow(), flow().media, { fallback: '流转' });
      return K.paneObject('loops', current());
    },
    ...K.scene(() => u, 'loop phase flow edit focus x y z', 'walk'),
    leave() {
      board.onpointercancel?.();
      $('#cycle-draft')?.remove();
    },
    locate(t) {
      u.loop = t.loop || current()?.id;
      u.focus = false;
      u.edit = true;
      u.walk = null;
      choose(t.kind === 'phases' ? t.id : '', t.kind === 'flows' ? t.id : '');
      if (t.position) Object.assign(u, { x: t.position.x, y: t.position.y, z: t.position.z });
      draw();
      if (!t.position) fit();
    },
    lost: point => (point.phase && !phase()) || (point.flow && !flow()),
    draw,
    reset() {
      u = initial();
    }
  };
};

// Shared by the editor and the standalone presentation.
K.branchLabel = function (w, f, destination) {
  const preferred = w.choices.length > 1 && w.preferred === f.id ? '默认　' : '';
  const sign = f.sign === '→' ? '' : f.sign + ' ';
  return preferred + sign + (f.label ? f.label + ' → ' : '') + destination;
};

K.walkStep = function (c, l, w, cmd, id) {
  const valid = (pid) => l.phases.includes(pid) && c.phases.some((p) => p.id === pid);
  if (!valid(l.start)) return null;
  if (cmd === 'restart' || !w || w.loop !== l.id) w = { loop: l.id, history: [l.start] };
  const route = w.history;
  let at = route.at(-1);
  if (!valid(at)) return null;
  if (
    cmd === 'refresh' &&
    (route[0] !== l.start ||
      route.some(
        (a, i) =>
          !valid(a) ||
          (i && !c.flows.some((f) => l.flows.includes(f.id) && f.from === route[i - 1] && f.to === a))
      ))
  )
    return null;
  const exits = (from) => c.flows.filter((f) => l.flows.includes(f.id) && f.from === from && valid(f.to));
  if (cmd === 'back' && route.length > 1) route.pop();
  if (cmd === 'next') {
    const a = exits(at),
      next = a.find((f) => f.id === id) || a.find((f) => l.defaults.includes(f.id)) || a[0];
    if (next) route.push(next.to);
  }
  at = route.at(-1);
  const choices = exits(at);
  return {
    loop: l.id,
    history: route,
    at,
    choices,
    preferred: choices.find((f) => l.defaults.includes(f.id))?.id || choices[0]?.id,
    complete: route.length > 1 && at === l.start
  };
};
K.cycleChecks = function (state) {
  const { loops, phases, flows } = state.cycle,
    out = [];
  const add = (severity, msg, id, kind = 'phase', loop = '') => out.push({ severity, msg, id, kind, loop });
  const has = (rows, id) => rows.some((a) => a.id === id);
  for (const p of state.exchange?.pending || []) {
    const loop = p.kind === 'parent';
    if (has(loop ? loops : phases, p.owner))
      add('提示', p.name + ' 待关联', p.owner, loop ? 'loop' : 'phase', loop ? p.owner : '');
  }
  for (const s of state.systems)
    if (!phases.some((p) => p.systems.includes(s.id))) add('提示', s.name + ' 未入环', s.id, 'system');
  for (const p of phases)
    if (p.systems.some((id) => !has(state.systems, id)) || p.capsules.some((id) => !has(state.items, id)))
      add('错误', p.name + ' 引用失效', p.id);
  for (const f of flows)
    if (!has(phases, f.from) || !has(phases, f.to) || f.media.some((id) => !has(state.items, id)))
      add(
        '错误',
        (f.label || '流转') + ' 端点或媒介失效',
        f.id,
        'flow',
        loops.find((l) => l.flows.includes(f.id))?.id
      );
  for (const l of loops) {
    const ps = phases.filter((p) => l.phases.includes(p.id)),
      fs = flows.filter((f) => l.flows.includes(f.id) && has(ps, f.from) && has(ps, f.to));
    const report = (sev, msg, p) =>
      add(sev, l.name + ' · ' + (p ? p.name + ' ' : '') + msg, p?.id || l.id, p ? 'phase' : 'loop', l.id);
    if (
      ps.length !== l.phases.length ||
      fs.length !== l.flows.length ||
      (l.parent && !has(loops, l.parent)) ||
      l.defaults.some((id) => !has(fs, id))
    )
      report('错误', '路径或父环路引用失效');
    const reach = (start, reverse = false) => {
      const seen = new Set(start);
      for (const id of seen)
        for (const f of fs) if (id === (reverse ? f.to : f.from)) seen.add(reverse ? f.from : f.to);
      return seen;
    };
    const valid = has(ps, l.start),
      seen = reach([l.start]),
      safe = reach([l.start, ...ps.filter((p) => p.kind === 'exit').map((p) => p.id)], true);
    if (!valid) report('错误', '请设置有效起点');
    else if (!fs.some((f) => seen.has(f.from) && f.to === l.start)) report('警告', '缺少回流路径');
    for (const p of ps) {
      const next = fs.filter((f) => f.from === p.id);
      if (valid && !seen.has(p.id)) report('警告', '从起点不可达', p);
      if (!next.length && p.kind !== 'exit' && fs.some((f) => f.to === p.id)) report('警告', '有进无出', p);
      if (p.kind === 'choice' && next.length === 1) report('提示', '仅一个去向', p);
      if (!safe.has(p.id) && reach(next.map((f) => f.to)).has(p.id))
        report('提示', '局部循环无法返回或退出', p);
    }
  }
  return out;
};

'use strict';
(() => {
  const L = window.LD;
  const { btn, ib, select, field, row, pairs, note, primary, check, form, hook } = L;
  const modes = {
    brush: ['笔刷', 'tool'],
    array: ['直线排列', 'line'],
    matrix: ['矩阵排列', 'grid'],
    along: ['沿路径排列', 'route'],
    scatter: ['区域散布', 'region']
  };
  Object.assign(L.tools, modes);
  L.toolGroups.find((g) => g[0] === '放置').push(...Object.keys(modes));
  const instructions = {
    brush: '拖动画笔',
    array: '拖动起点和终点',
    matrix: '点选左上角',
    along: '点选路径，完成后预览',
    scatter: '选择区域'
  };
  function* build(sc, opt, layer) {
    const result = yield* L.layout(opt);
    const def = L.def(sc.items.get(opt.cap));
    const rows = [];
    for (const [i, { p, angle, scale }] of result.coords.entries()) {
      if (i % 100 === 0) yield { count: i, size: result.coords.length, placing: true };
      const a = {
        id: L.id(),
        kind: 'instance',
        capsuleId: opt.cap,
        layerId: layer.id,
        floorId: sc.floor.id,
        x: p[0],
        y: p[1],
        areaId: opt.region?.id || L.regionAt(sc, p)
      };
      if (angle || opt.face) a.angle = angle;
      if (scale !== 1) {
        a.w = L.round(def.w * scale, 7);
        a.h = L.round(def.h * scale, 7);
      }
      rows.push(a);
    }
    return { rows, short: result.short, size: result.size };
  }
  function install(e) {
    const { ui, actions, changes, host } = e;
    const options = () => ui.arrangement;
    const active = () => Object.hasOwn(modes, ui.tool);
    function setup(mode, previous = options()) {
      const sc = e.sc,
        region = e.picked().find((o) => o.kind === 'area')?.id;
      if (!sc.items.size) {
        host.reveal('left');
        return e.toast('请先新建一枚胶囊');
      }
      const old = previous?.mode === mode ? previous : {};
      const areas = sc.rows.filter((o) => o.kind === 'area' && L.placed(o));
      const paths = sc.rows.filter((o) => L.open(o) && L.placed(o));
      if (mode === 'scatter' && !areas.length) {
        e.toast('先用区域工具划定可散布范围');
        e.render();
        return;
      }
      const quantity = field('count', '数量', old.count || 6, 'number', 'min="1" max="50000" required');
      const spacing = field(
        'gap',
        mode === 'scatter' ? '最小间距' : '间距',
        old.gap ?? 3,
        'number',
        'min="0.0001" required'
      );
      const factors = (k, label, min, max, lim = '') =>
        row(
          field(k + 'Min', label + '下限', old[k + 'Min'] ?? min, 'number', 'required ' + lim),
          field(k + 'Max', label + '上限', old[k + 'Max'] ?? max, 'number', 'required ' + lim)
        );
      let detail = '';
      if (mode === 'array') detail = row(quantity, check('face', '朝向终点', old.face));
      if (mode === 'brush') detail = row(spacing, check('face', '朝向路径', old.face));
      if (mode === 'along')
        detail =
          select(
            'path',
            '路径',
            [
              ['', '在平面上依次点选'],
              ...paths.map((o) => [o.id, sc.name(o) + ' · ' + L.fmt(o.x) + ', ' + L.fmt(o.y)])
            ],
            old.path || ''
          ) + row(quantity, check('face', '朝向路径', old.face));
      if (mode === 'matrix')
        detail =
          row(
            field('cols', '列数', old.cols || 4, 'number', 'min="1" required'),
            field('rows', '行数', old.rows || 2, 'number', 'min="1" required')
          ) +
          row(spacing, field('rowGap', '行间距', old.rowGap || 3, 'number', 'min="0.0001" required')) +
          field('heading', '矩阵方向 °', old.heading || 0, 'number', 'required');
      if (mode === 'scatter')
        detail =
          select('area', '散布区域', pairs(areas), old.area || region || areas[0].id) +
          row(quantity, spacing) +
          row(
            field('density', '每 100 平方' + sc.level.unit + ' 数量', old.density || 0, 'number', 'min="0"'),
            field('seed', '随机种子', old.seed ?? 42)
          ) +
          note('密度为 0 时按数量布置。最小间距按本批实例的中心计算。') +
          factors('rot', '旋转 °', 0, 360) +
          factors('scale', '缩放倍率', 1, 1, 'min="0.01"');
      const f = form(
        modes[mode][0],
        select('cap', '放置胶囊', pairs(sc.s.items), old.cap || ui.cap || sc.s.items[0].id) +
          detail +
          note(instructions[mode] + '。预览后再确认放置。'),
        (v) => {
          const opt = { mode, ...v, face: !!v.face };
          for (const key of [
            'gap',
            'count',
            'cols',
            'rows',
            'rowGap',
            'heading',
            'density',
            'rotMin',
            'rotMax',
            'scaleMin',
            'scaleMax'
          ]) {
            if (key in opt) opt[key] = +opt[key];
          }
          for (const key of ['count', 'cols', 'rows'])
            if (key in opt && !Number.isSafeInteger(opt[key])) return '数量和行列数须为整数';
          if (opt.rotMin > opt.rotMax || opt.scaleMin > opt.scaleMax) return '下限不能大于上限';
          if (opt.cols * opt.rows > 50000) return '请将总数控制在 50,000 以内';
          if (opt.area) opt.region = sc.map.get(opt.area);
          if (opt.path) opt.points = L.vertices(sc.map.get(opt.path));
          e.cancel(true);
          ui.cap = opt.cap;
          ui.tool = mode;
          ui.subtools['放置'] = mode;
          ui.arrangement = opt;
          e.select([], false);
          host.dismiss();
          e.render();
          e.board.focus({ preventScroll: true });
          if (opt.region || opt.points) run(opt);
        },
        mode === 'scatter' ? '预览散布' : '开始布置'
      );
      f.closest('dialog').addEventListener('close', () => {
        if (!active()) e.render();
      });
    }
    function clear() {
      ui.candidate = null;
      ui.arrangement = null;
      ui.running = null;
    }
    async function run(opt) {
      if (!opt) return;
      const sc = e.sc,
        layer = e.layerFor('instance');
      if (!layer) return e.cancel();
      const job = (ui.running = { count: 0, size: opt.count || 0 });
      ui.points = [];
      e.render();
      try {
        const result = await L.chunks(
          build(sc, opt, layer),
          (step) => {
            Object.assign(job, step);
            const m = K.$('#ld-progress');
            if (m) m.textContent = (step.placing ? '准备实例 ' : '计算位置 ') + step.count + ' / ' + step.size;
          },
          () => ui.running === job && e.sc === sc && e.active()
        );
        if (ui.running !== job) return;
        ui.running = null;
        if (!result || e.sc !== sc) {
          e.cancel();
          return;
        }
        ui.candidate = { ...result, owner: sc };
        e.render();
      } catch (err) {
        e.cancel();
        e.toast(err.message);
      }
    }
    function accept() {
      const a = ui.candidate;
      if (!a || !a.rows.length) return;
      if (e.sc !== a.owner) {
        e.cancel();
        return e.toast('布局已改变，请重新预览');
      }
      const rows = a.rows,
        cap = options().cap;
      e.cancel(true);
      e.select(
        rows.map((r) => r.id),
        false
      );
      e.edit(
        (d) => {
          d.objects.push(...rows);
          d.recent = [cap, ...(d.recent || []).filter((v) => v !== cap)].slice(0, 40);
        },
        '已放置 ' + rows.length + ' 个实例，可整批撤销'
      );
    }
    actions.applyLayout = accept;
    actions.params = () => setup(ui.tool);
    hook(e, 'cancelExtra', clear);
    hook(
      e,
      'startTool',
      (key) => {
        if (!Object.hasOwn(modes, key)) return false;
        setup(key);
        return true;
      },
      'first'
    );
    hook(
      e,
      'drawSpecial',
      (d) => {
        if (!active()) return false;
        if (ui.candidate || ui.running) return true;
        if (d.tool === 'along') {
          if (!ui.points.length || L.dist(ui.points.at(-1), d.first) > 1e-5) ui.points.push(d.first);
          e.render();
          return true;
        }
        if (d.tool === 'array' && !d.moved) {
          e.toast('按住并拖到终点');
          return true;
        }
        const points =
          d.tool === 'brush' ? [...d.ps, d.last] : d.tool === 'matrix' ? [d.first] : [d.first, d.last];
        run({ ...options(), points });
        return true;
      },
      'first'
    );
    hook(
      e,
      'finishExtra',
      () => {
        if (!active()) return false;
        if (ui.candidate) accept();
        else if (ui.tool === 'along') {
          if (ui.points.length < 2) e.toast('路径至少需要两个点');
          else run({ ...options(), points: ui.points.slice() });
        }
        return true;
      },
      'first'
    );
    const previous = actions.cap;
    actions.cap = (id) => {
      if (active() && !ui.running && !ui.candidate) {
        ui.cap = options().cap = id;
        host.dismiss();
        e.render();
      } else previous(id);
    };
    changes.cap = actions.cap;
    changes.gap = (v) => {
      options().gap = v;
    };
    hook(e, 'paintExtra', (g, c, opt) => {
      const pending = ui.candidate;
      if (pending && pending.owner === e.sc) {
        g.save();
        g.globalAlpha = 0.72;
        g.strokeStyle = opt.t.blue;
        g.lineWidth = 1.5;
        for (const r of pending.rows) {
          const o = e.sc.data(r),
            [x, y] = c.screen([o.x, o.y]);
          if (x < -100 || x > c.w + 100 || y < -100 || y > c.h + 100) continue;
          if (pending.rows.length < 1800 || o.w * c.z > 14) {
            L.drawOne(g, o, e.sc, c, opt);
            g.beginPath();
            g.arc(x, y, Math.max(9, Math.max(o.w, o.h) * c.z * 0.55), 0, 2 * Math.PI);
            g.stroke();
          } else {
            g.fillStyle = opt.t.blue;
            g.fillRect(x - 2, y - 2, 4, 4);
          }
        }
        g.restore();
      } else if (ui.tool === 'brush' && e.drag()?.ps?.length > 1) {
        g.save();
        g.lineWidth = 2;
        g.strokeStyle = opt.t.blue;
        g.stroke(new Path2D(L.path(e.drag().ps.map(c.screen))));
        g.restore();
      }
    });
    hook(
      e,
      'specialKey',
      (ev, k, mod) => {
        if (!active() || mod || (!ui.running && !ui.candidate)) return false;
        if (k === 'enter') accept();
        if (k === 'escape') e.cancel();
        return true;
      },
      'first'
    );
    hook(
      e,
      'viewOptions',
      () => {
        if (!active()) return;
        const a = ui.candidate,
          close = ib('cancel', 'close', '取消布置');
        if (ui.running) return '<strong id="ld-progress">计算位置…</strong>' + close;
        if (a)
          return (
            (a.rows.length ? primary('applyLayout', '放置 ' + a.rows.length + ' 个', 'check') : '') +
            btn('params', '调整', 'sliders') +
            close +
            note(a.short ? '缺 ' + a.short + ' 个位置，试试减小间距' : '预览 · ' + a.size + ' 个位置')
          );
        return (
          select(
            'tool',
            '放置方式',
            [['place', '单次 / 连续'], ...Object.entries(modes).map(([k, v]) => [k, v[0]])],
            ui.tool,
            '',
            true
          ) +
          select('cap', '胶囊', pairs(e.sc.s.items), ui.cap, '', true) +
          (ui.tool === 'brush'
            ? field('gap', '间距', options().gap, 'number', 'min="0.0001" style="width:64px"')
            : '') +
          (ui.tool === 'along' && ui.points.length
            ? btn('finish', '预览', 'check') + ib('popPoint', 'undo', '退一点')
            : '') +
          ib('params', 'sliders', '参数') +
          close +
          note(instructions[ui.tool])
        );
      },
      'first'
    );
    hook(e, 'afterSync', () => {
      if (ui.candidate && ui.candidate.owner !== e.sc) {
        clear();
        ui.tool = 'select';
      }
    });
  }
  L.modules.push(install);
})();

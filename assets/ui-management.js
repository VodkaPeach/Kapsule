'use strict';
(() => {
  const U = window.UID,
    { esc, $, uid, field, choice, number, form } = K;
  const list = (rows) => rows.map((r) => [r.id, r.name]);
  const note = (v) => '<p class="section-note">' + esc(v) + '</p>';
  const grid = (body) => '<div class="form-grid">' + body + '</div>';
  function management(E) {
    const { s, actions, host, row, main, commit, change, draw, fit, patch } = E;
    const { toast } = host;
    function popup(title, items) {
      const f = form(
        title,
        '<div class="ui-menu">' +
          items
            .filter(Boolean)
            .map(([k, i, label, id]) => U.B(k, i, label, id))
            .join('') +
          '</div>',
        () => {},
        []
      );
      f.querySelector('.ui-menu').onclick = (e) => {
        const el = e.target.closest('[data-ui]');
        if (!el) return;
        f.parentElement.close();
        actions[el.dataset.ui](el.dataset.id, e);
      };
    }
    function manage() {
      const { sheet, scheme, design } = E.c;
      const rec = U.find(U.plans(E.c.state), sheet.recommendedId);
      popup('方案搭配 · ' + sheet.name, [
        ['newSheet', 'plus', '新建空白界面'],
        ['copySheet', 'copy', '复制当前界面'],
        ['versions', 'cases', '方案快照'],
        ['templates', 'layers', '界面模板'],
        ['uiTasks', 'json', 'AI 任务'],
        ['delivery', 'download', '界面交付'],
        ['name', 'layers', '重命名界面', 'sheet'],
        !sheet.sourceId && design.uiPlans.length > 1 && ['deleteSheet', 'trash', '删除当前界面'],
        ['newControl', 'pad', '新建控制方案'],
        ['copyControl', 'copy', '复制控制方案'],
        ['name', 'pad', '重命名控制方案', 'plan'],
        ['recommend', 'star', '推荐搭配「' + scheme.name + '」'],
        rec && rec !== scheme && ['useRecommended', 'link', '切回推荐搭配「' + rec.name + '」', rec.id],
        ['migration', 'report', '查看旧布局与待确认项'],
        ['example', 'wave', '加入沉船示例']
      ]);
    }
    function name(kind) {
      const { sheet, scheme, game } = E.c;
      const target = { sheet, plan: scheme, game }[kind];
      const title = { sheet: '界面方案', plan: '控制方案', game: '游戏场景' }[kind];
      const operation = target
        ? '重命名' + title
        : {
            newSheet: '新建空白界面',
            copySheet: '复制当前界面',
            newControl: '新建控制方案',
            copyControl: '复制控制方案',
            newGame: '新建游戏场景'
          }[kind];
      const original = kind === 'copySheet' ? sheet : kind === 'copyControl' ? scheme : null;
      const text = original ? original.name + ' · 副本' : target?.name || '';
      const f = form(
        operation,
        field('name', '名称', text) +
          (kind === 'newGame'
            ? '<label><input type="checkbox" name="linked" checked> 同时为当前控制方案建立操作场景</label>'
            : '') +
          (kind === 'game' ? note('已关联的操作场景将一同改名。') : ''),
        (data) => {
          const v = data.name.trim();
          if (!v) return '请填写名称';
          commit((c, state) => {
            if (target) {
              if (kind === 'game') U.renameGame(state, target, v);
              else target.name = v;
            } else if (kind === 'newGame') {
              const fresh = { id: uid(), name: v, links: [] };
              c.design.gameScenes.push(fresh);
              if (data.linked) U.link(state, fresh, c.scheme);
              s.game = fresh.id;
              s.scope = 'scene';
            } else if (kind === 'copyControl' || kind === 'newControl') {
              const p =
                kind === 'copyControl' ? { ...structuredClone(scheme), id: uid(), name: v } : K.plan(v);
              state.controls.plans.push(p);
              if (original) U.copyPlan(state, scheme, p);
              else {
                U.attach(state);
                if (c.game) U.link(state, c.game, p);
              }
              s.plan = p.id;
              s.selected = [];
            } else {
              const fresh = { id: uid(), name: v, recommendedId: s.plan, nodes: [] };
              c.design.uiPlans.push(fresh);
              if (original) {
                fresh.nodes = structuredClone(U.nodes(c).filter((n) => n.hud && !n.pageId));
                for (const g of [null, ...c.design.gameScenes]) {
                  const bg = U.background(U.context(state, { sheet: sheet.id, game: g?.id }));
                  if (bg) (fresh.backgrounds ??= {})[g?.id || ''] = structuredClone(bg);
                }
                for (const r of [...c.design.uiLayouts])
                  if (r.uiId === sheet.id && (r.kind === 'hud' || !r.created))
                    c.design.uiLayouts.push({ ...structuredClone(r), id: uid(), uiId: fresh.id });
              }
              s.sheet = fresh.id;
              s.selected = [];
            }
          });
        },
        [['ok', target ? '保存' : '创建']]
      );
      f.elements.name.select();
    }
    function deleteSheet() {
      const { sheet, design } = E.c;
      if (
        sheet.sourceId ||
        design.uiPlans.length < 2 ||
        !confirm('删除「' + sheet.name + '」及其 HUD 和搭配调整？控制方案和输入绑定会保留。')
      )
        return;
      commit((c) => {
        for (const r of c.design.uiLayouts)
          if (r.uiId === sheet.id && r.kind === 'control' && r.created) {
            const p = U.find(U.plans(c.state), r.planId);
            const control = U.find(p?.nodes, r.nodeId);
            if (control) control.hidden = true;
          }
        design.uiPlans = design.uiPlans.filter((it) => it !== sheet);
        design.uiLayouts = design.uiLayouts.filter((r) => r.uiId !== sheet.id);
        s.sheet = '';
        s.selected = [];
      });
    }
    function games() {
      const { game, scheme, scene, design } = E.c;
      popup(game?.name || '游戏场景', [
        ['gameAdd', 'plus', '新建游戏场景'],
        game && ['name', 'screen', '重命名当前场景', 'game'],
        game && !scene && ['link', 'link', '接入「' + scheme.name + '」的操作'],
        game && design.gameScenes.length > 1 && ['merge', 'layers', '将当前场景合入另一场景'],
        game && ['deleteGame', 'trash', '删除当前场景'],
        ['migration', 'report', '检查同名场景和设备覆盖']
      ]);
    }
    function merge() {
      const { game, design, state } = E.c;
      form(
        '合并「' + game.name + '」',
        choice('target', '保留的场景', list(design.gameScenes.filter((g) => g !== game))) +
          note('保留两边的控制绑定和界面布局。遇到同一控制方案的两个操作场景、重叠覆盖或两张底图时会停止。'),
        (data) => {
          const temp = structuredClone(state);
          try {
            U.mergeGames(
              temp,
              U.find(temp.uiDesign.gameScenes, game.id),
              U.find(temp.uiDesign.gameScenes, data.target)
            );
          } catch (e) {
            return e.message;
          }
          commit(() => {
            U.mergeGames(state, game, U.find(design.gameScenes, data.target));
            s.game = data.target;
          });
        },
        [['ok', '合并场景']]
      );
    }
    function deleteGame() {
      const { game, design, state } = E.c;
      const local = design.uiLayouts.filter((r) => r.gameId === game.id);
      const linked = game.links.map(({ planId, sceneId }) => {
        const p = U.find(U.plans(state), planId);
        return p.name + ' · ' + U.sceneBindings(p, sceneId).length + ' 条场景绑定、覆盖或停用记录';
      });
      const details = linked.length
        ? '\n同时移除 ' + linked.length + ' 套控制方案中的对应操作场景。\n' + linked.join('\n')
        : '';
      if (
        !confirm(
          '删除游戏场景「' +
            game.name +
            '」、场景底图和 ' +
            local.length +
            ' 项布局调整？' +
            details +
            '\n保留通用绑定，仍被引用的场景控件将隐藏。可撤销。'
        )
      )
        return;
      commit(() => {
        U.removeGame(state, game);
        s.game = '';
        s.scope = 'base';
        s.selected = [];
      });
    }
    function migration() {
      const { state, design } = E.c;
      const rows = design.uiPlans
        .filter((p) => p.legacy)
        .map((p) => {
          const owner = U.find(U.plans(state), p.sourceId) || p;
          return (
            esc(p.name) +
            ' · ' +
            (owner.nodes || []).filter((n) => n.hud).length +
            ' 个 HUD · ' +
            (owner.nodes || []).filter((n) => !n.hud).length +
            ' 个控件 · ' +
            Object.keys(owner.backgrounds || {}).length +
            ' 张底图'
          );
        });
      const names = new Map();
      for (const g of design.gameScenes) names.set(g.name, (names.get(g.name) || 0) + 1);
      const duplicates = [...names].filter(([, v]) => v > 1).map(([k, v]) => k + ' × ' + v);
      const entries = [...U.plans(state), ...design.uiPlans].flatMap((p) =>
        (p.nodes || []).flatMap((n) =>
          Object.keys(n.overrides || {}).map((k) => p.name + ' · ' + (n.label || n.type) + ' · ' + k)
        )
      );
      form(
        '旧工程接入结果',
        '<h3>配套界面</h3>' +
          (rows.length ? rows.join('<br>') : '尚无旧方案。') +
          '<h3>同名场景</h3>' +
          note(duplicates.length ? duplicates.join('、') + '。请核对后从场景菜单合并。' : '没有重复名称。') +
          '<h3>按宽高生效的布局</h3>' +
          note(entries.join('，') || '没有旧设备覆盖。') +
          note('控制方案屏幕保留原有宽高覆盖。选择独立设备后，可从设备菜单预览并拆分对应尺寸。'),
        () => {},
        [['ok', '完成']]
      );
    }
    function devices() {
      const named = E.c.device;
      popup('设备与安全区', [
        ['deviceNew', 'plus', '另存为独立设备'],
        named && ['deviceEdit', 'sliders', '修改「' + named.name + '」'],
        ['rotate', 'rotate', '切换横竖屏'],
        ['toggle', 'safe', s.safe ? '隐藏安全区' : '显示安全区', 'safe'],
        ['split', 'layers', '查看并拆分旧宽高覆盖'],
        ['migration', 'report', '旧布局记录']
      ]);
    }
    function device(edit = false) {
      const d = edit ? E.c.device : E.d;
      const labels = {
        w: '宽度',
        h: '高度',
        left: '左边距',
        right: '右边距',
        top: '上边距',
        bottom: '下边距',
        round: '圆角'
      };
      const body =
        field('name', '设备名称', edit ? d.name : '自定义设备') +
        grid(
          Object.entries(labels)
            .map(([k, t]) => number(k, t, d[k], k === 'w' || k === 'h' ? 120 : 0, 1))
            .join('') + choice('cut', '开孔', ['无', '刘海', '开孔', '灵动岛'], d.cut)
        );
      const f = form(
        edit ? '修改独立设备' : '保存独立设备',
        body,
        (data) => {
          const next = { name: data.name.trim(), id: edit ? d.id : uid(), cut: data.cut };
          for (const k in labels) next[k] = Number(data[k]);
          if (!next.name) return '请填写设备名称';
          if (next.w <= next.left + next.right || next.h <= next.top + next.bottom) return '边距已超出屏幕';
          if (next.round > Math.min(next.w, next.h) / 2) return '圆角不能超过短边的一半';
          commit((c) => {
            if (edit) Object.assign(d, next);
            else c.design.uiDevices.push(next);
            s.device = next.id;
            if (!edit) s.rotated = false;
          });
          fit();
        },
        [['ok', '保存设备']]
      );
      for (const k in labels) f.elements[k].required = true;
    }
    function split() {
      const { c, d } = E;
      if (!c.device) return device(false);
      const size = U.sizeKey(d),
        old = U.nodes(c).filter((n) => n.overrides?.[size]);
      if (!old.length) return toast('当前尺寸没有旧覆盖');
      const lines = old
        .map((n) => {
          const a = U.project(c, n),
            values = n.overrides[size],
            current = U.layer(c, n, 'device')?.values || {};
          return (
            '<li>' +
            esc(n.label || n.type) +
            ' · ' +
            Object.entries(values)
              .map(([k, v]) => esc(U.fieldNames[k]) + ' ' + U.fmt(a[k]) + ' → ' + U.fmt(current[k] ?? v))
              .join('，') +
            '</li>'
          );
        })
        .join('');
      form(
        '拆分到「' + d.name + '」',
        note(size + ' · 左右安全边距 ' + d.left + ' / ' + d.right) +
          '<ul>' +
          lines +
          '</ul>' +
          note('仅带入尚未单独调整的属性。控制方案屏幕仍沿用按宽高保存的原值。'),
        () => commit((c) => U.split(c)),
        [['ok', '拆分到此设备']]
      );
    }
    function size() {
      const { a } = row();
      const modes = Object.entries(U.sizes);
      const keys = ['minW', 'maxW', 'minH', 'maxH', 'limit'];
      const f = form(
        '尺寸与位置',
        grid(
          choice('widthMode', '宽度', modes, a.widthMode || 'fixed') +
            choice('heightMode', '高度', modes, a.heightMode || 'fixed') +
            keys.map((k) => number(k, U.fieldNames[k], a[k] || 0, 0)).join('')
        ) + note('百分比保留当前尺寸与参考区的比例。拉伸时随参考区增减。上下限填 0 表示不限。'),
        (data) => {
          const values = {};
          for (const k of keys) if (+data[k] !== (a[k] || 0)) values[k] = +data[k];
          if ((+data.maxW && +data.minW > +data.maxW) || (+data.maxH && +data.minH > +data.maxH))
            return '最小值不能超过最大值';
          for (const k of ['widthMode', 'heightMode'])
            if (data[k] !== (a[k] || 'fixed')) {
              values[k] = data[k];
              const key = k === 'widthMode' ? 'w' : 'h';
              values[key] = a[key];
            }
          if (Object.keys(values).length) E.apply([[main(), values]]);
        },
        [['ok', '应用']]
      );
      for (const k of keys) f.elements[k].required = true;
    }
    function history() {
      const n = main(),
        { c } = E;
      const rows = U.properties.flatMap((k) => {
        if (n.hud && ['hitW', 'hitH', 'dx', 'dy'].includes(k)) return [];
        const entries = U.history(c, n, k);
        if (!entries.length) return [];
        const trail = entries.map((o) => U.range[o.scope] + ' ' + U.displayValue(c, k, o.value)).join(' → ');
        const local = s.scope !== 'base' && entries.some((o) => o.scope === s.scope);
        const name = esc(U.fieldNames[k] || k);
        const reset =
          local && (!row().a.locked || k === 'locked')
            ? '<button type="button" class="text-btn" data-reset-field="' +
              esc(k) +
              '" aria-label="恢复' +
              name +
              '继承">恢复继承</button>'
            : '';
        return ['<li><span>' + name + ' · ' + esc(trail) + '</span>' + reset + '</li>'];
      });
      const own = U.values(c, n, s.scope, E.d);
      const choices = [['ok', '完成']];
      const layer = U.layer(c, n, s.scope);
      if (s.scope !== 'base' && own && !row().a.locked) {
        choices.unshift(['restore', '恢复当前范围'], ['preview', '预览提升']);
      }
      const f = form(
        '属性来源 · ' + (row().a.label || n.type),
        note('当前编辑「' + U.range[s.scope] + '」。同一属性后面的值优先，尺寸和位置按当前设备折算。') +
          '<ul class="ui-history">' +
          rows.join('') +
          '</ul>',
        (_, cmd) => {
          if (cmd === 'restore') commit((ctx) => U.clear(ctx, n, s.scope));
          if (cmd === 'preview') {
            const keys = Object.keys(own);
            const before = U.project(c, n, E.d, true);
            const values = Object.fromEntries(
              keys.map((k) => [k, U.history(c, n, k).find((x) => x.scope === s.scope).value])
            );
            const changes = keys
              .map(
                (k) =>
                  '<li>' +
                  esc(U.fieldNames[k] || k) +
                  ' · ' +
                  esc(U.displayValue(c, k, before[k])) +
                  ' → ' +
                  esc(U.displayValue(c, k, values[k])) +
                  '</li>'
              )
              .join('');
            const owner = n.hud ? c.sheet : c.scheme;
            const others = n.hud ? U.plans(c.state) : c.design.uiPlans;
            form(
              '提升到通用布局',
              note(
                '写入「' +
                  owner.name +
                  '」。影响通用布局和 ' +
                  c.design.gameScenes.length +
                  ' 个游戏场景，涉及 ' +
                  others.length +
                  ' 种方案搭配。其他更具体的覆盖仍优先。'
              ) +
                (layer?.created ? note('该图层将出现在其他范围中。') : '') +
                '<ul>' +
                changes +
                '</ul>',
              () => {
                commit((ctx) => {
                  U.edit(ctx, n, values, 'base');
                  if (layer?.created) {
                    delete layer.created;
                    ctx.design.uiLayouts = [...ctx.design.uiLayouts];
                  }
                  U.clear(ctx, n, s.scope);
                  s.scope = 'base';
                });
              },
              [['ok', '提升为通用']]
            );
          }
        },
        choices
      );
      f.querySelector('.ui-history').onclick = (e) => {
        const button = e.target.closest('[data-reset-field]');
        if (!button) return;
        f.parentElement.close();
        commit((ctx) => U.clear(ctx, n, s.scope, button.dataset.resetField));
      };
    }
    function background() {
      const { c } = E,
        current = U.background(c),
        bg = current || U.background(c, true);
      popup('画布背景 · ' + (c.game?.name || '通用'), [
        ['loadBackground', 'photo', bg ? '替换底图' : '导入底图'],
        bg && ['bgEdit', 'sliders', '底图位置与透明度'],
        current && ['bgRemove', 'trash', '移除当前底图'],
        ['image', 'wave', '显示游戏底图'],
        ['image', 'screen', '空白背景', 'blank'],
        ['image', 'grid', '对比背景', 'contrast']
      ]);
    }
    function bgEdit() {
      const bg = U.background(E.c, true);
      const f = form(
        '底图位置与透明度',
        grid(
          number('x', '左偏移', bg.x, -10000) +
            number('y', '上偏移', bg.y, -10000) +
            number('alpha', '不透明度 %', bg.alpha, 0) +
            number('scale', '缩放 %', bg.scale, 1)
        ),
        (data) =>
          commit((c) =>
            U.setBackground(c, { ...bg, x: +data.x, y: +data.y, alpha: +data.alpha, scale: +data.scale })
          )
      );
      f.elements.alpha.max = 100;
      for (const k of ['scale', 'alpha', 'x', 'y']) f.elements[k].required = true;
    }
    function chooseFile(icon) {
      const file = $('#ui-file'),
        ctx = E.c,
        target = icon && main();
      if (icon && !E.canEdit(target, ['icon', 'assetId'])) return;
      file.value = '';
      file.onchange = async () => {
        const pick = file.files[0];
        if (!pick) return;
        try {
          if (!/^image\/(jpeg|png|webp)$/.test(pick.type)) throw Error('请选择 PNG、JPEG 或 WebP 图片');
          const img = new Image();
          img.src = await new Promise((resolve, reject) => {
            const r = new FileReader();
            r.onload = () => resolve(r.result);
            r.onerror = reject;
            r.readAsDataURL(pick);
          });
          await img.decode();
          if (E.area.hidden || E.c !== ctx) return toast('画布已变化，请重新选择图片');
          const id = uid();
          commit((c) => {
            const controls = c.state.controls;
            (controls.media ??= {})[id] = img.src;
            (controls.mediaNames ??= {})[id] ??= pick.name;
            if (target)
              U.edit(
                c,
                target,
                { icon: id, ...(U.project(c, target).assetId ? { assetId: '' } : {}) },
                s.scope
              );
            else {
              U.setBackground(c, {
                x: 0,
                y: 0,
                left: 0,
                right: 0,
                top: 0,
                bottom: 0,
                alpha: 100,
                scale: 100,
                ...U.strip(U.background(c) || {}, ['assetId']),
                id
              });
              s.image = 'game';
            }
          });
        } catch {
          toast('无法读取图片，请使用有效的 PNG、JPG 或 WebP');
        }
      };
      file.click();
    }
    function menu() {
      const n = main(),
        chosen = s.selected.length;
      popup(n?.label || n?.type || '画布操作', [
        n && ['duplicate', 'copy', '复制选中图层'],
        n && ['hide', row().a.hidden ? 'eye' : 'hidden', row().a.hidden ? '显示图层' : '隐藏图层', E.key(n)],
        n && ['lock', row().a.locked ? 'unlock' : 'lock', row().a.locked ? '解锁' : '锁定', E.key(n)],
        n && ['history', 'layers', '查看来源与恢复继承'],
        (chosen > 1 || n?.group) && ['group', 'group', n?.group ? '解除组合' : '组合图层'],
        n && ['order', 'up', '上移一层', '1'],
        n && ['order', 'down', '下移一层', '-1'],
        n && !n.hud && ['mapping', 'pad', '打开操作映射', n.id],
        n && ['remove', 'trash', '删除选中图层'],
        ['manage', 'layers', '管理界面与控制方案'],
        ['devices', 'screen', '设备与安全区'],
        ['background', 'photo', '画面底图']
      ]);
    }
    Object.assign(actions, {
      context() {
        const { sheet, scheme, design, state } = E.c;
        const f = form(
          '场景、方案与设备',
          choice('sheet', '界面方案', list(design.uiPlans), sheet.id) +
            choice('plan', '控制方案', list(U.plans(state)), scheme.id) +
            '<div class="ui-menu">' +
            U.B('games', 'setup', '管理游戏场景') +
            U.B('manage', 'layers', '管理方案') +
            U.B('devices', 'screen', '设备与安全区') +
            U.B('rotate', 'rotate', '横竖切换') +
            U.B('toggle', 'pad', s.hits ? '隐藏触控范围' : '显示触控范围', 'hits') +
            '</div>',
          (data) => {
            Object.assign(s, { sheet: data.sheet, plan: data.plan, selected: [] });
            draw();
          }
        );
        f.querySelector('.ui-menu').onclick = (e) => {
          const b = e.target.closest('[data-ui]');
          if (b) {
            f.parentElement.close();
            actions[b.dataset.ui](b.dataset.id, e);
          }
        };
      },
      manage,
      name,
      menu,
      size,
      history,
      games,
      devices,
      split,
      background,
      bgEdit,
      migration,
      merge,
      deleteGame,
      deleteSheet,
      newSheet: () => name('newSheet'),
      copySheet: () => name('copySheet'),
      newControl: () => name('newControl'),
      copyControl: () => name('copyControl'),
      gameAdd: () => name('newGame'),
      deviceNew: () => device(),
      deviceEdit: () => device(true),
      link: () => commit((c) => U.link(c.state, c.game, c.scheme)),
      recommend: () => {
        commit((c) => {
          c.sheet.recommendedId = s.plan;
        });
        toast('已保存推荐搭配');
      },
      useRecommended: (id) => change('plan', id),
      image: (id) => change('image', id || 'game'),
      bgRemove: () => commit((c) => U.setBackground(c, null)),
      icon: () => chooseFile(true),
      loadBackground: () => chooseFile(false),
      range: () =>
        popup(
          '选择布局编辑范围',
          E.scopes().map(([k, v]) => ['scope', k === s.scope ? 'check' : 'layers', v, k])
        )
    });
  }
  U.management = management;
})();

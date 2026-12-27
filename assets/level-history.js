'use strict';
(() => {
  const L = window.LD,
    { esc } = K;
  const { btn, ib, select, field, row, pairs, note, primary, section, divider, form, bind, dialog, hook } = L;
  const propNames = {
    x: '横坐标',
    y: '纵坐标',
    w: '宽',
    h: '高',
    angle: '朝向',
    name: '名称',
    areaId: '区域',
    floorId: '空间层',
    layerId: '图层',
    attrs: '属性',
    capsuleId: '胶囊',
    node: '拓扑位置',
    from: '起点',
    to: '终点',
    targetId: '目标出入口',
    doorId: '关联门',
    initial: '初始状态',
    enabled: '启用',
    oneWay: '通行方向',
    returnable: '允许返回',
    cost: '成本',
    condition: '通行条件',
    notes: '说明',
    hidden: '显隐',
    locked: '锁定',
    order: '排序',
    states: '显示方案',
    color: '颜色',
    grid: '网格',
    height: '高度'
  };
  const stamp = (o) => (o && L.placed(o) ? '(' + L.fmt(o.x) + ', ' + L.fmt(o.y) + ')' : '待布置');
  function install(e) {
    const { ui, actions } = e;
    function versions(preferred) {
      const level = e.sc.level,
        s = e.sc.s,
        d = s.levelDesign;
      const list = () => d.versions.filter((v) => v.levelId === level.id);
      const root = dialog('关卡快照 · ' + level.name, '', 'ld-wide'),
        body = root.querySelector('.ld-content');
      let active = list().find(v => v.id === preferred) || list()[0],
        floor;
      const render = () => {
        const top = row(
          primary('saveSite', '创建快照', 'add'),
          active ? select('site', '比较版本', pairs(list()), active.id, '', true) : '',
          active ? ib('removeSite', 'remove', '删除这份快照', '', 'danger') : ''
        );
        if (!active) {
          body.innerHTML = top + note('保存本关设计和当时引用的胶囊定义，之后可单独恢复或从中创建新关卡。');
          return;
        }
        const saved = active.saved,
          { rows, changed } = L.differences(s, active),
          live = L.lookup(active);
        const past = saved.floors.find((f) => f.id === floor) || saved.floors[0];
        floor = past.id;
        const now = d.floors.find((f) => f.id === live('floors', floor));
        const previous = {
          ...saved,
          levelMedia: saved.levelMedia.map((m) => ({
            ...m,
            data: e.sc.media.get(live('levelMedia', m.id))?.data
          }))
        };
        const oldScene = L.scene(
          { levelDesign: previous, items: saved.items, groups: saved.groups },
          saved.levels[0].id,
          past.id
        );
        const options = { w: 540, h: 300 };
        const panel = (title, sc) =>
          '<div>' + divider(title) + (sc ? L.boardSVG(sc, options) : note('已删除这个空间层。')) + '</div>';
        const labels = rows
          .map((a) =>
            note(
              [
                a.action,
                a.name,
                a.fields?.map((k) => propNames[k] || k).join('、'),
                a.action.includes('移动') ? stamp(a.before) + ' → ' + stamp(a.after) : ''
              ]
                .filter(Boolean)
                .join(' · ')
            )
          )
          .join('');
        const attrs = (i) => i.attrs.map((a) => a.key + ' ' + a.value).join('、') || '无属性';
        const choices = changed
          .map(({ saved: a, local: b }, i) =>
            section(
              a.title + ' · ' + (b ? '定义已变化' : '胶囊已缺失'),
              note('快照中 · ' + a.title + ' · ' + attrs(a)) +
                (b ? note('本地 · ' + b.title + ' · ' + attrs(b)) : '') +
                (b && window.WorkspaceIO.canonical(a.appearance) !== window.WorkspaceIO.canonical(b.appearance)
                  ? note('默认关卡表现也有变化。')
                  : '') +
                select(
                  'history' + i,
                  '处理方式',
                  [
                    ...(b ? [[b.id, '保留当前定义']] : []),
                    ['@new', '按历史定义另建胶囊'],
                    ...pairs(
                      L.matchCapsules(s, saved, live)
                        .find((r) => r.a.id === a.id)
                        .choices.filter((r) => r !== b)
                    )
                  ],
                  b?.id || '@new'
                ),
              true
            )
          )
          .join('');
        body.innerHTML =
          top +
          note(new Date(active.time).toLocaleString('zh-CN') + ' · ' + (active.notes || '未填写说明')) +
          select('historyFloor', '空间层', pairs(saved.floors), floor) +
          '<div class="ld-compare">' +
          panel('快照 · ' + past.name, oldScene) +
          panel('当前 · ' + (now?.name || past.name), now && L.scene(s, level.id, now.id)) +
          '</div>' +
          section(
            '从快照到当前 · ' + rows.length + ' 项变化',
            labels || note('对象未发生变化。'),
            !!rows.length
          ) +
          (changed.length
            ? divider('共享胶囊 · ' + changed.length + ' 项需核对') + choices
            : note('所有引用的胶囊均沿用当前定义。')) +
          note('恢复只替换这一关，并先自动创建“恢复前”快照。其他关卡的布局与胶囊定义保持不变。') +
          '<div class="ld-bottom-actions">' +
          row(primary('restoreSite', '恢复本关', 'reset'), btn('newSite', '从快照新建关卡', 'copy')) +
          '<span role="alert"></span></div>';
      };
      const install = (fresh, name) => {
        if (fresh || !s.progression.growthEffects.length) return restore(s, fresh, name);
        const live = L.lookup(active);
        const past = new Set(active.saved.objects.filter(o => o.kind === 'area').map(o => live('objects', o.id)));
        const lost = L.inside(s.levelDesign,level.id).objects.filter(o => o.kind === 'area' && !past.has(o.id));
        if (!lost.length) return restore(s, fresh, name);
        const draft = structuredClone(s);
        window.PG.protect(draft, {objects:new Set(lost.map(o=>o.id))}, (apply) => {
          apply();
          restore(draft, fresh, name);
        });
      };
      const restore = (original, fresh, name) => {
        try {
          const changed = L.differences(s, active).changed;
          const answers = Object.fromEntries(
            changed.map(({ saved }, i) => [saved.id, body.querySelector('[name=history' + i + ']').value])
          );
          const { state, value } = L.trial(original, (copy) => L.materialize(copy, active, answers, fresh, name));
          e.edit(
            (d, owner) => Object.assign(owner, state),
            fresh ? '已从快照创建关卡' : '已恢复本关，原版本已存为快照',
            false
          );
          root.close();
          e.go(value);
        } catch (err) {
          body.querySelector('[role=alert]').textContent = err.message;
          return err.message;
        }
      };
      bind(
        body,
        {
          saveSite: () =>
            form(
              '创建关卡快照',
              field('name', '快照名', level.name + ' · ' + (list().length + 1), 'text', 'required') +
                field('notes', '说明', ''),
              (v) => {
                if (!v.name.trim()) return '请填写快照名';
                active = L.capture(s, level.id, v.name.trim(), v.notes);
                floor = '';
                e.edit(() => d.versions.unshift(active), '已保存本关版本', false);
                render();
              },
              '保存快照'
            ),
          removeSite: () => {
            if (!confirm('删除快照「' + active.name + '」？当前关卡保留。')) return;
            e.edit(
              () => {
                d.versions = d.versions.filter((v) => v !== active);
              },
              '已移除快照',
              false
            );
            active = list()[0];
            floor = '';
            render();
          },
          restoreSite: () => {
            if (confirm('先保留当前版本，再将「' + level.name + '」恢复到「' + active.name + '」？'))
              install(false);
          },
          newSite: () =>
            L.request('从快照新建关卡', '新关卡名', active.name + ' 副本', (name) => install(true, name))
        },
        {
          site: (id) => {
            active = list().find((v) => v.id === id);
            floor = '';
            render();
          },
          historyFloor: (id) => {
            floor = id;
            render();
          }
        }
      );
      render();
    }
    L.openVersion = versions;
    actions.versions = versions;
    hook(
      e,
      'idleParts',
      () =>
        row(
          btn('versions', '关卡快照', 'copy'),
          e.sc.d.kits.length ? btn('kitLevel', '从模板新建', 'tiles') : ''
        ),
      'html'
    );
  }
  L.modules.push(install);
})();

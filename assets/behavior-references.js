'use strict';
(() => {
  const B = window.SB,
    { btn, note, select, form, row } = B;
  function install(e) {
    const { ui, actions: A } = e;
    const sourceId = ({ kind, ref }) => JSON.stringify([kind, ref.source, ref.key]);
    function groups() {
      const index = new Map();
      for (const a of B.pending(e.d)) {
        if (a.hint === 'baseRef' && a.k !== 'behaviorPlans') continue;
        const key = sourceId(a);
        if (!index.has(key)) index.set(key, []);
        index.get(key).push(a);
      }
      for (const r of e.d.behaviorOverrides)
        if (r.objectSource && !r.capsuleRef) {
          const a = {
            kind: 'objects',
            field: 'objectId',
            k: 'behaviorOverrides',
            r,
            ref: { source: r.objectSource, key: r.objectId, name: r.objectId }
          };
          index.set(sourceId(a), [a]);
        }
      return [...index.values()];
    }
    function candidates({ k, r, kind, field }) {
      if (kind === 'items') return B.pairs(e.s.items);
      if (kind === 'objects') {
        const ld = e.s.levelDesign,
          used = new Set(e.d.behaviorOverrides.filter((a) => !a.objectSource).map((a) => a.objectId));
        return ld.objects
          .filter((o) => o.kind === 'instance' && o.capsuleId === r.capsuleId && !used.has(o.id))
          .map((o) => [
            o.id,
            (B.find(ld.levels, o.levelId)?.name || '关卡') +
              ' / ' +
              (o.name || e.caps.get(r.capsuleId)?.title) +
              ' · ' +
              o.id
          ]);
      }
      if (field === 'initialId') return B.pairs(e.d.states.filter((n) => n.machineId === r.id));
      const plan = e.owners.plan(k, r);
      return B.pairs(e.d.machines.filter((m) => m.planId === plan));
    }
    function assign(id) {
      const list = e.waiting[id],
        { kind, ref } = list[0];
      if (list[0].hint === 'baseRef')
        return form(
          '父方案待解析',
          note(
            '补入「' + ref.name + '」及其原始依赖，会按来源和标识恢复继承。来源 ' + ref.source + ' · ' + ref.key
          ) + note('也可将本方案转为独立设计。当前生效内容将保留，以后不会跟随父方案。'),
          () => e.edit((d) => B.independent(d, list[0].r.id), '已转为独立方案'),
          '转为独立方案'
        );
      if (['entryId', 'portId'].includes(list[0].field))
        return e.toast('请导入包含「' + ref.name + '」的子行为，按原标识连接。');
      const options = candidates(list[0]);
      if (!options.length)
        return e.toast('找不到可关联的' + window.WorkspaceIO.labels[kind] + '。请先导入或建立对应对象。');
      form(
        '指定外部引用',
        note(ref.name + ' · 来源 ' + ref.source + ' · 标识 ' + ref.key) +
          select(
            'target',
            '本工程中的' + window.WorkspaceIO.labels[kind],
            [['', '选择对应对象'], ...options],
            ''
          ) +
          note('将更新 ' + list.length + ' 处引用。保留本工程中的对象定义。'),
        (v) => {
          if (!v.target) return '请选择对应对象';
          if (
            !e.edit((d) => {
              for (const { k, r, field } of list) {
                const a = B.find(d[k], r.id);
                a[field] = v.target;
                if (kind === 'objects') delete a.objectSource;
              }
            }, '已更新引用')
          )
            return '该对象的关联或默认方案有冲突，请检查后再指定。';
        },
        '确认关联'
      );
    }
    function pending() {
      const list = (e.waiting = groups());
      if (!list.length) return '';
      return B.section(
        '待解析 · ' + list.length,
        list
          .map(([first, ...others], i) =>
            row(
              btn('assignRef', first.ref.name, 'link', i, 'ld-truncate'),
              note(window.WorkspaceIO.labels[first.kind] + ' · ' + (others.length + 1) + ' 处')
            )
          )
          .join('')
      );
    }
    A.assignRef = assign;
    A.showPending = () => {
      ui.bottom = 'refs';
      e.host.dismiss();
      e.render();
    };
    e.pending = pending;
  }
  B.modules.push(install);
})();

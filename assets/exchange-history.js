'use strict';
(() => {
  const X = window.WorkspaceIO;
  X.commitData = (state, ctx) => {
    X.checkDestination(ctx.d, ctx.opt);
    X.check(!ctx.problems.length, ctx.problems[0]);
    if (ctx.opt.uiTask && ctx.denied?.length) X.check(ctx.opt.confirmScope, '请确认仅接收界面任务范围内的修改');
    if (!ctx.changed && ctx.opt.mode !== 'new') return state;
    const result = X.copy(ctx.result),
      time = Date.now(),
      snapshot = X.uid(),
      fresh = ctx.opt.mode === 'new';
    result.meta.updatedAt = new Date(time).toISOString();
    if (fresh) result.meta.title = ctx.d.name || X.names[ctx.d.workspace];
    else {
      const { snapshots = [], ...data } = state;
      let n = 0;
      result.snapshots = [
        {
          id: snapshot,
          time,
          name: '导入前 · ' + X.names[ctx.d.workspace],
          autoImport: true,
          data: X.copy(data)
        },
        ...snapshots.filter((s) => !s.autoImport || ++n < 20)
      ];
    }
    result.exchange.records.unshift({
      time,
      name: ctx.d.name || ctx.d.source || '工作区 JSON',
      workspace: ctx.d.workspace,
      mode: ctx.opt.mode || 'merge',
      layout: ctx.opt.layout || 'keep',
      counts: ctx.counts,
      snapshot: fresh ? '' : snapshot
    });
    return result;
  };
})();

(() => {
  const X = window.WorkspaceIO;
  X.modes = { merge: '合并', replace: '替换', new: '新建工程' };
  X.layouts = { keep: '保留本地位置', file: '采用文件位置', reset: '重新整理' };
  X.capacity = async (state, ctx) => {
    if (!navigator.storage?.estimate) return '';
    const { quota, usage } = await navigator.storage.estimate();
    const { snapshots, ...data } = state;
    const bytes = new Blob([JSON.stringify(data), JSON.stringify(ctx.d)]).size;
    return quota - usage < bytes ? '可用空间可能不足，请先下载工程备份。' : '';
  };
  X.historyView = ({ host, page, dialog, body, options }) => {
    const s = host.state(),
      records = s.exchange?.records || [];
    const lock = host.importLock(options.fromArea, options);
    const held = [...(s.exchange?.levelPending || []), ...(s.exchange?.economyPending || [])];
    const entries = held
      .map(
        (a, i) =>
          '<article class="io-list"><strong>' + X.names[a.file.workspace] + ' · 待解析</strong><p>' +
          K.esc(
            a.file.name + ' · ' + a.missing.map((r) => X.labels[r.kind] + '「' + r.name + '」').join('、')
          ) +
          '</p>' +
          X.ui.button('resolve-' + i, '指定对应对象') +
          '</article>'
      )
      .join('');
    page(
      entries +
        records
          .map((r, i) => {
            const entry = s.snapshots?.find((a) => a.id === r.snapshot);
            return (
              '<article class="io-list"><strong>' +
              K.esc(r.name) +
              ' · ' +
              X.names[r.workspace] +
              '</strong><p>' +
              new Date(r.time).toLocaleString('zh-CN') +
              ' · ' +
              X.modes[r.mode] +
              ' · ' +
              X.layouts[r.layout] +
              '</p><div class="io-row">' +
              K.esc(
                Object.entries(r.counts)
                  .map(([a, n]) => a + ' ' + n)
                  .join(' · ')
              ) +
              (entry
                ? lock ? '解除只读后可恢复快照' : X.ui.button('restore-' + i, '恢复导入前快照…')
                : r.snapshot
                  ? '快照已过期'
                  : '新建工程') +
              '</div></article>'
            );
          })
          .join('') || '<p>此工程还没有导入记录。</p>',
      ''
    );
    body.onclick = (e) => {
      const key = e.target.dataset.io;
      if (key?.startsWith('resolve-')) {
        const a = held[Number(key.slice(8))];
        return X.openData(a.file, { revisit: a.id });
      }
      if (!key?.startsWith('restore-') || host.importLock(options.fromArea, options)) return;
      dialog.close();
      host.restore(records[Number(key.slice(8))].snapshot);
    };
  };
})();

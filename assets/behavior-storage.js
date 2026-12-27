'use strict';
(() => {
  const B = window.SB,
    { heading, section, note, btn, primary, select, check, row, fill } = B;
  const kinds = {
    behaviorVersions: '方案快照',
    behaviorRecords: '推演记录',
    behaviorResults: '实验结果',
    behaviorReviews: '检查处理'
  };
  const count = (a) => new Blob([JSON.stringify(a)]).size;
  const size = (n) =>
    n < 1024 ? n + ' B' : n < 1048576 ? (n / 1024).toFixed(1) + ' KB' : (n / 1048576).toFixed(2) + ' MB';
  function storage(e) {
    const s = e.host.get(),
      design = s.behavior,
      own = B.owners(design);
    const entries = [];
    for (const [k, label] of Object.entries(kinds))
      for (const r of design[k]) {
        const planId = own.plan(k, r),
          name =
            r.name || [B.find(design.machines, r.machineId)?.name, r.rule].filter(Boolean).join(' · ') || label;
        entries.push({ k, planId, name, id: r.id, bytes: count(r), key: String(entries.length) });
      }
    const total = (a) => a.reduce((sum, r) => sum + r.bytes, 0);
    const snapshots = s.snapshots || [];
    const d = B.dialog('历史占用与清理', '', 'sb-wide');
    const body = d.querySelector('.ld-content'),
      pending = new Set();
    let filter = e.plan?.id || '',
      omit = false;
    const visible = () => entries.filter((a) => !filter || a.planId === filter);
    const selected = () => visible().filter((a) => pending.has(a.key));
    const alert = (message) => (body.querySelector('[role=alert]').textContent = message);
    function status() {
      const list = selected();
      const tally = body.querySelector('[data-size]');
      tally.textContent = '已选 ' + list.length + ' 项 · ' + size(total(list));
      for (const b of body.querySelectorAll('[name=historyKind]')) {
        const all = visible().filter((a) => a.k === b.dataset.key);
        b.checked = all.every((a) => pending.has(a.key));
        b.indeterminate = !b.checked && all.some((a) => pending.has(a.key));
      }
      const clean = body.querySelector('[data-sb=prune]');
      clean.disabled = !list.length;
      clean.textContent = '清理所选';
      delete clean.dataset.sure;
      body.querySelector('[data-sb=compact]').disabled = !list.length && !omit;
      alert('');
    }
    function draw() {
      const rows = visible();
      body.innerHTML =
        heading(
          '行为历史共 ' + size(total(entries)),
          select('historyPlan', '查看范围', [['', '全部方案'], ...B.pairs(design.behaviorPlans)], filter)
        ) +
        note('按未压缩的记录内容估算。已选项可从当前工程清理，也可以只在下载的副本里省略。') +
        (rows.length
          ? Object.entries(kinds)
              .map(([k, label]) => {
                const group = rows.filter((a) => a.k === k);
                if (!group.length) return '';
                return section(
                  label + ' · ' + group.length + ' 项 · ' + size(total(group)),
                  check('historyKind', '选择此类全部记录', false, k) +
                    group
                      .map((a) => row(check('entry', a.name, false, a.key), fill, note(size(a.bytes))))
                      .join(''),
                  rows.length <= 20
                );
              })
              .join('')
          : note('所选范围没有历史记录。')) +
        section(
          '精简副本',
          (snapshots.length
            ? check('omit', '副本中同时省略全部 ' + snapshots.length + ' 份整工程快照', omit) +
              note('整工程快照包括其他工作区，也可能包含所选的行为历史。保留快照时，仍可在快照中找到当时的记录。')
            : note('当前工程没有整工程快照。')) +
            note('保留现有设计、场景和用例。个人库与本机任务不会随工程下载。')
        ) +
        '<div role="alert"></div>' +
        row(
          '<strong data-size></strong>',
          fill,
          btn('prune', '清理所选'),
          primary('compact', '下载精简副本', 'download')
        );
      status();
    }
    body.onchange = (ev) => {
      const t = ev.target;
      if (t.name === 'historyPlan') {
        filter = t.value;
        pending.clear();
        draw();
        return;
      }
      if (t.name === 'omit') omit = t.checked;
      if (t.name === 'entry' || t.name === 'historyKind') {
        for (const r of visible()) {
          if ((t.name === 'entry' ? r.key : r.k) !== t.dataset.key) continue;
          if (t.checked) pending.add(r.key);
          else pending.delete(r.key);
        }
        for (const b of body.querySelectorAll('[name=entry]')) b.checked = pending.has(b.dataset.key);
      }
      status();
    };
    body.onclick = (ev) => {
      const b = ev.target.closest('[data-sb]');
      if (!b) return;
      if (e.host.get() !== s) return alert('工程已更改，请关闭后重新打开。');
      const removed = {};
      for (const r of selected()) (removed[r.k] ??= new Set()).add(r.id);
      if (b.dataset.sb === 'compact') {
        try {
          const copy = structuredClone(s);
          B.remove(copy.behavior, removed);
          if (omit) copy.snapshots = [];
          copy.meta.title += ' · 精简副本';
          B.validate(copy);
          K.archive.download(copy.meta.title + '.kapsule', K.archive.pack(copy));
          alert('已请求下载副本。当前工程与快照保持不变。');
        } catch (error) {
          alert(error.message);
        }
      } else if (b.dataset.sb === 'prune') {
        if (!b.dataset.sure) {
          alert('将从当前工程移除所选的 ' + selected().length + ' 项记录。保留整工程快照，可整次撤销。');
          b.dataset.sure = '1';
          b.textContent = '确认清理';
          return;
        }
        if (e.edit((design) => B.remove(design, removed), '行为历史已清理，可撤销')) d.close();
      }
    };
    draw();
  }
  B.modules.push((e) => {
    e.actions.storage = () => storage(e);
  });
})();

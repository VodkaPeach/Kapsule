'use strict';
(() => {
  const { $, esc } = K;
  const types = {
    snapshot: '工程快照',
    version: '局部版本',
    import: '导入记录',
    task: 'AI 任务',
    run: '走查与推演'
  };
  const X = () => window.WorkspaceIO;
  const timestamp = (time) => (Number.isFinite(time) && time > 0 ? time : 0);
  const format = (time) =>
    timestamp(time) ? new Date(time).toLocaleString('zh-CN', { hour12: false }) : '未记录时间';
  const action = (id, title) => `<button data-history="${id}">${title}</button>`;
  const options = (entries) =>
    Object.entries(entries)
      .map(([id, title]) => `<option value="${esc(id)}">${esc(title)}</option>`)
      .join('');
  const rows = (s) => {
    const entries = [];
    const add = (type, area, record, object, owner) =>
      entries.push({
        area,
        type,
        record,
        object,
        owner,
        name: record.name,
        time: record.created ?? record.time
      });
    const l = s.levelDesign,
      b = s.behavior,
      g = s.progression;
    const levels = new Map(l.levels.map((r) => [r.id, r.name]));
    const plans = new Map(b.behaviorPlans.map((r) => [r.id, r.name]));
    const graphs = new Map(g.growthGraphs.map((r) => [r.id, r.name]));
    for (const r of s.snapshots || []) add('snapshot', 'project', r, r.data.meta.title);
    for (const r of s.exchange?.records || []) add('import', r.workspace, r, r.name);
    for (const r of s.uiDesign.versions || []) {
      const id = r.data.uiScope.ids[0];
      add('version', 'ui', r, UID.find(s.uiDesign.uiPlans, id)?.name || UID.find(r.data.uiPlans, id)?.name, id);
    }
    for (const r of l.versions) add('version', 'level', r, levels.get(r.levelId), r.levelId);
    for (const r of b.behaviorVersions) add('version', 'behavior', r, plans.get(r.planId), r.planId);
    for (const r of g.growthVersions) {
      const id = PG.versionGraph(r);
      add('version', 'progression', r, graphs.get(id) || r.file.growthGraphs[0]?.name, id);
    }
    for (const r of l.runs) add('run', 'level', r, levels.get(r.levelId), r.levelId);
    for (const r of b.behaviorRecords) add('run', 'behavior', r, plans.get(r.planId), r.planId);
    for (const r of b.behaviorResults) add('run', 'behavior', r, plans.get(r.planId), r.planId);
    for (const r of g.growthRuns)
      add(
        'run',
        'progression',
        r,
        r.bindings
          .filter((a) => a.kind === 'growthGraphs')
          .map((a) => a.name)
          .join('、')
      );
    return entries;
  };
  function describe(entry, list) {
    const { type, area, record: r } = entry;
    if (type === 'snapshot') {
      return `<p>包含 ${r.data.items.length} 个胶囊，${r.data.levelDesign?.levels.length || 0} 个关卡。新建工程可保留当前设计。恢复会回退所有工作区，系统会先为当前工程保存快照。</p>
        <div class="ia-row">${action('fork', '从快照新建工程…')}${action('restore', '恢复整个工程…')}</div>`;
    }
    if (type === 'import') {
      const summary = Object.entries(r.counts)
        .map(([k, n]) => k + ' ' + n)
        .join(' · ');
      return (
        `<p>${esc([X().modes[r.mode], X().layouts[r.layout], summary].filter(Boolean).join(' · '))}</p>` +
        (!r.snapshot
          ? '<p>导入时新建了工程。</p>'
          : list.some((a) => a.type === 'snapshot' && a.record.id === r.snapshot)
            ? action('related', '查看导入前快照')
            : '<p>导入前快照已过期。</p>')
      );
    }
    if (type === 'version') {
      const label = { level: '关卡', behavior: '行为方案', progression: '成长图', ui: '界面方案' }[area];
      return `<p>${esc(r.notes || r.description || '')}</p>
        <p>只恢复所选${label}。恢复前自动保留当前版本。</p>
        <div class="ia-row">${area === 'behavior' ? action('compare', '比较版本') + action('restore', '恢复方案…') : action('compare', '比较与恢复…')}</div>`;
    }
    if (type === 'task') return `<p>${esc(r.summary)}</p>` + action('task', '查看任务');
    const info =
      area === 'economy'
        ? r.kind === 'task'
          ? `本机试算 · 已完成 ${r.done} / ${r.total}`
          : r.summary
        : area === 'level'
          ? `走查 · ${r.result.frames.length} 帧`
          : area === 'behavior'
            ? r.notes
            : `成长走查 · ${r.log.length} 步`;
    return (
      `<p>${esc(info || '已保存当时的设计与推演过程')}</p>` +
      (r.kind === 'task' && (!r.done || (r.engine === 'comparisons' && r.done !== r.total))
        ? '<p>等待试算结果。</p>'
        : action('run', '查看当时的结果'))
    );
  }
  K.showTimeline = (host) => {
    const { body, panel, getState, project, navigate, run, useSnapshot, toast } = host;
    const s = getState(),
      owner = project(),
      list = rows(s);
    const name = (area) => (area === 'project' ? '整个工程' : X().names[area] || host.name(area));
    const areas = { project: '整个工程', ...X().names };
    body.insertAdjacentHTML(
      'beforeend',
      `<section id="ia-timeline">
      <div class="ia-row">${run('snapshots', '工程快照 · ' + (s.snapshots || []).length)}${run('workspace-history', '工作区导入记录')}</div>
      <div class="ia-filters">
        <select class="field-input" id="ia-time-area" aria-label="按工作区筛选"><option value="">全部工作区</option>${options(areas)}</select>
        <select class="field-input" id="ia-time-type" aria-label="按记录类型筛选"><option value="">全部类型</option>${options(types)}</select>
        <input class="field-input" id="ia-time-object" type="search" placeholder="对象或记录名称" aria-label="对象或记录名称">
        <label>从 <input id="ia-time-from" type="date" aria-label="开始日期"></label>
        <label>至 <input id="ia-time-until" type="date" aria-label="结束日期"></label>
        <button id="ia-time-clear">清除筛选</button>
      </div>
      <p id="ia-local-warning" role="status" hidden></p>
      <div class="ia-record-view"><div id="ia-records"></div><section id="ia-record"></section></div>
    </section>`
    );
    const wrapper = $('#ia-timeline'),
      records = $('#ia-records'),
      pane = $('#ia-record');
    const area = $('#ia-time-area'),
      type = $('#ia-time-type'),
      query = $('#ia-time-object');
    const from = $('#ia-time-from'),
      until = $('#ia-time-until');
    let selected,
      shown,
      limit = 60;
    function detail(entry) {
      selected = entry;
      for (const b of records.querySelectorAll('[data-record]'))
        b.setAttribute('aria-pressed', String(shown[b.dataset.record] === entry));
      pane.innerHTML = entry
        ? `<h3>${esc(name(entry.area))} · ${types[entry.type]}</h3>
        <strong>${esc(entry.name)}</strong>
        <p>${esc(format(entry.time))}${entry.object && entry.object !== entry.name ? ' · ' + esc(entry.object) : ''}</p>
        ${describe(entry, list)}`
        : '';
      pane.hidden = !entry;
    }
    function draw() {
      const term = query.value.trim().toLowerCase();
      const start = from.value ? new Date(from.value + 'T00:00:00').getTime() : 0;
      const end = until.value ? new Date(until.value + 'T23:59:59.999').getTime() : Infinity;
      shown = list
        .filter(
          (r) =>
            (!area.value || area.value === r.area) &&
            (!type.value || type.value === r.type) &&
            `${r.object || ''} ${r.name}`.toLowerCase().includes(term) &&
            ((!from.value && !until.value) || (timestamp(r.time) && r.time >= start && r.time <= end))
        )
        .sort((a, b) => timestamp(b.time) - timestamp(a.time));
      records.innerHTML =
        shown
          .slice(0, limit)
          .map(
            (r, i) => `<button data-record="${i}">
        <span>${esc(r.name)}</span><small>${esc(name(r.area))} · ${types[r.type]} · ${esc(format(r.time))}</small></button>`
          )
          .join('') || `<p>${list.length ? '未找到匹配的记录' : '还没有历史记录'}</p>`;
      if (shown.length > limit) records.insertAdjacentHTML('beforeend', action('more', '显示更多'));
      detail(shown.includes(selected) ? selected : shown[0]);
    }
    const filter = () => {
      limit = 60;
      records.scrollTop = 0;
      draw();
    };
    for (const el of [area, type, query, from, until]) el.oninput = filter;
    $('#ia-time-clear').onclick = () => {
      area.value = type.value = query.value = from.value = until.value = '';
      filter();
    };
    records.onclick = (e) => {
      const b = e.target.closest('[data-record]');
      if (!b) {
        if (e.target.closest('[data-history=more]')) {
          limit += 60;
          draw();
        }
        return;
      }
      detail(shown[b.dataset.record]);
      if (matchMedia('(max-width:600px)').matches) pane.scrollIntoView({ block: 'nearest' });
    };
    pane.onclick = async (e) => {
      const cmd = e.target.closest('[data-history]')?.dataset.history;
      if (!cmd || !selected || project() !== owner) return;
      const { type, owner: id, area, record: r } = selected;
      if (cmd === 'related')
        return detail(list.find((a) => a.type === 'snapshot' && a.record.id === r.snapshot));
      if (type === 'snapshot') {
        const title = cmd === 'fork' ? prompt('新工程名称', r.data.meta.title + ' 副本')?.trim() : '';
        if (cmd === 'fork' ? !title : !confirm('将所有工作区恢复到「' + r.name + '」？会先保存当前工程快照。'))
          return;
        panel.close();
        return useSnapshot(r.id, title);
      }
      if (type === 'task') return K.showTasks(host, r.id);
      const kind = { level: 'levels', behavior: 'behaviorPlans', progression: 'growthGraphs', ui: 'uiPlans' }[area];
      let target;
      if (id)
        for (const t of K.eachTarget(getState(), area))
          if (t.id === id && t.kind === kind) {
            target = t;
            break;
          }
      if (!target && ['behavior', 'level'].includes(area)) return toast('原对象已不存在，请重新打开历史与版本');
      panel.close();
      if (!(target ? navigate(target) : host.switchTo(area, { temporary: true, after: () => {} }))) return;
      try {
        if (type === 'run')
          return await { level: LD, progression: PG, behavior: SB, economy: EC }[area].openRun(
            area === 'economy' ? r : r.id,
            area === 'behavior' && !!r.report
          );
        if (area === 'ui') UID.openVersion(r.id);
        else if (area === 'level') LD.openVersion(r.id);
        else if (area === 'progression') PG.openShelf('growthVersions', r.id);
        else SB.openVersion(r, cmd);
      } catch (error) {
        toast('无法打开这份记录 · ' + error.message);
      }
    };
    draw();
    const extra = async () => {
      const records = await EC.records.list(owner);
      return records
        .filter((r) => r.kind === 'checkpoint' || r.kind === 'task')
        .map((r) => ({ area: 'economy', type: 'run', name: r.name, record: r, time: r.created || r.time }));
    };
    for (const read of [extra, K.taskTimeline].filter(Boolean))
      read(owner)
        .then((more) => {
          if (!wrapper.isConnected || owner !== project() || !more.length) return;
          list.push(...more);
          draw();
        })
        .catch((error) => {
          if (!wrapper.isConnected) return;
          $('#ia-local-warning').hidden = false;
          $('#ia-local-warning').textContent = '部分本机记录不可用 · ' + error.message;
        });
  };
})();

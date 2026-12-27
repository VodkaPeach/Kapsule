'use strict';
(() => {
  const { $, esc, taskJournal: journal } = K;
  const { labels } = journal;
  const active = (r) => ['open', 'review'].includes(r.status);
  const native = () => ({ level: LD, behavior: SB, progression: PG, economy: EC, ui: UID, writing: GW });
  const X = () => window.WorkspaceIO;
  const code = (r) => r.area + '-' + r.id;
  async function collect(owner, source) {
    const [trace, behavior, growth, economy, ui] = await Promise.allSettled([
      journal.list(owner),
      Promise.resolve().then(() => SB.records(owner)),
      PG.shelf('tasks'),
      EC.records.list(owner, 'request'),
      UID.shelf('tasks/' + owner)
    ]);
    const entries = [],
      updates = new Map((trace.value || []).map((r) => [code(r), r]));
    const add = (area, info, raw) => {
      const patch = updates.get(code({ ...info, area }));
      const status =
        info.status === 'cancelled' && patch?.status !== 'rejected'
          ? 'cancelled'
          : info.status === 'applied' && ['open', 'review', undefined].includes(patch?.status)
            ? 'applied'
            : patch?.status || info.status || 'open';
      entries.push({ ...info, area, raw, status, changes: patch?.changes || [], updated: patch?.updated });
    };
    for (const r of trace.value || []) if (r.area === 'level' && r.kind) add('level', r);
    for (const [row, grant] of GW.taskRecords(owner, trace.value || [])) add('writing', row, grant);
    for (const r of behavior.value || [])
      add(
        'behavior',
        { id: r.id, name: r.goal, kind: r.kind, scope: r.scope, time: r.time, status: r.status },
        r
      );
    for (const r of growth.value || [])
      if (r.project ? r.project === owner : r.source === source)
        add(
          'progression',
          { id: r.id, name: r.request || r.name, time: r.time, scope: r.scope, kind: r.kind },
          r
        );
    for (const r of economy.value || [])
      add('economy', { id: r.id, name: r.name, time: r.created || r.time, revision: r.revision });
    for (const item of ui.value || []) {
      const { id, name, goal, created, scope, kind } = item.record;
      add('ui', { id, name: name || goal, time: created, scope, kind }, item);
    }
    const failed = [trace, behavior, growth, economy, ui].some((r) => r.status === 'rejected') ||
      journal.temporary || !!UID.shelfNotice('tasks/' + owner);
    return { entries: entries.sort((a, b) => b.time - a.time), failed };
  }
  const scopeOf = (r) =>
    r.area === 'writing' ? GW.taskTypes[r.kind] || '只读回收'
    : r.area === 'economy'
      ? '数值候选方案'
      : r.scope === 'instance'
        ? '仅此实例'
        : X().scopeNames[r.scope] || (r.kind === 'new' ? '新建方案' : '按原任务授权');
  K.taskTimeline = async (owner) => {
    const { entries } = await collect(owner, X().currentSource());
    return entries.map((r) => ({
      type: 'task',
      area: r.area,
      time: r.time,
      name: r.name,
      object: scopeOf(r),
      record: {
        id: code(r),
        summary: `${scopeOf(r)} · ${labels[r.status]}${r.changes.length ? (r.area === 'writing' ? ' · 已接收 ' : ' · 已采纳 ') + r.changes.length + ' 个对象的改动' : ''}`
      }
    }));
  };
  async function content(owner, r) {
    if (r.area === 'ui') return { text: r.raw.prompt, task: r.raw.record };
    if (r.area === 'progression') return { text: r.raw.text, task: r.raw, analysis: r.kind === 'inspect' };
    if (r.area === 'economy') {
      const meta = await EC.records.meta(r.id);
      if (meta?.project !== owner || meta.revision !== r.revision)
        throw Error('任务已修改，请重新打开任务列表');
      const task = await EC.records.load(r.id),
        material = EC.taskMaterial(task);
      return { task, text: JSON.stringify(material, null, 2), analysis: !material.response };
    }
    const body = await journal.read(owner, r.area, r.id, true);
    if (r.area === 'level' && !body?.guard) throw Error('任务资料不可用，请重新生成');
    return { task: r.raw || body?.guard, text: body?.text, analysis: r.kind === 'analysis' };
  }
  function rules(row, task) {
    const label = (k) => X().labels[k] || k;
    const join = (kinds) => kinds.map(label).join('、');
    const right = (a) =>
      `${label(a.k || a.kind)} · ${a.name || a.id || ''} ${(a.fields || (a.field ? [a.field] : [])).map((k) => PG.taskFields?.[k] || SB.fieldNames?.[k] || k).join('、')}`;
    const span = (heading, rows) =>
      rows.length
        ? `<details><summary>${heading} · ${rows.length}</summary><ul>${rows.map((v) => `<li>${esc(v)}</li>`).join('')}</ul></details>`
        : '';
    if (row.area === 'writing') {
      if (!task) return '<p>本机原任务已丢失，请重新生成。</p>';
      const scope = task.type === 'scan'
        ? span('允许只读回收的路径', task.paths) + span('指定来源', task.sources.map(k => GW.sourceNames[k] || k))
        : span('授权范围', task.rights.map(v => [
            v.title, v.entryId, v.lang, v.variant === 'default' ? '标准版' : v.variant, v.baseId && '依据 ' + v.baseId, v.usageId,
            v.fields.includes('text') ? '候选稿与建议' : '仅审校建议'
          ].filter(Boolean).join(' · ')));
      const note = task.type === 'scan'
        ? '只读回收结果仅作线索，须由人核实来源与覆盖范围。'
        : '接收后仍须人工审核。AI 无权批准稿件、确认使用位置或放行交付。';
      return (task.goal ? '<p>' + esc(task.goal) + '</p>' : '') + '<p>' + note + '</p>' +
        scope + span('只读参考资料', task.referenceNames || []);
    }
    if (row.area === 'ui') {
      const readable = (key) => {
        const [kind, id] = JSON.parse(key);
        return label(kind) + ' · ' + (task.captions?.[key] || id);
      };
      const write = new Set(task.write);
      return '<p>' + esc(task.goal) + '</p><p>' +
        esc(task.categories.map((k) => UID.categories[k]).join('、') || '仅预览') +
        (task.remove ? '，允许删除已选且可改的对象' : '，不允许删除') + '。</p>' +
        span('可修改', task.write.map(readable)) + span('可新增', task.create.map(label)) +
        span('只读依赖', task.read.filter((v) => !write.has(v)).map(readable));
    }
    if (row.area === 'level') {
      const ids = Object.entries(task.editable).flatMap(([k, ids]) => ids.map((id) => label(k) + ' · ' + id));
      const locked = Object.entries(task.all).flatMap(([k, all]) => {
        const editable = new Set(task.editable[k]);
        return all.filter((id) => !editable.has(id)).map((id) => label(k) + ' · ' + id);
      });
      return (
        `<p>可修改　${esc(join(task.permitted) || '仅分析')}${task.remove ? '，可申请删除范围内实例' : ''}</p>
        <p>共享胶囊、其他关卡与范围外对象受保护。</p>` +
        span('可修改的已有对象', ids) +
        span('只读依赖', locked)
      );
    }
    if (row.area === 'economy') {
      const p = task.policy;
      return (
        `<p>${esc(task.origin.brief)}</p><p>未授权的字段只读。采纳前按原任务核对差异和本地试算。</p>` +
        span('可修改', p.write.map(right)) +
        span('受保护', p.protect.map(right)) +
        span('可新增', p.add.map(label)) +
        span('允许删除', p.remove.map(right))
      );
    }
    const isGrowth = row.area === 'progression';
    const protectedRows = isGrowth ? [] : task.protected || [];
    const create = (isGrowth ? task.create : task.additions) || [];
    return (
      `<p>只可修改下列对象的授权字段，其他内容受保护。</p>` +
      span('可修改的对象与字段', task.rights.map(right)) +
      span(
        '可新增',
        create.map((a) => (typeof a === 'string' ? label(a) : right(a)))
      ) +
      span('受保护', protectedRows)
    );
  }
  const button = (action, label) => `<button data-task-action="${action}">${label}</button>`;
  const option = ([id, label]) => `<option value="${esc(id)}">${esc(label)}</option>`;
  async function remove(owner, r) {
    if (r.area === 'ui') await UID.shelf('tasks/' + owner, 'delete', r);
    if (r.area === 'writing') GW.stopGrant(owner, r.id);
    if (r.area === 'behavior') SB.deleteTask(r.id);
    if (r.area === 'progression') await PG.shelf('tasks', 'delete', r.id);
    if (r.area === 'economy') await EC.records.remove(r.id);
    await journal.remove(owner, r.area, r.id);
  }
  K.showTasks = (host, preferred = '', fromArea = '') => {
    const { body, active: current, go, navigate, project, getState, panel, toast } = host;
    const owner = project(),
      source = X().currentSource();
    $('#ia-heading').textContent = 'AI 任务';
    body.querySelectorAll(':scope > :not(.ia-scope)').forEach((el) => el.remove());
    body.insertAdjacentHTML(
      'beforeend',
      `<div id="ia-tasks">
      <div class="ia-row"><select id="ia-task-area" class="field-input" aria-label="发起任务的工作区">${Object.entries(X().names).map(option).join('')}</select>
      ${button('new', '新建任务…')}${button('guide', '生成规范…')}</div>
      <p id="ia-task-help"></p>
      <div class="ia-filters">
        <input id="ia-task-query" type="search" class="field-input" aria-label="查找任务" placeholder="任务目标或工作区">
        <select id="ia-task-status" class="field-input" aria-label="处理状态"><option value="">全部状态</option><option value="pending">未完成</option>${Object.entries(labels).map(option).join('')}</select>
      </div>
      <p role="status" id="ia-task-message"></p>
      <div class="ia-record-view"><div id="ia-task-list">正在读取本机任务…</div><section id="ia-task-detail"></section></div>
    </div>`
    );
    const root = $('#ia-tasks'),
      list = $('#ia-task-list'),
      detail = $('#ia-task-detail'),
      area = $('#ia-task-area');
    const search = $('#ia-task-query'),
      status = $('#ia-task-status'),
      message = $('#ia-task-message');
    let entries = [],
      selected,
      contents,
      serial = 0;
    const alive = () => root.isConnected && panel.open && project() === owner;
    const fail = (e) => {
      if (alive()) message.textContent = '无法处理任务 · ' + e.message;
    };
    const summary = (r) => `${scopeOf(r)} · ${new Date(r.time).toLocaleString('zh-CN', { hour12: false })}`;
    area.value = fromArea || current();
    area.onchange = () => {
      const available = Object.hasOwn(native(), area.value);
      root.querySelector('[data-task-action=new]').hidden = !available;
      $('#ia-task-help').textContent = available
        ? '核对后手动发送。收到结果后，打开本机保存的原任务。'
        : '此工作区提供生成规范。回传的工作区 JSON 可在导入时预览。';
    };
    area.onchange();
    async function select(row) {
      const request = ++serial;
      selected = row;
      contents = undefined;
      for (const b of list.querySelectorAll('button'))
        b.setAttribute('aria-pressed', String(b.dataset.task === code(row || {})));
      detail.hidden = !row;
      if (!row) {
        detail.innerHTML = '';
        return;
      }
      detail.innerHTML = `<h3>${esc(X().names[row.area])} · ${labels[row.status]}</h3>
        <strong>${esc(row.name)}</strong><p>${esc(summary(row))}</p>`;
      const c = await content(owner, row);
      if (serial !== request || !alive()) return;
      contents = c;
      const actions = active(row)
        ? (c.analysis
            ? button('done', '完成分析')
            : button('receive', '导入回传…') + button('reject', '拒绝回传')) + button('cancel', '取消任务')
        : row.area === 'writing' && row.raw
          ? button('receive', '继续核对回传…') + button('stop', '停止接收')
          : '';
      const changes = row.changes.map((change, i) => {
        const what = row.area === 'writing' ? change.action : (change.action || '更新') + ' ' + (X().labels[change.kind] || change.kind);
        const label = `${what} · ${change.name || change.id}`;
        return change.action === '删除'
          ? `<p>${esc(label)}</p>`
          : `<button data-task-locate="${i}">${esc(label)}</button>`;
      });
      detail.insertAdjacentHTML(
        'beforeend',
        `<div class="ia-row">${actions}</div>
        ${rules(row, c.task)}
        ${changes.length ? `<h3>${row.area === 'writing' ? '已接收的内容' : '已采纳的改动'}</h3>${changes.join('')}` : ''}
        ${
          c.text
            ? `<details><summary>查看发出的任务</summary><textarea readonly aria-label="任务原文"></textarea></details>
          <div class="ia-row">${button('copy', '复制任务')}${button('file', '下载任务')}</div>`
            : '<p>旧记录没有保存任务原文。</p>'
        }
        ${button('delete', '删除本机记录…')}`
      );
      if (c.text) detail.querySelector('textarea').value = c.text;
    }
    function draw(id) {
      const q = search.value.trim().toLowerCase();
      const visible = entries.filter(
        (r) =>
          (!status.value || (status.value === 'pending' ? active(r) : r.status === status.value)) &&
          (r.name + ' ' + X().names[r.area] + ' ' + summary(r)).toLowerCase().includes(q)
      );
      list.innerHTML =
        visible
          .map(
            (r) => `<button data-task="${esc(code(r))}"><span>${esc(r.name)}</span>
        <small>${X().names[r.area]} · <span>${labels[r.status]}</span> · ${new Date(r.time).toLocaleDateString('zh-CN')}</small></button>`
          )
          .join('') || `<p>${entries.length ? '未找到匹配的任务' : '还没有 AI 任务'}</p>`;
      select(visible.find((r) => code(r) === id) || visible[0]).catch(fail);
    }
    async function reload(id) {
      const loaded = await collect(owner, source);
      if (!alive()) return;
      entries = loaded.entries;
      message.textContent = loaded.failed ? '部分本机记录不可用。请下载任务文件，检查存储权限和剩余空间。' : '';
      draw(id);
    }
    search.oninput = status.onchange = () => draw();
    root.onclick = async (e) => {
      const b = e.target.closest('button');
      if (!b || !alive()) return;
      try {
        if (b.dataset.task) {
          await select(entries.find((r) => code(r) === b.dataset.task));
          if (matchMedia('(max-width:600px)').matches) detail.scrollIntoView({ block: 'nearest' });
          return;
        }
        const cmd = b.dataset.taskAction,
          w = area.value;
        if (cmd === 'guide') {
          panel.close();
          return X().openTransfer('ai', { area: w });
        }
        if (cmd === 'new') {
          if (go(w, { edit: true })) await native()[w].openTask();
          return;
        }
        const r = selected,
          c = contents;
        if (!r || !c) return;
        if (b.dataset.taskLocate != null) {
          const change = r.changes[Number(b.dataset.taskLocate)];
          if (r.area === 'writing' && change.kind === 'scans') {
            if (!GW.index(getState().writing).scans.has(change.id)) {
              message.textContent = '当前版本中找不到这份回收报告。';
              return;
            }
            if (go('writing', { edit: true })) GW.openDelivery(change.id);
            return;
          }
          if (change.kind === 'uiLayouts') {
            const target = UID.layoutTarget(getState(), change.id);
            if (target) {
              panel.close();
              return navigate(target);
            }
          }
          for (const t of K.eachTarget(getState()))
            if (t.id === change.id && t.kind === change.kind && (r.area !== 'writing' || t.area === r.area)) {
              panel.close();
              return navigate(t);
            }
          message.textContent = r.area === 'writing' ? '当前版本中找不到这份文案。可在历史与版本中查看接收记录。' :
            '该对象已删除或无法单独定位。可在历史与版本中查看采纳记录。';
          return;
        }
        if (cmd === 'file') {
          const json = r.area === 'economy' || r.area === 'writing';
          K.archive.download(
            'AI任务-' + r.id + (json ? '.json' : '.txt'),
            new Blob([c.text], { type: json ? 'application/json' : 'text/plain;charset=utf-8' })
          );
          return;
        }
        if (cmd === 'copy') {
          try {
            await navigator.clipboard.writeText(c.text);
            message.textContent = '任务已复制';
          } catch {
            const field = detail.querySelector('textarea');
            field.closest('details').open = true;
            field.focus();
            field.select();
            message.textContent = '任务原文已选中，请手动复制。';
          }
          return;
        }
        if (cmd === 'delete') {
          if (!confirm('删除「' + r.name + '」的本机任务和授权记录？已采纳的设计保持不变。')) return;
          await remove(owner, r);
          return await reload();
        }
        if (r.area === 'writing' && r.raw && cmd === 'stop') {
          if (!confirm('停止接收「' + r.name + '」的回传？已接收内容和审核记录会保留。')) return;
          GW.stopGrant(owner, r.id);
          return reload(code(r));
        }
        if (r.area === 'writing' && cmd === 'receive') {
          if (!GW.lookupGrant(owner, r.id)) throw Error('本机授权已撤回，请重新发出任务');
          if (go('writing', { edit: true })) GW.receiveTask(r.id);
          return;
        }
        if (!active(r)) return;
        if (cmd === 'receive') {
          await journal.check(owner, r.area, r.id);
          if (!alive() || r !== selected) return;
          if (r.area === 'economy') {
            if (go(r.area, { edit: true })) await EC.openTask(r.id);
            return;
          }
          panel.close();
          const option = { behavior: 'behaviorTask', level: 'guard', progression: 'growthTask', ui: 'uiTask' }[r.area];
          X().openImport({ [option]: c.task });
          return;
        }
        if (!['done', 'cancel', 'reject'].includes(cmd)) return;
        const status = { done: 'done', cancel: 'cancelled', reject: 'rejected' }[cmd];
        if (
          cmd !== 'done' &&
          !confirm((cmd === 'cancel' ? '取消任务' : '拒绝回传') + '并结束「' + r.name + '」？不会修改工程。')
        )
          return;
        if (r.area === 'writing') GW.stopGrant(owner, r.id);
        if (r.area === 'behavior') SB.saveTask(owner, c.task, cmd === 'done' ? 'applied' : 'cancelled');
        await journal.write(owner, r.area, r.id, { status });
        await reload(code(r));
      } catch (error) {
        fail(error);
      }
    };
    reload(preferred).catch(fail);
  };
})();

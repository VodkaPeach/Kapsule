'use strict';
(() => {
  const X = window.WorkspaceIO,
    { esc } = K;
  const { select, box, button, bytes } = X.ui;
  const countText = (counts) =>
    Object.entries(counts)
      .map(([k, v]) => k + ' ' + v)
      .join(' · ');
  function figure(c) {
    const state = c.result,
      w = c.d.workspace;
    const svg = (bounds, html) =>
      '<svg role="img" aria-label="导入后布局" viewBox="' + bounds.join(' ') + '">' + html + '</svg>';
    if (w === 'ui') return window.UID.previewFigure(c,svg);
    if (w === 'behavior') return window.SB.previewFigure(c,svg);
    if (w === 'level') return window.LD.previewFigure(c);
    if (w === 'progression') return window.PG.previewFigure(c);
    if (w === 'economy') return X.economyFigure(c, esc);
    if (w === 'cycle') {
      if (!state.cycle.phases.length) return '';
      const { html, bounds } = K.cyclePicture(state);
      return svg(bounds, html);
    }
    if (w === 'mapping') {
      return state.controls.plans
        .filter((p) => c.included.plans.has(p.id))
        .map((p) => {
          const d = p.screen || { w: 975, h: 450 };
          const image = p.nodes?.length
            ? svg(
                [0, 0, d.w, d.h],
                p.nodes
                  .map(
                    (n) =>
                      '<rect fill="var(--bg-active)" stroke="var(--accent)" x="' +
                      (n.x - n.w / 2) +
                      '" y="' +
                      (n.y - n.h / 2) +
                      '" width="' +
                      n.w +
                      '" height="' +
                      n.h +
                      '" rx="' +
                      n.radius +
                      '"/><text x="' +
                      n.x +
                      '" y="' +
                      n.y +
                      '" text-anchor="middle" fill="currentColor">' +
                      esc(n.label || n.type) +
                      '</text>'
                  )
                  .join('')
              )
            : '';
          return (
            '<strong>' +
            esc(p.name) +
            '</strong>' +
            image +
            '<p>' +
            p.bindings
              .slice(0, 10)
              .map((b) =>
                esc(
                  window.UID.describeInput(null, b.base, null) +
                    ' → ' +
                    b.base.targets.map((id) => state.items.find((i) => i.id === id)?.title).join(' + ')
                )
              )
              .join('　') +
            '</p>'
          );
        })
        .join('');
    }
    const nodes = state.instances;
    if (!nodes.length) return '';
    const xs = nodes.map((n) => n.x),
      ys = nodes.map((n) => n.y);
    const by = new Map(nodes.map((n) => [n.id, n]));
    return svg(
      [
        Math.min(...xs) - 10,
        Math.min(...ys) - 10,
        Math.max(...xs) - Math.min(...xs) + 210,
        Math.max(...ys) - Math.min(...ys) + 82
      ],
      state.edges
        .map((e) => {
          const a = by.get(e.from),
            b = by.get(e.to);
          return (
            '<line x1="' +
            (a.x + 90) +
            '" y1="' +
            (a.y + 28) +
            '" x2="' +
            (b.x + 90) +
            '" y2="' +
            (b.y + 28) +
            '" stroke="var(--ink-muted)" stroke-width="3"/>'
          );
        })
        .join('') +
        nodes
          .map(
            (n) =>
              '<g transform="translate(' +
              n.x +
              ' ' +
              n.y +
              ')"><rect width="180" height="56" rx="14" fill="var(--bg-panel)" stroke="var(--accent)" stroke-width="2"/><text x="90" y="34" text-anchor="middle" font-size="18" fill="currentColor">' +
              esc(state.items.find((i) => i.id === n.capsuleId).title.slice(0, 9)) +
              '</text></g>'
          )
          .join('')
    );
  }
  const show = (v) =>
    esc(
      (
        JSON.stringify(
          v,
          (_, v) => (typeof v === 'string' && v.startsWith('data:image/') ? '图片 · ' + bytes(v) : v),
          2
        ) ?? '未设置'
      ).slice(0, 2400)
    );
  function diff(a, b) {
    const keys = [...new Set([...Object.keys(a || {}), ...Object.keys(b || {})])].filter(
      (k) => X.canonical(a?.[k]) !== X.canonical(b?.[k])
    );
    const picked = (r) => r && Object.fromEntries(keys.map((k) => [k, r[k]]));
    return (
      '<div class="io-grid"><pre>本地\n' +
      show(picked(a)) +
      '</pre><pre>导入后\n' +
      show(picked(b)) +
      '</pre></div>'
    );
  }
  function details(title, html, open = false) {
    return (
      '<details ' +
      (open ? 'open' : '') +
      '><summary>' +
      esc(title) +
      '</summary><div class="io-list">' +
      html +
      '</div></details>'
    );
  }
  function changes(c) {
    return X.kinds
      .map((k) => {
        const list = c.changes.filter((a) => a.k === k);
        if (!list.length) return '';
        return details(
          X.labels[k] + ' · ' + list.length,
          list
            .map((a) =>
              a.action === '复用'
                ? '<p>复用 ' + esc(a.title) + '</p>'
                : details(a.action + ' ' + a.title, diff(a.before, a.after))
            )
            .join('')
        );
      })
      .join('');
  }
  function matching(c) {
    if (!c.choices.length) return '';
    const rows = c.choices.map((a, i) => {
      const options = a.pending
        ? [['', '稍后关联']]
        : [
            ['', '请选择'],
            ['@new', '新建独立对象']
          ];
      return select(
        'match-' + i,
        X.labels[a.k] + ' · ' + X.name(a.r) + (a.reason ? '（' + a.reason + '）' : ''),
        [...options, ...a.candidates.map((b) => [b.id, X.name(b) + ' · ' + b.id.slice(0, 8)])],
        a.selection
      );
    });
    return details(
      '对应对象 · ' + rows.length,
      '<div class="io-grid">' + rows.join('') + '</div>',
      c.choices.some((a) => !a.selection)
    );
  }
  function decisions(c) {
    if (!c.conflicts.length) return '';
    return (
      '<div class="io-row"><strong>' + (c.conflicts.every(f => f.sharedUsers) ? '核对使用方' : '处理冲突') + '</strong>' +
      button('local', '全部保留本地') +
      button('remote', c.conflicts.some((f) => f.override) ? '其余采用外部' : '全部采用外部') +
      '</div>' +
      c.conflicts
        .map(
          (f, i) =>
            '<div class="io-list">' +
            select(
              'conflict-' + i,
              f.sharedUsers ? f.title + ' · ' + f.sharedUsers.length + ' 处使用' : f.label,
              [
                ['', '请选择'],
                ['local', f.options[0]],
                ['remote', f.options[1]],
                ...(f.override ? [['override', f.overrideLabel || '仅覆盖本次关卡实例']] : []),
                ...(f.split ? [['split', '新建副本，只改接本次范围']] : [])
              ],
              f.value
            ) +
            (f.sharedUsers ? details('查看受影响的使用方', f.sharedUsers.map(esc).join('<br>')) :
            '<div class="io-grid"><pre>本地 · ' +
            show(f.before) +
            '</pre><pre>外部 · ' +
            show(f.after) +
            '</pre></div>') + '</div>'
        )
        .join('')
    );
  }
  X.ui.preview = (s, raw, d, edit) => {
    if (d.workspace === 'writing') return window.GW.previewUI(s, d, edit);
    const { at, host, body, dialog, page, notice, error, $ } = s;
    const owner = host.state(),
      rev = host.revision(),
      fresh = host.blank(),
      newSource = X.uid();
    const opt = {
      ...s.options,
      review: d.workspace === 'level',
      uiReview: d.workspace === 'ui',
      behaviorReview: d.workspace === 'behavior',
      growthReview: d.workspace === 'progression',
      mode: 'merge',
      layout: s.options?.growthTask?.rights.some(r => r.fields.some(f => ['x','y'].includes(f))) || s.options?.behaviorTask?.rights.some(r => r.fields.some(k => X.behaviorPosition(r.k,k))) ? 'file' : 'keep',
      styles: 'local',
      matches: {},
      decisions: {},
      created: {},
      attachments: [],
      copyId: X.uid()
    };
    let reviewed = false;
    const temp = host.temporary(),
      modes = Object.entries(X.modes).filter(
        ([v]) =>
          v === 'merge' ||
          (!d.ecScope && !opt.guard && !opt.behaviorTask && !opt.growthTask && !opt.uiTask && d.uiScope?.include!=='only' && ((v === 'new' && d.mode !== 'delta') || (v === 'replace' && X.canReplace(d))))
      );
    const view = {};
    let generation = 0;
    async function render() {
      if ($('.ld-diff-rows')) view.scroll = $('.ld-diff-rows').scrollTop;
      if(opt.uiReview&&$('.ui-import-review'))view.settings=$('details')?.open;
      const serial = ++generation,
        position = body.scrollTop;
      const isNew = opt.mode === 'new';
      opt.source = isNew ? newSource : host.source();
      const target = isNew ? fresh : owner;
      const lock = host.importLock(d.workspace, opt);
      let fields =
        '<strong>' +
        X.names[d.workspace] +
        ' · ' +
        (d.ecScope ? '数值组合选区' : X.scopeNames[d.scope]) +
        ' · ' +
        (d.mode === 'delta' ? '增量' : '完整内容') +
        ' v1 · ' +
        bytes(raw) +
        '</strong><p>' +
        esc(d.name || d.source || '未命名来源') +
        ' → ' +
        esc(isNew ? '新工程' : owner.meta.title) +
        '　' +
        X.kinds
          .filter((k) => d[k].length)
          .map((k) => X.labels[k] + ' ' + d[k].length)
          .join(' · ') +
        '</p>';
      const settings =
        '<div class="io-grid">' +
        select('mode', '导入方式', modes, opt.mode) +
        (d.workspace === 'ui' ? '<p>位置、尺寸和显隐属于玩家画面，随设计内容合并。</p>' :
          ['level', 'economy'].includes(d.workspace)
          ? select(
              'layout',
              d.workspace === 'economy' ? '已有流向图节点' : '已有拓扑与事件节点',
              [
                ['keep', '保留当前排布'],
                ['file', '采用文件排布']
              ],
              opt.layout
            )
          : d.workspace === 'progression'
            ? select('layout', '布局', [['keep','保留本地位置'], ['file','采用文件排布'], ['new','只排列新增项'], ...(!opt.growthTask ? [['reset','整理选中范围']] : [])], opt.layout)
            : select('layout', '布局', Object.entries(X.layouts), opt.layout)) +
        select(
          'styles',
          '复用同名对象时',
          [
            ['local', '保留本地属性和样式'],
            ['incoming', '采用外部属性和样式']
          ],
          opt.styles
        ) +
        '</div>';
      if (opt.uiTask) {
        fields = '<strong>'+esc(opt.uiTask.name)+' → '+esc(owner.meta.title)+'</strong><p>'+esc(opt.uiTask.goal)+'</p>';
        if (opt.uiTask.readOnly) fields += '<p>任务已结束，仅可回看候选。需要继续修改时请新建任务。</p>';
      } else if (opt.behaviorTask) {
        const task=opt.behaviorTask, scope=task.scope==='instance'?'仅此实例':task.kind==='new'?'新建独立方案':X.scopeNames[task.scope]||'按任务授权';
        fields='<strong>'+esc(task.goal)+'</strong><p>'+esc(scope+' · 仅合并任务授权的修改 · '+bytes(raw)+' → '+owner.meta.title)+'</p>';
        if(task.rights.some(r=>r.fields.some(k=>X.behaviorPosition(r.k,k))))
          fields+=select('layout','已有内容的布局',[['keep','保留本地位置'],['file','采用任务授权的位置']],opt.layout);
      } else if (opt.growthTask) {
        const task = opt.growthTask;
        fields = '<strong>' + esc(task.name) + (task.kind === 'xp' ? ' · ' + task.from + '–' + task.to + ' 级' : '') +
          ' → ' + esc(owner.meta.title) + '</strong><p>' + esc(task.request) + '</p>';
      } else fields +=
        d.workspace === 'level' && d.mode === 'delta'
          ? details(
              '合并设置 · ' + (opt.layout === 'file' ? '采用文件排布' : '保留拓扑和事件节点排布'),
              settings
            )
          : settings;
      if (d.workspace === 'level' && d.mode === 'full')
        fields += '<p>平面坐标按设计值合并，缺少位置的对象留待布置。</p>';
      if (!d.ecScope && !opt.guard && !opt.behaviorTask && !opt.growthTask && !opt.uiTask && d.uiScope?.include!=='only' && d.mode === 'full' && opt.mode === 'merge')
        fields += box('copy', '作为独立副本导入', opt.copy);
      if (d.attachments?.length)
        fields +=
          '<div class="io-list"><strong>同时写入关系画布</strong>' +
          d.systems.map((r) => box('attachments', r.name, opt.attachments.includes(r.id), r.id)).join('') +
          '</div>';
      if(d.workspace==='ui'&&!opt.uiTask){
        fields=details('导入设置 · '+X.scopeNames[d.scope]+' · '+(d.mode==='delta'?'增量':'完整内容')+' · '+X.modes[opt.mode],fields,!!view.settings);
      }
      let c, failed;
      try {
        if (opt.behaviorTask && d.workspace !== 'behavior') throw Error('请提交原任务对应的行为文件');
        if (d.placements?.length) {
          page(
            '<strong>正在试排 ' +
              d.placements.reduce((n, a) => n + a.count, 0) +
              ' 个位置</strong><p id="io-work">检查间距与占地…</p><progress id="io-progress"></progress>',
            button('cancelLayout', '取消布置')
          );
          at('cancelLayout').onclick = () => {
            generation++;
            edit();
          };
          const alive = () => serial === generation && body.isConnected && dialog.open && !!$('#io-progress');
          const plan = await window.LD.chunks(
            window.LD.layoutFile(target, raw, opt),
            (a) => {
              if (!alive()) return;
              $('#io-work').textContent = a.step + ' · ' + a.count + ' / ' + a.size;
              $('#io-progress').max = a.size;
              $('#io-progress').value = a.count;
            },
            alive
          );
          if (!plan || !alive()) return;
          c = X.preview(target, plan.file, opt);
          c.placementReport = plan.summaries;
        } else c = X.preview(target, raw, opt);
      } catch (e) {
        failed = e;
      }
      if (c) {
        if (lock) fields += '<p class="io-warning" role="status">' + esc(lock) + '</p>';
        if (!reviewed && !lock) { K.taskJournal.review(opt); reviewed = true; }
        const progress = c.growthReview && window.PG.progressHeader(c);
        fields += '<strong>' + countText(progress?.counts || c.counts) + '</strong>';
        if (d.workspace === 'behavior') fields += window.SB.reviewText(c,target,details);
        if (c.denied?.length)
          fields += details('已排除 ' + c.denied.length + ' 项越界改动', c.denied.map(esc).join('<br>'), true)
            + box('confirmScope', '仅接收任务范围内的改动');
        if (c.uiReview) fields += window.UID.reviewPanel(c,view);
        if (c.taskChecks?.length)
          fields += details('回传后的行为检查 · ' + c.taskChecks.length,
            c.taskChecks.map(a => esc(a.level + ' · ' + a.message)).join('<br>'));
        if (d.levelMedia.length)
          fields +=
            '<p>关卡图片 ' +
            bytes(d.levelMedia.map((r) => r.data || '').join('')) +
            ' · 缺图 ' +
            c.result.levelDesign.levelMedia.filter((m) => !m.data).length +
            '</p>';
        if (d.media.length)
          fields +=
            '<p>内嵌图片 ' +
            bytes([...new Set(d.media.map((a) => a.data).filter(Boolean))].join('')) +
            ' · 缺图 ' +
            (c.result.controls?.plans || [])
              .filter((p) => c.included.plans.has(p.id))
              .flatMap((p) => [...X.mediaIds(p)])
              .filter((id) => c.result.controls.missing?.[id]).length +
            '</p>';
        if (c.warnings.length)
          fields += '<p class="io-warning">' + esc([...new Set(c.warnings)].join('。')) + '</p>';
        if (c.problems.length)
          fields +=
            '<div class="io-row"><span class="io-warning">' +
            esc((progress?.issues || c.problems).slice(0, 4).join('。')) +
            '</span>' +
            (c.conflicts.length ? button('toConflict', progress?.label || '处理冲突') : '') +
            '</div>';
        if (c.external?.held.length)
          fields +=
            '<p class="io-warning">暂存 ' +
            c.external.held.length +
            ' 项，等待关联 ' +
            esc(c.external.missing.map((a) => a.name).join('、')) +
            '。可在「导入记录」中继续处理。</p>';
        if (c.placementReport) fields += window.LD.reviewUI.placementReport(c.placementReport);
        if (c.review) fields += window.LD.reviewUI.panels(s, c, target, view);
        if (c.growthReview) fields += window.PG.reviewPanels(c, target, view);
        if (c.impacts?.length)
          fields +=
            '<div class="io-list">' +
            c.impacts
              .map(
                (a) =>
                  '<p>' +
                  esc(
                    a.title +
                      ' · 当前范围 ' +
                      a.local +
                      ' 个实例，共 ' +
                      a.total +
                      ' 个。共享更新将影响 ' +
                      a.affected +
                      ' 个。' +
                      (a.global.length ? ' 名称、分组、标签、说明和资源标识不能在实例上覆盖。' : '')
                  ) +
                  '</p>'
              )
              .join('') +
            '</div>';
        fields += decisions(c) + matching(c);
        const removed = c.changes.filter((a) => a.action === '删除');
        if (removed.length) {
          fields +=
            details('将删除 ' + removed.length + ' 项', removed.map((a) => esc(a.title)).join('<br>'), true) +
            box('confirmDelete', '确认删除以上内容');
          if (removed.some((a) => a.k === 'items'))
            fields += box('confirmItems', '确认从胶囊库彻底删除，并解除所有工作区的引用');
        }
        if (temp)
          fields +=
            '<div class="io-row">' +
            button('backup', '先下载完整备份') +
            box('temporary', '临时会话关闭后会丢失修改，仍要继续') +
            '</div>';
        const pictures = c.growthReview || c.uiReview?.rows.length ? '' : c.review?.rows.length ? window.LD.previewExtra?.(c) || '' : figure(c);
        fields += '<p id="io-space" class="io-warning"></p>' + pictures + details('逐项查看变更', changes(c));
        if (!c.changed && !c.problems.length && !isNew)
          fields += opt.reject?.length || c.growthReview?.rows.length ? '<strong>没有可应用的变更</strong>' : '<strong>内容已是最新</strong>';
      }
      page(
        fields,
        button('edit', '返回修改') +
          (c && (c.changed || c.problems.length || isNew)
            ? button('apply', isNew ? '新建并导入' : opt.mode === 'replace' ? '确认替换' : '确认导入', true)
            : button('done', failed ? '取消' : '完成', !failed))
      );
      dialog.classList.toggle('ld-wide-review', !!c?.review?.rows.length);
      dialog.classList.toggle('pg-wide-review', !!c?.growthReview?.rows.length);
      body.scrollTop = position;
      if (at('toConflict'))
        at('toConflict').onclick = () => {
          const index = c.conflicts.findIndex(f => !f.value && !f.sharedUsers);
          const el = $('[name="conflict-' + index + '"]') || $('[name^=conflict-]');
          if (el) {
            el.scrollIntoView({ block: 'center' });
            el.focus({ preventScroll: true });
          }
        };
      const reviewScroll = $('.ld-diff-rows');
      if (reviewScroll && view.scroll) reviewScroll.scrollTop = view.scroll;
      const reviewAction = c?.uiReview ? window.UID.bindReview(s,c,target,opt,view,render) : c?.growthReview ? window.PG.bindReview(s, c, target, opt, view, render) : c?.review && window.LD.reviewUI.reviewActions(s, c, opt, view, render);
      const behaviorAction = c && d.workspace === 'behavior' && window.SB.bindBehaviorReview(s,c,opt,render,()=>serial===generation&&dialog.open);
      at('edit').onclick = () => {
        generation++;
        edit();
      };
      if (at('done')) at('done').onclick = () => dialog.close();
      let reading = false;
      function ready() {
        if (!at('apply')) return;
        at('apply').disabled =
          !!lock || reading || !!opt.uiTask?.readOnly || !!c.problems.length || !!$('[name^=confirm]:not(:checked),[name=temporary]:not(:checked)');
      }
      body.onchange = (e) => {
        const el = e.target,
          key = el.name;
        if (behaviorAction && behaviorAction(el)) return;
        if(opt.behaviorReview)delete opt.behaviorDestination;
        if (reviewAction && reviewAction(el)) return;
        if (opt.uiTask && key==='confirmScope') opt.confirmScope=el.checked;
        if (key.startsWith('confirm') || key === 'temporary') return ready();
        if (key.startsWith('match-')) {
          opt.matches[c.choices[+key.slice(6)].t] = el.value;
          opt.reject = [];
        } else if (key.startsWith('conflict-')) {
          const conflict = c.conflicts[+key.slice(9)];
          if (el.value === 'split') {
            opt.matches[conflict.split] = '@new';
            opt.decisions = {};
          } else opt.decisions[conflict.t] = el.value;
        } else if (key === 'attachments')
          opt.attachments = Array.from(body.querySelectorAll('[name=attachments]:checked'), (a) => a.value);
        else opt[key] = el.type === 'checkbox' ? el.checked : el.value;
        if (key === 'mode') {
          opt.matches = {};
          opt.copy = false;
          opt.uiChoices = {}; delete view.scene;
          opt.growthAllow = opt.growthReject = [];
          opt.reject = [];
          view.focus = null;
          view.floor = null;
        }
        if (!key.startsWith('conflict-')) opt.decisions = {};
        render();
      };
      if (failed) {
        if(opt.uiReview&&opt.uiChoices&&Object.keys(opt.uiChoices).length){
          body.insertAdjacentHTML('beforeend','<p>所选内容缺少依赖，请一起接收引用的对象。</p>'+button('restoreUI','恢复默认选择'));
          at('restoreUI').onclick=()=>{delete opt.uiChoices;render()};
        }
        error(failed);
        return;
      }
      if (temp) at('backup').onclick = host.backup;
      if (!temp)
        X.capacity(owner, c)
          .then((msg) => {
            if (serial === generation && $('#io-space')) $('#io-space').textContent = msg;
          })
          .catch(() => {});
      for (const key of ['local', 'remote'])
        if (at(key))
          at(key).onclick = () => {
            for (const f of c.conflicts) if (key === 'local' || !f.override) opt.decisions[f.t] = key;
            render();
          };
      if (!at('apply')) return;
      const images = [...d.media, ...d.levelMedia].filter((r) => r.data);
      if (images.length) {
        reading = true;
        window.KapsuleProjects.validateMedia([{ controls: { media: images.map((r) => r.data) } }])
          .then(() => {
            if (serial !== generation || !at('apply')) return;
            reading = false;
            ready();
          })
          .catch((e) => {
            if (serial === generation && at('apply')) error(e);
          });
      }
      ready();
      at('apply').onclick = async () => {
        dialog.inert = true;
        try {
          if (opt.growthTask) await window.PG.lookupTask(opt.growthTask.id, host.source());
          await host.apply(c, owner, rev);
          dialog.close();
        } catch (e) {
          error(e);
        } finally {
          dialog.inert = false;
        }
      };
    }
    render();
  };
})();

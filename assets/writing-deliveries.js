'use strict';
(() => {
  const G = window.GW;
  const {
    btn,
    esc,
    box,
    badge,
    dialog,
    grid,
    input,
    area,
    select,
    actions,
    values,
    title,
    stamp,
    when,
    store,
    tabs,
    options,
    empty
  } = G.ui;
  const { plan, human, info, place, stored, scanFile, manual, planForm, editDestination, scanTask } =
    G.verifyTools;
  const panels = { findings: '工程发现', coverage: '来源核验', export: '交付检查', history: '记录' };
  const choices = {
    create: '登记为新文案',
    link: '关联已有文案',
    candidate: '接收为候选稿',
    correct: '要求恢复正式稿',
    verify: '补充核验依据',
    internal: '确认为内部文字',
    removed: '已核实位置移除'
  };
  const proofTitle = { source: '来源核验', usage: '位置核验', device: '实机核验', receipt: '接入回执' };
  const pick = (c, id) => c.analysis.rows[+id];
  function compare(v) {
    const h = v.hit;
    return `<div class="gw-change-pair"><section><h4>游戏工程 · ${esc(h.lang)} · ${esc(h.variant === 'default' ? '标准版' : h.variant)}</h4>
      <div class="gw-prose">${esc(h.text || h.entryId || '动态内容')}</div></section>
      <section><h4>当前正式稿 ${stamp(v.revision)}</h4><div class="gw-prose">${esc(v.revision?.text || '尚无对应正式稿')}</div></section></div>`;
  }
  function handle(c, rows) {
    const batch = rows.length > 1,
      first = rows[0],
      before = c.w;
    const can = {
      create: rows.every((v) => !v.usage || v.usage.archived),
      link: !batch,
      candidate: rows.every((v) => v.usage && !v.usage.archived && v.hit.text.trim() && v.status !== 'match'),
      correct: rows.every((v) => v.revision && !v.ok),
      internal: rows.every((v) => ['unknown', 'internal'].includes(v.hit.kind)),
      removed: rows.every((v) => v.status === 'missing'),
      verify: rows.every(
        (v) => ['stale', 'dynamic', 'unresolved', 'unknown'].includes(v.status) && v.revision
      )
    };
    const allowed = Object.entries(choices).filter(([k]) => can[k]);
    G.check(allowed.length, '所选发现没有可共同执行的操作，请分别处理');
    const suggested = G.suggest(c.p, first.hit);
    const entries = c.w.entries
      .filter((e) => !e.archived)
      .map((e) => [e.id, title(e, c.idx) + (suggested.includes(e.id) ? ' · 可能匹配' : '')]);
    const preferred = {
      older: 'correct',
      different: 'candidate',
      stale: 'verify',
      unresolved: 'verify',
      unknown: 'internal',
      missing: 'removed',
      dynamic: 'verify'
    };
    const def = preferred[first.status];
    const position = first.name !== first.hit.path ? first.name : first.hit.object || first.hit.field;
    dialog({
      title: batch ? '批量核对 ' + rows.length + ' 处' : '处理工程发现',
      wide: true,
      explicit: true,
      content:
        grid(
          select('action', '处理方式', allowed, def),
          human(c),
          batch ? '' : input('name', '登记位置或新文案名称', position),
          batch
            ? ''
            : select(
                'entryId',
                '对应条目',
                [['', '请选择文案'], ...entries],
                first.entryId || suggested[0] || ''
              ),
          batch
            ? ''
            : select(
                'usageId',
                '使用位置',
                [['', '登记新位置'], ...c.w.usages.filter((u) => !u.archived).map((u) => [u.id, u.name])],
                first.usageId
              ),
          area('note', '依据与处理说明', '', 'rows="2"'),
          box('rule', '对同一范围、字段、用途和文字的重复发现沿用排除依据')
        ) +
        `<p>登记或接收的正文都要送审。关联已有条目时，请核对实际用途，文字相同也可以分别登记。</p>` +
        rows
          .map(
            (v) => `<article class="gw-history">${badge(v.reason)} ${esc(place(v.hit))}${compare(v)}
       <p>${esc(v.hit.evidence)}</p></article>`
          )
          .join(''),
      submit: '确认处理',
      setup(form) {
        const f = form.elements;
        function sync() {
          const k = f.action.value;
          if (!batch) {
            f.entryId.closest('label').hidden = k !== 'link';
            f.usageId.closest('label').hidden = k !== 'link';
            f.name.closest('label').hidden = !['create', 'link'].includes(k);
            for (const o of f.usageId.options)
              o.hidden = !!o.value && c.idx.usages.get(o.value)?.entryId !== f.entryId.value;
            if (f.usageId.selectedOptions[0]?.hidden) f.usageId.value = '';
          }
          f.note.required = ['internal', 'removed', 'verify'].includes(k);
          f.rule.closest('label').hidden = k !== 'internal';
        }
        form.onchange = sync;
        sync();
      },
      save(data) {
        G.check(before === c.w, '工程已变化，请重新核对');
        const opts = { by: data.by, note: data.note, rule: !!data.rule };
        if (data.action === 'link') Object.assign(opts, { entryId: data.entryId, usageId: data.usageId });
        if (!batch) opts.name = data.name;
        c.change(
          (t) => {
            for (const row of rows) G.resolveFinding(t, row, data.action, opts);
          },
          '',
          false
        );
        c.scanChosen.clear();
        store('by', data.by);
        c.draw();
      }
    });
  }
  function proof(c, type, key) {
    const o = plan(c),
      current = c.w;
    dialog({
      title: proofTitle[type],
      explicit: true,
      content:
        `<p>${esc(info(o))}　${esc(o.lang)}</p>` +
        grid(
          human(c),
          select(
            'passed',
            '核验结果',
            [
              ['pass', '已核对，符合要求'],
              ['fail', '未通过，待修正']
            ],
            'fail'
          ),
          type === 'source' ? select('source', '来源', Object.entries(G.sourceNames), key) : '',
          type === 'usage' || type === 'device'
            ? select(
                'usageId',
                '使用位置',
                c.analysis.positions.map((v) => [v.usageId, v.name + ' ' + stamp(v.revision)]),
                key
              )
            : '',
          type === 'receipt'
            ? select(
                'deliveryId',
                '交付记录',
                c.w.deliveries.map((d) => [d.id, G.modes[d.kind] + ' · ' + when(d.at)]),
                key
              )
            : '',
          type === 'device'
            ? input('condition', '实机操作条件', '', 'required placeholder="例如手柄改绑后打开舱门"')
            : '',
          area(
            'note',
            '核对过程、结果与资料位置',
            '',
            'required rows="5" placeholder="可附接入版本、截图路径、录音位置或测试报告编号"'
          )
        ),
      submit: '记录核验结果',
      save(data) {
        G.check(current === c.w, '工程已变化，请重新核验');
        c.change(
          (t) => G.checkProof(t, o, { ...data, type, passed: data.passed === 'pass' }),
          '已记录核验结果'
        );
        store('by', data.by);
      }
    });
  }
  function pack(c, kind) {
    const o = plan(c),
      current = c.w,
      a = c.analysis,
      base = c.w.deliveries.filter((d) => d.kind === 'release').reverse();
    const purpose = {
      test: '仅供开发测试。含未批准候选稿，严禁用于正式游戏。',
      correction: '仅含需要修正的正式稿与位置。导出后须复查工程。',
      release: '只含本范围的正式正文和必要依赖。请核对工程版本。',
      report: '含检查结果和内部核验依据，请与运行时正文分开保存。'
    };
    dialog({
      title: '导出' + G.modes[kind],
      explicit: true,
      content:
        `<p>${esc(info(o))} · ${esc(o.lang)}</p><p>${purpose[kind]}</p>` +
        grid(
          ['test', 'report'].includes(kind) ? '' : human(c),
          kind === 'release' && base.length
            ? select('baseId', '交付内容', [
                ['', '完整包'],
                ...base.map((d) => [d.id, '相对 ' + d.plan.name + ' · ' + when(d.at) + ' 的增量'])
              ])
            : ''
        ) +
        (['release', 'correction'].includes(kind) && a.items.some((row) => row.voice?.mediaId)
          ? box('audio', '一起下载采用的本地录音（ZIP）', '1', true)
          : '') +
        `<p>范围内 ${a.positions.length} 处，交付阻断 ${a.blocks.length} 项。</p>`,
      submit: '生成并下载',
      save(data) {
        G.check(c.w === current, '工程已变化，请重新检查交付');
        const { data: file, writing } = G.outputWriting(c.p, o, kind, data);
        if (data.audio) {
          const archive = K.archive.zip(G.deliveryFiles(c.p, file));
          K.archive.download(
            (o.name + '-' + G.modes[kind] + '-' + o.lang + '.zip').replace(/[/\\]/g, '_'),
            archive
          );
        } else
          c.host.download(
            (o.name + '-' + G.modes[kind] + '-' + o.lang + '.json').replace(/[/\\]/g, '_'),
            JSON.stringify(file, null, 2),
            'application/json'
          );
        if (writing) {
          c.host.commit(writing);
          store('by', data.by);
          c.draw();
        }
      }
    });
  }

  function showRows(c, a) {
    const all = a.rows.map((v, i) => ({ v, i })),
      filter = c.s.scanFilter || '';
    const visible = all.filter(
      ({ v }) => !filter || (filter === 'block' ? !v.ok : filter === 'ok' ? v.ok : v.hit.source === filter)
    );
    const bar = `<div class="gw-bar"><select name="scan-filter" aria-label="筛选发现">${options([['', '全部发现 · ' + all.length], ['block', '待处理'], ['ok', '已核对'], ...Object.entries(G.sourceNames)], filter)}</select>
     ${btn('batch-scan', '处理所选' + (c.scanChosen.size ? ' ' + c.scanChosen.size : ''), '', '', c.scanChosen.size ? '' : 'disabled')}
     ${btn('manual-scan', '手动登记')}${btn('task-scan', 'AI 只读回收')}</div>`;
    const body = G.page(c, visible)
      .map(({ v, i }) => {
        const { hit: h } = v;
        const r = c.idx.newest(v.entryId, h.lang, h.variant);
        const candidate = r && G.active(c.idx, r) ? r : null;
        return `<article class="gw-evidence">
       <header>${box('scan-chosen', '', i, c.scanChosen.has(v.id), 'aria-label="选择第 ' + (i + 1) + ' 处"')}
       ${badge(v.reason, v.ok ? 'gw-ok' : 'gw-warn')}<strong>${esc(v.usage?.name || G.sourceNames[h.source])}</strong><small>${v.ok && ['internal', 'unknown'].includes(h.kind) ? '' : esc(G.findingKinds[h.kind]) + ' · '}${esc(h.lang)}</small>
       <span class="gw-spacer"></span>${v.ok ? '' : btn('handle-scan', '核对处理', i, 'gw-stroke')}</header>
       <small>${esc(place(h))}</small>${compare(v)}
       ${actions(candidate ? btn('check-copy', '审阅 ' + stamp(candidate), candidate.id) : '', v.usage ? btn('usage', '查看位置', v.usageId) : '', v.usage && v.revision && !c.idx.confirmed(v.usage, v.revision) ? btn('verify-place', '确认位置', i) : '', btn('show-evidence', '查看依据', i))}
       ${v.decision?.action === 'correct' ? '<small>已要求恢复正式稿，等待重新核验。</small>' : ''}
       </article>`;
      })
      .join('');
    return (
      bar +
      (body ||
        empty(
          !all.length ? '尚无工程发现' : '没有符合条件的发现',
          !all.length
            ? '导入本地回收报告，或登记在截图、游戏或录音中发现的文字。'
            : '可清除筛选条件查看全部。',
          !all.length
            ? actions(btn('scan-file', '导入报告', '', 'gw-primary'), btn('scan-help', '如何扫描 Unity'))
            : ''
        )) +
      G.pager(c, visible)
    );
  }
  function coverage(c, a) {
    return `<div class="gw-evidence"><h3>本次检查来源</h3><p>${esc(info(a.plan) || '尚未指定工程')} · ${esc(a.plan.lang)}</p>
   ${a.coverage
     .map(
       (v) => `<article class="gw-check-row">
     <div><strong>${v.name}</strong> ${v.required ? badge('必查') : ''} ${badge(v.ok ? '已核验' : '未核验', v.ok ? 'gw-ok' : v.required ? 'gw-warn' : '')}
     <p>${esc(v.reason)} · ${v.count} 份文件</p>
     ${
       v.problems.length
         ? `<details><summary>${v.problems.length} 项未核验</summary>${v.problems
             .slice(0, 200)
             .map((m) => `<p>${esc(m.path + ' ' + m.reason)}</p>`)
             .join('')}</details>`
         : ''
     }</div>
     ${btn('proof-source', '补充依据', v.source)}</article>`
     )
     .join('')}
     <p>静态文件检查无法证实运行时取值和实机排版。</p>
     ${actions(btn('proof-device', '登记实机结果'), btn('manual-scan', '补充工程发现'), btn('scan-help', '扫描说明'))}</div>`;
  }
  function ship(c, a) {
    const blocks = a.blocks.map(
      (v) =>
        `<li><strong>${esc(v.name || v.usageId || '交付范围')}</strong>　${esc(v.reason)} ${v.hit ? btn('handle-scan', '处理', a.rows.indexOf(v)) : v.source ? btn('proof-source', '补充依据', v.source) : v.usageId ? btn('usage', '查看位置', v.usageId) : btn('plan', '设置范围')}</li>`
    );
    const enabled = a.items.some((v) => a.blocks.some((b) => b.usageId === v.usageId));
    const list = a.positions;
    return `<div class="gw-evidence">
      <h3>${a.ready ? '本次范围可交付' : '交付阻断 · ' + a.blocks.length + ' 项'}</h3><p>${esc(info(a.plan))} · ${esc(a.plan.lang)} · ${list.length} 处</p>
      ${actions(
        btn('pack', '正式文案包', 'release', 'gw-primary', a.ready ? '' : 'disabled'),
        btn('pack', '接入校对包', 'correction', 'gw-stroke', enabled ? '' : 'disabled'),
        btn('pack', '开发预览包', 'test'),
        btn('pack', '审核与交付报告', 'report')
      )}
      ${blocks.length ? `<details open><summary>待解决</summary><ul>${blocks.slice(0, 80).join('')}</ul>${blocks.length > 80 ? '完整清单见审核与交付报告。' : ''}</details>` : ''}
      ${a.cautions
        .slice(0, 50)
        .map((v) => `<p class="gw-warn">${esc(v.name + ' · ' + v.reason)}</p>`)
        .join('')}
      <p>${a.unverified.length} 类来源尚未核验。实机核验记录 ${a.runtime.length} 项。</p></div>
      ${G.page(c, list)
        .map(
          (
            v
          ) => `<article class="gw-evidence"><header><strong>${esc(v.name)}</strong> ${badge(v.required ? '必需' : '可选')}
        ${badge(v.revision ? stamp(v.revision) + ' 正式稿' : '无正式稿')}
        <span class="gw-spacer"></span>${btn('destination', '适用范围', v.usageId)}</header>
        <p class="gw-prose">${esc(v.revision?.text)}</p>
        ${actions(btn('usage', '使用位置', v.usageId), v.revision ? btn('proof-usage', '补充位置依据', v.usageId) : '', v.revision ? btn('proof-device', '实机核验', v.usageId) : '')}</article>`
        )
        .join('')}
      ${G.pager(c, list)}`;
  }
  function history(c, a) {
    const rows = [
      ...c.w.deliveries.map((d) => [
        d,
        G.modes[d.kind],
        info(d.plan) + ' · ' + d.versions.length + ' 条，' + (d.baseId ? '增量' : '完整') + '清单',
        actions(btn('proof-receipt', '接入回执', d.id), btn('record', '查看清单', d.id))
      ]),
      ...c.w.proofs.map((d) => [
        d,
        proofTitle[d.type],
        (d.passed ? '已通过' : '未通过') +
          ' · ' +
          info(d) +
          ' · ' +
          [d.condition, d.note].filter(Boolean).join(' ')
      ]),
      ...c.w.scans.map((d) => [
        d,
        '工程报告',
        info(d.report) + ' · ' + d.report.findings.length + ' 处' + (d.foreign ? ' · 外部待核验' : ''),
        btn('report-record', '查看报告', d.id)
      ]),
      ...c.w.resolutions.map((d) => [
        d,
        choices[d.action],
        info(d) +
          ' · ' +
          (d.note || c.idx.usages.get(d.usageId)?.name || c.idx.entries.get(d.entryId)?.title || '已处理')
      ])
    ].sort(([a], [b]) => b.at.localeCompare(a.at));
    return (
      G.page(c, rows)
        .map(
          ([d, name, what, more]) => `<article class="gw-evidence"><h3>${esc(name)}</h3>
      <small>${esc(when(d.at))}　${esc(d.by || '外部来源')}</small><p>${esc(what)}</p>${more || ''}</article>`
        )
        .join('') + G.pager(c, rows) ||
      empty('尚无交付或核验记录', '生成正式文案包或接入校对包后，可在此追溯具体版本。')
    );
  }

  function render(c) {
    const o = plan(c),
      a = (c.analysis = G.assess(c.p, o)),
      tab = c.s.deliveryTab || 'findings';
    const tools = `<div class="gw-heading">${btn('aside', '目录', 'left', 'gw-mobile')}<h2>工程文案核对</h2>
      ${
        stored(c)
          ? `<select name="delivery-plan" aria-label="交付范围">${options(
              c.w.deliveryPlans.map((v) => [v.id, v.name]),
              stored(c).id
            )}</select>`
          : ''
      }
      ${btn('plan', '设置范围')}${stored(c) ? btn('add-plan', '新建范围') : ''}
      <span class="gw-spacer"></span>${btn('scan-file', '导入报告', '', 'gw-primary')}</div>
      <nav class="gw-tabs">${tabs('delivery-tab', panels, tab)}</nav>`;
    const body = ({ findings: showRows, coverage, export: ship, history }[tab] || showRows)(c, a);
    return {
      toolbar: tools,
      body,
      foot:
        '已批准 ' +
        a.positions.filter((v) => v.revision).length +
        ' / ' +
        a.positions.length +
        ' 处 · 待处理 ' +
        a.blocks.length +
        ' 项'
    };
  }
  function inspector(c) {
    const a = c.analysis;
    const yes = a.coverage.filter((v) => v.required && v.ok).length,
      total = a.coverage.filter((v) => v.required).length;
    return `<div class="gw-section"><h3>${esc(a.plan.name)}</h3><p>${esc(info(a.plan) || '未指定工程')}</p>
    <p>${esc(a.plan.lang)} · ${a.positions.length} 处</p>${btn('plan', '设置交付范围')}</div>
    <div class="gw-section"><h3>核验进度</h3><p>已批准正文　${a.positions.filter((v) => v.revision).length} / ${a.positions.length} 处</p>
    <p>必查来源　${yes} / ${total} 类</p><p>已核对发现　${a.rows.filter((v) => v.ok).length} / ${a.rows.length} 处</p>
    ${btn('delivery-tab', a.ready ? '查看交付内容' : '交付阻断 · ' + a.blocks.length + ' 项', 'export', 'gw-stroke')}</div>
    <div class="gw-section"><h3>接入与实机</h3><p>最新报告 · ${esc(a.reports.at(-1)?.report.revision || '无')}</p>
    <p>当前范围实机通过　${a.runtime.filter((v) => v.passed).length} 项</p>${actions(btn('proof-device', '实机核验'), btn('scan-help', '扫描说明'))}</div>`;
  }
  function setup(c) {
    c.views.delivery = '工程核对';
    G.openDelivery = (scanId) => {
      c.s.deliveryTab = scanId ? 'history' : 'export';
      c.s.page = 0;
      c.go('delivery');
      if (scanId) c.handlers['report-record'](scanId);
    };
    c.scanChosen = new Set();
    function move(tab) {
      c.s.deliveryTab = tab;
      c.s.page = 0;
      c.stage.scrollTop = 0;
      c.draw();
    }
    function record(v) {
      dialog({
        title: '资料明细',
        content: area('details', '版本与依据', JSON.stringify(v, null, 2), 'readonly rows="16"'),
        wide: true,
        submit: '',
        cancel: '关闭'
      });
    }
    Object.assign(c.handlers, {
      'delivery-tab': move,
      plan: () => planForm(c),
      'add-plan': () => planForm(c, true),
      destination: (k) => editDestination(c, k),
      'scan-file': () => scanFile(c),
      'manual-scan': () => manual(c),
      'task-scan': () => scanTask(c),
      'handle-scan': (k) => handle(c, [pick(c, k)]),
      'batch-scan': () =>
        handle(
          c,
          c.analysis.rows.filter((v) => c.scanChosen.has(v.id))
        ),
      'show-evidence': (i) => {
        const v = pick(c, i);
        record({ 报告: info(v.doc), 发现: v.hit, 决定: v.decision });
      },
      'verify-place': (i) => {
        const v = pick(c, i);
        G.decide(c, v.revision.id, 'confirm', v.usageId);
      },
      'check-copy': (k) => c.handlers.review(k),
      pack: (k) => pack(c, k),
      record: (k) => record(c.idx.deliveries.get(k)),
      'report-record': (k) => record(c.idx.scans.get(k).report),
      'scan-help': () =>
        dialog({
          title: '只读扫描 Unity',
          content:
            '<p><a href="./assets/scan-writing-unity.py" download="scan-writing-unity.py">下载只读扫描脚本</a>。用 Python 3.9 以上版本在本地运行。将目录、工程标识、范围和版本换成实际值。加上 --previous 和上次报告的路径可比较增减。</p>' +
            area(
              'command',
              '在下载脚本的目录运行',
              'python3 scan-writing-unity.py /path/to/game --project ship --revision r1 --scope dive --build pc --output scan-r1.json',
              'readonly rows="4"'
            ) +
            '<p>在这里导入工程外的报告。脚本不改写游戏，未知字符串和无法解析的文件仍需处理。</p>',
          submit: '',
          cancel: '关闭'
        })
    });
    for (const k of Object.keys(proofTitle)) c.handlers['proof-' + k] = (key) => proof(c, k, key);
    c.actions.addEventListener('change', (ev) => {
      if (ev.target.name === 'delivery-plan') {
        c.s.plan = ev.target.value;
        c.scanChosen.clear();
        move('findings');
      }
    });
    c.stage.addEventListener('change', (ev) => {
      const el = ev.target;
      if (el.name === 'scan-filter') {
        c.s.scanFilter = el.value;
        c.scanChosen.clear();
        move('findings');
      }
      if (el.name === 'scan-chosen') {
        const v = pick(c, el.value);
        if (el.checked) c.scanChosen.add(v.id);
        else c.scanChosen.delete(v.id);
        c.draw();
      }
    });
  }
  G.plugins.push({
    setup,
    reset(c) {
      c.scanChosen.clear();
    }
  });
  G.views.delivery = { render, inspector };
})();

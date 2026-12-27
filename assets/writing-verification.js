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
    read
  } = G.ui;
  const human = (c) => input('by', '本机署名', c.by, 'required maxlength="100"');
  const sources = (selected) =>
    `<fieldset><legend>必查来源</legend><div class="gw-options">${Object.entries(G.sourceNames)
      .map(([k, v]) => box('sources', v, k, selected.includes(k)))
      .join('')}</div></fieldset>`;
  const place = (h) =>
    [h.path + (h.line ? ' · 第 ' + h.line + ' 行' : ''), h.object, h.field].filter(Boolean).join(' / ');
  const info = (d) =>
    [d.project, d.revision, d.build, d.scope === 'all' ? '全工程' : d.scope].filter(Boolean).join(' · ');
  const stored = (c) => c.idx.deliveryPlans.get(c.s.plan) || c.w.deliveryPlans[0];
  function plan(c) {
    const doc = c.w.scans.at(-1)?.report;
    return G.selection(c.w, stored(c) || (doc ? { ...doc, lang: doc.language } : {}));
  }
  const dimensions = (row) =>
    Object.entries(G.dimensions)
      .map(([k, name]) =>
        input(
          k,
          name,
          row[k] === 'all' ? '' : row[k],
          k === 'scope' ? 'placeholder="全工程"' : 'placeholder="不限"'
        )
      )
      .join('');
  function planForm(c, fresh = false) {
    const current = !fresh && stored(c),
      o = plan(c);
    const places = c.w.usages.filter((u) => !u.archived);
    dialog({
      title: current ? '编辑交付范围' : '新建交付范围',
      wide: true,
      content:
        grid(
          input('name', '交付名称', fresh ? '' : o.name, 'required'),
          input('project', '游戏工程标识', o.project),
          input('revision', '工程版本', o.revision),
          input('build', '构建版本', o.build),
          select(
            'lang',
            '交付语言',
            G.strings([o.lang, c.w.language, ...c.w.revisions.map((r) => r.lang)]),
            o.lang
          ),
          dimensions(o)
        ) +
        `<p>留空的条件不限制交付范围。未分区的位置按共用内容核查。</p>${sources(o.requiredSources)}
      <details><summary>仅交付指定位置 · 当前${o.usageIds.length || '全部'}</summary><div class="gw-options">${places.map((u) => box('usages', u.name, u.id, o.usageIds.includes(u.id))).join('')}</div></details>`,
      save(data, form) {
        let row;
        c.change(
          (t) => {
            row = G.savePlan(t, {
              ...data,
              scope: data.scope || 'all',
              id: current?.id,
              usageIds: values(form, 'usages'),
              requiredSources: values(form, 'sources')
            });
          },
          '',
          false
        );
        c.s.plan = row.id;
        c.s.page = 0;
        c.draw();
      }
    });
  }
  function editDestination(c, k) {
    const u = c.idx.usages.get(k),
      d = c.idx.destinations.get(k) || {},
      variants = G.strings(['default', ...c.idx.all(u.entryId).map((v) => v.variant)]).map((id) => [
        id,
        id === 'default'
          ? '标准'
          : G.related(c.idx, 'variants', u.entryId).find((v) => v.key === id)?.name || id
      ]);
    dialog({
      title: '交付位置 · ' + u.name,
      content:
        grid(
          dimensions(d),
          select('variant', '表达版本', variants, d.variant || 'default'),
          box('placeholder', '仍在使用临时占位内容', '1', !!d.placeholder)
        ) + '<p>留空的条件表示共用。改变实际用途或表达后，须重新确认位置。</p>',
      save(data) {
        c.change((t) => G.destination(t, k, { ...data, placeholder: !!data.placeholder }), '已保存位置范围');
      }
    });
  }
  function register(c, d, by, task) {
    const owner = c.host.project();
    if (d.source === 'ai')
      G.check(task && task.owner === owner && G.lookupGrant(owner, d.taskId), '请回到发出任务的原工程核对');
    c.change((t) => G.registerReport(t, d, { by, task }), '报告已记录，正文和审核决定保持不变', false);
    if (d.source === 'ai')
      K.taskJournal.finish(
        owner,
        'writing',
        task.id,
        [{ k: 'scans', id: d.id, title: info(d), action: '待核实的回收报告' }],
        false
      );
    c.s.deliveryTab = 'findings';
    c.s.scanFilter = '';
    c.s.page = 0;
    store('by', by);
    c.draw();
  }
  function scanFile(c, expectedTask) {
    let report,
      latest = 0;
    const owner = c.host.project();
    dialog({
      title: '导入工程回收报告',
      wide: true,
      explicit: true,
      content:
        grid(input('report', '选择本地 JSON', '', 'type="file" accept=".json" required'), human(c)) +
        '<div data-summary><p>选择本地扫描工具、人工或 AI 回收的报告。预览不会改动文案库。</p></div>',
      submit: '记录报告并核对',
      setup(form, el, fail) {
        form.elements.report.onchange = async (ev) => {
          const file = ev.target.files[0],
            seq = ++latest;
          report = null;
          if (!file) return;
          const summary = form.querySelector('[data-summary]');
          try {
            G.check(file.size <= 64 * 1024 * 1024, '请分批导入 64 MiB 以内的报告');
            summary.textContent = '正在读取报告…';
            const raw = await file.text();
            if (seq !== latest || !el.open) return;
            const d = G.validateReport(JSON.parse(raw.replace(/^\uFEFF/, '')));
            if (expectedTask) G.check(d.taskId === expectedTask && d.source === 'ai', '请选择指定任务的回传');
            if (d.source === 'ai') {
              const grant = G.lookupGrant(owner, d.taskId);
              G.authorizeScan(d, grant);
              K.taskJournal.write(owner, 'writing', grant.id, { ...G.taskInfo(grant), status: 'review' });
            }
            const old = c.idx.scans.get(d.id),
              changed = d.changes;
            const evidence =
              d.source === 'scanner' && !d.partial
                ? '确认此文件来自你信任的本地扫描。记录后用于判断该版本的覆盖情况。'
                : '仅作待核实线索，不证明工程已完整核验。';
            form.querySelector('.gw-error').hidden = true;
            summary.innerHTML = `<div data-scan-ready><h3>${esc(d.engine)} · ${esc(info(d))}</h3>
             <p>${d.findings.length} 处发现　${d.problems.length} 项未核验${old && !old.foreign ? ' · 已登记，重复记录不新增条目' : ''}</p>
             ${changed ? `<p>与上次扫描相比 · 新增 ${Number(changed.added?.length) || 0}　变化 ${Number(changed.changed?.length) || 0}　未找到 ${Number(changed.removed?.length) || 0}</p>` : ''}
             <p>${esc(evidence)} 现有正文与批准记录保留。</p>
             ${d.findings
               .slice(0, 8)
               .map(
                 (h) =>
                   `<div class="gw-history">${badge(G.findingKinds[h.kind])}　${esc(h.text || h.entryId)}<br><small>${esc(place(h))}</small></div>`
               )
               .join('')}
             ${d.findings.length > 8 ? '<small>仅展示前 8 处，记录后可逐条核对。</small>' : ''}
             <details><summary>查看来源和未核验项</summary>${d.sources.map((v) => `<p>${G.sourceNames[v.key]} · ${v.count} 份文件</p>`).join('')}
             ${d.problems
               .slice(0, 200)
               .map((v) => `<p>${esc(v.path + ' ' + v.reason)}</p>`)
               .join('')}</details></div>`;
            report = d;
          } catch (e) {
            summary.textContent = '无法读取此报告';
            fail(e);
          }
        };
      },
      save({ by }) {
        G.check(report && owner === c.host.project(), '请先选择正确的报告，并核对工程');
        register(c, report, by, G.lookupGrant(owner, report.taskId));
      }
    });
  }
  function manual(c) {
    const o = plan(c);
    dialog({
      title: '手动登记工程发现',
      wide: true,
      content: grid(
        input('project', '游戏工程标识', o.project, 'required'),
        input('revision', '工程版本', o.revision, 'required'),
        input('path', '发现位置', '', 'required placeholder="场景 / 控件或实际路径"'),
        select('source', '来源', Object.entries(G.sourceNames), 'image'),
        select('kind', '发现类型', Object.entries(G.findingKinds), 'literal'),
        input('lang', '语言', o.lang, 'required'),
        input('variant', '表达版本', 'default', 'required'),
        input('key', '稳定位置标识', '', 'placeholder="重查同一位置时沿用"'),
        human(c),
        area('text', '实际文字', '', 'rows="3" required'),
        area('evidence', '判断依据或资料位置', '', 'rows="2" required')
      ),
      submit: '登记并核对',
      save(v) {
        const d = {
          type: 'kapsule-writing-report',
          version: 1,
          id: G.id('manual'),
          engine: '人工',
          source: 'manual',
          scope: o.scope,
          project: v.project,
          revision: v.revision,
          build: o.build,
          language: v.lang,
          partial: true,
          files: [],
          problems: [],
          sources: [],
          findings: [
            {
              id: v.key || G.id('hit'),
              path: v.path,
              source: v.source,
              kind: v.kind,
              entryId: '',
              usageId: '',
              lang: v.lang,
              variant: v.variant,
              object: '',
              field: '',
              line: 0,
              text: v.text,
              evidence: v.evidence
            }
          ]
        };
        register(c, d, v.by);
      }
    });
  }
  function scanTask(c) {
    const o = plan(c);
    dialog({
      title: 'AI 只读回收任务',
      content:
        `<p>${esc(info(o))}</p>` +
        area('paths', '允许读取的相对目录或文件，每行一项', 'Assets/Scripts', 'required rows="3"') +
        sources(o.requiredSources) +
        area('goal', '检查要求', '列出可能展示给玩家的文字和动态拼接线索。', 'rows="3"'),
      submit: '预览任务',
      save(v, form) {
        const { packet, grant } = G.scanTask(c.host.project(), o, {
          paths: G.strings(v.paths.split('\n')),
          sources: values(form, 'sources'),
          goal: v.goal
        });
        G.taskPacket(c, packet, grant);
      }
    });
  }
  Object.assign(G, {
    verifyTools: { human, place, info, plan, stored, planForm, editDestination, scanFile, manual, scanTask }
  });
})();

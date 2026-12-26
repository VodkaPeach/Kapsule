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
    if (w === 'level') return window.LD.previewFigure(c);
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
                  b.base.keys.join(' + ') +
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
      c.choices.some((a) => !a.selection && !a.pending)
    );
  }
  function decisions(c) {
    if (!c.conflicts.length) return '';
    return (
      '<div class="io-row"><strong>处理冲突</strong>' +
      button('local', '全部保留本地') +
      button('remote', '全部采用外部') +
      '</div>' +
      c.conflicts
        .map(
          (f, i) =>
            '<div class="io-list">' +
            select(
              'conflict-' + i,
              f.label,
              [
                ['', '请选择'],
                ['local', f.options[0]],
                ['remote', f.options[1]],
                ...(f.override ? [['override', '仅覆盖本次关卡实例']] : []),
                ...(f.split ? [['split', '新建副本，只改接本次范围']] : [])
              ],
              f.value
            ) +
            '<div class="io-grid"><pre>本地 · ' +
            show(f.before) +
            '</pre><pre>外部 · ' +
            show(f.after) +
            '</pre></div></div>'
        )
        .join('')
    );
  }
  X.ui.preview = (s, raw, d, edit) => {
    const { at, host, body, dialog, page, notice, error, $ } = s;
    const owner = host.state(),
      rev = host.revision(),
      fresh = host.blank(),
      newSource = X.uid();
    const opt = {
      mode: 'merge',
      layout: 'keep',
      styles: 'local',
      matches: {},
      decisions: {},
      created: {},
      attachments: [],
      copyId: X.uid()
    };
    const temp = host.temporary(),
      modes = Object.entries(X.modes).filter(
        ([v]) => v === 'merge' || (v === 'new' && d.mode !== 'delta') || (v === 'replace' && X.canReplace(d))
      );
    let generation = 0;
    function render() {
      const serial = ++generation,
        position = body.scrollTop;
      const isNew = opt.mode === 'new';
      opt.source = isNew ? newSource : host.source();
      const target = isNew ? fresh : owner;
      let fields =
        '<strong>' +
        X.names[d.workspace] +
        ' · ' +
        X.scopeNames[d.scope] +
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
      fields +=
        '<div class="io-grid">' +
        select('mode', '导入方式', modes, opt.mode) +
        (d.workspace === 'level'
          ? select('layout','已有拓扑与事件节点',[['keep','保留当前排布'],['file','采用文件排布']],opt.layout)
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
      if (d.workspace === 'level') fields += '<p>平面坐标按设计值合并，缺少位置的对象留待布置。</p>';
      if (d.mode === 'full' && opt.mode === 'merge') fields += box('copy', '作为独立副本导入', opt.copy);
      if (d.attachments?.length)
        fields +=
          '<div class="io-list"><strong>同时写入关系画布</strong>' +
          d.systems.map((r) => box('attachments', r.name, opt.attachments.includes(r.id), r.id)).join('') +
          '</div>';
      let c, failed;
      try {
        c = X.preview(target, raw, opt);
      } catch (e) {
        failed = e;
      }
      if (c) {
        fields += '<strong>' + countText(c.counts) + '</strong>';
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
            c.result.controls.plans
              .filter((p) => c.included.plans.has(p.id))
              .flatMap((p) => [...X.mediaIds(p)])
              .filter((id) => c.result.controls.missing?.[id]).length +
            '</p>';
        if (c.warnings.length)
          fields += '<p class="io-warning">' + esc([...new Set(c.warnings)].join('。')) + '</p>';
        if (c.problems.length)
          fields += '<p class="io-warning">' + esc(c.problems.slice(0, 4).join('。')) + '</p>';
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
        fields += '<p id="io-space" class="io-warning"></p>' + figure(c) + details('逐项查看变更', changes(c));
        if (!c.changed && !c.problems.length && !isNew) fields += '<strong>内容已是最新</strong>';
      }
      page(
        fields,
        button('edit', '返回修改') +
          (c && (c.changed || c.problems.length || isNew)
            ? button('apply', isNew ? '新建并导入' : opt.mode === 'replace' ? '确认替换' : '确认导入', true)
            : button('done', failed ? '取消' : '完成', !failed))
      );
      body.scrollTop = position;
      at('edit').onclick = () => {
        generation++;
        edit();
      };
      if (at('done')) at('done').onclick = () => dialog.close();
      let reading = false;
      function ready() {
        if (!at('apply')) return;
        at('apply').disabled =
          reading || !!c.problems.length || !!$('[name^=confirm]:not(:checked),[name=temporary]:not(:checked)');
      }
      body.onchange = (e) => {
        const el = e.target,
          key = el.name;
        if (key.startsWith('confirm') || key === 'temporary') return ready();
        if (key.startsWith('match-')) opt.matches[c.choices[+key.slice(6)].t] = el.value;
        else if (key.startsWith('conflict-')) {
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
        }
        if (!key.startsWith('conflict-')) opt.decisions = {};
        render();
      };
      if (failed) {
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
            for (const f of c.conflicts) opt.decisions[f.t] = key;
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

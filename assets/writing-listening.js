'use strict';
(() => {
  const G = window.GW,
    P = G.production,
    { check } = G;
  const { btn, esc, actions, grid, input, area, select, box, dialog, when, stamp, title, badge, revName } =
    G.ui;
  const duration = 'type="number" step="0.001" min="0.001" max="359999.999"';
  const fields = {
    character: '角色',
    actor: '拟邀演员或语音来源',
    emotion: '情绪',
    pace: '语速',
    pronunciation: '发音说明',
    emphasis: '重音',
    pauses: '停顿',
    direction: '表演指导'
  };
  const details = (a) =>
    '<dl>' +
    Object.entries(fields)
      .filter(([key]) => a[key])
      .map(([key, label]) => `<dt>${label}</dt><dd>${esc(a[key])}</dd>`)
      .join('') +
    '</dl>';
  function script(c, r) {
    const old = P.expected(c.idx, r, 'voice'),
      buf = P.draft(c, r, 'voice');
    if (!buf) return;
    dialog({
      title: '配音台本 · ' + stamp(r) + ' · ' + title(c.e, c.idx),
      wide: true,
      explicit: true,
      content:
        `<p class="gw-final gw-body" dir="auto">${esc(r.text)}</p><small>表演说明仅用于制作。修改台词请编辑正文。</small>` +
        grid(
          ...Object.entries(fields).map(([k, label]) =>
            k === 'direction'
              ? area(k, label, old?.[k], 'rows="3"')
              : input(
                  k,
                  label,
                  old?.[k] ?? (k === 'character' ? c.e.speaker : ''),
                  k === 'character' ? 'required' : ''
                )
          ),
          input('expected', '预计时长（秒）', old?.expected ? old.expected / 1000 : '', duration)
        ),
      submit: '保存台本',
      setup(form) {
        buf.restore(form);
        form.addEventListener('input', () => buf.capture(form));
      },
      save(d) {
        c.change(
          (t) =>
            G.voicePlan(t, {
              ...d,
              entryId: r.entryId,
              revisionId: r.id,
              expected: Math.round(Number(d.expected) * 1000)
            }),
          '已保存配音台本'
        );
        buf.clear();
      }
    });
  }
  const fileField = (required) =>
    input(
      'file',
      '本地录音',
      '',
      'type="file" accept="audio/*,.wav,.mp3,.m4a,.aac,.flac,.ogg,.opus,.webm,.aiff" ' +
        (required ? 'required' : ''),
      'gw-wide'
    );
  function register(c, r, missing) {
    const plan = P.expected(c.idx, r, 'voice');
    const body = missing
      ? `<p>选择与「${esc(missing.fileName)}」内容相同的原始录音。其他录音需要单独登记。</p>` +
        fileField(true)
      : `<p>${esc(P.descriptor(c, r))}</p><p dir="auto" class="gw-final gw-body">${esc(r.text)}</p>` +
        grid(
          select('source', '录音来源', Object.entries(G.voiceSources), 'human'),
          input('actor', '演员或语音来源', plan?.actor, 'required'),
          fileField(false),
          '<small class="gw-wide">选择本地文件可在此试听。只登记外部录音时，请填写文件名和实际时长。</small>',
          input('fileName', '外部文件名', '', 'required'),
          input('duration', '实际时长（秒）', '', duration + ' required'),
          area('note', '录音备注', '', 'rows="2"')
        );
    dialog({
      title: missing ? '重新关联录音' : '登记候选录音',
      content: body,
      submit: missing ? '校验并关联' : '登记录音',
      explicit: true,
      setup(form) {
        if (missing) return;
        form.elements.file.onchange = () => {
          const local = form.elements.file.files.length > 0;
          form.elements.fileName.disabled = local;
          form.elements.duration.disabled = local;
        };
      },
      async save(d, form, el) {
        const before = c.w;
        const asset = d.file.size || d.file.name ? await G.audioAsset(d.file) : null;
        if (!el.open) return false;
        check(c.w === before && c.r?.id === r.id, '台本已变化，请重新登记');
        c.change(
          (t) => {
            const file = asset && G.attachAudio(t, asset, missing?.mediaId);
            if (missing) {
              check(file, '请重新选择文件');
              return;
            }
            G.take(t, {
              entryId: r.entryId,
              revisionId: r.id,
              source: d.source,
              actor: d.actor,
              note: d.note,
              fileName: file ? d.file.name : d.fileName,
              duration: file ? file.duration : Math.round(Number(d.duration) * 1000),
              mediaId: file?.id || ''
            });
          },
          missing ? '已重新关联原录音' : '已登记录音，等待人工试听'
        );
      }
    });
  }
  function listen(c, id) {
    const idx = c.idx,
      v = idx.takes.get(id);
    check(v, '请先选择录音');
    const source = idx.revisions.get(v.revisionId),
      formal = idx.formal(v.entryId, v.lang, v.variant);
    const a = G.voiceStatus(c.p, formal || source, idx),
      seen = G.voiceSeen(c.p, v, idx);
    const prior = G.hearings(idx, source).some(
      (d) => d.takeId === id && ['adopt', 'retain'].includes(d.action)
    );
    const missing = G.missingAudio(idx, v),
      local = !!v.mediaId;
    const available = {
      queue: true,
      note: !missing,
      redo: true,
      adopt: !missing && formal === source && !!a.plan,
      retain: !missing && prior && !!formal && !!a.plan,
      withdraw: a.take === v
    };
    const choices = Object.entries(G.voiceActions).filter(([k]) => available[k]);
    const evidence = local ? '已在此试听本次录音，核对台词和表演' : '已在外部试听该文件，已在意见中注明依据';
    const different = formal && source !== formal;
    dialog({
      title: '试听 · ' + v.fileName,
      explicit: true,
      submit: '记录决定',
      content:
        `<p>${esc([G.voiceSources[v.source], v.actor, v.duration / 1000 + ' 秒', v.note].filter(Boolean).join(' · '))}</p>
   <p class="gw-final gw-body" dir="auto">${esc(revName(idx, source))}　${esc(source.text)}</p>` +
        (different
          ? `<p class="gw-warn">录音对应旧稿，请与正式稿逐字核对。</p><p class="gw-body" dir="auto">${stamp(formal)}　${esc(formal.text)}</p>`
          : '') +
        (a.plan
          ? `<details><summary>${esc(a.plan.character)} · 表演要求</summary><div class="gw-media">${details(a.plan)}</div></details>`
          : '') +
        (!formal || !a.plan ? '<p class="gw-warn">批准正文并保存配音台本后可以采用录音。</p>' : '') +
        (missing ? '<p class="gw-warn">缺少本地录音，请先重新关联原文件。</p>' : P.player(idx, v)) +
        grid(
          select('decision', '本次处理', choices, missing ? 'queue' : 'note'),
          input('by', '试听人', c.by, 'required'),
          area('note', local ? '试听意见或交接说明' : '试听意见和外部文件依据', '', 'rows="3" required')
        ) +
        (missing ? '' : box('heard', evidence)),
      setup(form) {
        P.loadPlayer(form, idx);
        const audio = form.querySelector('audio');
        audio?.addEventListener('playing', () => {
          const error = form.querySelector('.gw-error');
          if (error.textContent.includes('请先播放')) error.hidden = true;
        });
        const decision = form.elements.decision;
        decision.onchange = () => {
          const heard = form.elements.heard;
          if (heard) {
            const needed = ['adopt', 'retain', 'note'].includes(decision.value);
            heard.closest('label').hidden = !needed;
            heard.disabled = !needed;
            if (!needed) heard.checked = false;
          }
          form.querySelector('[data-gw=submit]').textContent = G.voiceActions[decision.value];
        };
        decision.onchange();
      },
      save(d, form) {
        const action = d.decision;
        if (['adopt', 'retain', 'note'].includes(action) && local) {
          const audio = form.querySelector('audio');
          check(audio?.played.length > 0, '请先播放并试听本次录音');
        }
        c.change(
          (t) =>
            G.hearing(t, id, action, {
              by: d.by,
              note: d.note,
              via: local ? 'local' : 'external',
              heard: !!d.heard,
              seen
            }),
          G.voiceActions[action] + ' · 已记录'
        );
      }
    });
  }

  function takeCard(c, v, state, history) {
    const idx = c.idx,
      source = idx.revisions.get(v.revisionId);
    const notes = history.filter((d) => d.takeId === v.id).reverse(),
      last = notes[0];
    const adopted = v === state.take;
    const label = adopted
      ? state.label
      : last?.action === 'redo'
        ? '需重录'
        : last?.action === 'withdraw'
          ? '已撤回'
          : last?.action === 'queue'
            ? '待试听'
            : last
              ? '已有试听记录'
              : '已录制';
    return `<article class="gw-take"><div><h3>${esc(v.fileName)} ${badge(label, adopted && state.ok ? 'gw-ok' : label === '已录制' ? '' : 'gw-warn')}</h3>
    <small>${esc([stamp(source), G.voiceSources[v.source], v.actor, v.duration / 1000 + ' 秒', v.mediaId ? '本地素材' : '外部文件'].join(' · '))}</small>
    ${v.note ? `<p>${esc(v.note)}</p>` : ''}</div>
    ${actions(G.missingAudio(idx, v) ? btn('relink-take', '重新关联', v.id, 'gw-primary') : '', btn('listen', '试听与处理', v.id, adopted ? '' : 'gw-primary'))}
    ${notes.length ? `<details><summary>${esc([G.voiceActions[last.action], last.by, last.note].join(' · '))}</summary>${notes.map((d) => `<p>${esc([when(d.at), d.by, stamp(idx.revisions.get(d.revisionId)), G.voiceActions[d.action], d.heard ? (d.via === 'external' ? '外部试听' : '本地试听') : '', d.note].filter(Boolean).join(' · '))}</p>`).join('')}</details>` : ''}</article>`;
  }
  function listening(c, r) {
    const formal = c.formal(),
      state = G.voiceStatus(c.p, formal || r, c.idx),
      a = state.plan;
    const history = G.hearings(c.idx, r);
    return `<section class="gw-media"><div class="gw-heading"><h3>${esc(a?.character || '配音台本')} ${a?.expected ? ' · 预计 ' + a.expected / 1000 + ' 秒' : ''}</h3>
   ${badge(state.message, state.ok ? 'gw-ok' : 'gw-warn')}</div>${formal && formal !== r ? `<p class="gw-warn">采用状态对应正式稿 ${stamp(formal)}，本次登记将使用 ${stamp(r)}。</p>` : ''}
   ${a && a.revisionId !== r.id ? `<p>表演要求来自 ${stamp(c.idx.revisions.get(a.revisionId))}，请核对后再使用。</p>` : ''}
   ${actions(btn('voice-script', a ? '编辑台本' : '填写台本', '', a ? '' : 'gw-primary'), btn('register-take', '登记录音', '', a ? 'gw-primary' : ''))}
   ${a ? details(a) : '<p>可先登记外部文件或本地录音，完成台本后再决定是否采用。</p>'}
   <div class="gw-heading"><h3>候选录音 · ${state.rows.length}</h3></div>
   ${
     state.rows
       .slice()
       .reverse()
       .map((v) => takeCard(c, v, state, history))
       .join('') || '<small>暂未登记录音</small>'
   }</section>`;
  }
  function sheet(c, kind) {
    const scope = P.channels(c);
    const rows = G.productionRows(c.p, {
      lang: c.s.prodLanguage,
      entryIds: scope.map((r) => r.entryId),
      channels: scope.map(G.track)
    });
    check(rows.length > 1, '当前范围内还没有配音台本');
    const xlsx = kind === 'xlsx';
    if (xlsx)
      check(
        !rows.some((row) => row.some((v) => String(v).length > 32767)),
        '单元格超过 Excel 字数上限，请用 CSV'
      );
    c.host.download(
      '配音制作表.' + kind,
      xlsx
        ? K.output.xlsx(rows, '配音制作表')
        : '\uFEFF' +
            G.tableText(
              rows.map((row) => row.map(G.safeCell)),
              ','
            ),
      xlsx ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' : 'text/csv;charset=utf-8'
    );
  }
  G.plugins.push({
    setup(c) {
      Object.assign(c.handlers, {
        'voice-script': () => script(c, c.r),
        'register-take': () => register(c, c.r),
        'relink-take': (id) => register(c, c.r, c.idx.takes.get(id)),
        listen: (id) => listen(c, id),
        'production-sheet': (kind) => sheet(c, kind)
      });
    }
  });
  G.listening = listening;
})();

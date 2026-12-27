'use strict';
(() => {
  const G = window.GW,
    P = G.production,
    { check } = G;
  const {
    esc,
    btn,
    attrs,
    actions,
    area,
    grid,
    input,
    select,
    box,
    fieldData,
    badge,
    dialog,
    stamp,
    when,
    title,
    empty
  } = G.ui;
  const clock = (ms) => G.clockTime(ms).replace(/^00:/, '');
  const seconds = (ms) =>
    (ms / 1000).toLocaleString('en-US', { useGrouping: false, maximumFractionDigits: 3 });
  function rail(cues, chosen = -1, action = 'seek-cue') {
    const duration = cues.reduce((n, v) => Math.max(n, v.end), 1);
    const lanes = [];
    const bars = cues
      .map((v, i) => {
        let lane = lanes.findIndex((end) => end <= v.start);
        if (lane < 0) lane = lanes.length;
        lanes[lane] = v.end;
        const label = i + 1 + ' · ' + clock(v.start) + ' · ' + v.text;
        return btn(
          action,
          '' + (i + 1),
          i,
          'gw-segment',
          `aria-label="${esc(label)}" title="${esc(label)}" aria-pressed="${i === chosen}" style="inset-inline-start:${(100 * v.start) / duration}%;width:${(100 * (v.end - v.start)) / duration}%;top:${lane * 26}px"`
        );
      })
      .join('');
    return `<div class="gw-ruler"><div><span>00:00</span><span>${clock(Math.round(duration / 2))}</span><span>${clock(duration)}</span></div>
   <div class="gw-rail" style="height:${lanes.length * 26}px">${bars}<i hidden data-playhead data-span="${duration}"></i></div></div>`;
  }
  function list(cues, chosen = -1, action = 'seek-cue') {
    return cues
      .map(
        (v, i) => `<button type="button" ${attrs(action, i)} class="gw-cue" aria-pressed="${chosen === i}">
   <span>${i + 1}</span><span class="gw-time">${clock(v.start)} – ${clock(v.end)}</span>
   <span dir="auto"><small>${esc([v.speaker || G.soundKinds[v.kind], v.role, v.simultaneous ? '同时发声' : '', v.accessible ? '无障碍' : ''].filter(Boolean).join(' · '))}</small>${esc(v.text)}</span></button>`
      )
      .join('');
  }
  const issues = (track) =>
    G.captionIssues(track)
      .map((a) => `<p class="gw-${a.level}">${esc(a.message)}</p>`)
      .join('');
  function timeline(c, r) {
    const idx = c.idx,
      formal = c.formal(),
      status = G.captionStatus(c.p, formal || r, idx),
      { track, last } = status;
    const create = btn('edit-track', '编排字幕', '', 'gw-primary'),
      load = btn('subtitle-import', '导入到本条', r.id);
    if (!track)
      return empty(
        '还没有时间轴',
        '从正文逐行编排，或先查看 SRT、VTT 文件与台本的差异。',
        actions(create, load)
      );
    const source = idx.revisions.get(track.revisionId),
      v = idx.takes.get(track.takeId);
    const current = track.revisionId === r.id;
    const history = G.related(idx, 'captionChecks', r.entryId).filter((a) => a.trackId === track.id);
    const old = last && !last.revoke && (!current || status.pending || !status.ok);
    const check =
      source === formal
        ? btn('check-time', status.pending ? '核对新时间轴' : '核对时间轴', '', 'gw-primary')
        : btn('review', '审阅字幕正文', source.id, 'gw-primary');
    return `<section class="gw-media"><div class="gw-heading"><h3>${esc(track.name)} · ${stamp(source)} · ${track.cues.length} 段</h3>
    ${badge(status.message, status.ok && !status.pending ? 'gw-ok' : 'gw-warn')}</div>
    ${!current ? actions(badge('时间轴对应 ' + stamp(source) + '，上方正查看 ' + stamp(r), 'gw-warn'), btn('open-channel', '查看 ' + stamp(source), source.id)) : ''}
    ${actions(
      btn('edit-track', current ? '编辑时间轴' : '按 ' + stamp(r) + ' 重排'),
      load,
      check,
      btn('subtitle-copy', '工作稿 SRT', 'srt'),
      btn('subtitle-copy', '工作稿 VTT', 'vtt')
    )}
    ${v ? `<div class="gw-player"><small>${v.mediaId ? esc(v.fileName) : '外部录音 · ' + esc(v.fileName)} · ${seconds(v.duration)} 秒</small>${v.mediaId ? P.player(idx, v) : ''}</div>` : ''}
    ${rail(track.cues)}${issues(track)}<div class="gw-cues">${list(track.cues)}</div>
    ${old ? `<p class="gw-warn">保留 ${stamp(idx.revisions.get(last.revisionId))} 的核对记录。新时间轴需要另行核对。</p>` : ''}
    ${
      history.length
        ? `<details class="gw-time-log"><summary>核对历史 · ${history.length}</summary>
    ${!last.revoke ? btn('revoke-time', '撤回时间轴核对', '', 'gw-danger') : ''}
    ${history
      .reverse()
      .map(
        (
          a
        ) => `<details><summary>${esc([a.revoke ? '撤回' : '核对', stamp(idx.revisions.get(a.revisionId)), a.by, when(a.at)].join(' · '))}</summary><p>${esc(a.note)}</p>
    ${a.value.cues.map((v) => `<p>${clock(v.start)} – ${clock(v.end)}　${esc(v.speaker)} ${esc(v.text)}</p>`).join('')}</details>`
      )
      .join('')}</details>`
        : ''
    }</section>`;
  }
  function bindTimeline(c) {
    if (c.s.production !== 'captions') return;
    const root = c.stage,
      audio = root.querySelector('audio'),
      head = root.querySelector('[data-playhead]');
    if (!audio || !head) return;
    const track = P.expected(c.idx, c.r, 'captions');
    const controls = [...root.querySelectorAll('[data-gw=seek-cue]')];
    audio.ontimeupdate = () => {
      const ms = audio.currentTime * 1000;
      head.hidden = false;
      head.style.left = Math.min(100, (ms * 100) / Number(head.dataset.span)) + '%';
      for (const el of controls) {
        const v = track.cues[+el.dataset.key];
        el.setAttribute('aria-pressed', String(v.start <= ms && ms < v.end));
      }
    };
  }
  function seek(c, i) {
    const track = P.expected(c.idx, c.r, 'captions'),
      cue = track.cues[+i];
    for (const el of c.stage.querySelectorAll('[data-gw=seek-cue]'))
      el.setAttribute('aria-pressed', String(el.dataset.key === i));
    const audio = c.stage.querySelector('audio');
    if (audio) {
      audio.currentTime = cue.start / 1000;
      audio.ontimeupdate();
    } else if (!track.takeId) c.toast('编辑时间轴可关联录音');
  }
  function initial(r, prior, speaker) {
    const rows = [];
    let start = 0;
    const lines = r.text.split(/(\n+)/);
    for (let i = 0; i < lines.length; i += 2) {
      if (!lines[i]) continue;
      const old = prior?.cues[rows.length];
      const end = start + Math.max(1800, [...lines[i]].length * 130);
      const sound = /^[［【\[][^］】\]]+[］】\]]$/.test(lines[i]);
      const cue = {
        id: G.id('cue'),
        speaker: sound ? '' : speaker || '',
        start,
        end,
        kind: sound ? 'sound' : 'speech',
        accessible: sound,
        ...old,
        before: rows.length ? lines[i - 1] : '',
        text: lines[i]
      };
      start = cue.end + 200;
      rows.push(cue);
    }
    return G.readCues(rows);
  }
  function cueEditor(v, i, n) {
    const before = [
      ['', '紧接上段'],
      ['\n', '另起一行'],
      [' ', '空格']
    ];
    if (!before.some((a) => a[0] === v.before)) before.push([v.before, '保留原间隔']);
    return `<div class="gw-cue-title"><h3>第 ${i + 1} 段 <small>/ ${n}</small></h3>${actions(btn('choose-cue', '上一段', i - 1, '', i ? '' : 'disabled'), btn('choose-cue', '下一段', i + 1, '', i + 1 < n ? '' : 'disabled'))}</div>
   <div class="gw-times">${
     input('start', '开始', clock(v.start), 'required') +
     input('end', '结束', clock(v.end), 'required') +
     input(
       'duration',
       '持续秒数',
       seconds(v.end - v.start),
       'type="number" min="0.001" step="0.001" required'
     )
   }</div>
   ${area('text', '字幕正文', v.text, 'rows="3" required dir="auto"')}
   ${actions(btn('split-cue', '从光标处拆分'), btn('merge-cue', '合并下一段', '', '', i + 1 < n ? '' : 'disabled'), btn('append-cue', '插入一段'), btn('delete-cue', '移除此段', '', 'gw-danger', n > 1 ? '' : 'disabled'))}
   ${grid(input('speaker', '角色或声音来源', v.speaker), input('role', '说话人标识', v.role), select('kind', '声音类型', Object.entries(G.soundKinds), v.kind), select('before', '与上段衔接', before, v.before, i ? '' : 'disabled'), box('simultaneous', '多人同时发声', '1', v.simultaneous), box('accessible', '无障碍字幕', '1', v.accessible))}`;
  }
  function edit(c, r) {
    const idx = c.idx,
      old = P.expected(idx, r, 'captions'),
      entryId = r.entryId;
    const swap = old && old.revisionId !== r.id;
    const buf = P.draft(c, r, 'captions');
    if (!buf) return;
    const takes = G.related(idx, 'takes', entryId);
    let cues = !old || swap ? initial(r, old, c.e.speaker) : old.cues,
      selected = 0;
    const recovered = buf.saved?.fields.find(([k]) => k === 'timeline')?.[1];
    if (recovered) {
      const state = JSON.parse(recovered);
      cues = state.cues;
      selected = state.selected;
    }
    const track = (d) => ({
      entryId,
      revisionId: r.id,
      name: d.name,
      takeId: d.takeId,
      rate: Number(d.rate),
      minimumGap: Number(d.minimumGap),
      cues
    });
    dialog({
      title: '编排字幕 · ' + stamp(r) + ' · ' + title(c.e, idx),
      wide: true,
      explicit: true,
      submit: '保存时间轴',
      content:
        (swap
          ? `<p class="gw-warn">已按 ${stamp(r)} 的正文重新分行，沿用可对应的时间。保存会替换工作中的时间轴，保留历次核对记录。</p>`
          : '') +
        grid(
          input('name', '时间轴名称', old?.name || title(c.e, idx), 'required'),
          select(
            'takeId',
            '关联录音',
            [
              ['', '暂不关联'],
              ...takes.map((v) => [v.id, v.lang + ' · ' + v.fileName + ' · ' + seconds(v.duration) + ' 秒'])
            ],
            old?.takeId
          )
        ) +
        `<div data-clip></div><div data-rail>${rail(cues, selected, 'choose-cue')}</div>
    <div class="gw-time-edit"><div data-cues>${list(cues, selected, 'choose-cue')}</div><div data-selected>${cueEditor(cues[selected], selected, cues.length)}</div></div>
    <div data-issues aria-live="polite"></div>
    <details><summary>间隔与阅读速度</summary>${grid(
      input(
        'minimumGap',
        '建议最短间隔（毫秒）',
        old?.minimumGap ?? 80,
        'type="number" step="1" min="0" required'
      ),
      input(
        'rate',
        '建议阅读速度上限（字/秒）',
        old?.rate ?? 10,
        'type="number" min="0.01" max="1000" step="any" required'
      )
    )}</details>
    <small data-alter>改动正文会另建待审稿。只调整时间或断句，保留原正文版本。</small><input type="hidden" name="timeline">`,
      setup(form, el, fail) {
        const get = (s) => form.querySelector(s),
          field = (k) => form.elements.namedItem(k);
        const capture = () => {
          field('timeline').value = JSON.stringify({ cues, selected });
          buf.capture(form);
        };
        function setPlayer() {
          const target = get('[data-clip]'),
            v = idx.takes.get(field('takeId').value);
          target.innerHTML =
            v?.mediaId && !G.missingAudio(idx, v)
              ? P.player(idx, v)
              : v
                ? '<small>素材未关联，可在配音制作中核对文件。</small>'
                : '';
          P.loadPlayer(target, idx);
        }
        function read() {
          const d = fieldData(form),
            v = cues[selected];
          const cue = {
            ...v,
            speaker: d.speaker,
            role: d.role,
            kind: d.kind,
            accessible: !!d.accessible,
            simultaneous: !!d.simultaneous,
            text: d.text,
            before: d.before ?? '',
            start: G.timeMs(d.start),
            end: G.timeMs(d.end)
          };
          cues = G.readCues(cues.map((row, i) => (selected === i ? cue : row)));
          return d;
        }
        function refresh(redraw) {
          const d = fieldData(form);
          get('[data-issues]').innerHTML = issues(track(d));
          get('[data-rail]').innerHTML = rail(cues, selected, 'choose-cue');
          const col = get('[data-cues]'),
            top = col.scrollTop;
          col.innerHTML = list(cues, selected, 'choose-cue');
          col.scrollTop = top;
          const changed = G.scriptText(cues) !== r.text;
          get('[data-alter]').textContent = changed
            ? '正文已改变。保存会新建待审稿，保留原批准版。'
            : '当前断句与正文一致。保存后仍需核对时间轴。';
          get('[data-gw=submit]').textContent = changed ? '保存并送审正文' : '保存时间轴';
          if (redraw) {
            get('[data-selected]').innerHTML = cueEditor(cues[selected], selected, cues.length);
            const row = col.querySelector('[aria-pressed=true]');
            if (
              row.offsetTop < col.scrollTop ||
              row.offsetTop + row.offsetHeight > col.scrollTop + col.clientHeight
            )
              col.scrollTop = row.offsetTop;
            const audio = get('audio');
            if (audio) audio.currentTime = cues[selected].start / 1000;
          }
        }
        buf.restore(form);
        setPlayer();
        try {
          read();
          refresh(false);
        } catch (e) {
          fail(e);
        }
        form.addEventListener('input', (ev) => {
          const key = ev.target.name;
          try {
            if (key === 'takeId') setPlayer();
            if (key === 'duration' && Number(field(key).value) > 0) {
              field('end').value = clock(
                G.timeMs(field('start').value) + Math.round(+field(key).value * 1000)
              );
            } else if (key === 'start' || key === 'end') {
              const ms = G.timeMs(field('end').value) - G.timeMs(field('start').value);
              if (ms > 0) field('duration').value = seconds(ms);
            }
            if (!ev.isComposing) {
              read();
              refresh(false);
            }
          } catch (err) {
            get('[data-issues]').textContent = err.message;
          }
          capture();
        });
        form.addEventListener('click', (ev) => {
          const { gw, key } = ev.target.closest('button')?.dataset || {};
          if (!['choose-cue', 'split-cue', 'merge-cue', 'append-cue', 'delete-cue'].includes(gw)) return;
          try {
            if (gw === 'delete-cue') {
              check(cues.length > 1, '至少保留一段');
              cues = cues.filter((v, i) => i !== selected);
              if (!selected) cues[0] = { ...cues[0], before: '' };
              selected = Math.min(selected, cues.length - 1);
            } else {
              read();
              if (gw === 'choose-cue') selected = Number(key);
              if (gw === 'split-cue') {
                const a = cues[selected],
                  at = field('text').selectionStart;
                const time = a.start + Math.round(((a.end - a.start) * at) / a.text.length);
                cues = G.splitCue(cues, selected, at, time);
                selected++;
              } else if (gw === 'merge-cue') cues = G.mergeCues(cues, selected);
              else if (gw === 'append-cue') {
                const a = cues[selected],
                  start = a.end + 100;
                const added = { ...a, id: G.id('cue'), text: '', start, end: start + 1800, before: '\n' };
                cues = [...cues.slice(0, selected + 1), added, ...cues.slice(selected + 1)];
                selected++;
              }
            }
            refresh(true);
            capture();
            get('.gw-error').hidden = true;
            if (gw === 'append-cue') field('text').focus();
          } catch (e) {
            fail(e);
          }
        });
        form.collect = read;
      },
      save(d, form) {
        form.collect();
        let result;
        c.change(
          (t) => {
            result = G.captionTrack(t, track(d), { by: c.by });
          },
          '已保存字幕时间轴',
          false
        );
        buf.clear();
        P.open(c, c.idx.revisions.get(result.revisionId));
      }
    });
  }

  function verify(c, revoke = false) {
    const track = P.expected(c.idx, c.r, 'captions'),
      seen = G.captionSeen(c.p, track, c.idx);
    const label = revoke ? '撤回字幕核对' : '核对字幕时间轴';
    const notes = G.captionIssues(track);
    dialog({
      title: label,
      explicit: true,
      submit: revoke ? '撤回核对' : '确认时间轴',
      content:
        `<p>${esc(track.name)} · ${stamp(c.idx.revisions.get(track.revisionId))} · ${track.cues.length} 段</p>` +
        issues(track) +
        input('by', '核对人', c.by, 'required') +
        area(
          'note',
          revoke ? '撤回原因' : notes.length ? '接受间隔或阅读速度提示的理由' : '核对意见',
          '',
          revoke || notes.length ? 'required' : ''
        ),
      save(d) {
        c.change(
          (t) => G.signCaptions(t, track.id, { ...d, seen, revoke }),
          revoke ? '已撤回时间轴核对' : '已核对时间轴'
        );
      }
    });
  }
  function subtitleFile(c, id) {
    const r = c.idx.revisions.get(id);
    dialog({
      title: r ? '导入字幕 · ' + title(c.e, c.idx) : '导入新字幕',
      submit: '预览差异',
      content:
        input('file', 'SRT 或 WebVTT 文件 · UTF-8', '', 'required type="file" accept=".srt,.vtt"') +
        (r
          ? `<p>${esc(P.descriptor(c, r))} · 同一语言和表达已有时间轴时，需逐项核对差异。</p>`
          : select(
              'lang',
              '语言',
              G.activeLanguages(c).map((v) => [v.id, v.name]),
              c.lang
            )) +
        '<p>新正文进入待审。文件中的时间和说话人将作为待核对的资料。</p>',
      async save(d, form, el) {
        const before = c.w,
          raw = await d.file.text();
        if (!el.open) return false;
        check(before === c.w, '工程已变化，请再次打开文件');
        const packet = G.subtitleDocument(c.p, raw, {
          entryId: r?.entryId,
          variant: r?.variant,
          name: d.file.name,
          lang: r?.lang || d.lang
        });
        window.WorkspaceIO.openData(packet);
      }
    });
  }
  G.plugins.push({
    setup(c) {
      Object.assign(c.handlers, {
        'edit-track': () => edit(c, c.r),
        'check-time': () => verify(c),
        'revoke-time': () => verify(c, true),
        'seek-cue': (i) => seek(c, i),
        'subtitle-import': (id) => subtitleFile(c, id),
        'subtitle-copy': (format) => {
          const track = P.expected(c.idx, c.r, 'captions'),
            text = G.subtitleText(track, format);
          c.host.download(
            '工作稿-' + track.name.replace(/[\\/:*?"<>|]/g, '-') + '.' + format,
            text,
            format === 'vtt' ? 'text/vtt;charset=utf-8' : 'text/plain;charset=utf-8'
          );
        }
      });
    }
  });
  Object.assign(G, { timeline, bindTimeline });
})();

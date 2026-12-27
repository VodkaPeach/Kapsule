'use strict';
(() => {
  const G = window.GW;
  const {
    esc,
    btn,
    box,
    actions,
    dialog,
    title,
    input,
    select,
    area,
    grid,
    values,
    stamp,
    status,
    empty,
    when,
    read,
    store,
    options
  } = G.ui;
  const prefs = () => read('manuscript-style', { font: 18, spacing: 1.95, width: 700 });
  const key = (c, k) =>
    'writing.manuscript.' +
    (c.lang === c.w.language && c.s.variant === 'default' ? k : JSON.stringify([k, c.lang, c.s.variant]));
  const get = (c) => c.idx.manuscripts.get(c.s.chapter);
  function part(c, k) {
    return get(c)?.parts.find((v) => v.entryId === k);
  }
  function active(c) {
    const row = get(c);
    if (row && !row.parts.some((v) => v.entryId === c.s.id) && c.s.id) {
      c.s.chapter = '';
      return;
    }
    return row;
  }
  function line(c, k) {
    const e = c.idx.entries.get(k),
      r = G.working(c.idx, k, c.lang, c.s.variant),
      saved = c.host.drafts.get(key(c, k));
    const current = saved && !G.conflict(c, saved) ? saved.pending : null;
    return {
      e,
      r,
      dirty: !!current,
      speaker: current?.speaker ?? e.speaker,
      direction: current?.direction ?? part(c, k)?.direction ?? '',
      text: current?.text ?? r?.text ?? ''
    };
  }
  function count(text) {
    const n = [...text.replace(/\s/g, '')].length,
      paragraphs = text.split(/\n+/).filter((v) => v.trim()).length;
    return n + ' 字 · ' + paragraphs + ' 段 · 约 ' + Math.max(1, Math.ceil(n / 400)) + ' 分钟';
  }
  function save(c, keys, submit = false, redraw = true) {
    const changed = keys.map((k) => c.host.drafts.get(key(c, k))).filter(Boolean);
    if (submit) G.check(line(c, keys[0]).text.trim(), '请先填写正文');
    if (!changed.length) {
      if (submit) {
        const r = line(c, keys[0]).r;
        G.check(r, '请先填写正文');
        if (c.idx.status(r) === 'draft')
          c.change(
            (t) => t.review(r.id, 'submit', { by: c.by || '本机作者', seen: G.seen(c.p, r.id) }),
            '已送审',
            false
          );
        c.resetQueue?.();
        c.s.reviewList = false;
        c.s.query = {};
        c.handlers.review(r.id);
      } else if (redraw) c.toast('正文没有新改动');
      return;
    }
    let last = '';
    c.change(
      (t) => {
        for (const d of changed) {
          G.check(!G.conflict(c, d), '原稿有变动，请从本地编辑草稿核对');
          const { entryId, chapter, baseId, pending } = d;
          const e = t.idx.entries.get(entryId),
            r = t.idx.revisions.get(baseId);
          if (e.speaker !== pending.speaker) t.entry({ id: entryId, speaker: pending.speaker });
          const m = t.idx.manuscripts.get(chapter);
          if (m)
            G.manuscript(t, {
              id: chapter,
              parts: m.parts.map((v) => (v.entryId === entryId ? { ...v, direction: pending.direction } : v))
            });
          if (pending.text !== (r?.text || ''))
            last = t.revise(entryId, pending.text, {
              baseId,
              lang: d.lang,
              variant: d.variant,
              author: c.by,
              submit,
              draft: !submit && !t.idx.formal(entryId, d.lang, d.variant)
            }).id;
          else if (submit && r) {
            if (t.idx.status(r) === 'draft')
              t.review(r.id, 'submit', { by: c.by || '本机作者', seen: G.seen(t.project, r.id, t.idx) });
            last = r.id;
          }
        }
      },
      '已保存 ' + changed.length + ' 处改动',
      false
    );
    for (const d of changed) c.host.drafts.remove(d.key);
    if (submit && last) {
      c.resetQueue?.();
      c.s.query = {};
      c.handlers.review(last);
    } else if (redraw) {
      c.s.revision = '';
      c.draw();
    }
  }
  function chapterForm(c, existing) {
    const row = existing ? get(c) : null,
      previous = new Set(row?.parts.map((v) => v.entryId));
    const selected = c.selected.size ? c.selected : new Set([c.s.id]);
    const all = c.w.entries.filter((e) => !e.archived);
    dialog({
      title: row ? '编辑篇章' : '新建篇章',
      content:
        grid(
          input('name', '篇章名', row?.name, 'required maxlength="200"'),
          select(
            'mode',
            '写作方式',
            [
              ['long', '长文'],
              ['dialogue', '对白']
            ],
            row?.mode || 'long'
          )
        ) +
        `<fieldset><legend>条目顺序只用于写作与阅读</legend><div class="gw-options">${all.map((e) => box('parts', title(e, c.idx), e.id, row ? previous.has(e.id) : selected.has(e.id))).join('') || '将创建空白首段。'}</div></fieldset>`,
      save(data, form) {
        const wanted = new Set(values(form, 'parts'));
        const parts = row ? row.parts.filter((v) => wanted.delete(v.entryId)) : [];
        for (const k of wanted) parts.push({ entryId: k });
        let chapter;
        c.change(
          (t) => {
            if (!parts.length)
              parts.push({
                entryId: t.entry({
                  title: data.name,
                  category: data.mode === 'dialogue' ? '角色与对话' : '世界观与叙事'
                }).id
              });
            chapter = G.manuscript(t, {
              id: row?.id || G.id('chapter'),
              name: data.name,
              mode: data.mode,
              parts
            });
          },
          '',
          false
        );
        c.s.chapter = chapter.id;
        c.s.reading = false;
        c.choose(chapter.parts[0].entryId);
        c.go('write');
      }
    });
  }
  function insert(c, k) {
    const m = get(c);
    if (!m) return chapterForm(c);
    let e;
    c.change(
      (t) => {
        const parts = m.parts.slice(),
          i = k ? parts.findIndex((v) => v.entryId === k) : parts.length - 1;
        e = t.entry({
          folder: c.e?.folder || '',
          category: m.mode === 'dialogue' ? '角色与对话' : '世界观与叙事',
          speaker: m.mode === 'dialogue' ? c.e?.speaker || '' : ''
        });
        parts.splice(i + 1, 0, { entryId: e.id });
        G.manuscript(t, { id: m.id, parts });
      },
      '',
      false
    );
    c.choose(e.id);
    c.s.reading = false;
    c.draw();
    focus(c, e.id);
  }
  function focus(c, k) {
    const el = c.stage.querySelector(`[data-page-id="${CSS.escape(k)}"] textarea`);
    if (el) {
      el.focus();
      el.scrollIntoView({ block: 'nearest' });
    }
  }
  function reshape(c, k, join) {
    const m = get(c),
      i = m.parts.findIndex((v) => v.entryId === k);
    const targets = m.parts.slice(i, i + (join ? 2 : 1)),
      caret = c.s.caret;
    G.check(
      !targets.some((v) => c.host.drafts.get(key(c, v.entryId))),
      '请先保存涉及的正文，再核对拆分或合并范围'
    );
    const rows = targets.map((v) => line(c, v.entryId));
    const [a, b] = rows;
    G.check(a?.r && (!join || b?.r), '请先保存原稿');
    const offset = caret?.id === k ? caret.start : 0;
    if (!join) G.check(offset > 0 && offset < a.text.length, '请先把光标放在两句之间');
    const result = join
      ? a.text + (m.mode === 'long' ? '\n' : '') + b.text
      : a.text.slice(0, offset) + '\n↳ ' + a.text.slice(offset);
    const before = c.w;
    dialog({
      title: join ? '合并相邻两段' : '在光标处拆分',
      explicit: true,
      content:
        rows
          .map(
            ({ e, r }) =>
              `<div class="gw-history"><b>${esc(title(e, c.idx))} · ${stamp(r)} · ${status(c.idx, r)}</b><p>${esc(r.text)}</p><small>${esc(
                c.idx
                  .positions(e.id)
                  .map((u) => u.name)
                  .join('、')
              )}</small>${G.mediaImpact?.(c, e.id) || ''}</div>`
          )
          .join('') +
        `<h3>改稿预览</h3><div class="gw-prose">${esc(result)}</div><p>新稿需要审核，旧正式稿和原有位置继续保留。${join ? '下一句将从阅读顺序移出，文案库仍可查看。' : ''}</p>`,
      submit: '确认并送审',
      save() {
        G.check(c.w === before, '篇章已变化，请重新预览');
        c.change((t) => (join ? G.joinParts(t, m.id, i, c.by) : G.split(t, m.id, i, offset, c.by)));
      }
    });
  }

  function style(c) {
    const v = prefs();
    dialog({
      title: '阅读排版',
      content: grid(
        input('font', '字号', v.font, 'type="number" min="13" max="36" required'),
        input('spacing', '行距倍数', v.spacing, 'type="number" min="1.2" step=".05" max="3" required'),
        input('width', '阅读宽度', v.width, 'type="number" min="300" max="1200" required'),
        select(
          'theme',
          '工作台主题',
          [
            ['light', '浅色'],
            ['dark', '深色']
          ],
          document.documentElement.dataset.theme
        )
      ),
      save({ font, spacing, width, theme }) {
        store('manuscript-style', { font: +font, spacing: +spacing, width: +width });
        const field = document.querySelector('#theme');
        field.value = theme;
        field.dispatchEvent(new Event('change'));
        c.draw();
      }
    });
  }
  function show(c, k) {
    const m = c.idx.manuscripts.get(k);
    c.s.chapter = k;
    c.choose(m?.parts[0]?.entryId || c.s.id);
    c.s.page = 0;
    c.s.reading = false;
    c.go('write');
  }
  function render(c) {
    const m = active(c),
      { s, idx } = c,
      dialogue = m?.mode === 'dialogue';
    const all = m?.parts || (c.e ? [{ entryId: c.e.id }] : []),
      i = all.findIndex((v) => v.entryId === s.id);
    const current = all[Math.max(0, i)],
      reading = s.reading;
    if (current && !c.e) c.choose(current.entryId);
    const chosen = dialogue ? G.page(c, all) : current ? [current] : [];
    const v = prefs();
    const toolbar =
      `<div class="gw-heading">${btn('aside', '目录', 'left', 'gw-mobile')}
        <select aria-label="篇章" name="chapter">${options([['', '当前条目'], ...c.w.manuscripts.map((o) => [o.id, o.name])], m?.id || '')}</select>
        ${btn('new-chapter', '新建篇章')}${m ? btn('chapter-settings', '篇章设置') : ''}<span class="gw-spacer"></span>
        ${btn('reading', reading ? '继续编辑' : '连读')}${btn('reading-style', '排版')}
        ${!reading && chosen.length ? btn('save-text', '保存版本', '', 'gw-primary') : ''}</div>` +
      (current
        ? `<div class="gw-bar">${
            !dialogue && m
              ? select(
                  'part',
                  '章节',
                  all.map((v, i) => [v.entryId, i + 1 + ' · ' + title(idx.entries.get(v.entryId), idx)]),
                  current.entryId
                )
              : ''
          }
        ${m ? btn('insert-line', dialogue ? '＋ 下一句' : '＋ 新章节', current.entryId) : ''}${btn('replace-page', '查找替换')}${btn('send-page', '送审当前稿')}
        ${btn('ai-task', 'AI 任务')}${G.pluginTools?.(c) || ''}${G.plugins.map((p) => p.writeTools?.(c) || '').join('')}</div>`
        : '');
    if (!chosen.length)
      return {
        toolbar,
        body: empty(
          '新建篇章或选择文案',
          '可以连续写日志、信件，也可以按人物编排对白。',
          actions(btn('new-chapter', '新建篇章'), btn('home', '选取文案'))
        )
      };
    const positions = chosen.map((v) => line(c, v.entryId));
    const html = positions
      .map(({ e, r, text, speaker, direction, dirty }, j) => {
        const index = dialogue ? j + s.page * 60 : i;
        const stats = `<small data-stat>${esc(count(text))}${dirty ? ' · 本机草稿' : r ? ' · ' + stamp(r) + ' ' + status(idx, r) : ''}</small>`;
        const speakers = `<div class="gw-speaker">${input('speaker', '说话人', speaker, 'list="gw-roles"')}${input('direction', '表演说明', direction, 'placeholder="不向玩家展示"')}</div>`;
        const value = reading
          ? `<div class="gw-prose">${esc(text)}</div>`
          : area('writing', '正文', text, `rows="${dialogue ? 2 : 12}" aria-label="正文 ${index + 1}"`);
        const notes = m
          ? actions(
              btn('move-up', '↑', e.id, '', index <= 0 ? 'disabled aria-label="上移"' : 'aria-label="上移"'),
              btn(
                'move-down',
                '↓',
                e.id,
                '',
                index >= all.length - 1 ? 'disabled aria-label="下移"' : 'aria-label="下移"'
              ),
              btn('split', '拆分', e.id),
              index < all.length - 1 ? btn('join', '合并下一段', e.id) : '',
              btn('insert-line', dialogue ? '插入一句' : '插入一章', e.id)
            )
          : '';
        const paragraphs =
          !dialogue && text.includes('\n')
            ? `<details class="gw-outline"><summary>段落定位</summary>${text
                .split('\n')
                .map((p, i) => (p.trim() ? btn('jump', i + 1 + ' · ' + p.trim().slice(0, 26), i) : ''))
                .join('')}</details>`
            : '';
        return `<article class="gw-page" data-page-id="${esc(e.id)}" aria-current="${s.id === e.id}">
        ${dialogue ? (reading ? `<strong>${esc(speaker || '未指定角色')}</strong>` : speakers) : `<h2>${esc(title(e, idx))}</h2>`}
        <div>${!reading ? paragraphs : ''}${value}
        ${reading ? '' : `<div class="gw-end">${stats}${notes}</div>`}</div>
        </article>`;
      })
      .join('');
    const roles = G.strings(c.w.entries.map((e) => e.speaker));
    const pager =
      !dialogue && m
        ? actions(
            i > 0 ? btn('goto-part', '上一章', all[i - 1].entryId) : '',
            i + 1 < all.length ? btn('goto-part', '下一章', all[i + 1].entryId) : ''
          )
        : G.pager(c, all);
    return {
      toolbar,
      body: `<section class="gw-manuscript ${dialogue ? 'gw-dialogue' : ''}" style="--gw-font:${+v.font}px;--gw-spacing:${+v.spacing};--gw-width:${+v.width}px">
      <datalist id="gw-roles">${options(roles)}</datalist>${html}${pager}</section>`,
      foot: dialogue ? all.length + ' 句 · 表演说明只供内部使用' : count(line(c, current.entryId).text)
    };
  }
  function setup(c) {
    const { s, stage, host } = c;
    const caret = (field) => {
      if (field.name !== 'writing') return;
      const id = field.closest('[data-page-id]')?.dataset.pageId;
      if (!id) return;
      s.caret = { id, start: field.selectionStart, end: field.selectionEnd, scroll: field.scrollTop };
    };
    function grow(el) {
      if (el) {
        el.style.height = 'auto';
        el.style.height = el.scrollHeight + 4 + 'px';
      }
    }
    function capture(page) {
      const k = page.dataset.pageId,
        { e, r } = line(c, k),
        field = page.querySelector('textarea');
      const pending = {
        text: field.value,
        speaker: page.querySelector('[name=speaker]')?.value ?? e.speaker,
        direction: page.querySelector('[name=direction]')?.value ?? ''
      };
      const prior = host.drafts.get(key(c, k));
      if (prior && G.conflict(c, prior)) {
        c.toast('原稿已改变，请核对本机草稿');
        return;
      }
      const record = {
        mode: 'manuscript',
        area: 'writing',
        key: key(c, k),
        chapter: s.chapter || '',
        entryId: k,
        title: title(e, c.idx),
        lang: c.lang,
        variant: c.s.variant,
        latest: c.idx.newest(k, c.lang, c.s.variant)?.id || '',
        baseId: r?.id || '',
        meta: window.WorkspaceIO.fingerprint(e),
        pending
      };
      if (
        r?.text === pending.text &&
        e.speaker === pending.speaker &&
        (part(c, k)?.direction || '') === pending.direction
      )
        host.drafts.remove(record.key);
      else host.drafts.put(record);
      caret(field);
      grow(field);
      page.querySelector('[data-stat]').textContent = count(field.value) + ' · 本机草稿';
      c.foot.querySelector('span').textContent = count(field.value);
      c.updatePreview?.(field.value);
    }
    c.actions.addEventListener('change', (ev) => {
      if (ev.target.name === 'chapter') show(c, ev.target.value);
      if (ev.target.name === 'part') c.handlers['goto-part'](ev.target.value);
    });
    stage.addEventListener('focusin', (ev) => {
      const page = ev.target.closest('[data-page-id]');
      if (!page) return;
      const k = page.dataset.pageId;
      if (k !== s.id) {
        const add = c.actions.querySelector('[data-gw="insert-line"]');
        if (add) add.dataset.key = k;
        c.choose(k);
        c.right.innerHTML = G.inspector(c);
        c.updatePreview?.(page.querySelector('textarea')?.value);
        for (const el of stage.querySelectorAll('[data-page-id]'))
          el.setAttribute('aria-current', el === page);
      }
    });
    stage.addEventListener('input', (ev) => {
      const page = ev.target.closest('[data-page-id]');
      if (page && page.querySelector('textarea')) capture(page);
    });
    stage.addEventListener(
      'select',
      (ev) => {
        if (s.view === 'write') {
          caret(ev.target);
          c.remember();
        }
      },
      true
    );
    stage.addEventListener('keydown', (ev) => {
      if (s.view !== 'write' || ev.isComposing || ev.keyCode === 229) return;
      if ((ev.ctrlKey || ev.metaKey) && ev.key === 'Enter') {
        ev.preventDefault();
        if (!K.canEdit('writing')) return;
        if (get(c)?.mode === 'dialogue') insert(c, s.id);
        else save(c, [s.id]);
      }
    });

    function move(k, offset) {
      const m = get(c),
        i = m.parts.findIndex((v) => v.entryId === k);
      c.change((t) => G.arrange(t, m.id, i, i + offset));
      focus(c, k);
    }
    Object.assign(c.handlers, {
      'new-chapter': () => chapterForm(c, false),
      'chapter-settings': () => chapterForm(c, true),
      'save-text': () => save(c, get(c)?.parts.map((v) => v.entryId) || [s.id]),
      'send-page': () => save(c, [s.id], true),
      'insert-line': (k) => insert(c, k),
      'replace-page': () => {
        G.check(!host.drafts.get(key(c, s.id)), '请先保存当前编辑版本，再进行替换');
        G.replaceText(c, c.e);
      },
      'move-up': (k) => move(k, -1),
      'move-down': (k) => move(k, 1),
      split: (k) => reshape(c, k, false),
      join: (k) => reshape(c, k, true),
      'reading-style': () => style(c),
      reading: () => {
        s.reading = !s.reading;
        c.draw();
      },
      manuscript: (k) => show(c, k),
      'goto-part': (k) => {
        c.choose(k);
        stage.scrollTop = 0;
        c.draw();
      },
      jump: (k) => {
        const field = stage.querySelector('textarea');
        if (!field) return;
        const start = field.value
          .split('\n')
          .slice(0, +k)
          .reduce((n, v) => n + v.length + 1, 0);
        field.focus();
        field.setSelectionRange(start, start);
        stage.scrollTop =
          field.offsetTop + field.scrollHeight * (start / Math.max(1, field.value.length)) - 80;
      }
    });
    c.writeField = () => stage.querySelector(`[data-page-id="${CSS.escape(s.id)}"] textarea`);
    c.growText = grow;
  }
  function bind(c) {
    for (const field of c.stage.querySelectorAll('[name=writing]')) c.growText(field);
    const pos = c.s.caret,
      field = c.writeField();
    if (pos?.id === c.s.id && field) {
      field.setSelectionRange(pos.start, pos.end);
      field.scrollTop = pos.scroll;
    }
  }
  G.resumeText = (c, d) => {
    if (d.mode !== 'manuscript') return false;
    c.s.chapter = d.chapter;
    c.s.variant = d.variant || 'default';
    c.s.language = d.lang || '';
    c.s.reading = false;
    c.go('write', d.entryId);
    focus(c, d.entryId);
    return true;
  };
  G.discardText = (c, d) => {
    c.host.drafts.remove(d.key);
    c.draw();
  };
  G.plugins.push({
    setup,
    leave(c) {
      if (c.s.view === 'write') c.host.drafts.flush();
    },
    sidebar: (c) =>
      c.w.manuscripts.length
        ? `<div class="gw-section"><h3>篇章</h3>${c.w.manuscripts.map((m) => btn('manuscript', m.name, m.id, 'gw-item')).join('')}</div>`
        : ''
  });
  G.views.write = { render, bind };
})();

'use strict';
(() => {
  const E = window.EC,
    S = E.studyUI,
    U = E.experimentUI,
    B = E.labUI,
    R = E.records,
    { esc } = K;
  const { button, line, note, header, details, choose, field, check, submit, nav } = B;
  const scopes = (task) => {
    const list = E.collections.filter((k) => task.design[k]?.length);
    return {
      total: list.reduce((n, k) => n + task.design[k].length, 0),
      labels: list.map((k) => E.labels[k] + ' ' + U.fmt(task.design[k].length)).join('、')
    };
  };
  function policies(v, t) {
    return (
      Object.entries(t.policy)
        .map(([action, rows]) =>
          !rows.length
            ? ''
            : header(S.permissionActions[action]) +
              rows
                .map((r) => note(action === 'add' ? E.labels[r] : S.permissionName(v.sc.m, { ...r, action })))
                .join('')
        )
        .join('') || note('仅接收分析文字。')
    );
  }
  function requestPanel(v, st) {
    const task = st.request;
    const list = (st.requests || [])
      .slice(0, 30)
      .map((r) =>
        line(
          button('request-open', r.name, r.id, 'ec-link') + button('request-delete', '删除', r.id, 'ec-link')
        )
      )
      .join('');
    return {
      title: task ? '任务范围' : '本机 AI 任务',
      html:
        line(S.request()) +
        (task
          ? policies(v, task) +
            header('已附资料') +
            (task.attachments
              .map((a, i) =>
                line(
                  button('request-drop-file', '移除', i, 'ec-link') +
                    esc((a.terms?.name || a.conditions?.name || '候选试算') + ' · ' + R.format(R.bytes(a)))
                )
              )
              .join('') || note('未附加实验结果。')) +
            line(button('request-attach', '选择推演结果')) +
            header('相关定义') +
            (task.design.ecDefinitions || [])
              .slice(0, 50)
              .map((r) => line(nav('ecDefinitions', r.id, r.name)))
              .join('')
          : '') +
        header('本机记录') +
        (list || note('尚无任务。'))
    };
  }
  function requestView(v, st) {
    const t = st.request;
    if (!t)
      return (
        S.hint(
          '准备 AI 任务',
          '选好资料和允许改动的范围，再将资料交给外部 AI。可以只查看分析，也可以带回结构化建议。',
          S.request()
        ) +
        (st.requests?.length
          ? header('打开本机任务') +
            st.requests.map((a) => line(button('request-open', a.name, a.id, 'ec-link'))).join('')
          : '')
      );
    const m = st.material,
      read = scopes(t);
    const isText = !m.response;
    const sample = isText
      ? ''
      : button('request-file', '导入建议 JSON') +
        '<input type="file" accept=".json,application/json" hidden data-lab-field="requestFile" aria-label="选择建议文件">' +
        (st.example ? button('request-sample', '填入本地求解示例', '', 'ec-link') : '');
    const reply = S.textarea(
      'reply',
      isText ? '粘贴外部分析' : '粘贴建议 JSON',
      st.draft,
      5,
      'data-lab-field="requestDraft" placeholder="' +
        (isText ? '仅保留在本机' : '数值工作区增量，或带来源说明的任务回填') +
        '"'
    );
    const status = st.error ? note(st.error) : '';
    const stale = st.missing || st.needsTrial || (st.changes?.length && !st.proof);
    const material = details(
      '查看资料与权限 · ' + R.format(st.size),
      policies(v, t) +
        note(read.labels) +
        S.textarea(
          'requestMaterial',
          '将要提供的全部内容',
          JSON.stringify(m, null, 2),
          8,
          'readonly data-request-material'
        )
    );
    const newest = st.proof && st.proof.at;
    return (
      '<div class="ec-request-packet">' +
      header(t.origin.name, button('request-next', '复制为新任务', '', 'ec-link')) +
      note(
        E.taskKinds[t.origin.kind] +
          ' · 第 ' +
          t.revision +
          ' 版 · ' +
          read.total +
          ' 个数值对象 · ' +
          (t.design.items || []).length +
          ' 个胶囊 · ' +
          t.attachments.length +
          ' 份附件'
      ) +
      '<p>' +
      esc(t.origin.brief) +
      '</p>' +
      status +
      material +
      line(
        button('request-copy', '复制资料') +
          button('request-download', '下载 JSON') +
          button('request-attach', '附上实验结果')
      ) +
      (st.copied ? S.textarea('copy', '请选中后复制', st.copied, 5, 'readonly') : '') +
      (st.applied
        ? '<p class="ec-note">已采纳，可通过撤销恢复原设计。</p>'
        : stale
          ? '<div class="ec-request-stale ec-warn">' +
            esc(
              st.jointWarning || st.missing ||
                '相关输入已变化 · ' +
                  (st.changes?.map((a) => a.name).join('、') || '任务版本或试算条件不同') +
                  '。请重新试算。'
            ) +
            '</div>'
          : '') +
      S.verdict(st) +
      (newest
        ? details('查看或替换回填原文', reply + line(button('request-inspect', '重新检查范围') + sample))
        : reply +
          line(
            (isText
              ? button('request-note', '保留文字说明', '', 'ec-primary')
              : button('request-inspect', '检查范围与差异', '', 'ec-primary')) + sample
          )) +
      (t.notes || [])
        .map((a) => details('外部分析 · ' + new Date(a.at).toLocaleString('zh-CN'), note(a.text)))
        .join('') +
      S.proposalView(v, st) +
      (st.changes?.length
        ? header('与任务发出时不同') +
          st.changes
            .slice(0, 20)
            .map((a) => note(a.name))
            .join('')
        : '') +
      ((t.design.ecDefinitions || []).length
        ? details(
            '前往相关定义',
            (t.design.ecDefinitions || [])
              .map((a) => line(nav('ecDefinitions', a.id, a.name, 'ec-link')))
              .join(''),
            !!st.proof
          )
        : '') +
      '</div>'
    );
  }
  function attachment(st) {
    const list = (st.runs || []).map((a) => [
      a.id,
      a.name + ' · ' + a.done + ' 次 · ' + new Date(a.created).toLocaleString('zh-CN')
    ]);
    if (st.proof) list.unshift(['proof', '当前的候选试算摘要']);
    if (st.archive && st.row) list.unshift(['result', '参数实验 · 第 ' + st.row.sample + ' 组与首选']);
    if (!list.length)
      return { title: '选择资料', html: note('尚无可附加的结果。请先运行一次批量实验或参数实验。') };
    return {
      title: '附上推演结果',
      html: submit(
        'requestAttachment',
        choose('result', '资料来源', list) +
          note('默认只带摘要。下列选项用于批量实验，可选指定样本。') +
          field('samples', '样本序号', '', 'placeholder="例如 2, 4, 13"') +
          check('checks', '附上经济检查记录', false) +
          check('detail', '附上指定样本的完整流水和种子', false) +
          note('请核对该记录的条件是否与本次任务一致。试算采用当时的条件。'),
        '添加到资料'
      )
    };
  }
  Object.assign(S, { requestView, requestPanel, attachment });
})();

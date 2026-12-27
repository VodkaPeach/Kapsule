'use strict';
window.UID.readerModule(() => {
  const U = window.UID,
    { find, check } = U;
  U.register('uiChecks', '界面检查组合', ['situations'], ['which']);
  const checkSets = { all: '画面、触控与流程', visual: '仅画面', input: '仅触控', text: '文字、字体与素材' };
  const checkAxes = {
    game: '游戏场景',
    device: '设备',
    page: '游戏页面',
    preview: '预览条件',
    language: '语言',
    input: '预览输入'
  };
  const lookups = {
    sheetRef: ['uiPlans', '界面方案'],
    gameRef: ['gameScenes', '游戏场景'],
    previewId: ['uiPreviews', '预览条件'],
    deviceRef: ['uiDevices', '设备'],
    pageId: ['uiPages', '游戏页面'],
    languageId: ['uiLanguages', '语言']
  };
  const otherFields = ['device', 'planRef', 'input', 'edition'];
  function situations(c, dimensions) {
    const defaults = {
      game: c.game?.id || '',
      device: c.settings.device || '',
      page: c.settings.page || '',
      preview: c.settings.previewId || '',
      language: U.types(c).language?.id || '',
      input: c.settings.input || 'touch'
    };
    let inputs = [{}];
    for (const key of Object.keys(checkAxes)) {
      const choices = [...new Set(dimensions[key] || [defaults[key]])];
      check(choices.length, '请至少选择一项' + checkAxes[key]);
      inputs = inputs.flatMap((o) => choices.map((value) => ({ ...o, [key]: value })));
    }
    return inputs.map((v) => ({
      sheetRef: c.sheet?.id || '',
      planRef: c.scheme?.id || '',
      gameRef: v.game,
      ...(v.device && !Object.hasOwn(U.presets, v.device) ? { deviceRef: v.device } : { device: v.device }),
      pageId: v.page,
      previewId: v.preview,
      languageId: v.language,
      input: v.input,
      rotated: dimensions.rotated ?? !!c.settings.rotated,
      ...(dimensions.growth != null ? { growth: dimensions.growth } : {}),
      ...(dimensions.edition ? { edition: dimensions.edition } : {})
    }));
  }
  const stampColors = { 错误: 1, 警告: 2, 提示: 3 };
  function checkResult(p, waivers) {
    const manual = waivers?.get(p.stamp);
    const pending = p.severity === '未验证' || p.result === '未验证';
    const severity = Object.hasOwn(stampColors, p.severity) ? p.severity : pending ? '提示' : '警告';
    const result = manual
      ? '已通过'
      : pending
        ? '未验证'
        : p.result || (severity === '提示' ? '已通过' : '未通过');
    return { ...p, severity, result, manual };
  }
  function aggregate(results) {
    return results.some((r) => r.result === '未通过')
      ? '未通过'
      : !results.length || results.some((r) => r.result === '未验证')
        ? '未验证'
        : '已通过';
  }
  function contextFor(state, v) {
    const types = { languageId: v.languageId || '' };
    if (v.growth != null) types.growth = v.growth;
    if (v.edition) types.edition = v.edition;
    const preview = find(state.uiDesign.uiPreviews, v.previewId);
    const c = U.context(state, {
      view: 'preview',
      sheet: v.sheetRef,
      plan: v.planRef,
      game: v.gameRef,
      device: v.deviceRef || v.device || '',
      page: v.pageId,
      previewId: v.previewId,
      theme: preview?.themeId,
      rotated: !!v.rotated,
      input: v.input || 'touch',
      types
    });
    if (c.scheme && U.mappingFor) c.mapping = U.mappingFor(c);
    return c;
  }
  function missingContext(state, v) {
    const errors = [];
    for (const [k, [kind, name]] of Object.entries(lookups))
      if (v[k] && !find(state.uiDesign[kind], v[k])) errors.push(name);
    if (v.planRef && !find(U.plans(state), v.planRef)) errors.push('控制方案');
    if (v.device && !Object.hasOwn(U.presets, v.device)) errors.push('预设屏幕');
    return errors;
  }
  function scenarioTitle(c) {
    const t = U.types(c);
    return [
      c.game?.name || '通用',
      c.device?.name || c.settings.device || '方案屏幕',
      c.settings.rotated ? '旋转' : '',
      U.pageOf(c, c.settings.page)?.name,
      U.preview(c).name,
      t.language?.name || t.locale,
      { touch: '触屏', keyboard: '键鼠', pad: '手柄', gamepad: '手柄' }[c.settings.input] || c.settings.input,
      t.growth ? '增长 ' + t.growth + '%' : '',
      t.edition !== 'formal' ? U.editions[t.edition] : ''
    ]
      .filter(Boolean)
      .join(' · ');
  }
  function checkSituation(state, v, which = 'all', trial, waivers) {
    const unavailable = missingContext(state, v);
    if (unavailable.length)
      return {
        title: unavailable.join('、') + '引用已移除',
        situation: v,
        result: '未验证',
        problems: [
          checkResult({
            type: '条件',
            severity: '错误',
            result: '未验证',
            message: '无法检查，' + unavailable.join('、') + '引用已移除'
          })
        ]
      };
    const c = contextFor(state, v);
    c.trial = trial;
    const rows = U.compose(c);
    const title = scenarioTitle(c);
    const decisions = waivers || new Map(c.design.uiWaivers.map((o) => [o.stamp, o.name]));
    const problems = U.inspect(c, rows)
      .filter(
        (p) =>
          which === 'all' ||
          (which === 'text'
            ? ['文字', '缺字', '变量', '字体', '素材', '素材内文案', '文案', '位置', '图片'].includes(p.type)
            : which === 'input'
              ? p.type === '触控'
              : p.type !== '触控')
      )
      .map((p) => checkResult(p, decisions));
    if (!rows.some((r) => !r.a.hidden && (r.a.hud || v.input === 'touch')))
      problems.push(checkResult({ type: '内容', message: '没有可见图层', severity: '未验证' }));
    return { title, situation: v, problems, result: problems.length ? aggregate(problems) : '已通过' };
  }
  function commonChecks(c) {
    const problems = [],
      add = (p) => problems.push(checkResult(p));
    for (const p of U.feedbackIssues(c)) add({ ...p, type: '反馈' });
    for (const flow of c.design.uiFlows) {
      const ctx = { ...c, settings: { ...c.settings, flowId: flow.id } };
      for (const p of U.flowIssues(ctx))
        add({ ...p, type: '流程', flowId: flow.id, message: flow.name + ' · ' + p.message });
    }
    for (const v of c.design.uiCases) {
      try {
        const p = U.replayWalk(c, v);
        add({
          type: '用例',
          caseId: v.id,
          message:
            v.name + (p.pass == null ? ' · 缺少预期结果' : p.pass ? ' · 重放符合预期' : ' · 结果与预期不符'),
          severity: p.pass === false ? '错误' : '提示',
          result: p.pass == null ? '未验证' : p.pass ? '已通过' : '未通过'
        });
      } catch (e) {
        add({
          type: '用例',
          caseId: v.id,
          message: v.name + ' · ' + e.message,
          severity: '错误',
          result: '未验证'
        });
      }
    }
    for (const a of c.design.uiAssets) {
      if (!U.fileFor(c.state, a))
        add({
          type: '素材',
          assetId: a.id,
          severity: '未验证',
          message: a.name + ' · 缺少' + a.kind + '文件'
        });
      for (const ref of a.copyRefs || []) {
        const x = U.embeddedStatus(c, ref);
        if (x.status !== '使用当前正式稿')
          add({
            type: '素材内文案',
            assetId: a.id,
            severity: x.stale ? '错误' : '未验证',
            message: a.name + ' · ' + ref.lang + ' · ' + x.status
          });
      }
    }
    const usage = U.copyUsage(c.state);
    for (const r of c.design.uiCopyLinks) {
      if (!usage.has(r.id)) continue;
      const x = U.resolveCopy(c, r);
      if (!x.approved || x.gap)
        add({
          type: '文案',
          copyId: r.id,
          message: r.name + ' · ' + (x.approved ? x.gap : x.status),
          severity: '未验证'
        });
    }
    return {
      title: '共用的流程、反馈与素材',
      result: problems.length ? aggregate(problems) : '已通过',
      problems
    };
  }
  U.validators.push(({ uiDesign: d }) => {
    for (const checkSet of d.uiChecks) {
      check(!checkSet.which || Object.hasOwn(checkSets, checkSet.which), '检查项目无效');
      check(Array.isArray(checkSet.situations) && checkSet.situations.length, '检查组合没有条件');
      for (const r of checkSet.situations) {
        check(
          U.plain(r) &&
            [...Object.keys(lookups), ...otherFields].every((k) => !(k in r) || typeof r[k] === 'string'),
          '检查条件无效'
        );
        check(!('rotated' in r) || typeof r.rotated === 'boolean', '检查方向无效');
        U.checkTypes(r);
      }
    }
  });
  Object.assign(U, {
    checkSets,
    checkAxes,
    situations,
    checkResult,
    aggregate,
    contextFor,
    missingContext,
    scenarioTitle,
    checkSituation,
    commonChecks
  });
});

'use strict';
(() => {
  const E = window.EC,
    F = E.forms,
    { esc } = K,
    U = E.ui;
  const labels = {
    name: '名称',
    notes: '备注',
    seed: '随机种子',
    everyRounds: '每几局补货',
    carryTimer: '下局延续倒计时',
    endingId: '结束结果',
    accounting: '收益口径',
    cost: '成本合计（钱包单位）',
    stepLimit: '最多执行步数',
    storage: '计量方式',
    stackLimit: '每组上限',
    spaces: '每组占格',
    weight: '单位重量（千克）',
    volume: '单位体积（升）',
    geometry: '要求连续空间',
    deficit: '不足时',
    binId: '所在容器',
    lifetime: '保留时长',
    resetIf: '重置条件',
    onEmpty: '耗尽时发出事件',
    shrink: '容量降低时',
    spareId: '备用库存',
    recipeId: '生产配方',
    times: '执行份数',
    queue: '加入队列后继续',
    sourceRuleId: '来源规则',
    offerId: '商品',
    storeId: '商店',
    dropId: '掉落表',
    rewardStep: '领取步骤',
    childId: '子模型',
    depthLimit: '最多嵌套层数',
    stageName: '进入阶段',
    signal: '发出事件',
    trigger: '触发方式',
    rearm: '再次触发',
    listen: '监听事件或阶段',
    moment: '首次触发（秒）',
    period: '周期（秒）',
    cooldown: '冷却（秒）',
    priority: '优先级',
    runs: '触发次数上限',
    stopIf: '结束整个流程的条件',
    passId: '成功后跳到',
    failId: '失败或跳过时转到',
    until: '结束循环的条件',
    cycles: '循环次数',
    parallel: '并行组名',
    finish: '完成后结束流程',
    tags: '标签（用逗号分隔）',
    favorite: '收藏',
    feeStockId: '手续费来源',
    failureFee: '失败手续费',
    roundAt: '取整时机',
    pieceCount: '件数',
    streamKey: '随机序列名',
    zoneId: '所在区域',
    locked: '锁定位置',
    slots: '格数上限',
    maxWeight: '最大负重（千克）',
    maxVolume: '最大体积（升）',
    allowed: '允许存放，留空不限',
    constraint: '存放条件',
    softWeight: '建议负重（千克）',
    slowId: '超重时调整变量',
    softFactor: '超重时倍率',
    stockId: '库存',
    quantity: '数量',
    quality: '品质',
    originName: '来源',
    paid: '取得单价',
    durability: '耐久度',
    insideId: '内部库存',
    process: '生产类型',
    duration: '每份耗时（秒）',
    chance: '成功概率（0～1）',
    payment: '材料扣除时机',
    deposit: '开工扣除比例',
    cancelRefund: '取消返还比例',
    failureRefund: '失败返还比例',
    requires: '必要条件',
    queueName: '工位或队列名',
    resourceId: '资源',
    side: '用途',
    amount: '数量',
    alternative: '替代组名',
    order: '顺序',
    discount: '成交倍率',
    fee: '手续费率',
    refresh: '补货方式',
    interval: '补货间隔（秒）',
    direction: '玩家交易方向',
    limit: '限购份数',
    supply: '商店库存（份）',
    partial: '允许部分成交',
    price: '单价',
    fixedFee: '每笔固定手续费',
    rounding: '取整规则',
    digits: '小数位数',
    draws: '加权抽取次数',
    replacement: '放回已抽项',
    pity: '保底抽数',
    draw: '抽取方式',
    nestedId: '嵌套掉落表',
    maxQuantity: '随机数量上限',
    condition: '生效条件',
    rare: '保底奖励',
    state: '撤离状态',
    method: '处理方式',
    fraction: '保留比例或损失概率',
    targetId: '目标库存',
    ruleId: '执行规则',
    stream: '收支方向',
    pass: '接口类型',
    definitionId: '数值定义',
    optional: '允许不绑定',
    portId: '子模型接口',
    tone: '区域底色',
    collapsed: '折叠区域'
  };
  const options = {
    storage: E.modes,
    lifetime: E.lifetimes,
    trigger: E.triggers,
    rearm: E.repeats,
    side: E.sides,
    stream: E.slots,
    rounding: E.rounding,
    accounting: { cash: '实际收支', assets: '含资产估值', cost: '收入减指定成本' },
    deficit: { reject: '拒绝操作', pause: '暂停生产', debt: '记录欠账', drain: '扣至下限并记短缺' },
    shrink: { reject: '拒绝变更', loss: '记录损失', redirect: '转入备用库存' },
    rewardStep: { place: '生成可拾取物', roll: '确定内容', pick: '入库', grant: '直接发放' },
    roundAt: { unit: '每件', deal: '每笔', round: '每局', final: '最终结算' },
    process: { make: '制造', break: '分解' },
    payment: { start: '开工扣除', reserve: '先预留，完成时扣除', staged: '分阶段扣除' },
    refresh: { never: '手动补货', round: '每局开始', success: '成功撤离时', period: '定期补货' },
    direction: { buy: '买入', sell: '卖出', swap: '以物易物' },
    draw: { fixed: '固定奖励', chance: '独立概率', weight: '加权抽取' },
    state: { success: '成功', failure: '失败' },
    method: {
      keep: '全部保留',
      lose: '全部损失',
      retain: '按比例保留',
      random: '随机损失',
      move: '转入库存',
      sell: '出售',
      defer: '延迟领取'
    },
    pass: { input: '输入', output: '输出', shared: '共享库存', parameter: '参数' },
    tone: { blue: '蓝色', green: '绿色', orange: '橙色', gray: '灰色' }
  };
  const defaults = {
    storage: '继承资源',
    trigger: '按顺序',
    lifetime: '单局',
    roundAt: '每笔',
    payment: '开工扣除',
    refresh: '手动补货',
    deficit: '继承资源',
    accounting: '实际收支',
    process: '制造',
    rewardStep: '直接发放',
    rounding: '不取整',
    shrink: '拒绝变更',
    passId: '按顺序继续',
    failId: '按顺序继续',
    tone: '灰色'
  };
  const modes = {
    ecResources: 'storage stackLimit spaces weight volume geometry deficit',
    ecStocks:
      'binId storage stackLimit spaces weight volume geometry deficit lifetime resetIf onEmpty shrink spareId',
    ecModels: 'seed accounting cost endingId stepLimit',
    ecNodes: 'zoneId locked favorite tags'
  };
  function choices(v, k, r, f) {
    const target = E.schema[k].refs[f] || E.schema[k].many?.[f];
    const list = v.d[target] || [];
    const rows = list.filter((a) => {
      if (['carryIds', 'roundDefId', 'previousDefId', 'lossDefId', 'variableId'].includes(f))
        return a.role === 'variable';
      if (target === 'ecStrategies' || target === 'ecScenarios')
        return a.targetModelId === (r.targetModelId || v.modelId);
      if (
        target === 'ecRules' &&
        ['cueId', 'actionId', 'alternativeId', 'insteadIds', 'recoveryIds'].includes(f)
      )
        return a.modelId === v.modelId && (!['cueId'].includes(f) || !a.trigger || a.trigger === 'ordered');
      if (f === 'portId') return !r.ruleId || a.modelId === v.sc.m.ecRules.get(r.ruleId)?.childId;
      if (f === 'slowId') return a.role === 'variable';
      if (f === 'sourceRuleId')
        return (
          a.modelId === v.modelId &&
          a.id !== r.id &&
          { cancel: 'craft', collect: 'craft', claim: 'result', reward: 'reward' }[r.kind] === a.kind
        );
      if (f === 'spareId') return a.modelId === v.modelId && a.id !== r.id && a.resourceId === r.resourceId;
      if (f === 'insideId') return a.modelId === v.modelId && a.id !== r.stockId;
      if (f === 'passId' || f === 'failId')
        return a.modelId === v.modelId && (!a.trigger || a.trigger === 'ordered');
      return !a.modelId || a.modelId === v.modelId;
    });
    return rows.map((a) => [
      a.id,
      (f === 'portId'
        ? v.sc.m.ecModels.get(a.modelId)?.name + ' · '
        : f === 'offerId'
          ? v.sc.m.ecStores.get(a.storeId)?.name + ' · '
          : '') + E.display(v.sc.m, target, a)
    ]);
  }
  function field(v, k, r, f) {
    const d = E.schema[k],
      type = d.spec[f],
      required = d.required.includes(f);
    let label = labels[f] || E.labels[d.refs[f]] || f,
      val = r[f];
    if (k === 'ecPrices' && f === 'price') label = '每份对价';
    if (k === 'ecOffers' && f === 'quantity') label = '每份商品数量';
    if (k === 'ecLinks' && f === 'amount') label = '输入量或参数公式';
    if (k === 'ecRewards' && f === 'amount') label = '固定数量或随机下限';
    if (k === 'ecDisposals' && f === 'price') label = '出售单价（每单位）';
    if (f === 'fee' || f === 'fraction' || f === 'chance' || f.endsWith('Refund') || f === 'deposit')
      label = label.replace('（0～1）', '') + '（0～1）';
    if (type === 'bool')
      return F.pick(
        f,
        label,
        [
          ['', '默认' + (f === 'replacement' ? '放回' : '否')],
          ['true', '是'],
          ['false', '否']
        ],
        val === undefined ? '' : String(val)
      );
    if (type[0] === '*')
      return F.details(
        label,
        choices(v, k, r, f)
          .map(([id, text]) => F.check(f, text, val?.includes(id), id))
          .join('') || F.note('没有可选的' + (E.labels[d.many[f]] || '对象') + '。')
      );
    if (type[0] === '@' || Array.isArray(type)) {
      const pairs = Array.isArray(type)
        ? type.map((id) => [id, options[f]?.[id] || id])
        : choices(v, k, r, f);
      const placeholder = required
        ? '请选择'
        : k === 'ecResources' && f === 'storage'
          ? '默认按单位计量'
          : k === 'ecResources' && f === 'deficit'
            ? '默认拒绝'
            : defaults[f] || '未指定';
      if (pairs.length > 100 && !required) {
        return F.label(
          label,
          '<select name="' +
            f +
            '" aria-label="' +
            esc(label) +
            '" data-ec-options="' +
            esc(k) +
            '">' +
            K.options(
              F.blank(
                pairs.filter(([id]) => id === val),
                placeholder
              ),
              val
            ) +
            '</select>'
        );
      }
      return F.pick(f, label, F.blank(pairs, placeholder), val);
    }
    if (type === 'expr') {
      const hint = ['amount', 'quantity', 'times', 'chance', 'discount', 'softFactor'].includes(f)
        ? '默认 1，支持公式'
        : '数值或公式';
      return F.input(
        f,
        label,
        v.sc.readable(val ?? ''),
        (d.extended ? '' : 'data-expression="1" ') + 'placeholder="' + hint + '"'
      );
    }
    if (['positive', 'count', 'number'].includes(type))
      return F.number(f, label, val, type === 'count' ? 'min="0"' : '');
    return F.input(f, label, Array.isArray(val) ? val.join('，') : (val ?? ''), required ? 'required' : '');
  }
  function fields(v, k, r, list) {
    return (Array.isArray(list) ? list : list.split(' '))
      .filter(Boolean)
      .map((key) => field(v, k, r, key))
      .join('');
  }
  function saveFields(v, form, row, k, expr = v.sc.bind) {
    const data = new FormData(form);
    for (const [f, type] of Object.entries(E.schema[k].spec || {})) {
      if (f === 'modelId' || !form.elements.namedItem(f)) continue;
      const val = String(data.get(f) ?? '').trim();
      if (!val) {
        delete row[f];
        continue;
      }
      row[f] =
        type[0] === '*'
          ? data.getAll(f)
          : type === 'bool'
            ? val === 'true'
            : type === 'expr'
              ? expr(val)
              : type === 'list'
                ? [
                    ...new Set(
                      val
                        .split(/[,，]/)
                        .map((a) => a.trim())
                        .filter(Boolean)
                    )
                  ]
                : ['positive', 'count', 'number'].includes(type)
                  ? Number(val)
                  : val;
    }
  }
  function extendForm(v, k, r) {
    const list = modes[k];
    if (!list) return '';
    return F.details(
      {
        ecModels: '结算、种子与计算上限',
        ecStocks: '容器、计量与生命周期',
        ecResources: '堆叠、体积和负重',
        ecNodes: '分组与位置'
      }[k],
      fields(v, k, r, list)
    );
  }
  function ruleExtra(v, r) {
    const ref = E.specialFields[r.kind];
    const input = (keys) => fields(v, 'ecRules', r, keys);
    const onFailure = F.pick('onFailure', '失败后', E.enums.onFailure, r.onFailure || 'continue');
    return (
      (ref ? input(ref) + onFailure : '') +
      F.details(
        '触发方式与冷却',
        input(
          'trigger listen signal moment period priority cooldown runs rearm streamKey carryTimer'
            .split(' ')
            .filter((f) => !ref?.includes(f))
        ) + F.note('持续消耗按每秒速率填写。优先级较大的规则先执行。'),
        !!r.trigger && r.trigger !== 'ordered'
      ) +
      F.details(
        '分支、并行与循环',
        input('passId failId parallel cycles until stopIf finish') +
          F.note('同组的相邻步骤同时开始。循环在达到次数或满足条件时结束。'),
        !!(r.passId || r.failId || r.parallel)
      ) +
      F.details(
        '失败手续费与标签',
        input('feeStockId failureFee favorite tags') +
          (['convert', 'trade', 'produce'].includes(r.kind) ? input('roundAt pieceCount') : '')
      )
    );
  }
  function eventDetail(v, e) {
    const parts = [];
    const line = (a, b) => '<div class="ec-change"><span>' + esc(a) + '</span><b>' + esc(b) + '</b></div>';
    if (e.seconds) parts.push(line('实际经过', U.qty(e.seconds, '秒')));
    for (const q of e.lines || [])
      parts.push(
        line(
          (options.roundAt[q.roundAt] || '合计') +
            ' · ' +
            U.fmt(q.raw) +
            (q.fee ? '，手续费 ' + U.fmt(q.fee) : ''),
          U.qty(q.total, q.unit) + (q.later ? ' 待结' : '')
        )
      );
    for (const q of e.tools || [])
      parts.push(line('工具 · ' + v.sc.m.ecStocks.get(q.stockId).name, U.fmt(q.amount) + '（保留）'));
    for (const q of e.draws || [])
      parts.push(
        line(
          q.name + (q.pity ? ' · 保底' : ''),
          q.miss ? '未抽中' : q.amount !== undefined ? U.fmt(q.amount) : '已抽中'
        )
      );
    for (const b of e.bins || [])
      parts.push(
        line(b.name, U.fmt(b.slots) + ' 格 · ' + U.qty(b.weight, '千克') + ' · ' + U.qty(b.volume, '升'))
      );
    for (const b of e.jobs || [])
      parts.push(
        line(
          v.sc.m.ecRecipes.get(b.recipeId)?.name,
          (b.start > e.time ? '排队中' : '生产中') + ' · ' + b.due + ' 秒完成'
        )
      );
    for (const [id, n] of e.reserved || [])
      parts.push(line('预留 · ' + v.sc.m.ecStocks.get(id)?.name, U.fmt(n)));
    for (const [id, n] of e.debts || [])
      parts.push(line('欠账 · ' + v.sc.m.ecStocks.get(id)?.name, U.fmt(n)));
    if (e.nested)
      parts.push(
        F.details(
          '子模型流水',
          e.nested
            .slice(1)
            .map((a) => line(a.name, U.status[a.status] + ' · ' + a.time + ' 秒'))
            .join(''),
          true
        )
      );
    for (const a of e.warnings || []) parts.push(F.note(a));
    return parts.length
      ? F.details('计量与执行明细', parts.join(''), !!e.draws?.length || !!e.lines?.length || !!e.nested)
      : '';
  }
  E.opFields = { labels, options, field, fields, choices, saveFields, extendForm, ruleExtra, eventDetail };
})();

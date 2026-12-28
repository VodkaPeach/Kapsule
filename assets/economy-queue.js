'use strict';
(() => {
  const E = window.EC,
    R = E.records,
    { check } = E;
  // Keys below 1e6 contain small sequential summaries. Detailed journals are fetched separately.
  const detail = 1000000;
  const listeners = new Set(),
    local = new Map(),
    pending = [];
  let active;
  const status = {
    queued: '排队中',
    running: '计算中',
    paused: '已暂停',
    interrupted: '中断待恢复',
    budget: '达到预算',
    done: '已完成',
    canceled: '已取消',
    failed: '保存或计算中断'
  };
  const tasks = { status };
  function emit(meta, rows) {
    for (const listen of listeners)
      try {
        listen(meta, rows);
      } catch (e) {
        console.error(e);
      }
  }
  tasks.listen = (listener) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  };
  const interrupted = (m) => ['queued', 'running'].includes(m.state) && !local.has(m.id);
  tasks.history = async (project) =>
    (await R.list(project, 'task')).map((m) => {
      const current = local.get(m.id)?.meta;
      return current || (!interrupted(m) ? m : { ...m, state: 'interrupted' });
    });
  // Earlier workers skipped joint walks. Check their saved inputs without replaying or rewriting any rows.
  function usedJointWalk({ design, engine, spec, attributes }) {
    const uses = (s, id) => {
      const e = s?.economy, d = s?.levelDesign;
      if (!id || !d || !s.behavior?.behaviorOverrides?.length || !window.SB?.walkLocals) return false;
      const q = e?.ecScenarios?.find((r) => r.id === id);
      if (!q?.routeCaseId || q.routeRunId || !e.ecRoutes?.some((r) => r.scenarioId === id && r.enabled !== false))
        return false;
      const test = d.cases?.find((r) => r.id === q.routeCaseId);
      if (!test || test.enabled === false || test.missing?.length) return false;
      if (test.journeyId && !d.journeys?.some((r) => r.id === test.journeyId && r.enabled !== false)) return false;
      const player = d.players?.find((r) => r.id === test.playerId);
      return !!player && window.SB.walkLocals(s, player).size > 0;
    };
    if (engine === 'comparisons')
      return spec.groups.some(({ spec: q }) => uses(design, q.scenarioId) || uses(attributes?.candidate, q.scenarioId));
    if (engine === 'studies') {
      const e = design.economy, study = e.ecStudies?.find((r) => r.id === spec.studyId);
      return uses(design, e.ecBatches?.find((r) => r.id === study?.batchId)?.scenarioId);
    }
    return uses(design, spec.scenarioId);
  }
  async function read(id) {
    const meta = await R.meta(id);
    check(meta?.kind === 'task', '未找到本机任务');
    const payload = await R.load(id),
      rows = [];
    check(payload.version === 1 && payload.spec.runs === meta.total, '任务依据不完整，请保留记录后重新运行');
    if (meta.chunks) {
      const blocks = await R.parts(id, 0, meta.chunks - 1);
      check(blocks.length === meta.chunks, '部分记录缺失，请重新运行');
      for (const part of blocks) {
        check(part.start === rows.length && part.rows.length, '进度不连续，请重新运行');
        for (const row of part.rows) {
          check(
            row.sample === rows.length + (payload.spec.firstSample ?? 1),
            '实验序号缺失或重复，请重新运行'
          );
          rows.push(row);
        }
      }
    }
    check(rows.length === meta.done, '已保存的实验数不一致，无法继续计算');
    const data = { meta, payload, rows };
    if (meta.method === 'worker' && meta.done && !meta.jointVersion && usedJointWalk(payload))
      data.jointWarning = '旧版后台推演漏算了实例行为。请重新运行后再使用结果。';
    return data;
  }
  tasks.read = read;
  tasks.sample = (id, n) => R.load(id, detail + n);
  tasks.archive = async (id) => {
    const { meta, payload, rows } = await read(id);
    const details = meta.kept ? await R.parts(id, detail, Number.MAX_SAFE_INTEGER) : [];
    check(details.length === meta.kept, '部分详细流水缺失，请按样本重跑');
    return { type: 'kapsule-economy-history', version: 1, meta, payload, rows, details };
  };
  async function save(job, patch, parts = [], rows) {
    const m = job.meta,
      next = { ...m, ...patch, revision: m.revision + 1 };
    job.meta = await R.save(next, undefined, parts, m.revision);
    emit(job.meta, rows);
  }
  async function submit(project, engine, design, spec, attributes = {}) {
    check(project && Object.hasOwn(E.taskEngines, engine), '无法识别任务或工程');
    check(
      Number.isSafeInteger(spec.runs) &&
        spec.runs > 0 &&
        spec.runs <= (engine === 'comparisons' ? detail - 1 : 100000),
      engine === 'comparisons'
        ? '同批验证超过 999,999 个样本，请分开运行'
        : '独立实验次数应在 1 到 100000 之间'
    );
    const payload = {
      version: 1,
      engine,
      design: R.copyDesign(design),
      spec: structuredClone(spec),
      attributes: structuredClone(attributes)
    };
    if (engine === 'experiments') E.batchPreview(payload.design, payload.spec);
    const id = window.WorkspaceIO.uid(),
      bytes = R.bytes(payload),
      total = spec.runs;
    const meta = await R.save(
      {
        id,
        kind: 'task',
        engine,
        jointVersion: 1,
        project,
        name: spec.name,
        subject: spec.id,
        state: 'queued',
        revision: 1,
        created: Date.now(),
        total,
        done: 0,
        chunks: 0,
        ms: 0,
        bytes,
        kept: 0,
        budgetMs: spec.budgetTime && spec.budgetTime * 1000,
        budgetBytes: spec.budgetMB && spec.budgetMB * 1048576,
        totals: { valid: 0, rounds: 0, profit: 0, risk: 0, bad: 0 },
        pinned: false
      },
      payload,
      [],
      null
    );
    enqueue({ meta, payload });
    return id;
  }
  tasks.submit = submit;
  function enqueue(job) {
    pending.push(job);
    local.set(job.meta.id, job);
    emit(job.meta);
    pump();
  }
  function end(job) {
    job.worker?.terminate();
    clearTimeout(job.timer);
    job.closed = true;
    local.delete(job.meta.id);
    pending.splice(0, pending.length, ...pending.filter((a) => a !== job));
    if (active === job) active = undefined;
    pump();
  }
  function failure(job, e) {
    if (job.closed) return;
    const update = { ...job.meta, state: 'failed', reason: e.message };
    end(job);
    emit(update);
  }
  async function stop(job, state, reason = '') {
    if (job.closed || job.saving) return;
    job.saving = true;
    try {
      await save(job, { state, reason });
      end(job);
    } catch (e) {
      failure(job, e);
    }
  }
  function budget(job) {
    const { ms, bytes, budgetMs, budgetBytes } = job.meta;
    if (budgetMs && ms >= budgetMs) return '已用完计算时间';
    if (budgetBytes && bytes >= budgetBytes) return '已达到存储预算';
  }
  function proceed(job) {
    if (job.closed || job.saving) return;
    if (job.requested) return stop(job, job.requested);
    const limit = budget(job);
    if (limit) return stop(job, 'budget', limit);
    if (job.worker) {
      job.worker.postMessage(job.started ? {} : { payload: job.payload, start: job.meta.done });
      job.started = true;
    } else {
      // Local file URLs cannot load worker scripts in all browsers. Yield between short slices.
      job.timer = setTimeout(() => {
        if (job.closed || job.saving) return;
        try {
          job.runner ??= E.taskSlices(job.payload, job.meta.done);
          receive(job, job.runner.take(9, 100));
        } catch (e) {
          stop(job, 'failed', e.message);
        }
      }, 0);
    }
  }
  async function receive(job, result) {
    if (job.closed || job.saving) return;
    if (result.error) return stop(job, 'failed', result.error);
    job.saving = true;
    try {
      const m = job.meta,
        { rows, details } = result,
        totals = { ...m.totals },
        start = m.done,
        parts = [];
      const block = { start, rows };
      if (rows.length) parts.push([m.chunks, block]);
      for (const entry of details) parts.push([detail + entry.sample, entry]);
      const size = parts.reduce((n, [, v]) => n + R.bytes(v), 0);
      if (m.budgetBytes && m.bytes + size > m.budgetBytes) {
        await save(job, { state: 'budget', reason: '下一批记录会超过存储预算', ms: m.ms + result.ms });
        return end(job);
      }
      const done = start + rows.length;
      check(done <= m.total && (!result.done || done === m.total), '返回的任务进度不完整');
      for (const [i, row] of rows.entries()) {
        check(row.sample === start + i + (job.payload.spec.firstSample ?? 1), '返回的实验序号不连续');
        if (row.valid) {
          totals.valid++;
          totals.profit = E.clean(totals.profit + (row.profit ?? 0));
          totals.risk += row.risk || 0;
        }
        totals.rounds += row.rounds;
        if (!row.valid || row.interrupted || row.incidents?.length) totals.bad++;
      }
      const ms = m.ms + result.ms;
      const state =
        done === m.total ? 'done' : job.requested || (m.budgetMs && ms >= m.budgetMs ? 'budget' : 'running');
      if (!rows.length && state === 'running') {
        job.meta.ms = ms;
      } else
        await save(
          job,
          {
            totals,
            done,
            ms,
            bytes: m.bytes + size,
            chunks: m.chunks + Number(!!rows.length),
            kept: m.kept + details.length,
            state,
            reason: state === 'budget' ? '已用完计算时间' : ''
          },
          parts,
          rows
        );
      job.saving = false;
      if (state !== 'running') return end(job);
      proceed(job);
    } catch (e) {
      failure(job, e);
    }
  }
  async function pump() {
    if (active) return;
    const job = pending.shift();
    if (!job) return;
    active = job;
    if (job.saving) {
      active = undefined;
      return;
    }
    job.saving = true;
    try {
      if (location.protocol !== 'file:' && typeof Worker === 'function') {
        try {
          const worker = (job.worker = new Worker(new URL('./assets/economy-worker.js', document.baseURI)));
          worker.onmessage = (e) => receive(job, e.data);
          worker.onerror = (e) => {
            e.preventDefault();
            worker.terminate();
            if (job.closed || job.worker !== worker) return;
            job.worker = null;
            job.meta.method = 'slices';
            if (!job.saving) proceed(job);
          };
        } catch {
          job.worker = null;
        }
      }
      await save(job, { state: 'running', reason: '', method: job.worker ? 'worker' : 'slices' });
      job.saving = false;
      proceed(job);
    } catch (e) {
      failure(job, e);
    }
  }
  tasks.control = async (id, command) => {
    const job = local.get(id);
    if (job) {
      check(['pause', 'cancel'].includes(command), '请先暂停计算');
      job.requested = command === 'pause' ? 'paused' : 'canceled';
      if (!job.saving) await stop(job, job.requested);
      return;
    }
    const meta = await R.meta(id);
    check(meta?.kind === 'task', '未找到本机任务');
    if (command === 'delete') {
      await R.remove(id);
      emit({ ...meta, state: 'deleted' });
      return;
    }
    if (command === 'pin') return save({ meta }, { pinned: !meta.pinned });
    check(!['done', 'canceled'].includes(meta.state), '这次任务已经结束');
    if (command === 'cancel') return save({ meta }, { state: 'canceled' });
    check(command === 'resume', '未知操作');
    const data = await read(id);
    check(!data.jointWarning, data.jointWarning);
    const resumed = { meta: data.meta, payload: data.payload };
    const changes = { state: 'queued', reason: '', jointVersion: 1 };
    if (data.meta.state === 'budget') {
      if (data.meta.budgetMs)
        changes.budgetMs = Math.max(data.meta.ms, data.meta.budgetMs) + data.payload.spec.budgetTime * 1000;
      if (data.meta.budgetBytes)
        changes.budgetBytes =
          Math.max(data.meta.bytes, data.meta.budgetBytes) + data.payload.spec.budgetMB * 1048576;
    }
    await save(resumed, changes);
    enqueue(resumed);
  };
  E.tasks = tasks;
})();

'use strict';
window.LD.readerModule(() => {
  const L = window.LD,
    { dist } = L;
  const eps = 1e-6;
  const methods = {
    nextSlice(remain) {
      const q = this.q;
      let dt = Math.min(0.1, remain);
      const limit = (t) => {
        if (t != null && t > q.t + eps) dt = Math.min(dt, t - q.t);
      };
      limit(q.queue[0]?.at);
      limit(this.joint?.sim.nextDue());
      for (const state of q.generators.values()) if (state.enabled) limit(state.next);
      return dt;
    },
    advance(seconds, input = {}, until = '') {
      return L.consume(this.advanceSlices(seconds, input, until));
    },
    *advanceSlices(seconds, input = {}, until = '') {
      if (!this.ready || seconds < 0 || !Number.isFinite(seconds) || (input.auto && !this.canAuto))
        return false;
      this.branch();
      const q = this.q,
        end = q.t + (input.horizon ?? seconds),
        pc = q.pc;
      const record = { ...input, type: 'advance', seconds, ...(until ? { until } : {}) };
      if (!input.internal) this.record(record);
      q.block = '';
      let budget = 0,
        instant = 0;
      while (
        (input.ticks == null ? q.t < end - eps : this.inputTick < input.ticks) &&
        this.ready &&
        !q.block &&
        (!input.auto || !q.finished)
      ) {
        if (input.dest && dist(q.pos, input.dest) < eps && !q.activity) break;
        const before = q.t,
          marker = q.logEnd,
          step = q.pc;
        this.inputTick++;
        this.tick(this.nextSlice(Math.max(0, end - q.t)), input);
        const checkpoint = this.frames[this.cursor];
        const event = marker !== q.logEnd;
        if (event || q.pending || q.pc !== step || q.t - checkpoint.t >= 0.1 - eps)
          this.store('', q.pc !== step);
        if (
          (until === 'event' && event) ||
          (until === 'operation' && q.pc !== pc) ||
          (until === 'activity' && !q.activity)
        )
          break;
        if (this.inputTick % 20 === 0) yield q.t;
        if (q.t === before) instant++;
        else instant = 0;
        if (instant > 128 || ++budget > 36000) {
          this.problem('请检查重复步骤或缩短本次推进时长');
          break;
        }
      }
      const last = this.frames[this.cursor];
      if (last.t !== q.t || last.q.logEnd !== q.logEnd || last.q.inputEnd !== q.inputEnd || last.q.pc !== q.pc)
        this.store('', q.pc !== last.q.pc);
      return !q.block;
    },
    until(kind = 'operation') {
      if (!this.ready) return false;
      if (!this.journey || this.q.finished) return this.advance(kind === 'event' ? 30 : 1, {}, kind);
      return this.advance(300, { auto: true }, kind);
    },
    perform(action) {
      const q = this.q;
      if (q.exited || (q.pending && action.type !== 'answer')) return false;
      this.branch();
      const index = this.cursor;
      q.block = '';
      const k = action.type;
      if (k === 'advance') return this.advance(action.seconds, action, action.until);
      if (k === 'wait' || k === 'move') {
        const move = k === 'move';
        this.advance(
          move ? Math.min(600, (dist(q.pos, action.p) / this.currentMode.speed) * 100 + 1) : action.seconds,
          move ? { dest: action.p } : {}
        );
      } else {
        this.record(action);
        if (k === 'answer') this.answer(action.value);
        else if (k === 'interact') this.use(action.id, action.mode);
        else if (k === 'passage' || k === 'portal') this.cross(k, action.id, false, action.mode);
        else if (k === 'signal') this.signal({ type: 'custom', key: action.key });
        else if (k === 'mode' && this.model.modes.some((m) => m.id === action.id)) q.mode = action.id;
        else if (k === 'turn') {
          q.angle = action.angle;
          this.version++;
        } else this.problem('无法执行该操作');
        this.drain();
        if (q.activity && this.ready && !q.block)
          this.advance(action.limit ?? q.activity.remaining + eps, { internal: true }, 'activity');
      }
      if (
        q.step &&
        !q.block &&
        ['answer', 'interact', 'passage', 'portal'].includes(k) &&
        !q.pending &&
        ['interact', 'passage', 'portal'].includes(q.step.type)
      )
        this.finishStep();
      const last = this.frames[this.cursor];
      if (
        this.cursor === index ||
        last.q.eventCount !== q.eventCount ||
        last.q.logEnd !== q.logEnd ||
        last.q.pc !== q.pc
      )
        this.store('', true);
      const f = this.frames[this.cursor];
      f.operation = true;
      f.from = index;
      return !q.block;
    }
  };
  Object.assign(L.Walk.prototype, methods);
});

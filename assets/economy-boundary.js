'use strict';
(() => {
  const E = window.EC;
  // Certify the expression before interpolating. Lookup, rounding, branching and varying divisors
  // stay with the ordinary candidate evaluator even if two probes happen to lie on a line.
  function linearIn(sc, ref, axis) {
    const seen = new Map(),
      stack = new Set();
    const unknown = () => {
      throw Error('非线性或未确认的取值');
    };
    function visit(key) {
      if (key === axis) return true;
      if (stack.has(key)) return unknown();
      if (seen.has(key)) return seen.get(key);
      stack.add(key);
      const a = sc.entry(key),
        r = sc.overrides.get(key) || a.row;
      if (!['ecDefinitions', 'ecBindings'].includes(a.k)) return unknown();
      if (a.k === 'ecBindings' && a.def.formula != null) return unknown();
      const dependent = r.formula != null && walk(E.compile(r.formula));
      if (
        dependent &&
        ((a.def.rounding && a.def.rounding !== 'none') || a.def.precision != null || a.def.type === 'integer')
      )
        return unknown();
      seen.set(key, dependent);
      stack.delete(key);
      return dependent;
    }
    function walk(n) {
      if (n.ref) return visit(n.ref);
      if (n.n != null) return false;
      if (!['u+', 'u-', '+', '-', '*', '/'].includes(n.op)) return unknown();
      const [left, right] = n.args.map(walk);
      if (right && (n.op === '/' || (n.op === '*' && left))) return unknown();
      return left || right || false;
    }
    return visit(ref);
  }
  function linearBoundary(s, id, goalId) {
    try {
      const ctx = E.prepareStudy(s, id),
        axes = ctx.axes.filter((a) => !a.locked);
      const goal = ctx.goals.find(
        (g) => g.definitionId && ['ge', 'le'].includes(g.direction) && (!goalId || g.id === goalId)
      );
      if (!goal || axes.length !== 1 || ctx.study.constraint) return null;
      const [a] = axes;
      if (!a.ref || a.pin?.linkId || a.row.values != null || !a.row.step || a.size < 2) return null;
      const ref = 'def:' + goal.definitionId;
      if (!linearIn(ctx.sc, ref, a.ref)) return null;
      const y = (x) =>
        E.withValues(
          ctx,
          ctx.axes.map((b) => (b === a ? x : b.base))
        ).c.resolve(ref).value;
      const x0 = a.at(0),
        x1 = a.at(a.size - 1),
        y0 = y(x0),
        y1 = y(x1);
      const slope = (y1 - y0) / (x1 - x0);
      if (!Number.isFinite(slope) || slope === 0) return null;
      const minimum = (goal.direction === 'ge') === slope > 0,
        sign = goal.direction === 'ge' ? 1 : -1;
      const threshold = x0 + (goal.target - sign * (goal.tolerance ?? 0) - y0) / slope;
      if (!Number.isFinite(threshold)) return null;
      const place = (threshold - x0) / a.row.step;
      const index = minimum
        ? Math.max(0, Math.ceil(place - 1e-10))
        : Math.min(a.size - 1, Math.floor(place + 1e-10));
      const inside = (i) => (i >= 0 && i < a.size ? a.at(i) : null);
      const value = inside(index),
        before = inside(index + (minimum ? -1 : 1));
      const result = value == null ? null : y(value),
        prior = before == null ? null : y(before);
      if (
        (result != null && !E.goalScore(goal, result).met) ||
        (prior != null && E.goalScore(goal, prior).met)
      )
        return null;
      return {
        goalId: goal.id,
        name: a.name,
        unit: a.unit,
        limit: minimum ? 'minimum' : 'maximum',
        slope,
        intercept: E.clean(y0 - x0 * slope),
        threshold,
        value,
        before,
        result,
        prior
      };
    } catch {
      return null;
    }
  }
  E.linearBoundary = linearBoundary;
})();

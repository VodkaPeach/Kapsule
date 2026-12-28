'use strict';
// Only the offline model scripts run here. The page keeps the saved design, queue and checkpoint transaction.
self.window = self;
function load(area, modules) {
  importScripts(...modules.split(' ').map((name) => area + '-' + name + '.js'));
}
load(
  'level',
  'model structure dynamics events analysis handoff geometry layout versions space patrol spawn spatial-checks walk-rules walk-space walk walk-events walk-motion walk-time report cases path rule-checks analysis-checks'
);
load(
  'economy',
  'model formula values tables curves plans edits sheets dependencies operations inventory production rewards calls process routes run scenarios sampling decisions session campaign statistics statement experiments validation batches checks slices analysis study-model search optimizer trials delivery-model'
);
let runner;
self.onmessage = (e) => {
  try {
    const { payload, start } = e.data;
    if (payload) {
      // A live level case can depend on behavior even when the economy model has no direct binding.
      const joint = (s) => s?.behavior?.behaviorOverrides?.some((r) => r.walk && !r.objectSource);
      if (!self.SB && (joint(payload.design) || joint(payload.attributes?.candidate))) {
        load(
          'behavior',
          'model validation charts formula tree rules rule-checks timing invoke hierarchy combination data decisions senses targets parallel derive lab-model test-model joint-model dependencies versions run simulation sim-space sim-channels sim-states sim-steps sim-calls navigation joint'
        );
      }
      runner = EC.taskSlices(payload, start);
    }
    self.postMessage(runner.take(65, 100));
  } catch (err) {
    self.postMessage({ error: err.message });
  }
};

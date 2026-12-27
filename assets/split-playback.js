'use strict';
// Each editor owns its clock and controls. Only foreground automatic playback is exclusive.
K.createPlayback = (revision) => {
  let owner;
  function pause() {
    const previous = owner;
    owner = null;
    if (!previous) return;
    previous.stop();
    previous.refresh?.();
  }
  return {
    revision,
    start(id, stop, refresh) {
      if (owner?.stop !== stop) pause();
      owner = { id, stop, refresh };
    },
    end(stop) {
      if (owner?.stop === stop) owner = null;
    },
    hide(id) {
      if (owner?.id === id) pause();
    },
    // Keep the inputs to this run out of the project, history, and exports.
    // UI walks render on every tick. Compare designs only when the project changes.
    capture(project, select) {
      const data = structuredClone(select(project));
      let at = revision(),
        changed = false;
      return {
        data,
        changed(live) {
          if (at !== revision()) {
            at = revision();
            changed = JSON.stringify(data) !== JSON.stringify(select(live));
          }
          return changed;
        }
      };
    }
  };
};

'use strict';

const CACHE_NAME = 'capsule-board-static-v34';
const CORE_ASSETS = [
  './',
  './index.html',
  './styles.css',
  './defaults.js',
  './assets/level.css',
  './assets/economy.css',
  './assets/economy-lab.css',
  './assets/economy-workshop.css',
  './assets/economy-simulation.css',
  './assets/economy-experiments.css',
  './assets/economy-studies.css',
  './assets/behavior.css',
  './assets/behavior-charts.css',
  './assets/behavior-lab.css',
  './assets/behavior-verify.css',
  './assets/level-model.js',
  './assets/level-structure.js',
  './assets/level-dynamics.js',
  './assets/level-events.js',
  './assets/level-analysis.js',
  './assets/level-handoff.js',
  './assets/progression-model.js',
  './assets/progression-rules.js',
  './assets/progression-math.js',
  './assets/progression-levels.js',
  './assets/progression-effects.js',
  './assets/progression-walk-design.js',
  './assets/progression-walk-state.js',
  './assets/progression-walk.js',
  './assets/progression-walk-session.js',
  './assets/progression-settlement.js',
  './assets/progression-respec.js',
  './assets/progression-walk-records.js',
  './assets/progression-ledger.js',
  './assets/progression-structure.js',
  './assets/progression-routes.js',
  './assets/progression-audit.js',
  './assets/progression-cases.js',
  './assets/progression-scope.js',
  './assets/progression-merge.js',
  './assets/progression-task.js',
  './assets/progression-review.js',
  './assets/progression-library.js',
  './assets/progression-delivery.js',
  './assets/progression-projection.js',
  './assets/progression-engine.js',
  './assets/progression-book.js',
  './assets/economy-model.js',
  './assets/economy-formula.js',
  './assets/economy-values.js',
  './assets/economy-tables.js',
  './assets/economy-curves.js',
  './assets/economy-plans.js',
  './assets/economy-edits.js',
  './assets/economy-sheets.js',
  './assets/economy-dependencies.js',
  './assets/economy-operations.js',
  './assets/economy-inventory.js',
  './assets/economy-production.js',
  './assets/economy-rewards.js',
  './assets/economy-calls.js',
  './assets/economy-process.js',
  './assets/economy-routes.js',
  './assets/economy-run.js',
  './assets/economy-scenarios.js',
  './assets/economy-sampling.js',
  './assets/economy-decisions.js',
  './assets/economy-session.js',
  './assets/economy-campaign.js',
  './assets/economy-statistics.js',
  './assets/economy-statement.js',
  './assets/economy-experiments.js',
  './assets/economy-validation.js',
  './assets/economy-batches.js',
  './assets/economy-checks.js',
  './assets/economy-slices.js',
  './assets/economy-analysis.js',
  './assets/economy-study-model.js',
  './assets/economy-search.js',
  './assets/economy-optimizer.js',
  './assets/economy-boundary.js',
  './assets/economy-sensitivity.js',
  './assets/economy-comparison.js',
  './assets/economy-worker.js',
  './assets/economy-sample.js',
  './assets/economy-lab-sample.js',
  './assets/economy-workshop-sample.js',
  './assets/economy-voyage-sample.js',
  './assets/economy-fleet-sample.js',
  './assets/economy-study-sample.js',
  './assets/economy-requests.js',
  './assets/economy-proposals.js',
  './assets/economy-trials.js',
  './assets/economy-evidence.js',
  './assets/economy-generation.js',
  './assets/economy-material.js',
  './assets/behavior-model.js',
  './assets/behavior-validation.js',
  './assets/behavior-charts.js',
  './assets/behavior-formula.js',
  './assets/behavior-tree.js',
  './assets/behavior-rules.js',
  './assets/behavior-rule-checks.js',
  './assets/behavior-timing.js',
  './assets/behavior-invoke.js',
  './assets/behavior-hierarchy.js',
  './assets/behavior-combination.js',
  './assets/behavior-data.js',
  './assets/behavior-decisions.js',
  './assets/behavior-senses.js',
  './assets/behavior-targets.js',
  './assets/behavior-parallel.js',
  './assets/behavior-derive.js',
  './assets/behavior-lab-model.js',
  './assets/behavior-test-model.js',
  './assets/behavior-joint-model.js',
  './assets/behavior-dependencies.js',
  './assets/behavior-versions.js',
  './assets/behavior-advanced-sample.js',
  './assets/behavior-run.js',
  './assets/behavior-checks.js',
  './assets/behavior-layout.js',
  './assets/behavior-test-sample.js',
  './assets/behavior-lab-sample.js',
  './assets/behavior-simulation.js',
  './assets/behavior-sim-space.js',
  './assets/behavior-sim-channels.js',
  './assets/behavior-sim-states.js',
  './assets/behavior-sim-steps.js',
  './assets/behavior-sim-calls.js',
  './assets/behavior-joint-slice.js',
  './assets/behavior-history.js',
  './assets/behavior-cases.js',
  './assets/behavior-experiment.js',
  './assets/behavior-joint-sample.js',
  './assets/behavior-sample.js',
  './assets/projects.js',
  './assets/mapping.js',
  './assets/rules.js',
  './assets/devices.js',
  './assets/controller.js',
  './assets/touch.js',
  './assets/screens.js',
  './assets/touch-edit.js',
  './assets/gestures.js',
  './assets/media.js',
  './assets/archive.js',
  './assets/matrix.js',
  './assets/checks.js',
  './assets/reach.js',
  './assets/load.js',
  './assets/templates.js',
  './assets/presentation.js',
  './assets/graphics.js',
  './assets/reports.js',
  './assets/guide.js',
  './assets/cycle.js',
  './assets/workspace.js',
  './assets/exchange-format.js',
  './assets/exchange-match.js',
  './assets/exchange-merge.js',
  './assets/exchange-history.js',
  './assets/exchange-graph.js',
  './assets/exchange-cycle.js',
  './assets/exchange-mapping.js',
  './assets/exchange-devices.js',
  './assets/exchange-delta.js',
  './assets/exchange-ui.js',
  './assets/exchange-export.js',
  './assets/exchange-preview.js',
  './assets/level-geometry.js',
  './assets/level-icons.js',
  './assets/level-sample.js',
  './assets/level-render.js',
  './assets/level-editor.js',
  './assets/level-panels.js',
  './assets/level-management.js',
  './assets/level-inspector.js',
  './assets/level-actions.js',
  './assets/level-input.js',
  './assets/level-selection.js',
  './assets/level-media.js',
  './assets/level-network.js',
  './assets/level-topology.js',
  './assets/level-versions.js',
  './assets/level-kits.js',
  './assets/level-history.js',
  './assets/level-layout.js',
  './assets/level-arrangement.js',
  './assets/level-batch.js',
  './assets/level-hotbar.js',
  './assets/level-navigation.js',
  './assets/level-space.js',
  './assets/level-patrol.js',
  './assets/level-spawn.js',
  './assets/level-bottom.js',
  './assets/level-ranges.js',
  './assets/level-routes.js',
  './assets/level-spatial-checks.js',
  './assets/level-generators.js',
  './assets/level-preview.js',
  './assets/level-check-panel.js',
  './assets/level-walk-rules.js',
  './assets/level-walk-space.js',
  './assets/level-walk.js',
  './assets/level-walk-events.js',
  './assets/level-walk-motion.js',
  './assets/level-walk-time.js',
  './assets/level-fields.js',
  './assets/level-trigger-form.js',
  './assets/level-events-view.js',
  './assets/level-player-form.js',
  './assets/level-journeys.js',
  './assets/level-walk-render.js',
  './assets/level-walk-panel.js',
  './assets/level-walk-control.js',
  './assets/level-walk-view.js',
  './assets/level-report.js',
  './assets/level-cases.js',
  './assets/level-path.js',
  './assets/behavior-navigation.js',
  './assets/behavior-joint.js',
  './assets/level-rule-checks.js',
  './assets/level-analysis-checks.js',
  './assets/level-analysis-forms.js',
  './assets/level-path-panel.js',
  './assets/level-validation-panel.js',
  './assets/level-report-render.js',
  './assets/level-report-panel.js',
  './assets/level-task.js',
  './assets/level-task-panel.js',
  './assets/level-scope.js',
  './assets/level-scope-ui.js',
  './assets/level-constraints.js',
  './assets/level-review.js',
  './assets/level-review-ui.js',
  './assets/level-delivery.js',
  './assets/level-engine.js',
  './assets/level-sheets.js',
  './assets/level-plates.js',
  './assets/level-reader.js',
  './assets/level-reader-file.js',
  './assets/level-export.js',
  './assets/level-delivery-panel.js',
  './assets/behavior-instance-task.js',
  './assets/behavior-review.js',
  './assets/behavior-evidence.js',
  './assets/behavior-delivery.js',
  './assets/behavior-documents.js',
  './assets/behavior-salvage.js',
  './assets/behavior-scope.js',
  './assets/behavior-destination.js',
  './assets/behavior-task.js',
  './assets/exchange-behavior.js',
  './assets/exchange-level.js',
  './assets/progression.css',
  './assets/progression-sample.js',
  './assets/exchange-progression.js',
  './assets/progression-art.js',
  './assets/progression-editor.js',
  './assets/progression-graph.js',
  './assets/progression-panels.js',
  './assets/progression-actions.js',
  './assets/progression-management.js',
  './assets/progression-paths.js',
  './assets/progression-groups.js',
  './assets/progression-layout.js',
  './assets/progression-navigation.js',
  './assets/progression-table.js',
  './assets/progression-numeric-ui.js',
  './assets/progression-curve-editor.js',
  './assets/progression-track-editor.js',
  './assets/progression-tier-editor.js',
  './assets/progression-tier-table.js',
  './assets/progression-walk-forms.js',
  './assets/progression-walk-manager.js',
  './assets/progression-walk-controls.js',
  './assets/progression-walk-panels.js',
  './assets/progression-verify.js',
  './assets/progression-route-ui.js',
  './assets/progression-audit-ui.js',
  './assets/progression-case-ui.js',
  './assets/progression-compare.js',
  './assets/progression-scope-ui.js',
  './assets/progression-library-ui.js',
  './assets/progression-task-ui.js',
  './assets/progression-review-ui.js',
  './assets/progression-trial-ui.js',
  './assets/progression-reader.js',
  './assets/progression-plates.js',
  './assets/progression-export.js',
  './assets/progression-delivery-ui.js',
  './assets/progression-input.js',
  './assets/exchange-economy.js',
  './assets/economy-view.js',
  './assets/economy-diagram.js',
  './assets/economy-forms.js',
  './assets/economy-lab.js',
  './assets/economy-grid.js',
  './assets/economy-table-panel.js',
  './assets/economy-curve-panel.js',
  './assets/economy-tuning.js',
  './assets/economy-trace.js',
  './assets/economy-operation-fields.js',
  './assets/economy-workshop.js',
  './assets/economy-rule-list.js',
  './assets/economy-records.js',
  './assets/economy-queue.js',
  './assets/economy-scenario-fields.js',
  './assets/economy-replay.js',
  './assets/economy-simulation.js',
  './assets/economy-experiment-forms.js',
  './assets/economy-experiment-view.js',
  './assets/economy-plots.js',
  './assets/economy-results.js',
  './assets/economy-findings.js',
  './assets/economy-batch-editor.js',
  './assets/economy-study-forms.js',
  './assets/economy-study-results.js',
  './assets/economy-study-compare.js',
  './assets/economy-request-forms.js',
  './assets/economy-proposal-view.js',
  './assets/economy-request-view.js',
  './assets/economy-request-editor.js',
  './assets/economy-study-editor.js',
  './assets/economy-map-tools.js',
  './assets/economy-wire-path.js',
  './assets/economy-editor.js',
  './assets/behavior-editor.js',
  './assets/behavior-geometry.js',
  './assets/behavior-graph.js',
  './assets/behavior-gestures.js',
  './assets/behavior-actions.js',
  './assets/behavior-library.js',
  './assets/behavior-steps.js',
  './assets/behavior-inspector.js',
  './assets/behavior-references.js',
  './assets/behavior-check-panel.js',
  './assets/behavior-debug.js',
  './assets/behavior-review-ui.js',
  './assets/behavior-ai.js',
  './assets/behavior-storage.js',
  './assets/behavior-plates.js',
  './assets/behavior-pages.js',
  './assets/behavior-reader.js',
  './assets/behavior-reader-file.js',
  './assets/behavior-export.js',
  './assets/behavior-delivery-ui.js',
  './assets/behavior-tools.js',
  './assets/behavior-panes.js',
  './assets/behavior-ports.js',
  './assets/behavior-tree-view.js',
  './assets/behavior-rules-view.js',
  './assets/behavior-timing-view.js',
  './assets/behavior-config-ui.js',
  './assets/behavior-reuse-ui.js',
  './assets/behavior-joint-ui.js',
  './assets/behavior-actions-ui.js',
  './assets/behavior-lab-forms.js',
  './assets/behavior-lab-map.js',
  './assets/behavior-lab-view.js',
  './assets/behavior-history-ui.js',
  './assets/behavior-live-charts.js',
  './assets/behavior-debug-ui.js',
  './assets/behavior-case-forms.js',
  './assets/behavior-verification-ui.js',
  './assets/exchange-ai.js',
  './app.js',
  './manifest.webmanifest',
  './assets/icon.svg',
  './assets/icon-192.png',
  './assets/icon-512.png',
  './assets/icon-maskable-512.png',
  './assets/apple-touch-icon.png'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME).then(function (cache) {
      return Promise.all(
        CORE_ASSETS.map(function (asset) {
          return cache.add(new Request(asset, { cache: 'reload' }));
        })
      );
    }).then(function () {
      return self.skipWaiting();
    })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(
        keys
          .filter(function (key) {
            return key.indexOf('capsule-board-') === 0 && key !== CACHE_NAME;
          })
          .map(function (key) {
            return caches.delete(key);
          })
      );
    }).then(function () {
      return self.clients.claim();
    })
  );
});

self.addEventListener('message', function (event) {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', function (event) {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Icons/images: cache-first with network fallback
  if (req.destination === 'image') {
    event.respondWith(
      caches.match(req).then(function (cached) {
        if (cached) return cached;
        return fetch(req).then(function (res) {
          if (res && res.status === 200 && res.type === 'basic') {
            const copy = res.clone();
            caches.open(CACHE_NAME).then(function (cache) {
              cache.put(req, copy);
            });
          }
          return res;
        });
      })
    );
    return;
  }

  // App shell & navigations: network-first so updates apply immediately, fallback to cache offline
  event.respondWith(
    fetch(req)
      .then(function (res) {
        if (res && res.status === 200 && res.type === 'basic') {
          const copy = res.clone();
          caches.open(CACHE_NAME).then(function (cache) {
            cache.put(req, copy);
          });
        }
        return res;
      })
      .catch(function () {
        return caches.match(req).then(function (cached) {
          if (cached) return cached;
          if (req.mode === 'navigate') {
            return caches.match('./index.html');
          }
          return new Response('Offline', { status: 503, statusText: 'Service Unavailable' });
        });
      })
  );
});

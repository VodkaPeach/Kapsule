/**
 * Decoupled generic defaults for the Capsule Graph Board.
 * No project-specific documents, no statuses, no tiers.
 */
(function (global) {
  'use strict';

  const DEFAULT_GROUPS = [
    { id: 'grp-1', name: '核心动词', color: '#2563eb' },
    { id: 'grp-2', name: '资源与消耗', color: '#0f766e' },
    { id: 'grp-3', name: '道具与能力', color: '#b45309' },
    { id: 'grp-4', name: '场景与规则', color: '#6d28d9' }
  ];

  const DEFAULT_RELATION_TYPES = [
    { id: 'rel-depend',  name: '依赖', color: '#2563eb', dash: 'solid',  direction: 'forward' },
    { id: 'rel-consume', name: '消耗', color: '#dc2626', dash: 'dashed', direction: 'forward' },
    { id: 'rel-unlock',  name: '解锁', color: '#059669', dash: 'solid',  direction: 'forward' },
    { id: 'rel-synergy', name: '协同', color: '#7c3aed', dash: 'solid',  direction: 'both' },
    { id: 'rel-counter', name: '制约', color: '#d97706', dash: 'dotted', direction: 'forward' },
    { id: 'rel-trigger', name: '触发', color: '#0891b2', dash: 'dashed', direction: 'forward' }
  ];

  /**
   * Parse newline-separated text (plain lines or Markdown bullets) into capsule titles.
   */
  function parseBatchCapsuleLines(rawText) {
    return String(rawText || '')
      .split(/\r?\n/)
      .map(function (line) {
        return line
          .trim()
          .replace(/^[-*+•]\s+/, '')
          .replace(/^\d+[.)、]\s*/, '')
          .replace(/^\*\*(.*?)\*\*$/, '$1')
          .trim();
      })
      .filter(Boolean);
  }

  global.BoardDefaults = {
    DEFAULT_GROUPS: DEFAULT_GROUPS,
    DEFAULT_RELATION_TYPES: DEFAULT_RELATION_TYPES,
    parseBatchCapsuleLines: parseBatchCapsuleLines
  };
})(window);

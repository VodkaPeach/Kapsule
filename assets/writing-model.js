'use strict';
(() => {
  const G = (window.GW = {});
  const id = (prefix) =>
    prefix +
    '-' +
    (globalThis.crypto?.randomUUID?.() ||
      Date.now().toString(36) + '-' + Math.random().toString(36).slice(2));
  const plain = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
  const valid = (v) =>
    typeof v === 'string' &&
    v.trim() !== '' &&
    v.length <= 256 &&
    !/[\u0000-\u001f]/.test(v) &&
    !['constructor', '__proto__', 'prototype'].includes(v);
  const check = (ok, message) => {
    if (!ok) throw Error('文案 · ' + message);
  };
  const collections = ['entries', 'usages', 'revisions', 'decisions', 'batches', 'folders', 'filters'];
  const baseSize = collections.length;
  const features = [];
  function empty() {
    return { language: 'zh-CN', ...Object.fromEntries(collections.map((key) => [key, []])) };
  }
  function validate(project) {
    const w = project.writing;
    check(plain(w) && valid(w.language), '缺少工程文案库或原文语言');
    // Older v10 files predate additive writing collections. Normalize only the detached project.
    for (const k of collections.slice(baseSize)) if (!Object.hasOwn(w, k)) w[k] = [];
    for (const k of Object.keys(w)) check(k === 'language' || collections.includes(k), '暂不支持的资料 ' + k);
    for (const k of collections) {
      check(Array.isArray(w[k]), '资料不完整 · ' + k);
      const seen = new Set();
      for (const row of w[k]) {
        check(plain(row) && valid(row.id) && !seen.has(row.id), '标识无效或重复 · ' + k);
        seen.add(row.id);
      }
    }
    for (const feature of features) feature.validate?.(project);
  }
  Object.assign(G, { id, valid, plain, check, collections, features, empty, validate });
})();

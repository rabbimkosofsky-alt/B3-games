/* Teacher page: pictures a student can see, grouped for the "Pictures used for words" panel.
   Pure (no DOM): every picture appears exactly once, in exactly one category, blocked ones are
   kept apart in their own "Blocked" group, and the category counts always add up to the total. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.ShorashimPictureGroups = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  // lists: arrays of picture values (emoji text, builtin:... keys, data:/https: urls) in any order, duplicates allowed.
  // blocked: the teacher's Block list. groupOf(value) -> category name. categories: the category order.
  function groupPictures(lists, blocked, groupOf, categories) {
    const block = new Set((blocked || []).map(v => String(v || '').trim()).filter(Boolean));
    const seen = new Set(), visible = [];
    (lists || []).forEach(list => (Array.isArray(list) ? list : []).forEach(raw => {
      const v = String(raw == null ? '' : raw).trim();
      if (!v || seen.has(v) || block.has(v)) return;
      seen.add(v); visible.push(v);
    }));
    const groups = new Map((categories || []).map(c => [c, []]));
    visible.forEach(v => { const g = groupOf(v); if (!groups.has(g)) groups.set(g, []); groups.get(g).push(v); });
    const blockedList = [...block];
    const out = [...groups.entries()].filter(([, items]) => items.length).map(([name, items]) => ({ name, items, count: items.length }));
    const sum = out.reduce((n, g) => n + g.count, 0);
    return { groups: out, blocked: blockedList, total: visible.length, sum, blockedCount: blockedList.length };
  }

  return { groupPictures };
});

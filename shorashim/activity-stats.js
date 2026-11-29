/* Shorashim student page: keeps the small  rec.stats  block the teacher dashboard reads
   (answers and accuracy per day, active seconds per day, words missed most, when a word became mastered).
   Nothing here changes what the student sees. Loaded after app.js, mastery-core.js, shorashim-words.js, class-metrics-core.js. */
(function () {
  'use strict';
  const C = window.ShorashimClass, M = window.ShorashimMastery;
  if (!C || !M) return;
  let timer = null, lastSeconds = null;

  const rec = () => { try { return student(); } catch (e) { return null; } };
  function saveSoon() { clearTimeout(timer); timer = setTimeout(() => { try { saveDB(); } catch (e) { /* offline */ } }, 1500); }

  window.addEventListener('shorashim-answer', e => {
    const s = rec(), d = e.detail || {}; if (!s || !d.key) return;
    const now = Date.now(); C.recordAnswer(s, d.key, !!d.ok, now);
    try {
      const g = window.B3Words && window.B3Words.groups('shorashim', s).find(x => x.keys.includes(d.key));
      if (g) C.markMastered(s, g, now);
    } catch (err) { /* the answer is already counted */ }
    saveSoon();
  });

  // Active time per day: the page already counts totalActiveSeconds while the boy is studying; record the difference.
  setInterval(() => {
    const s = rec(); if (!s) return;
    const now = Number(s.totalActiveSeconds) || 0;
    if (lastSeconds === null) { lastSeconds = now; return; }
    const diff = now - lastSeconds; lastSeconds = now;
    if (diff > 0 && diff < 600) { C.recordSeconds(s, diff, Date.now()); saveSoon(); }
  }, 5000);
})();

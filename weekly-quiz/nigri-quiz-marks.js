/* Weekly Quiz — "Send marks to Nigri" button (next to End quiz in the control panel).
 * Sends each finished boy's mark for THIS quiz, using the teacher's own Nigri login (NigriConnect), never a shared key.
 * Every boy that was sent gets a record on the quiz (launches/<id>/nigriMarks/<studentId>) and a ✓ in the live table.
 * A boy that already has a record is never sent again, so pressing the button twice cannot double a mark.
 * (The older "Send to Nigri" in Results, which also adds PDF reports, is separate and untouched.) */
(function () {
  'use strict';
  if (typeof db === 'undefined' || typeof liveLaunch === 'undefined') return;

  // Nigri spells names its own way (same table as nigri-sync.js; that file is switched off on staging, so it is not reused).
  const NIGRI_NAMES = {
    chaim_chaikin: 'Chaikin Mayer Chaim', yossi_gourarie: 'Gourarie Yossi', sholom_huebner: 'Huebner Sholom DovBer',
    moshe_lapine: 'Lapine Moshe', kehos_notik: 'Notik Kehos', yisroel_oirechman: 'Oirechman Yisroel', berel_raichik: 'Raichik Berel',
    moshe_raichman: 'Raichman Moshe Tuvia', avrohom_rosenfeld: 'Rosenfeld Avrohom', levi_rozmarin: 'Rozmarin Levi',
    arik_traxler: 'Traxler Arik', ari_greenberg: 'Greenberg Ari', zev_rosenfeld: 'Rosenfeld Zev',
    levi_schtroks: 'Schtroks Levi', yisroel_aryeh_simmonds: 'Simmonds Yisroel Aryeh', leibel_vogel: 'Vogel Leibel',
    leib_wolf: 'Wolf Yisroel Arye Leib'
  };
  const sectionFor = classId => classId === 'wt' ? 'B3 WT' : classId === 'et' ? 'B3 ET' : classLabel(classId);
  function topicFor(skill) {
    if (skill === 'general') return '';
    if (skill === 'shorashim') return 'Shoroshim';
    if (skill === 'translation') return 'Chumash Translation';
    if (skill === 'mixed' || skill === 'integrated') return 'Chumash';
    return 'Chumash Comprehension';
  }
  const isoToday = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };

  // One boy's mark for the quiz that is out: a percentage, only once he has finished.
  function quizMark(studentId) {
    const done = !!(completions[activeLaunchId] && completions[activeLaunchId][studentId]);
    if (!done) return null;
    const qs = liveQuestions(); if (!qs.length) return null;
    let points = 0; qs.forEach((_, i) => { const r = responseFor(studentId, i); if (r) points += WQTypes.pointsOf(r); });
    return Math.round(points / qs.length * 100);
  }
  const sentRecord = id => (liveLaunch && liveLaunch.nigriMarks && liveLaunch.nigriMarks[id]) || null;
  window.nigriMarkSent = sentRecord;

  // Who would go now: finished and not yet sent.
  function plan() {
    const rows = rosterRowsForLaunch(), toSend = [], already = [], notDone = [];
    rows.forEach(st => {
      if (sentRecord(st.id)) { already.push(st); return; }
      const m = quizMark(st.id);
      if (m === null) notDone.push(st); else toSend.push({ id: st.id, name: st.name, nigriName: NIGRI_NAMES[st.id] || st.name, mark: m });
    });
    return { toSend, already, notDone };
  }

  const btn = () => byId('nigriMarksBtn');
  function refreshButton() {
    const b = btn(); if (!b) return;
    const out = !!liveLaunch;
    const p = out ? plan() : { toSend: [], already: [], notDone: [] };
    b.disabled = !out || sending;
    b.textContent = !out ? 'Send marks to Nigri' : (p.toSend.length ? 'Send marks to Nigri (' + p.toSend.length + ')' : 'Send marks to Nigri');
    b.title = !out ? '' : (p.toSend.length ? 'Sends the marks of ' + p.toSend.length + ' finished boy' + (p.toSend.length === 1 ? '' : 's') + ' who have not been sent yet.' : (p.already.length ? 'Every finished boy has already been sent.' : 'No boy has finished yet.'));
  }
  let sending = false;

  async function sendQuizMarksToNigri() {
    if (!activeLaunchId || !liveLaunch || sending) return;
    const status = byId('nigriMarksStatus'), say = (t, cls) => { if (status) { status.textContent = t; status.className = 'small nigri-status ' + (cls || ''); } };
    const p = plan();
    if (!p.toSend.length) { alert(p.already.length ? 'Every boy who finished has already been sent to Nigri.' : 'No boy has finished this quiz yet, so there is no mark to send.'); return; }
    // A teacher uses his own Nigri login; stop (nothing sent) if he has not connected it.
    const blocked = window.NigriConnect ? await window.NigriConnect.cannotSync() : 'The Nigri sync helper did not load. Refresh the page.';
    if (blocked) { say(blocked, 'err'); alert(blocked); return; }
    const snap = liveLaunch.quizSnapshot || {}, title = snap.title || 'Weekly Quiz';
    const old = liveLaunch.nigriSync ? '\n\nNote: this quiz was already sent from Results ("Send to Nigri"). Sending here adds another mark on Nigri.' : '';
    if (!confirm('Send ' + p.toSend.length + ' mark' + (p.toSend.length === 1 ? '' : 's') + ' for “' + title + '” to Nigri with your own Nigri login?\n\n'
      + p.toSend.map(x => x.name + ': ' + x.mark + '%').join('\n')
      + (p.already.length ? '\n\nAlready sent, skipped: ' + p.already.map(x => x.name).join(', ') : '')
      + (p.notDone.length ? '\nNot finished yet, not sent: ' + p.notDone.map(x => x.name).join(', ') : '') + old)) return;
    const id = activeLaunchId, ref = db.ref(QROOT + '/launches/' + id);
    sending = true; refreshButton(); say('Sending… this can take up to a minute.');
    // Another open control panel cannot send at the same moment.
    let claimed = false;
    try {
      const claim = await ref.child('nigriSending').transaction(cur => (cur && Date.now() - Number(cur) < 3 * 60 * 1000) ? undefined : Date.now());
      claimed = !!claim.committed;
      if (!claimed) { say('Marks are already being sent from another screen. Wait a minute and look again.', 'err'); return; }
      const body = {
        class_section: sectionFor(liveLaunch.classId), topic: topicFor(snap.skillType), test_name: title, type: 'quiz', date: isoToday(), description: '',
        students: p.toSend.map(x => ({ name: x.nigriName, mark: x.mark, attendance: 'present' }))
      };
      const ownerSend = () => window.NigriAuth.request('/sync-marks', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(r => r.response);
      const sent = await window.NigriConnect.sendMarks(body, ownerSend);
      const res = sent && sent.response, data = res ? await res.json().catch(() => ({})) : {};
      if (res && res.ok && data.status === 'success') {
        const failed = (data.results || []).map(String).filter(r => r.includes('FAILED'));
        const ok = p.toSend.filter(x => !failed.some(f => f.includes(x.nigriName)));
        const updates = {}; ok.forEach(x => { updates['nigriMarks/' + x.id] = { mark: x.mark, at: TS(), testId: String(data.test_id || '') }; });
        if (Object.keys(updates).length) await ref.update(updates);
        say('Sent ' + ok.length + ' mark' + (ok.length === 1 ? '' : 's') + ' to Nigri' + (data.test_id ? ' (mark #' + data.test_id + ')' : '') + '.' + (failed.length ? ' Nigri refused: ' + failed.join('; ') + ' — press the button again to retry those.' : ''), failed.length ? 'err' : 'ok');
      } else {
        say('Nigri did not save the marks: ' + (data.detail || data.error || 'Unknown error (' + (res ? res.status : 'no answer') + ').') + ' Nothing was marked as sent.', 'err');
      }
    } catch (e) {
      console.error(e); say('Could not send: ' + (e && e.message ? e.message : e) + ' Nothing was marked as sent.', 'err');
    } finally {
      if (claimed) { try { await ref.child('nigriSending').remove(); } catch (e) { /* it expires by itself */ } }
      sending = false; refreshButton();
    }
  }
  window.sendQuizMarksToNigri = sendQuizMarksToNigri;
  window.refreshNigriMarksButton = refreshButton;

  // Show the button only where the school gate says this teacher's school syncs to Nigri (the owner always passes).
  const b0 = btn(); if (b0) { b0.hidden = true; if (window.B3NigriGate) window.B3NigriGate.ready.then(r => { b0.hidden = !(r && r.allowed); refreshButton(); }); }
  setInterval(refreshButton, 3000);
  refreshButton();
})();

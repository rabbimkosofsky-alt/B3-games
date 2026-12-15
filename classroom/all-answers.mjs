// All answers: every student's answer to one question, big, on most of the screen, to see and mark them quickly.
// Students with the same answer are one card: its mark (✓ right, ½ partly, ✗ not right, or the points) is the mark for
// that answer, for all of them and for anyone who gives it later (item.verdicts, data.setVerdict, as Mark by question).
// ◀ ▶ (or the arrow keys) go to the other questions; a name opens that student's work.
import {esc, attempt, toast, kindIcon} from "./ui.mjs";
import {TYPES, gradeAll, answerSig, questionTitle} from "./worktypes/core.mjs";
import {wordList} from "./texts.mjs";
import {answerSummary, answered} from "./marking.mjs";

const pts = n => Number.isInteger(n) ? String(n) : n.toFixed(1);
const HEBREW = /[֐-׿]/;

export async function openAllAnswers({data, viewer, givenId, itemId, me = null, readOnly = false}) {
  let d = await data.givenDetail(viewer, givenId);
  let wordText = () => "";
  if (d.assignment.source?.kind === "text") {
    try {
      const t = await data.text(viewer, d.assignment.source.text_id, {teacherId: d.assignment.teacher_id});
      const map = new Map(wordList(t, d.assignment.source.from, d.assignment.source.to).map(w => [w.id, String(w.text ?? w.he ?? "").replace(/[֑-ֽ֯׀׃]/g, "")]));
      wordText = id => map.get(id) ?? "";
    } catch { /* the answers still show their points */ }
  }
  const items = () => d.assignment.items ?? [];
  let idx = Math.max(0, items().findIndex(x => x.id === itemId)), filter = "all", groups = [];
  // The cards keep their places while the view is open (a card just marked does not jump away); new answers go last.
  const placed = new Map();
  const dlg = document.createElement("dialog");
  dlg.className = "aa-full";
  dlg.setAttribute("aria-labelledby", "aaTitle");
  document.body.append(dlg);

  // The students who started, grouped by their answer to this question (no answer: one group too).
  function grouped(item) {
    const rows = d.rows.filter(r => r.submission && r.submission.status !== "assigned"), by = new Map();
    for (const {student, submission: s} of rows) {
      const a = (s.answers ?? {})[item.id], has = answered(item, a), sig = has ? answerSig(item, a) : "";
      const g = gradeAll(items(), s.answers ?? {}, s.overrides ?? {}).items.find(x => x.id === item.id);
      // A select question with one part: its words alone (no "1:" before them).
      const one = item.type === "select" && (item.config?.questions?.length ?? 0) <= 1;
      if (!by.has(sig)) by.set(sig, {sig, has, g, sum: one ? answerSummary(item, a, wordText).replace(/^1: /, "") : answerSummary(item, a, wordText), people: [], needs: false});
      const grp = by.get(sig);
      grp.people.push({student, s, own: s.overrides?.[item.id] ?? null});
      if (has && g.review && !g.overridden) grp.needs = true;
    }
    const list = [...by.values()], seen = placed.get(item.id) ?? [];
    const fresh = list.filter(g => !seen.includes(g.sig)).sort((x, y) => (y.has - x.has) || (y.needs - x.needs) || (y.people.length - x.people.length));
    const order = [...seen.filter(sig => by.has(sig)), ...fresh.map(g => g.sig)];
    placed.set(item.id, order);
    return order.map(sig => by.get(sig));
  }
  function card(grp, gi, item) {
    const {g, has, sum, people, needs} = grp, verdict = item.verdicts?.[grp.sig];
    const value = verdict ?? (people.length === 1 ? people[0].own : null);
    const earned = g.earned, possible = g.possible || 0;
    const state = !has ? "none" : needs ? "needs" : earned >= possible && possible > 0 ? "right" : earned <= 0 ? "wrong" : "half";
    const btn = (v, sym, label, on) => `<button type="button" class="aa-mk ${v}${on ? " on" : ""}" data-aa-mark="${v}" aria-pressed="${on}" ${readOnly ? "disabled" : ""}><b>${sym}</b> ${label}</button>`;
    const marked = value != null && value !== "";
    return `<article class="aa-card ${state}${people.some(p => p.s.id === me) ? " me" : ""}" data-g="${gi}">
      <div class="aa-text${HEBREW.test(sum) ? " he" : ""}" dir="auto">${sum ? esc(sum) : has ? `<a href="#/work/${esc(people[0].s.id)}" data-aa-open>See ${people.length > 1 ? "their" : "his"} work</a>` : `<span class="muted">No answer yet</span>`}</div>
      <div class="aa-people">${people.map(p => `<a class="aa-name" href="#/work/${esc(p.s.id)}" data-aa-open>${esc(p.student.display_name)}</a>`).join("")}
        ${people.length > 1 && has ? `<span class="chip same-chip">${people.length} the same</span>` : ""}</div>
      ${has ? `<div class="aa-marks">
        ${btn("full", "✓", "Right", marked ? +value === possible : earned >= possible && possible > 0)}
        ${possible > 0 ? btn("half", "½", "Partly", marked ? +value > 0 && +value < possible : earned > 0 && earned < possible) : ""}
        ${btn("none", "✗", "Not right", marked ? +value === 0 : earned <= 0)}
        <label class="aa-pts">Points <input type="number" step="0.5" min="0" max="${possible}" data-aa-pts value="${marked ? esc(String(value)) : ""}" placeholder="${pts(g.auto)}" aria-label="Points for ${esc(people.map(p => p.student.display_name).join(", "))}" ${readOnly ? "disabled" : ""}> / ${pts(possible)}</label>
      </div>
      <p class="aa-state">${needs ? `<span class="chip warn">to check</span> ` : ""}${marked ? `Your mark: ${pts(+value)} / ${pts(possible)}${people.length > 1 ? `, for all ${people.length}` : ""}` : g.nokey ? `No answer key yet: mark it` : `Automatic: ${pts(g.auto)} / ${pts(possible)}`}</p>` : ""}
    </article>`;
  }
  function draw() {
    const list = items();
    if (!list.length) { dlg.innerHTML = `<div class="aa-head"><h2 id="aaTitle">All answers</h2><button type="button" class="btn ghost" data-aa-close>Close</button></div><p class="empty">This assignment has no questions.</p>`; return; }
    idx = Math.min(Math.max(0, idx), list.length - 1);
    const item = list[idx], all = grouped(item), possible = gradeAll([item], {}, {}).possible;
    const started = all.reduce((n, g) => n + g.people.length, 0), answeredN = all.filter(g => g.has).reduce((n, g) => n + g.people.length, 0);
    const count = {all: all.length, needs: all.filter(g => g.needs).length, none: all.filter(g => !g.has).length};
    if (filter !== "all" && !count[filter]) filter = "all";
    groups = all;
    const shown = all.map((g, i) => [g, i]).filter(([g]) => filter === "all" || (filter === "needs" ? g.needs : !g.has));
    const keep = dlg.querySelector(".aa-grid")?.scrollTop ?? 0;
    dlg.innerHTML = `<div class="aa-head">
        <button type="button" class="btn aa-nav" data-aa-go="-1" ${idx ? "" : "disabled"} aria-label="The question before">◀</button>
        <div class="aa-title"><span class="num">${idx + 1}</span>${kindIcon(item.type)}<div><h2 id="aaTitle">${esc(item.prompt || questionTitle(item))}</h2>
          <small>Question ${idx + 1} of ${list.length} · ${esc(item.prompt ? questionTitle(item) : TYPES[item.type]?.label ?? item.type)} · ${pts(possible)} point${possible === 1 ? "" : "s"} · ${answeredN} of ${d.rows.length} answered</small></div></div>
        <button type="button" class="btn aa-nav" data-aa-go="1" ${idx < list.length - 1 ? "" : "disabled"} aria-label="The next question">▶</button>
        <button type="button" class="btn ghost aa-close" data-aa-close aria-label="Close">✕</button></div>
      <div class="aa-bar"><div class="seg-tabs" role="tablist" aria-label="Which answers">
        ${[["all", `All answers (${count.all})`], ["needs", `To check (${count.needs})`], ["none", `No answer (${count.none})`]].map(([k, l]) => `<button type="button" role="tab" data-aa-filter="${k}" aria-selected="${filter === k}" ${k !== "all" && !count[k] ? "disabled" : ""}>${l}</button>`).join("")}</div>
        <p class="muted small">Students with the same answer are one card: one mark counts for all of them, and for anyone who gives that answer later.</p></div>
      <div class="aa-grid">${started ? shown.map(([g, i]) => card(g, i, item)).join("") : `<p class="empty">No student has started yet.</p>`}</div>`;
    const grid = dlg.querySelector(".aa-grid"); if (grid) grid.scrollTop = keep;
  }
  async function reload() { d = await data.givenDetail(viewer, givenId); draw(); }
  async function markGroup(gi, value) {
    const grp = groups[gi], item = items()[idx]; if (!grp || readOnly) return;
    d.assignment = await data.setVerdict(viewer, d.assignment.id, item.id, grp.sig, value);
    await reload();
    toast(value === "" ? "Back to the automatic points." : grp.people.length > 1 ? `Marked for all ${grp.people.length} with this answer, and anyone who gives it later.` : "Marked. Anyone who gives the same answer gets the same.");
  }
  dlg.addEventListener("click", e => {
    const t = e.target;
    if (t.closest("[data-aa-open]")) { dlg.close(); return; }
    if (t.closest("[data-aa-close]")) { dlg.close(); return; }
    const go = t.closest("[data-aa-go]"); if (go) { idx += +go.dataset.aaGo; filter = "all"; draw(); dlg.querySelector(".aa-grid")?.scrollTo(0, 0); return; }
    const f = t.closest("[data-aa-filter]"); if (f) { filter = f.dataset.aaFilter; draw(); return; }
    const mk = t.closest("[data-aa-mark]");
    if (mk) {
      const gi = +mk.closest("[data-g]").dataset.g, possible = groups[gi]?.g.possible ?? 0;
      const v = mk.dataset.aaMark === "full" ? possible : mk.dataset.aaMark === "half" ? possible / 2 : 0;
      // Pressed again, the teacher's mark comes off (back to the automatic points).
      const again = mk.classList.contains("on") && items()[idx].verdicts?.[groups[gi]?.sig] != null;
      attempt(() => markGroup(gi, again ? "" : v), mk);
    }
  });
  dlg.addEventListener("change", e => { const inp = e.target.closest("[data-aa-pts]"); if (inp) attempt(() => markGroup(+inp.closest("[data-g]").dataset.g, inp.value)); });
  const onKey = e => {
    if (!dlg.open || e.target.matches?.("input, textarea, select")) return;
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") { const n = idx + (e.key === "ArrowRight" ? 1 : -1); if (n >= 0 && n < items().length) { idx = n; filter = "all"; draw(); e.preventDefault(); } }
  };
  document.addEventListener("keydown", onKey);
  // New answers come in while it is open (not while the teacher is typing points).
  const off = data.subscribe?.("submissions", () => { const a = document.activeElement; if (dlg.open && !(a?.matches?.("input") && dlg.contains(a))) reload(); });
  dlg.addEventListener("close", () => { off?.(); document.removeEventListener("keydown", onKey); dlg.remove(); });
  draw();
  dlg.showModal();
  return dlg;
}

// Mark by question: one page to mark a whole class. For each question, every student's answer with its points (the
// automatic score, which the teacher can change, or ✓ full / ✗ none); at the end each student's total, a mark and
// "Return with mark". Each student's own page still works the same (the same points and marks).
import {esc, $, $$, attempt, toast, statusChip} from "../ui.mjs";
import {STATUS_LABELS} from "../model.mjs";
import {TYPES, gradeAll} from "../worktypes/core.mjs";
import {wordList} from "../texts.mjs";
import {answerSummary, answered} from "../marking.mjs";

const RETURNABLE = ["turned_in", "returned_marked", "corrections"];
const pts = n => Number.isInteger(n) ? String(n) : n.toFixed(1);

export default async function mark(ctx, root) {
  const {data, viewer} = ctx, ro = ctx.readOnly;
  let d = await data.givenDetail(viewer, ctx.params[0]);
  // Words of the text, to show answers that are words of the text.
  let wordText = () => "";
  if (d.assignment.source?.kind === "text") {
    try {
      const t = await data.text(viewer, d.assignment.source.text_id, {teacherId: d.assignment.teacher_id});
      const map = new Map(wordList(t, d.assignment.source.from, d.assignment.source.to).map(w => [w.id, String(w.text ?? w.he ?? "").replace(/[֑-ֽ֯׀׃]/g, "")]));
      wordText = id => map.get(id) ?? "";
    } catch { /* the answers still show their points */ }
  }
  const items = d.assignment.items ?? [];
  // Work that can be marked: started, turned in, returned (not "assigned", nothing there yet).
  const working = () => d.rows.filter(r => r.submission && r.submission.status !== "assigned");
  function draw() {
    const rows = working(), keep = window.scrollY;
    const grades = new Map(rows.map(r => [r.submission.id, gradeAll(items, r.submission.answers ?? {}, r.submission.overrides ?? {})]));
    root.innerHTML = `
      <nav class="crumbs"><a href="#/library${d.assignment.folder_id ? "/" + esc(d.assignment.folder_id) : ""}">Library</a> › <a href="#/given/${esc(d.given.id)}">Student work</a> › <span>Mark by question</span></nav>
      <div class="row between wrap"><h1>${esc(d.assignment.title)}</h1>
        <div class="seg-tabs" role="tablist"><a href="#/given/${esc(d.given.id)}" role="tab">By student</a><a href="#/mark/${esc(d.given.id)}" role="tab" aria-selected="true">Mark by question</a></div></div>
      <p class="muted">${esc(d.class.name)} · ${rows.length} of ${d.rows.length} students have started · Change a student's points, or ✓ / ✗ for full or none. The total and the mark are at the end.</p>
      ${!items.length ? `<p class="empty">This assignment has no questions to mark. Open a student's work to mark it.</p>` : ""}
      ${items.map((item, i) => {
        const possible = gradeAll([item], {}, {}).possible;
        return `<section class="card mark-q" data-item="${esc(item.id)}">
          <header class="row wrap"><span class="num">${i + 1}</span><span aria-hidden="true">${TYPES[item.type]?.icon ?? ""}</span>
            <div class="grow"><strong>${esc(item.prompt || TYPES[item.type]?.label || item.type)}</strong><small class="muted">${esc(TYPES[item.type]?.label ?? item.type)} · ${pts(possible)} point${possible === 1 ? "" : "s"}</small></div></header>
          ${rows.length ? `<div class="table-wrap"><table class="mark-table"><thead><tr><th scope="col">Student</th><th scope="col">Answer</th><th scope="col">Points</th><th scope="col"><span class="sr">Full or none</span></th></tr></thead><tbody>
            ${rows.map(({student, submission: s}) => {
              const g = grades.get(s.id).items.find(x => x.id === item.id) ?? {earned: 0, possible, auto: 0, review: false, overridden: false};
              const a = (s.answers ?? {})[item.id], sum = answerSummary(item, a, wordText), has = answered(item, a);
              // Nothing answered: nothing to check (it has no points).
              const needs = has && g.review && !g.overridden;
              return `<tr data-sub="${esc(s.id)}" class="${needs ? "needs" : ""}">
                <th scope="row">${esc(student.display_name)}</th>
                <td class="ans"${/[֐-׿]/.test(sum) ? ' dir="auto"' : ""}>${sum ? esc(sum) : has ? `<a href="#/work/${esc(s.id)}">See his work</a>` : `<span class="muted">No answer</span>`}${needs ? ` <span class="chip warn">to check</span>` : ""}</td>
                <td class="pts"><input type="number" step="0.5" min="0" max="${g.possible}" data-pts="${esc(item.id)}" value="${s.overrides?.[item.id] ?? ""}" placeholder="${pts(g.auto)}" aria-label="Points for ${esc(student.display_name)}, question ${i + 1} (automatic: ${pts(g.auto)})" ${ro ? "disabled" : ""}> <span class="muted">/ ${pts(g.possible)}</span></td>
                <td class="quick">${ro ? "" : `<button type="button" class="btn small" data-full="${esc(item.id)}" data-max="${g.possible}" title="Full points">✓</button><button type="button" class="btn small" data-none="${esc(item.id)}" title="No points">✗</button>`}</td></tr>`;
            }).join("")}</tbody></table></div>` : `<p class="empty">No student has started yet.</p>`}
        </section>`;
      }).join("")}
      ${rows.length && items.length ? `<section class="card mark-q mark-totals"><header><strong>Totals and marks</strong></header><div class="table-wrap"><table class="mark-table"><thead><tr><th scope="col">Student</th><th scope="col">Status</th><th scope="col">Points</th><th scope="col">Mark</th><th scope="col"><span class="sr">Return</span></th></tr></thead><tbody>
        ${rows.map(({student, submission: s}) => { const g = grades.get(s.id);
          return `<tr data-sub="${esc(s.id)}"><th scope="row"><a href="#/work/${esc(s.id)}">${esc(student.display_name)}</a></th><td>${statusChip(s.status, STATUS_LABELS)}</td>
            <td>${pts(g.earned)} / ${pts(g.possible)}${g.percent != null ? ` <b>(${g.percent}%)</b>` : ""}</td>
            <td><input data-mark maxlength="20" value="${esc(s.mark ?? "")}" placeholder="${g.percent ?? ""}" aria-label="Mark for ${esc(student.display_name)}" ${ro ? "disabled" : ""}></td>
            <td>${ro ? "" : RETURNABLE.includes(s.status) ? `<button type="button" class="btn small primary" data-return>${s.status === "returned_marked" ? "Update mark" : "Return with mark"}</button>` : `<span class="muted small">Not turned in yet</span>`}</td></tr>`; }).join("")}
        </tbody></table></div></section>` : ""}`;
    window.scrollTo(0, keep);
  }
  const subOf = el => d.rows.find(r => r.submission?.id === el.closest("[data-sub]")?.dataset.sub)?.submission;
  async function setPoints(s, itemId, value) {
    const updated = await data.setOverrides(viewer, s.id, {[itemId]: value});
    Object.assign(s, updated); draw();
  }
  root.onchange = e => {
    const inp = e.target.closest("[data-pts]"); if (!inp) return;
    const s = subOf(inp); if (s) attempt(async () => { await setPoints(s, inp.dataset.pts, inp.value); toast("Points saved."); });
  };
  root.onclick = e => {
    const full = e.target.closest("[data-full]"), none = e.target.closest("[data-none]"), ret = e.target.closest("[data-return]");
    if (full || none) { const s = subOf(e.target); if (s) attempt(() => setPoints(s, (full ?? none).dataset.full ?? none.dataset.none, full ? full.dataset.max : 0)); return; }
    if (ret) {
      const s = subOf(ret), row = ret.closest("tr"), m = $("[data-mark]", row).value.trim() || $("[data-mark]", row).placeholder;
      if (!s) return;
      attempt(async () => { const updated = await data.returnWork(viewer, s.id, {mode: "marked", mark: m}); Object.assign(s, updated); draw(); toast(`Returned with the mark ${m}.`); });
    }
  };
  draw();
  const off = data.subscribe("submissions", async () => { if (root.contains(document.activeElement) && document.activeElement.matches("input")) return; d = await data.givenDetail(viewer, ctx.params[0]); draw(); });
  return off;
}

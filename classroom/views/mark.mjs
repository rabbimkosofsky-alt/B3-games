// Mark by question: one page to mark a whole class. For each question, every student's answer with its points (the
// automatic score, which the teacher can change, or ✓ full / ✗ none); at the end each student's total, a mark and
// "Return with mark". Students with the same answer are one row: its mark is the mark for that answer, for all of them
// and for anyone who gives it later (item.verdicts). A question with no answer key yet waits for these marks.
import {esc, $, $$, attempt, toast, statusChip, kindIcon} from "../ui.mjs";
import {STATUS_LABELS} from "../model.mjs";
import {TYPES, gradeAll, answerSig, questionTitle} from "../worktypes/core.mjs";
import {wordList} from "../texts.mjs";
import {answerSummary, answered} from "../marking.mjs";
import {openAllAnswers} from "../all-answers.mjs";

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
          <header class="row wrap"><span class="num">${i + 1}</span>${kindIcon(item.type)}
            <div class="grow"><strong>${esc(item.prompt || questionTitle(item))}</strong><small class="muted">${esc(item.prompt ? questionTitle(item) : TYPES[item.type]?.label ?? item.type)} · ${pts(possible)} point${possible === 1 ? "" : "s"}</small></div>
            ${rows.length ? `<button type="button" class="btn small" data-aa="${esc(item.id)}" title="Every answer to this question, big, to see and mark">All answers</button>` : ""}</header>
          ${rows.length ? `<div class="table-wrap"><table class="mark-table"><thead><tr><th scope="col">Student</th><th scope="col">Answer</th><th scope="col">Points</th><th scope="col"><span class="sr">Full or none</span></th></tr></thead><tbody>
            ${answerGroups(item, rows, grades).map((grp, gi) => {
              const {g, sum, has, needs, people} = grp, key = `${item.id}#${gi}`; groupsByKey.set(key, grp);
              const verdict = item.verdicts?.[grp.sig];
              // The mark for this answer (for all who gave it); one student alone: his own points if he has some.
              const value = verdict ?? (people.length === 1 ? people[0].own : null) ?? "";
              return `<tr data-group="${esc(key)}" class="${needs ? "needs" : ""}">
                <th scope="row">${people.map(p => `<a href="#/work/${esc(p.s.id)}">${esc(p.student.display_name)}</a>${p.own != null ? ` <small class="muted" title="His own points on his page">(${pts(+p.own)})</small>` : ""}`).join(", ")}${people.length > 1 && has ? ` <span class="chip same-chip">${people.length} the same</span>` : ""}</th>
                <td class="ans"${/[֐-׿]/.test(sum) ? ' dir="auto"' : ""}>${sum ? esc(sum) : has ? `<a href="#/work/${esc(people[0].s.id)}">See his work</a>` : `<span class="muted">No answer</span>`}${needs ? ` <span class="chip warn">to check</span>` : ""}${g.nokey && has ? ` <span class="chip">no answer key yet</span>` : ""}</td>
                <td class="pts">${has ? `<input type="number" step="0.5" min="0" max="${g.possible}" data-pts value="${esc(String(value))}" placeholder="${pts(g.auto)}" aria-label="Points for ${esc(people.map(p => p.student.display_name).join(", "))}, question ${i + 1} (automatic: ${pts(g.auto)})" ${ro ? "disabled" : ""}> <span class="muted">/ ${pts(g.possible)}</span>` : `<span class="muted">0 / ${pts(g.possible)}</span>`}</td>
                <td class="quick">${ro || !has ? "" : `<button type="button" class="btn small" data-full data-max="${g.possible}" title="Full points${people.length > 1 ? " for all of them" : ""}">✓</button><button type="button" class="btn small" data-none title="No points${people.length > 1 ? " for all of them" : ""}">✗</button>`}</td></tr>`;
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
  // Students with the same answer to a question are one row (no answer: one row too).
  const groupsByKey = new Map();
  function answerGroups(item, rows, grades) {
    const by = new Map();
    for (const {student, submission: s} of rows) {
      const a = (s.answers ?? {})[item.id], has = answered(item, a), sig = has ? answerSig(item, a) : "";
      const g = grades.get(s.id).items.find(x => x.id === item.id);
      if (!by.has(sig)) by.set(sig, {sig, has, g, sum: answerSummary(item, a, wordText), people: []});
      by.get(sig).people.push({student, s, own: s.overrides?.[item.id] ?? null});
    }
    return [...by.values()].map(grp => ({...grp, needs: grp.has && grp.people.some(p => { const g = grades.get(p.s.id).items.find(x => x.id === item.id); return g.review && !g.overridden; })}))
      .sort((x, y) => (y.has - x.has) || (y.needs - x.needs) || (y.people.length - x.people.length));
  }
  // A mark for a row is the mark for that answer: everyone who gave it, and anyone who gives it later.
  async function markGroup(key, value) {
    const grp = groupsByKey.get(key), itemId = key.split("#")[0]; if (!grp) return;
    d.assignment = await data.setVerdict(viewer, d.assignment.id, itemId, grp.sig, value);
    d = await data.givenDetail(viewer, ctx.params[0]); items.splice(0, items.length, ...(d.assignment.items ?? [])); draw();
    toast(grp.people.length > 1 ? `Marked for all ${grp.people.length} with this answer, and anyone who gives it later.` : "Marked. Anyone who gives the same answer gets the same.");
  }
  root.onchange = e => {
    const inp = e.target.closest("[data-pts]"); if (!inp) return;
    attempt(() => markGroup(inp.closest("[data-group]").dataset.group, inp.value));
  };
  root.onclick = e => {
    const aa = e.target.closest("[data-aa]");
    if (aa) { attempt(async () => { const dlg = await openAllAnswers({data, viewer, givenId: ctx.params[0], itemId: aa.dataset.aa, readOnly: ro}); dlg.addEventListener("close", async () => { d = await data.givenDetail(viewer, ctx.params[0]); items.splice(0, items.length, ...(d.assignment.items ?? [])); draw(); }); }); return; }
    const full = e.target.closest("[data-full]"), none = e.target.closest("[data-none]"), ret = e.target.closest("[data-return]");
    if (full || none) { attempt(() => markGroup(e.target.closest("[data-group]").dataset.group, full ? full.dataset.max : 0)); return; }
    if (ret) {
      const s = subOf(ret), row = ret.closest("tr"), m = $("[data-mark]", row).value.trim() || $("[data-mark]", row).placeholder;
      if (!s) return;
      attempt(async () => { const updated = await data.returnWork(viewer, s.id, {mode: "marked", mark: m}); Object.assign(s, updated); draw(); toast(`Returned with the mark ${m}.`); });
    }
  };
  draw();
  const off = data.subscribe("submissions", async () => { if (root.contains(document.activeElement) && document.activeElement.matches("input")) return; d = await data.givenDetail(viewer, ctx.params[0]); items.splice(0, items.length, ...(d.assignment.items ?? [])); draw(); });
  return off;
}

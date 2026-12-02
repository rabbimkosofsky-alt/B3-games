// Marks: a table of the class and its marks. One row per student, one column per assignment given to the class
// (oldest first), the student's average, and the class average under each column. "By subject" (the top folder:
// Chumash, Mishnayos, Gemara…) and "By type" (text, PDF, picture…) put the columns in groups, each with its own average.
import {esc, $} from "../ui.mjs";
import {gradebookGroups, groupAverage, relativeTime} from "../model.mjs";

const VIEWS = [["all", "All assignments"], ["subject", "By subject"], ["type", "By type"]];
const pref = {get: k => { try { return localStorage.getItem("cr-marks-" + k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem("cr-marks-" + k, v); } catch {} }};
const cellHtml = c => {
  if (c.state === "none") return `<td class="gb-cell none" title="Not given to this student">·</td>`;
  const title = {marked: "Marked", auto: "Automatic score (not marked)", "to-mark": "Turned in: waiting for your mark", working: "Working on it", "not-started": "Not started"}[c.state];
  return `<td class="gb-cell ${c.state}"><a href="#/work/${esc(c.subId)}" title="${esc(title)}">${esc(c.shown)}</a></td>`;
};
const num = v => v == null ? "—" : String(v);

export default async function marks(ctx, root) {
  const {data, viewer} = ctx;
  const classes = await data.classesFor(viewer, ctx.teacherId);
  let classId = classes.some(c => c.id === pref.get("class")) ? pref.get("class") : classes[0]?.id;
  let by = VIEWS.some(([k]) => k === pref.get("by")) ? pref.get("by") : "all";
  async function draw() {
    if (!classId) { root.innerHTML = `<h1>Marks</h1><p class="empty">You have no classes yet.</p>`; return; }
    const book = await data.gradebook(viewer, classId);
    const groups = gradebookGroups(book, by), grouped = by !== "all";
    const cols = groups.flatMap(g => g.columns);
    root.innerHTML = `
      <div class="row between wrap"><h1>Marks</h1>
        <div class="row wrap"><label class="inline">Class <select id="gb-class">${classes.map(c => `<option value="${esc(c.id)}"${c.id === classId ? " selected" : ""}>${esc(c.name)}</option>`).join("")}</select></label>
          <div class="seg-tabs" role="tablist" aria-label="How to show the assignments">${VIEWS.map(([k, label]) => `<a href="#" role="tab" data-by="${k}" aria-selected="${by === k}">${label}</a>`).join("")}</div></div></div>
      <p class="muted">${book.rows.length} students · ${book.columns.length} assignment${book.columns.length === 1 ? "" : "s"} given · class average <b>${num(book.classAverage)}</b>. A mark you gave is in bold; a grey % is the automatic score; <span class="gb-key to-mark">to mark</span> is waiting for you. Click any cell to open that work.</p>
      ${!book.columns.length ? `<p class="empty">Nothing has been given to this class yet.</p>` : `
      <div class="table-wrap gb-wrap"><table class="gradebook">
        <thead>
          ${grouped ? `<tr class="gb-groups"><th></th>${groups.map(g => `<th scope="colgroup" colspan="${g.columns.length + 1}">${esc(g.name)}</th>`).join("")}<th></th></tr>` : ""}
          <tr><th scope="col" class="gb-name">Student</th>
            ${groups.map(g => g.columns.map(c => `<th scope="col" class="gb-col"><a href="#/given/${esc(c.givenId)}" title="${esc(c.title)} · ${esc(c.subject)} · ${esc(c.type)}">${esc(c.title)}</a><small>${esc(relativeTime(c.assignedAt))}</small></th>`).join("")
              + (grouped ? `<th scope="col" class="gb-avg">${esc(g.name)} average</th>` : "")).join("")}
            <th scope="col" class="gb-avg">Average</th></tr>
        </thead>
        <tbody>${book.rows.map(r => `<tr><th scope="row" class="gb-name">${esc(r.student.display_name)}</th>
          ${groups.map(g => g.columns.map(c => cellHtml(r.cells[c.givenId])).join("") + (grouped ? `<td class="gb-avg">${num(groupAverage(r, g.columns))}</td>` : "")).join("")}
          <td class="gb-avg"><b>${num(r.average)}</b></td></tr>`).join("")}</tbody>
        <tfoot><tr><th scope="row" class="gb-name">Class average</th>
          ${groups.map(g => g.columns.map(c => `<td>${num(book.columnAverage[c.givenId])}</td>`).join("") + (grouped ? `<td class="gb-avg">${num(avgOf(book, g.columns))}</td>` : "")).join("")}
          <td class="gb-avg"><b>${num(book.classAverage)}</b></td></tr></tfoot>
      </table></div>`}`;
    void cols;
  }
  const avgOf = (book, columns) => { const v = book.rows.map(r => groupAverage(r, columns)).filter(x => x != null); return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : null; };
  root.onchange = e => { if (e.target.id === "gb-class") { classId = e.target.value; pref.set("class", classId); void draw(); } };
  root.onclick = e => { const b = e.target.closest("[data-by]"); if (!b) return; e.preventDefault(); by = b.dataset.by; pref.set("by", by); void draw(); };
  await draw();
  return data.subscribe("submissions", () => { void draw(); });
}

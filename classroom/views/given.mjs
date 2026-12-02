// Student work for one assigned assignment: every student in the class, status, mark, and a way into each one's work.
import {esc, $, statusChip, fmtDateTime, SOURCE_ICONS} from "../ui.mjs";
import {STATUS_LABELS, dueLabel, isComplete, relativeTime} from "../model.mjs";

// "Last saved", with a live dot while the student is working (saved in the last 2 minutes).
const lastSaved = s => !s || s.status === "assigned" ? "" : (Date.now() - Date.parse(s.updated_at) < 120000 ? '<span class="live-dot">● </span>' : "") + esc(relativeTime(s.updated_at));

export default async function given(ctx, root) {
  const {data, viewer} = ctx;
  async function draw() {
    const d = await data.givenDetail(viewer, ctx.params[0]);
    const done = d.rows.filter(r => isComplete(r.submission?.status)).length;
    const order = ["turned_in", "corrections", "in_progress", "assigned", "returned_marked"];
    const rows = d.rows.slice().sort((x, y) => order.indexOf(x.submission?.status) - order.indexOf(y.submission?.status));
    root.innerHTML = `
      <nav class="crumbs"><a href="#/library${d.assignment.folder_id ? "/" + esc(d.assignment.folder_id) : ""}">Library</a> › <span>Student work</span></nav>
      <div class="row between wrap"><h1><span aria-hidden="true">${SOURCE_ICONS[d.assignment.source?.kind] ?? "📝"}</span> ${esc(d.assignment.title)}</h1>
        <div class="row wrap"><div class="seg-tabs" role="tablist"><a href="#/given/${esc(d.given.id)}" role="tab" aria-selected="true">By student</a><a href="#/mark/${esc(d.given.id)}" role="tab" data-mark-all>Mark by question</a></div>${ctx.readOnly ? "" : `<a class="btn ghost" href="#/edit/${esc(d.assignment.id)}">Open assignment</a>`}</div></div>
      <p class="muted">${esc(d.class.name)} · assigned ${esc(fmtDateTime(d.given.assigned_at))} · ${esc(dueLabel(d.given.due_at))}</p>
      <div class="stats-row"><div class="stat"><strong>${done}/${d.rows.length}</strong><span>completed</span></div>
        <div class="stat"><strong>${d.rows.filter(r => r.submission?.status === "turned_in").length}</strong><span>to review</span></div>
        <div class="stat"><strong>${d.rows.filter(r => r.submission?.status === "returned_marked").length}</strong><span>returned with a mark</span></div></div>
      <div class="table-wrap"><table class="roster">
        <thead><tr><th scope="col">Student</th><th scope="col">Status</th><th scope="col">Mark</th><th scope="col">Turned in</th><th scope="col">Last saved</th><th scope="col"><span class="sr">Open</span></th></tr></thead>
        <tbody>${rows.map(({student, submission: s}) => `<tr>
          <th scope="row">${esc(student.display_name)}</th><td>${s ? statusChip(s.status, STATUS_LABELS) : "—"}</td>
          <td>${esc(s?.mark ?? "")}${s?.auto_score != null && !s?.mark ? `<small class="muted">auto ${esc(s.auto_score)}%</small>` : ""}</td>
          <td>${esc(fmtDateTime(s?.turned_in_at))}</td>
          <td>${lastSaved(s)}</td>
          <td>${s ? `<a class="btn small${s.status === "turned_in" ? " primary" : ""}" href="#/work/${esc(s.id)}">${s.status === "turned_in" ? "Review" : "Open"}</a>` : ""}</td></tr>`).join("")}</tbody>
      </table></div>`;
  }
  await draw();
  const off = data.subscribe("submissions", draw);
  return off;
}

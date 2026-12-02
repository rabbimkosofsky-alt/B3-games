// Assign flow: pick an assignment from the library, give it to a whole class, optional due date.
import {esc, $, $$, attempt, toast, SOURCE_ICONS} from "../ui.mjs";
import {folderPath, relativeTime} from "../model.mjs";

export default async function assign(ctx, root) {
  const {data, viewer} = ctx;
  if (viewer.role !== "teacher") { root.innerHTML = `<p class="empty">Only a teacher can assign. <a href="#/home">Back</a></p>`; return; }
  const [rows, folders, classes] = await Promise.all([data.library(viewer, {folderId: "all"}), data.folders(viewer), data.classesFor(viewer)]);
  const counts = Object.fromEntries(await Promise.all(classes.map(async c => [c.id, (await data.studentsIn(viewer, c.id)).length])));
  let chosen = ctx.params[0] ?? null;
  const where = a => a.folder_id ? folderPath(folders, a.folder_id).map(f => f.name).join(" › ") : "Library";
  root.innerHTML = `
    <h1>Assign an assignment</h1>
    <form id="assign-form" class="assign-steps">
      <fieldset><legend><span class="step">1</span> Pick an assignment from your library</legend>
        <input type="search" id="find" placeholder="Search your library" aria-label="Search your library">
        <div class="pick-list" id="pick" role="radiogroup">${rows.map(({assignment: a, card}) => `
          <label class="pick card" data-text="${esc((a.title + " " + where(a)).toLowerCase())}">
            <input type="radio" name="assignment" value="${esc(a.id)}"${a.id === chosen ? " checked" : ""} required>
            <span class="thumb-icon" aria-hidden="true">${SOURCE_ICONS[a.source?.kind] ?? "📝"}</span>
            <span class="grow"><strong>${esc(a.title)}</strong><small>${esc(where(a))} · ${card.given ? `last assigned ${relativeTime(card.lastAssigned)}` : "not given yet"}</small></span>
          </label>`).join("") || `<p class="empty">Your library is empty. <a href="#/make">Make an assignment</a> first.</p>`}</div>
      </fieldset>
      <fieldset><legend><span class="step">2</span> Class</legend>
        <p class="muted">The whole class gets the assignment.</p>
        <div class="row wrap">${classes.map((c, i) => `<label class="pill"><input type="radio" name="class" value="${esc(c.id)}"${i === 0 ? " checked" : ""} required> ${esc(c.name)} <small>(${counts[c.id]} students)</small></label>`).join("")}</div>
      </fieldset>
      <fieldset><legend><span class="step">3</span> Due date <small class="muted">(optional)</small></legend>
        <input type="date" name="due" aria-label="Due date (optional)"> <button type="button" class="btn ghost small" id="clear-due">No due date</button>
      </fieldset>
      <div class="row end"><a class="btn ghost" href="#/home">Cancel</a><button class="btn primary" id="go">Assign to the whole class</button></div>
    </form>`;
  const form = $("#assign-form", root);
  $("#find", root).addEventListener("input", e => { const q = e.target.value.trim().toLowerCase(); for (const l of $$(".pick", root)) l.hidden = q && !l.dataset.text.includes(q); });
  $("#clear-due", root).addEventListener("click", () => { form.elements.due.value = ""; });
  $(`input[value="${CSS.escape(chosen ?? "")}"]`, root)?.scrollIntoView({block: "center"});
  form.addEventListener("submit", e => {
    e.preventDefault();
    attempt(async () => {
      const given = await data.assign(viewer, {assignment_id: form.elements.assignment.value, class_id: form.elements.class.value, due_at: form.elements.due.value});
      const c = classes.find(x => x.id === given.class_id);
      toast(`Assigned to ${c.name}.`);
      ctx.go("#/home");
    }, $("#go", root));
  });
}

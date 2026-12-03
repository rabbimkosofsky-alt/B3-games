// Library: the teacher's folders and subfolders, assignment thumbnails with status, and the way into student work.
import {esc, $, $$, attempt, toast, dialog, SOURCE_ICONS, ICONS} from "../ui.mjs";
import {folderChildren, folderPath, relativeTime, SOURCE_KINDS, STATUS_LABELS as STATUS_WORDS} from "../model.mjs";

// Material opens on the live whiteboard (Class Pointer), with its Material card.
export const materialHref = id => `../class-pointer-prototype/classroom.html?dashboard=teacher&material=${encodeURIComponent(id)}`;

export function folderOptions(folders, selected, {none = "Library (no folder)"} = {}) {
  const out = [`<option value="">${esc(none)}</option>`];
  const walk = (parent, depth) => folderChildren(folders, parent).forEach(f => {
    out.push(`<option value="${esc(f.id)}"${f.id === selected ? " selected" : ""}>${"  ".repeat(depth)}${depth ? "└ " : ""}${esc(f.name)}</option>`);
    walk(f.id, depth + 1);
  });
  walk(null, 0);
  return out.join("");
}

export default async function library(ctx, root) {
  const {data, viewer} = ctx, ro = ctx.readOnly;
  const folderId = ctx.params[0] ?? null;
  async function draw() {
    const folders = await data.folders(viewer, ctx.teacherId);
    const here = folderId ? folders.find(f => f.id === folderId) : null;
    if (folderId && !here) { root.innerHTML = `<p class="empty">That folder is gone. <a href="#/library">Back to the library</a></p>`; return; }
    const crumbs = [{id: null, name: "Library"}, ...folderPath(folders, folderId)];
    const kids = folderChildren(folders, folderId);
    const items = await data.library(viewer, {teacherId: ctx.teacherId, folderId});
    root.innerHTML = `
      <nav class="crumbs" aria-label="Folder path">${crumbs.map((c, i) => i === crumbs.length - 1 ? `<span aria-current="page">${esc(c.name)}</span>` : `<a href="#/library${c.id ? "/" + esc(c.id) : ""}">${esc(c.name)}</a>`).join(" › ")}</nav>
      <div class="row between wrap"><h1>${esc(here?.name ?? "Library")}</h1>
        ${ro ? "" : `<div class="row wrap"><button class="btn ghost" data-act="new-folder">＋ New folder</button><a class="btn primary" href="#/edit/new${folderId ? "?folder=" + esc(folderId) : ""}">＋ New assignment here</a></div>`}</div>
      ${kids.length ? `<h2 class="sub">Folders</h2><div class="folders">${kids.map(f => `
        <div class="folder card"><a href="#/library/${esc(f.id)}"><span class="folder-icon" aria-hidden="true">${ICONS.folder}</span> ${esc(f.name)}</a>
          ${ro ? "" : `<span class="row"><button class="btn ghost small" data-act="rename" data-id="${esc(f.id)}" aria-label="Rename ${esc(f.name)}" title="Rename">${ICONS.pencil}</button><button class="btn ghost small" data-act="delete-folder" data-id="${esc(f.id)}" aria-label="Delete ${esc(f.name)}" title="Delete">${ICONS.trash}</button></span>`}</div>`).join("")}</div>` : ""}
      <h2 class="sub">Assignments</h2>
      <div class="thumbs">${items.length ? items.map(({assignment: a, card, givens}) => `
        <article class="thumb card${a.material ? " is-material" : ""}" data-id="${esc(a.id)}">
          <a class="thumb-open" href="#/edit/${esc(a.id)}" title="Open to make changes">
            <span class="thumb-art kind-${esc(a.source?.kind)}" aria-hidden="true">${SOURCE_ICONS[a.source?.kind] ?? "📝"}</span>
            <strong>${a.material ? `<span class="chip material-chip">Material</span> ` : ""}${esc(a.title)}</strong></a>
          <small class="muted">${esc(SOURCE_KINDS[a.source?.kind] ?? "Assignment")}${a.items?.length ? ` · ${a.items.length} question${a.items.length === 1 ? "" : "s"}` : ""}${a.draft ? " · draft" : ""}</small>
          ${a.material ? `<p class="muted small material-note">For class: no due date or marks. Open it on the live whiteboard and send the questions you choose as an assignment.</p>
          <div class="row wrap">${ro ? "" : `<a class="btn small primary" href="${esc(materialHref(a.id))}" data-open-material>Open on the live whiteboard</a><button class="btn ghost small" data-act="move" data-id="${esc(a.id)}">Move</button>`}</div>
        </article>` : `
          <dl class="status">
            <div><dt>Given</dt><dd>${card.given ? `Yes${card.timesGiven > 1 ? ` (${card.timesGiven}×)` : ""}` : "Not yet"}</dd></div>
            <div><dt>Completed</dt><dd>${card.given ? `${card.completed} of ${card.total}` : "—"}</dd></div>
            <div><dt>Last assigned</dt><dd>${card.lastAssigned ? relativeTime(card.lastAssigned) : "—"}</dd></div>
            ${card.given ? `<div class="marks-stat"><dt>Marks</dt><dd><span>${card.marks.average != null ? `Average <b>${card.marks.average}</b>` : "None yet"}</span><small>${card.marks.marked} marked${card.marks.toMark ? ` · <span class="to-mark">${card.marks.toMark} to mark</span>` : ""}</small></dd></div>` : ""}
          </dl>
          ${card.given && card.marks.rows.length ? `<details class="marks-list"><summary>Marks (${card.marks.counted} of ${card.marks.rows.length})</summary><ul>${card.marks.rows.slice().sort((x, y) => (x.name ?? "").localeCompare(y.name ?? "", undefined, {numeric: true})).map(r => `
            <li><span>${esc(r.name)}</span>${r.mark != null ? `<b>${esc(r.mark)}</b>` : r.auto != null ? `<b class="auto" title="Automatic score: not marked yet">${r.auto}%</b>` : `<span class="muted">${esc(STATUS_WORDS[r.status] ?? "")}</span>`}</li>`).join("")}</ul></details>` : ""}
          <div class="row wrap">
            ${card.given ? (givens.length > 1
              ? `<select class="small" data-act="view-work" aria-label="View student work"><option value="">View student work…</option>${givens.map(g => `<option value="${esc(g.id)}">${esc(g.class_id.replace("demo-", ""))} · ${relativeTime(g.assigned_at)}</option>`).join("")}</select>`
              : `<a class="btn small" href="#/given/${esc(givens[0].id)}">View student work${card.toReview ? ` (${card.toReview} new)` : ""}</a>`) : ""}
            ${ro ? "" : `<a class="btn ghost small" href="#/assign/${esc(a.id)}">Assign</a><button class="btn ghost small" data-act="move" data-id="${esc(a.id)}">Move</button>`}
          </div>
        </article>`}`).join("") : `<p class="empty">No assignments in this folder.</p>`}</div>`;

    root.onclick = e => {
      const b = e.target.closest("[data-act]"); if (!b || b.tagName === "SELECT") return;
      const act = b.dataset.act, id = b.dataset.id;
      if (act === "new-folder") dialog({title: "New folder", body: `<label>Name <input name="name" required maxlength="80"></label><p class="muted">Inside: ${esc(here?.name ?? "Library")}</p>`, ok: "Create"})
        .then(fd => fd && attempt(async () => { await data.createFolder(viewer, {name: fd.get("name"), parent_id: folderId}); toast("Folder created."); draw(); }));
      if (act === "rename") { const f = folders.find(x => x.id === id);
        dialog({title: "Rename folder", body: `<label>Name <input name="name" required maxlength="80" value="${esc(f.name)}"></label>
          <label>Inside <select name="parent">${folderOptions(folders.filter(x => !folderPath(folders, x.id).some(p => p.id === id)), f.parent_id)}</select></label>`, ok: "Save"})
          .then(fd => fd && attempt(async () => { await data.renameFolder(viewer, id, fd.get("name")); if ((fd.get("parent") || null) !== (f.parent_id ?? null)) await data.moveFolder(viewer, id, fd.get("parent") || null); draw(); })); }
      if (act === "delete-folder") dialog({title: "Delete this folder?", body: "<p>Only an empty folder can be deleted.</p>", ok: "Delete", danger: true})
        .then(fd => fd && attempt(async () => { await data.deleteFolder(viewer, id); toast("Folder deleted."); draw(); }));
      if (act === "move") dialog({title: "Move to folder", body: `<label>Folder <select name="folder">${folderOptions(folders, items.find(r => r.assignment.id === id)?.assignment.folder_id)}</select></label>`, ok: "Move"})
        .then(fd => fd && attempt(async () => { await data.moveAssignment(viewer, id, fd.get("folder") || null); toast("Moved."); draw(); }));
    };
    for (const s of $$("select[data-act=view-work]", root)) s.addEventListener("change", () => s.value && ctx.go(`#/given/${s.value}`));
  }
  await draw();
  const off = data.subscribe("submissions", () => draw());
  return () => { off(); root.onclick = null; };
}

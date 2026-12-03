// Assignment builder: choose the material, mark it up, write instructions, (later pieces: add questions), save, assign.
// Also serves "Make an assignment" (picks up where the teacher left off) and "Whiteboard" (a blank board saved to the library).
import {esc, $, attempt, toast, debounce, SOURCE_ICONS} from "../ui.mjs";
import {sourceKindFromFile, SOURCE_KINDS, MAX_UPLOAD_BYTES} from "../model.mjs";
import {renderContent} from "../content.mjs";
import {attachMarkup} from "../markup.mjs";
import {folderOptions} from "./library.mjs";

// Later pieces add builder sections (questions, texts, templates, tokens) here: {id, order, render(state) -> {el, destroy?, refresh?}}.
// refresh() runs after the material changes (for example, a text was chosen, so the word-marking kinds can be used).
export const builderSections = [];
// Options inside the "Instructions for students" panel (tokens): {id, render(state) -> {el, summary() -> string}}.
export const instructionOptions = [];
// Buttons in the builder's header (Save as template): {id, label, run(state)}.
export const builderActions = [];

// The teacher's preferred size for the questions panel, and how the material window fits. Kept in this browser only.
export const QUESTION_SIZES = [0.85, 1, 1.15, 1.3, 1.5];
const prefKey = (viewer, k) => `classroom.${k}.${viewer?.id ?? "anon"}`;
export function readPref(viewer, k, fallback) { try { return localStorage.getItem(prefKey(viewer, k)) ?? fallback; } catch { return fallback; } }
export function writePref(viewer, k, v) { try { localStorage.setItem(prefKey(viewer, k), String(v)); } catch {} }
// The question-size buttons (A− / A+) for any panel; scales the font of `target` (and the side column's width).
export function sizeControl(viewer, target, key = "qsize") {
  let i = QUESTION_SIZES.indexOf(+readPref(viewer, key, 1));
  if (i < 0) i = 1;
  const apply = () => { target.style.setProperty("--qs", String(QUESTION_SIZES[i])); el.querySelector("[data-qs='-1']").disabled = i === 0; el.querySelector("[data-qs='1']").disabled = i === QUESTION_SIZES.length - 1; };
  const el = document.createElement("span");
  el.className = "qsize"; el.setAttribute("role", "group"); el.setAttribute("aria-label", "Question text size");
  el.innerHTML = `<button type="button" class="btn ghost small" data-qs="-1" aria-label="Smaller questions" title="Smaller questions">A−</button><button type="button" class="btn ghost small" data-qs="1" aria-label="Bigger questions" title="Bigger questions">A+</button>`;
  el.addEventListener("click", e => { const b = e.target.closest("[data-qs]"); if (!b) return; i = Math.max(0, Math.min(QUESTION_SIZES.length - 1, i + +b.dataset.qs)); writePref(viewer, key, QUESTION_SIZES[i]); apply(); });
  apply();
  return el;
}
// The material sits in a page-shaped window (8.5 × 11) and scrolls inside it. "Wide" uses the whole column.
export function windowControls(viewer, win) {
  const el = document.createElement("span");
  el.className = "row";
  const set = wide => { win.classList.toggle("wide", wide); el.querySelector("button").textContent = wide ? "▯ Page size" : "⬌ Wider"; el.querySelector("button").setAttribute("aria-pressed", String(wide)); };
  el.innerHTML = `<button type="button" class="btn ghost small" data-fit title="Change the size of the material window"></button>`;
  el.querySelector("button").addEventListener("click", () => { const wide = !win.classList.contains("wide"); writePref(viewer, "fit", wide ? "wide" : "page"); set(wide); });
  set(readPref(viewer, "fit", "page") === "wide");
  return el;
}
// Extra material choices (for example Chumash / Mishnayos / Gemara text): {kind, icon, label, hint, choose(state) -> Promise<source|null>}.
export const sourceChoices = [];

const newId = () => crypto.randomUUID();

export default async function builder(ctx, root) {
  const {data, viewer} = ctx;
  let id = ctx.params[0], resumed = false;
  if (ctx.route === "make" && viewer.role === "teacher") {
    const last = await data.lastPlace(viewer);
    const still = last && await data.getAssignment(viewer, last).catch(() => null);
    if (still && ctx.query.get("fresh") !== "1") { id = still.id; resumed = true; } else id = "new";
  }
  const whiteboard = ctx.route === "whiteboard";
  let a = id && id !== "new" ? await data.getAssignment(viewer, id) : null;
  if (!a && viewer.role !== "teacher") { root.innerHTML = `<p class="empty">Only a teacher can make assignments.</p>`; return; }
  const isNew = !a;
  a ??= {id: newId(), title: whiteboard ? `Whiteboard · ${new Date().toLocaleDateString("en-US", {month: "short", day: "numeric"})}` : "",
    folder_id: ctx.query.get("folder") || null, source: whiteboard ? {kind: "blank"} : null, teacher_marks: [], items: [], instructions: "",
    layout: "below", token_value: 0, draft: !whiteboard, settings: {}};
  const editable = viewer.role === "teacher";
  let saved = !isNew, dirty = false, markup = null, sections = [];
  const folders = await data.folders(viewer, ctx.teacherId);

  root.innerHTML = `
    ${resumed ? `<p class="banner">Picking up where you left off. <a href="#/make?fresh=1">Start a new assignment instead</a></p>` : ""}
    <div class="row between wrap builder-head">
      <h1>${whiteboard ? "Whiteboard" : isNew ? "Make an assignment" : editable ? "Edit assignment" : "Assignment"}</h1>
      ${editable ? `<div class="row wrap"><span id="save-state" class="muted" aria-live="polite">${saved ? "Saved" : "Not saved yet"}</span>
        ${builderActions.map(b => `<button class="btn ghost" data-action="${esc(b.id)}">${esc(b.label)}</button>`).join("")}
        <label class="pill material-toggle" title="Material is for class: no due date or marks. Open it on the live whiteboard and send the questions you choose as an assignment."><input type="checkbox" id="for-class"${a.material ? " checked" : ""}> Material for class</label>
        <button class="btn" id="save">Save to library</button><button class="btn primary" id="assign"${a.material ? " hidden" : ""}>Save and assign</button></div>` : ""}
    </div>
    <div class="builder layout-${esc(a.layout)}">
      <div class="builder-main">
        <div class="fields">
          <label>Title <input id="title" maxlength="120" value="${esc(a.title)}" placeholder="Name this assignment" ${editable ? "" : "disabled"}></label>
          <label>Folder <select id="folder" ${editable ? "" : "disabled"}>${folderOptions(folders, a.folder_id)}</select></label>
        </div>
        <section id="material" aria-label="Material"></section>
      </div>
      <div class="builder-side">
        <div class="side-tools row wrap between">
          ${editable ? `<button type="button" class="btn ghost small" id="instr-toggle" aria-expanded="false" aria-controls="instr-box">＋ Instructions for students</button>` : ""}
          <span id="qsize-slot"></span>
        </div>
        <section id="instr-box" class="card pad instr-box" hidden aria-label="Instructions for students">
          <label>Instructions for students <textarea id="instructions" rows="3" maxlength="2000" ${editable ? "" : "disabled"}>${esc(a.instructions)}</textarea></label>
          <div id="instr-options"></div>
          ${editable ? `<div class="row end"><button type="button" class="btn small" id="instr-done">Done</button></div>` : ""}
        </section>
        <div id="sections"></div>
      </div>
    </div>`;
  $("#qsize-slot", root).replaceWith(sizeControl(viewer, $(".builder", root)));
  // Instructions (and tokens) stay folded into one line unless the teacher opens them, so the questions sit higher.
  const opts = instructionOptions.map(o => o.render({get assignment() { return a; }, update(p) { Object.assign(a, p); changed(); summarize(); }, editable})).filter(Boolean);
  for (const o of opts) if (o.el) $("#instr-options", root).append(o.el);
  function summarize() {
    const btn = $("#instr-toggle", root); if (!btn) return;
    const parts = [a.instructions?.trim() ? `“${a.instructions.trim().slice(0, 40)}${a.instructions.trim().length > 40 ? "…" : ""}”` : "", ...opts.map(o => o.summary?.() ?? "")].filter(Boolean);
    btn.textContent = parts.length ? `Instructions: ${parts.join(" · ")} (edit)` : "＋ Instructions for students";
  }
  const openInstr = open => { $("#instr-box", root).hidden = !open; $("#instr-toggle", root)?.setAttribute("aria-expanded", String(open)); if ($("#instr-toggle", root)) $("#instr-toggle", root).hidden = open; if (open) $("#instructions", root).focus(); summarize(); };
  if (!editable && a.instructions) $("#instr-box", root).hidden = false;
  summarize();
  $("#instr-toggle", root)?.addEventListener("click", () => openInstr(true));
  $("#instr-done", root)?.addEventListener("click", () => openInstr(false));

  const save = debounce(async (quiet = true) => {
    if (!editable) return;
    dirty = false;
    $("#save-state", root).textContent = "Saving…";
    try {
      a = await data.saveAssignment(viewer, a);
      saved = true;
      await data.setPlace(viewer, a.id);
      $("#save-state", root).textContent = "Saved";
      if (!quiet) toast("Saved to your library.");
    } catch (e) { $("#save-state", root).textContent = "Not saved"; toast(e.message, "error"); }
  }, 700);
  const changed = () => { if (editable) { dirty = true; $("#save-state", root).textContent = "Unsaved changes"; save(); } };
  const state = {get assignment() { return a; }, update(patch) { Object.assign(a, patch); changed(); },
    // Redraw the material in place (the text table after "Change the lines"), keeping the scroll position.
    redraw() { const top = $("#sheet-window", root)?.scrollTop; return showMaterial().then(() => { const w = $("#sheet-window", root); if (w && top != null) w.scrollTop = top; }); }, ctx, root, get markup() { return markup; }, editable};

  if (editable) {
    $("#title", root).addEventListener("input", e => { a.title = e.target.value; changed(); });
    $("#folder", root).addEventListener("change", e => { a.folder_id = e.target.value || null; changed(); });
    // Material (for class, no due date or marks) or an assignment.
    $("#for-class", root).addEventListener("change", e => { a.material = e.target.checked; $("#assign", root).hidden = a.material; changed(); });
    $("#instructions", root).addEventListener("input", e => { a.instructions = e.target.value; changed(); });
    $("#save", root).addEventListener("click", e => attempt(async () => { a.draft = false; await save.flush(false); }, e.currentTarget));
    for (const b of builderActions) root.querySelector(`[data-action="${CSS.escape(b.id)}"]`)?.addEventListener("click", () => b.run(state));
    $("#assign", root).addEventListener("click", e => attempt(async () => {
      if (!a.source) throw new Error("Choose the material first.");
      a.draft = false; await save.flush(true); ctx.go(`#/assign/${a.id}`);
    }, e.currentTarget));
  }

  async function showMaterial() {
    markup?.destroy(); markup = null;
    const box = $("#material", root);
    if (!a.source) {
      const choices = [
        {kind: "pdf", icon: SOURCE_ICONS.pdf, label: "PDF", hint: "Upload a worksheet or pages", accept: ".pdf,application/pdf"},
        {kind: "image", icon: SOURCE_ICONS.image, label: "Image", hint: "Upload a picture", accept: "image/*"},
        {kind: "pptx", icon: SOURCE_ICONS.pptx, label: "PowerPoint", hint: "Converted to PDF", accept: ".ppt,.pptx"},
        {kind: "blank", icon: SOURCE_ICONS.blank, label: "Blank whiteboard", hint: "Start from an empty board"},
        ...sourceChoices
      ];
      box.innerHTML = `<h2 class="sub">Choose the material</h2><div class="source-grid">${choices.map(c => c.accept
        ? `<label class="source card"><span aria-hidden="true">${c.icon}</span><strong>${esc(c.label)}</strong><small>${esc(c.hint)}</small><input type="file" class="sr" data-kind="${c.kind}" accept="${c.accept}"></label>`
        : `<button type="button" class="source card" data-kind="${esc(c.kind)}"><span aria-hidden="true">${c.icon}</span><strong>${esc(c.label)}</strong><small>${esc(c.hint)}</small></button>`).join("")}</div>
        <p class="muted">PDF and images up to ${MAX_UPLOAD_BYTES / 1048576} MB. Have a worksheet that already has questions? <a href="#/import">Smart import it</a>.</p>`;
      box.onchange = e => {
        const input = e.target.closest("input[type=file]"), file = input?.files?.[0];
        if (!file) return;
        attempt(async () => {
          const kind = sourceKindFromFile(file.name, file.type);
          if (kind === "pptx") throw new Error("PowerPoint conversion is not connected yet. In PowerPoint choose File › Export › PDF, then upload the PDF.");
          if (!kind || kind !== input.dataset.kind) throw new Error(`That file is not a ${SOURCE_KINDS[input.dataset.kind]}.`);
          const row = await data.uploadFile(viewer, {name: file.name, type: file.type, blob: file});
          a.source = {kind, file_id: row.id, name: file.name};
          if (!a.title) { a.title = file.name.replace(/\.[^.]+$/, ""); $("#title", root).value = a.title; }
          changed(); await showMaterial();
        });
      };
      box.onclick = e => {
        const b = e.target.closest("button[data-kind]"); if (!b) return;
        const custom = sourceChoices.find(c => c.kind === b.dataset.kind);
        attempt(async () => {
          const src = custom ? await custom.choose(state) : {kind: "blank"};
          if (!src) return;
          a.source = src; changed(); await showMaterial();
        });
      };
      for (const s of sections) s?.refresh?.();
      return;
    }
    box.onchange = box.onclick = null;
    const choice = sourceChoices.find(c => c.kind === a.source.kind);
    box.innerHTML = `<div class="row between wrap material-head"><span class="chip">${SOURCE_ICONS[a.source.kind] ?? ""} ${esc(SOURCE_KINDS[a.source.kind] ?? a.source.kind)}${a.source.name ? ` · ${esc(a.source.name)}` : ""}</span>
      <span class="row wrap"><span id="fit-slot"></span>${editable ? `${choice?.edit ? `<button type="button" class="btn ghost small" id="src-options">⚙ ${a.source.kind === "text" ? "Text options" : "Options"}</button>` : ""}<button type="button" class="btn ghost small" id="spot">🔦 Spotlight</button><button type="button" class="btn ghost small" id="change-src">Change material</button>` : ""}</span></div>
      ${editable ? `<p class="muted tip">Use the drawing toolbar (highlighter, text, shapes and lines, pen) to mark up the material. Students see your marks under their own.</p>` : ""}
      <div class="sheet-wrap"><div class="sheet-window" id="sheet-window"><div class="sheet" id="sheet"></div></div></div>`;
    const sheet = $("#sheet", root), win = $("#sheet-window", root);
    $("#fit-slot", root).replaceWith(windowControls(viewer, win));
    state.content?.destroy?.();
    state.content = await renderContent(sheet, a.source, data, {state});
    markup = a.source.kind === "none" ? null : attachMarkup(sheet, {items: a.teacher_marks, editable, viewport: win, underlays: editable ? [] : [a.teacher_marks], label: "Marking up the assignment for your students",
      onChange: list => { a.teacher_marks = list; changed(); }});
    for (const s of sections) s?.refresh?.();
    if (editable) {
      $("#src-options", root)?.addEventListener("click", () => attempt(async () => {
        const next = await choice.edit(state);
        if (!next) return;
        a.source = {...a.source, ...next}; changed(); await showMaterial();
      }));
      $("#spot", root).addEventListener("click", e => { const on = markup?.toggleSpotlight() ?? false; e.currentTarget.setAttribute("aria-pressed", String(on)); });
      $("#change-src", root).addEventListener("click", () => {
        if (a.teacher_marks.length && !confirm("Change the material? Your marks on this material will be removed.")) return;
        a.source = null; a.teacher_marks = []; changed(); showMaterial();
      });
    }
  }
  await showMaterial();
  for (const s of builderSections.slice().sort((x, y) => (x.order ?? 0) - (y.order ?? 0))) {
    const out = await s.render(state);
    if (out?.el) $("#sections", root).append(out.el);
    sections.push(out);
  }
  if (!isNew && editable) data.setPlace(viewer, a.id);
  return () => { if (dirty) save.flush(); markup?.destroy(); sections.forEach(s => s?.destroy?.()); };
}

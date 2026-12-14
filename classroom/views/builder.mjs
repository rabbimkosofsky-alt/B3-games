// Assignment builder: choose the material, mark it up, write instructions, (later pieces: add questions), save, assign.
// Also serves "Make an assignment" (picks up where the teacher left off) and "Whiteboard" (a blank board saved to the library).
import {esc, $, attempt, toast, debounce, SOURCE_ICONS, lineIcon} from "../ui.mjs";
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
  const set = wide => { win.classList.toggle("wide", wide); el.querySelector("button").innerHTML = wide ? `${RAIL.page}<span>Page size</span>` : `${RAIL.wide}<span>Wider</span>`; el.querySelector("button").setAttribute("aria-pressed", String(wide)); };
  el.innerHTML = `<button type="button" class="rail-btn" data-fit title="Change the size of the material window"></button>`;
  el.querySelector("button").addEventListener("click", () => { const wide = !win.classList.contains("wide"); writePref(viewer, "fit", wide ? "wide" : "page"); set(wide); });
  set(readPref(viewer, "fit", "page") === "wide");
  return el;
}
// Extra material choices (for example Chumash / Mishnayos / Gemara text): {kind, icon, label, hint, choose(state) -> Promise<source|null>}.
export const sourceChoices = [];

const newId = () => crypto.randomUUID();
// The material rail's icons (line icons, like the drawing toolbar).
const RAIL = {
  pesukim: lineIcon('<path d="M2.5 5h6.5a3 3 0 0 1 3 3v12a2 2 0 0 0-2-2h-7.5z"/><path d="M21.5 5H15a3 3 0 0 0-3 3v12a2 2 0 0 1 2-2h7.5z"/>'),
  look: lineIcon('<path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1"/><circle cx="15" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="18" r="2"/>'),
  spot: lineIcon('<path d="M3 9.5h4l8-4.5v14l-8-4.5H3z"/><path d="M18.5 9a4 4 0 0 1 0 6"/>'),
  wide: lineIcon('<path d="M3 12h18M7 8l-4 4 4 4M17 8l4 4-4 4"/>'),
  page: lineIcon('<rect x="6" y="3.5" width="12" height="17" rx="1.5"/>'),
  change: lineIcon('<path d="M4 7h13l-3-3M20 17H7l3 3"/>'),
  gear: lineIcon('<circle cx="12" cy="12" r="3"/><path d="M19 12a7 7 0 0 0-.1-1.2l2-1.6-2-3.4-2.4 1a7 7 0 0 0-2-1.2L14 3h-4l-.5 2.6a7 7 0 0 0-2 1.2l-2.4-1-2 3.4 2 1.6A7 7 0 0 0 5 12c0 .4 0 .8.1 1.2l-2 1.6 2 3.4 2.4-1a7 7 0 0 0 2 1.2L10 21h4l.5-2.6a7 7 0 0 0 2-1.2l2.4 1 2-3.4-2-1.6c.1-.4.1-.8.1-1.2z"/>')
};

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

  const heading = whiteboard ? "Whiteboard" : isNew ? "Make an assignment" : editable ? "Edit assignment" : "Assignment";
  root.innerHTML = `
    ${resumed ? `<p class="banner">Picking up where you left off. <a href="#/make?fresh=1">Start a new assignment instead</a></p>` : ""}
    <div class="card builder-bar">
      <h1 class="bar-h1">${heading}</h1>
      <input id="title" class="bar-title" maxlength="120" value="${esc(a.title)}" placeholder="Name this assignment" aria-label="Assignment name" ${editable ? "" : "disabled"}>
      <span id="src-tag"></span>
      <label class="bar-folder">in <select id="folder" aria-label="Folder" ${editable ? "" : "disabled"}>${folderOptions(folders, a.folder_id)}</select></label>
      ${editable ? `<span id="save-state" class="muted small" aria-live="polite">${saved ? "Saved" : "Not saved yet"}</span>
        <span class="save-group"><button class="btn small" id="save">Save</button>${builderActions.length ? `<details class="menu"><summary class="btn small" aria-label="More ways to save">▾</summary><div class="menu-pop card">
          ${builderActions.map(b => `<button type="button" class="btn ghost small" data-action="${esc(b.id)}">${esc(b.label)}</button>`).join("")}</div></details>` : ""}</span>
        <button class="btn primary small" id="assign"${a.material ? " hidden" : ""}>Save and assign</button>` : ""}
    </div>
    <div class="builder layout-${esc(a.layout)}">
      <div class="builder-main">
        <section id="material" aria-label="Material"></section>
      </div>
      <div class="builder-side">
        <div class="side-head"><h2>Questions</h2><span id="q-count" class="muted small"></span>
          ${editable ? `<button type="button" class="btn small settings-btn" id="instr-toggle" aria-expanded="false" aria-controls="instr-box">${RAIL.gear}<span>Settings</span></button>` : ""}</div>
        <section id="instr-box" class="card pad instr-box" hidden aria-label="Settings">
          <label>Instructions for students <textarea id="instructions" rows="3" maxlength="2000" ${editable ? "" : "disabled"}>${esc(a.instructions)}</textarea></label>
          <div id="instr-options"></div>
          ${editable ? `<label class="pill" title="Material is for class: no due date or marks. Open it on the live whiteboard and send the questions you choose as an assignment."><input type="checkbox" id="for-class"${a.material ? " checked" : ""}> Material for class (no due date or marks)</label>
          <label class="pill" title="Questions you set for pesukim open one pasuk at a time, in order. A boy finishes the questions on one pasuk before the next pasuk opens."><input type="checkbox" id="step-pasuk"${a.settings?.step_by_pasuk ? " checked" : ""}> One pasuk at a time: boys can't go ahead</label>
          <label>Where questions appear <select data-layout><option value="below">Below the material</option><option value="side"${a.layout === "side" ? " selected" : ""}>On the side</option></select></label>
          <div class="row">Question size <span id="qsize-slot"></span></div>
          <div class="row end"><button type="button" class="btn small" id="instr-done">Done</button></div>` : `<span id="qsize-slot"></span>`}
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
    if (a.settings?.step_by_pasuk) parts.push("one pasuk at a time");
    if (a.material) parts.push("material for class");
    btn.innerHTML = `${RAIL.gear}<span>${parts.length ? `Settings: ${esc(parts.join(" · "))}` : "Settings"}</span>`;
    btn.title = parts.length ? `Settings: ${parts.join(" · ")}` : "Instructions, tokens, one pasuk at a time, layout";
  }
  const openInstr = open => { $("#instr-box", root).hidden = !open; $("#instr-toggle", root)?.setAttribute("aria-expanded", String(open)); if (open) $("#instructions", root).focus(); summarize(); };
  if (!editable && a.instructions) $("#instr-box", root).hidden = false;
  summarize();
  $("#instr-toggle", root)?.addEventListener("click", () => openInstr($("#instr-box", root).hidden));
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
    $("#for-class", root).addEventListener("change", e => { a.material = e.target.checked; $("#assign", root).hidden = a.material; changed(); summarize(); });
    // One pasuk at a time (students): questions set for pesukim open in order.
    $("#step-pasuk", root).addEventListener("change", e => { a.settings = {...(a.settings ?? {}), step_by_pasuk: e.target.checked}; changed(); summarize(); });
    $("[data-layout]", root).addEventListener("change", e => { a.layout = e.target.value; changed(); toast("Saved. Students see the new layout."); });
    $("#instructions", root).addEventListener("input", e => { a.instructions = e.target.value; changed(); });
    $("#save", root).addEventListener("click", e => attempt(async () => { a.draft = false; await save.flush(false); }, e.currentTarget));
    for (const b of builderActions) root.querySelector(`[data-action="${CSS.escape(b.id)}"]`)?.addEventListener("click", e => { e.target.closest("details")?.removeAttribute("open"); b.run(state); });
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
      const size = c => c.big ? "big" : c.kind === "pdf" ? "mid" : "small";
      choices.sort((x, y) => ["big", "mid", "small"].indexOf(size(x)) - ["big", "mid", "small"].indexOf(size(y)));
      $("#src-tag", root).innerHTML = "";
      box.innerHTML = `<div class="card pad material-pick"><h2 class="sub">Choose the material</h2><div class="source-grid">${choices.map(c => c.accept
        ? `<label class="source card ${size(c)}"><span aria-hidden="true">${c.icon}</span><strong>${esc(c.label)}</strong><small>${esc(c.hint)}</small><input type="file" class="sr" data-kind="${c.kind}" accept="${c.accept}"></label>`
        : `<button type="button" class="source card ${size(c)}" data-kind="${esc(c.kind)}"><span aria-hidden="true">${c.icon}</span><strong>${esc(c.label)}</strong><small>${esc(c.hint)}</small></button>`).join("")}</div>
        <p class="muted">PDF and images up to ${MAX_UPLOAD_BYTES / 1048576} MB. Have a worksheet that already has questions? <a href="#/import">Smart import it</a>.</p></div>`;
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
    // The material's name on the top line (for a text: its pesukim, which opens the pesukim chooser).
    const tagText = `${esc(SOURCE_KINDS[a.source.kind] ?? a.source.kind)}${a.source.name ? ` · ${esc(a.source.name)}` : ""}`;
    $("#src-tag", root).innerHTML = editable && choice?.pesukim ? `<button type="button" class="src-tag" id="src-pesukim" title="Choose the pesukim">${SOURCE_ICONS[a.source.kind] ?? ""}<span></span> ▾</button>`
      : `<span class="src-tag">${SOURCE_ICONS[a.source.kind] ?? ""}<span>${tagText}</span></span>`;
    box.innerHTML = `<div class="material-body">
      ${editable ? `<nav class="mat-rail card" aria-label="Material" title="Use the drawing toolbar to mark up the material. Students see your marks under their own.">
        ${choice?.pesukim ? `<button type="button" class="rail-btn" id="rail-pesukim" title="Choose the pesukim">${RAIL.pesukim}<span>Pesukim</span></button>` : ""}
        ${choice?.edit ? `<button type="button" class="rail-btn" id="src-options" title="${a.source.kind === "text" ? "Text options: the look and the translation" : "Options"}">${RAIL.look}<span>${a.source.kind === "text" ? "Look" : "Options"}</span></button>` : ""}
        <button type="button" class="rail-btn" id="spot" title="Spotlight">${RAIL.spot}<span>Spotlight</span></button>
        <span id="fit-slot"></span>
        <button type="button" class="rail-btn" id="change-src" title="Change material">${RAIL.change}<span>Change</span></button></nav>` : `<span id="fit-slot" hidden></span>`}
      <div class="mat-main"><div id="perek-bar"></div>
      <div class="sheet-wrap"><div class="sheet-window" id="sheet-window"><div class="sheet" id="sheet"></div></div></div></div></div>`;
    const sheet = $("#sheet", root), win = $("#sheet-window", root);
    $("#fit-slot", root).replaceWith(windowControls(viewer, win));
    state.content?.destroy?.();
    state.content = await renderContent(sheet, a.source, data, {state});
    markup = a.source.kind === "none" ? null : attachMarkup(sheet, {items: a.teacher_marks, editable, viewport: win, underlays: editable ? [] : [a.teacher_marks], label: "Marking up the assignment for your students",
      onChange: list => { a.teacher_marks = list; changed(); }});
    for (const s of sections) s?.refresh?.();
    // The pesukim on the top line, and the perek bar above the text.
    if (a.source.kind === "text" && state.content?.text) {
      const t = state.content.text, c = state.content;
      const label = `${t.title} · ${t.kind === "chumash" ? (c.from === c.to ? "pasuk" : "pesukim") + " " : ""}${t.segments[c.from]?.n}${c.to > c.from ? `–${t.segments[c.to]?.n}` : ""}`;
      const tag = $("#src-tag span", root); if (tag) tag.textContent = label;
      choice?.bar?.(state).then(html => { const el = $("#perek-bar", root); if (el) el.innerHTML = html; });
    }
    if (editable) {
      const pickPesukim = () => attempt(async () => {
        const next = await choice.pesukim(state);
        if (!next) return;
        // Questions set for pesukim that are no longer in the assignment keep only the pesukim still in it.
        for (const it of a.items ?? []) if (Array.isArray(it.segs)) it.segs = it.segs.filter(i => i >= next.from && i <= next.to);
        // The name follows the new pesukim unless the teacher wrote his own.
        if (next.title && (!a.title || a.title === a.source.auto_title)) { a.title = next.title; $("#title", root).value = a.title; }
        if (next.title) next.auto_title = next.title; delete next.title;
        a.source = {...a.source, ...next}; changed(); await showMaterial();
      });
      $("#src-pesukim", root)?.addEventListener("click", pickPesukim);
      $("#rail-pesukim", root)?.addEventListener("click", pickPesukim);
      $("#src-options", root)?.addEventListener("click", () => attempt(async () => {
        const next = await choice.edit(state);
        if (!next) return;
        a.source = {...a.source, ...next}; changed(); await showMaterial();
      }));
      $("#spot", root).addEventListener("click", e => { const on = markup?.toggleSpotlight() ?? false; e.currentTarget.setAttribute("aria-pressed", String(on)); e.currentTarget.classList.toggle("on", on); });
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

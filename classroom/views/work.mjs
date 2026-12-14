// One student's work on one assignment.
// Student: sees the material with the teacher's marks, marks it up and types on it, answers questions, turns it in.
// Teacher (or principal, read-only): watches the work live, gives a mark, returns it with the mark or for corrections.
import {esc, $, attempt, toast, debounce, statusChip, fmtDateTime} from "../ui.mjs";
import {STATUS_LABELS, studentCanEdit, dueLabel} from "../model.mjs";
import {renderContent} from "../content.mjs";
import {attachMarkup} from "../markup.mjs";
import {sizeControl, windowControls, readPref, writePref} from "./builder.mjs";

// Later pieces add parts here. workSections: under/next to the material (questions). reviewPanels: the teacher's side panel.
// Each is {id, order, render(state) -> {el, update?(state), destroy?()} | null}.
export const workSections = [];
// Drag (or arrow keys on) the bar between the material and the questions to change how the screen is shared.
const SPLIT_MIN = 0.2, SPLIT_MAX = 0.8;
let splitAt = 0.55;
function splitBar(main, bar, viewer) {
  const set = (v, keep) => { splitAt = Math.max(SPLIT_MIN, Math.min(SPLIT_MAX, v)); main.style.setProperty("--split", String(splitAt)); bar.setAttribute("aria-valuenow", String(Math.round(splitAt * 100))); if (keep) writePref(viewer, "split", splitAt.toFixed(2)); };
  bar.addEventListener("pointerdown", e => {
    e.preventDefault(); bar.setPointerCapture(e.pointerId); bar.classList.add("dragging");
    const top = main.querySelector(".sheet-wrap").getBoundingClientRect().top, rest = main.getBoundingClientRect().bottom - top;
    const move = ev => set((ev.clientY - top) / rest, false);
    const up = () => { bar.removeEventListener("pointermove", move); bar.removeEventListener("pointerup", up); bar.classList.remove("dragging"); set(splitAt, true); };
    bar.addEventListener("pointermove", move); bar.addEventListener("pointerup", up);
  });
  bar.addEventListener("keydown", e => { const d = {ArrowUp: -0.05, ArrowDown: 0.05}[e.key]; if (d) { e.preventDefault(); set(splitAt + d, true); } });
}
export const reviewPanels = [];
export const workHooks = {beforeTurnIn: [], afterReturn: []};

export default async function work(ctx, root) {
  const {data, viewer} = ctx;
  let w = await data.work(viewer, ctx.params[0]);
  const mode = viewer.role === "student" ? "student" : "teacher";
  let editable = mode === "student" && studentCanEdit(w.submission.status);
  let markup = null, parts = [], dirty = false, drawing = 0;
  const answers = {...(w.submission.answers ?? {})};

  const save = debounce(async () => {
    dirty = false;
    const el = $("#save-state", root);
    if (el) el.textContent = "Saving…";
    try { w.submission = await data.saveWork(viewer, w.submission.id, {marks: markup?.items ?? w.submission.marks, answers}); if ($("#save-state", root)) $("#save-state", root).textContent = "Saved"; }
    catch (e) { if ($("#save-state", root)) $("#save-state", root).textContent = "Not saved"; toast(e.message, "error"); }
  }, 600);
  const touched = () => { dirty = true; $("#save-state", root).textContent = "Unsaved changes"; save(); };

  const state = {
    mode, ctx, data, viewer, root,
    get w() { return w; }, get assignment() { return w.assignment; }, get submission() { return w.submission; },
    get editable() { return editable; }, answers,
    setAnswer(key, value) { if (!editable) return; answers[key] = value; touched(); },
    get markup() { return markup; }
  };

  async function siblings() {
    if (mode !== "teacher") return {prev: null, next: null};
    const d = await data.givenDetail(viewer, w.given.id);
    const ids = d.rows.map(r => r.submission?.id).filter(Boolean), i = ids.indexOf(w.submission.id);
    const list = d.rows.filter(r => r.submission).map(r => ({id: r.submission.id, name: r.student.display_name, status: r.submission.status}));
    return {prev: ids[i - 1] ?? null, next: ids[i + 1] ?? null, count: ids.length, index: i, list};
  }

  async function draw() {
    const token = ++drawing;
    const nav = await siblings();
    if (token !== drawing) return;
    markup?.destroy(); markup = null;
    parts.forEach(p => p?.destroy?.()); parts = [];
    const s = w.submission, a = w.assignment;
    // Questions below the material: the material and the questions each get their own window on one screen,
    // so the student scrolls through the text and the questions separately and sees both at once.
    splitAt = Math.max(SPLIT_MIN, Math.min(SPLIT_MAX, +readPref(viewer, "split", 0.55) || 0.55));
    // "On the side" becomes "below" on a phone or a tablet held upright, so it splits there too (CSS: .split-narrow).
    const split = !!(a.source && a.source.kind !== "none" && (a.items ?? []).length > 0);
    const splitClass = !split ? "" : a.layout === "side" ? " split-narrow" : " split";
    root.innerHTML = `
      ${mode === "teacher" ? `<nav class="crumbs"><a href="#/given/${esc(w.given.id)}">Student work</a> › <span>${esc(w.student.display_name)}</span></nav>` : `<nav class="crumbs"><a href="#/home">My work</a> › <span>${esc(a.title)}</span></nav>`}
      <div class="row between wrap work-head">
        <div><h1>${esc(a.title)}</h1>
          <p class="muted">${mode === "teacher" ? `${esc(w.student.display_name)} · ${esc(w.class.name)} · ` : ""}${esc(dueLabel(w.given.due_at))}</p></div>
        <div class="row wrap">${statusChip(s.status, STATUS_LABELS)}${s.mark && (mode === "teacher" || s.status === "returned_marked") ? `<span class="mark big" title="Mark">${esc(s.mark)}</span>` : ""}
          ${mode === "student" ? `<span id="save-state" class="muted" aria-live="polite"></span>${editable ? `<button class="btn primary" id="turn-in">Turn in</button>` : ""}` : ""}
          ${mode === "teacher" ? `<span class="live-dot" title="Updates live while the student works">● Live</span>
            <span class="student-pick">${nav.prev ? `<a class="btn ghost small" href="#/work/${esc(nav.prev)}" aria-label="Previous student">‹</a>` : `<span class="btn ghost small" aria-hidden="true" style="visibility:hidden">‹</span>`}
            <select id="pick-student" aria-label="Choose a student">${(nav.list ?? []).map(r => `<option value="${esc(r.id)}"${r.id === s.id ? " selected" : ""}>${esc(r.name)}${r.status === "assigned" ? " (not started)" : ""}</option>`).join("")}</select>
            ${nav.next ? `<a class="btn ghost small" href="#/work/${esc(nav.next)}" aria-label="Next student">›</a>` : `<span class="btn ghost small" aria-hidden="true" style="visibility:hidden">›</span>`}</span>` : ""}</div>
      </div>
      ${mode === "student" && s.status === "corrections" ? `<p class="banner warn">Your teacher sent this back for corrections. Fix it and turn it in again.</p>` : ""}
      ${mode === "student" && s.status === "turned_in" ? `<p class="banner">Turned in ${esc(fmtDateTime(s.turned_in_at))}. Your teacher will return it.</p>` : ""}
      ${mode === "student" && s.status === "returned_marked" ? `<p class="banner ok">Returned with a mark: <strong>${esc(s.mark ?? "")}</strong></p>` : ""}
      ${a.instructions ? `<p class="instructions">${esc(a.instructions)}</p>` : ""}
      <div class="work layout-${esc(a.layout)}${mode === "teacher" ? " with-review" : ""}${splitClass}">
        <div class="work-main"${split ? ` style="--split:${splitAt}"` : ""}>
          <div class="row between wrap material-head"><span id="qsize-slot"></span>${split && a.layout !== "side" ? "" : `<span id="fit-slot"></span>`}</div>
          <div class="sheet-wrap"><div class="sheet-window" id="sheet-window"><div class="sheet" id="sheet"></div></div></div>
          ${split ? `<div class="split-bar" role="separator" aria-orientation="horizontal" aria-label="Drag to give the text or the questions more room" tabindex="0" aria-valuemin="20" aria-valuemax="80" aria-valuenow="${Math.round(splitAt * 100)}"><span></span></div>` : ""}
          <div id="work-sections" class="work-sections"></div>
        </div>
        ${mode === "teacher" ? `<aside class="review" id="review" aria-label="Review">
          <h2>Mark and return</h2>
          <label>Mark <input id="mark" maxlength="20" value="${esc(s.mark ?? "")}" placeholder="e.g. 95 or A" ${ctx.readOnly ? "disabled" : ""}></label>
          ${ctx.readOnly ? "" : `<div class="col">
            <button class="btn primary" id="return-marked" ${["turned_in", "returned_marked", "corrections"].includes(s.status) ? "" : "disabled"}>Return with mark</button>
            <button class="btn" id="return-corrections" ${["turned_in", "returned_marked"].includes(s.status) ? "" : "disabled"}>Return for corrections</button>
            ${s.status === "returned_marked" ? `<button class="btn ghost small" id="save-mark">Update mark</button>` : ""}
            ${!["turned_in", "returned_marked", "corrections"].includes(s.status) ? `<p class="muted">You can return it after the student turns it in.</p>` : ""}</div>`}
          <div id="review-panels"></div>
        </aside>` : ""}
      </div>`;

    $("#turn-in", root)?.addEventListener("click", e => attempt(async () => {
      if (!confirm("Turn in your work? You can't change it until your teacher returns it.")) return;
      for (const hook of workHooks.beforeTurnIn) await hook(state);
      if (dirty) await save.flush();
      w.submission = await data.turnIn(viewer, s.id);
      editable = false; toast("Turned in. Nice work!"); await draw();
    }, e.currentTarget));
    const ret = mode => attempt(async () => {
      w.submission = await data.returnWork(viewer, s.id, {mode, mark: $("#mark", root).value});
      for (const hook of workHooks.afterReturn) await hook(state, mode);
      toast(mode === "corrections" ? "Sent back for corrections." : "Returned with the mark.");
      await draw();
    });
    $("#return-marked", root)?.addEventListener("click", () => ret("marked"));
    $("#return-corrections", root)?.addEventListener("click", () => ret("corrections"));
    $("#save-mark", root)?.addEventListener("click", () => attempt(async () => { w.submission = await data.setMark(viewer, s.id, $("#mark", root).value); toast("Mark updated."); await draw(); }));
    const sheet = $("#sheet", root), win = $("#sheet-window", root);
    $("#fit-slot", root)?.replaceWith(windowControls(viewer, win));
    if (split) splitBar($(".work-main", root), $(".split-bar", root), viewer);
    $("#pick-student", root)?.addEventListener("change", e => ctx.go(`#/work/${e.target.value}`));
    $("#qsize-slot", root).replaceWith(sizeControl(viewer, $(".work", root), "qsize-work"));
    state.content?.destroy?.();
    state.content = await renderContent(sheet, a.source, data, {state});
    if (token !== drawing) return;
    markup = a.source?.kind === "none" ? null : attachMarkup(sheet, {items: s.marks ?? [], editable, spotlight: false, viewport: win,
      underlays: editable ? [a.teacher_marks] : [a.teacher_marks, s.marks ?? []],
      label: "Marking up your assignment", onChange: () => touched()});
    for (const sec of workSections.slice().sort((x, y) => (x.order ?? 0) - (y.order ?? 0))) {
      const out = await sec.render(state); if (token !== drawing) { out?.destroy?.(); return; } if (out?.el) $("#work-sections", root).append(out.el); parts.push(out);
    }
    if (mode === "teacher") for (const p of reviewPanels.slice().sort((x, y) => (x.order ?? 0) - (y.order ?? 0))) {
      const out = await p.render(state); if (token !== drawing) { out?.destroy?.(); return; } if (out?.el) $("#review-panels", root).append(out.el); parts.push(out);
    }

  }
  await draw();

  // Live: the teacher sees the student's marks and answers as they are saved; the student sees a return at once.
  const off = data.subscribe("submissions", async e => {
    if (e.type !== "sync" && e.row?.id !== w.submission.id) return;
    const fresh = await data.work(viewer, w.submission.id).catch(() => null);
    if (!fresh) return;
    const before = w.submission;
    const statusChanged = mode === "teacher"
      ? fresh.submission.status !== before.status || fresh.submission.mark !== before.mark
      // The student's own saves only move "Not started" to "In progress": update the chip, don't rebuild the page.
      : studentCanEdit(fresh.submission.status) !== editable || fresh.submission.mark !== before.mark || (before.status === "turned_in" && fresh.submission.status !== "turned_in");
    w = fresh;
    // The teacher's copy of the answers follows the student's saves.
    if (mode === "teacher") { for (const k of Object.keys(answers)) delete answers[k]; Object.assign(answers, w.submission.answers ?? {}); }
    if (mode === "student" && !statusChanged) { const chip = $(".work-head .chip", root); if (chip) { chip.className = `chip st-${w.submission.status}`; chip.textContent = STATUS_LABELS[w.submission.status]; } return; }
    if (mode === "teacher") {
      if (statusChanged) return draw();
      markup?.setUnderlays([w.assignment.teacher_marks, w.submission.marks ?? []]);
      for (const p of parts) p?.update?.(state);
    } else if (statusChanged) {
      editable = studentCanEdit(w.submission.status);
      Object.assign(answers, w.submission.answers ?? {});
      await draw();
    }
  });
  // Live: lines the teacher fills in during the lesson (text assignments with blank translation lines).
  const offA = data.subscribe("assignments", async e => {
    if (e.type !== "sync" && e.row?.id !== w.assignment.id) return;
    const fresh = await data.work(viewer, w.submission.id).catch(() => null);
    if (!fresh) return;
    w.assignment.source = fresh.assignment.source; state.content?.setFills?.(fresh.assignment.source?.fills ?? {});
    // The questions changed (a wordbox word chosen in class, a question added or filled in): the page shows them, answers kept.
    const shape = a => JSON.stringify((a.items ?? []).map(({verdicts, key, ...rest}) => rest));
    if (shape(fresh.assignment) !== shape(w.assignment)) { if (dirty) await save.flush(); w.assignment.items = fresh.assignment.items; await draw(); }
  });
  return () => { off(); offA(); if (dirty) save.flush(); markup?.destroy(); parts.forEach(p => p?.destroy?.()); };
}

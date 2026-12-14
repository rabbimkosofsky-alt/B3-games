// Teacher workflow: grading with override, tokens, comments (text and voice), templates.
import {esc, $, $$, attempt, toast, dialog, fmtDateTime, ICONS} from "./ui.mjs";
import {builderSections, sourceChoices, instructionOptions, builderActions} from "./views/builder.mjs";
import {reviewPanels, workSections} from "./views/work.mjs";
import {gradeAll, TYPES} from "./worktypes/core.mjs";
import {relativeTime} from "./model.mjs";

const fmt = n => n == null ? "—" : Number.isInteger(n) ? String(n) : n.toFixed(1);

// ---------- builder: tokens (an option inside "Instructions for students") and "Save as template" ----------
instructionOptions.push({id: "tokens", render(state) {
  const el = document.createElement("div");
  el.className = "tokens-box";
  const on = () => +state.assignment.token_value > 0;
  el.innerHTML = `<label class="pill"><input type="checkbox" id="token-on" ${on() ? "checked" : ""} ${state.editable ? "" : "disabled"}> ${ICONS.coin} Give tokens for completing it</label>
    <label class="token-amount" ${on() ? "" : "hidden"}>How many tokens <input type="number" min="1" max="100" id="token-value" value="${+state.assignment.token_value || 5}" ${state.editable ? "" : "disabled"}></label>
    <small class="muted token-amount" ${on() ? "" : "hidden"}>Given once to each student when you return his work with a mark.</small>`;
  const value = () => Math.max(1, Math.min(100, Math.round(+el.querySelector("#token-value").value || 1)));
  el.querySelector("#token-on").addEventListener("change", e => {
    for (const x of el.querySelectorAll(".token-amount")) x.hidden = !e.target.checked;
    state.update({token_value: e.target.checked ? value() : 0});
  });
  el.querySelector("#token-value").addEventListener("input", () => { if (el.querySelector("#token-on").checked) state.update({token_value: value()}); });
  return {el, summary: () => on() ? `${+state.assignment.token_value} tokens` : ""};
}});
builderActions.push({id: "save-template", label: "Save as template", async run(state) {
  const fd = await dialog({title: "Save as template", ok: "Save template", body: `<label>Template name <input name="name" required maxlength="80" value="${esc(state.assignment.title)}"></label>
    <p class="muted">Keeps the kinds of questions, their settings, the layout and the token value (${+state.assignment.token_value || 0}). Answers for this passage are not kept.</p>`});
  if (fd) attempt(async () => { await state.ctx.data.saveTemplate(state.ctx.viewer, {name: fd.get("name"), assignment: state.assignment}); toast("Template saved. Find it under Templates."); });
}});

// ---------- teacher review: grading with override ----------
reviewPanels.push({id: "grading", order: 1, render(state) {
  const items = state.assignment.items ?? [];
  const el = document.createElement("section");
  el.className = "grading";
  const draw = () => {
    const s = state.submission;
    const g = gradeAll(items, s.answers ?? {}, s.overrides ?? {});
    el.innerHTML = items.length ? `<h3>Automatic grading</h3>
      <table class="grade-table"><thead><tr><th>Question</th><th>Auto</th><th>Points</th></tr></thead><tbody>
      ${g.items.map((it, i) => `<tr><td>${i + 1}. ${esc(TYPES[it.type]?.label ?? it.type)}${it.review ? ` <span title="Typed answer: check it">✎</span>` : ""}</td><td>${fmt(it.auto)}/${fmt(it.possible)}</td>
        <td><input type="number" step="0.5" min="0" max="${it.possible}" data-override="${esc(it.id)}" value="${s.overrides?.[it.id] ?? (it.bySame ? it.earned : "")}" placeholder="${fmt(it.auto)}" aria-label="Points for question ${i + 1}"${it.bySame ? ` title="Marked for everyone with this answer (Mark by question). Change it here for him alone."` : ""} ${state.ctx.readOnly ? "disabled" : ""}></td></tr>`).join("")}
      </tbody><tfoot><tr><th>Total</th><th colspan="2">${fmt(g.earned)} / ${fmt(g.possible)} = <b>${g.percent ?? "—"}%</b></th></tr></tfoot></table>
      ${g.review ? `<p class="muted small">✎ Typed answers have a suggested score from your keywords. Type the points to confirm or change them.</p>` : ""}
      ${state.ctx.readOnly ? "" : `<button type="button" class="btn ghost small" id="use-percent">Use ${g.percent ?? 0}% as the mark</button>`}`
      : `<p class="muted small">No questions on this assignment: give the mark yourself.</p>`;
    el.querySelector("#use-percent")?.addEventListener("click", () => { const m = $("#mark", state.root); m.value = String(g.percent ?? ""); m.focus(); });
  };
  el.addEventListener("change", e => {
    const inp = e.target.closest("[data-override]"); if (!inp) return;
    attempt(async () => { state.w.submission = await state.data.setOverrides(state.viewer, state.submission.id, {[inp.dataset.override]: inp.value}); draw(); toast("Points saved."); });
  });
  draw();
  const tokens = document.createElement("p");
  tokens.className = "muted small";
  const tv = state.assignment.token_value ?? 0;
  tokens.textContent = state.submission.tokens_awarded ? `🪙 ${state.submission.tokens_awarded} tokens given.` : tv ? `🪙 Returning with a mark gives ${tv} tokens.` : "";
  const wrap = document.createElement("div"); wrap.append(el, tokens);
  return {el: wrap, update: draw};
}});

// ---------- comments ----------
function commentList(list, {canDelete = false} = {}) {
  return list.length ? `<ol class="comments">${list.map(c => `<li data-c="${esc(c.id)}"><div class="row between"><b>${esc(c.author?.display_name ?? "")}</b><small>${esc(relativeTime(c.created_at))}</small></div>
    ${c.kind === "voice" ? `<audio controls preload="none" data-audio="${esc(c.audio_file_id)}"></audio>${c.duration ? `<small>${c.duration} s voice note</small>` : ""}` : ""}
    ${c.body ? `<p>${esc(c.body)}</p>` : ""}${canDelete ? `<button type="button" class="linklike small" data-delc="${esc(c.id)}">Delete</button>` : ""}</li>`).join("")}</ol>` : `<p class="muted small">No comments yet.</p>`;
}
async function fillAudio(el, data) { for (const a of $$("audio[data-audio]", el)) if (!a.src) a.src = await data.fileUrl(a.dataset.audio) ?? ""; }

reviewPanels.push({id: "comments", order: 2, async render(state) {
  const {data, viewer} = state, ro = state.ctx.readOnly;
  const el = document.createElement("section");
  el.className = "comment-panel";
  let rec = null;
  async function draw() {
    const list = await data.comments(viewer, state.submission.id);
    el.innerHTML = `<h3>Comments</h3>${commentList(list, {canDelete: !ro})}
      ${ro ? "" : `<form class="col" id="comment-form"><label class="sr" for="comment-body">Comment</label><textarea id="comment-body" rows="2" maxlength="2000" placeholder="Comment for ${esc(state.w.student.display_name)}…"></textarea>
        <div class="row wrap"><button class="btn small primary">Send</button><button type="button" class="btn small" id="record">🎙️ Voice note</button><span id="rec-state" class="muted small" aria-live="polite"></span></div></form>`}`;
    await fillAudio(el, data);
  }
  el.addEventListener("submit", e => {
    e.preventDefault();
    const ta = $("#comment-body", el);
    attempt(async () => { await data.addComment(viewer, state.submission.id, {body: ta.value}); ta.value = ""; await draw(); });
  });
  el.addEventListener("click", async e => {
    const del = e.target.closest("[data-delc]");
    if (del) return attempt(async () => { await data.deleteComment(viewer, del.dataset.delc); await draw(); });
    if (e.target.id !== "record") return;
    const btn = e.target, st = $("#rec-state", el);
    if (rec) { rec.stop(); return; }
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) return toast("Voice notes need a browser with microphone recording.", "error");
    attempt(async () => {
      const stream = await navigator.mediaDevices.getUserMedia({audio: true});
      const chunks = [], started = Date.now();
      rec = new MediaRecorder(stream);
      rec.ondataavailable = ev => ev.data.size && chunks.push(ev.data);
      rec.onstop = () => {
        stream.getTracks().forEach(t => t.stop());
        const blob = new Blob(chunks, {type: rec.mimeType || "audio/webm"}), secs = (Date.now() - started) / 1000;
        rec = null; btn.textContent = "🎙️ Voice note"; st.textContent = "";
        attempt(async () => { await data.addComment(viewer, state.submission.id, {audio: blob, duration: secs, body: $("#comment-body", el).value}); toast("Voice note sent."); await draw(); });
      };
      rec.start();
      btn.textContent = "■ Stop and send"; st.textContent = "● Recording…";
    });
  });
  await draw();
  const off = data.subscribe("comments", draw);
  return {el, destroy() { off(); if (rec) { rec.onstop = null; rec.stop(); } }};
}});

// The student sees the teacher's comments with his work.
workSections.push({id: "student-comments", order: 30, async render(state) {
  if (state.mode !== "student") return null;
  const el = document.createElement("section");
  el.className = "card pad comment-panel";
  const draw = async () => {
    const list = await state.data.comments(state.viewer, state.submission.id);
    el.hidden = !list.length;
    el.innerHTML = `<h2>Comments from your teacher</h2>${commentList(list)}`;
    await fillAudio(el, state.data);
  };
  await draw();
  const off = state.data.subscribe("comments", draw);
  return {el, destroy: off};
}});

// ---------- templates page ----------
export default async function templatesPage(ctx, root) {
  const {data, viewer} = ctx, teacher = viewer.role === "teacher";
  async function draw() {
    const list = await data.templates(viewer, ctx.teacherId);
    root.innerHTML = `<h1>Templates</h1><p class="muted">Save an assignment's setup as a template (in the builder: <b>Save as template</b>), then apply it to a passage to get a finished assignment quickly. A template also sets the default token value.</p>
      <div class="thumbs">${list.map(t => `<article class="thumb card"><strong>${esc(t.name)}</strong>
        <small>${t.items.map(i => `${TYPES[i.type]?.icon ?? ""} ${esc(TYPES[i.type]?.label ?? i.type)}`).join(" · ")}</small>
        <small>🪙 ${t.token_value} tokens · questions ${t.layout === "side" ? "on the side" : "below"} · saved ${esc(fmtDateTime(t.created_at))}</small>
        ${teacher ? `<div class="row wrap"><button class="btn small primary" data-use="${esc(t.id)}">Apply to a passage</button><button class="btn small ghost" data-use-other="${esc(t.id)}">Use with other material</button><button class="btn small ghost" data-del="${esc(t.id)}" aria-label="Delete ${esc(t.name)}">🗑</button></div>` : ""}</article>`).join("") || `<p class="empty">No templates yet.</p>`}</div>`;
  }
  root.onclick = e => {
    const use = e.target.closest("[data-use]"), other = e.target.closest("[data-use-other]"), del = e.target.closest("[data-del]");
    if (use) attempt(async () => {
      const chooser = sourceChoices.find(c => c.kind === "text");
      const src = await chooser.choose({ctx, assignment: {title: "x"}, root: document.createElement("div")});
      if (!src) return;
      const a = await data.applyTemplate(viewer, use.dataset.use, src);
      toast("Assignment made from the template. Check the answers, then assign it."); ctx.go(`#/edit/${a.id}`);
    }, use);
    if (other) attempt(async () => { const a = await data.applyTemplate(viewer, other.dataset.useOther, null); ctx.go(`#/edit/${a.id}`); }, other);
    if (del) dialog({title: "Delete this template?", ok: "Delete", danger: true}).then(fd => fd && attempt(async () => { await data.deleteTemplate(viewer, del.dataset.del); draw(); }));
  };
  await draw();
  return () => { root.onclick = null; };
}

// Gemara flowchart, matching pictures / translations, and mastery practice in the browser.
import {esc, $, $$, attempt, toast} from "../ui.mjs";
import {workSections, reviewPanels} from "../views/work.mjs";
import {words, joinWords, wordList} from "../texts.mjs";
import {extraTypes, extraDefaults, extraEditors, extraViews, syncHooks, spanView, startSession, endSession} from "./ui.mjs";
import {TYPES} from "./core.mjs";
import {FLOW, FLOW_BY_ID, guessFlowchart, syncConfig, gradeFlowchart, shuffle, hash} from "./advanced.mjs";

const textOf = state => id => { const [s, w] = id.split(":").map(Number); return words(state.content?.text?.segments?.[s]?.he)[w] ?? ""; };
const FLOW_CATS = FLOW.map(f => ({id: f.id, label: `${f.icon} ${f.label} · ${f.he}`, color: f.color, badge: f.icon}));
const page = state => state.content?.page ?? null;

Object.assign(extraTypes, {
  flowchart: {label: "Gemara flowchart", icon: "🔷", needsText: true, hint: "Shapes for each part of the sugya"},
  match_pictures: {label: "Match pictures to words", icon: "🖼️", needsText: true, hint: "Student matches pictures to words of the text"},
  match_translations: {label: "Match translations to words", icon: "🌐", needsText: true, hint: "Student matches translations to words of the text"}
});
Object.assign(TYPES, extraTypes); // headers, grading panel and templates read TYPES
Object.assign(extraDefaults, {
  flowchart: () => ({config: {mode: "shapes", sugya: "", shapes: [], chunks: []}, key: {spans: [], order: []}}),
  match_pictures: () => ({config: {words: [], options: []}, key: {pairs: []}}),
  match_translations: () => ({config: {words: [], options: []}, key: {pairs: []}})
});
syncHooks.push((item, state) => { if (["flowchart", "match_pictures", "match_translations"].includes(item.type)) syncConfig(item, textOf(state)); });

// ---------- flowchart diagram (shapes joined by connector lines) ----------
export function diagram({shapes, sugya, page: pg}, inner) {
  return `<div class="flow" dir="rtl" lang="he">${sugya || pg ? `<div class="flow-head" dir="ltr">${esc(sugya ?? "")}${pg ? ` · ${esc(pg)}` : ""}</div>` : ""}
    ${shapes.map((s, i) => { const f = FLOW_BY_ID[s.cat] ?? FLOW[0];
      return `${i ? `<div class="flow-line" aria-hidden="true"></div>` : ""}<div class="flow-step">${s.label ? `<span class="flow-label" dir="ltr">${esc(s.label)}</span>` : ""}
        <div class="shape shape-${f.shape}" style="--c:${f.color};--t:${f.text}" data-shape="${i}" title="${esc(f.label)} · ${esc(f.he)}">${inner(s, i)}</div></div>`; }).join("")}</div>`;
}
const legend = () => `<details class="legend"><summary>Shapes legend</summary><ul>${FLOW.map(f => `<li><span class="shape mini shape-${f.shape}" style="--c:${f.color};--t:${f.text}"></span> ${esc(f.label)} <span lang="he">${f.he}</span></li>`).join("")}</ul></details>`;

extraEditors.flowchart = (item, state) => {
  const spans = item.key.spans ?? [];
  return {
    html: `<div class="row wrap"><label>Mode <select data-c="mode"><option value="shapes">Student places shapes on the words</option><option value="drag"${item.config.mode === "drag" ? " selected" : ""}>Student drags words into the shapes</option></select></label>
      <label>Sugya label <input data-c="sugya" value="${esc(item.config.sugya ?? "")}" placeholder="e.g. 2nd sugya"></label></div>
      <button type="button" class="btn small" data-guess>First guess from the text</button> <small class="muted">(placeholder for the AI: finds key phrases like מאי טעמא, מיתיבי, הכא במאי עסקינן)</small>
      <div class="chips flow-chips">${FLOW_CATS.map(c => `<button type="button" class="cat-chip" data-cat="${c.id}" style="--c:${c.color}">${esc(c.label)}</button>`).join("")}<button type="button" class="cat-chip" data-cat="erase" style="--c:#475569">Erase</button></div>
      <p class="muted small">Pick a shape, then tap the first and last word of that part in the Gemara.</p>
      ${spans.length ? `<ol class="flow-parts">${spans.map((s, i) => `<li><span class="shape mini shape-${FLOW_BY_ID[s.cat]?.shape}" style="--c:${FLOW_BY_ID[s.cat]?.color}"></span> ${esc(FLOW_BY_ID[s.cat]?.label ?? s.cat)}
        <input data-label="${i}" value="${esc(s.label ?? "")}" placeholder="label, e.g. PART ${i + 1}" aria-label="Label for part ${i + 1}"> <small dir="rtl" lang="he">${esc(s.words.map(textOf(state)).join(" ").slice(0, 60))}…</small></li>`).join("")}</ol>
        ${diagram({shapes: spans, sugya: item.config.sugya}, s => `<span dir="rtl">${esc(joinWords(s.words.map(textOf(state))))}</span>`)}` : ""}`,
    keyView: {style: "flow", cats: FLOW_CATS},
    mount(el, {save, redraw}) {
      el.querySelector("[data-guess]")?.addEventListener("click", () => {
        const c = state.content; if (!c?.text) return;
        item.key.spans = guessFlowchart(wordList(c.text, c.from, c.to));
        save(); redraw(); toast(`First guess: ${item.key.spans.length} parts. Check each shape and its words.`);
      });
      el.addEventListener("input", e => { const i = e.target.dataset.label; if (i != null) { item.key.spans[+i].label = e.target.value; save(); } });
    }
  };
};

extraViews.flowchart = (item, ctx) => {
  if (item.config?.mode !== "drag") {
    const v = spanView(item, ctx, {style: "flow", cats: FLOW_CATS});
    const feedback = ctx.reviewing && item.key ? `<ul class="flow-feedback">${gradeFlowchart(item, ctx.answer).parts.map(p => `<li class="${p.earned ? "ok" : "bad"}">${esc(p.label)}</li>`).join("")}</ul>` : "";
    return {html: legend() + v.html + feedback, mount: v.mount};
  }
  // Drag mode: tap a chunk of words, then tap the shape it belongs in.
  let picked = null;
  const placed = () => ctx.answer.placed ?? {};
  const chunk = id => item.config.chunks.find(c => c.id === id);
  const html = () => {
    const used = new Set(Object.values(placed()));
    const order = ctx.reviewing ? item.key?.order ?? [] : [];
    return `${legend()}${diagram({shapes: item.config.shapes, sugya: item.config.sugya}, (s, i) => { const c = chunk(placed()[i]);
      return c ? `<button type="button" class="chunk in${ctx.reviewing ? (order[i] === c.id ? " ok" : " bad") : ""}" data-back="${i}" dir="rtl">${esc(c.text)}</button>` : `<span class="drop">${ctx.editable ? "tap to place" : ""}</span>`; })}
      ${ctx.editable ? `<div class="chunks" dir="rtl" lang="he">${item.config.chunks.filter(c => !used.has(c.id)).map(c => `<button type="button" class="chunk${picked === c.id ? " on" : ""}" data-chunk="${esc(c.id)}">${esc(c.text)}</button>`).join("") || "<small dir='ltr'>All placed ✓</small>"}</div>` : ""}`;
  };
  return {html: `<div class="flow-drag">${html()}</div>`, mount(el) {
    const wrap = el.querySelector(".flow-drag");
    wrap.addEventListener("click", e => {
      if (!ctx.editable) return;
      const c = e.target.closest("[data-chunk]"), back = e.target.closest("[data-back]"), shape = e.target.closest("[data-shape]");
      if (c) picked = picked === c.dataset.chunk ? null : c.dataset.chunk;
      else if (back) { const p = {...placed()}; delete p[back.dataset.back]; ctx.save({...ctx.answer, placed: p}); }
      else if (shape && picked) { ctx.save({...ctx.answer, placed: {...placed(), [shape.dataset.shape]: picked}}); picked = null; }
      else return;
      wrap.innerHTML = html();
    });
  }};
};

// ---------- matching ----------
function matchEditor(kind) {
  return (item, state) => ({
    html: `<button type="button" class="btn small" data-pickpairs>Choose words in the text</button>
      <p class="muted small">Tap words in the text to add or remove them. ${kind === "picture" ? "Give each word a picture: type an emoji or upload an image." : "Type each word's translation."}</p>
      <ul class="pairs">${item.key.pairs.map((p, i) => `<li><strong dir="rtl" lang="he">${esc(p.text)}</strong> →
        <input data-pair="${i}" value="${esc(p.label ?? "")}" placeholder="${kind === "picture" ? "emoji, e.g. ☀️" : "translation"}" aria-label="Match for ${esc(p.text)}">
        ${kind === "picture" ? `<label class="btn ghost small">🖼️ Image<input type="file" accept="image/*" class="sr" data-pairimg="${i}"></label>${p.image_file_id ? `<img class="pair-img" data-file="${esc(p.image_file_id)}" alt="">` : ""}` : ""}
        ${kind === "translation" && state.content?.text ? `<small class="muted">pasuk: ${esc((state.content.text.translations[0]?.segments[+p.word.split(":")[0]] ?? "").slice(0, 80))}…</small>` : ""}</li>`).join("")}</ul>`,
    mount(el, {save, redraw}) {
      for (const img of $$("img[data-file]", el)) state.ctx.data.fileUrl(img.dataset.file).then(u => { img.src = u ?? ""; });
      el.addEventListener("input", e => { const i = e.target.dataset.pair; if (i != null) { item.key.pairs[+i].label = e.target.value; save(); } });
      el.addEventListener("change", e => {
        const i = e.target.dataset.pairimg, file = e.target.files?.[0]; if (i == null || !file) return;
        attempt(async () => { const row = await state.ctx.data.uploadFile(state.ctx.viewer, {name: file.name, type: file.type, blob: file}); item.key.pairs[+i].image_file_id = row.id; save(); redraw(); });
      });
      el.querySelector("[data-pickpairs]").addEventListener("click", e => {
        const container = page(state); if (!container) return toast("Choose a text as the material first.", "error");
        const s = startSession({container, style: "box", cats: [{id: "pick", color: "#0f766e"}], get: () => ({spans: item.key.pairs.map(p => ({cat: "pick", words: [p.word]}))}), set: () => {}});
        s.setCat("pick");
        s.onPick = (id, text) => {
          const k = item.key.pairs.findIndex(p => p.word === id);
          if (k >= 0) item.key.pairs.splice(k, 1);
          else item.key.pairs.push({word: id, text: text.replace(/[֑-֯׃]/g, ""), option: "o" + Math.random().toString(36).slice(2, 9), label: ""});
          save(); redraw();
          // Keep choosing: reopen picking on the redrawn card.
          document.querySelector(`[data-item="${CSS.escape(item.id)}"] [data-pickpairs]`)?.click();
        };
        e.currentTarget.classList.add("on");
      });
    }
  });
}
extraEditors.match_pictures = matchEditor("picture");
extraEditors.match_translations = matchEditor("translation");

function matchView(kind) {
  return (item, ctx) => {
    let picked = null;
    const matches = () => ctx.answer.matches ?? {};
    const optNum = id => { const ws = item.config.words.map(w => w.word); const w = ws.find(x => matches()[x] === id); return w ? ws.indexOf(w) + 1 : null; };
    const right = ctx.reviewing ? Object.fromEntries((item.key?.pairs ?? []).map(p => [p.word, p.option])) : null;
    const html = () => `<div class="match">
      <ol class="match-words">${item.config.words.map((w, i) => `<li><button type="button" class="wchip${picked === w.word ? " on" : ""}${right ? (matches()[w.word] === right[w.word] ? " ok" : " bad") : ""}" data-word="${esc(w.word)}" dir="rtl" lang="he"><b class="n">${i + 1}</b> ${esc(w.text)}</button></li>`).join("")}</ol>
      <ul class="match-options">${item.config.options.map(o => { const n = optNum(o.id);
        return `<li><button type="button" class="opt${n ? " used" : ""}" data-opt="${esc(o.id)}">${n ? `<b class="n">${n}</b> ` : ""}${o.image_file_id ? `<img data-file="${esc(o.image_file_id)}" alt="picture">` : `<span class="${kind === "picture" ? "pic" : ""}">${esc(o.label || "?")}</span>`}</button></li>`; }).join("")}</ul></div>
      ${ctx.editable ? `<p class="muted small">Tap a word, then tap its ${kind}.</p>` : ""}`;
    const fill = el => { for (const img of $$("img[data-file]", el)) ctx.state.data.fileUrl(img.dataset.file).then(u => { img.src = u ?? ""; }); };
    return {html: `<div class="match-wrap">${html()}</div>`, mount(el) {
      const wrap = el.querySelector(".match-wrap"); fill(wrap);
      wrap.addEventListener("click", e => {
        if (!ctx.editable) return;
        const w = e.target.closest("[data-word]"), o = e.target.closest("[data-opt]");
        if (w) picked = picked === w.dataset.word ? null : w.dataset.word;
        else if (o && picked) {
          const m = {...matches()};
          for (const k of Object.keys(m)) if (m[k] === o.dataset.opt) delete m[k];
          m[picked] = o.dataset.opt; ctx.save({...ctx.answer, matches: m}); picked = null;
        } else return;
        wrap.innerHTML = html(); fill(wrap);
      });
    }};
  };
}
extraViews.match_pictures = matchView("picture");
extraViews.match_translations = matchView("translation");

// ---------- mastery practice ----------
workSections.push({id: "mastery", order: 40, render(state) {
  if (state.mode !== "student" || !["turned_in", "returned_marked"].includes(state.submission.status) || !(state.assignment.items ?? []).length) return null;
  const el = document.createElement("section");
  el.className = "card pad mastery";
  const intro = () => {
    const m = state.submission.mastery;
    el.innerHTML = `<h2>🏅 Mastery practice</h2><p>A quick quiz of words from this text.${m ? ` Your best so far: <b>${m.best}%</b> (${m.attempts} ${m.attempts === 1 ? "try" : "tries"}).` : ""}</p>
      <button type="button" class="btn primary" data-start>${m ? "Practice again" : "Start mastery practice"}</button>`;
  };
  el.addEventListener("click", e => {
    if (e.target.closest("[data-start]")) attempt(async () => {
      const {questions} = await state.data.masteryQuiz(state.viewer, state.submission.id);
      if (!questions.length) { el.innerHTML = `<h2>🏅 Mastery practice</h2><p class="muted">This assignment has no words to practice yet.</p>`; return; }
      el.innerHTML = `<h2>🏅 Mastery practice</h2><form class="quiz">${questions.map((q, i) => `<fieldset class="q" data-q="${esc(q.id)}"><legend>${i + 1}. ${esc(q.prompt)}</legend>
        ${q.he ? `<p class="q-he" dir="rtl" lang="he">${esc(q.he)}</p>` : ""}${q.focus ? `<p class="muted small">Word: <span dir="rtl" lang="he">${esc(q.focus)}</span></p>` : ""}
        <div class="choices">${q.choices.map(c => `<label class="pill"><input type="radio" name="${esc(q.id)}" value="${esc(c)}" required> <span dir="auto">${esc(c)}</span></label>`).join("")}</div></fieldset>`).join("")}
        <button class="btn primary">Check my answers</button></form>`;
      el.querySelector("form").addEventListener("submit", ev => {
        ev.preventDefault();
        const fd = new FormData(ev.target), responses = Object.fromEntries([...fd.entries()]);
        attempt(async () => {
          const r = await state.data.checkMastery(state.viewer, state.submission.id, responses);
          state.w.submission = {...state.submission, mastery: r.mastery};
          for (const res of r.results) {
            const fs = el.querySelector(`[data-q="${CSS.escape(res.id)}"]`);
            fs.classList.add(res.correct ? "ok" : "bad");
            if (!res.correct) fs.insertAdjacentHTML("beforeend", `<p class="key">Answer: <span dir="auto">${esc(res.answer)}</span></p>`);
            for (const i of fs.querySelectorAll("input")) i.disabled = true;
          }
          ev.target.querySelector("button").remove();
          el.insertAdjacentHTML("beforeend", `<p class="mastery-score"><b>${r.score} / ${r.total}</b> ${r.score === r.total ? "Mastered! 🎉" : "Keep practicing."}</p><button type="button" class="btn" data-start>Practice again</button>`);
        });
      });
    });
  });
  intro();
  return {el};
}});

reviewPanels.push({id: "mastery", order: 3, render(state) {
  const el = document.createElement("p");
  el.className = "muted small";
  const draw = () => { const m = state.submission.mastery; el.textContent = m ? `🏅 Mastery practice: best ${m.best}% after ${m.attempts} ${m.attempts === 1 ? "try" : "tries"} (last ${m.score}/${m.total}).` : "🏅 Mastery practice: not tried yet."; };
  draw();
  return {el, update: draw};
}});

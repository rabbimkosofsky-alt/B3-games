// Work types in the browser: the teacher's item editors (builder) and the student's / reviewer's item views (work page).
import {esc, $, $$, attempt, toast, kindIcon, ICONS, dialog} from "../ui.mjs";
import {builderSections} from "../views/builder.mjs";
import {workSections} from "../views/work.mjs";
import {wordList, words, joinWords, splitDibur, itemSegs, segsLabel, pasukGate} from "../texts.mjs";
import {answered, answerSummary} from "../marking.mjs";
import {wordsMarkup} from "../text-view.mjs";
import {TYPES, QUOTE_CATS, RASHI_CATS, AMDAT_COLS, QUESTION_COLORS, optionalCat, SPEAKER_ICONS, TROPE_LEVELS, addSpan, removeWord, range, catByWord,
  graphemes, suggestWordbox, wordboxTiles, suggestTrope, gradeItem, keywordList, questionTitle, TROPE_MARKS, DEFAULT_TROPE_MARKS, answerSig, gradeAll} from "./core.mjs";

// ---------- tagging session: one item at a time paints spans on a word container ----------
// style: box | highlight | circle. cats: [{id, label, color, badge?}]. get() -> {spans, stops?}; set(next) saves.
let session = null;
export function endSession() { session?.destroy(); session = null; for (const b of $$("[data-cat].on")) b.classList.remove("on"); }
export function startSession(opts) {
  endSession();
  session = new Session(opts);
  return session;
}
// Every question's marks on the shared text (registered by the page): they stay, lighter, while another question is
// open. markLayers: itemId -> {container(), style, cats, get() -> {spans, stops}}. Hidden: one question's, or all but the
// open one ("Only the question I'm on").
export const markLayers = new Map();
export const marksView = {hidden: new Set(), only: false};
export function repaintMarks() {
  if (session) { session.render(); return; }
  for (const c of new Set([...markLayers.values()].map(L => L.container()).filter(c => c?.isConnected))) paint(c, {style: "box", cats: []});
}
export function paint(container, {style, cats, spans = [], stops = [], key = null, keyStops = null, itemId = null}) {
  for (const el of container.querySelectorAll(".w,.sp")) {
    el.className = el.classList.contains("w") ? "w" : "sp";
    el.removeAttribute("data-badge"); el.style.removeProperty("--c");
  }
  const byId = id => container.querySelector(`.w[data-w="${CSS.escape(id)}"]`);
  if (!marksView.only) for (const [id, L] of markLayers) {
    if (id === itemId || marksView.hidden.has(id) || L.container() !== container) continue;
    const v = L.get() ?? {}; paintSpans(L.style, L.cats, v.spans ?? [], true);
    for (const w of v.stops ?? []) byId(w)?.classList.add("stop", "stop-under");
  }
  paintSpans(style, cats, spans, false);
  function paintSpans(style, cats, spans, under) {
  const color = Object.fromEntries(cats.map(c => [c.id, c]));
  const col = c => under ? `color-mix(in srgb, ${c} 40%, transparent)` : c;
  for (const s of spans) {
    const els = (s.words ?? []).map(byId).filter(Boolean);
    els.forEach((el, i) => {
      el.classList.add("tg", `tg-${style}`); el.classList.toggle("tg-under", under); // the open question's marks win el.style.setProperty("--c", col(color[s.cat]?.color ?? "#64748b"));
      if (i === 0) { el.classList.add("tg-s"); if (color[s.cat]?.badge) el.dataset.badge = color[s.cat].badge; if (s.speaker && SPEAKER_ICONS[s.speaker]) el.dataset.badge = SPEAKER_ICONS[s.speaker]; }
      if (i === els.length - 1) el.classList.add("tg-e");
      const sp = el.nextElementSibling;
      if (i < els.length - 1 && sp?.classList.contains("sp")) { sp.classList.add("tg", `tg-${style}`); sp.style.setProperty("--c", col(color[s.cat]?.color ?? "#64748b")); }
    });
  }
  }
  for (const id of stops) { const el = byId(id); el?.classList.remove("stop-under"); el?.classList.add("stop"); }
  if (key) {
    const k = catByWord(key), mine = catByWord(spans);
    for (const id of new Set([...k.keys(), ...mine.keys()])) byId(id)?.classList.add(k.get(id) === mine.get(id) ? "ok" : "bad");
  }
  if (keyStops) {
    const ks = new Set(keyStops);
    for (const id of stops) byId(id)?.classList.add(ks.has(id) ? "ok-stop" : "bad-stop");
    for (const id of ks) if (!stops.includes(id)) byId(id)?.classList.add("missing-stop");
  }
}
class Session {
  constructor({container, style, cats, get, set, editable = true, key = null, keyStops = null, label = "", segs = null, itemId = null}) {
    Object.assign(this, {container, style, cats, get, set, editable, key, keyStops, label, itemId, cat: cats[0]?.id ?? null, anchor: null, down: null, dragged: false});
    // segs: the item's pesukim (segment indexes). Words outside them cannot be marked.
    this.segs = segs?.length ? new Set(segs.map(Number)) : null;
    const inScope = id => !this.segs || this.segs.has(+String(id).split(":")[0]);
    this.order = [...container.querySelectorAll(".w")].map(el => el.dataset.w).filter(inScope);
    if (this.segs) { container.classList.add("focusing"); for (const el of container.querySelectorAll("[data-seg]")) el.classList.toggle("in-focus", this.segs.has(+el.dataset.seg)); }
    this.onDown = e => { const w = e.target.closest?.(".w"); if (!w || !this.editable || !container.contains(w) || !inScope(w.dataset.w)) return; this.down = w.dataset.w; };
    this.onUp = e => {
      const w = e.target.closest?.(".w"); if (!w || !this.down || !container.contains(w)) return;
      if (!inScope(w.dataset.w)) { this.down = null; return; }
      if (w.dataset.w !== this.down && !["erase", "stop", "pick"].includes(this.cat)) { this.complete(this.down, w.dataset.w); this.dragged = true; }
      this.down = null;
    };
    this.onClick = e => {
      const w = e.target.closest?.(".w"); if (!w || !this.editable || !container.contains(w)) return;
      e.preventDefault();
      if (!inScope(w.dataset.w)) return;
      if (this.dragged) { this.dragged = false; return; }
      const id = w.dataset.w, cur = this.get();
      if (this.cat === "erase") { this.set({...cur, spans: removeWord(cur.spans, id), stops: (cur.stops ?? []).filter(x => x !== id)}); this.render(); return; }
      if (this.cat === "stop") { const st = new Set(cur.stops ?? []); st.has(id) ? st.delete(id) : st.add(id); this.set({...cur, stops: this.order.filter(x => st.has(x))}); this.render(); return; }
      if (this.cat === "pick") { this.onPick?.(id, w.textContent); return; }
      if (!this.anchor) { this.anchor = id; this.render(); return; }
      this.complete(this.anchor, id);
    };
    container.addEventListener("pointerdown", this.onDown);
    container.addEventListener("pointerup", this.onUp);
    container.addEventListener("click", this.onClick);
    container.classList.add("tagging");
    window.FTTAnnotate?.select?.("pointer");
    this.render();
  }
  complete(a, b) {
    const ws = range(this.order, a, b);
    this.anchor = null;
    if (!ws.length) return this.render();
    const cur = this.get();
    this.set({...cur, spans: addSpan(cur.spans, {cat: this.cat, words: ws})});
    this.render();
  }
  setCat(cat) { this.cat = cat; this.anchor = null; this.render(); }
  render() {
    const cur = this.get();
    paint(this.container, {style: this.style, cats: this.cats, spans: cur.spans ?? [], stops: cur.stops ?? [], key: this.key, keyStops: this.keyStops, itemId: this.itemId});
    if (this.anchor) this.container.querySelector(`.w[data-w="${CSS.escape(this.anchor)}"]`)?.classList.add("tg-anchor");
  }
  destroy() {
    this.container.removeEventListener("pointerdown", this.onDown);
    this.container.removeEventListener("pointerup", this.onUp);
    this.container.removeEventListener("click", this.onClick);
    this.container.classList.remove("tagging", "focusing");
    for (const el of this.container.querySelectorAll(".in-focus")) el.classList.remove("in-focus");
    paint(this.container, {style: this.style, cats: this.cats});
  }
}

const EYE = `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>`;
const EYE_OFF = `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 3l18 18"/><path d="M10.6 5.1A10.4 10.4 0 0 1 12 5c6.5 0 10 7 10 7a17.6 17.6 0 0 1-3.2 4.1M6.1 6.1C3.4 7.9 2 12 2 12s3.5 7 10 7a9.8 9.8 0 0 0 5.9-2.1"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>`;
// The bar ("Marks on the text: Show all / Only the question I'm on") and an eye on each question that marks the text.
function marksControls(root) {
  root.querySelector(".marks-bar")?.remove();
  for (const b of root.querySelectorAll("[data-eye]")) b.remove();
  if (markLayers.size < 2) return;
  const bar = document.createElement("div");
  bar.className = "marks-bar"; bar.setAttribute("role", "group"); bar.setAttribute("aria-label", "Marks on the text");
  bar.innerHTML = `<span class="muted small">Marks on the text:</span><button type="button" class="chip" data-marks="all" aria-pressed="${!marksView.only}">Show all</button><button type="button" class="chip" data-marks="only" aria-pressed="${marksView.only}">Only the question I'm on</button>`;
  const h2 = root.querySelector(":scope > h2"); h2 ? h2.after(bar) : root.prepend(bar);
  for (const id of markLayers.keys()) {
    const head = root.querySelector(`[data-item="${CSS.escape(id)}"] > header`); if (!head) continue;
    const off = marksView.hidden.has(id) || marksView.only, b = document.createElement("button");
    b.type = "button"; b.className = "btn ghost small eye" + (off ? " off" : ""); b.dataset.eye = id; b.innerHTML = off ? EYE_OFF : EYE;
    b.title = off ? "Show this question's marks on the text" : "Hide this question's marks on the text"; b.setAttribute("aria-label", b.title); b.setAttribute("aria-pressed", String(!off));
    const del = head.querySelector("[data-del]"); del ? del.before(b) : head.append(b);
  }
  if (!root._marksWired) {
    root._marksWired = true;
    root.addEventListener("click", e => {
      const m = e.target.closest("[data-marks]"), eye = e.target.closest("[data-eye]");
      if (!m && !eye) return;
      e.stopPropagation();
      if (m) marksView.only = m.dataset.marks === "only";
      if (eye) { const id = eye.dataset.eye; if (marksView.only) { marksView.only = false; marksView.hidden = new Set([...markLayers.keys()].filter(x => x !== id)); }
        else marksView.hidden.has(id) ? marksView.hidden.delete(id) : marksView.hidden.add(id); }
      marksControls(root); repaintMarks();
    }, true);
  }
}
const chips = (cats, extra = []) => `<div class="chips" role="group">${[...cats, ...extra].map(c => `<button type="button" class="cat-chip" data-cat="${esc(c.id)}" style="--c:${esc(c.color ?? "#475569")}">${c.badge ? `<b>${esc(c.badge)}</b> ` : ""}${esc(c.label)}</button>`).join("")}</div>`;
const ERASE = {id: "erase", label: "Erase", color: "#475569"};
const hint = `<p class="muted small">Tap the first word, then the last word (or drag across them).</p>`;
const questionCats = item => (item.config?.questions ?? []).map((q, i) => ({id: q.id, label: q.prompt ? `${i + 1}. ${q.prompt}` : `Question ${i + 1}`, color: QUESTION_COLORS[i % QUESTION_COLORS.length], badge: String(i + 1)}));
const textPage = state => state.content?.page ?? null;
// Amdat columns on the text: each in its own color, with its Hebrew name on the first word.
const AMDAT_COLORS = {omer: "#7c3aed", mikre: "#0e7490", din: "#b45309", taam: "#15803d"};
const AMDAT_CATS = AMDAT_COLS.map(c => ({id: c.id, label: c.he, color: AMDAT_COLORS[c.id], badge: c.he}));
function rashiItems(state) {
  const t = state.content?.text; if (!t) return [];
  return (t.commentaries.find(c => c.name === "Rashi")?.items ?? []).map((c, i) => ({...c, i})).filter(c => c.segment >= state.content.from && c.segment <= state.content.to);
}
function rashiBlock(state, item) {
  const c = rashiItems(state).find(x => x.i === +item.config?.comment) ?? rashiItems(state)[0];
  if (!c) return `<p class="muted">This passage has no Rashi.</p>`;
  return `<div class="rashi-work text-like" dir="rtl" lang="he">${words(c.he).map((w, i) => `<span class="w" data-w="r:${i}">${esc(w)}</span>`).join('<span class="sp"> </span>')}</div>`;
}

// ---------- student / reviewer views ----------
const VIEW = {
  typed(item, ctx) {
    return {html: `<textarea rows="3" maxlength="4000" data-typed ${ctx.editable ? "" : "disabled"} aria-label="Your answer">${esc(ctx.answer.text ?? "")}</textarea>
      ${ctx.reviewing && item.key?.answer ? `<p class="key">Teacher's answer: ${esc(item.key.answer)}</p>` : ""}`,
      mount(el) { el.querySelector("[data-typed]")?.addEventListener("input", e => ctx.save({...ctx.answer, text: e.target.value})); }};
  },
  select(item, ctx) { return spanView(item, ctx, {style: "box", cats: questionCats(item), list: true}); },
  rashi(item, ctx) { return spanView(item, ctx, {style: "box", cats: RASHI_CATS, inline: rashiBlock(ctx.state, item)}); },
  trope(item, ctx) {
    return spanView(item, ctx, {style: "trope", cats: [{id: "group", label: "Connect words", color: "#0f766e"}], stops: true,
      get: a => ({spans: a.groups ?? [], stops: a.stops ?? []}), put: v => ({groups: v.spans, stops: v.stops}),
      key: k => ({spans: k?.groups ?? [], stops: k?.stops ?? []})});
  },
  quote(item, ctx) {
    const cats = QUOTE_CATS.map(c => ({...c, badge: item.config?.icons ? (c.id === "quote" ? "🗣️" : "📜") : null}));
    if (item.config?.mode !== "boxes") return spanView(item, ctx, {style: "highlight", cats});
    // Boxes mode: for each pasuk, tap a word, then tap the Quote or Narration box.
    const t = ctx.state.content?.text, from = ctx.state.content?.from ?? 0, to = ctx.state.content?.to ?? 0;
    let picked = null;
    const html = () => {
      const mine = catByWord(ctx.answer.spans);
      const segs = [];
      for (let s = from; s <= to && t; s++) {
        if (itemSegs(item) && !itemSegs(item).includes(s)) continue;
        const ws = words(t.segments[s].he).map((w, i) => ({id: `${s}:${i}`, w}));
        const chip = x => `<button type="button" class="wchip${picked === x.id ? " on" : ""}" data-pick="${x.id}">${esc(x.w)}</button>`;
        segs.push(`<div class="qboxes" dir="rtl" lang="he"><div class="pool">${ws.filter(x => !mine.get(x.id)).map(chip).join(" ") || "<small>✓</small>"}</div>
          ${QUOTE_CATS.map(c => `<div class="qbox" data-box="${c.id}" style="--c:${c.color}"><small dir="ltr">${c.id === "quote" && item.config?.icons ? "🗣️ " : c.id === "narration" && item.config?.icons ? "📜 " : ""}${c.label}</small>${ws.filter(x => mine.get(x.id) === c.id).map(chip).join(" ")}</div>`).join("")}</div>`);
      }
      return segs.join("");
    };
    return {html: `<div class="qwrap">${html()}</div>`, mount(el) {
      const wrap = el.querySelector(".qwrap");
      wrap.onclick = e => {
        if (!ctx.editable) return;
        const p = e.target.closest("[data-pick]"), box = e.target.closest("[data-box]");
        if (p && !(box && picked && picked !== p.dataset.pick)) { picked = picked === p.dataset.pick ? null : p.dataset.pick; if (p.closest("[data-box]") && picked) { ctx.save({...ctx.answer, spans: removeWord(ctx.answer.spans, picked)}); picked = null; } wrap.innerHTML = html(); return; }
        if (box && picked) { ctx.save({...ctx.answer, spans: addSpan(ctx.answer.spans, {cat: box.dataset.box, words: [picked]})}); picked = null; wrap.innerHTML = html(); }
      };
    }};
  },
  amdat(item, ctx) {
    const rows = item.config?.rows ?? [];
    const cells = ctx.answer.cells ?? [];
    let target = null;
    return {html: `<div class="table-wrap"><table class="amdat" dir="rtl" lang="he"><caption>${esc(item.config?.header ?? "")}</caption>
      <thead><tr><th></th>${AMDAT_COLS.map(c => `<th>${c.he}<small dir="ltr">${c.en}</small></th>`).join("")}</tr></thead>
      <tbody>${rows.map((r, ri) => `<tr><th>${esc(r.label ?? "")}</th>${AMDAT_COLS.map((c, ci) => `<td><textarea rows="2" data-cell="${ri}:${ci}" dir="auto" ${ctx.editable ? "" : "disabled"} aria-label="${esc(r.label ?? `Row ${ri + 1}`)} ${c.en}">${esc(cells[ri]?.[ci] ?? "")}</textarea>
        ${ctx.editable && textPage(ctx.state) ? `<button type="button" class="btn ghost small" data-from-text="${ri}:${ci}" title="Choose the words from the text">⇠ from text</button>` : ""}
        ${ctx.reviewing && item.key?.cells?.[ri]?.[ci]?.text ? `<p class="key">${esc(item.key.cells[ri][ci].text)}</p>` : ""}</td>`).join("")}</tr>`).join("")}</tbody></table></div>
      <p class="muted small" data-pick-hint hidden>Tap the first and last word in the Mishna for this box.</p>`,
    mount(el) {
      const put = (ri, ci, v) => { const next = (ctx.answer.cells ?? []).map(r => [...(r ?? [])]); while (next.length <= ri) next.push([]); next[ri][ci] = v; ctx.save({...ctx.answer, cells: next}); };
      el.addEventListener("input", e => { const c = e.target.closest("[data-cell]"); if (c) { const [ri, ci] = c.dataset.cell.split(":").map(Number); put(ri, ci, c.value); } });
      el.addEventListener("click", e => {
        const b = e.target.closest("[data-from-text]"); if (!b) return;
        target = b.dataset.fromText.split(":").map(Number);
        el.querySelector("[data-pick-hint]").hidden = false;
        let tmp = {spans: []};
        const s = startSession({container: textPage(ctx.state), style: "highlight", cats: [{id: "take", label: "Take words", color: "#fde047"}], get: () => tmp, set: v => {
          tmp = v; const ws = v.spans.at(-1)?.words ?? [];
          const txt = joinWords(ws.map(id => textPage(ctx.state).querySelector(`.w[data-w="${CSS.escape(id)}"]`)?.textContent ?? ""));
          const ta = el.querySelector(`[data-cell="${target.join(":")}"]`); ta.value = (ta.value ? ta.value + " " : "") + txt; put(target[0], target[1], ta.value);
          el.querySelector("[data-pick-hint]").hidden = true; setTimeout(endSession, 400);
        }});
        s.setCat("take");
        textPage(ctx.state)?.scrollIntoView({behavior: "smooth", block: "start"});
      });
    }};
  },
  wordbox(item, ctx) {
    const boxes = item.config?.words ?? [];
    const ans = ctx.answer.boxes ?? {};
    const active = {};
    // Each wordbox is a small card in the list. Doing it opens it in the middle of the screen, bigger, with its word lit
    // up in the text (and the text scrolled to it). Done or Escape puts it back.
    let open = null;
    const partsOf = b => ans[b.word]?.parts ?? Array.from({length: b.count}, () => []);
    const progress = b => {
      const a = ans[b.word] ?? {}, p = partsOf(b);
      const filled = p.filter(x => x.length).length + (a.meanings ?? []).filter(m => String(m ?? "").trim()).length + (String(a.whole ?? "").trim() ? 1 : 0);
      return {filled, total: b.count * 2 + 1};
    };
    const cardHtml = b => {
      const {filled, total} = progress(b);
      return `<div class="wb-card" data-card="${esc(b.word)}"><span class="wb-card-word" dir="rtl" lang="he">${esc(b.text)}</span>
        <span class="wb-card-state">${filled ? `${filled} of ${total} filled in` : "Not started"}</span>
        <button type="button" class="btn small" data-open="${esc(b.word)}">${ctx.editable ? (filled ? "Go on with it" : "Do the wordbox") : "Open"}</button></div>`;
    };
    const popHtml = () => {
      const bi = boxes.findIndex(b => b.word === open); if (bi < 0) return "";
      return `<div class="wb-pop" role="dialog" aria-label="Wordbox for ${esc(boxes[bi].text)}">${boxHtml(boxes[bi], bi)}<div class="wb-pop-foot"><button type="button" class="btn primary" data-close>Done</button></div></div>`;
    };
    const boxHtml = (b, bi) => {
      const a = ans[b.word] ?? {}, parts = partsOf(b);
      const used = new Set(parts.flat().map(t => t.id ?? t));
      const tiles = wordboxTiles(b.text, b.extra ?? 3, bi + 7);
      const keyBox = ctx.reviewing ? item.key?.boxes?.find(k => k.word === b.word) : null;
      return `<div class="wordbox" data-box="${esc(b.word)}">
        <div class="wb-row wb-1" dir="rtl" lang="he">${esc(b.text)}</div>
        <div class="wb-row wb-2" dir="rtl" lang="he">${parts.map((p, pi) => `<button type="button" class="wb-slot${(active[b.word] ?? 0) === pi ? " on" : ""}" data-slot="${pi}" aria-label="Part ${pi + 1}">${p.map(t => `<span class="tile" data-back="${esc(t.id)}">${esc(t.t)}</span>`).join("") || "&nbsp;"}</button>`).join("")}</div>
        ${ctx.editable ? `<div class="wb-tiles" dir="rtl" lang="he">${tiles.filter(t => !used.has(t.id)).map(t => `<button type="button" class="tile" data-tile="${esc(t.id)}" data-t="${esc(t.t)}">${esc(t.t)}</button>`).join("")}</div>` : ""}
        <div class="wb-row wb-3" dir="rtl">${parts.map((_, pi) => `<input data-meaning="${pi}" dir="auto" value="${esc(a.meanings?.[pi] ?? "")}" placeholder="meaning" aria-label="Meaning of part ${pi + 1}" ${ctx.editable ? "" : "disabled"}>`).join("")}</div>
        <div class="wb-row wb-4"><input data-whole dir="auto" value="${esc(a.whole ?? "")}" placeholder="Meaning of the whole word" aria-label="Meaning of the whole word" ${ctx.editable ? "" : "disabled"}></div>
        ${keyBox ? `<p class="key" dir="rtl">${esc(keyBox.parts.join(" | "))} — ${esc(keyBox.meanings.join(" | "))} — ${esc(keyBox.whole)}</p>` : ""}
      </div>`;
    };
    const later = Array.from({length: Math.max(+item.config?.later || 0, boxes.length ? 0 : 1)}, () => `<div class="wb-card wb-card-later"><span class="wb-card-word" aria-hidden="true">?</span><span class="wb-card-state">Your teacher will choose this word.</span></div>`).join("");
    const html = () => boxes.map(cardHtml).join("") + later;
    return {html: `<p class="muted small">Open a wordbox: tap a box in the second row, then tap letters to put them in it. Tap a letter in a box to take it out.</p><div class="wordboxes">${html()}</div><div class="wb-layer"></div>`, mount(el) {
      const wrap = el.querySelector(".wordboxes"), layer = el.querySelector(".wb-layer");
      // The open wordbox goes on the page itself: the questions column is a layer of its own, under the text window.
      document.querySelectorAll("body > .wb-layer").forEach(old => { if (!old.childElementCount) old.remove(); });
      document.body.appendChild(layer);
      const textWord = word => document.querySelector(`#sheet .w[data-w="${CSS.escape(word)}"]`);
      const light = (word, on) => {
        const w = word && textWord(word); if (!w) return;
        w.classList.toggle("wb-focus", on);
        if (on) w.scrollIntoView({block: "center", inline: "nearest", behavior: "smooth"});
      };
      const drawPop = () => { layer.innerHTML = popHtml(); };
      const openBox = word => { if (open) light(open, false); open = word; drawPop(); light(word, true); layer.querySelector(".wb-slot, input")?.focus(); };
      const closeBox = () => {
        if (!open) return;
        const was = open; light(open, false); open = null; layer.innerHTML = ""; wrap.innerHTML = html();
        wrap.querySelector(`[data-open="${CSS.escape(was)}"]`)?.focus();
      };
      const write = (word, patch) => { ans[word] = {...(ans[word] ?? {}), ...patch}; ctx.save({...ctx.answer, boxes: {...ans}}); };
      wrap.addEventListener("click", e => { const b = e.target.closest("[data-open]"); if (b) openBox(b.dataset.open); });
      const onKey = e => { if (!el.isConnected) { document.removeEventListener("keydown", onKey); layer.remove(); return; } if (e.key === "Escape" && open) closeBox(); };
      // When the page moves on (another assignment, another page), the open wordbox goes with it.
      const gone = new MutationObserver(() => { if (!el.isConnected) { gone.disconnect(); if (open) light(open, false); layer.remove(); } });
      gone.observe(document.body, {childList: true, subtree: true});
      document.addEventListener("keydown", onKey);
      layer.addEventListener("click", e => {
        if (e.target.closest("[data-close]")) { closeBox(); return; }
        if (!ctx.editable) return;
        const box = e.target.closest("[data-box]"); if (!box) return;
        const word = box.dataset.box, b = boxes.find(x => x.word === word);
        const parts = partsOf(b).map(p => [...p]);
        const tile = e.target.closest("[data-tile]"), back = e.target.closest("[data-back]"), slot = e.target.closest("[data-slot]");
        if (back) { for (const p of parts) { const i = p.findIndex(t => t.id === back.dataset.back); if (i >= 0) p.splice(i, 1); } write(word, {parts}); }
        else if (tile) { parts[active[word] ?? 0].push({id: tile.dataset.tile, t: tile.dataset.t}); write(word, {parts}); }
        else if (slot) active[word] = +slot.dataset.slot;
        else return;
        drawPop();
      });
      layer.addEventListener("input", e => {
        const box = e.target.closest("[data-box]"); if (!box) return;
        const word = box.dataset.box, a = ans[word] ?? {};
        if (e.target.dataset.meaning != null) { const m = [...(a.meanings ?? [])]; m[+e.target.dataset.meaning] = e.target.value; write(word, {meanings: m}); }
        if (e.target.hasAttribute("data-whole")) write(word, {whole: e.target.value});
      });
    }};
  }
};

// Shared view for the word-marking types.
export function spanView(item, ctx, {style, cats, inline = null, list = false, stops = false, get = a => ({spans: a.spans ?? []}), put = v => ({spans: v.spans}), key = k => ({spans: k?.spans ?? [], stops: k?.stops})}) {
  const extra = [...(stops ? [{id: "stop", label: "🛑 Stop", color: "#dc2626"}] : []), ERASE];
  return {
    html: `${inline ?? ""}${ctx.editable ? `${chips(cats, extra)}${hint}` : `<button type="button" class="btn small" data-show>Show on the text</button>`}
      ${list ? "" : ""}`,
    mount(el) {
      const container = () => inline ? el.querySelector(".rashi-work") : textPage(ctx.state);
      const k = ctx.reviewing && item.key ? key(item.key) : null;
      const begin = cat => {
        const c = container(); if (!c) return toast("This work needs a Chumash, Mishnayos or Gemara text.", "error");
        const s = startSession({container: c, style, cats, editable: ctx.editable, itemId: item.id, segs: inline ? null : itemSegs(item), get: () => get(ctx.answer), set: v => ctx.save({...ctx.answer, ...put(v)}),
          key: k ? k.spans : null, keyStops: k && stops ? k.stops : null});
        if (cat) s.setCat(cat);
        for (const b of $$("[data-cat]", el)) b.classList.toggle("on", b.dataset.cat === cat);
        ctx.onActivate?.();
      };
      el.addEventListener("click", e => {
        const chip = e.target.closest("[data-cat]");
        if (chip) begin(chip.dataset.cat);
        if (e.target.closest("[data-show]")) begin(null);
      });
      if (!inline) markLayers.set(item.id, {container, style, cats, get: () => get(ctx.answer)});
      // Inline blocks (Rashi) always show their marks (with the comparison when reviewing). Marks on the shared text stay on it.
      if (inline) queueMicrotask(() => { const c = container(); if (c) paint(c, {style, cats, ...get(ctx.answer), key: k?.spans ?? null, keyStops: k && stops ? k.stops : null}); });
    }
  };
}

workSections.push({id: "items", order: 10, async render(state) {
  const items = state.assignment.items ?? [];
  if (!items.length) return null;
  const el = document.createElement("section");
  el.className = "items";
  const reviewing = state.mode === "teacher";
  const grade = state.submission.grade;
  // One pasuk at a time (the teacher's setting): questions set for later pesukim, and those pesukim, stay closed until
  // every question on the pasuk before them is answered. The teacher reviewing sees everything.
  const stepping = !!state.assignment.settings?.step_by_pasuk && !reviewing && items.some(itemSegs);
  marksView.only = false; marksView.hidden.clear(); // every question's marks show to start with
  el.addEventListener("click", e => { const b = e.target.closest("[data-all-answers]"); if (b) { const item = items.find(x => x.id === b.closest("[data-item]")?.dataset.item); if (item) allAnswers(state, item); } });
  el.innerHTML = `<h2>Questions and work</h2>${stepping ? `<p class="step-note" data-step-note></p>` : ""}${items.map((item, i) => {
    const g = reviewing ? gradeItem(item, state.answers[item.id] ?? {}) : grade?.items?.find(x => x.id === item.id);
    const showScore = g && (reviewing || state.submission.status === "returned_marked");
    return `<article class="item card" data-item="${esc(item.id)}"><header><span class="num">${i + 1}</span>${kindIcon(item.type)}
      <div class="grow"><strong>${esc(item.prompt || questionTitle(item))}</strong>${item.prompt || itemSegs(item) ? `<small>${esc([item.prompt ? questionTitle(item) : "", segsLabel(itemSegs(item), state.content?.text)].filter(Boolean).join(" · "))}</small>` : ""}</div>
      ${showScore ? `<span class="score" title="${g.review ? "Includes typed answers for the teacher to check" : "Automatic"}">${fmt(g.earned)} / ${fmt(g.possible)}${g.review ? " ✎" : ""}</span>` : ""}
      ${reviewing && state.w?.given ? `<button type="button" class="btn ghost small" data-all-answers title="Every student's answer to this question">All answers</button>` : ""}</header>
      <div class="item-body"></div><p class="locked-note" hidden></p></article>`;
  }).join("")}`;
  const views = [];
  for (const item of items) {
    const card = el.querySelector(`[data-item="${CSS.escape(item.id)}"]`);
    const ctx = {state, item, editable: state.editable, reviewing, get answer() { return state.answers[item.id] ?? {}; },
      save(v) { state.setAnswer(item.id, v); if (stepping) gate(); }, onActivate() { for (const c of $$(".item.active", el)) c.classList.remove("active"); card.classList.add("active"); }};
    const v = (VIEW[item.type] ?? extraViews[item.type])?.(item, ctx);
    if (!v) continue;
    card.querySelector(".item-body").innerHTML = v.html;
    views.push(() => v.mount?.(card.querySelector(".item-body")));
  }
  markLayers.clear();
  queueMicrotask(() => { views.forEach(f => f()); marksControls(el); repaintMarks(); });
  function gate() {
    if (!stepping) return;
    const g = pasukGate(items, state.answers, answered), t = state.content?.text, page = state.content?.page;
    const n = i => t?.segments?.[i]?.n ?? i + 1;
    for (const item of items) {
      const card = el.querySelector(`[data-item="${CSS.escape(item.id)}"]`), lock = g.locked(item);
      card.classList.toggle("locked", lock); card.querySelector(".item-body").inert = lock;
      const note = card.querySelector(".locked-note"); note.hidden = !lock;
      if (lock) note.textContent = `🔒 Opens after you finish pasuk ${n(g.current)}.`;
    }
    for (const p of page?.querySelectorAll("[data-seg]") ?? []) p.classList.toggle("locked-seg", +p.dataset.seg > g.openTo);
    const note = el.querySelector("[data-step-note]");
    if (note) note.textContent = g.current == null ? "All the pesukim are open." : `One pasuk at a time: you are on pasuk ${n(g.current)}. Answer its questions to open the next pasuk.`;
  }
  queueMicrotask(gate);
  return {el, destroy: endSession, update(st) {
    // Live: refresh scores and the active marks while the teacher watches.
    for (const item of items) {
      const s = el.querySelector(`[data-item="${CSS.escape(item.id)}"] .score`);
      if (s) { const g = gradeItem(item, st.submission.answers?.[item.id] ?? {}); s.textContent = `${fmt(g.earned)} / ${fmt(g.possible)}${g.review ? " ✎" : ""}`; }
    }
    Object.assign(state.answers, st.submission.answers ?? {});
    session?.render();
  }};
}});
export const extraViews = {};
export const extraEditors = {};
const fmt = n => Number.isInteger(n) ? String(n) : n.toFixed(1);

// ---------- builder: questions and work types ----------
const newId = () => crypto.randomUUID().slice(0, 8);
const DEFAULTS = {
  typed: () => ({config: {}, key: {answer: "", keywords: ""}}),
  select: () => ({config: {questions: [{id: "q" + newId(), prompt: ""}]}, key: {spans: []}}),
  quote: () => ({config: {mode: "highlight", icons: true}, key: {spans: []}}),
  amdat: state => ({config: {header: state.content?.text ? `${state.content.text.heTitle}` : "", rows: [{label: ""}, {label: ""}]}, key: {cells: [[{}, {}, {}, {}], [{}, {}, {}, {}]]}}),
  wordbox: () => ({config: {words: []}, key: {boxes: []}}),
  rashi: state => ({config: {comment: rashiItems(state)[0]?.i ?? 0}, key: {spans: []}}),
  trope: state => state?.mySettings?.trope_marks ? {config: {level: "mine", marks: [...state.mySettings.trope_marks]}, key: {groups: [], stops: []}} : {config: {level: 2}, key: {groups: [], stops: []}}
};
export const itemDefaults = DEFAULTS;

const EDIT = {
  typed(item) {
    return {html: `<label>Teacher's answer <input data-k="answer" value="${esc(item.key?.answer ?? "")}"></label>
      <label>Keywords that earn credit (comma separated) <input data-k="keywords" value="${esc(item.key?.keywords ?? "")}"></label>`};
  },
  select(item, st) {
    const qs = item.config.questions;
    const count = cat => (item.key.spans ?? []).filter(s => s.cat === cat).reduce((t, s) => t + s.words.length, 0);
    return {html: `<ol class="qlist">${qs.map((q, i) => { const n = count(q.id), o = count(optionalCat(q.id)), c = QUESTION_COLORS[i % QUESTION_COLORS.length];
      return `<li><span class="dot" style="--c:${c}">${i + 1}</span><input data-q="${esc(q.id)}" value="${esc(q.prompt)}" placeholder="Question ${i + 1}" aria-label="Question ${i + 1}">
        <button type="button" class="btn small cat-chip" data-cat="${esc(q.id)}" style="--c:${c}" title="The words that must be chosen">Mark answer${n ? ` (${n} words)` : ""}</button>
        <button type="button" class="btn small cat-chip opt-chip" data-cat="${esc(optionalCat(q.id))}" style="--c:${c}" title="Words a student may choose or leave out: they never make the answer wrong">Optional words${o ? ` (${o})` : ""}</button>
        <label class="pill easy" title="One or two words more or less is still right"><input type="checkbox" data-easy="${esc(q.id)}"${q.easy ? " checked" : ""}> Grade easy</label>
        <button type="button" class="btn ghost small" data-delq="${esc(q.id)}" aria-label="Remove question ${i + 1}">✕</button></li>`; }).join("")}</ol>
      <div class="row wrap"><button type="button" class="btn ghost small" data-addq>＋ Add question</button><button type="button" class="btn ghost small" data-cat="erase">Erase</button></div>
      <p class="muted small">The answer's words must all be chosen; optional words may be chosen or left out; any other word is wrong. <b>Grade easy</b>: up to 2 words missing or extra is still right.</p>${hint}`,
    keyView: {style: "box", cats: [...questionCats(item), ...questionCats(item).map(c => ({id: optionalCat(c.id), label: "Optional", color: c.color + "77", badge: "?"}))]}};
  },
  quote(item) {
    const quotes = (item.key.spans ?? []).map((s, i) => ({...s, i})).filter(s => s.cat === "quote");
    return {html: `<div class="row wrap"><label>Mode <select data-c="mode"><option value="highlight">Highlight the words</option><option value="boxes"${item.config.mode === "boxes" ? " selected" : ""}>Drag words into boxes</option></select></label>
      <label class="pill"><input type="checkbox" data-c="icons"${item.config.icons ? " checked" : ""}> Show person and scroll icons</label></div>
      ${chips(QUOTE_CATS, [ERASE])}${hint}
      ${quotes.length ? `<p class="small">Who is speaking:</p><ul class="speakers">${quotes.map(q => `<li><span dir="rtl" lang="he">${esc(q.words.length)} words</span>
        <select data-speaker="${q.i}">${["", ...Object.keys(SPEAKER_ICONS)].map(k => `<option value="${k}"${q.speaker === k ? " selected" : ""}>${k ? `${SPEAKER_ICONS[k]} ${k}` : "icon…"}</option>`).join("")}</select>
        <input data-who="${q.i}" value="${esc(q.who ?? "")}" placeholder="name (for mastery)" aria-label="Speaker name"></li>`).join("")}</ul>` : ""}`,
    keyView: {style: "highlight", cats: QUOTE_CATS}};
  },
  amdat(item, st) {
    const rows = item.config.rows, hasText = !!textPage(st);
    // The teacher can take each box's answer from the Mishna: tap its first and last word ("⇠ from the Mishna").
    return {html: `<label>Header <input data-c="header" dir="rtl" value="${esc(item.config.header ?? "")}" placeholder="מסכת שבת פרק א, משנה ה"></label>
      ${hasText ? `<p class="muted small">For each box, press <b>⇠ from the Mishna</b> and tap the first and last word of its part. The words show on the Mishna in that box's color.</p>` : ""}
      <div class="table-wrap"><table class="amdat edit" dir="rtl"><thead><tr><th>Row</th>${AMDAT_COLS.map(c => `<th style="--c:${AMDAT_COLORS[c.id]}" class="amdat-col">${c.he}<small dir="ltr">${c.en}</small></th>`).join("")}<th></th></tr></thead>
      <tbody>${rows.map((r, ri) => `<tr><td><input data-row="${ri}" value="${esc(r.label ?? "")}" placeholder="e.g. בית שמאי" dir="auto"></td>${AMDAT_COLS.map((c, ci) => { const k = item.key.cells?.[ri]?.[ci] ?? {};
        return `<td><input data-cell="${ri}:${ci}" value="${esc(k.text ?? "")}" placeholder="answer" dir="auto"><input data-kw="${ri}:${ci}" value="${esc(keywordList(k.keywords).join(", "))}" placeholder="keywords" dir="auto">
          ${hasText ? `<button type="button" class="btn ghost small amdat-pick${k.words?.length ? " has" : ""}" data-amdat-pick="${ri}:${ci}" style="--c:${AMDAT_COLORS[c.id]}" title="Tap the first and last word in the Mishna">⇠ from the Mishna${k.words?.length ? ` · ${k.words.length} words` : ""}</button>` : ""}</td>`; }).join("")}
        <td><button type="button" class="btn ghost small" data-delrow="${ri}" aria-label="Remove row">✕</button></td></tr>`).join("")}</tbody></table></div>
      <button type="button" class="btn ghost small" data-addrow>＋ Add row</button>`};
  },
  wordbox(item) {
    const boxes = item.key.boxes ?? [], older = boxes.length > 1 || +item.config.later > 0;
    // Each word is its own wordbox question. (Older questions with several words keep them together.)
    return {html: `${!older && !boxes.length ? `<div class="wb-later"><span class="wb-later-box" aria-hidden="true">?</span><span class="grow"><b>The word is chosen later.</b> Now or in class: tap “Choose the word”, then a word in the text. Until then the boys see “Your teacher will choose this word.”</span></div>` : ""}
      <div class="row wrap"><button type="button" class="btn small cat-chip" data-cat="pick" style="--c:#0f766e">${older ? "Choose words in the text" : boxes.length ? "Choose the words in the text" : "Choose the word in the text"}</button></div>
      <p class="muted small">${older ? "Tap words in the text to add or remove wordboxes." : "Tap a word: it becomes this wordbox question. Tap more words for more wordbox questions, one for each word. Tap a chosen word again to take it off."} The parts and meanings are a suggestion; check and fix them.</p>
      ${boxes.map((b, bi) => { const cfg = item.config.words.find(w => w.word === b.word) ?? {};
        // The wordbox itself, filled in with the answer: the word, its parts (tap between two letters to split, ⊕ to join),
        // the meaning under each part, the meaning of the whole word.
        const parts = wbParts(b), cut = []; let n = 0; for (const p of parts) { n += p.length; cut.push(n); }
        return `<div class="wordbox wb-key" data-kbox="${bi}">
          <div class="wb-key-head">${b.suggested ? `<span class="chip warn">Suggested: check it</span>` : `<span class="muted small">The answer</span>`}<button type="button" class="btn ghost small" data-delbox="${bi}" aria-label="Remove this wordbox" title="Remove this wordbox">✕</button></div>
          <div class="wb-row wb-1" dir="rtl" lang="he">${esc(b.text)}</div>
          <div class="wb-row wb-2" dir="rtl" lang="he">${parts.map((p, pi) => `${pi ? `<button type="button" class="wb-join" data-wjoin="${bi}:${cut[pi - 1]}" title="Join these two parts" aria-label="Join parts ${pi} and ${pi + 1}">⊕</button>` : ""}<span class="wb-slot wb-kslot">${p.map((g, gi) => `${gi ? `<button type="button" class="wb-cut" data-wsplit="${bi}:${(cut[pi - 1] ?? 0) + gi}" title="Split here" aria-label="Split before ${esc(g)}"></button>` : ""}<span class="tile">${esc(g)}</span>`).join("")}</span>`).join("")}</div>
          <div class="wb-row wb-3" dir="rtl">${parts.map((_, pi) => `<input data-b="${bi}:meaning:${pi}" dir="auto" value="${esc(b.meanings[pi] ?? "")}" placeholder="meaning" aria-label="Meaning of part ${pi + 1}">`).join("")}</div>
          <div class="wb-row wb-4"><input data-b="${bi}:whole" dir="auto" value="${esc(b.whole ?? "")}" placeholder="Meaning of the whole word" aria-label="Meaning of the whole word"></div>
          <div class="wb-key-foot"><span class="muted small">Tap between two letters to split a part, ⊕ to join two parts.</span><label class="small">Extra letters <input type="number" min="0" max="8" data-b="${bi}:extra" value="${cfg.extra ?? 3}"></label></div></div>`; }).join("")}
      ${Array.from({length: +item.config.later || 0}, (_, i) => `<div class="wb-later"><span class="wb-later-box" aria-hidden="true">?</span><span class="grow">Wordbox ${(item.key.boxes ?? []).length + i + 1}: <b>the word is chosen later</b>. Open this assignment in class and tap a word in the text.</span><button type="button" class="btn ghost small" data-wb-later-del aria-label="Remove this space">✕</button></div>`).join("")}
      <button type="button" class="btn ghost small" data-wb-later>${older ? "＋ A wordbox whose word I choose later" : "＋ Another wordbox (choose its word now or in class)"}</button>`};
  },
  rashi(item, st) {
    const list = rashiItems(st);
    return {html: `<label>Which Rashi <select data-c="comment">${list.map(c => `<option value="${c.i}"${+item.config.comment === c.i ? " selected" : ""}>${esc(splitDibur(c.he).dibur || words(c.he).slice(0, 4).join(" "))}</option>`).join("")}</select></label>
      ${rashiBlock(st, item)}${chips(RASHI_CATS, [ERASE])}${hint}`, inline: true, keyView: {style: "box", cats: RASHI_CATS}};
  },
  trope(item) {
    const mine = item.config.level === "mine" ? TROPE_MARKS.filter(m => (item.config.marks ?? DEFAULT_TROPE_MARKS).includes(m.id)) : null;
    return {html: `<div class="row wrap"><label>Stops to mark <select data-c="level">${Object.entries(TROPE_LEVELS).map(([k, v]) => `<option value="${k}"${String(item.config.level) === k ? " selected" : ""}>${esc(v)}</option>`).join("")}</select></label>
      <button type="button" class="btn small" data-suggest-trope>Fill in from the trope marks</button><button type="button" class="btn ghost small" data-trope-settings title="Which trope you mark: for all your trope questions">My trope…</button></div>
      ${mine ? `<p class="muted small" dir="auto">Sof pasuk and: <span lang="he" dir="rtl">${esc(mine.map(m => m.he).join(" · ") || "nothing else")}</span></p>` : ""}
      ${chips([{id: "group", label: "Connect words", color: "#0f766e"}], [{id: "stop", label: "🛑 Stop", color: "#dc2626"}, ERASE])}
      <p class="muted small">${(item.key.stops ?? []).length} stops, ${(item.key.groups ?? []).length} groups in the key.</p>`,
    keyView: {style: "trope", cats: [{id: "group", label: "Group", color: "#0f766e"}], get: k => ({spans: k.groups ?? [], stops: k.stops ?? []}), put: v => ({groups: v.spans, stops: v.stops})}};
  }
};

// A wordbox answer's parts as letters (a letter with its nekudos is one). Parts that no longer add up to the word: one part.
function wbParts(b) {
  const g = graphemes(b.text), parts = (b.parts ?? []).map(p => graphemes(p));
  if (!parts.length || parts.reduce((s, p) => s + p.length, 0) !== g.length) return [g];
  let i = 0; return parts.map(p => { const out = g.slice(i, i + p.length); i += p.length; return out; });
}
// Split a part before letter `at` (or join the two parts that meet there). The meanings follow their parts.
function wbToggleCut(b, at) {
  const parts = wbParts(b), cuts = []; let n = 0; for (const p of parts.slice(0, -1)) { n += p.length; cuts.push(n); }
  const meanings = parts.map((_, i) => b.meanings?.[i] ?? ""), j = cuts.indexOf(at);
  if (j >= 0) { cuts.splice(j, 1); meanings.splice(j, 2, [meanings[j], meanings[j + 1]].filter(Boolean).join(" ")); }
  else { const k = cuts.filter(c => c < at).length; cuts.push(at); cuts.sort((x, y) => x - y); meanings.splice(k + 1, 0, ""); }
  const g = parts.flat(), edges = [0, ...cuts, g.length];
  b.parts = edges.slice(1).map((e, i) => g.slice(edges[i], e).join("")); b.meanings = meanings; b.suggested = false;
}

// "All answers": every student's answer to one question, the same answers together, each name opening his work.
async function allAnswers(state, item) {
  const d = await state.data.givenDetail(state.viewer, state.w.given.id);
  const c = state.content, t = c?.text;
  const map = t ? new Map(wordList(t, c.from, c.to).map(w => [w.id, String(w.text ?? w.he ?? "").replace(/[\u0591-\u05BD\u05AF\u05C0\u05C3]/g, "")])) : new Map();
  const wordText = id => map.get(id) ?? "";
  const items = d.assignment.items ?? [], fresh = items.find(x => x.id === item.id) ?? item;
  const groups = new Map();
  for (const {student, submission: s} of d.rows) {
    if (!s || s.status === "assigned") continue;
    const a = (s.answers ?? {})[item.id], has = answered(fresh, a), sig = has ? answerSig(fresh, a) : "";
    const g = gradeAll(items, s.answers ?? {}, s.overrides ?? {}).items.find(x => x.id === item.id);
    if (!groups.has(sig)) groups.set(sig, {has, sum: answerSummary(fresh, a, wordText), g, people: []});
    groups.get(sig).people.push({student, s});
  }
  const list = [...groups.values()].sort((x, y) => (y.has - x.has) || (y.people.length - x.people.length));
  const pts = n => Number.isInteger(n) ? String(n) : n.toFixed(1);
  await dialog({title: `All answers: ${item.prompt || questionTitle(item)}`, ok: "Close", cancel: "Close",
    body: `<div class="all-answers">${list.length ? list.map(grp => `<div class="aa-row${grp.people.some(p => p.s.id === state.w.submission.id) ? " me" : ""}">
      <div class="aa-who">${grp.people.map(p => `<a href="#/work/${esc(p.s.id)}">${esc(p.student.display_name)}</a>`).join(", ")}${grp.people.length > 1 && grp.has ? ` <span class="chip same-chip">${grp.people.length} the same</span>` : ""}</div>
      <div class="aa-ans" dir="auto">${grp.sum ? esc(grp.sum) : grp.has ? `<span class="muted">Open his work to see it</span>` : `<span class="muted">No answer</span>`}</div>
      <div class="aa-pts">${grp.has ? `${pts(grp.g.earned)} / ${pts(grp.g.possible)}${grp.g.review && !grp.g.overridden ? ` <span class="chip warn">to check</span>` : ""}` : ""}</div></div>`).join("") : `<p class="empty">No student has started yet.</p>`}</div>
      <p class="muted small"><a href="#/mark/${esc(state.w.given.id)}">Mark by question</a>: one mark for each answer, for everyone who gave it.</p>`,
    onOpen(form) { const cx = form.querySelector("[data-cancel]"); if (cx) cx.hidden = true; form.addEventListener("click", e => { if (e.target.closest("a[href]")) form.closest("dialog")?.close(); }); }});
}

builderSections.push({id: "items", order: 10, async render(state) {
  const el = document.createElement("section");
  el.className = "items-editor";
  const a = () => state.assignment;
  const redraw = () => { endSession(); draw(); };
  // Finished questions fold to one line (tap to open and edit), so the next one is easy to reach.
  const folded = new Set((a().items ?? []).map(i => i.id));
  const summary = item => {
    if (item.type === "wordbox" && !item.prompt?.trim()) { const b = item.key?.boxes?.[0]; return b ? (b.whole ? `means “${esc(b.whole)}”` : `<span class="muted">${(item.key.boxes.length > 1 ? item.key.boxes.length + " words" : "The parts are set")}</span>`) : `<span class="muted">Tap a word in the text, now or in class</span>`; }
    const t = item.prompt?.trim() || (item.type === "select" ? item.config?.questions?.map(q => q.prompt).filter(Boolean).join(" · ") : "") || "";
    return t ? esc(t.length > 90 ? t.slice(0, 90) + "…" : t) : `<span class="muted">No question written yet</span>`;
  };
  marksView.only = false; marksView.hidden.clear();
  let picking = null; // {type, segs: Set, each} while the teacher chooses the pesukim for a new question
  // Questions added together (one for each pasuk) are a group that folds to one line.
  const groupKey = it => it.group ?? (itemSegs(it) ? "kind:" + it.type : null);
  const foldedGroups = new Set();
  const groupRuns = items => { const runs = []; for (let i = 0; i < items.length; i++) { const k = groupKey(items[i]), last = runs[runs.length - 1];
    if (k && last && last.key === k && last.end === i - 1) last.end = i; else runs.push({key: k, start: i, end: i}); } return runs; };
  for (const r of groupRuns(a().items ?? [])) if (r.end > r.start) foldedGroups.add(r.key);
  function draw() {
    const items = a().items ?? [], hasText = a().source?.kind === "text", c = state.content, t = c?.text;
    const count = state.root?.querySelector?.("#q-count");
    if (count) count.textContent = items.length ? `${items.length} question${items.length === 1 ? "" : "s"}` : "";
    const runs = groupRuns(items), runOf = i => runs.find(r => i >= r.start && i <= r.end);
    const groupHead = r => { const its = items.slice(r.start, r.end + 1), open = !foldedGroups.has(r.key), all = its.flatMap(it => itemSegs(it) ?? []);
      return `<div class="q-group-head${open ? " open" : ""}" data-group="${esc(r.key)}"><button type="button" class="fold" data-group-fold aria-expanded="${open}" aria-label="${open ? "Fold" : "Open"} these ${its.length} questions">${open ? "▾" : "▸"}</button>
        <span class="num">${r.start + 1}–${r.end + 1}</span>${kindIcon(its[0].type)}<span class="grow" data-group-fold><strong>${esc(TYPES[its[0].type]?.label ?? its[0].type)}</strong>
        <small class="seg-label">${its.length} questions${all.length ? " · " + esc(segsLabel([...new Set(all)], t)) : ""}</small></span>
        ${open ? "" : `<button type="button" class="btn ghost small" data-group-fold>Open</button>`}</div>`; };
    el.innerHTML = `
      ${items.map((item, i) => { const r = runOf(i), grouped = r.end > r.start, head = grouped && i === r.start ? groupHead(r) : "";
        if (grouped && foldedGroups.has(r.key) && state.editable) return head;
        const f = state.editable && folded.has(item.id); return head + `<article class="item card${f ? " folded" : ""}${grouped ? " in-group" : ""}" data-item="${esc(item.id)}"><header>
        <button type="button" class="fold" data-fold aria-expanded="${!f}" aria-label="${f ? "Open" : "Fold"} question ${i + 1}">${f ? "▸" : "▾"}</button>
        <span class="num">${i + 1}</span>${kindIcon(item.type)}
        <span class="grow" data-fold-title><strong>${esc(questionTitle(item))}</strong>${itemSegs(item) ? `<small class="seg-label">${esc(segsLabel(itemSegs(item), t))}</small>` : ""}${f ? `<small class="fold-sum">${summary(item)}</small>` : ""}</span>
        ${f ? `<button type="button" class="btn ghost small" data-fold>Edit</button>` : `<button type="button" class="btn ghost small" data-move="-1" aria-label="Move up" ${i ? "" : "disabled"}>↑</button><button type="button" class="btn ghost small" data-move="1" aria-label="Move down" ${i < items.length - 1 ? "" : "disabled"}>↓</button>`}
        <button type="button" class="btn ghost small" data-del aria-label="Delete" title="Delete">${ICONS.trash}</button></header>
        ${f ? "" : state.editable ? `<label>Instruction or question <textarea rows="2" data-prompt>${esc(item.prompt ?? "")}</textarea></label>${hasText && t && item.type !== "wordbox" ? segPicker(item, t, c) : ""}<div class="item-edit"></div>
          <div class="row end"><button type="button" class="btn small" data-fold>✓ Done with this question</button></div>` : `<p>${esc(item.prompt ?? "")}</p>`}</article>`; }).join("")}
      ${state.editable ? addGrid(hasText, t, c) : ""}`;
    if (!state.editable) return;
    markLayers.clear();
    for (const item of items) {
      const kv = (EDIT[item.type] ?? extraEditors[item.type])?.(item, state);
      if (kv?.keyView && !kv.inline) { const k = kv.keyView, g = k.get ?? (x => ({spans: x?.spans ?? []}));
        markLayers.set(item.id, {container: () => textPage(state), style: k.style, cats: k.cats, get: () => g(item.key ?? {})}); }
    }
    queueMicrotask(() => { marksControls(el); repaintMarks(); });
    for (const item of items) {
      const card = el.querySelector(`[data-item="${CSS.escape(item.id)}"]`);
      if (!card || folded.has(item.id)) continue;
      const ed = (EDIT[item.type] ?? extraEditors[item.type])?.(item, state);
      if (!ed) continue;
      card.querySelector(".item-edit").innerHTML = ed.html;
      card._ed = ed;
      ed.mount?.(card.querySelector(".item-edit"), {item, save, redraw, state});
    }
  }
  // The kinds that fit the material: for Chumash the Chumash questions, without a text the ones that need none.
  // The main ones show; the rest are under More.
  const fits = (k, kind) => { const ty = {...TYPES, ...extraTypes}[k]; if (!ty) return false; if (ty.needsText && !kind) return false;
    if (k === "amdat") return kind === "mishna"; if (k === "flowchart") return kind === "gemara"; if (k === "trope" || k === "rashi") return kind === "chumash"; return true; };
  const MAIN = {chumash: ["select", "quote", "trope", "wordbox", "teichen", "rashi", "typed", "choice"], mishna: ["amdat", "select", "quote", "wordbox", "teichen", "typed", "choice", "mark"],
    gemara: ["flowchart", "select", "quote", "typed", "choice", "mark", "match_translations", "task"], none: ["typed", "choice", "sequence", "categorizer"]};
  const SHORT = {select: "Select the words", quote: "Quote and narration", trope: "Trope", wordbox: "Wordbox", teichen: "Teichen", rashi: "Rashi", typed: "Typed answer",
    choice: "Multiple choice", mark: "Mark words", match_translations: "Match translations", match_pictures: "Match pictures", sequence: "Put in order", categorizer: "Sort",
    timeline: "Timeline", family_tree: "Family tree", task: "Task", amdat: "Amdat", flowchart: "Flowchart"};
  // Kinds that are set for pesukim when they are added (the teacher picks which, one question for each if he likes).
  const BY_PASUK = ["quote", "trope", "mark", "select"];
  const tile = k => `<button type="button" class="qt${picking?.type === k ? " on" : ""}" data-add="${esc(k)}" title="${esc({...TYPES, ...extraTypes}[k]?.hint ?? "")}">${kindIcon(k)}<span>${esc(SHORT[k] ?? {...TYPES, ...extraTypes}[k]?.label ?? k)}</span></button>`;
  function addGrid(hasText, t, c) {
    const kind = hasText ? t?.kind ?? "chumash" : null;
    const all = Object.keys({...TYPES, ...extraTypes}).filter(k => fits(k, kind));
    const main = (MAIN[kind ?? "none"] ?? MAIN.none).filter(k => all.includes(k)), more = all.filter(k => !main.includes(k));
    return `<div class="add-item card"><h3>Add a question</h3><div class="qt-grid">${main.map(tile).join("")}</div>
      ${more.length ? `<details class="more-types"${picking && more.includes(picking.type) ? " open" : ""}><summary>More types</summary><div class="qt-grid">${more.map(tile).join("")}</div></details>` : ""}
      ${picking && t ? pesukimChooser(t, c) : ""}
      ${hasText || a().source ? "" : `<p class="muted small">Choose a Chumash text as the material for the questions on the words of the text.</p>`}</div>`;
  }
  // "Which pesukim?" for a new question that is set by pesukim.
  function pesukimChooser(t, c) {
    const have = new Set((a().items ?? []).filter(it => it.type === picking.type).flatMap(it => itemSegs(it) ?? []));
    const segs = []; for (let i = c.from; i <= c.to; i++) segs.push(i);
    const n = picking.segs.size;
    return `<div class="pk-choose" role="group" aria-label="Which pesukim"><strong>${esc(SHORT[picking.type] ?? picking.type)}: which pesukim?</strong>
      <div class="pk-row">${segs.map(i => `<button type="button" class="pk${picking.segs.has(i) ? " on" : ""}${have.has(i) ? " has" : ""}" data-pick-seg="${i}" aria-pressed="${picking.segs.has(i)}" title="pasuk ${esc(t.segments[i].n)}${have.has(i) ? ` · already has ${esc(SHORT[picking.type] ?? "")}` : ""}">${esc(t.segments[i].n)}</button>`).join("")}</div>
      ${have.size ? `<small class="muted">Underlined: already has ${esc((SHORT[picking.type] ?? "").toLowerCase())}.</small>` : ""}
      <label class="pill"><input type="checkbox" data-pick-each${picking.each ? " checked" : ""}> One question for each pasuk</label>
      <div class="row end"><button type="button" class="btn ghost small" data-pick-cancel>Cancel</button>
        <button type="button" class="btn primary small" data-pick-add${n ? "" : " disabled"}>${n ? `Add for ${esc(segsLabel([...picking.segs], t))}` : "Choose the pesukim"}</button></div></div>`;
  }
  // In an open question: the pesukim it is for (all of them when none is chosen).
  function segPicker(item, t, c) {
    const mine = new Set(itemSegs(item) ?? []), segs = []; for (let i = c.from; i <= c.to; i++) segs.push(i);
    return `<div class="seg-picker"><span class="muted small">For pesukim</span>${segs.map(i => `<button type="button" class="pk small${mine.has(i) ? " on" : ""}" data-item-seg="${i}" aria-pressed="${mine.has(i)}" title="pasuk ${esc(t.segments[i].n)}">${esc(t.segments[i].n)}</button>`).join("")}<span class="muted small">${mine.size ? "" : "all"}</span></div>`;
  }
  state.mySettings ??= await state.ctx?.data?.teacherSettings?.(state.ctx.viewer).catch(() => ({})) ?? {};
  // "My trope": which trope marks are stops, for every trope question of this teacher (his account).
  async function tropeSettings(item) {
    const have = new Set(state.mySettings.trope_marks ?? DEFAULT_TROPE_MARKS);
    const fd = await dialog({title: "My trope", ok: "Save for my account", body: `<p class="muted">Which trope marks are stops in your trope questions? Sof pasuk always is. This is saved on your account and used for every trope question set to “My trope”.</p>
      <div class="trope-marks">${TROPE_MARKS.map(m => `<label class="pill"><input type="checkbox" name="m" value="${m.id}"${have.has(m.id) ? " checked" : ""}> <span lang="he" dir="rtl" class="he">${esc(m.he)}</span> <small class="muted">${esc(m.en)}</small></label>`).join("")}</div>`});
    if (!fd) return;
    const marks = fd.getAll("m");
    state.mySettings = await state.ctx.data.saveTeacherSettings(state.ctx.viewer, {trope_marks: marks});
    // The assignment may have been saved (and its questions copied) while the dialog was open: this question as it is now.
    const it = a().items.find(x => x.id === item.id) ?? item;
    it.config.level = "mine"; it.config.marks = [...marks]; save(); redraw();
    toast("Saved on your account. Tap “Fill in from the trope marks” to mark this question with it.");
  }
  // Wordbox questions made together are a group: their words are tapped in the text, one word for each question.
  const wbGroup = item => { const items = a().items ?? []; return item.group ? items.filter(q => q.type === "wordbox" && q.group === item.group) : [item]; };
  function wbQuestion(after) {
    after.group ??= "g" + newId();
    const items = a().items, last = items.lastIndexOf(wbGroup(after).at(-1));
    const q = {id: "i" + newId(), type: "wordbox", prompt: "", ...DEFAULTS.wordbox(state), group: after.group};
    items.splice(last + 1, 0, q); return q;
  }
  function wbSetWord(q, id, text) {
    if (!id) { q.key.boxes = []; q.config.words = []; delete q.segs; return; }
    const clean = text.replace(/[֑-֯׃]/g, ""), sug = suggestWordbox(text);
    q.key.boxes = [{word: id, text: clean, ...sug}]; q.config.words = [{word: id, text: clean, count: sug.parts.length, extra: 3}]; q.config.later = 0;
    q.segs = [+String(id).split(":")[0]]; // its pasuk (one pasuk at a time opens it with its pasuk)
  }
  function addItems(type, segsList) {
    for (const it of a().items ?? []) folded.add(it.id);
    // The groups already there fold up; the new one stays open.
    for (const r of groupRuns(a().items ?? [])) if (r.end > r.start) foldedGroups.add(r.key);
    const group = segsList.length > 1 ? "g" + newId() : null;
    const made = segsList.map(segs => ({id: "i" + newId(), type, prompt: "", ...(DEFAULTS[type] ?? extraDefaults[type])(state), ...(segs ? {segs} : {}), ...(group ? {group} : {})}));
    a().items = [...(a().items ?? []), ...made];
    if (made.length > 1) for (const it of made.slice(0, -1)) folded.add(it.id);
    save(); redraw(); el.querySelector(".item:last-of-type")?.scrollIntoView({block: "nearest"});
    if (type === "wordbox" && made.length === 1) el.querySelector(`[data-item="${CSS.escape(made[0].id)}"] [data-cat=pick]`)?.click();
  }
  const itemOf = node => a().items.find(i => i.id === node.closest("[data-item]")?.dataset.item);
  const save = () => { for (const it of a().items ?? []) for (const h of syncHooks) h(it, state); state.update({items: a().items}); };
  el.addEventListener("change", e => {
    if (e.target.matches("[data-pick-each]")) { if (picking) picking.each = e.target.checked; return; }
    const item = itemOf(e.target); if (!item) return;
    const c = e.target.dataset.c;
    if (c === "level" && e.target.value === "mine") item.config.marks = [...(state.mySettings?.trope_marks ?? DEFAULT_TROPE_MARKS)];
    if (c) { item.config[c] = e.target.type === "checkbox" ? e.target.checked : e.target.value; save(); if (c === "level") { redraw(); return; } if (c === "comment") { item.key.spans = []; redraw(); } return; }
    if (e.target.dataset.easy) { const q = item.config.questions.find(x => x.id === e.target.dataset.easy); if (q) { q.easy = e.target.checked; save(); } return; }
    if (e.target.dataset.speaker != null) { item.key.spans[+e.target.dataset.speaker].speaker = e.target.value; save(); }
  });
  el.addEventListener("input", e => {
    const item = itemOf(e.target); if (!item) return;
    const t = e.target;
    if (t.matches("[data-prompt]")) item.prompt = t.value;
    else if (t.dataset.k) item.key[t.dataset.k] = t.value;
    else if (t.dataset.q) item.config.questions.find(q => q.id === t.dataset.q).prompt = t.value;
    else if (t.dataset.who != null) item.key.spans[+t.dataset.who].who = t.value;
    else if (t.dataset.c === "header") item.config.header = t.value;
    else if (t.dataset.row != null) item.config.rows[+t.dataset.row].label = t.value;
    else if (t.dataset.cell || t.dataset.kw) {
      const [ri, ci] = (t.dataset.cell ?? t.dataset.kw).split(":").map(Number);
      item.key.cells[ri] ??= [{}, {}, {}, {}]; item.key.cells[ri][ci] = {...item.key.cells[ri][ci], [t.dataset.cell ? "text" : "keywords"]: t.value};
    } else if (t.dataset.b) {
      const [bi, field, pi] = t.dataset.b.split(":"), b = item.key.boxes[+bi];
      if (field === "meaning") { b.meanings = wbParts(b).map((_, i) => b.meanings?.[i] ?? ""); b.meanings[+pi] = t.value; b.suggested = false; }
      else if (field === "extra") { const w = item.config.words.find(x => x.word === b.word); if (w) w.extra = Math.max(0, Math.min(8, +t.value || 0)); }
      else if (field === "whole") b.whole = t.value;
      else { b[field] = t.value.split(",").map(x => x.trim()).filter(Boolean); b.suggested = false; if (field === "parts") { const w = item.config.words.find(x => x.word === b.word); if (w) w.count = b.parts.length; } }
    } else return;
    save();
  });
  el.addEventListener("click", e => {
    const gf = e.target.closest("[data-group-fold]");
    if (gf) { const key = gf.closest("[data-group]").dataset.group; foldedGroups.has(key) ? foldedGroups.delete(key) : foldedGroups.add(key);
      redraw(); el.querySelector(`[data-group="${CSS.escape(key)}"]`)?.scrollIntoView({block: "nearest"}); return; }
    const add = e.target.closest("[data-add]");
    if (add) {
      const type = add.dataset.add, c = state.content;
      if (BY_PASUK.includes(type) && c?.text && state.assignment.source?.kind === "text") {
        // Which pesukim: all of them to start, one question for each when the boys go one pasuk at a time.
        const segs = new Set(); for (let i = c.from; i <= c.to; i++) segs.add(i);
        picking = picking?.type === type ? null : {type, segs, each: !!a().settings?.step_by_pasuk};
        draw(); el.querySelector(".pk-choose")?.scrollIntoView({block: "nearest"}); return;
      }
      picking = null; addItems(type, [null]); return;
    }
    const ps = e.target.closest("[data-pick-seg]");
    if (ps && picking) { const i = +ps.dataset.pickSeg; picking.segs.has(i) ? picking.segs.delete(i) : picking.segs.add(i); draw(); return; }
    if (e.target.closest("[data-pick-cancel]")) { picking = null; draw(); return; }
    if (e.target.closest("[data-pick-add]") && picking?.segs.size) {
      const segs = [...picking.segs].sort((x, y) => x - y), {type, each} = picking;
      picking = null; addItems(type, each ? segs.map(i => [i]) : [segs]); return;
    }
    const item = itemOf(e.target); if (!item) return;
    const card = e.target.closest("[data-item]");
    const isg = e.target.closest("[data-item-seg]");
    if (isg) { const i = +isg.dataset.itemSeg, mine = new Set(itemSegs(item) ?? []); mine.has(i) ? mine.delete(i) : mine.add(i);
      if (mine.size) item.segs = [...mine].sort((x, y) => x - y); else delete item.segs; save(); redraw(); return; }
    const items = a().items, i = items.indexOf(item);
    if (e.target.closest("[data-fold]") || (card.classList.contains("folded") && e.target.closest("[data-fold-title]"))) {
      if (folded.has(item.id)) { folded.delete(item.id); } else folded.add(item.id);
      redraw(); el.querySelector(`[data-item="${CSS.escape(item.id)}"]`)?.scrollIntoView({block: "nearest"}); return;
    }
    if (e.target.closest("[data-del]")) { if (!confirm("Delete this question?")) return; a().items = items.filter(x => x !== item); save(); redraw(); return; }
    const mv = e.target.closest("[data-move]");
    if (mv) { const j = i + +mv.dataset.move; [items[i], items[j]] = [items[j], items[i]]; save(); redraw(); return; }
    if (e.target.closest("[data-addq]")) { item.config.questions.push({id: "q" + newId(), prompt: ""}); save(); redraw(); return; }
    const dq = e.target.closest("[data-delq]");
    if (dq) { item.config.questions = item.config.questions.filter(q => q.id !== dq.dataset.delq); item.key.spans = item.key.spans.filter(s => s.cat !== dq.dataset.delq && s.cat !== optionalCat(dq.dataset.delq)); save(); redraw(); return; }
    if (e.target.closest("[data-addrow]")) { item.config.rows.push({label: ""}); item.key.cells.push([{}, {}, {}, {}]); save(); redraw(); return; }
    const dr = e.target.closest("[data-delrow]");
    if (dr) { item.config.rows.splice(+dr.dataset.delrow, 1); item.key.cells.splice(+dr.dataset.delrow, 1); save(); redraw(); return; }
    const wc = e.target.closest("[data-wsplit], [data-wjoin]");
    if (wc) { const [bi, at] = (wc.dataset.wsplit ?? wc.dataset.wjoin).split(":").map(Number), b = item.key.boxes[bi];
      wbToggleCut(b, at); const w = item.config.words.find(x => x.word === b.word); if (w) w.count = b.parts.length;
      save(); redraw(); return; }
    if (e.target.closest("[data-wb-later]")) {
      if ((item.key.boxes ?? []).length > 1 || +item.config.later > 0) { item.config.later = (+item.config.later || 0) + 1; save(); redraw(); return; }
      wbQuestion(item); save(); redraw(); return;
    }
    if (e.target.closest("[data-wb-later-del]")) { item.config.later = Math.max(0, (+item.config.later || 0) - 1); save(); redraw(); return; }
    const db = e.target.closest("[data-delbox]");
    if (db) { const [b] = item.key.boxes.splice(+db.dataset.delbox, 1); item.config.words = item.config.words.filter(w => w.word !== b.word); save(); redraw(); return; }
    if (e.target.closest("[data-trope-settings]")) { tropeSettings(item); return; }
    if (e.target.closest("[data-suggest-trope]")) {
      const c = state.content; if (!c?.text) return;
      const segs = itemSegs(item), s = suggestTrope(wordList(c.text, c.from, c.to).filter(w => !segs || segs.includes(+String(w.id).split(":")[0])), item.config);
      item.key = {groups: s.groups, stops: s.stops}; save(); toast(`Filled in ${s.stops.length} stops from the trope marks. Adjust them if needed.`); redraw(); return;
    }
    const ap = e.target.closest("[data-amdat-pick]");
    if (ap) {
      // Amdat: the words of the Mishna for one box. Every box's words show in its column's color while choosing.
      const container = textPage(state); if (!container) return toast("Choose the Mishna as the material first.", "error");
      const [ri, ci] = ap.dataset.amdatPick.split(":").map(Number), col = AMDAT_COLS[ci].id;
      const all = () => ({spans: item.key.cells.flatMap(row => (row ?? []).map((cell, c) => cell?.words?.length ? {cat: AMDAT_COLS[c].id, words: cell.words} : null)).filter(Boolean)});
      const s = startSession({container, style: "box", cats: AMDAT_CATS, get: all, set: v => {
        const ws = v.spans.at(-1)?.words ?? [];
        if (!ws.length) return;
        const text = joinWords(ws.map(id => container.querySelector(`.w[data-w="${CSS.escape(id)}"]`)?.textContent ?? "")).replace(/[֑-ֽ֯׀׃]/g, "").trim();
        item.key.cells[ri] ??= [{}, {}, {}, {}];
        item.key.cells[ri][ci] = {...item.key.cells[ri][ci], words: ws, text};
        save(); setTimeout(() => { endSession(); redraw(); toast(`${AMDAT_COLS[ci].he}: ${text}`); }, 350);
      }});
      s.setCat(col);
      for (const b of $$("[data-amdat-pick]", card)) b.classList.toggle("on", b === ap);
      container.scrollIntoView({behavior: "smooth", block: "start"});
      return;
    }
    const chip = e.target.closest("[data-cat]");
    if (chip) {
      const ed = card._ed;
      if (chip.dataset.cat === "pick") {
        // Wordbox: tap words to add or remove a box.
        const s = startSession({container: textPage(state), style: "box", cats: [{id: "pick", color: "#0f766e"}], get: () => ({spans: item.config.words.map(w => ({cat: "pick", words: [w.word]}))}), set: () => {}});
        s.setCat("pick");
        const older = item.key.boxes.length > 1 || +item.config.later > 0;
        if (!older) {
          s.get = () => ({spans: wbGroup(item).flatMap(q => q.config.words.map(w => ({cat: "pick", words: [w.word]})))});
          s.onPick = (id, text) => {
            const group = wbGroup(item), has = group.find(q => q.key.boxes.some(b => b.word === id));
            if (has) wbSetWord(has, null);
            else wbSetWord((item.key.boxes.length ? group.find(q => !q.key.boxes.length) : item) ?? wbQuestion(item), id, text);
            save(); draw(); s.render(); el.querySelector(`[data-item="${CSS.escape(item.id)}"] [data-cat=pick]`)?.classList.add("on");
          };
          s.render(); chip.classList.add("on"); return;
        }
        s.onPick = (id, text) => {
          const k = item.key.boxes.findIndex(b => b.word === id);
          if (k >= 0) { item.key.boxes.splice(k, 1); item.config.words = item.config.words.filter(w => w.word !== id); }
          else { if (+item.config.later > 0) item.config.later--; const sug = suggestWordbox(text); item.key.boxes.push({word: id, text: text.replace(/[֑-֯׃]/g, ""), ...sug}); item.config.words.push({word: id, text: text.replace(/[֑-֯׃]/g, ""), count: sug.parts.length, extra: 3}); }
          save(); draw(); s.render(); el.querySelector(`[data-item="${CSS.escape(item.id)}"] [data-cat=pick]`)?.classList.add("on");
        };
        chip.classList.add("on");
        return;
      }
      const kv = ed?.keyView; if (!kv) return;
      const container = ed.inline ? card.querySelector(".rashi-work") : textPage(state);
      if (!container) return toast("Choose a text as the material first.", "error");
      const get = kv.get ?? (k => ({spans: k.spans ?? []})), put = kv.put ?? (v => ({spans: v.spans}));
      // "Select the words": the buttons count the answer's words and the optional words as they are marked.
      const counts = () => { if (item.type !== "select") return; const n = cat => (item.key.spans ?? []).filter(x => x.cat === cat).reduce((t, x) => t + x.words.length, 0);
        for (const b of $$("[data-cat]", card)) { const cat = b.dataset.cat; if (!cat || cat === "erase") continue;
          const opt = cat.endsWith(":opt"), k = n(cat); b.textContent = opt ? `Optional words${k ? ` (${k})` : ""}` : `Mark answer${k ? ` (${k} words)` : ""}`; } };
      const s = startSession({container, style: kv.style, cats: kv.cats, itemId: item.id, segs: ed.inline ? null : itemSegs(item), get: () => get(item.key), set: v => { item.key = {...item.key, ...put(v)}; save(); counts(); }});
      s.setCat(chip.dataset.cat);
      for (const b of $$("[data-cat]", card)) b.classList.toggle("on", b === chip);
    }
  });
  draw();
  // The material changed (for example a text was chosen): the word-marking kinds can now be added.
  return {el, destroy: endSession, refresh: redraw};
}});
export const extraTypes = {};
// Called before every save of the items (rebuild what students see from the answer key).
export const syncHooks = [];
export const extraDefaults = {};

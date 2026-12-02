// Reading-skill work types in the browser: mark words (circle / underline / highlight), teichen, task to check off.
import {esc, toast} from "../ui.mjs";
import {TYPES} from "./core.mjs";
import {extraTypes, extraDefaults, extraEditors, extraViews, spanView} from "./ui.mjs";
import {READING_TYPES, MARK_STYLES, MARK_COLORS, autoAnswer, defaultLines, FAMILIES} from "./reading.mjs";
import {words, joinWords, parseWordId, hebNum} from "../texts.mjs";

Object.assign(extraTypes, READING_TYPES);
Object.assign(TYPES, READING_TYPES);
Object.assign(extraDefaults, {
  mark: () => ({config: {style: "circle", color: "#dc2626"}, key: {spans: []}}),
  teichen: state => ({config: {lines: state?.content?.text ? defaultLines(state.content.text, state.content.from, state.content.to).map(l => ({...l, given: ""})) : []}, key: {answers: {}}}),
  task: () => ({config: {}, key: {}})
});

function bind(el, onInput, onAction) {
  el.addEventListener("input", e => { const f = e.target.dataset.f; if (f) { e.stopPropagation(); onInput(f, e.target.value, e.target); } });
  el.addEventListener("change", e => { const f = e.target.dataset.f; if (f && e.target.tagName === "SELECT") { e.stopPropagation(); onInput(f, e.target.value, e.target); } });
  el.addEventListener("click", e => { const b = e.target.closest("[data-a]"); if (b && el.contains(b)) onAction(b.dataset.a, b); });
}
const markCats = item => [{id: "mark", label: item.config?.label || MARK_STYLES[item.config?.style] || "Mark", color: item.config?.color ?? "#dc2626"}];
const suggestedChip = item => item.key?.suggested ? `<span class="chip warn" title="Made by the smart import; check it">Suggested: check it</span>` : "";

// ---------- Mark words ----------
extraEditors.mark = (item, state) => {
  const n = (item.key?.spans ?? []).reduce((t, s) => t + s.words.length, 0);
  return {html: `<div class="row wrap"><label>How <select data-f="style">${Object.entries(MARK_STYLES).map(([k, v]) => `<option value="${k}"${item.config.style === k ? " selected" : ""}>${esc(v)}</option>`).join("")}</select></label>
      <label>Color <select data-f="color">${Object.entries(MARK_COLORS).map(([k, v]) => `<option value="${v}"${item.config.color === v ? " selected" : ""}>${esc(k)}</option>`).join("")}${Object.values(MARK_COLORS).includes(item.config.color) ? "" : `<option value="${esc(item.config.color)}" selected>red</option>`}</select></label></div>
    <div class="row wrap"><button type="button" class="btn small cat-chip" data-cat="mark" style="--c:${esc(item.config.color)}">Mark the answer on the text</button>
      <button type="button" class="btn ghost small" data-cat="erase">Erase</button>
      <button type="button" class="btn ghost small" data-a="suggest" title="Word families (כ / ו / ם) or who is speaking, from the question">✨ Suggest the answer</button></div>
    <p class="small">${n ? `${n} word${n === 1 ? "" : "s"} in the answer.` : `<span class="muted">No answer marked yet.</span>`} ${suggestedChip(item)} ${item.key?.note ? `<span class="muted">${esc(item.key.note)}</span>` : ""}</p>
    <p class="muted small">Tap the first word, then the last word (or drag across them). Tap one word twice to mark just that word.</p>`,
    keyView: {style: item.config.style === "underline" ? "underline" : item.config.style, cats: markCats(item)},
    mount(el, {save, redraw}) {
      bind(el, (f, v) => { item.config[f] = v; save(); redraw(); }, a => {
        if (a !== "suggest") return;
        const c = state.content; if (!c?.text) return toast("Choose a text as the material first.", "error");
        const {guessed} = autoAnswer(item, c.text, c.from, c.to);
        save(); redraw();
        toast(guessed ? `Suggested ${item.key.spans.reduce((t, s) => t + s.words.length, 0)} words. Check them on the text.` : `Write what to look for in the question (e.g. "the כ family", or "What words does Hashem say?").`, guessed ? "info" : "error");
      });
    }};
};
extraViews.mark = (item, ctx) => spanView(item, ctx, {style: item.config?.style ?? "circle", cats: markCats(item)});

// ---------- Teichen ----------
function lineText(text, line) {
  return line.words.map(id => { const {seg, word} = parseWordId(id); return words(text.segments[seg]?.he)[word] ?? ""; });
}
const pasukNum = (text, line, i, lines) => {
  const {seg, word} = parseWordId(line.words[0]);
  return word === 0 && text.kind !== "gemara" ? `<b class="fnum">${esc(hebNum(text.segments[seg].n))}</b> ` : "";
};
const showKeys = new Set();
extraEditors.teichen = (item, state) => {
  const text = state.content?.text;
  if (!text) return {html: `<p class="muted">Choose a text as the material first.</p>`};
  const lines = item.config.lines ?? [];
  return {html: `<p class="muted small">Each line of the pesukim with its translation. What you write in <b>Given</b> shows to students; they write the rest. <b>Answer</b> (optional) is for checking; separate other good answers with /.
      Tap a Hebrew word to start a new line after it.</p> ${suggestedChip(item)}
    <label class="pill"><input type="checkbox" data-a="keys" ${showKeys.has(item.id) ? "checked" : ""}> Add answers to check</label>
    <table class="teichen edit"><tbody>
    ${lines.map((l, i) => `<tr><td class="he" dir="rtl" lang="he">${pasukNum(text, l, i, lines)}${lineText(text, l).map((w, k, all) => `<span class="tw" role="button" tabindex="0" data-a="split:${i}:${k}" title="New line after this word">${esc(w)}</span>` + (k < all.length - 1 && !/־$/.test(w) ? " " : "")).join("")}</td>
      <td><input data-f="given:${i}" value="${esc(l.given ?? "")}" placeholder="(blank)" title="Leave blank for students to fill in" dir="auto" aria-label="Given translation, line ${i + 1}">
        ${showKeys.has(item.id) && !l.given ? `<input class="key-in" data-f="key:${i}" value="${esc(item.key?.answers?.[i] ?? "")}" placeholder="answer to check" dir="auto" aria-label="Answer, line ${i + 1}">` : ""}</td>
      <td class="join">${i < lines.length - 1 ? `<button type="button" class="btn ghost small" data-a="join:${i}" title="Join with the next line" aria-label="Join line ${i + 1} with the next">⤓</button>` : ""}</td></tr>`).join("")}</tbody></table>
    <div class="row wrap"><button type="button" class="btn ghost small" data-a="reset">Split again by phrases</button></div>`,
    mount(el, {save, redraw}) {
      bind(el, (f, v) => {
        const [k, i] = f.split(":");
        if (k === "given") { item.config.lines[+i].given = v; }
        if (k === "key") { item.key.answers = {...(item.key.answers ?? {}), [i]: v}; }
        save();
      }, a => {
        if (a === "keys") { showKeys.has(item.id) ? showKeys.delete(item.id) : showKeys.add(item.id); redraw(); return; }
        const [cmd, i, k] = a.split(":");
        const L = item.config.lines;
        // Translations stay with their line; the answers list follows the lines when they move.
        const answers = L.map((_, x) => item.key?.answers?.[x] ?? "");
        if (cmd === "split") {
          const line = L[+i], at = +k + 1; if (at >= line.words.length) return;
          L.splice(+i, 1, {words: line.words.slice(0, at), given: line.given ?? ""}, {words: line.words.slice(at), given: ""});
          answers.splice(+i + 1, 0, "");
        } else if (cmd === "join") {
          const a1 = L[+i], b1 = L[+i + 1];
          L.splice(+i, 2, {words: [...a1.words, ...b1.words], given: [a1.given, b1.given].filter(Boolean).join(" ")});
          answers.splice(+i, 2, [answers[+i], answers[+i + 1]].filter(Boolean).join(" "));
        } else if (cmd === "reset") {
          if (!confirm("Split the pesukim again by phrases? The translations you wrote here are removed.")) return;
          item.config.lines = defaultLines(text, state.content.from, state.content.to).map(l => ({...l, given: ""}));
          answers.length = 0;
        } else return;
        item.key = {...item.key, answers: Object.fromEntries(answers.map((x, n) => [n, x]).filter(([, x]) => x))};
        save(); redraw();
      });
    }};
};
extraViews.teichen = (item, ctx) => {
  const text = ctx.state.content?.text;
  if (!text) return {html: `<p class="muted">This needs the pesukim.</p>`};
  const lines = item.config?.lines ?? [], mine = ctx.answer.lines ?? {};
  return {html: `<div class="table-wrap"><table class="teichen"><tbody>${lines.map((l, i) => `<tr><td class="he" dir="rtl" lang="he">${pasukNum(text, l, i, lines)}${esc(joinWords(lineText(text, l)))}</td>
      <td>${l.given ? `<span class="given" dir="auto">${esc(l.given)}</span>` : `<input data-line="${i}" value="${esc(mine[i] ?? "")}" dir="auto" aria-label="Translation of line ${i + 1}" ${ctx.editable ? "" : "disabled"}>
        ${ctx.reviewing && item.key?.answers?.[i] ? `<small class="key">${esc(item.key.answers[i])}</small>` : ""}`}</td></tr>`).join("")}</tbody></table></div>`,
    mount(el) {
      el.addEventListener("input", e => { const t = e.target.closest("[data-line]"); if (t) ctx.save({...ctx.answer, lines: {...(ctx.answer.lines ?? {}), [t.dataset.line]: t.value}}); });
    }};
};

// ---------- Task to check off ----------
extraEditors.task = () => ({html: `<p class="muted small">Students check it off when they have done it. Write what to do above.</p>`});
extraViews.task = (item, ctx) => ({html: `<label class="pill task-done"><input type="checkbox" data-done ${ctx.answer.done ? "checked" : ""} ${ctx.editable ? "" : "disabled"}> Done</label>`,
  mount(el) { el.querySelector("[data-done]")?.addEventListener("change", e => ctx.save({...ctx.answer, done: e.target.checked})); }});

export {FAMILIES};

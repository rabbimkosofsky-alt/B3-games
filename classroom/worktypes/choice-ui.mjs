// Multiple choice in the browser: the teacher writes the answers and picks the right one; the student chooses one.
import {esc} from "../ui.mjs";
import {TYPES} from "./core.mjs";
import {extraTypes, extraDefaults, extraEditors, extraViews} from "./ui.mjs";
import {CHOICE_TYPES, cleanChoices} from "./choice.mjs";
import {words, joinWords, parseWordId} from "../texts.mjs";

Object.assign(extraTypes, CHOICE_TYPES);
Object.assign(TYPES, CHOICE_TYPES);
extraDefaults.choice = () => ({config: {choices: [], quote: []}, key: {answer: ""}});

// An answer with English in it ("ה׳ to מֹשֶׁה") reads left to right; a Hebrew-only answer, right to left.
const dirOf = c => /[a-z]/i.test(c) ? "ltr" : "auto";

// The words the question is about (a quote from the text), shown above the answers.
function quoteHtml(item, state) {
  const t = state?.content?.text, ids = item.config?.quote ?? [];
  if (!t || !ids.length) return "";
  const text = joinWords(ids.map(id => { const {seg, word} = parseWordId(id); return words(t.segments[seg]?.he)[word] ?? ""; }).filter(Boolean));
  return text ? `<p class="choice-quote" dir="rtl" lang="he">“${esc(text)}”</p>` : "";
}

extraEditors.choice = (item, state) => {
  const choices = item.config.choices ?? [];
  return {html: `${quoteHtml(item, state)}<label>Answers, one on each line <textarea data-choices rows="4" dir="auto">${esc(choices.join("\n"))}</textarea></label>
    <label>The right answer <select data-right><option value="">Choose…</option>${choices.map(c => `<option${c === item.key?.answer ? " selected" : ""}>${esc(c)}</option>`).join("")}</select></label>
    <p class="muted small">Students see the answers in this order.</p>`,
    mount(el, {save, redraw}) {
      el.querySelector("[data-choices]").addEventListener("change", e => {
        e.stopPropagation();
        item.config.choices = cleanChoices(e.target.value);
        if (!item.config.choices.includes(item.key.answer)) item.key.answer = "";
        save(); redraw();
      });
      el.querySelector("[data-right]").addEventListener("change", e => { e.stopPropagation(); item.key.answer = e.target.value; save(); });
    }};
};

extraViews.choice = (item, ctx) => {
  const pick = ctx.answer.pick, right = ctx.reviewing ? item.key?.answer : null;
  return {html: `${quoteHtml(item, ctx.state)}<div class="choice-list" role="radiogroup" aria-label="${esc(item.prompt || "Answers")}">${(item.config?.choices ?? []).map(c => `
      <label class="choice-opt${right && c === right ? " right" : ""}${right && c === pick && c !== right ? " wrong" : ""}"><input type="radio" name="choice-${esc(item.id)}" value="${esc(c)}"${c === pick ? " checked" : ""}${ctx.editable ? "" : " disabled"}>
        <span dir="${dirOf(c)}">${esc(c)}</span>${right && c === right ? ` <small class="key">Right answer</small>` : ""}</label>`).join("")}</div>`,
    mount(el) { el.addEventListener("change", e => { if (e.target.name === `choice-${item.id}`) ctx.save({...ctx.answer, pick: e.target.value}); }); }};
};

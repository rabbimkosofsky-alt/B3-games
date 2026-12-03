// Multiple choice (pure, testable with node): the student picks one of a few answers. It can point at words on the text
// (config.quote), as Class Pointer's live "Who said it to whom?" does: those questions become this item when the teacher
// turns live questions into an assignment (class-pointer-prototype/classroom-assign.js).
// config: {choices: [text...], quote: [wordId...]}; key: {answer: one of the choices}; answer: {pick}.
import {extraGraders} from "./core.mjs";

export const CHOICE_TYPES = {
  choice: {label: "Multiple choice", icon: "🔘", needsText: false, hint: "Choose the right answer; it can point at words on the text"}
};
export const CHOICE_LIMITS = {choices: 8, text: 120};

// The answers as the teacher typed them: one line each, no empty or repeated lines.
export function cleanChoices(list) {
  const out = [];
  for (const c of Array.isArray(list) ? list : String(list ?? "").split("\n")) {
    const t = String(c ?? "").replace(/\s+/g, " ").trim().slice(0, CHOICE_LIMITS.text);
    if (t && !out.includes(t)) out.push(t);
    if (out.length >= CHOICE_LIMITS.choices) break;
  }
  return out;
}

export function gradeChoice(item, answer = {}) {
  const right = item.key?.answer, earned = right && answer.pick === right ? 1 : 0;
  return {earned, possible: 1, review: false, parts: [{label: "Answer", earned, possible: 1}]};
}
extraGraders.choice = gradeChoice;

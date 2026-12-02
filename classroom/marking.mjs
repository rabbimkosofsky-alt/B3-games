// Marking in one place (rules only; the page is views/mark.mjs): every student's answer to each question as one short
// line, so the teacher can mark a whole class question by question without opening each student's work.
import {QUOTE_CATS, RASHI_CATS, AMDAT_COLS} from "./worktypes/core.mjs";
import {joinWords} from "./texts.mjs";

const CATS = Object.fromEntries([...QUOTE_CATS, ...RASHI_CATS].map(c => [c.id, c.label]));
const clip = (s, n = 160) => { s = String(s ?? "").replace(/\s+/g, " ").trim(); return s.length > n ? s.slice(0, n - 1) + "…" : s; };

// wordText(id) gives the word of the text for a word id ("2:5"). Returns "" when there is nothing to show.
export function answerSummary(item, answer = {}, wordText = () => "") {
  const ws = ids => joinWords((ids ?? []).map(wordText).filter(Boolean));
  const spans = answer.spans ?? [];
  switch (item.type) {
    case "typed": return clip(answer.text);
    case "select": {
      const qs = item.config?.questions ?? [];
      return qs.map((q, i) => { const w = ws(spans.filter(s => s.cat === q.id).flatMap(s => s.words)); return w ? `${i + 1}: ${w}` : ""; }).filter(Boolean).join(" · ");
    }
    case "quote": case "rashi": case "mark": case "flowchart":
      return spans.map(s => { const w = ws(s.words); return w ? `${CATS[s.cat] ?? s.label ?? s.cat}: ${clip(w, 60)}` : ""; }).filter(Boolean).join(" · ");
    case "amdat":
      return (answer.cells ?? []).flatMap((row, r) => (row ?? []).map((v, c) => String(v ?? "").trim() ? `${(item.config?.rows?.[r]?.label || `Row ${r + 1}`)} ${AMDAT_COLS[c].he}: ${clip(v, 50)}` : "")).filter(Boolean).join(" · ");
    case "wordbox":
      return Object.entries(answer.boxes ?? {}).map(([id, b]) => {
        const parts = (b.parts ?? []).map(p => p.map(t => t.t ?? t).join("")).filter(Boolean).join(" | ");
        return [wordText(id), parts, b.whole].filter(Boolean).join(" → ");
      }).filter(Boolean).join(" · ");
    case "teichen": return clip(Object.values(answer.lines ?? {}).filter(x => String(x ?? "").trim()).join(" · "));
    case "task": return answer.done ? "Done ✓" : "";
    default: return "";
  }
}

// Has the student answered this question at all?
export function answered(item, answer = {}) {
  if (!answer || typeof answer !== "object") return false;
  return Object.values(answer).some(v => v != null && v !== "" && v !== false && !(Array.isArray(v) && !v.length) && !(typeof v === "object" && !Array.isArray(v) && !Object.keys(v).length));
}

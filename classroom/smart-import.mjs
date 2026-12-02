// Smart import (rule-based placeholder for an AI): find the questions in a worksheet's text and guess the work type of each.
// The teacher always reviews and corrects the result before it is used (scope document).

// Phrases that point to a work type, strongest first. Each: [type, regex, reason].
const RULES = [
  ["teichen", /teich|taitch|טייטש|טײַטש|line[- ]by[- ]line translation|translate (each|every) (line|phrase)|fill (in )?the translation/i, "asks for the teichen (line-by-line translation)"],
  ["task", /\breview\b|chavrus|chavrut|חברותא|read (it |the [^ ]+ )?(aloud|twice|three times)|practi[cs]e reading|say it to/i, "something to do and check off"],
  ["mark", /^(?!.*\b(trope|stops?|stop signs?|connect(ed|or|ing)?)\b)(?:.*?)\b(circle|underline|highlight|box)\b.{0,60}(word|family|families|pasuk|פסוק)|what words does .{1,20} say|\b(circle|underline|highlight)\b.{0,30}\b(light|dark)?\s*(blue|red|green|yellow|pink|orange|purple)/i, "asks to circle, underline or highlight words"],
  ["trope", /connector words|connecting words|stop signs?|\bstops? and connect/i, "asks for connecting words and stops (trope)"],
  ["flowchart", /flow ?chart|gemara brura|גמרא ברורה|shapes? (for|on) the (sugya|gemara)|קושיא.*תירוץ/i, "mentions a flowchart or sugya shapes"],
  ["amdat", /\bamdat\b|עמד"?ת|אומר.{0,20}מקרה.{0,20}דין|מקרה.{0,20}דין.{0,20}טעם/i, "asks for אומר / מקרה / דין / טעם"],
  ["wordbox", /word ?box|break (down )?(the|this|each) word|prefix|suffix|שורש|שרש|root letters/i, "asks to break a word into parts"],
  ["quote", /quote|narration|who (is speaking|said|says)|מי אמר|מי מדבר/i, "asks about quote, narration or who is speaking"],
  ["trope", /\btrope\b|ta'?amim|טעמים|טעמי המקרא|cantillation|\bstops?\b.*\bconnect/i, "mentions trope or stops"],
  ["rashi", /rashi'?s? (question|answer|proof|asks|answers)|רש"?י.{0,15}(קשה|קושיא|מתרץ|תירוץ|ראיה)|קושית רש"?י/i, "asks for Rashi's question, answer or proof"],
  ["match_pictures", /match.{0,30}pictures?|pictures?.{0,30}match|draw a line.{0,40}picture/i, "matching with pictures"],
  ["match_translations", /match.{0,30}(translation|meaning|english)|(translation|meaning)s?.{0,30}match|draw a line (from|between)/i, "matching words and meanings"],
  ["timeline", /time ?line|ציר הזמן/i, "asks for a timeline"],
  ["family_tree", /family tree|עץ משפחה|יחוס/i, "asks for a family tree"],
  ["sequence", /\b(put|arrange|number|place)\b.{0,50}\bin (the right |the correct |correct )?order\b|order the events|number the events|sequence of events|סדר את/i, "asks to put events in order"],
  ["categorizer", /sort (the|these|each)|categori[sz]e|which (group|column)|into (two|three|the) (columns|groups)|מיין/i, "asks to sort items into groups"],
  ["select", /circle|underline|highlight|box the|find (the|and mark) (words?|pasuk)|mark the words|סמן|הקף|מתח קו/i, "asks to mark words in the text"]
];

const QUESTION_START = /^\s*(?:(\d{1,2}|[א-ת]{1,2}|[a-h])[.)\]]|Q\d+[.:)]|question \d+[.:)]?)\s+/i;
const looksLikeQuestion = line => QUESTION_START.test(line) || /[?？]\s*$/.test(line) || /^\s*(name|explain|describe|write|why|what|who|how|which|list|translate|answer)\b/i.test(line);

export function guessType(text) {
  for (const [type, re, reason] of RULES) if (re.test(text)) return {type, reason};
  return {type: "typed", reason: "a question to answer in words (answer box)"};
}

// Split text into questions. A question is a numbered or question-like line plus the lines that continue it
// (until the next question, a blank answer line "____", or a blank line after a few lines).
export function detectQuestions(raw) {
  const lines = String(raw ?? "").replace(/\r/g, "").split("\n").map(l => l.replace(/\s+/g, " ").trim());
  const out = [];
  let cur = null;
  const flush = () => { if (cur && cur.prompt.replace(/_+/g, "").trim().length > 2) out.push(cur); cur = null; };
  const hebrewShare = s => (s.match(/[א-ת]/g) ?? []).length / Math.max(1, (s.match(/[א-תA-Za-z]/g) ?? []).length);
  for (const line of lines) {
    // A new page always ends a question.
    if (line === "\f") { flush(); continue; }
    if (!line || /^_{3,}$|^\.{5,}$/.test(line)) { if (cur && cur.lines > 0) flush(); continue; }
    // A line of pesukim after an English question is not part of the question.
    if (cur && !looksLikeQuestion(line) && hebrewShare(line) > 0.6 && hebrewShare(cur.prompt) < 0.4) { flush(); continue; }
    // Worksheet header fields are not questions.
    if (/^(name|date|class|teacher|שם|תאריך|כיתה)\s*:/i.test(line)) { flush(); continue; }
    if (looksLikeQuestion(line)) {
      flush();
      cur = {prompt: line.replace(QUESTION_START, "").replace(/_{3,}.*$/, "").trim(), number: (QUESTION_START.exec(line)?.[1]) ?? null, lines: 0};
    } else if (cur && cur.lines < 6 && !/_{3,}/.test(line)) { cur.prompt += " " + line; cur.lines++; }
  }
  flush();
  return out.map((q, i) => ({id: `d${i + 1}`, number: q.number, prompt: q.prompt.slice(0, 400), ...guessType(q.prompt), include: true}));
}

// A reference to a passage in the worksheet ("Bereishis 1:3", "Shemos 12", "Shabbos 1:5", "Bava Metzia 22b"), to suggest material.
const REFS = [
  [/bereishis|bereshit|genesis|בראשית/i, "bereishis", 1], [/shemos|shemot|exodus|שמות/i, "shemos", 1],
  [/bava metzia|bava metziah|בבא מציעא/i, "bava-metzia", "daf"], [/berachos|berakhot|ברכות/i, "mishnah-berachos", 1, "berachos-2a"],
  [/rosh hashanah?|ראש השנה/i, "mishnah-rosh-hashana", 1], [/taanis|taanit|תענית/i, "mishnah-taanis", 1], [/sukk?a|סוכה/i, "mishnah-sukka", 1],
  [/sanhedrin|סנהדרין/i, "mishnah-sanhedrin", 1], [/shabbos|shabbat|שבת/i, "mishnah-shabbos", 1]
];
export function suggestText(raw, catalog = []) {
  const has = id => !catalog.length || catalog.some(c => c.id === id);
  for (const [re, book, def, daf] of REFS) {
    const m = raw.match(re); if (!m) continue;
    const after = raw.slice(m.index + m[0].length, m.index + m[0].length + 12);
    const amud = after.match(/^\s*(\d{1,3})\s*([ab])\b/i), num = after.match(/^\s*(\d{1,3})/);
    const gemaraId = amud && daf ? daf.replace(/\d+a$/, `${amud[1]}${amud[2].toLowerCase()}`) : null;
    const tries = def === "daf" ? [amud && `${book}-${amud[1]}${amud[2].toLowerCase()}`] : [gemaraId, num && `${book}-${+num[1]}`, `${book}-${def}`, daf];
    const id = tries.find(x => x && has(x));
    if (id) return id;
  }
  return null;
}

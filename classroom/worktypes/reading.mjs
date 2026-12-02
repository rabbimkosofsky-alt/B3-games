// Reading-skill work types and the "smart" answer guesses for them (pure, testable with node):
//  - mark:    circle / underline / highlight / box words in the text (e.g. "Circle the כ family words",
//             "What words does Hashem say? Highlight in dark blue").
//  - teichen: the pesukim split into short lines, each with a translation; the teacher gives some translations,
//             the student fills in the rest (like a teichen page in a workbook).
//  - task:    something to do and check off ("Review the pesukim with your chavrusa").
// Also: finding a worksheet's passage in the library from a PDF's words, and lining up a PDF's teichen table with it.
// All guesses are suggestions; the teacher checks them (rule-based placeholder for an AI).
import {extraGraders, spanCredit, wordsOf, typedCredit, keywordList, suggestTrope} from "./core.mjs";
import {words, wordId, wordList, phrases, hebNum} from "../texts.mjs";

export const READING_TYPES = {
  mark: {label: "Mark words (circle, underline, highlight)", icon: "🖍️", needsText: true, hint: "Circle, underline or highlight the words that fit"},
  teichen: {label: "Teichen (line-by-line translation)", icon: "📝", needsText: true, hint: "The pesukim in short lines; students write the translation of each"},
  task: {label: "Task to check off", icon: "☑️", needsText: false, hint: "Something to do, e.g. review with a chavrusa; the student checks it off"}
};
export const MARK_STYLES = {circle: "Circle", underline: "Underline", highlight: "Highlight", box: "Box"};
export const MARK_COLORS = {
  "light blue": "#7dd3fc", "dark blue": "#2563eb", yellow: "#fde047", green: "#4ade80", pink: "#f9a8d4", orange: "#fdba74", purple: "#c4b5fd", red: "#f87171"
};

// ---------- Hebrew letters for matching ----------
const FINALS = {"ך": "כ", "ם": "מ", "ן": "נ", "ף": "פ", "ץ": "צ"};
// Letters only, final forms made regular, so text from a PDF matches the library whatever its font did.
export const letters = s => String(s ?? "").normalize("NFD").replace(/[^א-ת]/g, "").replace(/[ךםןףץ]/g, c => FINALS[c]);
export const tokens = s => String(s ?? "").split(/[\s־\-–]+/).map(letters).filter(Boolean);
const rev = s => [...s].reverse().join("");

// ---------- the instruction says how to mark ----------
export function markStyleFrom(prompt) {
  const p = String(prompt ?? "").toLowerCase();
  const style = /underline|מתח קו|קו מתחת/.test(p) ? "underline" : /highlight|צבע/.test(p) ? "highlight" : /\bbox\b|מסגר/.test(p) ? "box" : "circle";
  const name = Object.keys(MARK_COLORS).sort((a, b) => b.length - a.length).find(c => p.includes(c));
  return {style, color: name ? MARK_COLORS[name] : style === "highlight" ? MARK_COLORS.yellow : "#dc2626", colorName: name ?? null};
}

// ---------- word families (pronoun endings) ----------
// "כ family": you / your (ךָ, כֶם, כֶן). "ו family": him / his (וֹ, יו, הוּ). "ם family": them / their (הֶם, ָם).
const CANT = /[֑-ֽ֯׀׃]/g;
const lastPart = w => String(w).normalize("NFC").replace(CANT, "").replace(/[׃.,:;?!]/g, "").split("־").at(-1);
const THEIR_NOT = new Set(["עמ", "שמ", "אדמ", "דמ", "אמ", "גמ", "העמ", "האדמ", "שמה", "אברהמ", "אברמ", "מרימ", "עולמ", "הימ", "ימ", "חמ", "לחמ", "שלומ", "יומ", "היומ", "קדמ", "אולמ", "מקומ", "המקומ", "בשמ", "לשמ", "משמ", "ושמ", "כנ", "בלעמ", "סדומ", "אדומ", "מצרימ"]);
export const FAMILIES = {
  you: {label: "כ family (you, your)", test: w => { const p = lastPart(w); return /ךָ$|ךָּ$|כֶם$|כֶן$/.test(p) || /ךּ?ָ$/.test(p); }},
  his: {label: "ו family (him, his)", test: w => { const p = lastPart(w), l = letters(p); return l.length > 1 && !["או", "כמו"].includes(l) && (/וֹ$/.test(p) || /יו$/.test(p) || /הוּ$/.test(p)); }},
  their: {label: "ם family (them, their)", test: w => { const p = lastPart(w), l = letters(p); return /הֶם$|הֶן$/.test(p) || (/ָם$/.test(p) && l.length >= 3 && !THEIR_NOT.has(l) && !/ימ$|כמ$/.test(l)); }}
};
export function familiesIn(prompt) {
  const p = String(prompt ?? "");
  const out = [];
  const fam = /family|families|משפחת/i.test(p);
  // A letter on its own (not inside a Hebrew word): "the כ family", "the ו/ם family".
  const alone = ch => new RegExp(`(^|[^א-ת])${ch}($|[^א-ת])`).test(p);
  if (fam && (alone("כ") || alone("ך")) || /your? family/i.test(p)) out.push("you");
  if (fam && alone("ו") || /his family|him family/i.test(p)) out.push("his");
  if (fam && (alone("ם") || alone("מ")) || /their family|them family/i.test(p)) out.push("their");
  return [...new Set(out)];
}
export function suggestFamilies(wordItems, families) {
  return wordItems.filter(w => families.some(f => FAMILIES[f]?.test(w.text))).map(w => ({cat: "mark", words: [w.id]}));
}

// ---------- who is speaking ----------
// Speaker names in the text and in English instructions.
const NAMES = {"יהוה": "Hashem", "אלהימ": "Hashem", "משה": "Moshe", "אהרנ": "Aharon", "פרעה": "Pharaoh", "אברהמ": "Avraham", "אברמ": "Avraham", "שרה": "Sarah",
  "שרי": "Sarah", "יצחק": "Yitzchak", "רבקה": "Rivka", "יעקב": "Yaakov", "עשו": "Eisav", "לבנ": "Lavan", "רחל": "Rachel", "לאה": "Leah", "יוספ": "Yosef",
  "יהודה": "Yehuda", "ראובנ": "Reuven", "ישראל": "Yaakov", "המלאכ": "the malach", "אבימלכ": "Avimelech", "בלעמ": "Bilaam", "בלק": "Balak", "מרימ": "Miriam", "יתרו": "Yisro",
  "הנחש": "the snake", "האשה": "Chava", "חוה": "Chava", "האדמ": "Adam", "אדמ": "Adam", "קינ": "Kayin", "נח": "Noach", "לוט": "Lot", "יהושע": "Yehoshua"};
const ENGLISH = {Hashem: /hashem|\bgod\b|g-d|hakadosh/i, Moshe: /moshe|moses/i, Aharon: /aharon|aaron/i, Pharaoh: /pharaoh|paroh|par'?oh/i, Avraham: /avraham|abraham/i,
  Sarah: /sarah?\b/i, Yitzchak: /yitzchak|isaac/i, Rivka: /rivk|rebecca/i, Yaakov: /yaakov|jacob/i, Eisav: /eisav|esau/i, Lavan: /lavan|laban/i, Rachel: /rachel/i,
  Leah: /leah/i, Yosef: /yosef|joseph/i, Yehuda: /yehuda|judah/i, Reuven: /reuven|reuben/i, "the malach": /malach|angel/i, "the snake": /snake|nachash/i, Chava: /chava|beveb|the woman/i, Adam: /badamb/i, Noach: /noach|noah/i, Bilaam: /bilaam|balaam/i, Balak: /balak/i, Miriam: /miriam/i, Yisro: /yisro|jethro/i};
export const speakerIn = prompt => Object.keys(ENGLISH).find(k => ENGLISH[k].test(String(prompt ?? ""))) ?? null;
// Only the story's own speech verbs: "אָמַר" inside a speech is a quote within the speech.
const SPEECH = new Set(["ויאמר", "ויאמרו", "ותאמר", "ותאמרנ", "וידבר", "ויענ", "ויענו", "ותענ", "ויצו"]);
// Words between the verb and the speech: "to him", "to Moshe", "saying".
const TO_WHOM = new Set(["אליו", "אליה", "אליהמ", "אלי", "לו", "לה", "להמ", "לאמר", "עוד", "גמ"]);
const nameOf = l => NAMES[l] ?? null;
// A narrative verb (וַיֹּאמֶר, וַיֵּלֶךְ, וַתֵּרֶא…): the story goes on, so a speech ends before it.
// (Vav with patach before י / ת / נ; the dagesh is left out because it is missing under a sheva. "וָאִירָא", "I…",
// is the speaker telling a story inside the speech, so it does not count.)
const NARRATIVE = /^וַ[יתנ]/;
const isNarrative = w => NARRATIVE.test(String(w).normalize("NFC").replace(CANT, ""));
// Speeches in a passage: [{speaker, words: [ids]}]. A speech starts after "ויאמר (אליו / לו) <name> (אל X) (לאמר)" and
// runs until the next speech verb, or the end of a pasuk when the next pasuk goes on with the story (וַיּ…).
// With no name, the speaker is the last name earlier in the pasuk (not "בְּמֹשֶׁה"); in a conversation, the one who
// spoke before the last speaker (they take turns).
export function suggestSpeech(wordItems) {
  const L = wordItems.map(w => letters(w.text.split("־")[0])), full = wordItems.map(w => letters(w.text));
  const starts = [];
  for (let i = 0; i < wordItems.length; i++) {
    if (!SPEECH.has(L[i])) continue;
    let j = i + 1, speaker = null;
    const joined = letters(wordItems[i].text.split("־")[1] ?? "");
    if (joined && nameOf(joined)) speaker = nameOf(joined);
    // Names and "to whom" words right after the verb, in any order.
    let to = null;
    // "אֶל־משה", "לָאִשָּׁה" (to the woman), "לְמֹשֶׁה".
    const toName = w => /^אל/.test(w) && w.length > 2 && nameOf(w.slice(2)) || /^ל/.test(w) && w.length > 2 && (nameOf(w.slice(1)) ?? nameOf("ה" + w.slice(1))) || null;
    for (let guard = 0; guard < 5 && j < wordItems.length; guard++) {
      const w = full[j];
      // A second name is skipped only when it is the same speaker ("ה׳ אֱלֹהִים"); otherwise it is the first word said.
      if (nameOf(w) && (!speaker || nameOf(w) === speaker)) { speaker ??= nameOf(w); j++; }
      else if (toName(w)) { to = toName(w); j++; }
      // אֶל־ is its own word (words joined by a maqaf are two words): אֶל־ + a name is "to whom".
      else if (w === "אל" && j + 1 < wordItems.length && nameOf(full[j + 1])) { to = nameOf(full[j + 1]); j += 2; }
      else if (TO_WHOM.has(w)) j++;
      else break;
    }
    let prev = starts.at(-1);
    // "וַיַּעַן משה וַיֹּאמֶר": one speech.
    if (prev && prev.from === i) { speaker ??= prev.speaker; to ??= prev.to; starts.pop(); prev = starts.at(-1); }
    // Earlier in the pasuk (after the last speech): the subject is usually the first name ("וְהַנָּחָשׁ הָיָה…").
    let k0 = i;
    while (k0 - 1 >= (prev ? prev.end ?? prev.from : 0) && wordItems[k0 - 1].seg === wordItems[i].seg) k0--;
    for (let k = k0; k < i; k++) {
      // "אֶל־ הָאָדָם" (two words): the name is the one spoken to, not the speaker.
      if (full[k] === "אל" && k + 1 < i && nameOf(full[k + 1])) { to ??= nameOf(full[k + 1]); k++; continue; }
      const n = nameOf(full[k]) ?? (/^ו/.test(full[k]) ? nameOf(full[k].slice(1)) : null);
      if (!speaker && n && full[k] === L[k]) speaker = n;
      if (!to && toName(full[k])) to = toName(full[k]);
    }
    starts.push({at: i, from: j, speaker, to});
  }
  // Where each speech ends: the next speech verb, or a narrative verb (the story goes on).
  starts.forEach((s, k) => {
    s.end = k + 1 < starts.length ? starts[k + 1].at : wordItems.length;
    for (let x = s.from + 1; x < s.end; x++) if (isNarrative(wordItems[x].text)) { s.end = x; break; }
  });
  // No name: a reply right after a speech is the other person's turn; after some story, the same speaker goes on.
  starts.forEach((s, k) => {
    if (s.speaker) return;
    const prev = starts[k - 1];
    if (!prev) { s.speaker = "someone"; return; }
    if (prev.end === s.at) s.speaker = prev.to ?? starts.slice(0, k - 1).reverse().find(x => x.speaker && x.speaker !== prev.speaker && x.speaker !== "someone")?.speaker ?? "someone";
    else s.speaker = prev.speaker ?? "someone";
  });
  return starts.map(s => ({speaker: s.speaker, words: wordItems.slice(s.from, s.end).map(w => w.id)})).filter(s => s.words.length);
}
// The key for the "quote and narration" type: speeches are quotes, the rest is narration.
export function suggestQuoteKey(wordItems) {
  const sp = suggestSpeech(wordItems), inQuote = new Set(sp.flatMap(s => s.words));
  const spans = sp.map(s => ({cat: "quote", words: s.words, who: s.speaker}));
  let run = [];
  const flush = () => { if (run.length) spans.push({cat: "narration", words: run}); run = []; };
  for (const w of wordItems) { if (inQuote.has(w.id)) flush(); else run.push(w.id); }
  flush();
  return {spans};
}

// ---------- teichen lines ----------
// Default lines: the phrases of each pasuk.
export function defaultLines(text, from, to) {
  const out = [];
  for (let s = from; s <= to && s < text.segments.length; s++) for (const [a, b] of phrases(text.segments[s].he, text.kind)) {
    const ids = []; for (let i = a; i <= b; i++) ids.push(wordId(s, i));
    out.push({words: ids});
  }
  return out;
}
// Line up the rows of a teichen table (Hebrew phrase, translation) with the passage.
// PDF text can come out with the words, or the letters in each word, in reverse order; each row tries all four.
// Returns {lines: [{words, given}], matched, unmatched}.
export function alignRows(rows, text, from, to) {
  const items = wordList(text, from, to);
  const L = items.map(w => letters(w.text));
  const lines = [];
  let wi = 0, matched = 0, unmatched = 0;
  for (const row of rows) {
    if (wi >= items.length) break;
    let toks = tokens(row.he);
    if (!toks.length) continue;
    let best = null;
    const tries = [toks, [...toks].reverse(), toks.map(rev), [...toks].reverse().map(rev)];
    for (const cand of tries) {
      // A pasuk number at the start of the row (יד, טו…) is not a word of the text.
      // Only when that first word really is the number of the pasuk the row starts.
      const num = letters(hebNum(text.segments[items[wi].seg].n));
      for (let skip = 0; skip <= (cand.length > 1 && cand[0] === num ? 1 : 0) && !best; skip++) {
        const S = cand.slice(skip).join("");
        let acc = "", k = wi;
        while (k < items.length && acc.length < S.length) acc += L[k++];
        if (acc === S) best = {n: k - wi};
      }
      if (best) break;
    }
    if (!best) {
      // Close enough (a letter or two different): the run of words whose letters are most like the row.
      const S = toks.join("");
      let acc = "", bestScore = 0;
      for (let k = wi; k < Math.min(items.length, wi + 12); k++) {
        acc += L[k];
        const score = similarity(acc, S);
        if (score > bestScore) { bestScore = score; best = {n: k - wi + 1, fuzzy: true}; }
      }
      if (bestScore < 0.75) best = null;
    }
    if (!best) { unmatched++; continue; }
    matched++;
    lines.push({words: items.slice(wi, wi + best.n).map(w => w.id), given: String(row.en ?? "").trim()});
    wi += best.n;
  }
  // Words after the table keep the usual phrases.
  if (wi < items.length) {
    const rest = items.slice(wi);
    const firstSeg = rest[0].seg;
    const tail = defaultLines(text, firstSeg, to).filter(l => l.words.every(id => rest.some(w => w.id === id)));
    const covered = new Set(tail.flatMap(l => l.words));
    const loose = rest.filter(w => !covered.has(w.id)).map(w => w.id);
    if (loose.length) lines.push({words: loose, given: ""});
    lines.push(...tail.map(l => ({...l, given: ""})));
  }
  return {lines, matched, unmatched};
}
function similarity(a, b) {
  if (!a.length && !b.length) return 1;
  const m = a.length, n = b.length, d = Array.from({length: n + 1}, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    let prev = d[0]; d[0] = i;
    for (let j = 1; j <= n; j++) { const t = d[j]; d[j] = Math.min(d[j] + 1, d[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = t; }
  }
  return 1 - d[n] / Math.max(m, n);
}

// ---------- finding the passage ----------
// index: [{id, kind, segs: [letters of each segment's words joined by spaces]}] (texts/search.json).
// Returns {id, from, to, score} for the best run of segments whose words are on the page, or null.
// PDFs often break Hebrew words apart (a letter or a vowel at a time), so this compares letters, not words: a pasuk is
// on the page when its letters appear in order in the page's letters (or in reverse, for PDFs that store Hebrew
// backwards). When a letter or two was lost, a pasuk still counts when nearly all its longer words are there.
export function findPassage(pageText, index, {min = 0.85} = {}) {
  const S = letters(pageText), R = rev(S);
  if (S.length < 20) return null;
  const has = x => S.includes(x) || R.includes(x);
  let best = null;
  for (const t of index) {
    let run = null;
    const close = () => { if (run && run.letters >= 20 && (!best || run.letters > best.letters)) best = {id: t.id, ...run}; run = null; };
    t.segs.forEach((seg, i) => {
      const whole = seg.replace(/ /g, "");
      let ok = whole.length >= 8 && has(whole), score = ok ? 1 : 0;
      if (!ok) {
        const long = seg.split(" ").filter(w => w.length >= 3);
        score = long.length >= 3 ? long.filter(has).length / long.length : 0;
        ok = score >= min;
      }
      if (ok) { run ??= {from: i, letters: 0, score: 0, n: 0}; run.to = i; run.letters += whole.length; run.score += score; run.n++; }
      else close();
    });
    close();
  }
  return best && {id: best.id, from: best.from, to: best.to, score: best.score / best.n, hits: best.letters};
}
// Rows of a teichen table: short Hebrew phrases, most with room for a translation. A page is a teichen table when most of
// its rows have only a few Hebrew words.
export function isTeichenPage(rows) {
  const he = rows.filter(r => tokens(r.he).length);
  if (he.length < 5) return false;
  const short = he.filter(r => letters(r.he).length <= 28).length;
  return short / he.length >= 0.8;
}

// ---------- guessing the answers ----------
// Fill in a suggested key for an item, given the passage. Returns the item (changed) and whether a guess was made.
export function autoAnswer(item, text, from, to, {teichenRows = null} = {}) {
  const ws = wordList(text, from, to);
  item.config ??= {}; item.key ??= {};
  let guessed = false;
  if (item.type === "mark") {
    const st = markStyleFrom(item.prompt);
    Object.assign(item.config, {style: st.style, color: st.color, label: item.config.label ?? ""});
    const fams = familiesIn(item.prompt), who = speakerIn(item.prompt);
    let spans = [];
    if (fams.length) spans = suggestFamilies(ws, fams);
    else if (who && /say|said|speak|spoke|words of|אמר|דבר/i.test(item.prompt)) spans = suggestSpeech(ws).filter(s => s.speaker === who).map(s => ({cat: "mark", words: s.words}));
    item.key = {spans, suggested: true, note: fams.length ? `Words with the ${fams.map(f => FAMILIES[f].label).join(" and ")} endings` : who ? `Words ${who} says` : ""};
    guessed = !!(fams.length || who);
  } else if (item.type === "trope") {
    item.config.level ??= 2;
    const t = suggestTrope(ws, +item.config.level || 2);
    item.key = {groups: t.groups, stops: t.stops, suggested: true};
    guessed = true;
  } else if (item.type === "quote") {
    item.key = {...suggestQuoteKey(ws), suggested: true};
    guessed = true;
  } else if (item.type === "teichen") {
    const al = teichenRows?.length ? alignRows(teichenRows, text, from, to) : null;
    item.config.lines = al ? al.lines.map(l => ({words: l.words, given: l.given})) : defaultLines(text, from, to).map(l => ({...l, given: ""}));
    item.key = {answers: {}, suggested: !!al};
    guessed = !!al;
  }
  return {item, guessed};
}

// ---------- grading ----------
extraGraders.mark = (item, answer) => {
  const k = wordsOf(item.key?.spans, "mark");
  if (!k.size) return {earned: 0, possible: 0, review: false, parts: []};
  const e = spanCredit(wordsOf(answer.spans, "mark"), k);
  return {earned: e, possible: 1, review: false, parts: [{label: MARK_STYLES[item.config?.style] ?? "Mark", earned: e, possible: 1}]};
};
// Teichen: lines the teacher left blank are the student's; a line with an answer in the key earns credit when the
// student's translation contains it (alternatives separated by "/"). The teacher looks over every line.
export function teichenCredit(ans, key) {
  const alts = String(key ?? "").split("/").map(s => s.trim()).filter(Boolean);
  if (!alts.length) return null;
  return Math.max(...alts.map(alt => typedCredit(ans, {keywords: keywordList(alt).join(",")})));
}
extraGraders.teichen = (item, answer) => {
  const parts = [];
  (item.config?.lines ?? []).forEach((l, i) => {
    if (l.given) return;
    const c = teichenCredit(answer.lines?.[i], item.key?.answers?.[i]);
    if (c != null) parts.push({label: `Line ${i + 1}`, earned: c, possible: 1, review: true});
  });
  return {earned: parts.reduce((t, p) => t + p.earned, 0), possible: parts.length, review: true, parts};
};
extraGraders.task = (item, answer) => ({earned: answer.done ? 1 : 0, possible: 1, review: false, parts: [{label: "Done", earned: answer.done ? 1 : 0, possible: 1}]});

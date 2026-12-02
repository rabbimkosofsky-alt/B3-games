// Imports Chumash, Mishnayos and Gemara with their translations through Sefaria's official API (v3).
// Sefaria's terms prohibit scraping its pages; this uses only https://www.sefaria.org/api/v3/texts/.
// Each version's license and source are stored with it and shown as attribution in the Classroom.
// One file per perek (Chumash, Mishnayos) or amud (Gemara), so a teacher picks a sefer, then a perek or daf.
// Run: node scripts/sefaria-import.mjs              (everything; skips files already imported)
//      node scripts/sefaria-import.mjs --force      (re-import all)
//      node scripts/sefaria-import.mjs bereishis-1  (only ids starting with this)
// Add a sefer or masechta by adding it to BOOKS. Check the version's license on its Sefaria version page first.
import {writeFileSync, mkdirSync, existsSync, readFileSync} from "node:fs";
import {tokens} from "../classroom/worktypes/reading.mjs";

// search.json: the letters of every word of every text (no nekudos, regular letters for final forms), so smart import
// can find which pesukim a worksheet has on it.
export const searchEntry = text => ({id: text.id, kind: text.kind, segs: text.segments.map(seg => tokens(seg.he).join(" "))});

// ---------- Hebrew numbers (perakim, dapim) ----------
const ONES = ["", "א", "ב", "ג", "ד", "ה", "ו", "ז", "ח", "ט"], TENS = ["", "י", "כ", "ל", "מ", "נ", "ס", "ע", "פ", "צ"];
export function hebNum(n) {
  let s = "";
  if (n >= 100) { s += "ק"; n -= 100; }
  if (n === 15) return s + "טו";
  if (n === 16) return s + "טז";
  return s + TENS[Math.floor(n / 10)] + ONES[n % 10];
}
const daf = (n, side) => ({id: `${n}${side}`, label: `${n}${side}`, he: `${hebNum(n)}${side === "a" ? "." : ":"}`});
function amudim(from, to) {
  const out = [];
  let [n, side] = [parseInt(from), from.slice(-1)];
  for (;;) {
    out.push(daf(n, side));
    if (`${n}${side}` === to) return out;
    if (side === "a") side = "b"; else { side = "a"; n++; }
  }
}

const TORAH = {heV: "Miqra according to the Masorah", enV: ["Metsudah Chumash, Metsudah Publications, 2009"]};
const MISHNAH = {heV: "Torat Emet 357", enV: ["William Davidson Edition - English", "Mishnah Yomit by Dr. Joshua Kulp"]};
const BAVLI = {heV: "William Davidson Edition - Vocalized Aramaic", enV: ["William Davidson Edition - English"]};

// Sefarim and masechtos in the library. Gemara: perakim with their amudim (an amud shared by two perakim is listed in both).
export const BOOKS = [
  {kind: "chumash", key: "bereishis", name: "Bereishis", he: "בראשית", sefaria: "Genesis", chapters: 50, ...TORAH, rashi: true},
  {kind: "chumash", key: "shemos", name: "Shemos", he: "שמות", sefaria: "Exodus", chapters: 40, ...TORAH, rashi: true},
  {kind: "mishna", key: "mishnah-berachos", name: "Berachos", he: "ברכות", sefaria: "Mishnah Berakhot", chapters: 9, ...MISHNAH},
  {kind: "mishna", key: "mishnah-shabbos", name: "Shabbos", he: "שבת", sefaria: "Mishnah Shabbat", chapters: 24, ...MISHNAH},
  {kind: "mishna", key: "mishnah-rosh-hashana", name: "Rosh Hashana", he: "ראש השנה", sefaria: "Mishnah Rosh Hashanah", chapters: 4, ...MISHNAH},
  {kind: "mishna", key: "mishnah-taanis", name: "Taanis", he: "תענית", sefaria: "Mishnah Taanit", chapters: 4, ...MISHNAH},
  {kind: "mishna", key: "mishnah-sukka", name: "Sukka", he: "סוכה", sefaria: "Mishnah Sukkah", chapters: 5, ...MISHNAH},
  {kind: "mishna", key: "mishnah-sanhedrin", name: "Sanhedrin", he: "סנהדרין", sefaria: "Mishnah Sanhedrin", chapters: 11, ...MISHNAH},
  {kind: "gemara", key: "berachos", name: "Berachos", he: "ברכות", sefaria: "Berakhot", ...BAVLI,
    perakim: [{n: 1, name: "Me'eimasai", he: "מאימתי", amudim: [daf(2, "a")]}]},
  {kind: "gemara", key: "bava-metzia", name: "Bava Metzia", he: "בבא מציעא", sefaria: "Bava Metzia", ...BAVLI,
    perakim: [
      {n: 2, name: "Eilu Metzios", he: "אלו מציאות", amudim: amudim("21a", "33b")},
      {n: 3, name: "HaMafkid", he: "המפקיד", amudim: amudim("33b", "44a")},
      {n: 6, name: "HaSocher es HaUmanin", he: "השוכר את האומנין", amudim: amudim("75b", "83a")}
    ]}
];

// Every file to import: {id, kind, book, title, heTitle, ref, he, en[], commentaries, amud}
export const TEXTS = BOOKS.flatMap(b => {
  if (b.kind !== "gemara") return Array.from({length: b.chapters}, (_, i) => {
    const c = i + 1;
    return {id: `${b.key}-${c}`, kind: b.kind, book: b.key, chapter: c, title: `${b.kind === "mishna" ? "Mishnah " : ""}${b.name} ${c}`,
      heTitle: `${b.kind === "mishna" ? "משנה " : ""}${b.he} ${hebNum(c)}`, ref: `${b.sefaria} ${c}`, he: b.heV, en: b.enV,
      commentaries: b.rashi ? [{name: "Rashi", heName: "רש״י", ref: `Rashi on ${b.sefaria} ${c}`}] : []};
  });
  const seen = new Set();
  return b.perakim.flatMap(p => p.amudim).filter(a => !seen.has(a.id) && seen.add(a.id)).map(a => ({
    id: `${b.key}-${a.id}`, kind: "gemara", book: b.key, amud: a.id.slice(-1), title: `${b.name} ${a.label}`, heTitle: `${b.he} ${a.he}`,
    ref: `${b.sefaria} ${a.id}`, he: b.heV, en: b.enV,
    commentaries: [{name: "Rashi", heName: "רש״י", ref: `Rashi on ${b.sefaria} ${a.id}`}, {name: "Tosafos", heName: "תוספות", ref: `Tosafot on ${b.sefaria} ${a.id}`}]}));
});

// The picker's catalog: books, with perakim (and for Gemara, the amudim of each perek).
export function bookCatalog() {
  return BOOKS.map(b => ({key: b.key, kind: b.kind, name: b.name, he: b.he,
    chapters: b.kind === "gemara"
      ? b.perakim.map(p => ({n: p.n, name: p.name, he: p.he, label: `Perek ${hebNum(p.n)} · ${p.name}`, texts: p.amudim.map(a => ({id: `${b.key}-${a.id}`, label: a.label, he: a.he}))}))
      : Array.from({length: b.chapters}, (_, i) => ({n: i + 1, label: `Perek ${i + 1}`, he: hebNum(i + 1), texts: [{id: `${b.key}-${i + 1}`, label: `${b.name} ${i + 1}`, he: `${b.he} ${hebNum(i + 1)}`}]}))}));
}

export const LICENSE_URLS = {
  "CC-BY": "https://creativecommons.org/licenses/by/4.0/", "CC-BY-SA": "https://creativecommons.org/licenses/by-sa/4.0/",
  "CC-BY-NC": "https://creativecommons.org/licenses/by-nc/4.0/", "CC0": "https://creativecommons.org/publicdomain/zero/1.0/",
  "Public Domain": "https://creativecommons.org/publicdomain/mark/1.0/"
};

// Remove Sefaria's HTML (footnotes entirely, other tags keep their text) and editorial markers.
export function clean(html) {
  return String(html ?? "")
    .replace(/<sup class="footnote-marker">.*?<\/sup>/g, "").replace(/<i class="footnote">.*?<\/i>/gs, "")
    .replace(/<br\s*\/?>/g, " ").replace(/<[^>]+>/g, "")
    // A paseq between two thin spaces belongs to the word before it.
    .replace(/\s*&thinsp;\s*׀\s*&thinsp;\s*/g, "׀ ").replace(/&thinsp;/g, " ")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
    .replace(/\{[פס]\}/g, "").replace(/\s+/g, " ").trim();
}
const flat = t => Array.isArray(t) ? t.flatMap(flat) : [t];
const wait = ms => new Promise(r => setTimeout(r, ms));

async function fetchJson(url) {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(url, {headers: {"User-Agent": "school-classroom-import"}});
    if (res.ok) return res.json();
    if (attempt >= 3 || ![429, 500, 502, 503, 504].includes(res.status)) throw new Error(`Sefaria ${res.status} for ${url}`);
    await wait(2000 * (attempt + 1));
  }
}
async function fetchVersion(ref, lang, title) {
  const url = `https://www.sefaria.org/api/v3/texts/${encodeURIComponent(ref)}?version=${lang}${title ? "|" + encodeURIComponent(title) : ""}&return_format=default`;
  const j = await fetchJson(url);
  const v = j.versions?.[0];
  if (!v) throw new Error(`No ${lang} version "${title}" for ${ref}`);
  return {j, v};
}
async function firstVersion(ref, lang, titles) {
  let last;
  for (const t of titles) {
    try { const out = await fetchVersion(ref, lang, t); if (LICENSE_URLS[out.v.license]) return out; last = new Error(`${t}: license ${out.v.license} not on the list`); } catch (e) { last = e; }
  }
  throw last;
}

// Commentary refs: map every comment to the segment (pasuk / mishna / line) it is on.
async function fetchCommentary(c, baseFirst) {
  const {j, v} = await fetchVersion(c.ref, "hebrew", c.he);
  const items = [];
  // Sefaria gives section numbers as strings ("1"), and dapim as "2a"; only the second level (pasuk / line) is used.
  const first = Number(j.sections?.[1] ?? 1);
  const outer = Array.isArray(v.text) ? v.text : [v.text];
  outer.forEach((group, gi) => flat([group]).forEach(item => {
    const text = clean(item);
    if (text) items.push({segment: first - baseFirst + gi, he: text});
  }));
  return {name: c.name, heName: c.heName, versionTitle: v.versionTitle, license: v.license, license_url: LICENSE_URLS[v.license] ?? null,
    source: v.versionSource, sefaria_url: `https://www.sefaria.org/${encodeURIComponent(c.ref.replace(/ /g, "_"))}`, items};
}

export async function importText(t) {
  const he = await fetchVersion(t.ref, "hebrew", t.he), en = await firstVersion(t.ref, "english", t.en);
  const heSegs = flat(he.v.text).map(clean), enSegs = flat(en.v.text).map(clean);
  const firstN = Number(he.j.sections?.[1] ?? 1);
  const segments = heSegs.map((h, i) => ({n: firstN + i, he: h}));
  while (enSegs.length < segments.length) enSegs.push("");
  const out = {
    id: t.id, kind: t.kind, book: t.book, title: t.title, heTitle: t.heTitle, ref: he.j.ref, heRef: he.j.heRef, amud: t.amud ?? null,
    hebrew: {versionTitle: he.v.versionTitle, license: he.v.license, license_url: LICENSE_URLS[he.v.license] ?? null, source: he.v.versionSource},
    segments,
    translations: [{id: "default", name: en.v.versionTitle, language: "en", license: en.v.license, license_url: LICENSE_URLS[en.v.license] ?? null,
      source: en.v.versionSource, sefaria_url: `https://www.sefaria.org/${encodeURIComponent(t.ref.replace(/ /g, "_"))}?ven=${encodeURIComponent(en.v.versionTitle)}`,
      segments: enSegs.slice(0, segments.length)}],
    commentaries: [],
    imported_at: new Date().toISOString(), imported_from: "Sefaria API v3"
  };
  for (const c of t.commentaries ?? []) {
    try { out.commentaries.push(await fetchCommentary(c, firstN)); } catch (e) { console.warn(`  ${t.id}: no ${c.name} (${e.message})`); }
  }
  return out;
}

export const indexEntry = text => ({id: text.id, kind: text.kind, book: text.book, title: text.title, heTitle: text.heTitle, ref: text.ref, segments: text.segments.length,
  licenses: [...new Set([text.hebrew.license, ...text.translations.map(x => x.license), ...text.commentaries.map(c => c.license)])]});

if (process.argv[1]?.endsWith("sefaria-import.mjs")) {
  const dir = new URL("../classroom/texts/", import.meta.url);
  mkdirSync(dir, {recursive: true});
  const force = process.argv.includes("--force"), only = process.argv.slice(2).find(a => !a.startsWith("--"));
  const todo = TEXTS.filter(t => !only || t.id.startsWith(only));
  let done = 0;
  // Three at a time, politely.
  const queue = [...todo];
  await Promise.all([0, 1, 2].map(async () => {
    while (queue.length) {
      const t = queue.shift(), file = new URL(`${t.id}.json`, dir);
      if (!force && existsSync(file)) { done++; continue; }
      const text = await importText(t);
      writeFileSync(file, JSON.stringify(text) + "\n");
      console.log(`${++done}/${todo.length} ${t.id}: ${text.segments.length} segments, he ${text.hebrew.license}, en ${text.translations[0].name} ${text.translations[0].license}, ${text.commentaries.map(c => `${c.name} ${c.items.length}`).join(", ")}`);
      await wait(150);
    }
  }));
  // index.json lists every text in the library, in BOOKS order; books.json is the picker's tree.
  const index = TEXTS.filter(t => existsSync(new URL(`${t.id}.json`, dir))).map(t => indexEntry(JSON.parse(readFileSync(new URL(`${t.id}.json`, dir), "utf8"))));
  writeFileSync(new URL("index.json", dir), JSON.stringify(index) + "\n");
  writeFileSync(new URL("books.json", dir), JSON.stringify(bookCatalog()) + "\n");
  writeFileSync(new URL("search.json", dir), JSON.stringify(index.map(x => searchEntry(JSON.parse(readFileSync(new URL(`${x.id}.json`, dir), "utf8"))))) + "\n");
  console.log(`index.json: ${index.length} texts`);
}

import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync, existsSync} from "node:fs";
import {BOOKS, TEXTS, bookCatalog, hebNum, clean} from "../scripts/classroom-sefaria-import.mjs";
import {words, phrases, textOptions, wordList, bare} from "../classroom/texts.mjs";
import {suggestText} from "../classroom/smart-import.mjs";
import {fictionalSeed} from "../classroom/fixtures.mjs";

const dir = new URL("../classroom/texts/", import.meta.url);
const read = name => JSON.parse(readFileSync(new URL(name, dir), "utf8"));

test("the library has all of Bereishis and Shemos, the six masechtos of Mishnayos, and the three perakim of Bava Metzia", () => {
  const chapters = key => BOOKS.find(b => b.key === key).chapters;
  assert.equal(chapters("bereishis"), 50);
  assert.equal(chapters("shemos"), 40);
  for (const [key, n] of [["mishnah-shabbos", 24], ["mishnah-rosh-hashana", 4], ["mishnah-taanis", 4], ["mishnah-sanhedrin", 11], ["mishnah-sukka", 5], ["mishnah-berachos", 9]]) assert.equal(chapters(key), n, key);
  const bm = BOOKS.find(b => b.key === "bava-metzia").perakim;
  assert.deepEqual(bm.map(p => [p.name, p.amudim[0].id, p.amudim.at(-1).id]), [["Eilu Metzios", "21a", "33b"], ["HaMafkid", "33b", "44a"], ["HaSocher es HaUmanin", "75b", "83a"]]);
  for (const t of TEXTS) assert.ok(existsSync(new URL(`${t.id}.json`, dir)), `${t.id} imported`);
  const index = read("index.json");
  assert.deepEqual(index.map(x => x.id), TEXTS.map(t => t.id));
  // Pesukim counts from the Masoretic text.
  assert.equal(read("bereishis-1.json").segments.length, 31);
  assert.equal(read("shemos-20.json").segments.length, 23);
  assert.equal(read("bereishis-50.json").segments.length, 26);
  const books = read("books.json");
  assert.deepEqual(books, bookCatalog());
  assert.ok(books.every(b => b.chapters.every(c => c.texts.every(x => index.some(i => i.id === x.id)))), "every picker entry is in the library");
});

test("Hebrew numbers for perakim and dapim", () => {
  assert.deepEqual([1, 9, 10, 15, 16, 21, 24, 44, 50, 83].map(hebNum), ["א", "ט", "י", "טו", "טז", "כא", "כד", "מד", "נ", "פג"]);
  assert.equal(read("bava-metzia-21a.json").heTitle, "בבא מציעא כא.");
  assert.equal(read("bava-metzia-33b.json").heTitle, "בבא מציעא לג:");
});

test("import cleaning keeps a paseq on its word instead of leaving &thinsp; in the text", () => {
  assert.equal(clean("אֱלֹהִ֤ים&thinsp;׀&thinsp;לָאוֹר֙"), "אֱלֹהִ֤ים׀ לָאוֹר֙");
  const t = read("bereishis-1.json");
  assert.ok(t.segments.every(s => !s.he.includes("&")), "no HTML entities left");
});

test("line by line: Chumash splits at the dividing trope, Mishnah and Gemara at punctuation, and keeps every word", () => {
  const b = read("bereishis-1.json");
  const show = (he, kind) => phrases(he, kind).map(([a, e]) => words(he).slice(a, e + 1).join(" "));
  assert.deepEqual(show(b.segments[0].he, "chumash").map(x => x.split(" ").length), [3, 4]);
  assert.equal(show(b.segments[1].he, "chumash").length, 4);
  for (const file of ["bereishis-1.json", "shemos-20.json", "mishnah-shabbos-1.json", "bava-metzia-21a.json"]) {
    const t = read(file);
    for (const s of t.segments) {
      const ps = phrases(s.he, t.kind), n = words(s.he).length;
      assert.equal(ps[0][0], 0); assert.equal(ps.at(-1)[1], n - 1, `${file} ${s.n} ends with the last word`);
      ps.forEach((p, i) => i && assert.equal(p[0], ps[i - 1][1] + 1, "no gaps or overlaps"));
      assert.ok(ps.every(([a, e]) => e - a + 1 <= 12 || t.kind !== "chumash"), "lines stay short");
    }
  }
  const g = read("bava-metzia-21a.json");
  assert.ok(show(g.segments[1].he, "gemara").every(line => /[.,:;?!–]$/.test(line) || line === show(g.segments[1].he, "gemara").at(-1)));
});

test("text layout options: one column by default, older assignments keep their translation setting", () => {
  assert.deepEqual(textOptions({}), {layout: "column", translation: "hidden"});
  assert.deepEqual(textOptions({show_translation: true}), {layout: "column", translation: "shown"});
  assert.deepEqual(textOptions({layout: "lines", translation: "fill"}), {layout: "lines", translation: "fill"});
  assert.deepEqual(textOptions({layout: "sideways", translation: "maybe"}), {layout: "column", translation: "hidden"});
});

test("the sample assignments point at whole perakim and amudim that exist", () => {
  const seed = fictionalSeed(Date.parse("2026-11-28"));
  for (const a of seed.assignments.filter(x => x.source?.kind === "text")) {
    const t = read(`${a.source.text_id}.json`);
    assert.ok(a.source.to < t.segments.length, a.id);
  }
  const amdat = seed.assignments.find(a => a.id === "as-amdat");
  assert.match(bare(read("mishnah-shabbos-1.json").segments[amdat.source.from].he), /^בית שמאי אומרים אין שורין/);
  // Word ids in the Bereishis keys still point at the same words.
  const ids = wordList(read("bereishis-1.json"), 0, 2);
  assert.ok(ids.some(w => w.id === "0:6"));
});

test("smart import finds the perek or daf a worksheet is about", () => {
  assert.equal(suggestText("Shemos 12:3 questions"), "shemos-12");
  assert.equal(suggestText("Mishnah Shabbos 2:1"), "mishnah-shabbos-2");
  assert.equal(suggestText("Rosh Hashana 3"), "mishnah-rosh-hashana-3");
  assert.equal(suggestText("Bava Metzia 22b"), "bava-metzia-22b");
  assert.equal(suggestText("Berachos 2a"), "berachos-2a");
  assert.equal(suggestText("Bava Metzia 50a", [{id: "bava-metzia-21a"}]), null, "only texts that are in the library");
});

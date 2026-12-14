// Make an assignment, Chumash: the slim top line, Chumash first, the pesukim chooser that remembers where the teacher is up
// to (drafts count), the Chumash look, the question grid, questions set for pesukim, and one pasuk at a time for a boy.
// Local preview with fictional data only.
// Run: node scripts/classroom-browser-chumash.mjs [base URL of the preview] (screenshots go to ./classroom-shots)
import {chromium} from "playwright-core";
import {mkdirSync} from "node:fs";
const root = process.argv[2] || "http://localhost:8001/";
const base = new URL("classroom/index.html", root).href;
const shots = "classroom-shots"; mkdirSync(shots, {recursive: true});
const browser = await chromium.launch({channel: "chrome"});
const page = await (await browser.newContext({viewport: {width: 1440, height: 950}})).newPage();
const errors = []; page.on("pageerror", e => errors.push(e.message));
page.on("dialog", d => d.accept());
let failed = 0;
const check = (ok, msg) => { if (!ok) failed++; console.log((ok ? "ok   " : "FAIL ") + msg); };
const shot = name => page.screenshot({path: `${shots}/chumash-${name}.png`});
const as = async (who, hash) => { await page.goto(`${base}?as=${who}#/home`); await page.waitForSelector("#view > *"); await page.goto(`${base}?as=${who}${hash}`); await page.waitForSelector("#view > *"); await page.waitForTimeout(400); };
// Shemos 4 in the pesukim chooser.
async function chooseShemos4() {
  await page.click("button.source[data-kind=text]");
  await page.waitForSelector("dialog select[name=book]");
  await page.evaluate(async () => {
    const books = await (await fetch("./texts/books.json")).json();
    const f = document.querySelector("dialog form"), b = books.find(x => x.key === "shemos" || x.chapters.some(c => c.texts.some(y => y.id === "shemos-4")));
    f.elements.book.value = b.key; f.elements.book.dispatchEvent(new Event("change"));
    f.elements.chapter.value = String(b.chapters.findIndex(c => c.texts.some(y => y.id === "shemos-4"))); f.elements.chapter.dispatchEvent(new Event("change"));
  });
  await page.waitForFunction(() => document.querySelectorAll("dialog [data-grid] .pk").length > 20);
}

await page.goto(base); await page.waitForSelector("#view > *");
await page.evaluate(() => localStorage.clear());

// 1. Before the material: Chumash is the big first choice; no Mishnayos or Gemara.
await as("teacher-a", "#/make?fresh=1");
const tiles = await page.$$eval("#material .source", l => l.map(x => x.className + "|" + x.textContent.trim().replace(/\s+/g, " ")));
check(/big/.test(tiles[0]) && /^[^|]*\|\S* ?Chumash/.test(tiles[0]) && !tiles.some(t => /Mishnayos|Gemara/.test(t)), "Chumash is the big first choice, no Mishnayos or Gemara: " + tiles[0].split("|")[1].slice(0, 40));
check(await page.locator(".builder-bar #title").count() === 1 && await page.locator(".builder-main > .fields").count() === 0, "the name is on the slim top line (no separate Title box)");
await shot("1-empty");

// 2. First assignment on the perek: pesukim 1–4.
await page.fill("#title", "Shemos 4 part 1 (browser check)");
await chooseShemos4();
await page.click("dialog [data-pk='0']"); await page.click("dialog [data-pk='3']");
check(/Use pesukim 1–4/.test(await page.textContent("dialog button[value=ok]")), "tap the first and the last pasuk: Use pesukim 1–4");
await page.click("dialog button[value=ok]");
await page.waitForSelector("#sheet .text-page .w");
await page.waitForTimeout(900);
check(await page.locator("#sheet .text-page.look-chumash .ch-he .seg").count() === 4 && await page.locator("#sheet .ch-en").count() === 0, "it looks like a Chumash: 4 pesukim run together, no translation by default");
check(/Shemos 4 · pesukim 1–4/.test(await page.textContent("#src-tag")), "the top line shows the pesukim: " + (await page.textContent("#src-tag")).trim());
check(await page.locator(".mat-rail #rail-pesukim").count() === 1 && await page.locator(".mat-rail #spot").count() === 1 && await page.locator(".mat-rail [data-fit]").count() === 1, "the material's buttons are in the rail beside it");
await page.click("#save"); await page.waitForFunction(() => /Saved/.test(document.querySelector("#save-state")?.textContent));

// 3. The next assignment starts where the last one ended (it is a draft: drafts count).
await as("teacher-a", "#/make?fresh=1");
await page.fill("#title", "Shemos 4 part 2 (browser check)");
await chooseShemos4();
const upto = await page.textContent("dialog [data-upto]");
check(/You're up to pasuk 5/.test(upto) && /part 1/.test(upto), "the chooser remembers: " + upto.trim().slice(0, 90));
check(await page.locator("dialog .pk.done").count() === 4 && /Use pesukim 5–8/.test(await page.textContent("dialog button[value=ok]")), "pesukim 1–4 show as done; the next 4 (5–8) are chosen");
await shot("2-pesukim");
await page.click("dialog button[value=ok]");
await page.waitForSelector("#sheet .text-page .w"); await page.waitForTimeout(900);
check(await page.locator("#sheet .ch-he .seg").count() === 4 && await page.getAttribute("#sheet .ch-he .seg", "data-seg") === "4", "only pesukim 5–8 are in the assignment");
check(await page.locator(".perek-bar i.done").count() === 4 && await page.locator(".perek-bar i.now").count() === 4, "the perek bar: 4 done, 4 now");

// 4. Settings: one pasuk at a time.
await page.click("#instr-toggle");
await page.check("#step-pasuk");
await page.click("#instr-done");
check(/one pasuk at a time/.test(await page.textContent("#instr-toggle")), "Settings: one pasuk at a time is on");

// 5. The question grid: Chumash kinds only, the main ones and More.
const main = await page.$$eval(".add-item > .qt-grid [data-add]", l => l.map(b => b.dataset.add));
const more = await page.$$eval(".more-types [data-add]", l => l.map(b => b.dataset.add));
check(main.length === 8 && main.includes("trope") && main.includes("rashi"), "8 main question types: " + main.join(", "));
check(more.length > 0 && ![...main, ...more].some(k => k === "amdat" || k === "flowchart"), "the rest under More, no Mishna or Gemara types: " + more.join(", "));
// Trope for pesukim 5 and 6, one question for each pasuk.
await page.click(".add-item [data-add=trope]");
await page.waitForSelector(".pk-choose");
check(await page.isChecked(".pk-choose [data-pick-each]"), "one question for each pasuk is ticked (one pasuk at a time is on)");
await page.click(".pk-choose [data-pick-seg='6']"); await page.click(".pk-choose [data-pick-seg='7']");
check(/Add for pesukim 5–6/.test(await page.textContent(".pk-choose [data-pick-add]")), "the teacher chooses pesukim 5 and 6");
await shot("3-which-pesukim");
await page.click(".pk-choose [data-pick-add]");
await page.waitForTimeout(500);
const its = await page.evaluate(() => window.SchoolClassroom?.data ? null : null);
const labels = await page.$$eval(".items-editor .item .seg-label", l => l.map(x => x.textContent));
check(labels.join() === "pasuk 5,pasuk 6", "two trope questions, one for each pasuk: " + labels.join(" | "));
// The key of each from the trope marks: only its own pasuk.
for (const n of [1, 2]) {
  const card = page.locator(".items-editor .item").nth(n - 1);
  if (await card.locator("[data-fold]").first().getAttribute("aria-expanded") === "false") await card.locator("[data-fold-title]").click();
  await page.locator(".items-editor .item").nth(n - 1).locator("[data-suggest-trope]").click();
  await page.waitForTimeout(400);
}
await page.waitForTimeout(1200); // the builder saves a moment after a change
const keys = await page.evaluate(async () => {
  const {data, ctx} = window.SchoolClassroom;
  const list = await data.library(ctx.viewer, {folderId: "all"});
  const a = list.find(r => r.assignment.title.startsWith("Shemos 4 part 2"))?.assignment;
  return a ? a.items.map(i => (i.segs ?? []).join() + ":" + (i.key?.stops ?? []).map(w => w.split(":")[0]).join(",")) : ["not found among: " + list.map(r => r.assignment.title).join(" / ")];
});
check(keys.length === 2 && keys.every(k => { const [s, st] = k.split(":"); return st && st.split(",").every(x => x === s); }), "each key has stops only in its own pasuk: " + keys.join(" | "));
// The answers marked for question 1 stay on the text while the teacher marks question 2; the eye and "Only the question
// I'm on" hide them.
const under = () => page.$$eval("#sheet .w.stop-under", l => l.map(w => w.dataset.w.split(":")[0]));
const card2 = page.locator(".items-editor .item").nth(1);
if (await card2.locator("[data-cat=stop]").count() === 0) await card2.locator("[data-fold]").first().click();
await page.locator(".items-editor .item").nth(1).locator("[data-cat=stop]").click(); await page.waitForTimeout(300);
let u = await under();
check(u.length > 0 && u.every(s => s === "4") && await page.locator("#sheet .w.stop:not(.stop-under)").count() > 0, `marking question 2: question 1's stops stay on the text, lighter (${u.length} in pasuk 5)`);
await page.screenshot({path: `${shots}/marks-1-teacher-stay.png`});
await page.locator(".items-editor .item").first().locator("[data-eye]").click(); await page.waitForTimeout(200);
check((await under()).length === 0 && await page.locator(".items-editor .item").first().locator("[data-eye].off").count() === 1, "its eye hides question 1's marks");
await page.locator(".items-editor .item").first().locator("[data-eye]").click(); await page.waitForTimeout(200);
check((await under()).length > 0, "and shows them again");
await page.click(".items-editor .marks-bar [data-marks=only]"); await page.waitForTimeout(200);
check((await under()).length === 0 && await page.locator("#sheet .w.stop:not(.stop-under)").count() > 0, "Only the question I'm on: the others are hidden, question 2's own stops still show");
await page.click(".items-editor .marks-bar [data-marks=all]"); await page.waitForTimeout(200);
// A wordbox: the teacher sees the real wordbox and edits the answer in it.
await page.click(".add-item [data-add=wordbox]"); await page.waitForTimeout(300);
const wbCard = page.locator(".items-editor .item").last();
await wbCard.locator("[data-cat=pick]").click();
await page.evaluate(() => { const ws = [...document.querySelectorAll('#sheet .w[data-w^="4:"]')]; (ws.find(w => w.textContent.trim().length > 4) ?? ws[1]).click(); });
await page.waitForSelector(".items-editor .wb-key"); await page.waitForTimeout(300);
const nParts = async () => page.locator(".items-editor .wb-key .wb-kslot").count();
const p0 = await nParts();
await page.locator(".items-editor .wb-key .wb-cut").first().click(); await page.waitForTimeout(300);
const p1 = await nParts();
await page.locator(".items-editor .wb-key .wb-join").first().click(); await page.waitForTimeout(300);
const p2 = await nParts();
check(p0 >= 1 && p1 === p0 + 1 && p2 === p0, `the wordbox shows its parts; split one (${p0} → ${p1}), join them back (${p2})`);
await page.fill(".items-editor .wb-key .wb-3 input >> nth=0", "and");
await page.fill(".items-editor .wb-key .wb-4 input", "and he said");
await page.waitForTimeout(1200);
const wbKey = await page.evaluate(async () => { const {data, ctx} = window.SchoolClassroom; const list = await data.library(ctx.viewer, {folderId: "all"});
  const it = list.find(r => r.assignment.title.startsWith("Shemos 4 part 2")).assignment.items.find(i => i.type === "wordbox"); const b = it.key.boxes[0];
  return {parts: b.parts.length, m0: b.meanings[0], whole: b.whole, count: it.config.words[0].count}; });
check(wbKey.m0 === "and" && wbKey.whole === "and he said" && wbKey.parts === p0 && wbKey.count === p0, "the answer is saved from the wordbox: " + JSON.stringify(wbKey));
await page.screenshot({path: `${shots}/chumash-3b-wordbox.png`});
await wbCard.locator("[data-del]").click(); await page.waitForTimeout(300);
// A typed question for the whole passage.
await page.click(".add-item [data-add=typed]");
await page.waitForTimeout(300);
await page.fill(".items-editor .item:last-of-type [data-prompt]", "What sign did Hashem give with Moshe's hand?");
// Adding the typed question folded the trope group to one line.
check(await page.locator(".q-group-head:not(.open)").count() === 1 && await page.locator(".items-editor .item.in-group").count() === 0, "the two trope questions fold to one line: " + (await page.textContent(".q-group-head")).trim().replace(/\s+/g, " "));
await page.click(".q-group-head [data-group-fold]");
check(await page.locator(".items-editor .item.in-group").count() === 2, "tap the group: its two questions open");
await page.click(".q-group-head [data-group-fold]");
// The questions scroll on their own; the pesukim stay on screen.
for (let i = 0; i < 4; i++) { await page.click(".add-item [data-add=typed]"); await page.waitForTimeout(150); }
const sc = await page.evaluate(() => { const s = document.querySelector(".builder-side"); s.scrollTop = s.scrollHeight; window.scrollTo(0, 0);
  const he = document.querySelector("#sheet .ch-he").getBoundingClientRect(); return {own: s.scrollHeight > s.clientHeight, scrolled: s.scrollTop > 0, pageTop: window.scrollY, textOn: he.top >= 0 && he.top < innerHeight}; });
check(sc.own && sc.scrolled && sc.pageTop === 0 && sc.textOn, "the questions scroll on their own; the pesukim stay on screen " + JSON.stringify(sc));
await shot("4-builder");
// Remove the extra typed questions again.
page.removeAllListeners("dialog"); page.on("dialog", d => d.accept());
for (let i = 0; i < 4; i++) { await page.locator(".items-editor .item [data-del]").last().click(); await page.waitForTimeout(150); }

// 6. Assign to the fictional Gimmel class.
await page.click("#assign"); await page.waitForSelector("#assign-form");
await page.check("input[name=class][value=demo-gimmel]");
await page.click("#go"); await page.waitForSelector("#recent .recent");

// 7. A boy: one pasuk at a time.
await as("student-gimmel-01", "#/home");
await page.click(".recent:has-text('Shemos 4 part 2')");
await page.waitForSelector("#sheet .text-page .w"); await page.waitForTimeout(1200);
check(/you are on pasuk 5/.test(await page.textContent("[data-step-note]")), "the boy is on pasuk 5: " + (await page.textContent("[data-step-note]")).trim());
const lockedNow = await page.$$eval(".items .item", l => l.map(x => x.classList.contains("locked")));
check(lockedNow.join() === "false,true,false", "the pasuk 6 question is closed; the typed question is open");
check(await page.locator("#sheet .ch-he .seg.locked-seg").count() === 3, "pesukim 6–8 are closed on the text");
await page.screenshot({path: `${shots}/chumash-5-boy-pasuk5.png`});
// He tries to mark a stop in pasuk 6 with the pasuk 5 question: it does not count.
const q1 = page.locator(".items .item").first();
await q1.locator("[data-cat=stop]").click();
await page.evaluate(() => document.querySelector('#sheet .w[data-w^="5:"]').click());
await page.waitForTimeout(300);
check(/on pasuk 5/.test(await page.textContent("[data-step-note]")), "a stop outside the question's pasuk is not taken");
// A stop in pasuk 5: pasuk 6 opens.
await page.evaluate(() => { const ws = document.querySelectorAll('#sheet .w[data-w^="4:"]'); ws[ws.length - 1].click(); });
await page.waitForTimeout(500);
check(/on pasuk 6/.test(await page.textContent("[data-step-note]")), "after he marks pasuk 5, pasuk 6 opens: " + (await page.textContent("[data-step-note]")).trim());
check(await page.locator(".items .item.locked").count() === 0 && await page.locator("#sheet .ch-he .seg.locked-seg").count() === 2, "the pasuk 6 question and pasuk 6 open; 7–8 stay closed");
await page.screenshot({path: `${shots}/chumash-6-boy-pasuk6.png`});
// The boy goes on to the pasuk 6 question: his stop in pasuk 5 stays on the text.
await page.locator(".items .item").nth(1).locator("[data-cat=stop]").click(); await page.waitForTimeout(300);
const boyUnder = await page.$$eval("#sheet .w.stop-under", l => l.map(w => w.dataset.w));
check(boyUnder.length === 1 && boyUnder[0].startsWith("4:"), "on the next question, his pasuk 5 stop stays on the text: " + boyUnder.join());
await page.screenshot({path: `${shots}/marks-2-boy-stay.png`});

// 8. A teacher's own PDF (a fictional sample worksheet): upload it and put questions beside it.
await as("teacher-a", "#/make?fresh=1");
await page.setInputFiles("input[data-kind=pdf]", new URL("../classroom/samples/sample-worksheet.pdf", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"));
await page.waitForSelector("#sheet canvas.pdf-page"); await page.waitForTimeout(800);
const pdfMain = await page.$$eval(".add-item > .qt-grid [data-add]", l => l.map(b => b.dataset.add));
check(pdfMain.includes("typed") && pdfMain.includes("choice"), "upload a PDF: it shows, with question types for it: " + pdfMain.join(", "));
await page.click(".add-item [data-add=typed]"); await page.waitForTimeout(300);
await page.fill(".items-editor .item:last-of-type [data-prompt]", "Answer question 1 from the worksheet.");
await shot("7-pdf");

// 9. The name in Hebrew; it follows new pesukim. The text scrolls with the page. "My trope" on the teacher's account.
await as("teacher-a", "#/make?fresh=1");
await chooseShemos4();
await page.click("dialog [data-next=all]");
await page.click("dialog button[value=ok]"); await page.waitForSelector("#sheet .text-page .w"); await page.waitForTimeout(900);
const name1 = await page.inputValue("#title");
check(/^שמות ד, [א-ת]+–[א-ת]+$/.test(name1), "the name is in Hebrew, with Hebrew numbers: " + name1);
// The whole rest of the perek is long: the page scrolls over the text (the text has no scroll of its own).
const sc2 = await page.evaluate(() => { const w = document.querySelector("#sheet-window"); return {own: w.scrollHeight > w.clientHeight + 2, pageLong: document.documentElement.scrollHeight > innerHeight}; });
const box = await page.locator("#sheet .text-page").boundingBox();
await page.mouse.move(box.x + box.width / 2, Math.min(box.y + 200, 800)); await page.mouse.wheel(0, 600); await page.waitForTimeout(400);
const y = await page.evaluate(() => scrollY);
check(!sc2.own && sc2.pageLong && y > 0, `scrolling on the text scrolls the whole page (${y}px)`);
await page.evaluate(() => scrollTo(0, 0));
await page.click("#src-pesukim"); await page.waitForSelector("dialog [data-grid] .pk");
await page.click("dialog [data-pk='0']"); await page.click("dialog [data-pk='2']");
await page.click("dialog button[value=ok]"); await page.waitForTimeout(900);
check(await page.inputValue("#title") === "שמות ד, א–ג", "new pesukim: the name follows them: " + await page.inputValue("#title"));
// My trope: only etnachta (and sof pasuk). Saved on the account; the next trope question uses it.
await page.click(".add-item [data-add=trope]"); await page.click(".pk-choose [data-pick-add]"); await page.waitForTimeout(400);
await page.click(".items-editor [data-trope-settings]"); await page.waitForSelector("dialog .trope-marks");
for (const c of await page.$$("dialog .trope-marks input")) if (await c.isChecked()) await c.uncheck();
await page.check("dialog .trope-marks input[value=etnachta]");
await page.click("dialog button[value=ok]"); await page.waitForTimeout(500);
await page.click(".items-editor [data-suggest-trope]"); await page.waitForTimeout(1200);
const tk = await page.evaluate(async () => { const {data, ctx} = window.SchoolClassroom; const s = await data.teacherSettings(ctx.viewer);
  const l = await data.library(ctx.viewer, {folderId: "all"}); const a = l.find(r => r.assignment.title === "שמות ד, א–ג")?.assignment; const it = a?.items.find(i => i.type === "trope");
  return {account: s.trope_marks, level: it?.config.level, stops: it?.key.stops.length}; });
check(tk.account?.join() === "etnachta" && tk.level === "mine" && tk.stops > 0 && tk.stops <= 6, "My trope saved on the account; the key has only etnachta and sof pasuk stops: " + JSON.stringify(tk));
const subtle = await page.evaluate(() => { const w = document.querySelector("#sheet .w.stop"); return w ? getComputedStyle(w, "::after").content : null; });
check(subtle === '""' || subtle === "none" || subtle === "", "a stop is a small bar, not a big sign: " + subtle);
await page.screenshot({path: `${shots}/chumash-8-my-trope.png`});
await page.click(".add-item [data-add=trope]"); await page.click(".pk-choose [data-pick-add]"); await page.waitForTimeout(400);
check(await page.$eval(".items-editor .item:last-of-type [data-c=level]", s => s.value) === "mine", "a new trope question uses My trope");

console.log(errors.length ? "page errors: " + errors.join(" | ") : "no page errors");
console.log(failed ? `${failed} FAILED` : "all passed");
await browser.close();

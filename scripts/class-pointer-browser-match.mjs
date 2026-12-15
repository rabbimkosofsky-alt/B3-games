// Match translations live: the teacher picks words and writes their translations; each boy matches them; kept as the Classroom's Match translations.
// Local preview, fictional sign-in and fictional Classroom data only.
// Run: node scripts/class-pointer-browser-match.mjs [base URL of the preview] (screenshots go to ./class-pointer-shots)
import {chromium} from "playwright-core";
import {mkdirSync} from "node:fs";
const root = process.argv[2] || "http://localhost:8001/";
const base = new URL("class-pointer-prototype/classroom.html", root).href, classroom = new URL("classroom/index.html", root).href;
const shots = "class-pointer-shots"; mkdirSync(shots, {recursive: true});
const browser = await chromium.launch({channel: "chrome"});
const ctx = await browser.newContext({viewport: {width: 1500, height: 900}});
const page = await ctx.newPage();
const logs = []; page.on("pageerror", e => logs.push("T " + e.message));
page.on("dialog", d => d.accept());
const check = (ok, msg) => console.log((ok ? "ok   " : "FAIL ") + msg);
const shot = async (p, name) => { await p.bringToFront(); await p.waitForTimeout(400); await p.screenshot({path: `${shots}/match-${name}.png`}); };
const wordPoint = (p, id) => p.evaluate(id => { const f = document.querySelector("#stage iframe.lesson-webpage"), r = f.getBoundingClientRect(), k = r.width / f.offsetWidth; const w = f.contentDocument.querySelector('.w[data-w="' + id + '"]').getBoundingClientRect(); return {x: r.left + (w.left + w.width / 2) * k, y: r.top + (w.top + w.height / 2) * k}; }, id);
const tap = async (p, id) => { const pt = await wordPoint(p, id); await p.mouse.click(pt.x, pt.y); await p.waitForTimeout(300); };
const count = (p, sel) => p.evaluate(sel => document.querySelector("#stage iframe.lesson-webpage")?.contentDocument?.querySelectorAll(sel).length ?? -1, sel);
async function showNow(page) {
  await page.waitForFunction(() => document.getElementById("cpTextPanel") && window.ClassPointerPdf?.isOpen?.() && document.querySelector('#fttAnnotate .fa-act[data-action="quick-stop"].fa-go'), null, {timeout: 30000});
  await page.waitForTimeout(400);
  await page.click('#fttAnnotate .fa-act[data-action="quick-stop"].fa-go');
  await page.waitForFunction(() => window.ClassPointerPdf?.isBoardShared?.(), null, {timeout: 10000});
}

await page.goto(classroom); await page.waitForSelector("#viewer");
await page.evaluate(() => localStorage.clear());
await page.goto(base + "?dashboard=teacher");
await page.waitForFunction(() => document.querySelector("#joinLink")?.value, null, {timeout: 30000});
const room = new URL(await page.inputValue("#joinLink")).searchParams.get("room");
const stu = await ctx.newPage(); stu.on("pageerror", e => logs.push("S " + e.message));
await stu.goto(`${base}?dashboard=student&room=${room}&student=2`);
await stu.waitForFunction(() => /Admitted|connected/i.test(document.querySelector("#connectionStatus")?.textContent || ""), null, {timeout: 30000});
await page.bringToFront();
await page.click('.cp-source-tile[data-source="openTextLesson"]');
await page.selectOption(".cp-text-dialog select[name=book]", "shemos");
await page.fill(".cp-text-dialog input[name=chapter]", "4");
await page.fill(".cp-text-dialog input[name=from]", "1"); await page.fill(".cp-text-dialog input[name=to]", "2");
await page.click(".cp-text-dialog button.primary");
await showNow(page);
await page.waitForTimeout(800);
await page.click('#cpTextPanel [data-go="questions"]');
await page.waitForSelector("#cpQPanel");
await page.$eval("#cpQPanel .cp-qt-more", d => { d.open = true; }); // More types
await page.click('#cpQPanel input[name="cpQKind"][value="match"] + span');
// Three words: tap a word twice for just that word.
for (const [id, text] of [["0:0", "answered"], ["0:1", "Moshe"], ["0:2", "and said"]]) {
  await page.click('#cpQPanel [data-q="pick-pair"]'); await tap(page, id); await tap(page, id);
  await page.fill('#cpQPanel [data-q="pair-text"]', text); await page.click('#cpQPanel [data-q="pair-add"]');
}
check(await page.locator("#cpQPanel .cp-q-pairs li").count() === 3, "the teacher picks three words and writes their translations");
await page.click('#cpQPanel [data-q="ask"]');
check(/→ answered/.test(await page.textContent("#cpQPanel .cp-q-list")) && /→ and said/.test(await page.textContent("#cpQPanel .cp-q-list")), "the teacher sees the right matches");
await stu.waitForSelector("#cpQuestions .cp-q-match", {timeout: 10000}).catch(() => {});
await stu.bringToFront(); await stu.waitForTimeout(1500);
const rowsHe = await stu.$$eval("#cpQuestions .cp-q-matchrow .he", l => l.map(x => x.textContent.trim()));
check(rowsHe.length === 3 && rowsHe.every(t => /[א-ת]/.test(t)), "the boy gets the three words: " + rowsHe.join(" | "));
const opts = await stu.$$eval("#cpQuestions .cp-q-matchrow:first-child option", l => l.slice(1).map(x => x.textContent));
check(opts.length === 3 && opts.sort().join() === "Moshe,and said,answered", "each with the three translations to choose from");
check(await stu.evaluate(() => document.querySelector("#stage iframe.lesson-webpage").contentDocument.querySelectorAll(".w.cp-q-anchor").length) === 3, "the three words are outlined on the text");
// Two right, the last two swapped: one right.
const pickOpt = async (i, label) => { const sel = stu.locator("#cpQuestions .cp-q-matchrow select").nth(i); await sel.selectOption({label}); await stu.waitForTimeout(200); };
await pickOpt(0, "answered"); await pickOpt(1, "and said"); await pickOpt(2, "Moshe");
await page.bringToFront();
await page.waitForFunction(() => /3 of 3 matched · 1 right/.test(document.querySelector("#cpQPanel .cp-q-list")?.textContent || ""), null, {timeout: 8000}).catch(() => {});
check(/3 of 3 matched · 1 right/.test(await page.textContent("#cpQPanel .cp-q-list")), "the teacher sees: 3 of 3 matched, 1 right");
await page.click('#cpQPanel [data-q="show"]');
await stu.waitForFunction(() => document.querySelectorAll("#cpQuestions .cp-q-matchrow.wrong").length === 2, null, {timeout: 8000}).catch(() => {});
check(await stu.locator("#cpQuestions .cp-q-matchrow.right").count() === 1 && await stu.locator("#cpQuestions .cp-q-matchrow.wrong").count() === 2, "Show the answer: he sees which are right and which are not");
await shot(stu, "1-student");
await page.click('#cpQPanel [data-q="assign"]');
await page.waitForSelector(".cp-assign-dialog [data-pick]", {timeout: 20000});
await page.click('.cp-assign-dialog button[value="keep"]');
await page.waitForSelector(".cp-assign-done", {timeout: 15000});
const it = await page.evaluate(async () => { const {data} = await import(new URL("../classroom/setup.mjs", location.href).href); const v = await data.profile("teacher-a"); const list = await data.library(v, {teacherId: "teacher-a", folderId: null}); const a = list.map(r => r.assignment).find(x => /questions/.test(x.title)); return a ? a.items.map(i => i.type + ":" + i.key.pairs.map(p => p.word + "=" + p.label).join("+")) : []; });
check(it.join() === "match_translations:0:0=answered+0:1=Moshe+0:2=and said", "kept in the Classroom library as Match translations: " + it.join());
// Match pictures: the same, with an emoji for each word.
await page.click(".cp-assign-dialog [data-x]");
await page.click('#cpQPanel [data-q="remove"]');
await page.click('#cpQPanel input[name="pictures"], #cpQPanel [data-q="pictures"]');
for (const [id, text] of [["1:0", "🗣️"], ["1:5", "✋"]]) {
  await page.click('#cpQPanel [data-q="pick-pair"]'); await tap(page, id); await tap(page, id);
  await page.fill('#cpQPanel [data-q="pair-text"]', text); await page.click('#cpQPanel [data-q="pair-add"]');
}
await page.click('#cpQPanel [data-q="ask"]');
check(/Match pictures/.test(await page.textContent("#cpQPanel .cp-q-list")), "Pictures instead of translations: asked as Match pictures");
await stu.bringToFront();
await stu.waitForSelector("#cpQuestions .cp-q-match.pics", {timeout: 10000}).catch(() => {});
const pics = await stu.$$eval("#cpQuestions .cp-q-match.pics .cp-q-matchrow:first-child option", l => l.slice(1).map(x => x.textContent).sort().join(" "));
check(pics === ["🗣️", "✋"].sort().join(" "), "the boy chooses a picture for each word: " + pics);
await shot(stu, "2-pictures");
await page.bringToFront();
await page.click('#cpQPanel [data-q="assign"]');
await page.waitForSelector(".cp-assign-dialog [data-pick]", {timeout: 20000});
await page.click('.cp-assign-dialog button[value="keep"]');
await page.waitForSelector(".cp-assign-done", {timeout: 15000});
const it2 = await page.evaluate(async () => { const {data} = await import(new URL("../classroom/setup.mjs", location.href).href); const v = await data.profile("teacher-a"); const list = await data.library(v, {teacherId: "teacher-a", folderId: null}); return list.map(r => r.assignment).flatMap(a => a.items.map(i => i.type)); });
check(it2.includes("match_pictures"), "kept in the Classroom library as Match pictures");
console.log(logs.join("\n"));
await browser.close();

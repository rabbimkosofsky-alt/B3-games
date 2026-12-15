// Wordboxes live: the teacher taps words on the text and checks their parts; a boy builds the parts from letter tiles
// and writes the meanings; the teacher marks it and shows the answer; kept as the Classroom's Wordboxes. A worksheet's
// wordbox question goes to Ask a question to finish.
// Local preview, fictional sign-in and fictional Classroom data only.
// Run: node scripts/class-pointer-browser-wordbox.mjs [base URL of the preview] (screenshots go to ./class-pointer-shots)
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
const shot = async (p, name) => { await p.bringToFront(); await p.waitForTimeout(400); await p.screenshot({path: `${shots}/wordbox-${name}.png`}); };
const wordPoint = (p, id) => p.evaluate(id => { const f = document.querySelector("#stage iframe.lesson-webpage"), r = f.getBoundingClientRect(), k = r.width / f.offsetWidth; const w = f.contentDocument.querySelector('.w[data-w="' + id + '"]').getBoundingClientRect(); return {x: r.left + (w.left + w.width / 2) * k, y: r.top + (w.top + w.height / 2) * k}; }, id);
const tap = async (p, id) => { const pt = await wordPoint(p, id); await p.mouse.click(pt.x, pt.y); await p.waitForTimeout(300); };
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
await page.click('#cpQPanel input[name="cpQKind"][value="wordbox"] + span');
// Shemos 4:1 וַיַּעַן מֹשֶׁה וַיֹּאמֶר: the first and third words.
await page.click('#cpQPanel [data-q="pick-wb"]');
await tap(page, "0:0"); await tap(page, "0:2"); await tap(page, "0:1"); await tap(page, "0:1");
await page.click('#cpQPanel [data-q="pick-wb"]');
const noNik = t => t.replace(/[֑-ׇ]/g, "");
const heads = await page.$$eval("#cpQPanel .cp-wbk .cp-wbk-word", l => l.map(x => x.textContent));
check(heads.length === 2, "the teacher taps two words (a third tapped twice is taken off); each shows as a real wordbox: " + heads.join(" | "));
const partsNow = () => page.$$eval("#cpQPanel .cp-wbk", l => l.map(x => [...x.querySelectorAll(".cp-wbk-slot")].map(s => s.textContent).join("|")));
check((await partsNow()).map(noNik).join(" / ") === "ו|יען / ו|יאמר", "the parts are guessed: " + (await partsNow()).map(noNik).join(" / "));
// Join the two parts of the second word with ⊕, then split it again between two letters.
await page.click('#cpQPanel .cp-wbk[data-i="1"] [data-q="wb-join"]');
check(noNik((await partsNow())[1]) === "ויאמר", "⊕ joins two parts into one: " + noNik((await partsNow())[1]));
await page.click('#cpQPanel .cp-wbk[data-i="1"] [data-q="wb-split"][data-at="1"]');
check(noNik((await partsNow())[1]) === "ו|יאמר", "tapping between two letters splits a part: " + noNik((await partsNow())[1]));
const mean = (i, p) => page.locator(`#cpQPanel [data-wb="meaning"][data-i="${i}"][data-p="${p}"]`), whole = i => page.locator(`#cpQPanel [data-wb="whole"][data-i="${i}"]`);
await mean(0, 0).fill("and"); await mean(0, 1).fill("answered"); await whole(0).fill("and he answered");
await mean(1, 0).fill("and"); await mean(1, 1).fill("said"); await whole(1).fill("and he said");
await shot(page, "1-teacher-compose");
await page.click('#cpQPanel [data-q="ask"]');
const qs = await page.evaluate(() => window.ClassPointerQuestions.list());
check(qs.length === 2 && qs.every(q => q.kind === "wordbox" && q.boxes.length === 1) && qs[0].group && qs[0].group === qs[1].group, "asked: one wordbox question for each word, made together");
check(/Wordbox × 2/.test(await page.textContent("#cpQPanel .cp-q-group-head")), "the two fold into one group line");
check(noNik(await page.textContent(`#cpQPanel .cp-q-item[data-qid="${qs[0].id}"] .cp-q-word`)) === "ויען", "each question is named by its word");
check(/ו | יען → and | answered · and he answered/.test(await page.textContent("#cpQPanel .cp-q-list")), "the teacher sees the parts and meanings");
await page.click('#cpQPanel [data-q="fold-group"]');
check(await page.locator("#cpQPanel .cp-q-group.folded .cp-q-item").count() === 0, "folded: the group is one line");
await page.click('#cpQPanel [data-q="fold-group"]');
await stu.bringToFront();
await stu.waitForSelector("#cpQuestions .cp-wb", {timeout: 10000}).catch(() => {});
await stu.waitForTimeout(1200);
check(await stu.locator("#cpQuestions .cp-wb").count() === 2 && await stu.locator("#cpQuestions .cp-q-card").count() === 2, "the boy gets two wordbox questions");
check(await stu.locator('#cpQuestions .cp-q-card:nth-child(1) .cp-wb[data-b="b1"] .cp-wb-tiles button').count() === 7 && await stu.locator('#cpQuestions .cp-q-card:nth-child(1) .cp-wb[data-b="b1"] .cp-wb-slot').count() === 2, "the first: two part boxes, and seven tiles (its four letters and three others)");
check(await stu.evaluate(() => document.querySelector("#stage iframe.lesson-webpage").contentDocument.querySelectorAll(".w.cp-q-anchor").length) === 2, "the two words are outlined on his text");
const tile = async (b, t) => { await stu.locator(`#cpQuestions .cp-wb[data-b="${b}"] .cp-wb-tiles button`, {hasText: t}).first().click(); await stu.waitForTimeout(150); };
await tile("b1", "ו");
await stu.locator('#cpQuestions .cp-q-card:nth-child(1) .cp-wb[data-b="b1"] .cp-wb-slot[data-i="1"]').click();
for (const t of ["י", "ע", "ן"]) await tile("b1", t);
// A letter put in by mistake is taken out again.
const wrongTile = await stu.locator('#cpQuestions .cp-q-card:nth-child(1) .cp-wb[data-b="b1"] .cp-wb-tiles button').first().textContent();
await tile("b1", wrongTile);
await stu.locator('#cpQuestions .cp-q-card:nth-child(1) .cp-wb[data-b="b1"] .cp-wb-slot[data-i="1"] .cp-wb-tile', {hasText: wrongTile}).click(); await stu.waitForTimeout(150);
const built = await stu.$$eval('#cpQuestions .cp-q-card:nth-child(1) .cp-wb[data-b="b1"] .cp-wb-slot', l => l.map(x => x.textContent.trim()));
check(built.join(" | ") === "ו | יען", "he builds ו | יען from the tiles (a wrong letter taken out again): " + built.join(" | "));
await stu.locator('#cpQuestions .cp-q-card:nth-child(1) .cp-wb[data-b="b1"] [data-a="wbmean"][data-i="0"]').fill("and");
await stu.locator('#cpQuestions .cp-q-card:nth-child(1) .cp-wb[data-b="b1"] [data-a="wbmean"][data-i="1"]').fill("answered");
await stu.locator('#cpQuestions .cp-q-card:nth-child(1) .cp-wb[data-b="b1"] [data-a="wbwhole"]').fill("and he answered");
await stu.waitForTimeout(900);
await shot(stu, "2-student");
await page.bringToFront();
await page.waitForFunction(() => /2 of 2 parts right/.test(document.querySelector("#cpQPanel .cp-q-list")?.textContent || ""), null, {timeout: 8000}).catch(() => {});
const row = await page.textContent(`#cpQPanel .cp-q-item[data-qid="${qs[0].id}"] .cp-q-row`);
check(/2 of 2 parts right: ו\|יען = and \| answered · and he answered/.test(row), "the teacher sees his work: " + row.replace(/\s+/g, " ").trim());
await page.click(`#cpQPanel .cp-q-item[data-qid="${qs[0].id}"] [data-q="tmark"][data-v="half"]`);
await page.click(`#cpQPanel .cp-q-item[data-qid="${qs[0].id}"] [data-q="show"]`);
await page.click(`#cpQPanel .cp-q-item[data-qid="${qs[1].id}"] [data-q="show"]`);
await stu.bringToFront();
await stu.waitForSelector("#cpQuestions .cp-q-tmark.half", {timeout: 8000}).catch(() => {});
// The second question's answer can come in the next message from the teacher.
await stu.waitForFunction(() => document.querySelectorAll("#cpQuestions .cp-wb-slot.wrong").length === 2, null, {timeout: 8000}).catch(() => {});
check(/Partly right/.test(await stu.textContent("#cpQuestions .cp-q-card:nth-child(1)")), "he sees the teacher's mark: ½ Partly right");
check(await stu.locator("#cpQuestions .cp-wb-slot.right").count() === 2 && await stu.locator("#cpQuestions .cp-wb-slot.wrong").count() === 2 && /ו \| יאמר → and \| said/.test(await stu.textContent("#cpQuestions .cp-q-card:nth-child(2)")),
  "Show the answer: his right parts are green, the empty ones red, and the answer is written under each word");
await shot(stu, "3-student-answer");
// Kept as the Classroom's Wordboxes.
await page.bringToFront();
await page.click('#cpQPanel [data-q="assign"]');
await page.waitForSelector(".cp-assign-dialog [data-pick]", {timeout: 20000});
await page.click('.cp-assign-dialog button[value="keep"]');
await page.waitForSelector(".cp-assign-done", {timeout: 15000});
const it = await page.evaluate(async () => { const {data} = await import(new URL("../classroom/setup.mjs", location.href).href); const v = await data.profile("teacher-a"); const list = await data.library(v, {teacherId: "teacher-a", folderId: null}); const a = list.map(r => r.assignment).find(x => /questions/.test(x.title)); return a ? a.items.map(i => i.type + ":" + i.key.boxes.map(b => b.word + "=" + b.parts.join("|") + "=" + b.meanings.join("|")).join("+")) : []; });
check(it.join() === "wordbox:0:0=ו|יען=and|answered,wordbox:0:2=ו|יאמר=and|said", "kept in the Classroom library as Wordboxes, one for each word: " + it.join());
await page.click(".cp-assign-dialog [data-x]");
// A worksheet's wordbox question: listed to finish; Finish puts it in Ask a question as a wordbox.
await page.click('#cpQPanel [data-q="from-pdf"]');
await page.fill(".cp-ws-dialog textarea[name=paste]", "1. Break each word into its prefix and root.\n2. Why was Moshe worried?");
await page.click('.cp-ws-dialog button[value="find"]');
await page.waitForSelector(".cp-ws-list li", {timeout: 15000});
const kinds = await page.$$eval(".cp-ws-list [data-kind]", l => l.map(x => x.value));
check(kinds[0] === "wordbox" && await page.locator('.cp-ws-list li[data-i="0"] [data-finish]').count() === 1, "a worksheet's wordbox question is a wordbox, listed to finish (" + kinds.join() + ")");
await page.click('.cp-ws-list li[data-i="0"] [data-finish]');
await page.waitForTimeout(400);
check(await page.$eval('#cpQPanel input[name="cpQKind"]:checked', x => x.value) === "wordbox" && /prefix and root/.test(await page.inputValue('#cpQPanel textarea[data-q="prompt"]')), "Finish puts it in Ask a question as a wordbox, with its wording");
console.log(logs.join("\n"));
await browser.close();

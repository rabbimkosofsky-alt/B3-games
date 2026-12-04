// Rashi live (Chumash): the teacher picks a Rashi on the pesukim (from Sefaria) and marks the answer on it; a boy marks
// its question and answer in his questions window; Show the answer; kept as the Classroom's Rashi. A worksheet's Rashi
// question goes to Ask a question to finish (to pick which Rashi).
// Local preview, fictional sign-in and fictional Classroom data only (the text and Rashi come from Sefaria).
// Run: node scripts/class-pointer-browser-rashi.mjs [base URL of the preview] (screenshots go to ./class-pointer-shots)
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
const shot = async (p, name) => { await p.bringToFront(); await p.waitForTimeout(400); await p.screenshot({path: `${shots}/rashi-${name}.png`}); };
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
await page.click('#cpQPanel input[name="cpQKind"][value="rashi"] + span');
await page.waitForSelector('#cpQPanel select[data-q="rashi"]', {timeout: 20000}).catch(() => {});
const opts = await page.$$eval('#cpQPanel select[data-q="rashi"] option', l => l.map(o => o.textContent));
check(opts.length >= 1 && /^Pasuk 2: מזה בידך/.test(opts[0]), "the Rashis on these pesukim come from Sefaria: " + opts.join(" | "));
check(/^מזה בידך\. לְכָךְ/.test(await page.textContent("#cpQPanel .cp-q-rashi-prev")), "the chosen Rashi is shown");
await shot(page, "1-teacher-pick");
await page.click('#cpQPanel [data-q="ask"]');
// The teacher marks the answer on the Rashi in the card: question = the first two words, answer 1 = the next four.
const tw = id => page.locator(`#cpQPanel .cp-q-item .cp-r-w[data-r="${id}"]`);
await page.click('#cpQPanel .cp-q-item [data-q="mark"]');
await tw("r:0").click(); await tw("r:1").click();
await page.click('#cpQPanel .cp-q-item [data-q="cat"][data-cat="answer1"]');
await tw("r:2").click(); await tw("r:5").click();
await page.click('#cpQPanel .cp-q-item [data-q="mark"]');
check(/Your marking: Question: מזה בידך\. · Answer 1: \S+ \S+ \S+ \S+,Mark the answer/.test(await page.textContent("#cpQPanel .cp-q-list")), "the teacher marks the answer on the Rashi");
await stu.bringToFront();
await stu.waitForSelector("#cpQuestions .cp-q-rashi", {timeout: 10000}).catch(() => {});
await stu.waitForTimeout(800);
check(/^מזה בידך. /.test((await stu.textContent("#cpQuestions .cp-q-rashi")).trim()), "the boy gets the Rashi in his questions window");
const sw = id => stu.locator(`#cpQuestions .cp-r-w[data-r="${id}"]`).first();
await stu.click('#cpQuestions [data-a="cat"][data-cat="question"]');
await sw("r:0").click(); await sw("r:1").click();
await stu.click('#cpQuestions [data-a="cat"][data-cat="answer1"]');
await sw("r:2").click(); await sw("r:4").click();
check(await sw("r:1").evaluate(e => getComputedStyle(e).backgroundColor) === "rgb(124, 58, 237)" && await sw("r:3").evaluate(e => getComputedStyle(e).backgroundColor) === "rgb(5, 150, 105)", "his marking is in the parts' colors");
await page.bringToFront();
await page.waitForFunction(() => /Demo Student 2Question: מזה בידך. · Answer 1/.test(document.querySelector("#cpQPanel .cp-q-list")?.textContent || ""), null, {timeout: 8000}).catch(() => {});
check(await page.locator("#cpQPanel .cp-q-row .cp-q-no").count() === 1, "the teacher sees his marking, not all right yet (one word short)");
await stu.bringToFront();
await sw("r:5").click(); await sw("r:5").click();
await page.bringToFront();
await page.waitForSelector("#cpQPanel .cp-q-row .cp-q-ok", {timeout: 8000}).catch(() => {});
check(await page.locator("#cpQPanel .cp-q-row .cp-q-ok").count() === 1, "once he adds the last word: ✓");
await page.click('#cpQPanel [data-q="show"]');
await stu.bringToFront();
await stu.waitForSelector("#cpQuestions .cp-q-ok", {timeout: 8000}).catch(() => {});
check(/All right/.test(await stu.textContent("#cpQuestions .cp-q-card")) && await stu.locator("#cpQuestions .cp-q-rashi").count() === 2, "Show the answer: ✓ All right, and the teacher's marking under his");
await shot(stu, "2-student");
await page.click('#cpQPanel [data-q="assign"]');
await page.waitForSelector(".cp-assign-dialog [data-pick]", {timeout: 20000});
await page.click('.cp-assign-dialog button[value="keep"]');
await page.waitForSelector(".cp-assign-done", {timeout: 15000});
const it = await page.evaluate(async () => { const {data} = await import(new URL("../classroom/setup.mjs", location.href).href); const v = await data.profile("teacher-a"); const list = await data.library(v, {teacherId: "teacher-a", folderId: null}); const a = list.map(r => r.assignment).find(x => /questions/.test(x.title)); return a ? a.items.map(i => i.type + ":" + i.config.comment + ":" + i.key.spans.map(s => s.cat + "=" + s.words.join(" ")).join("+")) : []; });
check(it.join() === "rashi:0:question=r:0 r:1+answer1=r:2 r:3 r:4 r:5", "kept in the Classroom library as Rashi: " + it.join());
await page.click(".cp-assign-dialog [data-x]");
await page.click('#cpQPanel [data-q="from-pdf"]');
await page.fill(".cp-ws-dialog textarea[name=paste]", "1. Mark Rashi's question, answer and proof.");
await page.click('.cp-ws-dialog button[value="find"]');
await page.waitForSelector(".cp-ws-list li", {timeout: 15000});
check(await page.inputValue('.cp-ws-list [data-kind]') === "rashi" && await page.locator(".cp-ws-list [data-finish]").count() === 1, "a worksheet's Rashi question is Rashi, to finish (pick which Rashi)");
console.log(logs.join("\n"));
await browser.close();

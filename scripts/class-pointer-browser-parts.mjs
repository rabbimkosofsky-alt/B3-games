// Stage 3a: "Quote and narration" and "Mark words" live on the text (teacher + one student), then sent as an assignment.
// Local preview, fictional sign-in and fictional Classroom data only.
// Run: node scripts/class-pointer-browser-parts.mjs [base URL of the preview] (screenshots go to ./class-pointer-shots)
import {chromium} from "playwright-core";
import {mkdirSync} from "node:fs";
// Which pesukim? starts with none chosen: choose all of them (when the question type has the chooser).
const chooseAll = async p => { const b = p.locator('#cpQPanel [data-q="pk-all"]'); if (await b.count() && /Choose all/.test(await b.textContent())) await b.click(); };
const root = process.argv[2] || "http://localhost:8001/";
const base = new URL("class-pointer-prototype/classroom.html", root).href, classroom = new URL("classroom/index.html", root).href;
const shots = "class-pointer-shots"; mkdirSync(shots, {recursive: true});
const browser = await chromium.launch({channel: "chrome"});
const ctx = await browser.newContext({viewport: {width: 1500, height: 900}});
const page = await ctx.newPage();
const logs = []; page.on("pageerror", e => logs.push("T " + e.message));
page.on("dialog", d => d.accept());
const check = (ok, msg) => console.log((ok ? "ok   " : "FAIL ") + msg);
const shot = async (p, name) => { await p.bringToFront(); await p.waitForTimeout(400); await p.screenshot({path: `${shots}/parts-${name}.png`}); };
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
const kinds = await page.$$eval('#cpQPanel input[name="cpQKind"]', x => x.map(i => i.value));
check(kinds.includes("quote") && kinds.includes("mark") && !kinds.includes("flow"), "Chumash: the kinds include Quote and narration and Mark words (no Shakla v'tarya): " + kinds.join(", "));
// 1. Quote and narration.
await page.click('#cpQPanel input[name="cpQKind"][value="quote"] + span');
await chooseAll(page); await page.click('#cpQPanel [data-q="ask"]');
// 2. Mark words.
await page.$eval("#cpQPanel .cp-qt-more", d => { d.open = true; }); // More types
await page.click('#cpQPanel input[name="cpQKind"][value="mark"] + span');
await page.fill('#cpQPanel textarea[data-q="prompt"]', "Mark the words Moshe says.");
await chooseAll(page); await page.click('#cpQPanel [data-q="ask"]');
await stu.waitForFunction(() => document.querySelectorAll("#cpQuestions .cp-q-card").length === 2, null, {timeout: 10000}).catch(() => {});
check((await stu.$$("#cpQuestions .cp-q-card")).length === 2, "the student gets both questions");
// The student: narration ויען משה ויאמר (0:0–0:2), the quote from והן (0:3–0:6); then marks לא־יאמינו לי (0:4–0:6).
await stu.bringToFront();
// The questions pane opens with a smooth scroll: let it settle before tapping words.
await stu.waitForTimeout(1500);
const card1 = stu.locator("#cpQuestions .cp-q-card").nth(0), card2 = stu.locator("#cpQuestions .cp-q-card").nth(1);
check(await card1.locator('[data-a="cat"]').count() === 2, "Quote and narration: two parts to pick from");
await card1.locator('[data-a="cat"][data-cat="narration"]').click(); await tap(stu, "0:0"); await tap(stu, "0:2");
await card1.locator('[data-a="cat"][data-cat="quote"]').click(); await tap(stu, "0:3"); await tap(stu, "0:6");
await card2.locator('[data-a="cat"]').click(); await tap(stu, "0:4"); await tap(stu, "0:6");
await stu.waitForTimeout(800);
check(await count(stu, ".w.cp-q-part") >= 7, "the boy sees his parts colored on the text (" + await count(stu, ".w.cp-q-part") + " words)");
check(/Quote/.test(await card1.textContent()) && /Narration/.test(await card1.textContent()), "and listed in the card");
await shot(stu, "1-student");
// The teacher sees the answers come in, marks the right answer and shows it.
await page.bringToFront();
await page.waitForFunction(() => [...document.querySelectorAll("#cpQPanel .cp-q-row .cp-q-a")].filter(a => /[א-ת]/.test(a.textContent)).length >= 2, null, {timeout: 8000}).catch(() => {});
const rows = await page.$$eval("#cpQPanel .cp-q-row .cp-q-a", r => r.map(x => x.textContent.trim()));
check(rows.filter(r => /[א-ת]/.test(r)).length === 2, "the teacher sees both answers: " + rows.join(" / "));
const quoteItem = page.locator('#cpQPanel .cp-q-item:has(.cp-q-kind:text("Quote and narration"))');
await quoteItem.locator('[data-q="mark"]').click();
await quoteItem.locator('[data-q="cat"][data-cat="narration"]').click(); await tap(page, "0:0"); await tap(page, "0:2");
await quoteItem.locator('[data-q="cat"][data-cat="quote"]').click(); await tap(page, "0:3"); await tap(page, "0:6");
await quoteItem.locator('[data-q="mark"]').click();
await quoteItem.locator('[data-q="show"]').click();
await stu.waitForFunction(() => /All right/.test(document.querySelector("#cpQuestions .cp-q-card")?.textContent || ""), null, {timeout: 8000}).catch(() => {});
check(/All right/.test(await card1.textContent()), "Show the answer: the boy sees he got it all right");
await shot(page, "2-teacher");
// Both go to Gimmel as an assignment.
await page.click('#cpQPanel [data-q="assign"]');
await page.waitForSelector(".cp-assign-dialog [data-pick]", {timeout: 20000});
const gimmel = await page.$$eval(".cp-assign-dialog select[name=cls] option", o => o.find(x => /Gimmel/.test(x.textContent))?.value);
await page.selectOption(".cp-assign-dialog select[name=cls]", gimmel);
await page.click('.cp-assign-dialog button[value="give"]');
await page.waitForSelector(".cp-assign-done", {timeout: 15000});
check(/2 questions/.test(await page.textContent(".cp-assign-done")) && !/Not sent/.test(await page.textContent(".cp-assign-dialog")), "both are sent as an assignment: " + (await page.textContent(".cp-assign-done")).trim());
const types = await page.evaluate(async () => { const {data} = await import(new URL("../classroom/setup.mjs", location.href).href); const v = await data.profile("teacher-a"); const list = await data.library(v, {teacherId: "teacher-a", folderId: null}); const a = list.map(r => r.assignment).find(x => /questions/.test(x.title)); return a ? a.items.map(i => i.type + ":" + (i.key?.spans?.length ?? 0)) : []; });
check(types.join() === "quote:2,mark:0", "in the Classroom: a Quote and narration item with the teacher's 2 parts, and a Mark words item: " + types.join(", "));
console.log(logs.join("\n"));
await browser.close();

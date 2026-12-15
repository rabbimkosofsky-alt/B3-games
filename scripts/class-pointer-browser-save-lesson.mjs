// Stage 1: prepare a text lesson before class and keep it in My files; open it another day with its questions ready.
// Teacher (preparing alone), then the next "day" (a reload) with a student. Local preview, fictional sign-in only.
// Run: node scripts/class-pointer-browser-save-lesson.mjs [base URL of the preview] (screenshots go to ./class-pointer-shots)
import {chromium} from "playwright-core";
import {mkdirSync} from "node:fs";
// Which pesukim? starts with none chosen: choose all of them (when the question type has the chooser).
const chooseAll = async p => { const b = p.locator('#cpQPanel [data-q="pk-all"]'); if (await b.count() && /Choose all/.test(await b.textContent())) await b.click(); };
const base = new URL("class-pointer-prototype/classroom.html", process.argv[2] || "http://localhost:8001/").href;
const shots = "class-pointer-shots"; mkdirSync(shots, {recursive: true});
// Since #1112 everything the teacher opens is private until "Show to students".
async function showNow(page, {text = false} = {}) {
  await page.waitForFunction(t => (!t || document.getElementById("cpTextPanel")) && window.ClassPointerPdf?.isOpen?.() && document.querySelector('#fttAnnotate .fa-act[data-action="quick-stop"].fa-go'), text, {timeout: 30000});
  await page.waitForTimeout(400);
  await page.click('#fttAnnotate .fa-act[data-action="quick-stop"].fa-go');
  await page.waitForFunction(() => window.ClassPointerPdf?.isBoardShared?.(), null, {timeout: 10000});
}
const browser = await chromium.launch({channel: "chrome"});
const ctx = await browser.newContext({viewport: {width: 1500, height: 900}});
await ctx.addInitScript(() => { try { if (window.top === window && !sessionStorage.getItem("c")) { localStorage.removeItem("cpDockWidth"); localStorage.removeItem("cpTextLook"); localStorage.removeItem("cpQSplit"); sessionStorage.setItem("c", "1"); } } catch {} });
const page = await ctx.newPage();
const logs = []; page.on("pageerror", e => logs.push("T " + e.message));
page.on("dialog", d => d.accept());
const check = (ok, msg) => console.log((ok ? "ok   " : "FAIL ") + msg);
const shot = async (p, name) => { await p.bringToFront(); await p.waitForTimeout(400); await p.screenshot({path: `${shots}/save-lesson-${name}.png`}); };
const wordPoint = (p, id) => p.evaluate(id => { const f = document.querySelector("#stage iframe.lesson-webpage"), r = f.getBoundingClientRect(), k = r.width / f.offsetWidth; const w = f.contentDocument.querySelector('.w[data-w="' + id + '"]').getBoundingClientRect(); return {x: r.left + (w.left + w.width / 2) * k, y: r.top + (w.top + w.height / 2) * k}; }, id);
const inView = (p, id) => p.evaluate(id => { const f = document.querySelector("#stage iframe.lesson-webpage"), r = f.getBoundingClientRect(), k = r.width / f.offsetWidth, w = f.contentDocument.querySelector('.w[data-w="' + id + '"]').getBoundingClientRect(), v = document.getElementById("pdfView"), y = r.top + w.top * k, st = document.getElementById("stage").getBoundingClientRect();
  if (y < st.top + 60 || y > st.bottom - 120) { v.scrollTop += y - (st.top + 250); v.dispatchEvent(new Event("scroll")); } }, id);
const tap = async (p, id) => { await inView(p, id); await p.waitForTimeout(250); const pt = await wordPoint(p, id); await p.mouse.click(pt.x, pt.y); await p.waitForTimeout(300); };
const ids = p => p.evaluate(() => [...(document.querySelector("#stage iframe.lesson-webpage")?.contentDocument?.querySelectorAll(".w[data-w]") ?? [])].map(w => w.dataset.w));

// ---- Before class: the teacher alone prepares Shemos 4:1–9 ----
await page.goto(base + "?dashboard=teacher");
await page.waitForFunction(() => document.querySelector("#joinLink")?.value, null, {timeout: 30000});
// Start with no text lessons in My files (the pretend Firebase keeps files in this browser).
await page.waitForFunction(() => window.FTTSavedWork?.store?.texts, null, {timeout: 30000});
await page.evaluate(async () => { const s = window.FTTSavedWork.store; for (const f of await s.texts()) await s.remove(f); });
await page.click('.cp-source-tile[data-source="openTextLesson"]');
await page.selectOption(".cp-text-dialog select[name=book]", "shemos");
await page.fill(".cp-text-dialog input[name=chapter]", "4");
await page.fill(".cp-text-dialog input[name=from]", "1"); await page.fill(".cp-text-dialog input[name=to]", "9");
await page.click(".cp-text-dialog button.primary");
await page.waitForSelector("#cpTextPanel", {timeout: 30000});
await page.waitForFunction(() => window.ClassPointerPdf?.isOpen?.(), null, {timeout: 30000});
await page.waitForTimeout(800);
const allIds = await ids(page);
check(await page.isVisible('#cpTextPanel [data-a="save"]'), "the Text panel has 'Save to My files'");
// Two questions kept for later.
await page.click('#cpTextPanel [data-go="questions"]');
await page.waitForSelector("#cpQPanel");
check(await page.isVisible('#cpQPanel [data-q="keep"]'), "the questions card has 'Keep for later' beside 'Ask the class'");
await page.fill('#cpQPanel textarea[data-q="prompt"]', "Which words show that Moshe was afraid the people would not believe him?");
await chooseAll(page); await page.click('#cpQPanel [data-q="keep"]');
await page.click('#cpQPanel input[name="cpQKind"][value="typed"]', {force: true});
await page.fill('#cpQPanel textarea[data-q="prompt"]', "Why did Hashem give Moshe signs?");
await page.fill('#cpQPanel [data-q="model"]', "So the people would believe that Hashem sent him.");
await chooseAll(page); await page.click('#cpQPanel [data-q="keep"]');
check(/Ready to ask \(2\)/.test(await page.textContent("#cpQPanel .cp-q-list")), "both are under 'Ready to ask (2)'");
// Mark the answer of the first, before class.
await page.click('#cpQPanel .cp-q-item.ready [data-q="mark"]');
await tap(page, "0:5"); await tap(page, "0:9");
await page.click('#cpQPanel .cp-q-item.ready [data-q="mark"]');
check(/Your answer: .*[א-ת]/.test(await page.textContent("#cpQPanel .cp-q-item.ready")), "its answer is marked on the text ahead of time");
// A page of its own for pasuk 3.
const p3 = allIds.filter(id => id.startsWith("2:"));
await page.click('#cpTextPanel [data-go="main"]').catch(() => {});
await page.click('#cpTextPanel [data-a="page-new"]');
await tap(page, p3[0]); await tap(page, p3.at(-1));
await page.waitForTimeout(1500);
await page.click('#cpTextPanel [data-page="whole"]');
await page.waitForTimeout(1500);
await shot(page, "1-prepared");
// Save it.
await page.click('#cpTextPanel [data-a="save"]');
await page.waitForSelector(".cp-save-dialog[open]");
check(await page.inputValue(".cp-save-dialog input") === "שמות ד, א–ט", "the name starts as the text, in Hebrew: " + await page.inputValue(".cp-save-dialog input"));
await page.fill(".cp-save-dialog input", "Shemos 4 · the signs");
await page.click(".cp-save-dialog button.primary");
await page.waitForSelector("#cpTextPanel .cp-text-saved", {timeout: 10000});
check(/Shemos 4 · the signs/.test(await page.textContent("#cpTextPanel .cp-text-saved")), "the panel says it is in My files: " + (await page.textContent("#cpTextPanel .cp-text-saved")).trim());
check(/Save changes/.test(await page.textContent('#cpTextPanel [data-a="save"]')), "after that the button saves changes to the same file");

// ---- Another day: a fresh classroom, a student joins, the teacher opens the lesson from My files ----
await page.goto(base + "?dashboard=teacher");
await page.waitForFunction(() => document.querySelector("#joinLink")?.value, null, {timeout: 30000});
const room = new URL(await page.inputValue("#joinLink")).searchParams.get("room");
const stu = await ctx.newPage(); stu.on("pageerror", e => logs.push("S " + e.message));
await stu.goto(`${base}?dashboard=student&room=${room}&student=2`);
await stu.waitForFunction(() => /Admitted|connected/i.test(document.querySelector("#connectionStatus")?.textContent || ""), null, {timeout: 30000});
await page.bringToFront();
await page.click('.cp-source-tile[data-source="pointerPdfLibrary"]');
await page.waitForSelector(".tf-dialog[open]");
await page.waitForTimeout(1500);
const nav = page.locator(".tf-dialog [data-view=text]");
check(/Text lessons.*1/.test(await nav.textContent()), "My files has 'Text lessons' with 1: " + (await nav.textContent()).replace(/\s+/g, " ").trim());
await nav.click(); await page.waitForTimeout(600);
const card = page.locator(".tf-dialog .tf-card", {hasText: "Shemos 4 · the signs"});
check(await card.count() === 1, "the saved lesson is there");
await shot(page, "2-my-files");
await card.locator(".tf-open").click();
await page.waitForFunction(() => /שמות ד, א–ט/.test(document.querySelector("#cpTextPanel strong")?.textContent || ""), null, {timeout: 30000});
await page.waitForSelector("#cpQPanel", {timeout: 10000});
await page.waitForTimeout(1000);
check((await ids(page)).length === allIds.length, "it opens with the whole text");
check(/Part 1/.test(await page.textContent("#cpTextPanel")), "with its page (Part 1)");
const list = await page.textContent("#cpQPanel .cp-q-list");
check(/Ready to ask \(2\)/.test(list) && /Moshe was afraid/.test(list) && /signs/.test(list), "and its two questions ready to ask");
check(/Your answer: .*[א-ת]/.test(await page.textContent("#cpQPanel .cp-q-item.ready")), "the marked answer came back too");
await showNow(page, {text: true});
await stu.waitForFunction(() => document.querySelector("#stage iframe.lesson-webpage")?.contentDocument?.querySelectorAll(".w[data-w]").length > 0, null, {timeout: 20000}).catch(() => {});
await stu.waitForTimeout(1200);
check(!(await stu.$$("#cpQuestions .cp-q-card")).length, "the student sees the text but none of the questions yet");
await shot(page, "3-reopened");
// Ask the first one now.
await page.click('#cpQPanel .cp-q-item.ready [data-q="ask-ready"]');
await stu.waitForSelector("#cpQuestions:not([hidden]) .cp-q-card", {timeout: 10000}).catch(() => {});
const cards = await stu.$$eval("#cpQuestions .cp-q-card", c => c.map(x => x.textContent.replace(/\s+/g, " ").trim()));
check(cards.length === 1 && /Moshe was afraid/.test(cards[0]), "Ask now: the student gets just that question: " + cards.length);
check(/Ready to ask \(1\)/.test(await page.textContent("#cpQPanel .cp-q-list")) && /1 open · 1 asked · 1 ready/.test(await page.textContent("#cpQPanel .cp-q-sub")), "the teacher: 1 asked, 1 still ready (" + (await page.textContent("#cpQPanel .cp-q-sub")) + ")");
await shot(stu, "4-student");
await shot(page, "5-teacher-asked");
// Save changes: the same file, not a second one.
await page.click('#cpTextPanel [data-go="main"]').catch(() => {});
await page.click('#cpTextPanel [data-a="save"]');
await page.waitForTimeout(1500);
check(!(await page.$(".cp-save-dialog[open]")), "Save changes does not ask for a name again");
const n = await page.evaluate(async () => (await window.FTTSavedWork.store.texts()).length);
check(n === 1, "still one text lesson in My files (" + n + ")");
console.log(logs.join("\n"));
await browser.close();

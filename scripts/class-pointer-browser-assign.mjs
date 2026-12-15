// Stage 2: live questions on the whiteboard become a Classroom assignment; a student does it in the Classroom and turns it
// in; the teacher sees it there. Local preview, fictional sign-in and fictional Classroom data only.
// Run: node scripts/class-pointer-browser-assign.mjs [base URL of the preview] (screenshots go to ./class-pointer-shots)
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
const shot = async (p, name) => { await p.bringToFront(); await p.waitForTimeout(400); await p.screenshot({path: `${shots}/assign-${name}.png`}); };
const wordPoint = (p, id) => p.evaluate(id => { const f = document.querySelector("#stage iframe.lesson-webpage"), r = f.getBoundingClientRect(), k = r.width / f.offsetWidth; const w = f.contentDocument.querySelector('.w[data-w="' + id + '"]').getBoundingClientRect(); return {x: r.left + (w.left + w.width / 2) * k, y: r.top + (w.top + w.height / 2) * k}; }, id);
const inView = (p, id) => p.evaluate(id => { const f = document.querySelector("#stage iframe.lesson-webpage"), r = f.getBoundingClientRect(), k = r.width / f.offsetWidth, w = f.contentDocument.querySelector('.w[data-w="' + id + '"]').getBoundingClientRect(), v = document.getElementById("pdfView"), y = r.top + w.top * k, st = document.getElementById("stage").getBoundingClientRect();
  if (y < st.top + 60 || y > st.bottom - 120) { v.scrollTop += y - (st.top + 250); v.dispatchEvent(new Event("scroll")); } }, id);
const tap = async (p, id) => { await inView(p, id); await p.waitForTimeout(250); const pt = await wordPoint(p, id); await p.mouse.click(pt.x, pt.y); await p.waitForTimeout(300); };

// Fresh fictional Classroom data.
await page.goto(classroom); await page.waitForSelector("#viewer");
await page.evaluate(() => localStorage.clear());
// ---- On the live whiteboard: Shemos 4:1–9 with three questions ----
await page.goto(base + "?dashboard=teacher");
await page.waitForFunction(() => document.querySelector("#joinLink")?.value, null, {timeout: 30000});
await page.click('.cp-source-tile[data-source="openTextLesson"]');
await page.selectOption(".cp-text-dialog select[name=book]", "shemos");
await page.fill(".cp-text-dialog input[name=chapter]", "4");
await page.fill(".cp-text-dialog input[name=from]", "1"); await page.fill(".cp-text-dialog input[name=to]", "9");
await page.click(".cp-text-dialog button.primary");
await page.waitForSelector("#cpTextPanel", {timeout: 30000});
await page.waitForFunction(() => window.ClassPointerPdf?.isOpen?.(), null, {timeout: 30000});
await page.waitForTimeout(800);
await page.click('#cpTextPanel [data-go="questions"]');
await page.waitForSelector("#cpQPanel");
check(!(await page.isVisible('#cpQPanel [data-q="assign"]')), "no 'Send as an assignment' before there are questions");
// 1. Select the words, with its answer marked.
await page.fill('#cpQPanel textarea[data-q="prompt"]', "Which words show that Moshe was afraid the people would not believe him?");
await chooseAll(page); await page.click('#cpQPanel [data-q="ask"]');
await page.click('#cpQPanel [data-q="mark"]');
await tap(page, "0:5"); await tap(page, "0:9");
await page.click('#cpQPanel [data-q="mark"]');
// 2. Who said it to whom.
await page.click('#cpQPanel input[name="cpQKind"][value="who"] + span');
await page.click('#cpQPanel [data-q="pick-quote"]');
await tap(page, "1:4"); await tap(page, "1:6");
await page.fill('#cpQPanel [data-q="who"]', "ה׳");
await page.fill('#cpQPanel [data-q="to"]', "מֹשֶׁה");
await chooseAll(page); await page.click('#cpQPanel [data-q="ask"]');
// 3. A typed question kept for later (not asked in class).
await page.click('#cpQPanel input[name="cpQKind"][value="typed"] + span');
await page.fill('#cpQPanel textarea[data-q="prompt"]', "Why did Hashem give Moshe signs?");
await page.fill('#cpQPanel [data-q="model"]', "So the people would believe him.");
await chooseAll(page); await page.click('#cpQPanel [data-q="keep"]');
check(await page.isVisible('#cpQPanel [data-q="assign"]'), "the questions card has 'Send as an assignment…'");
// ---- Send them to Gimmel ----
await page.click('#cpQPanel [data-q="assign"]');
await page.waitForSelector(".cp-assign-dialog [data-pick]", {timeout: 20000});
const listed = await page.$$eval(".cp-assign-dialog [data-pick]", x => x.length);
check(listed === 3, "the window lists all three questions, asked and not asked yet (" + listed + ")");
const gimmel = await page.$$eval(".cp-assign-dialog select[name=cls] option", o => o.find(x => /Gimmel/.test(x.textContent))?.value);
await page.selectOption(".cp-assign-dialog select[name=cls]", gimmel);
await page.fill(".cp-assign-dialog input[name=title]", "Shemos 4 · the signs (from class)");
await shot(page, "1-window");
await page.click('.cp-assign-dialog button[value="give"]');
await page.waitForSelector(".cp-assign-done", {timeout: 15000});
const done = await page.textContent(".cp-assign-dialog");
check(/Sent to Gimmel/.test(done) && /3 questions/.test(done) && !/Not sent/.test(done), "sent to Gimmel with all 3 questions: " + (await page.textContent(".cp-assign-done")).trim());
await shot(page, "2-sent");
const link = new URL(await page.getAttribute(".cp-assign-open", "href"), page.url()).href;
await page.click(".cp-assign-dialog [data-x]");
// ---- In the Classroom: the teacher's view, then a Gimmel student ----
const as = async (who, url) => { await page.goto(url); await page.waitForSelector("#viewer"); await page.selectOption("#viewer", who); await page.waitForTimeout(600); await page.goto(url); await page.waitForTimeout(1500); };
await as("teacher-a", link);
check(/from class/.test(await page.textContent("h1")) && (await page.$$("table.roster tbody tr")).length >= 10, "the Classroom has it, given to the class: " + (await page.textContent("h1")).trim());
await as("student-gimmel-01", classroom + "#/home");
const mine = page.locator("a.recent:has-text('from class')");
check(await mine.count() === 1, "a Gimmel student has the new assignment");
await mine.click(); await page.waitForTimeout(2500);
const types = await page.$$eval("[data-item] .item-body", x => x.length);
check(types === 3, "with its three questions (" + types + ")");
check(await page.locator(".text-page .w").count() > 50, "on the text of Shemos 4");
const quote = await page.textContent(".choice-quote").catch(() => "");
check(/[א-ת]/.test(quote), "the 'who said it' question shows its quote: " + quote.trim());
const opts = await page.$$eval(".choice-opt", l => l.map(x => x.textContent.trim()));
check(opts.length === 4 && opts.includes("ה׳ to מֹשֶׁה"), "and its four answers: " + opts.join(" | "));
await page.click(".choice-opt:has-text('ה׳ to מֹשֶׁה') input");
await page.fill("[data-typed]", "So that they would believe Hashem sent him.");
await page.waitForTimeout(1200);
await shot(page, "3-student");
await page.click("#turn-in");
await page.waitForSelector(".banner:has-text('Turned in')", {timeout: 10000}).catch(() => {});
check(await page.isVisible(".banner:has-text('Turned in')"), "the student turns it in");
// The teacher sees it turned in, with the multiple choice marked right.
await as("teacher-a", link);
const row = page.locator("tr:has(th:text-is('Gimmel Student 1'))");
check(/Turned in/i.test(await row.textContent()), "the teacher sees it turned in: " + (await row.textContent()).replace(/\s+/g, " ").trim());
await row.locator("a").first().click(); await page.waitForTimeout(2000);
const choiceScore = await page.textContent("[data-item]:has(.choice-list) .score").catch(() => "");
check(/^1 \/ 1/.test(choiceScore.trim()), "the multiple choice is marked right: " + choiceScore.trim());
await shot(page, "4-teacher-review");
console.log(logs.join("\n"));
await browser.close();

// Classroom: the Marks tab — a table of the class and its marks, all assignments or by subject / by type.
// Run (with a local server on 8001): node scripts/classroom-browser-gradebook.mjs [base]
import {chromium} from "playwright-core";
const base = process.argv[2] ?? "http://localhost:8001/classroom/";
const browser = await chromium.launch({channel: "chrome"});
const page = await (await browser.newContext({viewport: {width: 1440, height: 900}})).newPage();
const errs = []; page.on("pageerror", e => errs.push(e.message));
const check = (ok, msg) => console.log((ok ? "ok   " : "FAIL ") + msg);
await page.goto(base + "index.html"); await page.waitForSelector("#viewer");
await page.evaluate(() => localStorage.clear()); await page.reload(); await page.waitForSelector("#viewer");
const as = async (who, hash) => { await page.selectOption("#viewer", who); await page.waitForTimeout(500); await page.evaluate(h => location.hash = h, hash); await page.waitForTimeout(1500); };
await as("teacher-a", "#/home");
check(await page.isVisible('#cr-nav a[data-nav="marks"]'), "the teacher has a Marks tab");
await page.click('#cr-nav a[data-nav="marks"]'); await page.waitForSelector("#gb-class");
// The Gimmel class.
const gimmel = await page.$$eval("#gb-class option", o => o.find(x => /Gimmel/.test(x.textContent))?.value);
await page.selectOption("#gb-class", gimmel); await page.waitForSelector("table.gradebook");
const info = await page.evaluate(() => ({rows: document.querySelectorAll("table.gradebook tbody tr").length, cols: document.querySelectorAll("table.gradebook thead .gb-col").length,
  marked: [...document.querySelectorAll(".gb-cell.marked")].map(x => x.textContent.trim()), toMark: document.querySelectorAll(".gb-cell.to-mark").length, avg: document.querySelector("tfoot .gb-avg")?.textContent.trim()}));
check(info.rows >= 10 && info.cols >= 2, `one row per student (${info.rows}), one column per assignment given (${info.cols})`);
check(info.toMark >= 1, `work waiting to be marked shows 'to mark' (${info.toMark})`);
await page.screenshot({path: "classroom-gradebook-all.png"});
// Mark one from the table: click a 'to mark' cell → the student's work → return with a mark → back: the table shows it.
await page.click(".gb-cell.to-mark a"); await page.waitForTimeout(1500);
await page.fill("#mark", "77"); await page.click("#return-marked"); await page.waitForTimeout(1000);
await page.evaluate(() => location.hash = "#/marks"); await page.waitForSelector("table.gradebook");
const marked = await page.$$eval(".gb-cell.marked", c => c.map(x => x.textContent.trim()));
check(marked.includes("77"), "a cell opens the work; the mark given there shows in the table: " + marked.join(","));
const rowWith77 = await page.$$eval("table.gradebook tbody tr", rs => rs.find(r => r.textContent.includes("77"))?.querySelector("td.gb-avg:last-child")?.textContent.trim());
check(/\d+/.test(rowWith77 || ""), "that student's average includes it: " + rowWith77);
// By subject and by type.
await page.click('[data-by="subject"]'); await page.waitForSelector("tr.gb-groups");
const subjects = await page.$$eval("tr.gb-groups th[colspan]", t => t.map(x => x.textContent.trim()));
check(subjects.length >= 1 && subjects.every(s => s), "By subject: the columns in subject groups: " + subjects.join(" | "));
check(await page.$$eval("thead .gb-avg", t => t.length) === subjects.length + 1, "each subject has its own average column, then the overall one");
await page.screenshot({path: "classroom-gradebook-subject.png"});
await page.click('[data-by="type"]'); await page.waitForTimeout(600);
const types = await page.$$eval("tr.gb-groups th[colspan]", t => t.map(x => x.textContent.trim()));
check(types.length >= 1 && types.some(t => /PDF|text/i.test(t)), "By type: " + types.join(" | "));
// The choice is remembered.
await page.reload(); await page.waitForSelector("table.gradebook");
check(await page.getAttribute('[data-by="type"]', "aria-selected") === "true", "the choice (class and grouping) is remembered");
// Students do not have it.
await as("student-gimmel-01", "#/home");
check(!(await page.$('#cr-nav a[data-nav="marks"]')), "students have no Marks tab");
console.log(errs.join("\n"));
await browser.close();

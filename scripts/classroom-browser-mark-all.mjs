// Classroom: Mark by question — the teacher marks the whole class on one page (each question's answers with points,
// then totals, marks and Return with mark). Run (with a local server on 8001): node scripts/classroom-browser-mark-all.mjs [base]
import {chromium} from "playwright-core";
const base = process.argv[2] ?? "http://localhost:8001/classroom/";
const browser = await chromium.launch({channel: "chrome"});
const page = await (await browser.newContext({viewport: {width: 1440, height: 900}})).newPage();
const errs = []; page.on("pageerror", e => errs.push(e.message));
page.on("dialog", d => d.accept());
const check = (ok, msg) => console.log((ok ? "ok   " : "FAIL ") + msg);
await page.goto(base + "index.html"); await page.waitForSelector("#viewer");
await page.evaluate(() => localStorage.clear()); await page.reload(); await page.waitForSelector("#viewer");
const as = async (who, hash) => { await page.selectOption("#viewer", who); await page.waitForTimeout(500); await page.evaluate(h => location.hash = h, hash); await page.waitForTimeout(1400); };
const item = id => `[data-item="${id}"]`;
// Two students answer the work-types assignment and turn it in.
for (const [who, typed, words] of [["student-gimmel-01", "To show that Hashem made everything.", ["0:3", "0:6"]], ["student-gimmel-02", "I don't know", ["0:3", "0:4"]]]) {
  await as(who, "#/home");
  await page.click("a:has-text('creation (work types)')"); await page.waitForTimeout(2000);
  await page.click(`${item("i-sel")} [data-cat=q1]`);
  await page.click(`#sheet .w[data-w="${words[0]}"]`); await page.click(`#sheet .w[data-w="${words[1]}"]`);
  await page.fill(`${item("i-typed")} textarea`, typed);
  await page.waitForTimeout(900);
  await page.click("#turn-in"); await page.waitForTimeout(1200);
}
// The teacher: Student work → Mark by question.
await as("teacher-a", "#/home");
await page.click("a.recent:has-text('creation (work types)')"); await page.waitForTimeout(1300);
check(await page.isVisible("[data-mark-all]"), "Student work has a 'Mark by question' tab");
await page.click("[data-mark-all]"); await page.waitForSelector(".mark-q");
const sections = await page.$$eval("section.mark-q[data-item]", s => s.length);
check(sections === 4, `one section for each question (${sections})`);
const typedRows = await page.$$eval(`section${item("i-typed")} tbody tr`, r => r.map(x => x.textContent.replace(/\s+/g, " ").trim()));
check(typedRows.length === 2 && typedRows.some(r => /Hashem made everything/.test(r)) && typedRows.some(r => /don't know/.test(r)), "the typed question shows both answers: " + typedRows.join(" | "));
const selRow = await page.textContent(`section${item("i-sel")} tbody tr`);
check(/[א-ת]/.test(selRow), "a 'select the words' answer shows the words: " + selRow.replace(/\s+/g, " ").trim());
check(await page.$$eval(`section${item("i-typed")} tr.needs`, r => r.length) === 2, "open answers are marked 'to check' until the teacher gives points");
await page.screenshot({path: "classroom-mark-all.png", fullPage: true});
// ✓ for the good answer, ✗ for the other.
const row1 = page.locator(`section${item("i-typed")} tbody tr:has-text('Hashem made everything')`);
const row2 = page.locator(`section${item("i-typed")} tbody tr:has-text("don't know")`);
await row1.locator("[data-full]").click(); await page.waitForTimeout(700);
await page.locator(`section${item("i-typed")} tbody tr:has-text("don't know") [data-none]`).click(); await page.waitForTimeout(700);
const v1 = await page.inputValue(`section${item("i-typed")} tbody tr:has-text('Hashem made everything') [data-pts]`);
const v2 = await page.inputValue(`section${item("i-typed")} tbody tr:has-text("don't know") [data-pts]`);
check(Number(v1) > 0 && v2 === "0", `✓ gives full points (${v1}), ✗ gives none (${v2})`);
check(await page.$$eval(`section${item("i-typed")} tr.needs`, r => r.length) === 0, "they are no longer 'to check'");
// Type points for a question.
const selIn = page.locator(`section${item("i-sel")} tbody tr >> nth=1`).locator("[data-pts]");
await selIn.fill("1"); await selIn.dispatchEvent("change"); await page.waitForTimeout(700);
// Totals and return with a mark.
const totals = await page.$$eval(".mark-totals tbody tr", r => r.map(x => x.textContent.replace(/\s+/g, " ").trim()));
check(totals.length === 2 && totals.every(t => /\d+ \/ \d+/.test(t)), "totals for each student: " + totals.join(" | "));
const t1 = page.locator(".mark-totals tbody tr:has-text('Gimmel Student 1')");
const suggested = await t1.locator("[data-mark]").getAttribute("placeholder");
await t1.locator("[data-return]").click(); await page.waitForTimeout(900);
check(/Returned with a mark|Update mark/.test(await t1.textContent()), `Return with mark (the suggested mark ${suggested}% when none is typed)`);
// The student's own page shows the same points the teacher gave here.
await page.click(".mark-totals tbody tr:has-text('Gimmel Student 1') th a"); await page.waitForTimeout(1500);
const ov = await page.$$eval("[data-override]", i => i.map(x => x.value));
check(ov.some(v => Number(v) > 0), "his own page has the same points: " + ov.join(","));
console.log(errs.join("\n"));
await browser.close();

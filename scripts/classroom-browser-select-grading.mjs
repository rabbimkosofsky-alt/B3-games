// Classroom: "select the words" with optional words and Grade easy. The teacher marks an optional word and ticks Grade
// easy; one student adds the optional word, another leaves out one word of the answer: both are right.
// Run (with a local server on 8001): node scripts/classroom-browser-select-grading.mjs [base]
import {chromium} from "playwright-core";
const base = process.argv[2] ?? "http://localhost:8001/classroom/";
const browser = await chromium.launch({channel: "chrome"});
const page = await (await browser.newContext({viewport: {width: 1440, height: 900}})).newPage();
const errs = []; page.on("pageerror", e => errs.push(e.message));
page.on("dialog", d => d.accept());
const check = (ok, msg) => console.log((ok ? "ok   " : "FAIL ") + msg);
await page.goto(base + "index.html"); await page.waitForSelector("#viewer");
await page.evaluate(() => localStorage.clear()); await page.reload(); await page.waitForSelector("#viewer");
const as = async (who, hash) => { await page.selectOption("#viewer", who); await page.waitForTimeout(500); await page.evaluate(h => location.hash = h, hash); await page.waitForTimeout(1500); };
const sel = '[data-item="i-sel"]';
// The teacher: question 1's answer is את השמים ואת הארץ (0:3–0:6); אֱלֹהִים (0:2) is optional; Grade easy.
await as("teacher-a", "#/edit/as-chumash");
await page.waitForSelector("#sheet .w");
if (!(await page.isVisible(`${sel} .opt-chip`))) await page.click(`${sel} [data-fold]`);
check(await page.isVisible(`${sel} .opt-chip`) && await page.isVisible(`${sel} [data-easy]`), "each question has 'Optional words' and 'Grade easy'");
await page.click(`${sel} .opt-chip >> nth=0`);
await page.click('#sheet .w[data-w="0:2"]'); await page.click('#sheet .w[data-w="0:2"]');
await page.check(`${sel} [data-easy] >> nth=0`);
await page.waitForTimeout(1200);
const saved = await page.evaluate(async () => { const {data, ctx} = window.SchoolClassroom; const a = await data.getAssignment(ctx.viewer, "as-chumash"); const it = a.items.find(i => i.id === "i-sel"); return {easy: it.config.questions[0].easy, opt: it.key.spans.filter(s => s.cat === "q1:opt").flatMap(s => s.words)}; });
check(saved.easy === true && saved.opt.join() === "0:2", "saved: Grade easy, and אֱלֹהִים as an optional word " + JSON.stringify(saved));
check(/Optional words \(1\)/.test(await page.textContent(`${sel} .opt-chip >> nth=0`)), "the button counts the optional words");
await page.screenshot({path: "classroom-select-optional.png"});
// Student 1: the answer and the optional word. Student 2: the answer without its last word.
for (const [who, from, to] of [["student-gimmel-01", "0:2", "0:6"], ["student-gimmel-02", "0:3", "0:5"]]) {
  await as(who, "#/home");
  await page.click("a:has-text('creation (work types)')"); await page.waitForTimeout(2000);
  await page.click(`${sel} [data-cat=q1]`);
  await page.click(`#sheet .w[data-w="${from}"]`); await page.click(`#sheet .w[data-w="${to}"]`);
  await page.waitForTimeout(900);
  await page.click("#turn-in"); await page.waitForTimeout(1200);
}
// The teacher sees both right for question 1 (1 of its 2 points: question 2 was not answered).
await as("teacher-a", "#/home");
await page.click("a.recent:has-text('creation (work types)')"); await page.waitForTimeout(1300);
await page.click("[data-mark-all]"); await page.waitForSelector(".mark-q");
const pts = await page.$$eval(`section${sel} tbody tr`, r => r.map(x => x.querySelector("th").textContent.trim() + ":" + x.querySelector("[data-pts]").placeholder));
check(pts.length === 2 && pts.every(p => /:1$/.test(p)), "with the optional word, and with one word missing (Grade easy): both get question 1 right — " + pts.join(" | "));
// Without Grade easy, the missing word is a mistake (½).
await page.evaluate(() => location.hash = "#/edit/as-chumash"); await page.waitForTimeout(1500);
if (!(await page.isVisible(`${sel} [data-easy]`))) await page.click(`${sel} [data-fold]`);
await page.uncheck(`${sel} [data-easy] >> nth=0`); await page.waitForTimeout(1000);
await page.evaluate(() => history.back()); await page.waitForTimeout(400);
await page.click("a:has-text('Library')").catch(() => {});
await as("teacher-a", "#/home");
await page.click("a.recent:has-text('creation (work types)')"); await page.waitForTimeout(1300);
await page.click("[data-mark-all]"); await page.waitForSelector(".mark-q");
const pts2 = await page.$$eval(`section${sel} tbody tr`, r => r.map(x => x.querySelector("th").textContent.trim() + ":" + x.querySelector("[data-pts]").placeholder));
check(pts2.some(p => /Student 1:1$/.test(p)) && pts2.some(p => /Student 2:0\.5$/.test(p)), "without Grade easy the missing word is a mistake (½); the optional word still does not hurt — " + pts2.join(" | "));
console.log(errs.join("\n"));
await browser.close();

// Classroom: an assignment that was given shows its marks in the library (average, how many marked, how many to mark,
// and each student's mark). Run (with a local server on 8001): node scripts/classroom-browser-marks.mjs [base]
import {chromium} from "playwright-core";
const base = process.argv[2] ?? "http://localhost:8001/classroom/";
const browser = await chromium.launch({channel: "chrome"});
const page = await (await browser.newContext({viewport: {width: 1440, height: 900}})).newPage();
const errs = []; page.on("pageerror", e => errs.push(e.message));
const check = (ok, msg) => console.log((ok ? "ok   " : "FAIL ") + msg);
await page.goto(base + "index.html"); await page.waitForSelector("#viewer");
await page.evaluate(() => localStorage.clear()); await page.reload(); await page.waitForSelector("#viewer");
const as = async (who, hash) => { await page.selectOption("#viewer", who); await page.waitForTimeout(500); await page.evaluate(h => location.hash = h, hash); await page.waitForTimeout(1500); };
// The teacher marks one student's PDF worksheet and returns it.
await as("teacher-a", "#/library/f-bereishis");
const card = page.locator("article.thumb:has-text('Bereishis perek 1 worksheet')");
check(await card.isVisible(), "the given worksheet is in the Bereishis folder");
const before = (await card.locator(".marks-stat").textContent()).replace(/\s+/g, " ").trim();
check(/Marks/.test(before), "its card has a Marks line: " + before);
await card.locator("a:has-text('View student work')").click(); await page.waitForTimeout(1200);
// The first work waiting to be marked (its button says Review).
await page.locator("table tr:has-text('Turned in') :is(a,button):has-text('Review')").first().click(); await page.waitForTimeout(1500);
const markBox = page.locator("#mark");
if (await page.isEnabled("#return-marked")) { await markBox.fill("88"); await page.click("#return-marked"); await page.waitForTimeout(1000); }
await as("teacher-a", "#/library/f-bereishis");
const after = (await card.locator(".marks-stat").textContent()).replace(/\s+/g, " ").trim();
check(/Average 88/.test(after) && /1 marked/.test(after) && /1 to mark/.test(after), "after marking one: " + after);
await card.locator(".marks-list summary").click();
const rows = await card.locator(".marks-list li").allTextContents();
check(rows.length >= 2 && rows.some(r => /88/.test(r)), `each student's mark is listed (${rows.length} students): ` + rows.slice(0, 4).map(r => r.replace(/\s+/g, " ").trim()).join(" | "));
await card.scrollIntoViewIfNeeded();
await page.screenshot({path: "classroom-marks-library.png"});
// An assignment never given has no marks line.
const never = page.locator("article.thumb").filter({hasNotText: "worksheet"}).first();
if (await never.count()) check(!(await never.locator(".marks-stat").count()) || /Given\s*Yes/.test(await never.textContent()), "an assignment not given yet has no marks line");
console.log(errs.join("\n"));
await browser.close();

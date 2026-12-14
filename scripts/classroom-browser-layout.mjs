// Classroom app (run: node scripts/classroom-browser-layout.mjs, with node scripts/serve.mjs 8000 running): questions on the side or below, the text and the questions each scrolling on their own. Run: node classroom-layout.mjs
import {chromium} from "playwright-core";
const browser = await chromium.launch({channel: "chrome"});
const check = (ok, msg) => console.log((ok ? "ok   " : "FAIL ") + msg);
const errs = [];
async function studentPage(width, height = 900) {
  const ctx = await browser.newContext({viewport: {width, height}});
  const page = await ctx.newPage(); page.on("pageerror", e => errs.push(e.message));
  await page.goto("http://localhost:8001/classroom/index.html"); await page.waitForSelector("select");
  return {ctx, page};
}
async function openWork(page) {
  await page.selectOption("select >> nth=0", "student-gimmel-01"); await page.waitForTimeout(700);
  await page.evaluate(() => location.hash = "#/home"); await page.waitForTimeout(900);
  await page.click("a:has-text('creation (work types)')"); await page.waitForTimeout(2200);
}
const boxes = page => page.evaluate(() => {
  const r = s => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return {l: Math.round(b.left), r: Math.round(b.right), t: Math.round(b.top), b: Math.round(b.bottom), sh: e.scrollHeight, ch: e.clientHeight, ov: getComputedStyle(e).overflowY}; };
  return {sheet: r("#sheet-window"), qs: r("#work-sections"), main: r(".work-main"), work: r(".work"), doc: document.documentElement.scrollHeight, vh: innerHeight};
});
// 1. On the side, wide screen
{ const {ctx, page} = await studentPage(1500, 620); await openWork(page);
  const b = await boxes(page);
  check(b.qs.r > b.work.r - 60 && b.qs.l >= b.sheet.r - 2 && Math.abs(b.qs.t - b.sheet.t) < 60, `on the side: the questions are beside the text (text ${b.sheet.l}-${b.sheet.r}, questions ${b.qs.l}-${b.qs.r}, tops ${b.sheet.t}/${b.qs.t})`);
  check(b.qs.ov === "auto" && b.qs.sh > b.qs.ch, `the questions scroll in their own column (${b.qs.ch}px showing of ${b.qs.sh})`);
  // scroll the questions: the text window stays where it is
  await page.$eval("#work-sections", e => e.scrollTop = 400); await page.waitForTimeout(200);
  const b2 = await boxes(page), qTop = await page.$eval("#work-sections", e => e.scrollTop);
  check(b2.sheet.t === b.sheet.t, "scrolling the questions does not move the text");
  await page.$eval("#sheet-window", e => e.scrollTop = 200); await page.waitForTimeout(200);
  check(qTop > 0 && await page.$eval("#work-sections", e => e.scrollTop) === qTop, "scrolling the text does not move the questions (they stay at " + qTop + "px)");
  // marking words from a question still works across the two
  await page.$eval("#work-sections", e => e.scrollTop = 0);
  await page.click("text=What did Hashem create in the first pasuk?").catch(() => {});
  const w1 = page.locator('[data-w="0:3"], [data-word="0:3"]').first(), w2 = page.locator('[data-w="0:6"], [data-word="0:6"]').first();
  await w1.click(); await w2.click(); await page.waitForTimeout(400);
  check(await page.evaluate(() => document.querySelectorAll('[data-w="0:4"][class*="tg"], [data-word="0:4"][class*="tg"], .tg-s, [data-badge]').length > 0), "selecting the words that answer a question still works beside the questions");
  await page.$eval("#work-sections", e => e.scrollTop = 0); await page.$eval("#sheet-window", e => e.scrollTop = 0);
  await page.screenshot({path: "../classroom-fixed-side.png"});
  await ctx.close(); }
// 2. On the side, tablet held upright: becomes below, in two windows
{ const {ctx, page} = await studentPage(820, 1100); await openWork(page);
  const b = await boxes(page);
  check(b.qs.t > b.sheet.b - 4 && b.qs.ov === "auto", `narrow screen: the questions go under the text, in their own window (text ends ${b.sheet.b}, questions start ${b.qs.t})`);
  check(b.main.b - b.main.t <= b.vh, `the text and the questions fit in one screen together (${b.main.b - b.main.t}px, window ${b.vh}px)`);
  await page.screenshot({path: "../classroom-fixed-narrow.png"});
  await ctx.close(); }
// 3. Below: the teacher switches "Where questions appear" to Below
{ const {ctx, page} = await studentPage(1500);
  await page.selectOption("select >> nth=0", "teacher-a"); await page.waitForTimeout(700);
  await page.evaluate(() => location.hash = "#/edit/as-chumash"); await page.waitForTimeout(2000);
  const sel = page.locator("select[data-layout]");
  if (await page.isHidden("#instr-box")) await page.click("#instr-toggle"); // Where questions appear is in Settings
  await page.selectOption("select[data-layout]", "below"); await page.waitForTimeout(800);
  await openWork(page);
  const b = await boxes(page);
  check(b.qs.t > b.sheet.b - 4 && b.qs.ov === "auto" && b.qs.sh > b.qs.ch, `below: the questions are under the text in their own scrolling window (${b.qs.ch}px of ${b.qs.sh})`);
  check(b.main.b - b.main.t <= b.vh && !!(await page.$(".split-bar")), "below: both fit in one screen, with the bar to drag between them");
  await page.screenshot({path: "../classroom-fixed-below.png"});
  // back to the side, as the sample was
  await page.selectOption("select >> nth=0", "teacher-a"); await page.waitForTimeout(500);
  await page.evaluate(() => location.hash = "#/edit/as-chumash"); await page.waitForTimeout(1500);
  if (await page.isHidden("#instr-box")) await page.click("#instr-toggle"); // Where questions appear is in Settings
  await page.selectOption("select[data-layout]", "side"); await page.waitForTimeout(500);
  await ctx.close(); }
console.log(errs.join("\n")); await browser.close();

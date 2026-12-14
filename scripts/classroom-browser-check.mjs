// Browser walk-through of the Classroom preview for the fictional admin, teacher and student roles.
// Not part of `node --test` (it needs a browser). Usage:
//   node scripts/serve.mjs 8000 &        (or: python3 -m http.server 8000 --directory public)
//   npm i --no-save playwright-core      (once; uses your installed Chrome)
//   node scripts/classroom-browser-check.mjs [baseUrl] [screenshotDir] [steps]
// Steps: comma list of the walk-throughs to run (default: all). Exits non-zero on any failure or console error.
import {mkdirSync} from "node:fs";
import {join} from "node:path";

const {chromium} = await import(process.env.PLAYWRIGHT_CORE ?? "playwright-core");
const base = process.argv[2] ?? "http://localhost:8001/classroom/";
const shots = process.argv[3] ?? "classroom-shots";
const only = process.argv[4]?.split(",");
mkdirSync(shots, {recursive: true});

const browser = await chromium.launch({executablePath: process.env.CHROME_PATH || undefined, channel: process.env.CHROME_PATH ? undefined : "chrome",
  args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"]});
const errors = [];
const results = [];
let failPage = null;
export const ctxFor = async (viewport = {width: 1280, height: 860}) => {
  const context = await browser.newContext({viewport, deviceScaleFactor: 1, permissions: ["microphone"]});
  // Mishnayos and Gemara are hidden from teachers for now; the checks still cover them.
  await context.addInitScript(() => { try { localStorage.setItem("classroom.allTexts", "1"); } catch {} });
  const page = await context.newPage();
  page.on("console", m => { if (m.type() === "error") errors.push(`[console] ${m.text()}`); });
  page.on("pageerror", e => errors.push(`[pageerror] ${e.message}`));
  page.on("dialog", d => d.accept());
  return {context, page};
};
const as = async (page, who, hash = "#/home") => {
  await page.goto(`${base}?as=${who}${hash}`);
  await page.waitForSelector("#view > *");
  await page.waitForTimeout(250);
};
const shot = (page, name) => page.screenshot({path: join(shots, `${name}.png`), fullPage: false});
const check = (ok, msg) => { if (!ok) throw new Error(msg); };
async function step(name, fn) {
  if (only && !only.some(o => name.startsWith(o))) return;
  try { await fn(); results.push(`ok   ${name}`); }
  catch (e) {
    results.push(`FAIL ${name}: ${e.message.split("\n").slice(0, 4).join(" | ")}`);
    try { await failPage?.screenshot({path: join(shots, `FAIL-${name.replace(/[^a-z0-9]+/gi, "-")}.png`)}); } catch {}
  }
}
// Draw a freehand line on the sheet with the toolbar's pen.
export async function penStroke(page, from = [0.2, 0.2], to = [0.6, 0.3]) {
  await page.waitForTimeout(450);
  await page.evaluate(() => window.FTTAnnotate.select("pen"));
  const box = await page.locator("#sheet").boundingBox();
  await page.mouse.move(box.x + box.width * from[0], box.y + Math.min(box.height, 600) * from[1]);
  await page.mouse.down();
  for (let i = 1; i <= 8; i++) await page.mouse.move(box.x + box.width * (from[0] + (to[0] - from[0]) * i / 8), box.y + Math.min(box.height, 600) * (from[1] + (to[1] - from[1]) * i / 8));
  await page.mouse.up();
}
export async function typeOnSheet(page, text, at = [0.3, 0.5]) {
  await page.waitForTimeout(450);
  await page.evaluate(() => window.FTTAnnotate.select("text"));
  const box = await page.locator("#sheet").boundingBox();
  await page.mouse.click(box.x + box.width * at[0], box.y + Math.min(box.height, 600) * at[1]);
  await page.waitForFunction(() => document.activeElement?.tagName === "TEXTAREA");
  await page.keyboard.type(text);
  await page.evaluate(() => window.FTTAnnotate.select("pointer"));
}
const ctx = {browser, base, shots, as, shot, check, step, penStroke, typeOnSheet, ctxFor, errors};

const {context, page} = await ctxFor();
failPage = page;
await page.goto(base);
await page.evaluate(() => { localStorage.clear(); indexedDB.deleteDatabase("school-classroom-files"); });

await step("foundation: home for each role", async () => {
  for (const who of ["teacher-a", "student-gimmel-01", "admin-1"]) {
    await as(page, who); await shot(page, `01-home-${who}`);
  }
  await as(page, "teacher-a");
  check(await page.locator(".option").count() === 4, "teacher home should show the four options");
  check(await page.locator("#recent .recent").count() >= 2, "recently assigned list");
  check(await page.locator(".thread").count() >= 2, "student messages panel");
  await as(page, "admin-1");
  check(await page.locator(".option").count() === 1, "principal sees Library only (read-only)");
});

await step("foundation: library folders and thumbnails", async () => {
  await as(page, "teacher-a", "#/library");
  await page.click("[data-act=new-folder]");
  await page.fill("dialog input[name=name]", "Perek 2");
  await page.click("dialog button.primary");
  await page.waitForSelector(".folder:has-text('Perek 2')");
  await page.click("a:has-text('Chumash')"); await page.click("a:has-text('Bereishis')");
  await page.waitForSelector(".thumb");
  const text = await page.locator(".thumb:has-text('Bereishis perek 1 worksheet')").innerText();
  check(/Given\s*Yes/i.test(text) && /Completed\s*2 of 15/i.test(text), `thumbnail status: ${text}`);
  await shot(page, "02-library-bereishis");
  await page.click(".thumb:has-text('Bereishis perek 1 worksheet') a:has-text('View student work')");
  await page.waitForSelector("table.roster");
  await shot(page, "03-student-work-list");
});

await step("foundation: make PDF assignment, mark up, assign with due date", async () => {
  await as(page, "teacher-a", "#/make?fresh=1");
  await page.fill("#title", "Browser check PDF");
  await page.setInputFiles("input[data-kind=pdf]", new URL("../classroom/samples/sample-worksheet.pdf", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"));
  await page.waitForSelector("#sheet canvas.pdf-page");
  await page.waitForTimeout(400);
  await penStroke(page);
  await page.waitForTimeout(900);
  await shot(page, "04-builder-pdf-marked");
  const saved = await page.evaluate(async () => { const {data, ctx} = window.SchoolClassroom; return (await data.library(ctx.viewer, {folderId: "all"})).find(r => r.assignment.title === "Browser check PDF")?.assignment; });
  check(saved && saved.teacher_marks.length === 1, "teacher mark saved with the assignment");
  await page.click("#assign");
  await page.waitForSelector("#assign-form");
  check(await page.locator("input[name=assignment]:checked").count() === 1, "assignment preselected");
  await page.check("input[name=class][value=demo-gimmel]");
  await page.fill("input[name=due]", "2026-12-24");
  await shot(page, "05-assign");
  await page.click("#go");
  await page.waitForSelector("#recent .recent");
  check((await page.locator("#recent .recent").first().innerText()).includes("Browser check PDF"), "new assignment heads Recently assigned");
});

await step("foundation: student marks up, types answer, turns in", async () => {
  await as(page, "student-gimmel-01");
  await shot(page, "06-student-home");
  await page.click(".recent:has-text('Browser check PDF')");
  await page.waitForSelector("#sheet canvas.pdf-page");
  await page.waitForTimeout(400);
  await penStroke(page, [0.1, 0.6], [0.5, 0.65]);
  await typeOnSheet(page, "Light was created", [0.15, 0.3]);
  await page.waitForTimeout(1000);
  await shot(page, "07-student-working");
  const marks = await page.evaluate(() => window.FTTAnnotate && document.querySelector("#save-state")?.textContent);
  check(/Saved/.test(marks ?? ""), `student work saved (${marks})`);
  await page.click("#turn-in");
  await page.waitForSelector(".banner:has-text('Turned in')");
});

await step("foundation: teacher returns for corrections, then with a mark", async () => {
  await as(page, "teacher-a");
  await page.click(".recent:has-text('Browser check PDF')");
  await page.waitForSelector("table.roster");
  await page.click("tr:has(th:text-is('Gimmel Student 1')) a");
  await page.waitForSelector("#review");
  await page.waitForTimeout(500);
  await shot(page, "08-teacher-review");
  await page.click("#return-corrections");
  await page.waitForSelector(".chip.st-corrections");
  await as(page, "student-gimmel-01");
  await page.click(".recent:has-text('Browser check PDF')");
  await page.waitForSelector(".banner.warn");
  await typeOnSheet(page, "fixed", [0.6, 0.4]);
  await page.waitForTimeout(900);
  await page.click("#turn-in");
  await page.waitForSelector(".banner:has-text('Turned in')");
  await as(page, "teacher-a");
  await page.click(".recent:has-text('Browser check PDF')");
  await page.click("tr:has(th:text-is('Gimmel Student 1')) a");
  await page.fill("#mark", "95");
  await page.click("#return-marked");
  await page.waitForSelector(".chip.st-returned_marked");
  await as(page, "student-gimmel-01");
  check((await page.locator(".recent:has-text('Browser check PDF')").innerText()).includes("95"), "student sees the mark");
});

await step("foundation: messages both ways", async () => {
  await as(page, "student-gimmel-01");
  await page.fill("#msg-body", "Browser check hello");
  await page.click("#send button");
  await page.waitForSelector(".msgs li:has-text('Browser check hello')");
  await as(page, "teacher-a");
  check(await page.locator(".thread:has-text('Browser check hello')").count() === 1, "teacher gets the message");
});

await step("foundation: image and blank whiteboard sources, spotlight", async () => {
  await as(page, "teacher-a", "#/whiteboard");
  await page.waitForSelector("#sheet .blank-board");
  await penStroke(page, [0.3, 0.3], [0.7, 0.5]);
  await page.click("#spot");
  await page.mouse.move(400, 500);
  check(await page.locator(".spotlight").count() === 1, "spotlight on");
  await page.waitForTimeout(800);
  await shot(page, "09-whiteboard-spotlight");
  await page.click("#spot");
  await as(page, "teacher-a", "#/edit/as-diagram");
  await page.waitForSelector("#sheet img.sheet-img");
});

await step("foundation: PowerPoint shows the placeholder message", async () => {
  await as(page, "teacher-a", "#/make?fresh=1");
  await page.setInputFiles("input[data-kind=pptx]", {name: "slides.pptx", mimeType: "application/vnd.openxmlformats-officedocument.presentationml.presentation", buffer: Buffer.from("x")});
  await page.waitForSelector(".toast.error:has-text('PowerPoint')");
});

await step("phone width: every role", async () => {
  const phone = await ctxFor({width: 390, height: 844});
  await phone.page.goto(base);
  await phone.page.evaluate(() => localStorage.clear());
  for (const [who, hash] of [["teacher-a", "#/home"], ["teacher-a", "#/library/f-bereishis"], ["student-gimmel-01", "#/home"], ["admin-1", "#/home"], ["teacher-a", "#/work/sub-ca-1-student-gimmel-02"]]) {
    await as(phone.page, who, hash);
    await phone.page.waitForTimeout(400);
    const overflow = await phone.page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    check(overflow <= 1, `${who} ${hash} scrolls sideways by ${overflow}px on a phone`);
    await shot(phone.page, `10-phone-${who}-${hash.replace(/[^a-z0-9]+/gi, "-")}`);
  }
  await as(phone.page, "teacher-a");
  await phone.page.click(".msg-toggle");
  await phone.page.waitForTimeout(300);
  await shot(phone.page, "11-phone-messages-drawer");
  await phone.context.close();
});

// Later pieces add their own walk-throughs here.
for (const extra of (process.env.EXTRA_STEPS ?? "").split(",").filter(Boolean)) {
  const mod = await import(new URL(extra, import.meta.url));
  await mod.default(ctx, page);
}
try { const mod = await import("./classroom-browser-steps.mjs"); await mod.default(ctx, page); } catch (e) { if (e.code !== "ERR_MODULE_NOT_FOUND") results.push(`FAIL later steps: ${e.message}`); }

await context.close();
await browser.close();
console.log(results.join("\n"));
if (errors.length) console.log("\nConsole errors:\n" + [...new Set(errors)].join("\n"));
process.exit(results.some(r => r.startsWith("FAIL")) || errors.length ? 1 : 0);

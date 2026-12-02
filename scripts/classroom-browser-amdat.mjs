// Classroom: amdat — the teacher chooses the words of the Mishna for each box (אומר, מקרה, דין, טעם); a student who
// takes the same words gets the box right. Run (with a local server on 8001): node scripts/classroom-browser-amdat.mjs [base]
import {chromium} from "playwright-core";
const base = process.argv[2] ?? "http://localhost:8001/classroom/";
const browser = await chromium.launch({channel: "chrome"});
const page = await (await browser.newContext({viewport: {width: 1440, height: 900}})).newPage();
const errs = []; page.on("pageerror", e => errs.push(e.message));
const check = (ok, msg) => console.log((ok ? "ok   " : "FAIL ") + msg);
await page.goto(base + "index.html"); await page.waitForSelector("#viewer");
await page.evaluate(() => localStorage.clear()); await page.reload(); await page.waitForSelector("#viewer");
const as = async (who, hash) => { await page.selectOption("#viewer", who); await page.waitForTimeout(500); await page.evaluate(h => location.hash = h, hash); await page.waitForTimeout(1500); };
const plain = s => String(s).normalize("NFD").replace(/[֑-ׇ]/g, "").replace(/\s+/g, " ").trim();
await as("teacher-a", "#/edit/as-amdat");
await page.waitForSelector("#sheet .w");
// Open the amdat question (it may be folded).
const card = page.locator('[data-item] .amdat.edit').first();
if (!(await card.isVisible())) await page.click("[data-item] [data-fold]");
const buttons = await page.$$eval("[data-amdat-pick]", b => b.length);
check(buttons === 8, `every box has "⇠ from the Mishna" (${buttons} boxes: 2 rows × אומר מקרה דין טעם)`);
const words = await page.$$eval("#sheet .w", w => w.map(x => ({id: x.dataset.w, t: x.textContent})));
const find = target => words.findIndex(w => plain(w.t).replace(/[^א-ת]/g, "") === target);
// Row 1 אומר: "בית שמאי" — the first two words that read בית, שמאי.
const i = words.findIndex((w, k) => plain(w.t) === "בית" && plain(words[k + 1]?.t || "") === "שמאי");
check(i >= 0, "the Mishna has בית שמאי");
await page.click('[data-amdat-pick="0:0"]');
await page.click(`#sheet .w[data-w="${words[i].id}"]`); await page.click(`#sheet .w[data-w="${words[i + 1].id}"]`);
await page.waitForTimeout(900);
const v = await page.inputValue('.amdat.edit [data-cell="0:0"]');
check(plain(v) === "בית שמאי", "the words fill the box: " + v);
check(/2 words/.test(await page.textContent('[data-amdat-pick="0:0"]')), "the button says how many words were taken");
// Row 1 דין: a longer part, chosen first word then last word.
const j = words.findIndex((w, k) => k > i + 1 && plain(w.t).replace(/[^א-ת]/g, "") === "אומרים");
check(j === i + 2, "the Mishna goes on with אומרים");
await page.click('[data-amdat-pick="0:2"]');
await page.click(`#sheet .w[data-w="${words[j + 1].id}"]`); await page.click(`#sheet .w[data-w="${words[j + 4].id}"]`);
await page.waitForTimeout(900);
const din = await page.inputValue('.amdat.edit [data-cell="0:2"]');
check(plain(din).split(" ").length === 4 && !/שמאי/.test(plain(din)), "דין: the next four words of the Mishna: " + din);
// While choosing, every box's words show on the text in its column's color.
await page.click('[data-amdat-pick="1:0"]');
const shown = await page.$$eval("#sheet .w.tg-box", w => w.length);
check(shown >= 6, `while choosing, the boxes already chosen show on the Mishna (${shown} words)`);
await page.screenshot({path: "classroom-amdat-teacher.png"});
await page.keyboard.press("Escape");
// Saved with the assignment.
await page.waitForTimeout(1200);
const saved = await page.evaluate(async () => { const {data, ctx} = window.SchoolClassroom; const a = await data.getAssignment(ctx.viewer, "as-amdat"); return a.items[0].key.cells[0]; });
check(saved[0].words?.length === 2 && plain(saved[0].text) === "בית שמאי" && saved[2].words?.length === 4, "kept with the assignment (the words and the text of each box)");
console.log(errs.join("\n"));
await browser.close();

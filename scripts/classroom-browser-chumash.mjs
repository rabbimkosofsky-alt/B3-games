// Make an assignment, Chumash: the slim top line, Chumash first, the pesukim chooser that remembers where the teacher is up
// to (drafts count), the Chumash look, the question grid, questions set for pesukim, and one pasuk at a time for a boy.
// Local preview with fictional data only.
// Run: node scripts/classroom-browser-chumash.mjs [base URL of the preview] (screenshots go to ./classroom-shots)
import {chromium} from "playwright-core";
import {mkdirSync} from "node:fs";
const root = process.argv[2] || "http://localhost:8001/";
const base = new URL("classroom/index.html", root).href;
const shots = "classroom-shots"; mkdirSync(shots, {recursive: true});
const browser = await chromium.launch({channel: "chrome"});
const page = await (await browser.newContext({viewport: {width: 1440, height: 950}})).newPage();
const errors = []; page.on("pageerror", e => errors.push(e.message));
page.on("dialog", d => d.accept());
let failed = 0;
const check = (ok, msg) => { if (!ok) failed++; console.log((ok ? "ok   " : "FAIL ") + msg); };
const shot = name => page.screenshot({path: `${shots}/chumash-${name}.png`});
const as = async (who, hash) => { await page.goto(`${base}?as=${who}#/home`); await page.waitForSelector("#view > *"); await page.goto(`${base}?as=${who}${hash}`); await page.waitForSelector("#view > *"); await page.waitForTimeout(400); };
// Shemos 4 in the pesukim chooser.
async function chooseShemos4() {
  await page.click("button.source[data-kind=text]");
  await page.waitForSelector("dialog select[name=book]");
  await page.evaluate(async () => {
    const books = await (await fetch("./texts/books.json")).json();
    const f = document.querySelector("dialog form"), b = books.find(x => x.key === "shemos" || x.chapters.some(c => c.texts.some(y => y.id === "shemos-4")));
    f.elements.book.value = b.key; f.elements.book.dispatchEvent(new Event("change"));
    f.elements.chapter.value = String(b.chapters.findIndex(c => c.texts.some(y => y.id === "shemos-4"))); f.elements.chapter.dispatchEvent(new Event("change"));
  });
  await page.waitForFunction(() => document.querySelectorAll("dialog [data-grid] .pk").length > 20);
}

await page.goto(base); await page.waitForSelector("#view > *");
await page.evaluate(() => localStorage.clear());

// 1. Before the material: Chumash is the big first choice; no Mishnayos or Gemara.
await as("teacher-a", "#/make?fresh=1");
const tiles = await page.$$eval("#material .source", l => l.map(x => x.className + "|" + x.textContent.trim().replace(/\s+/g, " ")));
check(/big/.test(tiles[0]) && /^[^|]*\|\S* ?Chumash/.test(tiles[0]) && !tiles.some(t => /Mishnayos|Gemara/.test(t)), "Chumash is the big first choice, no Mishnayos or Gemara: " + tiles[0].split("|")[1].slice(0, 40));
check(await page.locator(".builder-bar #title").count() === 1 && await page.locator(".builder-main > .fields").count() === 0, "the name is on the slim top line (no separate Title box)");
await shot("1-empty");

// 2. First assignment on the perek: pesukim 1–4.
await page.fill("#title", "Shemos 4 part 1 (browser check)");
await chooseShemos4();
await page.click("dialog [data-pk='0']"); await page.click("dialog [data-pk='3']");
check(/Use pesukim 1–4/.test(await page.textContent("dialog button[value=ok]")), "tap the first and the last pasuk: Use pesukim 1–4");
await page.click("dialog button[value=ok]");
await page.waitForSelector("#sheet .text-page .w");
await page.waitForTimeout(900);
check(await page.locator("#sheet .text-page.look-chumash .ch-he .seg").count() === 4 && await page.locator("#sheet .ch-en .seg-en").count() === 4, "it looks like a Chumash: 4 pesukim run together, the translation beside them");
check(/Shemos 4 · pesukim 1–4/.test(await page.textContent("#src-tag")), "the top line shows the pesukim: " + (await page.textContent("#src-tag")).trim());
check(await page.locator(".mat-rail #rail-pesukim").count() === 1 && await page.locator(".mat-rail #spot").count() === 1 && await page.locator(".mat-rail [data-fit]").count() === 1, "the material's buttons are in the rail beside it");
await page.click("#save"); await page.waitForFunction(() => /Saved/.test(document.querySelector("#save-state")?.textContent));

// 3. The next assignment starts where the last one ended (it is a draft: drafts count).
await as("teacher-a", "#/make?fresh=1");
await page.fill("#title", "Shemos 4 part 2 (browser check)");
await chooseShemos4();
const upto = await page.textContent("dialog [data-upto]");
check(/You're up to pasuk 5/.test(upto) && /part 1/.test(upto), "the chooser remembers: " + upto.trim().slice(0, 90));
check(await page.locator("dialog .pk.done").count() === 4 && /Use pesukim 5–8/.test(await page.textContent("dialog button[value=ok]")), "pesukim 1–4 show as done; the next 4 (5–8) are chosen");
await shot("2-pesukim");
await page.click("dialog button[value=ok]");
await page.waitForSelector("#sheet .text-page .w"); await page.waitForTimeout(900);
check(await page.locator("#sheet .ch-he .seg").count() === 4 && await page.getAttribute("#sheet .ch-he .seg", "data-seg") === "4", "only pesukim 5–8 are in the assignment");
check(await page.locator(".perek-bar i.done").count() === 4 && await page.locator(".perek-bar i.now").count() === 4, "the perek bar: 4 done, 4 now");

// 4. Settings: one pasuk at a time.
await page.click("#instr-toggle");
await page.check("#step-pasuk");
await page.click("#instr-done");
check(/one pasuk at a time/.test(await page.textContent("#instr-toggle")), "Settings: one pasuk at a time is on");

// 5. The question grid: Chumash kinds only, the main ones and More.
const main = await page.$$eval(".add-item > .qt-grid [data-add]", l => l.map(b => b.dataset.add));
const more = await page.$$eval(".more-types [data-add]", l => l.map(b => b.dataset.add));
check(main.length === 8 && main.includes("trope") && main.includes("rashi"), "8 main question types: " + main.join(", "));
check(more.length > 0 && ![...main, ...more].some(k => k === "amdat" || k === "flowchart"), "the rest under More, no Mishna or Gemara types: " + more.join(", "));
// Trope for pesukim 5 and 6, one question for each pasuk.
await page.click(".add-item [data-add=trope]");
await page.waitForSelector(".pk-choose");
check(await page.isChecked(".pk-choose [data-pick-each]"), "one question for each pasuk is ticked (one pasuk at a time is on)");
await page.click(".pk-choose [data-pick-seg='6']"); await page.click(".pk-choose [data-pick-seg='7']");
check(/Add for pesukim 5–6/.test(await page.textContent(".pk-choose [data-pick-add]")), "the teacher chooses pesukim 5 and 6");
await shot("3-which-pesukim");
await page.click(".pk-choose [data-pick-add]");
await page.waitForTimeout(500);
const its = await page.evaluate(() => window.SchoolClassroom?.data ? null : null);
const labels = await page.$$eval(".items-editor .item .seg-label", l => l.map(x => x.textContent));
check(labels.join() === "pasuk 5,pasuk 6", "two trope questions, one for each pasuk: " + labels.join(" | "));
// The key of each from the trope marks: only its own pasuk.
for (const n of [1, 2]) {
  const card = page.locator(".items-editor .item").nth(n - 1);
  if (await card.locator("[data-fold]").first().getAttribute("aria-expanded") === "false") await card.locator("[data-fold-title]").click();
  await page.locator(".items-editor .item").nth(n - 1).locator("[data-suggest-trope]").click();
  await page.waitForTimeout(400);
}
await page.waitForTimeout(1200); // the builder saves a moment after a change
const keys = await page.evaluate(async () => {
  const {data, ctx} = window.SchoolClassroom;
  const list = await data.library(ctx.viewer, {folderId: "all"});
  const a = list.find(r => r.assignment.title.startsWith("Shemos 4 part 2"))?.assignment;
  return a ? a.items.map(i => (i.segs ?? []).join() + ":" + (i.key?.stops ?? []).map(w => w.split(":")[0]).join(",")) : ["not found among: " + list.map(r => r.assignment.title).join(" / ")];
});
check(keys.length === 2 && keys.every(k => { const [s, st] = k.split(":"); return st && st.split(",").every(x => x === s); }), "each key has stops only in its own pasuk: " + keys.join(" | "));
// A typed question for the whole passage.
await page.click(".add-item [data-add=typed]");
await page.waitForTimeout(300);
await page.fill(".items-editor .item:last-of-type [data-prompt]", "What sign did Hashem give with Moshe's hand?");
await shot("4-builder");

// 6. Assign to the fictional Gimmel class.
await page.click("#assign"); await page.waitForSelector("#assign-form");
await page.check("input[name=class][value=demo-gimmel]");
await page.click("#go"); await page.waitForSelector("#recent .recent");

// 7. A boy: one pasuk at a time.
await as("student-gimmel-01", "#/home");
await page.click(".recent:has-text('Shemos 4 part 2')");
await page.waitForSelector("#sheet .text-page .w"); await page.waitForTimeout(1200);
check(/you are on pasuk 5/.test(await page.textContent("[data-step-note]")), "the boy is on pasuk 5: " + (await page.textContent("[data-step-note]")).trim());
const lockedNow = await page.$$eval(".items .item", l => l.map(x => x.classList.contains("locked")));
check(lockedNow.join() === "false,true,false", "the pasuk 6 question is closed; the typed question is open");
check(await page.locator("#sheet .ch-he .seg.locked-seg").count() === 3, "pesukim 6–8 are closed on the text");
await page.screenshot({path: `${shots}/chumash-5-boy-pasuk5.png`});
// He tries to mark a stop in pasuk 6 with the pasuk 5 question: it does not count.
const q1 = page.locator(".items .item").first();
await q1.locator("[data-cat=stop]").click();
await page.evaluate(() => document.querySelector('#sheet .w[data-w^="5:"]').click());
await page.waitForTimeout(300);
check(/on pasuk 5/.test(await page.textContent("[data-step-note]")), "a stop outside the question's pasuk is not taken");
// A stop in pasuk 5: pasuk 6 opens.
await page.evaluate(() => { const ws = document.querySelectorAll('#sheet .w[data-w^="4:"]'); ws[ws.length - 1].click(); });
await page.waitForTimeout(500);
check(/on pasuk 6/.test(await page.textContent("[data-step-note]")), "after he marks pasuk 5, pasuk 6 opens: " + (await page.textContent("[data-step-note]")).trim());
check(await page.locator(".items .item.locked").count() === 0 && await page.locator("#sheet .ch-he .seg.locked-seg").count() === 2, "the pasuk 6 question and pasuk 6 open; 7–8 stay closed");
await page.screenshot({path: `${shots}/chumash-6-boy-pasuk6.png`});

console.log(errors.length ? "page errors: " + errors.join(" | ") : "no page errors");
console.log(failed ? `${failed} FAILED` : "all passed");
await browser.close();

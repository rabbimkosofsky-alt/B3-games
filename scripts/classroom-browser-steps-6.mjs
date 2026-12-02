// Browser walk-throughs for build-order step 7 (smart import). Loaded by classroom-browser-steps-5.mjs.
export default async function importSteps(t, page) {
  const {as, shot, check, step, ctxFor} = t;
  const pdfPath = new URL("../classroom/samples/sample-worksheet.pdf", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");

  await step("import: PDF worksheet → questions found → keep PDF with answer boxes", async () => {
    await as(page, "teacher-a", "#/import");
    await page.setInputFiles("#file", pdfPath);
    await page.waitForSelector(".import-list li");
    const n = await page.locator(".import-list li").count();
    check(n === 5, `five questions found in the sample PDF (${n})`);
    const types = await page.locator(".import-list select").evaluateAll(s => s.map(x => x.value));
    check(types[1] === "mark" && types[2] === "match_translations" && types[3] === "typed", `types guessed: ${types.join(",")}`);
    await shot(page, "70-import-review");
    check((await page.locator("#text-warn").innerText()).includes("need"), "warns that word-marking questions need a text");
    await page.fill("#imp-title", "Browser check import PDF");
    await page.click("#create");
    await page.waitForSelector("#sheet canvas.pdf-page");
    await page.waitForSelector(".items-editor .item");
    check(await page.locator(".items-editor .item").count() === 5, "five questions in the builder");
    await shot(page, "71-import-builder-pdf");
  });

  await step("import: pasted worksheet with a passage → work types kept on the text", async () => {
    await as(page, "teacher-a", "#/home");
    await as(page, "teacher-a", "#/import");
    await page.fill("#paste", ["Bereishis perek 1", "1. What was created first?", "2. Circle the words that tell us it was good.", "3. Who is speaking in pasuk 3? Mark the quote and the narration.", "4. Mark the trope stops.", "5. Make a timeline of the six days."].join("\n"));
    await page.click("#detect");
    await page.waitForSelector(".import-list li");
    check(await page.locator("input[name=mat][value=text]").isChecked(), "Bereishis suggested as the material");
    await page.selectOption('[data-type="3"]', "trope");
    await page.uncheck('[data-inc="0"]');
    await page.click("#create");
    await page.waitForSelector("#sheet .text-page");
    const kinds = await page.evaluate(async () => { const {data, ctx} = window.SchoolClassroom; const id = await data.lastPlace(ctx.viewer); return (await data.getAssignment(ctx.viewer, id)).items.map(i => i.type); });
    check(kinds.join() === "mark,quote,trope,timeline", `items ${kinds.join()}`);
  });

  await step("import: phone width", async () => {
    const phone = await ctxFor({width: 390, height: 844});
    await phone.page.goto(t.base);
    await phone.page.evaluate(() => localStorage.clear());
    await as(phone.page, "teacher-a", "#/import");
    await phone.page.fill("#paste", "1. What was created first?\n2. Circle the words that tell us it was good.");
    await phone.page.click("#detect");
    await phone.page.waitForSelector(".import-list li");
    const overflow = await phone.page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    check(overflow <= 1, `scrolls sideways by ${overflow}px`);
    await shot(phone.page, "72-phone-import");
    await phone.context.close();
  });

  try { const more = await import("./classroom-browser-steps-7.mjs"); await more.default(t, page); }
  catch (e) { if (e.code !== "ERR_MODULE_NOT_FOUND") throw e; }
}

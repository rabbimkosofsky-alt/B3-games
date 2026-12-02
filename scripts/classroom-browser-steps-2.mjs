// Browser walk-throughs for build-order step 3 (core work types). Loaded by classroom-browser-steps.mjs.
export default async function workTypeSteps(t, page) {
  const {as, shot, check, step, ctxFor} = t;
  const word = (id, scope = "#sheet") => page.click(`${scope} .w[data-w="${id}"]`);
  const item = id => `[data-item="${id}"]`;

  await step("work types: student answers questions, quote, wordbox and typed; turns in", async () => {
    await as(page, "student-gimmel-01", "#/work/sub-ca-4-student-gimmel-01");
    await page.waitForSelector("#sheet .w");
    await page.click(`${item("i-sel")} [data-cat=q1]`); await word("0:3"); await word("0:6");
    await page.click(`${item("i-sel")} [data-cat=q2]`); await word("2:2"); await word("2:3");
    check(await page.locator("#sheet .w.tg-box").count() === 6, "six words boxed");
    check(await page.locator('#sheet .w[data-w="0:3"][data-badge="1"]').count() === 1, "question number badge on the first word");
    await shot(page, "30-student-select");
    await page.click(`${item("i-quote")} [data-cat=narration]`); await word("2:0"); await word("2:1");
    await page.click(`${item("i-quote")} [data-cat=quote]`); await word("2:2"); await word("2:3");
    await page.click(`${item("i-quote")} [data-cat=narration]`); await word("2:4"); await word("2:5"); // וַיְהִי־ אוֹר: two words (maqaf)
    check(await page.locator("#sheet .w.tg-highlight").count() === 6, "the six words of pasuk 3 highlighted (וַיְהִי־ and אוֹר are two)");
    await shot(page, "31-student-quote");
    // The wordbox opens in the middle of the screen (its word lit up in the text); Done puts it back.
    await page.click(`${item("i-wb")} .wb-card [data-open]`);
    const wb = ".wb-pop .wordbox";
    await page.click(`${wb} [data-slot="0"]`); await page.click(`${wb} .wb-tiles [data-t="הָ"]`);
    await page.click(`${wb} [data-slot="1"]`);
    for (const l of ["אָ", "רֶ", "ץ"]) await page.click(`${wb} .wb-tiles [data-t="${l}"]`);
    await page.fill(`${wb} [data-meaning="0"]`, "the"); await page.fill(`${wb} [data-meaning="1"]`, "earth"); await page.fill(`${wb} [data-whole]`, "the earth");
    check(await page.locator("#sheet .w.wb-focus").count() === 1, "the wordbox's word is lit up in the text");
    await shot(page, "32-student-wordbox");
    await page.click(".wb-pop [data-close]");
    await page.fill(`${item("i-typed")} textarea`, "To show that Hashem made everything.");
    await page.waitForTimeout(900);
    await page.click("#turn-in");
    await page.waitForSelector(".banner:has-text('Turned in')");
  });

  await step("work types: teacher sees automatic scores and the comparison", async () => {
    await as(page, "teacher-a", "#/work/sub-ca-4-student-gimmel-01");
    await page.waitForSelector(`${item("i-sel")} .score`);
    const scores = await page.locator(".item .score").allInnerTexts();
    check(scores[0].startsWith("2 / 2") && scores[1].startsWith("3 / 3") && scores[2].startsWith("5 / 5"), `scores ${scores.join(" | ")}`);
    await page.click(`${item("i-sel")} [data-show]`);
    check(await page.locator("#sheet .w.ok").count() === 6 && await page.locator("#sheet .w.bad").count() === 0, "comparison marks all correct");
    await shot(page, "33-teacher-review-scores");
  });

  await step("work types: teacher builds trope and Rashi; student marks trope", async () => {
    await t.newTextAssignment("bereishis-1", {from: 0, to: 0, showTr: false, title: "Browser check trope and Rashi"});
    await page.selectOption(".items-editor [data-add]", "trope");
    await page.click("[data-suggest-trope]");
    await page.waitForSelector(".items-editor :text('4 stops, 4 groups')");
    await page.selectOption(".items-editor [data-add]", "rashi");
    const rashiCard = ".items-editor .item:last-of-type";
    await page.click(`${rashiCard} [data-cat=question]`);
    await page.click(`${rashiCard} .rashi-work .w[data-w="r:0"]`); await page.click(`${rashiCard} .rashi-work .w[data-w="r:2"]`);
    check(await page.locator(`${rashiCard} .rashi-work .w.tg-box`).count() === 3, "Rashi key marked");
    await page.waitForTimeout(900);
    await shot(page, "34-builder-trope-rashi");
    await t.assignTo();
    await t.openAsStudent("Browser check trope and Rashi");
    const trope = ".item:has-text('Marking trope')";
    await page.click(`${trope} [data-cat=group]`); await word("0:0"); await word("0:2");
    await page.click(`${trope} [data-cat=stop]`); await word("0:2"); await word("0:6");
    check(await page.locator("#sheet .w.stop").count() === 2 && await page.locator("#sheet .w.tg-circle").count() === 3, "circle and stops drawn");
    const rashi = ".item:has-text('Rashi')";
    await page.click(`${rashi} [data-cat=question]`);
    await page.click(`${rashi} .rashi-work .w[data-w="r:0"]`); await page.click(`${rashi} .rashi-work .w[data-w="r:2"]`);
    await page.waitForTimeout(900);
    await shot(page, "35-student-trope-rashi");
    await page.click("#turn-in");
    await page.waitForSelector(".banner:has-text('Turned in')");
    const grade = await page.evaluate(async () => { const {data, ctx} = window.SchoolClassroom; const rows = await data.studentHome(ctx.viewer); return rows.find(r => r.assignment.title === "Browser check trope and Rashi").submission.grade; });
    check(grade.items[0].earned === 2 && grade.items[0].possible === 8, `trope graded: ${JSON.stringify(grade.items[0])}`);
    check(grade.items[1].earned === 1, "Rashi question graded");
  });

  await step("work types: amdat with words from the Mishna", async () => {
    await as(page, "teacher-a", "#/assign/as-amdat");
    await page.check("input[name=class][value=demo-gimmel]");
    await page.click("#go");
    await page.waitForSelector("#recent .recent");
    await t.openAsStudent("Shabbos 1:5 amdat");
    await page.click('.amdat [data-from-text="0:0"]');
    await word("4:0"); await word("4:1");
    await page.waitForTimeout(500);
    check((await page.inputValue('.amdat [data-cell="0:0"]')).normalize("NFD").replace(/[֑-ׇ]/g, "").includes("בית שמאי"), "words picked from the Mishna into the cell");
    await page.fill('.amdat [data-cell="0:1"]', "soaking ink and dyes");
    await page.waitForTimeout(900);
    await shot(page, "36-student-amdat");
  });

  await step("work types: phone width", async () => {
    const phone = await ctxFor({width: 390, height: 844});
    await phone.page.goto(t.base);
    await phone.page.evaluate(() => localStorage.clear());
    await as(phone.page, "student-gimmel-02", "#/work/sub-ca-4-student-gimmel-02");
    await phone.page.waitForSelector("#sheet .w");
    await phone.page.click('[data-item="i-sel"] [data-cat=q1]');
    await phone.page.click('#sheet .w[data-w="0:3"]'); await phone.page.click('#sheet .w[data-w="0:6"]');
    const overflow = await phone.page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    check(overflow <= 1, `scrolls sideways by ${overflow}px`);
    await shot(phone.page, "37-phone-work-types");
    await phone.page.locator('[data-item="i-wb"]').scrollIntoViewIfNeeded();
    await shot(phone.page, "38-phone-wordbox");
    await phone.context.close();
  });

  try { const more = await import("./classroom-browser-steps-3.mjs"); await more.default(t, page); }
  catch (e) { if (e.code !== "ERR_MODULE_NOT_FOUND") throw e; }
}

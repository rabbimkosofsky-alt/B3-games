// Browser walk-throughs for build-order step 4 (teacher workflow). Loaded by classroom-browser-steps-2.mjs.
export default async function workflowSteps(t, page) {
  const {as, shot, check, step, ctxFor} = t;

  await step("workflow: save a template and apply it to another passage", async () => {
    await as(page, "teacher-a", "#/edit/as-chumash");
    await page.waitForSelector("#sheet .w");
    check(await page.isHidden("#instr-box") && /10 tokens/.test(await page.textContent("#instr-toggle")), "instructions folded to one line that shows the tokens");
    await page.click("#instr-toggle");
    check(await page.inputValue("#token-value") === "10", "token value shown in the instructions panel");
    await page.click("#instr-done");
    await page.click(".save-group summary"); // Save as template is in the Save menu
    await page.click("[data-action=save-template]");
    await page.fill("dialog input[name=name]", "Browser check template");
    await page.click("dialog button.primary");
    await page.waitForSelector(".toast:has-text('Template saved')");
    await as(page, "teacher-a", "#/templates");
    await page.click(".thumb:has-text('Browser check template') [data-use]");
    await t.chooseText(page, "bereishis-1");
    await page.selectOption("dialog select[name=from]", "3"); await page.selectOption("dialog select[name=to]", "5");
    await page.click("dialog button.primary");
    await page.waitForSelector(".items-editor .item");
    check(await page.locator(".items-editor .item").count() === 4, "four questions from the template");
    check(/10 tokens/.test(await page.textContent("#instr-toggle")), "template set the token value");
    await shot(page, "40-template-applied");
  });

  await step("workflow: live view while the student works (two tabs)", async () => {
    const studentTab = await page.context().newPage();
    try {
    await as(page, "teacher-a", "#/work/sub-ca-4-student-gimmel-03");
    await page.waitForSelector('[data-item="i-sel"] .score');
    check((await page.locator('[data-item="i-sel"] .score').innerText()).startsWith("0 /"), "starts at 0");
    await as(studentTab, "student-gimmel-03", "#/work/sub-ca-4-student-gimmel-03");
    await studentTab.waitForSelector("#sheet .w");
    await studentTab.click('[data-item="i-sel"] [data-cat=q1]');
    await studentTab.click('#sheet .w[data-w="0:3"]'); await studentTab.click('#sheet .w[data-w="0:6"]');
    await page.waitForFunction(() => document.querySelector('[data-item="i-sel"] .score')?.textContent.startsWith("1 /"), null, {timeout: 8000});
    await page.bringToFront();
    await shot(page, "41-teacher-live-view");
    } finally { await studentTab.close(); await page.bringToFront(); }
  });

  await step("workflow: override, comments with a voice note, return with mark, tokens", async () => {
    await as(page, "student-gimmel-02", "#/work/sub-ca-4-student-gimmel-02");
    await page.waitForSelector('[data-item="i-typed"] textarea');
    await page.fill('[data-item="i-typed"] textarea', "So we know Hashem made the world");
    await page.waitForTimeout(900);
    await page.click("#turn-in");
    await page.waitForSelector(".banner:has-text('Turned in')");
    await as(page, "teacher-a", "#/work/sub-ca-4-student-gimmel-02");
    await page.waitForSelector(".grade-table");
    await page.fill('[data-override="i-typed"]', "1");
    await page.press('[data-override="i-typed"]', "Tab");
    await page.waitForSelector(".toast:has-text('Points saved')");
    await page.fill("#comment-body", "Good thinking on question 4.");
    await page.click("#comment-form button.primary");
    await page.waitForSelector(".comments li:has-text('Good thinking')");
    await page.click("#record");
    await page.waitForSelector("#rec-state:has-text('Recording')");
    await page.waitForTimeout(1300);
    await page.click("#record");
    await page.waitForSelector(".comments audio", {timeout: 8000});
    await page.click("#use-percent");
    const pct = await page.inputValue("#mark");
    check(/^\d+$/.test(pct), `percent used as the mark (${pct})`);
    await shot(page, "42-teacher-grading-comments");
    await page.click("#return-marked");
    await page.waitForSelector(".chip.st-returned_marked");
    await page.waitForSelector(".review :text('10 tokens given')");
    await as(page, "student-gimmel-02");
    check((await page.locator("#my-tokens").innerText()).includes("10"), "student sees 10 tokens");
    await page.click('.recent:has-text("Bereishis 1:1–3")');
    await page.waitForSelector(".comment-panel .comments li");
    check(await page.locator(".comment-panel audio").count() === 1, "student can play the voice note");
    check(await page.locator(".item .score").count() === 4, "student sees scores after return");
    await page.locator(".comment-panel").scrollIntoViewIfNeeded();
    await shot(page, "43-student-returned-comments");
  });

  await step("workflow: phone width review panel", async () => {
    const phone = await ctxFor({width: 390, height: 844});
    await phone.page.goto(t.base);
    await phone.page.evaluate(() => localStorage.clear());
    await as(phone.page, "teacher-a", "#/work/sub-ca-1-student-gimmel-02");
    await phone.page.waitForSelector("#review");
    const overflow = await phone.page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    check(overflow <= 1, `scrolls sideways by ${overflow}px`);
    await phone.page.locator("#review").scrollIntoViewIfNeeded();
    await shot(phone.page, "44-phone-review");
    await phone.context.close();
  });

  try { const more = await import("./classroom-browser-steps-4.mjs"); await more.default(t, page); }
  catch (e) { if (e.code !== "ERR_MODULE_NOT_FOUND") throw e; }
}

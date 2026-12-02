// Browser walk-throughs for Rabbi Kosofsky's first round of feedback (Nov 28, 2026). Loaded by classroom-browser-steps-6.mjs.
export default async function feedbackSteps(t, page) {
  const {as, shot, check, step, ctxFor} = t;
  const sheetWindow = p => p.evaluate(() => {
    const w = document.querySelector("#sheet-window"), r = w.getBoundingClientRect();
    return {w: r.width, h: r.height, top: r.top, bottom: r.bottom, scrollH: w.scrollHeight, clientH: w.clientHeight, vh: window.innerHeight, scrollW: document.documentElement.scrollWidth - window.innerWidth};
  });

  await step("feedback: text-based questions work right after choosing a text", async () => {
    await as(page, "teacher-a", "#/make?fresh=1&n=1");
    const before = await page.$$eval(".items-editor [data-add] option[disabled]", os => os.length);
    check(before > 0, "word-marking kinds wait for a text");
    await page.click("button.source[data-kind=text]");
    await t.chooseText(page, "shemos-3");
    await page.selectOption("dialog select[name=to]", "5");
    await page.click("dialog button.primary");
    await page.waitForSelector("#sheet .text-page .w");
    const after = await page.$$eval(".items-editor [data-add] option[disabled]", os => os.length);
    check(after === 0, `every kind of question can be added once the text is chosen (${after} still disabled)`);
    await page.selectOption(".items-editor [data-add]", "select");
    await page.fill(".items-editor [data-q]", "Where did Moshe see the bush?");
    await page.click(".items-editor .item [data-cat]:not([data-cat=erase])");
    await page.click('#sheet .w[data-w="1:0"]'); await page.click('#sheet .w[data-w="1:3"]');
    await page.waitForTimeout(900);
    const a = await page.evaluate(async () => { const {data, ctx} = window.SchoolClassroom; const id = await data.lastPlace(ctx.viewer); return data.getAssignment(ctx.viewer, id); });
    check(a.source.text_id === "shemos-3" && a.items[0].key.spans[0]?.words.length === 4, "answer marked on the text and saved");
    await shot(page, "80-text-questions-after-choosing");
  });

  await step("feedback: questions fold when done and open again to edit", async () => {
    await page.selectOption(".items-editor [data-add]", "typed");
    check(await page.locator(".items-editor .item.folded").count() === 1, "the first question folded when the next was added");
    check((await page.textContent(".items-editor .item.folded .fold-sum")).includes("Where did Moshe"), "folded card shows the question");
    await page.click(".items-editor .item:not(.folded) [data-fold]:has-text('Done')");
    check(await page.locator(".items-editor .item.folded").count() === 2, "Done folds the question");
    await page.click(".items-editor .item.folded >> nth=0 >> button:has-text('Edit')");
    check(await page.inputValue(".items-editor .item:not(.folded) [data-q]") === "Where did Moshe see the bush?", "opened again, still editable");
    await page.fill(".items-editor .item:not(.folded) [data-q]", "Where did Moshe see the burning bush?");
    await page.waitForTimeout(900);
    const a = await page.evaluate(async () => { const {data, ctx} = window.SchoolClassroom; return data.getAssignment(ctx.viewer, await data.lastPlace(ctx.viewer)); });
    check(a.items[0].config.questions[0].prompt === "Where did Moshe see the burning bush?", "edit saved");
  });

  await step("feedback: instructions are a button; tokens are an option inside them", async () => {
    check(await page.isHidden("#instr-box"), "instructions start folded");
    const top0 = await page.evaluate(() => document.querySelector(".items-editor").getBoundingClientRect().top);
    await page.click("#instr-toggle");
    await page.fill("#instructions", "Read the pesukim first.");
    check(await page.isHidden("#token-value"), "token amount hidden until tokens are turned on");
    await page.check("#token-on");
    await page.fill("#token-value", "7");
    await page.click("#instr-done");
    await page.waitForTimeout(900);
    check(/Read the pesukim first.*7 tokens/.test(await page.textContent("#instr-toggle")), "one-line summary of instructions and tokens");
    const top1 = await page.evaluate(() => document.querySelector(".items-editor").getBoundingClientRect().top);
    check(top1 - top0 < 50, `questions stay near the top (${top0} → ${top1})`);
    const a = await page.evaluate(async () => { const {data, ctx} = window.SchoolClassroom; return data.getAssignment(ctx.viewer, await data.lastPlace(ctx.viewer)); });
    check(a.instructions === "Read the pesukim first." && a.token_value === 7, "saved");
    await shot(page, "81-instructions-folded");
  });

  await step("feedback: question size bigger and smaller, remembered", async () => {
    const size = () => page.evaluate(() => parseFloat(getComputedStyle(document.querySelector(".builder-side")).fontSize));
    const s0 = await size();
    await page.click("[data-qs='1']"); await page.click("[data-qs='1']");
    const s1 = await size();
    check(s1 > s0 * 1.2, `bigger (${s0} → ${s1})`);
    await page.reload(); await page.waitForSelector(".builder-side");
    check(Math.abs(await size() - s1) < 0.5, "remembered after reload");
    await page.click("[data-qs='-1']"); await page.click("[data-qs='-1']"); await page.click("[data-qs='-1']");
    check(await size() < s0, "smaller");
    await page.click("[data-qs='1']");
    await shot(page, "82-question-size");
  });

  await step("feedback: PDF in a page-sized window that scrolls inside itself; marks stay on the page", async () => {
    await as(page, "teacher-a", "#/edit/as-worksheet");
    await page.waitForSelector("#sheet .pdf-page");
    await page.waitForTimeout(600);
    const g = await sheetWindow(page);
    check(Math.abs(g.w / g.h - 8.5 / 11) < 0.02, `8.5 × 11 window (${Math.round(g.w)}×${Math.round(g.h)})`);
    check(g.h <= g.vh - 20, `the whole window fits on the screen (${Math.round(g.h)} of ${g.vh})`);
    check(g.scrollH > g.clientH + 50, "the PDF scrolls inside the window");
    const pageH = await page.evaluate(() => document.documentElement.scrollHeight);
    // Scroll the window halfway and draw: the mark is saved where it is on the PDF, not where it is on the screen.
    await page.evaluate(() => { const w = document.querySelector("#sheet-window"); w.scrollTop = (w.scrollHeight - w.clientHeight) / 2; });
    await page.waitForTimeout(300);
    const before = await page.evaluate(async () => (await window.SchoolClassroom.data.getAssignment(window.SchoolClassroom.ctx.viewer, "as-worksheet")).teacher_marks.length);
    await page.waitForTimeout(450);
    await page.evaluate(() => window.FTTAnnotate.select("pen"));
    const box = await page.locator("#sheet-window").boundingBox();
    await page.mouse.move(box.x + box.width * 0.3, box.y + box.height * 0.5); await page.mouse.down();
    for (let i = 1; i <= 6; i++) await page.mouse.move(box.x + box.width * (0.3 + i * 0.05), box.y + box.height * 0.5);
    await page.mouse.up();
    await page.waitForTimeout(1000);
    const st = await page.evaluate(async () => {
      const w = document.querySelector("#sheet-window"), s = document.querySelector("#sheet");
      const a = await window.SchoolClassroom.data.getAssignment(window.SchoolClassroom.ctx.viewer, "as-worksheet");
      const m = a.teacher_marks.at(-1), expected = (w.scrollTop + w.clientHeight * 0.5) / s.scrollHeight;
      const cap = [...document.querySelectorAll("body > *")].map(e => e.shadowRoot ?? e).flatMap(r => [...r.querySelectorAll?.("*") ?? []]).find(e => e.dataset?.tool === "pen");
      return {n: a.teacher_marks.length, y: m.points[0].y, expected, cap: cap ? cap.getBoundingClientRect().toJSON() : null, win: w.getBoundingClientRect().toJSON()};
    });
    check(st.n === before + 1, "mark saved");
    check(Math.abs(st.y - st.expected) < 0.02, `mark saved at its place on the PDF (${st.y.toFixed(3)} vs ${st.expected.toFixed(3)})`);
    if (st.cap) check(st.cap.top >= st.win.top - 1 && st.cap.bottom <= st.win.bottom + 1, "drawing stays inside the window");
    await page.evaluate(() => window.FTTAnnotate.select("pointer"));
    check(pageH < 1400, `the page itself stays short (${pageH}px)`);
    await shot(page, "83-pdf-window");
    await page.click("[data-fit]");
    const wide = await sheetWindow(page);
    check(wide.w > g.w + 50 && wide.h <= wide.vh - 20, `Wider uses the column and still fits on the screen (${Math.round(wide.w)}×${Math.round(wide.h)})`);
    await page.click("[data-fit]");
  });

  await step("feedback: the student sees the PDF in the same page-sized window", async () => {
    const stu = await ctxFor({width: 1280, height: 800});
    try {
      await as(stu.page, "student-gimmel-01", "#/work/sub-ca-1-student-gimmel-01");
      await stu.page.waitForSelector("#sheet-window #sheet .pdf-page");
      await stu.page.waitForTimeout(500);
      const g = await sheetWindow(stu.page);
      check(Math.abs(g.w / g.h - 8.5 / 11) < 0.02, "student window is 8.5 × 11 too");
      check(g.scrollH > g.clientH + 50, "scrolls inside the window");
      await shot(stu.page, "84-student-pdf-window");
    } finally { await stu.context.close(); }
  });

  await step("feedback: library picker has Chumash, six masechtos and three perakim of Bava Metzia", async () => {
    await as(page, "teacher-a", "#/make?fresh=1&n=2");
    await page.click("button.source[data-kind=text]");
    await page.waitForSelector("dialog select[name=book]");
    const books = await page.$$eval("dialog select[name=book] option", os => os.map(o => o.textContent));
    for (const name of ["Bereishis", "Shemos", "Berachos", "Shabbos", "Rosh Hashana", "Taanis", "Sukka", "Sanhedrin", "Bava Metzia"]) check(books.some(b => b.startsWith(name)), `${name} in the picker`);
    await page.selectOption("dialog select[name=book]", "shemos");
    check(await page.locator("dialog select[name=chapter] option").count() === 40, "40 perakim of Shemos");
    check(await page.isHidden("dialog [data-amud-row]"), "no amud for Chumash");
    await page.selectOption("dialog select[name=book]", "bava-metzia");
    const perakim = await page.$$eval("dialog select[name=chapter] option", os => os.map(o => o.textContent));
    check(perakim.length === 3 && perakim[0].includes("Eilu Metzios") && perakim[1].includes("HaMafkid") && perakim[2].includes("HaSocher"), perakim.join(" / "));
    await page.selectOption("dialog select[name=chapter]", "2");
    const amudim = await page.$$eval("dialog select[name=text] option", os => os.map(o => o.value));
    check(amudim[0] === "bava-metzia-75b" && amudim.at(-1) === "bava-metzia-83a" && amudim.length === 16, amudim.join(","));
    await page.selectOption("dialog select[name=text]", "bava-metzia-76a");
    await shot(page, "85-picker");
    await page.click("dialog button.primary");
    await page.waitForSelector("dialog select[name=from]");
    check(await page.isChecked("dialog input[name=layout][value=column]"), "one column by default");
    await page.click("dialog button.primary");
    await page.waitForSelector("#sheet .daf .w");
    check(await page.locator("#sheet .daf-rashi .cmt").count() > 0 && await page.locator("#sheet .daf-tosafos .cmt").count() > 0, "Rashi and Tosafos on the daf");
    check(await page.inputValue("#title") === "Bava Metzia 76a", "title from the daf");
  });

  await step("feedback: line by line with blank lines the teacher fills in during the lesson; students see them live", async () => {
    await as(page, "teacher-a", "#/make?fresh=1&n=3");
    await page.click("button.source[data-kind=text]");
    await t.chooseText(page, "bereishis-2");
    await page.selectOption("dialog select[name=to]", "3");
    await page.check("dialog input[name=layout][value=lines]");
    await page.check("dialog input[name=translation][value=fill]");
    await page.click("dialog button.primary");
    await page.waitForSelector("#sheet .tr-grid");
    const lines = await page.locator("#sheet .tr-grid .he-cell").count();
    check(lines > 4 && await page.locator("#sheet .fill-in").count() === lines, `each line has a blank (${lines} lines)`);
    await page.fill("#title", "Browser check line by line");
    await page.fill("#sheet .fill-in >> nth=0", "The heaven and the earth were finished");
    await page.waitForTimeout(900);
    await shot(page, "86-lines-fill-teacher");
    await t.assignTo();
    // A second tab in the same browser shares the fictional data (like a student on another device with the real backend).
    const stuPage = await page.context().newPage();
    await stuPage.setViewportSize({width: 390, height: 844});
    const stu = {page: stuPage, context: {close: () => stuPage.close()}};
    try {
      await as(stu.page, "student-gimmel-02", "#/home");
      await stu.page.click("text=Browser check line by line");
      await stu.page.waitForSelector("#sheet .tr-grid");
      check((await stu.page.textContent("#sheet .fill-out >> nth=0")) === "The heaven and the earth were finished", "student sees the filled line");
      check(await stu.page.locator("#sheet .fill-in").count() === 0, "students cannot type in the teacher's lines");
      // The teacher fills the next line during the lesson.
      await as(page, "teacher-a", "#/library");
      const id = await page.evaluate(async () => { const {data, ctx} = window.SchoolClassroom; return data.lastPlace(ctx.viewer); });
      await as(page, "teacher-a", `#/edit/${id}`);
      await page.waitForSelector("#sheet .fill-in");
      await page.fill("#sheet .fill-in >> nth=1", "and all their array");
      await stu.page.waitForFunction(() => document.querySelectorAll("#sheet .fill-out")[1]?.textContent === "and all their array", null, {timeout: 6000});
      const g = await sheetWindow(stu.page);
      check(g.scrollW <= 1, `phone: no sideways scroll (${g.scrollW})`);
      await shot(stu.page, "87-lines-fill-student-phone");
    } finally { await stu.context.close(); }
  });

  await step("feedback: line by line with the translation shown, and one column with it hidden", async () => {
    await as(page, "teacher-a", "#/make?fresh=1&n=4");
    await page.click("button.source[data-kind=text]");
    await t.chooseText(page, "mishnah-sukka-1");
    await page.check("dialog input[name=layout][value=lines]");
    await page.check("dialog input[name=translation][value=shown]");
    await page.click("dialog button.primary");
    await page.waitForSelector("#sheet .tr-grid .seg-tr");
    check(await page.locator("#sheet .tr-grid tr.first").count() === await page.locator("#sheet .seg-tr").count(), "translation beside each mishna");
    await shot(page, "88-lines-shown");
    await page.click("#src-options");
    await page.check("dialog input[name=layout][value=column]");
    await page.check("dialog input[name=translation][value=hidden]");
    await page.click("dialog button.primary");
    await page.waitForSelector("#sheet .segs .seg");
    check(await page.locator("#sheet .tr").count() === 0, "translation hidden in one column");
  });

  await step("feedback: phone width builder", async () => {
    const phone = await ctxFor({width: 390, height: 844});
    try {
      await as(phone.page, "teacher-a", "#/edit/as-worksheet");
      await phone.page.waitForSelector("#sheet .pdf-page");
      const g = await sheetWindow(phone.page);
      check(g.scrollW <= 1, `no sideways scroll (${g.scrollW})`);
      check(g.h < g.vh, "window fits the phone screen");
      await shot(phone.page, "89-phone-builder");
    } finally { await phone.context.close(); }
  });

  await step("feedback: questions below the text get their own window; text and questions scroll separately, both on screen", async () => {
    await as(page, "teacher-a", "#/edit/as-chumash");
    await page.waitForSelector(".items-editor [data-layout]");
    await page.selectOption(".items-editor [data-layout]", "below");
    await page.waitForTimeout(900);
    const stuPage = await page.context().newPage();
    try {
      await stuPage.setViewportSize({width: 1280, height: 800});
      await as(stuPage, "student-gimmel-03", "#/work/sub-ca-4-student-gimmel-03");
      await stuPage.waitForSelector(".work.split .work-sections .item");
      const geo = () => stuPage.evaluate(() => {
        const r = s => document.querySelector(s).getBoundingClientRect();
        const w = document.querySelector("#sheet-window"), q = document.querySelector(".work-sections");
        return {win: r("#sheet-window").toJSON(), qs: r(".work-sections").toJSON(), winTop: w.scrollTop, qTop: q.scrollTop, qScroll: q.scrollHeight > q.clientHeight, vh: innerHeight};
      });
      await stuPage.evaluate(() => document.querySelector(".work-main").scrollIntoView());
      let g = await geo();
      check(g.win.top >= -1 && g.qs.bottom <= g.vh + 1 && g.win.height > 150 && g.qs.height > 150, `text and questions both on screen (${Math.round(g.win.height)} + ${Math.round(g.qs.height)} of ${g.vh})`);
      check(g.qScroll, "the questions scroll inside their own window");
      await stuPage.mouse.move(g.qs.x + g.qs.width / 2, g.qs.y + g.qs.height / 2);
      await stuPage.mouse.wheel(0, 400);
      await stuPage.waitForTimeout(300);
      const g2 = await geo();
      check(g2.qTop > 0 && g2.winTop === g.winTop && Math.abs(g2.win.top - g.win.top) < 1, "scrolling the questions leaves the text where it is");
      // Drag the bar down: more room for the text.
      const bar = await stuPage.locator(".split-bar").boundingBox();
      await stuPage.mouse.move(bar.x + bar.width / 2, bar.y + bar.height / 2); await stuPage.mouse.down();
      await stuPage.mouse.move(bar.x + bar.width / 2, bar.y + 120, {steps: 6}); await stuPage.mouse.up();
      const g3 = await geo();
      check(g3.win.height > g.win.height + 60 && g3.qs.bottom <= g3.vh + 1, "dragging the bar gives the text more room");
      await stuPage.reload(); await stuPage.waitForSelector(".work.split .work-sections .item");
      check(Math.abs((await geo()).win.height - g3.win.height) < 4, "the split is remembered");
      // Marking words on the text from a question still works across the two windows.
      await stuPage.click('[data-item="i-sel"] [data-cat]:not([data-cat=erase]) >> nth=0');
      await stuPage.click('#sheet .w[data-w="0:0"]'); await stuPage.click('#sheet .w[data-w="0:1"]');
      await stuPage.waitForTimeout(900);
      check(await stuPage.locator("#sheet .w.tg").count() >= 2, "words marked on the text while the question is in the other window");
      await shot(stuPage, "90-split-text-questions");
      // Phone: "on the side" falls below the text, so it splits too.
      await as(page, "teacher-a", "#/edit/as-chumash");
      await page.waitForSelector(".items-editor [data-layout]");
      await page.selectOption(".items-editor [data-layout]", "side");
      await page.waitForTimeout(900);
      await stuPage.setViewportSize({width: 390, height: 844});
      await as(stuPage, "student-gimmel-03", "#/work/sub-ca-4-student-gimmel-03#x");
      await stuPage.goto(t.base + "?as=student-gimmel-03#/work/sub-ca-4-student-gimmel-03");
      await stuPage.waitForSelector(".work.split-narrow .work-sections .item");
      await stuPage.evaluate(() => document.querySelector(".work-main").scrollIntoView());
      const p = await geo();
      check(p.win.height > 150 && p.qs.height > 150 && p.qs.bottom <= p.vh + 1, `phone: both windows on screen (${Math.round(p.win.height)} + ${Math.round(p.qs.height)})`);
      check(await stuPage.evaluate(() => document.documentElement.scrollWidth - innerWidth) <= 1, "phone: no sideways scroll");
      await shot(stuPage, "91-split-phone");
    } finally { await stuPage.close(); }
  });

  try { const more = await import("./classroom-browser-steps-8.mjs"); await more.default(t, page); }
  catch (e) { if (e.code !== "ERR_MODULE_NOT_FOUND") throw e; }
}

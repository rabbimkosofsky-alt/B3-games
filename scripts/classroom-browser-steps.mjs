// Browser walk-throughs for build-order steps 2–7 (loaded by classroom-browser-check.mjs).
export default async function laterSteps(t, page) {
  const {as, shot, check, step, ctxFor} = t;

  // The text picker: sefer or masechta, perek, amud (for Gemara). Leaves the second dialog (passage and layout) open.
  async function chooseText(p, textId) {
    await p.waitForSelector("dialog select[name=book]");
    await p.evaluate(async id => {
      const books = await (await fetch("./texts/books.json")).json();
      const f = document.querySelector("dialog form");
      const b = books.find(x => x.chapters.some(c => c.texts.some(y => y.id === id)));
      f.elements.book.value = b.key; f.elements.book.dispatchEvent(new Event("change"));
      f.elements.chapter.value = String(b.chapters.findIndex(c => c.texts.some(y => y.id === id))); f.elements.chapter.dispatchEvent(new Event("change"));
      f.elements.text.value = id;
    }, textId);
    // One dialog now: the text, then its pesukim in the same dialog.
    await p.evaluate(id => { const f = document.querySelector("dialog form"); f.elements.text.value = id; f.elements.text.dispatchEvent(new Event("change")); }, textId);
    await p.waitForFunction(id => document.querySelector("dialog select[name=text]")?.value === id && document.querySelectorAll("dialog [data-grid] .pk").length > 0, textId);
    await p.waitForTimeout(400);
  }
  t.chooseText = chooseText;
  // Add a question of a kind: its tile (under More if it is not a main one); kinds set by pesukim: all the pesukim.
  t.addKind = async (p, kind) => {
    const tile = p.locator(`.items-editor [data-add="${kind}"]`);
    if (!(await tile.isVisible())) await p.click(".items-editor .more-types summary");
    await tile.click();
    if (await p.locator(".items-editor .pk-choose").count()) await p.click(".items-editor .pk-choose [data-pick-add]");
    await p.waitForTimeout(200);
  };
  // Where the questions appear: in Settings now.
  t.setLayout = async (p, value) => {
    if (await p.isHidden("#instr-box")) await p.click("#instr-toggle");
    await p.selectOption("#instr-box [data-layout]", value);
    await p.click("#instr-done");
  };
  // Make an assignment from a preloaded text. Returns nothing; leaves the builder open.
  async function newTextAssignment(textId, {from = 0, to = null, showTr = true, cmt = false, title} = {}) {
    await as(page, "teacher-a", "#/make?fresh=1");
    await page.click("button.source[data-kind=text]");
    await chooseText(page, textId);
    await page.selectOption("dialog select[name=from]", String(from));
    if (to != null) await page.selectOption("dialog select[name=to]", String(to));
    if (showTr) await page.check("dialog input[name=translation][value=shown]");
    if (cmt) await page.check("dialog input[name=show_cmt]");
    await page.click("dialog button.primary");
    await page.waitForSelector("#sheet .text-page .w");
    if (title) { await page.fill("#title", title); }
    await page.waitForTimeout(900);
  }
  t.newTextAssignment = newTextAssignment;
  async function assignTo(classId = "demo-gimmel") {
    await page.click("#assign");
    await page.waitForSelector("#assign-form");
    await page.check(`input[name=class][value=${classId}]`);
    await page.click("#go");
    await page.waitForSelector("#recent .recent");
  }
  t.assignTo = assignTo;
  async function openAsStudent(title, who = "student-gimmel-01") {
    await as(page, who);
    await page.click(`.recent:has-text("${title}")`);
    await page.waitForSelector("#sheet > *");
    await page.waitForTimeout(500);
  }
  t.openAsStudent = openAsStudent;

  await step("texts: Chumash passage with translation and attribution", async () => {
    await newTextAssignment("bereishis-1", {from: 0, to: 4, title: "Browser check Chumash"});
    const credits = await page.locator("#sheet .credits").innerText();
    check(/Metsudah Chumash/.test(credits) && /CC-BY/.test(credits) && /Miqra according to the Masorah/.test(credits), `credits: ${credits}`);
    check(await page.locator("#sheet .seg, #sheet .tr-grid tr.first").count() === 5, "five pesukim shown (translation table: one block of rows per pasuk)");
    check(await page.locator("#sheet .tr, #sheet .tr-grid .seg-tr, #sheet .ch-en .seg-en").count() === 5, "translation shown (like a Chumash: beside the pesukim)");
    await shot(page, "20-builder-chumash");
    await assignTo();
    await openAsStudent("Browser check Chumash");
    check(await page.locator("#sheet .seg, #sheet .tr-grid tr.first").count() === 5, "student sees the passage");
    await shot(page, "21-student-chumash");
  });

  await step("texts: Gemara in tzuras hadaf", async () => {
    await newTextAssignment("berachos-2a", {showTr: false, title: "Browser check Gemara"});
    check(await page.locator("#sheet .daf .daf-rashi .cmt").count() >= 1 && await page.locator("#sheet .daf .daf-tosafos .cmt").count() >= 1, "Rashi and Tosafos around the Gemara");
    const [rashi, gemara] = await Promise.all([page.locator(".daf-rashi").boundingBox(), page.locator(".daf-gemara").boundingBox()]);
    check(rashi.x > gemara.x, "amud aleph: Rashi on the inner (right) side");
    await shot(page, "22-builder-gemara-daf");
  });

  await step("texts: load own translation and edit the default", async () => {
    await as(page, "teacher-a", "#/texts/mishnah-shabbos-1");
    await page.click("#load");
    await page.fill("dialog input[name=name]", "Browser check translation");
    await page.fill("dialog textarea[name=text]", "Line one of mine\nLine two of mine");
    await page.click("dialog button.primary");
    await page.waitForSelector("th:has-text('Browser check translation')");
    await page.click("th:has-text('William Davidson') [data-edit]");
    await page.locator("textarea[name=seg]").first().fill("Edited first mishna");
    await page.click("#edit-form button.primary");
    await page.waitForSelector("th:has-text('(edited)')");
    check((await page.locator(".tr-table").innerText()).includes("Edited first mishna"), "edited copy shown");
    await shot(page, "23-texts-translations");
  });

  await step("texts: phone width", async () => {
    const phone = await ctxFor({width: 390, height: 844});
    await phone.page.goto(t.base);
    await phone.page.evaluate(() => localStorage.clear());
    await as(phone.page, "teacher-a", "#/edit/new");
    await phone.page.click("button.source[data-kind=text]");
    await chooseText(phone.page, "berachos-2a");
    await phone.page.click("dialog button.primary");
    await phone.page.waitForSelector("#sheet .daf");
    const overflow = await phone.page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    check(overflow <= 1, `daf scrolls sideways by ${overflow}px`);
    await shot(phone.page, "24-phone-daf");
    await phone.context.close();
  });

  try { const more = await import("./classroom-browser-steps-2.mjs"); await more.default(t, page); }
  catch (e) { if (e.code !== "ERR_MODULE_NOT_FOUND") throw e; }
}

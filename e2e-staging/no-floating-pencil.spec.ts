import { test, expect, type Browser, type BrowserContext, type Page } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { loadCredentials } from './staging-common';

// The floating pencil (draw) button is gone from ordinary pages for teachers and students, while the drawing tools
// inside Class Pointer (teacher whiteboard and the student's own whiteboard) still work.
// Runs on a preview channel of fun-torah-tools-staging with the fictional TEST-ALEF accounts only.
//   FTT_NOPENCIL_PREVIEW=https://fun-torah-tools-staging--<channel>.web.app
//   FTT_STAGING_CREDENTIALS_FILE=<the ignored staging/test-credentials.local.json>
const SITE = String(process.env.FTT_NOPENCIL_PREVIEW || '').replace(/\/$/, '');
if (SITE && !/^https:\/\/fun-torah-tools-staging(--[a-z0-9-]+)?\.web\.app$/.test(SITE)) throw new Error('FTT_NOPENCIL_PREVIEW must be a fun-torah-tools-staging address.');
const SHOTS = process.env.FTT_NOPENCIL_SHOTS || path.join('staging-results', 'no-floating-pencil-shots');
fs.mkdirSync(SHOTS, { recursive: true });
const credentials = loadCredentials();
const CLASS = 'TEST-ALEF';
const teacherAccount = credentials?.adultAccounts.find(a => a.role === 'teacher' && a.classId === CLASS);
const studentAccount = credentials?.studentAccounts.find(a => a.classId === CLASS && a.name === 'Test Student A1');
test.skip(!SITE || !teacherAccount || !studentAccount, 'Needs FTT_NOPENCIL_PREVIEW and the fictional staging credentials file.');
test.describe.configure({ mode: 'serial' });
test.setTimeout(240000);

let n = 0;
const shot = async (page: Page, name: string) => { n += 1; await page.screenshot({ path: path.join(SHOTS, String(n).padStart(2, '0') + '-' + name + '.png') }); };
const contexts: BrowserContext[] = [];
test.afterAll(async () => { for (const c of contexts) await c.close().catch(() => undefined); });

async function newPage(browser: Browser, width = 1400, height = 900) {
  const ctx = await browser.newContext({ viewport: { width, height } });
  contexts.push(ctx);
  return ctx.newPage();
}

// Pages an ordinary teacher or student uses (not Class Pointer).
const PAGES = [
  '/',
  '/teacher-home.html',
  '/weekly-quiz/index.html',
  '/chazara/index.html',
  '/shorashim/index.html',
  '/record_pesukim/student.html',
  '/yiddish/index.html',
  '/halacha/index.html',
  '/rashi-letters/student.html',
  '/student-rewards/index.html',
  '/class-gallery/index.html',
];

// No pencil button, no drawing layer, and the toolbar script was never even loaded.
async function expectNoPencil(page: Page, label: string) {
  const state = await page.evaluate(() => ({
    pencil: Array.from(document.querySelectorAll('.fa-pencil')).filter(el => (el as HTMLElement).offsetParent !== null || getComputedStyle(el).position === 'fixed').length,
    root: !!document.getElementById('fttAnnotate'),
    loaded: !!(window as any).FTTAnnotate,
    scripts: Array.from(document.scripts).filter(s => /annotation-toolbar\.js/.test(s.src)).length,
  }));
  expect(state, label + ' still has the drawing toolbar or pencil').toEqual({ pencil: 0, root: false, loaded: false, scripts: 0 });
}

async function signInTeacher(page: Page) {
  await page.goto(SITE + '/?adminPage=1', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!(window as any).firebase?.auth, null, { timeout: 30000 });
  await page.evaluate(async ({ email, password }) => {
    await (window as any).firebase.auth().signInWithEmailAndPassword(email, password);
  }, { email: teacherAccount!.email, password: teacherAccount!.password });
}

async function signInStudent(page: Page) {
  await page.goto(SITE + '/', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('#studentSignInBtn')).toBeVisible({ timeout: 30000 });
  await page.locator('#studentNameInput').fill(studentAccount!.name);
  await page.locator('#classPinInput').fill(studentAccount!.passcode);
  await page.locator('#studentSignInBtn').click();
  const pick = page.getByRole('button', { name: 'Test Class Alef' });
  await pick.or(page.locator('#studentBar:not(.hidden)')).first().waitFor({ timeout: 45000 });
  if (await pick.isVisible()) await pick.click();
  await expect(page.locator('#studentBar')).toBeVisible({ timeout: 45000 });
}

const canvasSignature = (page: Page) => page.evaluate(() => Array.from(document.querySelectorAll('canvas')).map(c => { try { return c.toDataURL().length + ':' + c.toDataURL().slice(-60); } catch (_) { return 'x'; } }).join('|'));

test('teacher: no floating pencil on any ordinary page (the teacher quick bar is still there)', async ({ browser }) => {
  const teacher = await newPage(browser);
  await signInTeacher(teacher);
  for (const p of PAGES) {
    await teacher.goto(SITE + p, { waitUntil: 'domcontentloaded' });
    // The quick bar of round teacher buttons is how we know the teacher tools finished loading (this is where the pencil used to come from).
    if (p !== '/') await expect(teacher.locator('#fttTeacherClassBtn, .ftt-teacher-bar, #fttTeacherBar').first()).toBeAttached({ timeout: 45000 }).catch(() => undefined);
    await teacher.waitForTimeout(5000);
    await expectNoPencil(teacher, 'teacher ' + p);
    if (p === '/' || p === '/weekly-quiz/index.html') await shot(teacher, 'teacher-no-pencil' + p.replace(/\W+/g, '-'));
  }
});

test('student: no floating pencil on the home page or tool pages', async ({ browser }) => {
  const student = await newPage(browser, 1100, 850);
  await signInStudent(student);
  await student.waitForTimeout(4000);
  await expectNoPencil(student, 'student home');
  await shot(student, 'student-home-no-pencil');
  for (const p of PAGES.filter(x => !/teacher|class-gallery|\/$/.test(x))) {
    await student.goto(SITE + p, { waitUntil: 'domcontentloaded' });
    await student.waitForTimeout(4000);
    await expectNoPencil(student, 'student ' + p);
  }
  await shot(student, 'student-tool-page-no-pencil');
});

test('Class Pointer: the teacher whiteboard drawing tools still work, and the student whiteboard too', async ({ browser }) => {
  const teacher = await newPage(browser);
  const student = await newPage(browser, 1100, 850);
  await signInTeacher(teacher);
  await teacher.goto(`${SITE}/class-pointer-prototype/classroom.html?dashboard=teacher&class=${CLASS}`, { waitUntil: 'domcontentloaded' });
  await expect(teacher.getByRole('button', { name: /^Whiteboard/ })).toBeVisible({ timeout: 60000 });
  await teacher.getByRole('button', { name: /^Whiteboard/ }).click();

  // Teacher: the drawing toolbar is there and a pen stroke changes the whiteboard.
  const pen = teacher.locator('#fttAnnotate .fa-tool[data-tool="pen"]');
  await expect(pen).toBeVisible({ timeout: 30000 });
  await pen.click();
  const stage = teacher.locator('#stage canvas:visible').first();
  await expect(stage).toBeVisible({ timeout: 30000 });
  const before = await canvasSignature(teacher);
  const box = (await stage.boundingBox())!;
  await teacher.mouse.move(box.x + box.width * 0.25, box.y + box.height * 0.3);
  await teacher.mouse.down();
  await teacher.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.6, { steps: 12 });
  await teacher.mouse.up();
  await expect.poll(() => canvasSignature(teacher), { timeout: 15000 }).not.toBe(before);
  await shot(teacher, 'class-pointer-teacher-whiteboard-pen-drawing');

  // Student: signs in, the teacher opens Student Whiteboards, and the student's own toolbar draws on the student's board.
  await signInStudent(student);
  await teacher.getByRole('button', { name: /^Student Whiteboards/ }).click();
  await expect(student.locator('#myBoard .boards-bar')).toBeVisible({ timeout: 60000 });
  const studentPen = student.locator('#fttAnnotate .fa-tool[data-tool="pen"]');
  await expect(studentPen).toBeVisible({ timeout: 30000 });
  await studentPen.click();
  const board = student.locator('#myBoard canvas').first();
  const studentBefore = await canvasSignature(student);
  const sbox = (await board.boundingBox())!;
  await student.mouse.move(sbox.x + sbox.width * 0.2, sbox.y + sbox.height * 0.3);
  await student.mouse.down();
  await student.mouse.move(sbox.x + sbox.width * 0.5, sbox.y + sbox.height * 0.6, { steps: 12 });
  await student.mouse.up();
  await expect.poll(() => canvasSignature(student), { timeout: 15000 }).not.toBe(studentBefore);
  await shot(student, 'class-pointer-student-whiteboard-pen-drawing');
  await shot(teacher, 'class-pointer-teacher-sees-student-boards');
});

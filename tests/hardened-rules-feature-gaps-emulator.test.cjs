'use strict';
// Features that work on the live rules and must keep working on the hardened rules.
// Each case is a path a page really reads or writes, tried with the sign-in that page uses.
// Run: B3_RUN_RTDB_EMULATOR_TESTS=1 firebase emulators:exec --config firebase.security-test.json --project demo-b3-security --only database "node --test tests/hardened-rules-feature-gaps-emulator.test.cjs"
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { initializeTestEnvironment } = require('@firebase/rules-unit-testing');
const { get, ref, set } = require('firebase/database');

const projectId = 'demo-b3-feature-gaps';
const rules = fs.readFileSync('firebase-rules.hardened.json', 'utf8');
const emulatorEnabled = process.env.B3_RUN_RTDB_EMULATOR_TESTS === '1';
const emulatorPort = Number(process.env.FIREBASE_DATABASE_EMULATOR_PORT || 19100);
const testEmulator = emulatorEnabled ? test : test.skip;
const W = 'b3Games/workspaces/b3-2026';
let env;

const ok = p => assert.doesNotReject(p);
const denied = p => assert.rejects(p, /permission[ _]denied/i);
const as = (uid, claims) => env.authenticatedContext(uid, claims).database();
const studentAlpha = () => as('s-one', { b3StudentId: 'synthetic_one', b3ClassId: 'alpha', b3StudentRole: 'student' });
const studentBeta = () => as('s-two', { b3StudentId: 'synthetic_two', b3ClassId: 'beta', b3StudentRole: 'student' });
const teacherAlpha = () => as('teacher_alpha', { email: 'alpha@example.test', email_verified: true });
const teacherBeta = () => as('teacher_beta', { email: 'beta@example.test', email_verified: true });
const owner = () => as('owner', { email: 'simcha5770@gmail.com', email_verified: true });

test.before(async () => {
  if (!emulatorEnabled) return;
  env = await initializeTestEnvironment({ projectId, database: { host: '127.0.0.1', port: emulatorPort, rules } });
  await env.clearDatabase();
  await env.withSecurityRulesDisabled(async ctx => {
    const db = ctx.database();
    const data = {
      'b3Games/students/synthetic_one/profile': { name: 'Synthetic One', active: true, classId: 'alpha' },
      'b3Games/students/synthetic_two/profile': { name: 'Synthetic Two', active: true, classId: 'beta' },
      [`${W}/classes/alpha`]: { name: 'Alpha', active: true, members: { synthetic_one: { active: true } }, toolGrants: { 'class-pointer': true, chazara: true } },
      [`${W}/classes/beta`]: { name: 'Beta', active: true, members: { synthetic_two: { active: true } }, toolGrants: { 'class-pointer': true } },
      [`${W}/teachers/teacher_alpha`]: { active: true, classIds: { alpha: true } },
      [`${W}/teachers/teacher_beta`]: { active: true, classIds: { beta: true } },
      'posukPractice/translationAudio/alpha/Bereishis_1_1': { audio: 'data:audio/webm;base64,AAAA', mime: 'audio/webm', updatedAt: 1 },
    };
    for (const [p, v] of Object.entries(data)) await set(ref(db, p), v);
  });
});
test.after(async () => { if (env) await env.cleanup(); });

testEmulator('Class Pointer folders: the class teacher saves them, the class students read them, nobody else', async () => {
  const folders = { folders: { f1: { name: 'Chumash', order: 1, createdAt: 1700000000000 } }, saveTarget: 'f1' };
  await ok(set(ref(teacherAlpha(), `${W}/classes/alpha/pointerFileFolders`), folders));
  await ok(get(ref(teacherAlpha(), `${W}/classes/alpha/pointerFileFolders`)));
  await ok(get(ref(studentAlpha(), `${W}/classes/alpha/pointerFileFolders`)));
  await denied(set(ref(studentAlpha(), `${W}/classes/alpha/pointerFileFolders`), folders));
  await denied(get(ref(studentBeta(), `${W}/classes/alpha/pointerFileFolders`)));
  await denied(get(ref(teacherBeta(), `${W}/classes/alpha/pointerFileFolders`)));
  await denied(set(ref(teacherBeta(), `${W}/classes/alpha/pointerFileFolders`), folders));
  await denied(get(ref(env.unauthenticatedContext().database(), `${W}/classes/alpha/pointerFileFolders`)));
  await ok(set(ref(owner(), `${W}/classes/alpha/pointerFileFolders`), folders));
});

testEmulator('Posuk Practice teacher translation audio: the class teacher records it, the class students hear it', async () => {
  const audio = { audio: 'data:audio/webm;base64,AAAA', mime: 'audio/webm', updatedAt: 2 };
  await ok(set(ref(teacherAlpha(), 'posukPractice/translationAudio/alpha/Bereishis_1_2'), audio));
  await ok(get(ref(studentAlpha(), 'posukPractice/translationAudio/alpha/Bereishis_1_1')));
  await denied(get(ref(studentBeta(), 'posukPractice/translationAudio/alpha/Bereishis_1_1')));
  await denied(set(ref(studentAlpha(), 'posukPractice/translationAudio/alpha/Bereishis_1_3'), audio));
  await denied(set(ref(teacherBeta(), 'posukPractice/translationAudio/alpha/Bereishis_1_4'), audio));
  await denied(get(ref(env.unauthenticatedContext().database(), 'posukPractice/translationAudio/alpha/Bereishis_1_1')));
});

testEmulator('Halacha: a student saves and reads only their own progress, their teacher reads it', async () => {
  const p = id => `b3Games/students/${id}/halacha/siman1`;
  await ok(set(ref(studentAlpha(), p('synthetic_one')), { done: true }));
  await ok(get(ref(studentAlpha(), p('synthetic_one'))));
  await denied(set(ref(studentAlpha(), p('synthetic_two')), { done: true }));
  await denied(get(ref(studentAlpha(), p('synthetic_two'))));
  await ok(get(ref(teacherAlpha(), p('synthetic_one'))));
  await denied(get(ref(teacherAlpha(), p('synthetic_two'))));
});

testEmulator('Gematria: a student saves and reads only their own progress, their class teacher reads it', async () => {
  const p = id => `${W}/classes/alpha/resources/gematria/progress/${id}`;
  await ok(set(ref(studentAlpha(), p('synthetic_one')), { stars: 3 }));
  await ok(get(ref(studentAlpha(), p('synthetic_one'))));
  await denied(set(ref(studentAlpha(), p('synthetic_two')), { stars: 3 }));
  await denied(get(ref(studentAlpha(), p('synthetic_two'))));
  await denied(get(ref(studentBeta(), p('synthetic_one'))));
  await ok(get(ref(teacherAlpha(), p('synthetic_one'))));
  await denied(get(ref(teacherBeta(), p('synthetic_one'))));
});

testEmulator('Owner and admin screens that list a whole collection still work; teachers and students cannot list them', async () => {
  const admin = as('admin_one', { email: 'admin@example.test', email_verified: true });
  await env.withSecurityRulesDisabled(async ctx => { await set(ref(ctx.database(), 'b3Games/admins/admin_one'), { active: true }); });
  const lists = [
    `${W}/classes`, `${W}/teachers`, 'b3Games/students', 'posukPractice/attempts', 'posukPractice/allowedStudents',
    'posukPractice/shorashimLearning/recordingEvents', 'classGallery/posts',
  ];
  for (const path of lists) {
    await ok(get(ref(owner(), path)));
    await ok(get(ref(admin, path)));
    await denied(get(ref(teacherAlpha(), path)));
    await denied(get(ref(studentAlpha(), path)));
    await denied(get(ref(env.unauthenticatedContext().database(), path)));
  }
});

testEmulator('Class Dashboard private settings are owner only', async () => {
  const data = { note: 'synthetic' };
  await ok(set(ref(owner(), 'studentRewards/privateClassDashboard'), data));
  await ok(get(ref(owner(), 'studentRewards/privateClassDashboard')));
  await denied(get(ref(teacherAlpha(), 'studentRewards/privateClassDashboard')));
  await denied(set(ref(teacherAlpha(), 'studentRewards/privateClassDashboard'), data));
  await denied(get(ref(studentAlpha(), 'studentRewards/privateClassDashboard')));
});

// KNOWN BLOCKER (recorded as "todo" so it is visible but does not fail the run).
// The hardened rules let a teacher read a student's records only when the student's profile has a classId
// (b3Games/students/<id>/profile/classId). In production none of the student profiles has that field: the class
// lives in memberships and in the class member list. Staging's fictional profiles do have it, so staging looks fine.
// Until the data model gets a teacher-to-student link that rules can check (see security/HARDENED-RULES-SWITCH.md),
// every teacher who is not the owner would lose these reads on production. Remove { todo } once it passes.
testEmulator('PRODUCTION-SHAPED DATA: a class teacher reads their student records when the profile has no classId', { todo: 'blocker: production profiles have no classId' }, async () => {
  await env.withSecurityRulesDisabled(async ctx => {
    const db = ctx.database();
    await set(ref(db, 'b3Games/students/prod_shaped/profile'), { id: 'prod_shaped', name: 'Synthetic', active: true });
    await set(ref(db, 'b3Games/students/prod_shaped/memberships/b3-2026_alpha'), { classId: 'alpha', workspaceId: 'b3-2026', active: true });
    await set(ref(db, `${W}/classes/alpha/members/prod_shaped`), { active: true, name: 'Synthetic', studentId: 'prod_shaped' });
    await set(ref(db, 'posukPractice/attempts/prod_shaped/a1'), { score: 1 });
  });
  await ok(get(ref(teacherAlpha(), 'b3Games/students/prod_shaped/profile')));
  await ok(get(ref(teacherAlpha(), 'posukPractice/attempts/prod_shaped')));
  await ok(get(ref(teacherAlpha(), 'b3Games/students/prod_shaped/halacha/siman1')));
});

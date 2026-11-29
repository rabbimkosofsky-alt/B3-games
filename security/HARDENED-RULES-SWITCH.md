# Switching production to the hardened Realtime Database rules

**HIGH RISK (student data, database rules). Status as of 2026-11-29: NOT SAFE TO DEPLOY YET. One blocker is open (see "Blocker").**
Nothing here has been deployed to production. Production still runs `firebase-rules.json`.

## What was checked

| Check | Result |
|---|---|
| Production rules vs `firebase-rules.json` (read-only fetch) | identical, so production is the current "partly open" rule file (35 public grants) |
| Production Cloud Functions vs the code | every deployed function exists in the repo; the pages call two functions that are not deployed in production (`kriahAssessment`, `generateIntegratedChumashQuiz`). Both were already missing, not caused by the rules |
| Emulator rules tests against `firebase-rules.hardened.json` | all pass (the existing suites plus 6 new cases), plus 1 recorded blocker (below) |
| Every page on a staging preview channel, signed in as student, teacher, owner (and anonymous as a control) | 71 pages per role, results below |
| Production data shape (counts only, nothing printed) | `node scripts/hardened-rules-prod-readiness.cjs` |

## What would have broken, and what was fixed in `firebase-rules.hardened.json` / the pages

| Who | What | Cause | Fix |
|---|---|---|---|
| Owner | Teacher Home class picker, Approval Center (Posuk recordings, Shorashim recordings, Gallery posts), student directory, teacher list in Owner Admin, Chazara/Posuk allowed-student lists | The owner could read one record at a time but not a whole collection; the live rules allow it | Owner/active-admin `.read` on `classes`, workspace `teachers`, `b3Games/students`, `posukPractice/attempts`, `allowedStudents`, `shorashimLearning/recordingEvents`, `classGallery/posts` |
| Owner | Class Dashboard private settings | `studentRewards/privateClassDashboard` was closed to everyone | Owner-only rule |
| Teacher | Gematria teacher page, Halacha teacher page, Halacha Siman controls | They read the whole `classes` list then filtered; a teacher may only read their own classes | Pages read each assigned class (same fix `index.html` already had); Halacha Siman controls use the teacher's sign-in, not the pupil's |
| Student | Gematria progress (5 production classes have data) | No rule for `resources/gematria/progress` | Student reads/writes only their own progress |
| Student | Halacha book save/load | No rule for `students/<id>/halacha` | Own-student read/write, class teacher/owner/admin read |
| Teacher | Posuk Practice teacher-recorded translation audio | Rule existed in the live file but was never copied to the hardened file | Copied |
| Teacher | Class Pointer saved-whiteboard folders | Rule was only on staging | Copied from the reviewed proposal (`class-pointer-prototype/SAVED-WORK-RULES.md`), with the hardened Class Pointer read/write conditions |

New emulator tests: `tests/hardened-rules-feature-gaps-emulator.test.cjs` (each case is a path a page really uses, for student, other-class student, class teacher, other-class teacher, owner, admin, anonymous).
New page sweep: `e2e-staging/hardened-rules-sweep.spec.ts`. Helper: `scripts/rules-who-can.cjs <paths>` shows who can read/write a path under the hardened rules.

## Blocker (open)

The hardened rules decide whether a teacher may read a student's records from `b3Games/students/<id>/profile/classId`. In production **none of the 282 student profiles has a classId**. The class is stored in `memberships` and in each class's member list. Staging's fictional students do have it, so every staging test passed while production would fail.

If the hardened rules went live today, every teacher who is not the owner would be refused their students' records: Posuk attempts and recordings, Chazara, Shorashim, Rashi progress, Halacha books, student profiles (the Daily Checklist teacher page does not fall back and would stop; Student Report and Activity History read the same records and are very likely affected, not individually tested against production-shaped data). Students and the owner would be fine.

Backfilling `profile.classId` is not enough: **98 students are in more than one active class**, and a single field can name only one. Rules cannot compare a teacher's class list with a student's class list, so the data needs a link rules can test directly. Recommended: keep a `b3Games/workspaces/b3-2026/teachers/<uid>/studentIds/<studentId> = true` index (maintained by the backend whenever a student joins/leaves a class or a teacher's classes change), a one-time backfill from production, and rules that test that one key. This changes backend functions, data and rules together, so it needs its own approved change.

Until that exists, do not deploy `firebase-rules.hardened.json`.

## Staging does not prove these (cannot be tested there)

Staging has only some Cloud Functions. These work only with the production functions and could not be exercised: Class Gallery (`classGalleryRead`), Game Show student questions, vocabulary bank, Student Rewards teacher page, `funTorahClassAccess` (admin class list), private media URLs. Also staging's fictional data differs from production (profile.classId, small class counts), and the staging database currently carries extra rules from other open branches.

## Smaller behaviour changes to expect (not blockers)

- Anonymous reads stop working everywhere (that is the purpose). A returning student's page may log one denied read before sign-in finishes, then loads normally.
- Class Gallery "live classmates" and "Tag" for non-legacy classes: students cannot read the settings or presence (no production class uses it; ET/WT use the legacy paths, which the hardened file keeps).
- Owner sign-in logs two harmless "denied" warnings from legacy bridges (mirror of site settings, legacy membership migration).
- Sefer HaMitzvos student colouring saves under `students/<id>/seferHamitzvos`: students could never write there on the live rules either (0 students have data).

## When the blocker is fixed, before the owner approves

1. `node scripts/hardened-rules-prod-readiness.cjs` reports no blockers.
2. Re-run `tests/hardened-rules-feature-gaps-emulator.test.cjs` (the todo case must pass) and the full rules suite.
3. Re-run the sweep on a preview channel with staging data reshaped like production, as student, teacher and owner.
4. Follow `security/SECURITY-DEPLOYMENT-PROCEDURE.md` (backups, maintenance window, functions first, then site, then rules). Prefer `firebase.security-deploy.json` only if Storage rules are ready too; Storage hardened rules still lack the PDF Library rule, so for this change deploy Realtime Database rules only.
5. Rollback: redeploy `firebase-rules.json` (the exact file production runs now). Keep a copy of the fetched production rules beside the backup.

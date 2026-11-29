'use strict';
// READ-ONLY check of whether the production data has the shape the hardened rules need.
// Prints counts only. It never prints student ids, names, passcodes or any record values.
// Uses the Firebase CLI sign-in on this computer (run `firebase login` first). Nothing is written.
//   node scripts/hardened-rules-prod-readiness.cjs [https://<db>.firebaseio.com/] [workspaceId]
const os = require('node:os');
const token = require(os.homedir() + '/.config/configstore/firebase-tools.json').tokens.access_token;
const base = (process.argv[2] || 'https://b3-games-default-rtdb.firebaseio.com/').replace(/\/?$/, '/');
const WS = process.argv[3] || 'b3-2026';
const get = async (path, query = '') => {
  const res = await fetch(base + path + '.json?' + query, { headers: { Authorization: 'Bearer ' + token } });
  if (!res.ok) throw new Error('Read failed (' + res.status + ') for a path under ' + path.split('/')[0]);
  return res.json();
};
(async () => {
  const students = (await get('b3Games/students')) || {};
  const rows = Object.values(students);
  const withProfile = rows.filter(r => r && r.profile).length;
  const profileClassId = rows.filter(r => r && r.profile && r.profile.classId).length;
  const withMembership = rows.filter(r => r && r.memberships && Object.keys(r.memberships).length).length;
  const multiClass = rows.filter(r => r && r.memberships && Object.values(r.memberships).filter(m => m && m.active !== false).length > 1).length;
  const teachers = Object.values((await get(`b3Games/workspaces/${WS}/teachers`)) || {});
  const teachersActive = teachers.filter(t => t && t.active === true).length;
  const teachersWithClasses = teachers.filter(t => t && t.classIds && Object.keys(t.classIds).length).length;
  const classes = (await get(`b3Games/workspaces/${WS}/classes`)) || {};
  const classRows = Object.entries(classes);
  const withGrants = classRows.filter(([, c]) => c && c.toolGrants && Object.keys(c.toolGrants).length).length;
  const out = [
    ['student records', rows.length],
    ['  with a profile', withProfile],
    ['  profile.classId set (hardened teacher reads NEED this)', profileClassId],
    ['  with a membership', withMembership],
    ['  in more than one active class', multiClass],
    ['workspace teachers', teachers.length],
    ['  active === true', teachersActive],
    ['  with assigned classes', teachersWithClasses],
    ['classes', classRows.length],
    ['  with toolGrants', withGrants],
  ];
  for (const [k, v] of out) console.log(String(v).padStart(6), k);
  const blockers = [];
  if (withProfile && profileClassId < withProfile) blockers.push(`${withProfile - profileClassId} of ${withProfile} student profiles have no classId: teachers (not the owner) would be refused their students' records.`);
  if (teachers.length !== teachersActive) blockers.push(`${teachers.length - teachersActive} teachers are not active === true.`);
  console.log(blockers.length ? '\nBLOCKERS:\n- ' + blockers.join('\n- ') : '\nNo data blockers found.');
  process.exit(blockers.length ? 2 : 0);
})().catch(e => { console.error(e.message); process.exit(1); });

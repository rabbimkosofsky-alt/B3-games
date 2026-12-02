'use strict';
// The green design for the teacher's Class Pointer (the "Class Pointer mockup", 2026-11-30).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const T = require('../class-pointer-prototype/text-lesson-core.js');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('the theme loads last and only restyles the teacher screen', () => {
  const html = read('class-pointer-prototype/classroom.html');
  const sheets = [...html.matchAll(/<link rel="stylesheet" href="([^"?]+)/g)].map(m => m[1]);
  assert.equal(sheets.at(-1), 'cp-theme.css', 'after teacher-dashboard.css and topbar-menu.css, so it wins without editing them');
  const css = read('class-pointer-prototype/cp-theme.css');
  // Every rule is for the teacher's page (body.teacher-view), apart from the colour tokens and the hidden-label helper.
  const rules = css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/@media[^{]+\{/g, '').split('}').map(r => r.split('{')[0].trim()).filter(Boolean);
  for (const selector of rules) {
    if (selector === ':root' || selector === '.cp-vh') continue;
    // Split on the commas between selectors, not the ones inside :is(...) or :has(...).
    let depth = 0;
    const parts = [''];
    for (const ch of selector) { if (ch === '(') depth++; if (ch === ')') depth--; if (ch === ',' && !depth) parts.push(''); else parts[parts.length - 1] += ch; }
    for (const one of parts)
      assert.match(one.trim(), /^body(\.[\w-]+)*\.teacher-view\b/, 'teacher only: ' + one.trim());
  }
  // Nothing from outside the site (no fonts or pictures from other servers).
  assert.doesNotMatch(css, /url\((?!"data:image\/svg\+xml)/);
});

test('the top bar: tabs in the middle, joined dots, Permissions with a lock, ⋯ and full screen as icons', () => {
  const dash = read('class-pointer-prototype/teacher-dashboard.js');
  assert.match(dash, /if\(tabs\)\{tabs\.before\(tabsRow\);topSpacer\.after\(tabs\)\}/, 'the tabs move into the top bar');
  assert.match(dash, /shareScreenBtn\.before\(liveWrap\)/, 'Stop sits beside Share screen');
  assert.match(dash, /const joinedDots=el\('span','cp-joined-dots'\)/);
  assert.match(dash, /menuBtn\.replaceChildren\(icon\('dots',20\),el\('span','cp-vh','Menu'\)\)/, 'the menu keeps its name for screen readers');
  const css = read('class-pointer-prototype/cp-theme.css');
  assert.match(css, /body\.teacher-view\.cp-text-on \.cp-topbar \.cp-stop-btn\{display:none\}/, 'a text is closed from its panel');
  assert.match(css, /\.app-header\.cp-header::before\{[^}]*box-shadow:0 0 0 100vmax #fff/, 'the white band reaches the window edges without a sideways scroll');
  assert.doesNotMatch(css, /\.cp-topbar\{[^}]*clip-path/, 'no clip on the bar itself, so its drop-downs are not cut off');
});

test('the lesson is a card on a dotted canvas; Cream is the new default background', () => {
  assert.equal(T.LOOK_DEFAULT.background, 'cream');
  assert.deepEqual(Object.keys(T.BACKGROUNDS), ['cream', 'white', 'parchment', 'color']);
  assert.equal(T.cleanLook({background: 'parchment'}).background, 'parchment', 'a saved Parchment stays');
  const html = T.lessonHtml({title: 'Shemos 4:1', heTitle: 'שמות ד', kind: 'chumash', translation: 'shown', segments: [{n: 1, he: 'וַיַּעַן מֹשֶׁה', en: 'Moshe answered'}]});
  assert.match(html, /radial-gradient\(circle,#d3dbd6 1\.1px,transparent 1\.4px\) 0 0\/22px 22px/, 'dotted canvas');
  assert.match(html, /\.page\{max-width:912px;margin:0 auto;[^}]*border-radius:24px;background:#fdfbf4/, 'cream card');
  assert.match(html, /\.sub\{[^}]*text-transform:uppercase/);
  assert.match(html, /\.sub::after\{content:"";display:block;width:118px/, 'the small divider under the title');
});

test('the Text panel: Change / Close text, a translation switch, and rows that open their own page', () => {
  const js = read('class-pointer-prototype/text-lesson.js');
  for (const piece of [`data-a="change"`, `data-a="close"`, `role="switch" data-a="tr-on"`, `[['shown','Full text'],['lines','By line'],['fill','Fill-in lines']]`,
    `go('words',ICON.users,'Who can select words'`, `go('lines',ICON.scissors,'Change the lines','Split or join lines')`,
    `go('drills',ICON.star,'Drills for this perek'`, `go('look',ICON.sliders,'Look &amp; feel','Font, size, background')`])
    assert.ok(js.includes(piece), piece);
  assert.match(js, /if\(a==='close'\)\{window\.ClassPointerPdf\?\.close\?\.\(\);stop\(\);return\}/);
  // Change the lines turns line-splitting on while its page is open, and off on the way back.
  assert.match(js, /if\(view==='lines'&&!splitting\)\{splitting=true;paint\(\)/);
  assert.match(js, /else if\(from==='lines'&&view!=='lines'&&splitting\)\{splitting=false;paint\(\)\}/);
});

test('Select words is a student permission: set in the Permissions panel, not twice', () => {
  const js = read('class-pointer-prototype/text-lesson.js');
  // The Nobody / Some / Everyone choice and the student list are made once, in the Permissions panel's section.
  assert.equal(js.split(`name="cpWordsPolicy"`).length - 1, 1, 'one place for the choice');
  assert.equal(js.split(`class="cp-text-roster"`).length - 1, 1, 'one student list');
  assert.match(js, /const side=\$\('cpStudentsDrawer'\);let sec=\$\('cpWordsPerm'\);/);
  assert.match(js, /const after=side\.querySelector\('\.cp-everyone'\);/, 'right under the Everyone levels');
  assert.match(js, /if\(t\.dataset\.go==='words'\)\{openWords\(\);return\}/, 'the Text panel row opens it');
  assert.match(js, /sec\.addEventListener\('click',event=>\{if\(lesson\)onClick\(event\)\}\)/, 'its own listeners (full screen stops clicks at the panel)');
});

test('the side dock: Permissions and the Text panel beside the lesson, with an edge that changes the split', () => {
  const dock = read('class-pointer-prototype/cp-dock.js');
  assert.match(dock, /if\(side&&!side\.classList\.contains\('cp-drawer-overlay'\)&&side\.parentNode!==dock\)dock\.prepend\(side\);/, 'Permissions on top (full screen keeps its own)');
  assert.match(dock, /if\(text&&text\.parentNode!==dock\)dock\.append\(text\);/);
  assert.match(dock, /const open=\(permsOpen\|\|textOpen\)&&innerWidth>=1000;/, 'a folded Text panel alone takes no room');
  assert.match(dock, /const KEY='cpDockWidth',MIN=280,MAX=560,STEP=20;/);
  assert.match(dock, /grip\.setAttribute\('role','separator'\)/, 'the edge is a separator with arrow keys');
  assert.match(dock, /window\.addEventListener\('resize',sync\);/, 'no resize loop: sync only acts when something changed');
  const css = read('class-pointer-prototype/cp-theme.css');
  assert.match(css, /body\.teacher-view\.cp-dock-open:not\(\.lesson-expanded\) #stage:not\(\.lesson-fullscreen\)\{width:calc\(100% - var\(--cp-dock-w,340px\) - 20px\)!important/);
  // Docked, Permissions stays open while the teacher draws (a click outside used to close it).
  assert.match(read('class-pointer-prototype/teacher-dashboard.js'), /if\(!document\.body\.classList\.contains\('cp-drawer-closed'\)&&!sidebar\.closest\('#cpDock'\)\)setDrawer\(false\);/);
  assert.match(read('class-pointer-prototype/classroom.html'), /teacher-dashboard\.js\?v=[\w-]+"><\/script><script defer src="cp-dock\.js\?v=/, 'after the Permissions panel exists');
});

test('Where the text sits: Left / Middle / Right, so a narrower text leaves room to write beside it', () => {
  assert.equal(T.LOOK_DEFAULT.align, 'center');
  assert.equal(T.cleanLook({align: 'left'}).align, 'left');
  assert.equal(T.cleanLook({align: 'top'}).align, 'center');
  assert.match(T.lookCss({align: 'left', width: 620}), /\.page\{max-width:532px;margin:0 auto 0 44px;/);
  assert.match(T.lookCss({align: 'right', width: 620}), /\.page\{max-width:532px;margin:0 44px 0 auto;/);
  assert.match(read('class-pointer-prototype/text-lesson.js'), /name="cpTextAlign" data-look="align"/);
});

test('the line between the Hebrew and the English can be moved (Look & feel, or dragged on the lesson)', () => {
  assert.equal(T.LOOK_DEFAULT.heShare, 60);
  assert.equal(T.cleanLook({heShare: 95}).heShare, 80);
  assert.equal(T.cleanLook({heShare: 10}).heShare, 30);
  assert.match(T.lookCss({heShare: 40}), /\.he\{width:40%;/);
  const js = read('class-pointer-prototype/text-lesson.js');
  assert.match(js, /range\('heShare','Hebrew column',T\.LOOK_LIMITS\.heShare,2,'%'\)/);
  assert.match(js, /if\(share&&share!==T\.cleanLook\(lesson\.look\)\.heShare\)setLook\('heShare',share\);/, 'a drag sets the same look, so students get it too');
});

test('Gemara: Text, the tzuras hadaf (the Vilna Shas page), or Both', () => {
  assert.deepEqual(Object.keys(T.LAYOUTS), ['text', 'daf', 'both']);
  assert.equal(T.refFor({book: 'bava-metzia', daf: '21b'}).daf, '21b');
  assert.equal(T.dafImage('bava-metzia', '21b'), 'https://manuscripts.sefaria.org/vilna-romm/Bava_Metzia_21b.jpg');
  assert.equal(T.dafImage('berachos', '65a'), null, 'past the last daf');
  assert.equal(T.dafImage('shemos', '2a'), null, 'Gemara only');
  const lesson = {title: 'Berachos 2a', heTitle: 'ברכות ב.', kind: 'gemara', book: 'berachos', daf: '2a', translation: 'shown', segments: [{he: 'מאימתי', en: 'From when'}], credits: []};
  assert.doesNotMatch(T.lessonHtml(lesson), /img class="daf"/, 'Text is the default');
  const daf = T.lessonHtml({...lesson, layout: 'daf'});
  assert.match(daf, /<img class="daf" src="https:\/\/manuscripts\.sefaria\.org\/vilna-romm\/Berakhot_2a\.jpg"/);
  assert.doesNotMatch(daf, /class="grid"/);
  assert.match(daf, /Vilna Shas \(Romm, 1880–86\), scan from the National Library of Israel/);
  assert.match(T.lessonHtml({...lesson, layout: 'both'}), /img class="daf"[^>]*><table class="grid">/);
});

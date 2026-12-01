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

test('the Text panel: Change / Close text, a translation switch, Nobody / Some / Everyone, and rows that open their own page', () => {
  const js = read('class-pointer-prototype/text-lesson.js');
  for (const piece of [`data-a="change"`, `data-a="close"`, `role="switch" data-a="tr-on"`, `[['shown','Full text'],['fill','Fill-in lines']]`,
    `[['nobody','Nobody'],['selected','Some'],['everyone','Everyone']]`, `go('lines',ICON.scissors,'Change the lines','Split or join lines')`,
    `go('drills',ICON.star,'Drills for this perek'`, `go('look',ICON.sliders,'Look &amp; feel','Font, size, background')`])
    assert.ok(js.includes(piece), piece);
  assert.match(js, /if\(a==='close'\)\{window\.ClassPointerPdf\?\.close\?\.\(\);return\}/);
  // Change the lines turns line-splitting on while its page is open, and off on the way back.
  assert.match(js, /if\(view==='lines'&&!splitting\)\{splitting=true;paint\(\)/);
  assert.match(js, /else if\(from==='lines'&&view!=='lines'&&splitting\)\{splitting=false;paint\(\)\}/);
  // The open panel gets room beside the lesson (the teacher's screen only); folded or dragged away, the room comes back.
  assert.match(js, /const on=!!p&&!p\.classList\.contains\('collapsed'\)&&!p\.style\.left&&innerWidth>=1000;/);
  const css = read('class-pointer-prototype/text-lesson.css');
  assert.match(css, /body\.teacher-view\.cp-text-docked:not\(\.lesson-expanded\) #stage:not\(\.lesson-fullscreen\)\{width:calc\(100% - 340px\)!important/);
});

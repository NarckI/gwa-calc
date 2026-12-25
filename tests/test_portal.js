// Run: node tests/test_portal.js
const P = require('../extension/portal-read.js');
const G = require('../gwa.js');
const fs = require('fs'), path = require('path');
let ok = 0, fail = 0;
const eq = (name, got, want) => { if (JSON.stringify(got) === JSON.stringify(want)) ok++; else { fail++; console.log('FAIL', name, 'got', JSON.stringify(got), 'want', JSON.stringify(want)); } };
const row = (final, completion, extra) => Object.assign({ subject: ' CC 112L   ', desc: 'COMPUTER PROGRAMMING 1 (LAB)   ', units: '3.00', final, completion: completion || { text: '' }, evaluated: true }, extra);

let r = P.classify(row({ text: ' 1.6 ' }));
eq('graded', [r.code, r.units, r.grade, r.state], ['CC 112L', 3, '1.6', 'graded']);
// a lock icon wins over any text inside the cell (never read a hidden grade)
r = P.classify(row({ text: '1.2', icon: true }, null, { evaluated: false }));
eq('locked ignores text', [r.state, r.grade], ['locked', '']);
r = P.classify(row({ text: '' }, { text: '', icon: true }));
eq('locked via completion icon', r.state, 'locked');
r = P.classify(row({ text: '' }));
eq('blank = not posted', [r.state, r.grade], ['pending', '']);
r = P.classify(row({ text: '', icon: true }, null, { instructor: '  SANTOS, MARIA L. ', evaluated: false }));
eq('instructor kept for locked', [r.state, r.instructor, r.evaluated], ['locked', 'SANTOS, MARIA L.', false]);
r = P.classify(row({ text: 'INC' }, { text: '2.0' }));
eq('completion replaces INC', [r.state, r.grade, r.note], ['graded', '2.0', 'completion grade (final was INC)']);
r = P.classify(row({ text: 'inc' }));
eq('special code', [r.state, r.grade], ['graded', 'INC']);
r = P.classify(row({ text: '🔒' }));
eq('odd text', r.state, 'unknown');
r = P.classify(row({ text: '1.5' }, null, { units: '' }));
eq('no units', r.units, '');

// subject names as they appear on CTU grade records
const K = [['NSTP 1', 'NATIONAL SERVICE TRAINING PROGRAM 1'], ['NSTP 2', ''], ['PE 1', 'PHYSICAL EDUCATION 1'], ['PATHFIT 2', 'Exercise-Based Fitness Activities'],
  ['PATHFIT 4', ''], ['', 'PATHFIT 3 Dance, Sports and Group Activities'], ['CC 112L', 'COMPUTER PROGRAMMING 1 (LAB)'], ['PC 121', 'Fundamentals of Information Systems'],
  ['GEE-ES', 'Environmental Science'], ['AP 1', 'Computer Architecture and Organization'], ['GEC-PC', 'Purposive Communication']].map(([c, d]) => P.kind(c, d));
eq('kinds', K, ['nstp', 'nstp', 'pe', 'pathfit', 'pathfit', 'pathfit', '', '', '', '', '']);
eq('defaults', P.INCLUDE, { pe: true, pathfit: true, nstp: false });

// paste lines round-trip through gwa-calc's parser
const rows = [P.classify(row({ text: '1.6' })), P.classify(Object.assign(row({ text: '1.1' }), { subject: 'PE 1', desc: 'PHYSICAL EDUCATION 1', units: '2.00' })),
  P.classify(row({ text: '', icon: true })), P.classify(Object.assign(row({ text: '1.3' }), { subject: 'NSTP 1', desc: 'NATIONAL SERVICE TRAINING PROGRAM 1' }))];
const parsed = G.parseLines(P.pasteLines(rows), G.SCALES.ph5);
eq('paste count (locked skipped)', parsed.length, 3);
eq('paste first', [parsed[0].units, parsed[0].grade, parsed[0].exclude], [3, '1.6', false]);
eq('paste PE units', parsed[1].units, 2);
eq('paste NSTP excluded', parsed[2].exclude, true);

// the extension's copy of the engine must match the app's (tools/build-extension.sh copies it)
eq('engine copy in sync', fs.readFileSync(path.join(__dirname, '../extension/gwa.js'), 'utf8') === fs.readFileSync(path.join(__dirname, '../gwa.js'), 'utf8'), true);

// mobile builds in portal.html (tools/make-bookmarklet.js): one-line bookmarklet, paste-safe userscript
const portal = fs.readFileSync(path.join(__dirname, '../portal.html'), 'utf8');
const unhtml = (s) => s.replace(/&lt;/g, '<').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
const bmRaw = portal.match(/id="bmCode" readonly>([^<]*)/)[1], bm = unhtml(bmRaw);
const us = unhtml(portal.match(/id="usCode" readonly>([^<]*)/)[1]);
const plain = unhtml(portal.match(/id="bmPlain" readonly>([^<]*)/)[1]);
eq('bookmarklets one line, no %0A', [bm.startsWith('javascript:'), plain.startsWith('javascript:'), /\s|%0A/i.test(bm + plain)], [true, true, false]);
eq('short bookmarklet under 20 KB', bm.length < 20 * 1024, true);
eq('bookmarklet href = textarea', portal.includes('href="' + bmRaw + '"'), true);
const guard = 'if(!document.getElementById("GridView1")&&!document.getElementById("ddlSemester"))';
const bmJs = decodeURIComponent(bm.slice(11));
eq('short one runs before a semester is picked', bmJs.startsWith('(function(){' + guard), true);
eq('long one runs before a semester is picked', /^\(function\(\)\{document\.getElementById\("GridView1"\)\|\|document\.getElementById\("ddlSemester"\)\?/.test(decodeURIComponent(plain.slice(11))), true);
const inner = require('zlib').inflateSync(Buffer.from(bmJs.match(/atob\("([A-Za-z0-9+/=]+)"\)/)[1], 'base64')).toString();
let parses = true; try { new Function(inner); } catch (e) { parses = false; }
eq('packed code inflates to valid JS with the panel', [parses, inner.includes('gwa-calc-portal-v2')], [true, true]);
eq('userscript header', [/@match +https:\/\/gradeportal\.ctu\.edu\.ph\/\*/.test(us), /@grant +none/.test(us), /^\/\/ @require/m.test(us)], [true, true, false]);
eq('userscript ASCII, no huge lines, no early GridView1 exit',
  [/[^\x00-\x7e]/.test(us), us.split('\n').every((l) => l.length <= 400), /GridView1['"]\)\)\s*return/.test(us), /__ctuGwaBookmarklet\s*=\s*1/.test(us)], [false, true, false, false]);
eq('dist userscript = portal copy', fs.readFileSync(path.join(__dirname, '../dist/ctu-gwa.user.js'), 'utf8') === us, true);

// In a Firefox content script the top-level `this` is not `window` (in Chrome it is), and content.js reads window.*
const vm = require('vm');
const ffWindow = {}, ffScope = vm.createContext({ window: ffWindow });
for (const f of ['gwa.js', 'portal-read.js']) vm.runInContext(fs.readFileSync(path.join(__dirname, '../extension', f), 'utf8'), ffScope);
eq('Firefox content script finds the engine and reader on window', [typeof ffWindow.GWA, typeof ffWindow.CTUPortal], ['object', 'object']);

// every file the manifest and the popup use must be in the ZIP
const man = require('../extension/manifest.json'), popup = fs.readFileSync(path.join(__dirname, '../extension/popup.html'), 'utf8');
const packed = fs.readFileSync(path.join(__dirname, '../tools/build-extension.sh'), 'utf8').match(/ctu-gwa-extension\.zip (manifest[^)]*)\)/)[1].split(' ');
const used = [...man.content_scripts[0].js, man.action.default_popup, ...[...popup.matchAll(/<script src="([^"]+)"/g)].map((m) => m[1])];
eq('ZIP has every script and the popup', used.filter((f) => !packed.includes(f)), []);

console.log(ok + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);

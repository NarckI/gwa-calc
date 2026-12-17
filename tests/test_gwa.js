// Run: node tests/test_gwa.js
const G = require('../gwa.js');
let ok = 0, fail = 0;
const eq = (name, got, want) => {
  const good = typeof want === 'number' ? Math.abs(got - want) < 1e-9 : JSON.stringify(got) === JSON.stringify(want);
  if (good) ok++; else { fail++; console.log('FAIL', name, 'got', JSON.stringify(got), 'want', JSON.stringify(want)); }
};
const P = G.SCALES.ph5, U = G.SCALES.us4, C = G.SCALES.pct;
// basic weighted average: (1.25*3 + 1.5*3 + 2*2) / 8 = 1.53125
let r = G.compute([{ units: 3, grade: '1.25' }, { units: 3, grade: '1.5' }, { units: 2, grade: '2.00' }, { units: 3, grade: '1.0', exclude: true }, { units: 3, grade: '' }], P);
eq('gwa', r.gwa, 1.53125); eq('units', r.units, 8); eq('worst', r.worst, 2); eq('failed', r.failed, 0);
// failed numeric grade counts; INC excluded but blocks honors
r = G.compute([{ units: 3, grade: '1.0' }, { units: 3, grade: '5.0' }, { units: 3, grade: 'INC' }], P);
eq('gwa with 5', r.gwa, 3); eq('failed count', r.failed, 1); eq('inc issue', r.issues[0].code, 'INC');
// errors
r = G.compute([{ units: 3, grade: '6' }, { units: 0, grade: '1.5' }, { units: 3, grade: 'abc' }], P);
eq('errors', r.issues.map((x) => x.text), ['outside 1–5', 'units missing', 'not a grade']); eq('no gwa', isNaN(r.gwa), true);
// honors ph5
const H = G.HONORS.ph5;
const hon = (gwa, worst, extra) => G.honors(Object.assign({ gwa, worst, failed: 0, issues: [] }, extra || {}), H, P);
eq('summa', hon(1.2, 1.5).award, 'Summa cum laude'); eq('magna', hon(1.21, 1.5).award, 'Magna cum laude');
eq('cum', hon(1.75, 2.0).award, 'Cum laude'); eq('none', hon(1.76, 2.0).award, null);
eq('min grade blocks', hon(1.5, 2.75).award, null); eq('min grade why', hon(1.5, 2.75).byGwa, 'Cum laude'); eq('magna blocked by min', hon(1.3, 2.75).byGwa, 'Magna cum laude');
eq('inc blocks', hon(1.1, 1.25, { issues: [{ kind: 'block', code: 'INC' }] }).award, null);
// us4 direction
eq('us4 summa', G.honors({ gwa: 3.85, worst: 3, failed: 0, issues: [] }, G.HONORS.us4, U).award, 'Summa cum laude');
eq('us4 below min', G.honors({ gwa: 3.7, worst: 1.5, failed: 0, issues: [] }, G.HONORS.us4, U).award, null);
eq('us4 fail', G.compute([{ units: 3, grade: '0' }, { units: 3, grade: '4' }], U).failed, 1);
// CTU 2024
const dean = (...rows) => G.ctuDean(rows, H);
const load = { name: 'Major', units: 18, grade: 1.75 };
const short = { ...load, units: 16 };
eq('18 units at cutoff', dean(load).ok, true);
eq('17 units', dean({ ...load, units: 17 }).ok, false);
eq('unposted units', dean(short, { units: 2, grade: '' }).ok, false);
eq('failed units', dean(short, { units: 2, grade: 5 }).units, 16);
eq('PATHFIT independent of GWA switches', dean(short, { name: 'PATHFIT', exclude: true, units: 2, grade: 1 }).ok, true);
for (const name of ['NSTP1', 'CWTS 2', 'ROTC-1', 'LTS', 'Civic Welfare Training Service']) {
  const result = dean(short, { name, units: 3, grade: 1 });
  eq(name, [result.gwa, result.units, result.ok], [1.75, 16, false]);
}
const nstp = { name: 'NSTP', units: 3, exclude: true, grade: 2.75 };
eq('all-course limit', dean(load, nstp).ok, false);
eq('2.50 accepted', dean(load, { ...nstp, grade: 2.5 }).ok, true);
eq('Latin all-course limit', G.honors(G.compute([load, nstp], P), H, P).award, null);
eq('student favorable tie', hon(1.4505, 2.5).award, 'Magna cum laude');
eq('above tie', hon(1.45051, 2.5).award, 'Cum laude');
eq('above Dean cutoff', dean({ ...load, grade: 1.751 }).ok, false);
eq('no academic grades', dean(nstp).ok, false);
// dean's list
eq('dean ok', G.deansList({ gwa: 1.6, worst: 2.25, failed: 0, issues: [] }, H, P).ok, true);
eq('dean no', G.deansList({ gwa: 1.8, worst: 2.25, failed: 0, issues: [] }, H, P).ok, false);
// rounding
eq('round', G.round(1.20499, 2), 1.2); eq('round up', G.round(1.205, 2), 1.21); eq('trunc', G.round(1.2099, 2, 'truncate'), 1.2);
// needed: have 1.5 over 60 units, want 1.45 over 60 more -> need 1.40
let n = G.needed({ units: 60, wsum: 90 }, 1.45, 60, P); eq('needed', n.need, 1.4); eq('possible', n.possible, true);
n = G.needed({ units: 60, wsum: 150 }, 1.2, 20, P); eq('impossible', n.possible, false);
n = G.needed({ units: 20, wsum: 1700 }, 80, 20, C); eq('pct need', n.need, 75); eq('pct already', n.already, false);
// parsing portal lines
const lines = G.parseLines('IT 101\tIntroduction to Computing\t3\t1.25\nGE 5  Purposive Communication  3  1.5\nNSTP 1  CWTS  3  1.0\nPE 1 Physical Fitness 2 INC\nMath 101 2.25 3\nCapstone Project 1.75', P);
eq('parse n', lines.length, 6);
eq('parse 1', lines[0], { name: 'IT 101 Introduction to Computing', units: 3, grade: '1.25', exclude: false });
eq('parse 2', [lines[1].name, lines[1].units, lines[1].grade], ['GE 5 Purposive Communication', 3, '1.5']);
eq('parse nstp', lines[2].exclude, true);
eq('parse inc', [lines[3].units, lines[3].grade], [2, 'INC']);
eq('parse swapped', [lines[4].units, lines[4].grade], [3, '2.25']);
eq('parse 1 number', [lines[5].name, lines[5].units, lines[5].grade], ['Capstone Project', '', '1.75']);
console.log('ok', ok, 'fail', fail);
process.exit(fail ? 1 : 0);

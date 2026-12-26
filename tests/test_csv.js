// Run: node tests/test_csv.js
const G = require('../gwa.js'), C = require('../csv.js');
let ok = 0, fail = 0;
const eq = (name, got, want) => {
  if (JSON.stringify(got) === JSON.stringify(want)) ok++;
  else { fail++; console.log('FAIL', name, 'got', JSON.stringify(got), 'want', JSON.stringify(want)); }
};
const P = G.SCALES.ph5;
const short = (r) => r.terms.map((t) => [t.name, ...t.subjects.map((s) => [s.name, s.units, s.grade, s.exclude ? 'x' : ''].join('|'))]);
// one table with a semester column
let r = C.read('Semester,School Year,Code,Description,Units,Final Grade\n1st,2024-2025,IT 101,"Intro, part ""1""",3,1.25\n1st,2024-2025,NSTP 1,CWTS,3,1.0\n2nd,2024-2025,IT 102,Prog,3.0,INC\n', P);
eq('columns', short(r), [['1st, 2024-2025', 'IT 101 Intro, part "1"|3|1.25|', 'NSTP 1 CWTS|3|1.0|x'], ['2nd, 2024-2025', 'IT 102 Prog|3|INC|']]);
// a table per semester under a heading, with totals and a semester that has no grades yet
r = C.read('My grades\n\nSemester,GWA\n1st,1.30\nOverall,1.30\n\nFirst Sem\nSubject,Units,Grade\nCC 1 A,3,1.5\nTotal Quality Management,3,1.2\nTotal,6,\n"GWA, all",,1.35\n\nSecond Sem\nSubject,Units,Grade\nCC 2 B,2,1.1\n\nThird Sem,7 subjects (23 units),grades not posted yet\n', P);
eq('headings', short(r), [['First Sem', 'CC 1 A|3|1.5|', 'Total Quality Management|3|1.2|'], ['Second Sem', 'CC 2 B|2|1.1|']]);
eq('skipped', r.skipped, 1);
// portal columns: midterm is not the grade, completion replaces INC, a blank grade stays blank
r = C.read('Instructor Name;MisCode;Subject;Description;Unit;Midterm Grade;Final Grade;Completion\nA;1;IT 1;X;3;2,0;1,25;\nB;2;IT 2;Y;3;1,0;INC;2,5\nC;3;IT 3;Z;3;1,0;;\n', P);
eq('semicolons', short(r), [['', 'IT 1 X|3|1.25|', 'IT 2 Y|3|2.5|', 'IT 3 Z|3||']]);
eq('tabs', short(C.read('Course\tCredits\tRating\r\nMath\t3\t1.75\r\n', P)), [['', 'Math|3|1.75|']]);
eq('no heading row', short(C.read('IT 101,Intro to Computing,3,1.25\nPE 1,Fitness,2,1.0\n', P)), [['', 'IT 101 Intro to Computing|3|1.25|', 'PE 1 Fitness|2|1.0|']]);
eq('nothing', [C.read('', P).terms, C.read('hello\nworld\n', P).terms, C.read('Subject,Grade\n', P).terms], [[], [], []]);
// what we write can be read again
const terms = [{ name: '1st year, 1st "A"', subjects: [{ name: 'IT, 1', units: 3, grade: '1.25', exclude: false }, { name: 'PE 1', units: 2, grade: '1.0', exclude: true }, { name: '', units: 3, grade: '', exclude: false }] },
  { name: 'Ñ', subjects: [{ name: 'NSTP 1', units: 1.5, grade: 'INC', exclude: false }] }];
eq('round trip', C.read(C.write(terms), P).terms, [{ name: terms[0].name, subjects: terms[0].subjects.slice(0, 2) }, terms[1]]);
// encodings
const bytes = (...x) => new Uint8Array(x).buffer;
eq('utf-8', C.decode(new TextEncoder().encode('Niño').buffer), 'Niño');
eq('windows', C.decode(bytes(0x4e, 0xf1)), 'Nñ');
eq('utf-16', C.decode(bytes(0xff, 0xfe, 0x4e, 0, 0xf1, 0)), 'Nñ');
let msg = ''; try { C.decode(bytes(0x50, 0x4b, 3, 4)); } catch (e) { msg = e.message; }
eq('xlsx', /save it as CSV/.test(msg), true);
console.log('ok', ok, 'fail', fail);
process.exit(fail ? 1 : 0);

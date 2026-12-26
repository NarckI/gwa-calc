// Run: node tests/test_share.js
const G = require('../gwa.js'), L = require('../share.js');
let ok = 0, fail = 0;
const eq = (name, got, want) => {
  if (JSON.stringify(got) === JSON.stringify(want)) ok++;
  else { fail++; console.log('FAIL', name, 'got', JSON.stringify(got), 'want', JSON.stringify(want)); }
};
const plain = (x) => '#g=j' + Buffer.from(JSON.stringify(x)).toString('base64url');
const no = async (name, hash) => { let e = null; try { await L.read(hash, G.SCALES); } catch (x) { e = x; } eq(name, e instanceof Error, true); };
(async () => {
  const st = { scale: 'ph5', rounding: '2|round', terms: [
    { name: '1st year, Niño', subjects: [{ name: 'IT 101 "A" <b>', units: 3, grade: '1.25', exclude: false }, { name: '', units: 3, grade: '', exclude: false }] },
    { name: 'empty', subjects: [{ name: '', units: 3, grade: '', exclude: false }] },
    { name: '', subjects: [{ name: 'NSTP', units: 1.5, grade: 'INC', exclude: true }, { name: 'X', units: '', grade: '', exclude: false }] }] };
  const h = await L.write(st);
  eq('safe in an address', /^g=z[\w-]+$/.test(h), true);
  eq('round trip', await L.read('#' + h, G.SCALES), { scale: 'ph5', rounding: '2|round', terms: [
    { name: st.terms[0].name, subjects: st.terms[0].subjects.slice(0, 1) }, st.terms[2]] });
  const four = { ...st, terms: Array.from({ length: 10 }, (_, i) => ({ name: 'Semester ' + i, subjects: Array.from({ length: 9 }, (_, j) => ({ name: 'IT ' + i + j + ' Subject about something ' + (i * j), units: 3, grade: '1.' + j, exclude: false })) })) };
  eq('ten semesters stay under 2000 characters', (await L.write(four)).length < 2000, true);
  const CS = globalThis.CompressionStream; globalThis.CompressionStream = undefined;
  const old = await L.write(st); globalThis.CompressionStream = CS;
  eq('without compression', [old.slice(0, 3), (await L.read(old, G.SCALES)).terms.length], ['g=j', 2]);
  // odd content is cleaned
  const r = await L.read(plain([1, 'us4', 'x', [['T', [['a', '3', 4, 1], ['b', -1, { x: 1 }, 0], ['c', 'abc', 'x'.repeat(50), 0], 'no', null]], 5, ['U', []]]]), G.SCALES);
  eq('cleaned', r, { scale: 'us4', rounding: '', terms: [{ name: 'T', subjects: [{ name: 'a', units: 3, grade: '4', exclude: true }, { name: 'b', units: '', grade: '', exclude: false }, { name: 'c', units: '', grade: 'xxxxxxxxxxxx', exclude: false }] }] });
  await no('other hash', '#top'); await no('damaged', '#g=zAAAA'); await no('cut short', '#' + h.slice(0, -12)); await no('not json', '#g=jAAAA');
  await no('unknown scale', plain([1, 'constructor', '', [['a', [['b', 3, '1', 0]]]]])); await no('no terms', plain([1, 'ph5', '', []])); await no('later version', plain([2, 'ph5', '', [['a', [['b', 3, '1', 0]]]]]));
  const bomb = Buffer.from(require('zlib').deflateSync(Buffer.alloc(50e6, 32))).toString('base64url');
  const t = Date.now(); await no('a small link that unpacks to 50 MB', '#g=z' + bomb); eq('stopped early', Date.now() - t < 1000, true);
  console.log('ok', ok, 'fail', fail);
  process.exit(fail ? 1 : 0);
})();

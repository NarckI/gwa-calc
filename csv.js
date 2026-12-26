/* Reads grades from a CSV file and writes them back. No DOM (tested in Node). Needs gwa.js. */
(function (root) {
  'use strict';
  const G = typeof module !== 'undefined' && module.exports ? require('./gwa.js') : root.GWA;
  const C = {};

  // The bytes of a file as text: UTF-8, UTF-16 with a mark, or the old Windows encoding Excel still writes.
  C.decode = (buf) => {
    const b = new Uint8Array(buf);
    if (b[0] === 0x50 && b[1] === 0x4b) throw new Error('This is an Excel or other zipped file. Open it and save it as CSV first.');
    if ((b[0] === 0xff && b[1] === 0xfe) || (b[0] === 0xfe && b[1] === 0xff)) return new TextDecoder(b[0] === 0xff ? 'utf-16le' : 'utf-16be').decode(b);
    try { return new TextDecoder('utf-8', { fatal: true }).decode(b); } catch (e) { return new TextDecoder('windows-1252').decode(b); }
  };

  C.rows = (text, sep) => {
    const rows = [];
    let row = [], cell = '', quoted = false;
    const s = text.replace(/^\uFEFF/, '');
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      if (quoted) {
        if (c !== '"') cell += c;
        else if (s[i + 1] === '"') { cell += '"'; i++; } else quoted = false;
      } else if (c === '"' && !cell.trim()) { quoted = true; cell = ''; }
      else if (c === sep) { row.push(cell); cell = ''; }
      else if (c === '\n' || c === '\r') { if (c === '\r' && s[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
      else cell += c;
    }
    if (cell || row.length) { row.push(cell); rows.push(row); }
    return rows.map((r) => r.map((x) => x.replace(/\s+/g, ' ').trim()));
  };

  // Which column is what, or null when the row is not the heading row of a grades table.
  function columns(row) {
    const at = (re, not) => row.findIndex((x) => re.test(x) && !(not && not.test(x)));
    const part = /prelim|mid-?\s?term|quiz|point|semi|equiv|remark/i;
    let grade = at(/^final( grade| rating| mark)?s?$/i);
    if (grade < 0) grade = at(/\b(grade|rating|mark)s?\b/i, part);
    const code = at(/\bcode\b|^(subject|course|subj\.?|class)( no\.?| number)?s?$/i, /mis ?code|section|instructor/i);
    const title = at(/desc|title|\b(subject|course) name|^name$/i);
    if (grade < 0 || (code < 0 && title < 0)) return null;
    return { grade, code, title, units: at(/\bunits?\b|\bcredits?\b/i), again: at(/completion|removal|re-?exam/i),
      term: at(/\bsem(ester)?\b|\bterm\b/i, /grade|mid/i), year: at(/school year|academic year|^s\.?y\.?$|^a\.?y\.?$|^year( level)?$/i),
      skip: at(/not counted|exclude/i) };
  }

  const TOTAL = /^(gwa|gpa|gen(eral|\.)? weighted|overall)\b|^((grand |sub-?)?total|average)( (units|grade|credits?))?:?$/i;
  const number = (x) => (/^\d+([.,]\d+)?$/.test(x) ? Number(x.replace(',', '.')) : NaN);
  const code = (x) => (G.SPECIAL[x.toUpperCase()] ? x.toUpperCase() : '');

  // { terms: [{ name, subjects }], skipped: rows that looked like neither a subject nor a heading }
  C.read = (text, scale) => {
    let rows = null, best = -1;
    for (const sep of [',', ';', '\t']) {
      const r = C.rows(text, sep), n = r.some(columns) ? 1e6 + Math.max(...r.map((x) => x.length)) : r.filter((x) => x.length > 1).length;
      if (n > best) { best = n; rows = r; }
    }
    const terms = [], byName = {};
    let col = null, heading = '', skipped = 0;
    const termFor = (name) => {
      const k = '$' + name.toLowerCase();
      if (!byName[k]) terms.push(byName[k] = { name, subjects: [] });
      return byName[k];
    };
    if (!rows.some(columns)) { // no heading row: the same reading as the paste box
      const subjects = G.parseLines(rows.map((r) => r.join('\t')).join('\n'), scale).filter((s) => s.grade !== '');
      return { terms: subjects.length ? [{ name: '', subjects }] : [], skipped: rows.filter((r) => r.some(Boolean)).length - subjects.length };
    }
    for (const r of rows) {
      const filled = r.filter(Boolean);
      if (!filled.length) continue;
      const c = columns(r);
      if (c) { col = c; continue; }
      if (filled.length === 1 && !(col && filled[0] === r[col.grade])) { heading = filled[0]; continue; }
      if (!col) continue; // a summary above the grades
      const get = (k) => (col[k] >= 0 && r[col[k]]) || '';
      const name = [...new Set([get('code'), get('title')])].filter(Boolean).join(' ');
      const units = number(get('units').replace(/\s*units?$/i, ''));
      let grade = get('grade');
      const again = get('again');
      if (again && (!isNaN(number(again)) || code(again))) grade = again; // INC that was completed
      const good = !isNaN(number(grade)) || code(grade);
      if (!name || TOTAL.test(name)) continue;
      if (!good && isNaN(units)) { skipped++; continue; }
      const term = [get('term'), get('year')].filter(Boolean).join(', ') || heading;
      termFor(term).subjects.push({ name, units: isNaN(units) ? '' : units,
        grade: !isNaN(number(grade)) ? grade.replace(',', '.') : code(grade) || (grade.length <= 3 ? grade.replace(/^[-–—]+$/, '') : ''),
        exclude: /^(x|y|yes|true|1|✓)$/i.test(get('skip')) || (col.skip < 0 && G.isNstp(name)) });
    }
    return { terms, skipped };
  };

  C.write = (terms) => {
    const cell = (x) => { const s = String(x == null ? '' : x); return /[",\r\n]|^\s|\s$/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    const rows = [['Semester', 'Subject', 'Units', 'Grade', 'Not counted']];
    terms.forEach((t) => t.subjects.forEach((s) => { if (s.name || s.grade !== '') rows.push([t.name, s.name || 'Subject', s.units, s.grade, s.exclude ? 'yes' : '']); }));
    return '\uFEFF' + rows.map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n';
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = C;
  else root.GWACSV = C;
})(typeof window !== 'undefined' ? window : this);

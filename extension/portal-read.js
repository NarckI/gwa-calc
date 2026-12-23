/* Reads the CTU grade portal's grade table (gradeportal.ctu.edu.ph/viewgrade).
   Only the text the student can see is used: a cell showing a lock icon is "locked" and its contents are
   ignored, even if something is hidden inside it. Nothing else on the page (hidden fields, view state,
   other portal pages) is read. The pure part (classify) has no DOM and is tested in Node. */
(function (root) {
  'use strict';
  const P = {};
  P.clean = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
  const isNum = (s) => /^\d+(?:[.,]\d+)?$/.test(s);
  const SPECIAL = /^(INC|DRP|DR|W|NG|P|PASSED|F|FA|UD|IP)$/i;

  // row: { subject, desc, units, final: { text, icon }, completion: { text, icon }, evaluated: true|false|null }
  // Returns { code, desc, units, grade, state, note }. state: graded | locked | pending (not posted) | unknown.
  P.classify = (row) => {
    const code = P.clean(row.subject), desc = P.clean(row.desc);
    const u = Number(P.clean(row.units).replace(',', '.'));
    const out = { code, desc, units: isFinite(u) && u > 0 ? u : '', grade: '', state: 'pending', note: '', evaluated: row.evaluated, instructor: P.clean(row.instructor) };
    const fin = row.final || {}, comp = row.completion || {};
    if (fin.icon || comp.icon) { out.state = 'locked'; return out; }
    const f = P.clean(fin.text).toUpperCase(), c = P.clean(comp.text).toUpperCase();
    const ok = (s) => isNum(s) || SPECIAL.test(s);
    if (c && ok(c)) {
      out.grade = c; out.state = 'graded';
      if (f) out.note = 'completion grade (final was ' + f + ')';
    } else if (f && ok(f)) {
      out.grade = f; out.state = 'graded';
    } else if (f || c) {
      out.state = 'unknown'; out.note = 'shows "' + (c || f) + '"';
    }
    return out;
  };

  // Whole-number units print without decimals so gwa-calc's paste box reads them as units.
  P.pasteLines = (rows) => rows.filter((r) => r.state === 'graded')
    .map((r) => [r.code + (r.desc ? ' ' + r.desc : ''), Number.isInteger(r.units) ? String(r.units) : String(r.units), r.grade].join('\t'))
    .join('\n');

  // NSTP, PE and PATHFIT (CTU's newer name for PE) each get a Count switch. PE and PATHFIT count by default,
  // NSTP doesn't (P.INCLUDE). Anything else always counts.
  P.kind = (code, desc) => {
    const s = P.clean(code) + ' ' + P.clean(desc);
    if (/\b(NSTP|CWTS|LTS|ROTC)(?=\b|\d)|NATIONAL SERVICE TRAINING|CIVIC WELFARE TRAINING|LITERACY TRAINING SERVICE|RESERVE OFFICERS['’]? TRAINING/i.test(s)) return 'nstp';
    if (/\bPATHFIT\b/i.test(s)) return 'pathfit';
    if (/^PE\s*\d|PHYSICAL EDUCATION/i.test(s)) return 'pe';
    return '';
  };
  P.INCLUDE = { pe: true, pathfit: true, nstp: false };

  // DOM part: browser only.
  P.read = (doc) => {
    const table = doc.getElementById('GridView1');
    if (!table) return null;
    // innerText respects CSS, so text the page hides is not picked up.
    const vis = (el) => (el ? (typeof el.innerText === 'string' ? el.innerText : el.textContent) : '');
    const iconIn = (td) => !!(td && td.querySelector('i, svg, img, [class*="lock"]'));
    const head = [...table.querySelectorAll('tr')].find((tr) => tr.querySelector('th'));
    const names = head ? [...head.querySelectorAll('th')].map((th) => P.clean(vis(th)).toLowerCase()) : [];
    const col = (name, dflt) => { const i = names.findIndex((n) => n.startsWith(name)); return i >= 0 ? i : dflt; };
    const C = { instructor: col('instructor', 0), subject: col('subject', 2), desc: col('description', 3), units: col('unit', 4), final: col('final', 5), completion: col('completion', 6), ofa: col('ofa', 7) };
    const rows = [];
    table.querySelectorAll('tr').forEach((tr) => {
      const td = tr.querySelectorAll('td');
      if (td.length < 6 || !tr.getClientRects().length) return;
      const box = td[C.ofa] && td[C.ofa].querySelector('input[type="checkbox"]');
      rows.push(P.classify({
        instructor: vis(td[C.instructor]), subject: vis(td[C.subject]), desc: vis(td[C.desc]), units: vis(td[C.units]),
        final: { text: vis(td[C.final]), icon: iconIn(td[C.final]) },
        completion: { text: vis(td[C.completion]), icon: iconIn(td[C.completion]) },
        evaluated: box ? box.checked : null,
      }));
    });
    const sel = doc.getElementById('ddlSemester');
    const opt = sel && sel.selectedIndex >= 0 ? sel.options[sel.selectedIndex] : null;
    return { term: opt && opt.value ? { id: opt.value, name: P.clean(opt.text) } : { id: 'current', name: 'This semester' }, rows };
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = P;
  else root.CTUPortal = P;
})(typeof window !== 'undefined' ? window : this); // Firefox content scripts: this is not window

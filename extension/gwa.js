/* GWA engine: grade scales, weighted averages, honors checks, target grade. No DOM (tested in Node). */
(function (root) {
  'use strict';
  const G = {};

  // Each scale: best/worst value, passing grade, and whether a lower number is better.
  G.SCALES = {
    ph5: { name: '1.00 to 5.00 (1.00 is highest)', best: 1, worst: 5, pass: 3, lower: true, step: 0.25, decimals: 2 },
    us4: { name: '4.00 to 0.00 (4.00 is highest)', best: 4, worst: 0, pass: 1, lower: false, step: 0.5, decimals: 2 },
    pct: { name: 'Percentage (100 is highest, 75 passing)', best: 100, worst: 50, pass: 75, lower: false, step: 1, decimals: 2 },
  };
  // Starting points only: every school sets its own rules, so the page lets the user edit them.
  G.HONORS = {
    ph5: { ctu: true, summa: 1.20, magna: 1.45, cum: 1.75, minGrade: 2.50, dean: 1.75, deanMin: 2.50 },
    us4: { summa: 3.80, magna: 3.60, cum: 3.40, minGrade: 2.00, dean: 3.40, deanMin: 2.00 },
    pct: { summa: 96, magna: 93, cum: 90, minGrade: 85, dean: 90, deanMin: 85 },
  };
  // Letter/word grades that are not numbers. None of them count toward the GWA, but INC, DRP, F and the
  // like break honors eligibility in most schools.
  G.SPECIAL = {
    INC: { label: 'Incomplete', blocksHonors: true }, DRP: { label: 'Dropped', blocksHonors: true }, DR: { label: 'Dropped', blocksHonors: true },
    W: { label: 'Withdrawn', blocksHonors: false }, NG: { label: 'No grade', blocksHonors: true }, P: { label: 'Passed (no numeric grade)', blocksHonors: false },
    PASSED: { label: 'Passed (no numeric grade)', blocksHonors: false }, F: { label: 'Failed', blocksHonors: true, failed: true },
    FA: { label: 'Failed (absences)', blocksHonors: true, failed: true }, UD: { label: 'Unofficially dropped', blocksHonors: true }, IP: { label: 'In progress', blocksHonors: false },
  };

  G.better = (a, b, scale) => (scale.lower ? a < b : a > b);           // is a strictly better than b?
  G.atLeast = (a, b, scale) => (scale.lower ? a <= b : a >= b);        // is a as good as b or better?

  // Read one grade: a number on the scale, or a special code. Returns { value } or { code } or { error }.
  G.readGrade = (raw, scale) => {
    const s = String(raw == null ? '' : raw).trim().toUpperCase();
    if (!s) return { empty: true };
    if (G.SPECIAL[s]) return { code: s };
    const n = Number(s.replace(',', '.'));
    if (!isFinite(n)) return { error: 'not a grade' };
    const lo = Math.min(scale.best, scale.worst === 50 ? 0 : scale.worst), hi = Math.max(scale.best, scale.worst);
    if (n < lo || n > hi) return { error: 'outside ' + lo + '–' + hi };
    return { value: n };
  };

  // subjects: [{ name, units, grade, exclude }]. Excluded (e.g. NSTP), empty and special grades don't count.
  // Failed numeric grades (e.g. 5.00) count, like on a transcript.
  G.compute = (subjects, scale) => {
    let wsum = 0, units = 0, worst = null, failed = 0;
    let worstAll = null, completed = 0;
    const issues = [];
    const counted = [];
    subjects.forEach((s, i) => {
      const u = Number(s.units);
      const g = G.readGrade(s.grade, scale);
      if (g.empty) return;
      if (g.error) { issues.push({ i, kind: 'error', text: g.error }); return; }
      if (g.code) {
        const sp = G.SPECIAL[g.code];
        issues.push({ i, kind: sp.blocksHonors ? 'block' : 'info', code: g.code, text: sp.label });
        if (sp.failed) failed++;
        return;
      }
      if (!(u > 0)) { issues.push({ i, kind: 'error', text: 'units missing' }); return; }
      if (G.better(scale.pass, g.value, scale)) failed++;
      if (worstAll === null || G.better(worstAll, g.value, scale)) worstAll = g.value;
      if (s.exclude) return;
      if (G.atLeast(g.value, scale.pass, scale)) completed += u;
      wsum += g.value * u; units += u; counted.push(g.value);
      if (worst === null || G.better(worst, g.value, scale)) worst = g.value;
    });
    return { gwa: units ? wsum / units : NaN, units, completed, wsum, worst, worstAll, failed, issues, n: counted.length };
  };

  G.round = (x, d, mode) => {
    if (!isFinite(x) || d == null || d === '') return x;
    const f = Math.pow(10, d), y = x * f;
    return (mode === 'truncate' ? Math.trunc(y + 1e-9) : Math.round(y + 1e-9)) / f;
  };

  // CTU Student Handbook 2024, pp. 42–44. Estimate at the published
  // three-decimal precision, resolving exact half steps in the student's favor.
  G.ctuAverage = (x) => Math.ceil(x * 1000 - 0.5 - 1e-9) / 1000;
  G.isNstp = (name) => /\b(?:NSTP|CWTS|LTS|ROTC)(?=\b|\d)|national service training|civic welfare training|literacy training service|reserve officers['’]? training/i.test(name);
  G.ctuDean = (subjects, rules) => {
    const academic = subjects.map(s => ({ ...s, exclude: s.nstp || G.isNstp(s.name) }));
    const res = G.compute(academic, G.SCALES.ph5);
    const gwa = G.ctuAverage(res.gwa);
    const check = G.deansList({ ...res, gwa }, rules, G.SCALES.ph5);
    const why = check.why;
    if (!isFinite(gwa)) why.push('no academic grades yet');
    if (res.completed < 18) why.push(res.completed + ' of 18 academic units completed');
    if (res.issues.some(x => x.kind === 'error')) why.push('check grades and units');
    return { ok: !why.length, why, gwa, units: res.completed };
  };

  // Latin honors for the whole program. rules from G.HONORS (edited by the user).
  G.honors = (res, rules, scale) => {
    const worst = rules.ctu ? res.worstAll ?? res.worst : res.worst;
    const why = [];
    if (!isFinite(res.gwa)) return { award: null, why: ['No grades yet.'] };
    const blocked = res.issues.filter((x) => x.kind === 'block');
    if (rules.ctu && res.issues.some(x => x.kind === 'error')) why.push('Check invalid grades or missing units.');
    if (rules.ctu && blocked.length) why.push('Review ' + [...new Set(blocked.map(x => x.code))].join(', ') + ' with the registrar.' + (blocked.some(x => x.code === 'INC') ? ' Resolve INC within one academic year.' : ''));
    else if (blocked.length) why.push('Has ' + [...new Set(blocked.map((x) => x.code))].join(', ') + ' (most schools require none).');
    if (res.failed) why.push('Has ' + res.failed + ' failing grade' + (res.failed > 1 ? 's' : '') + '.');
    if (worst !== null && rules.minGrade !== '' && rules.minGrade != null && G.better(rules.minGrade, worst, scale))
      why.push('Lowest grade ' + worst + ' is below the required ' + rules.minGrade + '.');
    const g = rules.ctu ? G.ctuAverage(res.gwa) : res.gwa;
    const level = G.atLeast(g, rules.summa, scale) ? 'Summa cum laude' : G.atLeast(g, rules.magna, scale) ? 'Magna cum laude' : G.atLeast(g, rules.cum, scale) ? 'Cum laude' : null;
    return { award: why.length ? null : level, byGwa: level, why };
  };

  G.deansList = (res, rules, scale) => {
    if (!isFinite(res.gwa)) return { ok: false, why: [] };
    const worst = rules.ctu ? res.worstAll ?? res.worst : res.worst;
    const why = [];
    if (res.issues.some((x) => x.kind === 'block')) why.push('review ' + [...new Set(res.issues.filter(x => x.kind === 'block').map(x => x.code))].join(', '));
    if (res.failed) why.push('has a failing grade');
    if (worst !== null && G.better(rules.deanMin, worst, scale)) why.push('a grade is below ' + rules.deanMin);
    if (!G.atLeast(res.gwa, rules.dean, scale)) why.push('GWA is not ' + (scale.lower ? rules.dean + ' or better' : 'at least ' + rules.dean));
    return { ok: !why.length, why };
  };

  // Average needed on the remaining units to reach a target GWA.
  G.needed = (res, target, remainingUnits, scale) => {
    const R = Number(remainingUnits), T = Number(target);
    if (!(R > 0) || !isFinite(T)) return null;
    const need = (T * (res.units + R) - res.wsum) / R;
    const possible = scale.lower ? need >= scale.best - 1e-9 : need <= scale.best + 1e-9;
    const already = scale.lower ? need >= scale.worst : need <= (scale.worst === 50 ? 0 : scale.worst);
    return { need, possible, already };
  };

  // Lines pasted from a school portal: "CODE  Title  3  1.25". The last two numbers on a line are taken as
  // units and grade (whichever looks like units: a whole number up to 10 and not a typical grade with decimals).
  G.parseLines = (text, scale) => {
    const out = [];
    text.split(/\r?\n/).forEach((line) => {
      const l = line.trim();
      if (!l) return;
      const tokens = l.split(/\t|\s{2,}|\s+/);
      const code = tokens.slice().reverse().find((t) => G.SPECIAL[t.toUpperCase()]);
      const numRe = /^\d+(?:[.,]\d+)?$/;
      const nums = [];
      for (let i = tokens.length - 1; i >= 0 && nums.length < 2; i--) {
        if (numRe.test(tokens[i])) nums.unshift({ i, v: Number(tokens[i].replace(',', '.')), raw: tokens[i] });
        else if (nums.length || !G.SPECIAL[tokens[i].toUpperCase()]) { if (nums.length) break; }
      }
      let units = '', grade = '', nameEnd = tokens.length;
      if (nums.length === 2) {
        const [a, b] = nums;
        const unitLike = (x) => Number.isInteger(x.v) && x.v >= 1 && x.v <= 10 && !/[.,]/.test(x.raw);
        if (unitLike(a) && !unitLike(b)) { units = a.v; grade = b.raw; }
        else if (unitLike(b) && !unitLike(a)) { units = b.v; grade = a.raw; }
        else { units = a.v; grade = b.raw; } // both look alike: "units grade" order
        nameEnd = a.i;
      } else if (nums.length === 1) {
        if (code) { units = nums[0].v; grade = code; } else grade = nums[0].raw;
        nameEnd = nums[0].i;
      } else if (code) { grade = code; nameEnd = tokens.findIndex((t) => t.toUpperCase() === code); }
      if (code && nums.length === 2) { /* a code after two numbers is unusual; keep the numbers */ }
      const name = tokens.slice(0, nameEnd).join(' ').trim();
      if (!name && grade === '') return;
      out.push({ name: name || 'Subject', units: units === '' ? '' : units, grade: String(grade), exclude: G.isNstp(name) });
    });
    return out;
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = G;
  else root.GWA = G;
})(typeof window !== 'undefined' ? window : this); // Firefox content scripts: this is not window

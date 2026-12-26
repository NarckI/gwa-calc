/* GWA Calculator page. Everything stays in this browser (localStorage key below). */
(function () {
  'use strict';
  const G = window.GWA;
  const CFG = window.TS_CONFIG || {};
  const $ = (s, el) => (el || document).querySelector(s);
  const $$ = (s, el) => [...(el || document).querySelectorAll(s)];
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const KEY = 'gwa-calc-v1';
  const blankTerm = (n) => ({ name: termName(n), subjects: [0, 1, 2, 3, 4].map(() => ({ name: '', units: 3, grade: '', exclude: false })) });
  function termName(n) {
    const yr = ['1st', '2nd', '3rd', '4th', '5th', '6th'][Math.floor(n / 2)] || (Math.floor(n / 2) + 1) + 'th';
    return yr + ' year, ' + (n % 2 ? '2nd' : '1st') + ' semester';
  }

  let st = { scale: 'ph5', rounding: '', terms: [blankTerm(0)], rules: JSON.parse(JSON.stringify(G.HONORS)), target: { gwa: '', units: '' } };
  try { const s = JSON.parse(localStorage.getItem(KEY) || 'null'); if (s && s.terms) st = Object.assign(st, s); } catch (e) { /* ignore */ }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { /* ignore */ } };
  const scale = () => G.SCALES[st.scale];
  const rules = () => st.rules[st.scale];
  function show(x) {
    if (!isFinite(x)) return '–';
    const [d, mode] = (st.rounding || '').split('|');
    return d ? G.round(x, Number(d), mode).toFixed(Number(d)) : x.toFixed(4);
  }
  const gwaFor = (x) => { if (rules().ctu) return G.ctuAverage(x); const [d, mode] = (st.rounding || '').split('|'); return d ? G.round(x, Number(d), mode) : x; };
  let toastT;
  function toast(t) { const el = $('#toast'); el.textContent = t; el.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('show'), 2500); }

  // ---------- terms ----------
  function renderTerms() {
    $('#terms').innerHTML = st.terms.map((t, ti) => '<section class="card term" data-t="' + ti + '"><div class="term-head"><input data-tname="' + ti + '" value="' + esc(t.name) + '" aria-label="Semester name">' +
      '<button class="btn sm" data-paste="' + ti + '">Paste grades</button><button class="x" data-trm="' + ti + '" title="Remove semester">×</button></div>' +
      '<table class="subj"><thead><tr><th>Subject</th><th class="u">Units</th><th class="g">Grade</th><th class="ex" title="Not counted in the GWA (e.g. NSTP)">Not counted</th><th class="rm"></th></tr></thead><tbody>' +
      t.subjects.map((s, si) => '<tr data-s="' + si + '"><td><input data-f="name" value="' + esc(s.name) + '" placeholder="Subject"></td>' +
        '<td class="u"><input data-f="units" type="number" min="0" step="0.5" inputmode="decimal" value="' + esc(s.units) + '"></td>' +
        '<td class="g"><input class="grade" data-f="grade" value="' + esc(s.grade) + '" placeholder="' + (st.scale === 'pct' ? '90' : st.scale === 'us4' ? '3.5' : '1.25') + '" inputmode="decimal" autocomplete="off"></td>' +
        '<td class="ex"><input data-f="exclude" type="checkbox"' + (s.exclude ? ' checked' : '') + ' aria-label="Not counted"></td><td class="rm"><button class="x" data-srm="' + si + '" title="Remove">×</button></td></tr>').join('') +
      '</tbody></table><div class="term-foot"><button class="btn sm" data-sadd="' + ti + '">+ Subject</button><span style="flex:1"></span><span data-foot="' + ti + '"></span></div></section>').join('');
    refresh();
  }
  function allSubjects() { return [].concat(...st.terms.map((t) => t.subjects)); }
  function refresh() {
    const S = scale(), R = rules();
    st.terms.forEach((t, ti) => {
      const res = G.compute(t.subjects, S);
      const card = $('[data-t="' + ti + '"]');
      if (!card) return;
      $$('tbody tr', card).forEach((tr, si) => {
        const s = t.subjects[si];
        const g = G.readGrade(s.grade, S);
        tr.classList.toggle('bad', !!g.error);
        tr.title = g.error ? 'Grade ' + g.error : g.code ? G.SPECIAL[g.code].label + ' (not counted)' : '';
        tr.classList.toggle('excluded', !!s.exclude);
      });
      const dl = R.ctu ? G.ctuDean(t.subjects, R) : G.deansList(Object.assign({}, res, { gwa: gwaFor(res.gwa) }), R, S);
      $('[data-foot="' + ti + '"]').innerHTML = isFinite(res.gwa)
        ? '<span class="muted">' + res.units + ' units</span> <span class="gwa">GWA ' + show(res.gwa) + '</span> ' +
          (R.ctu ? '<span class="muted">Dean’s List GPA ' + (isFinite(dl.gwa) ? dl.gwa.toFixed(3) : '–') + '</span> ' : '') +
          '<span class="pill ' + (dl.ok ? 'ok">Dean’s List estimate ✓' : 'no">Dean’s List · ' + esc(dl.why.join(', '))) + '</span>'
        : '<span class="muted">Enter grades to see the GWA</span>';
    });
    renderSummary(); renderTarget(); save();
  }

  // ---------- summary ----------
  function renderSummary() {
    const S = scale(), R = rules();
    const res = G.compute(allSubjects(), S);
    const shown = Object.assign({}, res, { gwa: gwaFor(res.gwa) });
    const h = G.honors(shown, R, S);
    const terms = st.terms.map((t) => G.compute(t.subjects, S)).filter((r) => isFinite(r.gwa));
    const levels = [['Summa cum laude', R.summa], ['Magna cum laude', R.magna], ['Cum laude', R.cum]];
    $('#summary').innerHTML = '<div class="muted small">Cumulative GWA' + (st.terms.length > 1 ? ' (' + terms.length + ' semester' + (terms.length === 1 ? '' : 's') + ')' : '') + '</div>' +
      '<div class="big">' + show(res.gwa) + '</div><div class="muted small">' + res.units + ' units counted' + (res.n ? ' · ' + res.n + ' subjects' : '') + '</div>' +
      (isFinite(res.gwa) ? '<div class="award">' + (h.award ? '<b>Estimated range · ' + h.award + '</b>' : h.byGwa ? '<b>GWA is in the ' + h.byGwa + ' range</b>, but:' : '<b>Not in the Latin honors range yet</b>') +
        (h.why.length ? '<ul>' + h.why.map((w) => '<li>' + esc(w) + '</li>').join('') + '</ul>' : '') + '</div>' : '') +
      '<table class="ladder">' + levels.map(([n, v]) => '<tr class="' + (h.byGwa === n ? 'on' : '') + '"><td>' + n + '</td><td style="text-align:right">' + (S.lower ? v.toFixed(2) + ' or better' : v + ' and up') + '</td></tr>').join('') + '</table>' +
      (isFinite(res.gwa) ? '<div class="row" style="margin:12px 0 0"><button class="btn sm" id="copySum">Copy summary</button><button class="btn sm" onclick="print()">Print / PDF</button><button class="btn sm" id="saveCsv">Save as CSV</button><button class="btn sm" id="shareLink">Copy a link</button></div>' : '');
  }
  function summaryText() {
    const S = scale();
    const lines = st.terms.map((t) => { const r = G.compute(t.subjects, S); return t.name + ': ' + show(r.gwa) + ' (' + r.units + ' units)'; });
    const all = G.compute(allSubjects(), S), h = G.honors(Object.assign({}, all, { gwa: gwaFor(all.gwa) }), rules(), S);
    return lines.join('\n') + '\nCumulative GWA: ' + show(all.gwa) + ' (' + all.units + ' units)' + (h.award ? '\nEstimated range · ' + h.award : '');
  }

  // ---------- target ----------
  function renderTarget() {
    const S = scale(), R = rules();
    const el = $('#target');
    if (!el.dataset.built || el.dataset.scale !== st.scale) {
      el.dataset.built = '1'; el.dataset.scale = st.scale;
      el.innerHTML = '<h2>What do I need?</h2><div class="grid2"><label class="field">Target GWA<input id="tGwa" inputmode="decimal" value="' + esc(st.target.gwa) + '" placeholder="' + R.cum + '"></label>' +
        '<label class="field">Units left<input id="tUnits" type="number" min="1" value="' + esc(st.target.units) + '" placeholder="60"></label></div>' +
        '<div class="row" style="margin:8px 0 0">' + [['Cum', R.cum], ['Magna', R.magna], ['Summa', R.summa]].map(([n, v]) => '<button class="btn sm" data-tgt="' + v + '">' + n + ' (' + v + ')</button>').join('') + '</div><div id="tOut"></div>';
    }
    const all = G.compute(allSubjects(), S);
    const n = isFinite(all.gwa) ? G.needed(all, st.target.gwa, st.target.units, S) : null;
    $('#tOut').innerHTML = !n ? '<p class="muted small" style="margin:8px 0 0">Enter your target and the units you still have to take (check your curriculum).</p>'
      : n.already ? '<div class="target-out">You will reach ' + esc(st.target.gwa) + ' even with the lowest grades. Keep passing!</div>'
      : !n.possible ? '<div class="target-out bad">Not reachable: you would need an average of ' + n.need.toFixed(2) + ' on the remaining ' + esc(st.target.units) + ' units, which is better than ' + S.best + '.</div>'
      : '<div class="target-out">You need an average of <b>' + n.need.toFixed(2) + ' or ' + (S.lower ? 'better' : 'higher') + '</b> on your remaining ' + esc(st.target.units) + ' units to finish at ' + esc(st.target.gwa) + '.</div>';
  }

  // ---------- rules ----------
  function renderRules() {
    const R = rules(), S = scale();
    const row = (k, label) => '<label for="r-' + k + '">' + label + '</label><input id="r-' + k + '" data-rule="' + k + '" inputmode="decimal" value="' + esc(R[k]) + '">';
    $('#rules').innerHTML = '<h2>Honors rules</h2>' +
      (st.scale === 'ph5' ? '<label><input type="checkbox" id="ctu" ' + (R.ctu ? 'checked' : '') + '> Apply CTU 2024 eligibility checks</label>' : '') +
      (R.ctu ? '<p class="muted small"><a href="https://fliphtml5.com/lvtpu/flnw/CTU_Student_Handbook/" target="_blank" rel="noopener noreferrer">CTU Student Handbook 2024</a> · Honors checks use three decimals with ties favoring students. ' +
        'Dean’s List requires a regular load, at least 18 completed academic units and no serious offenses. Only NSTP and its components are omitted from that average. ' +
        'All course grades count toward the grade limit. ' +
        'Latin honors also require graduation, 75% residency credit, INC resolution within one academic year and no academic dishonesty finding. ' +
        'Edit cutoffs below or reset to handbook defaults.</p>' : '<p class="muted small" style="margin-top:0">Common examples; change them to your school\'s rules (' + (S.lower ? 'lower is better' : 'higher is better') + ').</p>') + '<div class="rules-grid">' +
      row('summa', 'Summa cum laude, GWA ' + (S.lower ? 'up to' : 'from')) + row('magna', 'Magna cum laude') + row('cum', 'Cum laude') +
      row('minGrade', 'Lowest allowed grade in any subject') + row('dean', 'Dean\'s list, semester GWA') + row('deanMin', 'Dean\'s list, lowest grade') +
      '</div><div class="row" style="margin:10px 0 0"><button class="btn sm" id="resetRules">Reset to defaults</button></div>';
  }

  // ---------- site details and links ----------
  function renderSiteDetails() {
    const name = CFG.site_name || 'GWA Calculator';
    $('#siteName').textContent = $('#footName').textContent = name;
    if (CFG.contact) $('#contactLine').textContent = ' · ' + CFG.contact;
    $('#links').innerHTML = (CFG.links || []).filter((l) => l && l.url).map((l) => '<a class="linkcard" href="' + esc(l.url) + '" target="_blank" rel="noopener">' + esc(l.text) + ' →</a>').join('');
  }

  // ---------- paste dialog ----------
  function pasteDialog(ti) {
    const d = $('#dlg');
    d.innerHTML = '<form method="dialog" id="pForm"><h2 style="margin-top:0">Paste grades</h2><p class="muted small">Copy your grades from the school portal or a spreadsheet: one subject per line with its units and grade, e.g. <code>IT 101  Introduction to Computing  3  1.25</code>. You can fix anything afterwards.</p>' +
      '<textarea id="pText" rows="9" placeholder="GE 1  Understanding the Self  3  1.50&#10;IT 101  Introduction to Computing  3  1.25&#10;NSTP 1  CWTS  3  1.00"></textarea>' +
      '<label style="display:flex;gap:8px;align-items:center;margin:8px 0;font-size:14px"><input type="checkbox" id="pReplace"' + (st.terms[ti].subjects.every((s) => !s.name && s.grade === '') ? ' checked' : '') + '> Replace the subjects in this semester</label>' +
      '<p class="muted small" id="pPrev"></p><div style="display:flex;gap:8px"><button class="btn primary" value="ok">Add</button><button class="btn" value="cancel" formnovalidate>Cancel</button></div></form>';
    d.showModal();
    $('#pText').addEventListener('input', () => { const r = G.parseLines($('#pText').value, scale()); $('#pPrev').textContent = r.length ? r.length + ' subject' + (r.length === 1 ? '' : 's') + ' found' + (r.some((x) => x.exclude) ? ' (NSTP marked as not counted)' : '') : ''; });
    $('#pForm').addEventListener('submit', (e) => {
      if (e.submitter && e.submitter.value === 'cancel') return;
      const r = G.parseLines($('#pText').value, scale());
      if (!r.length) { e.preventDefault(); $('#pPrev').textContent = 'Nothing found. Each line needs a subject and a grade.'; return; }
      const t = st.terms[ti];
      t.subjects = $('#pReplace').checked ? r : t.subjects.filter((s) => s.name || s.grade !== '').concat(r);
      renderTerms(); toast(r.length + ' subjects added');
    });
  }

  // ---------- CSV file ----------
  const termList = (terms, S) => '<ul class="csv">' + terms.map((t) => { const g = G.compute(t.subjects, S); return '<li><b>' + esc(t.name || 'Semester') + '</b> · ' + t.subjects.length + ' subject' + (t.subjects.length === 1 ? '' : 's') + (isFinite(g.gwa) ? ' · GWA ' + show(g.gwa) : '') + '</li>'; }).join('') + '</ul>';
  async function openCsv(file) {
    const d = $('#dlg');
    let r;
    try {
      if (file.size > 2e6) throw new Error('This file is too large for a list of grades.');
      r = window.GWACSV.read(window.GWACSV.decode(await file.arrayBuffer()), scale());
      if (!r.terms.length) throw new Error('No grades found. The file needs a row with column names such as Subject, Units and Grade.');
    } catch (e) {
      d.innerHTML = '<form method="dialog"><h2 style="margin-top:0">Can’t use this file</h2><p>' + esc(e.message) + '</p><button class="btn primary">OK</button></form>';
      return d.showModal();
    }
    const S = scale(), n = r.terms.reduce((a, t) => a + t.subjects.length, 0);
    const odd = [].concat(...r.terms.map((t) => t.subjects)).filter((s) => G.readGrade(s.grade, S).error).length;
    const empty = !allSubjects().some((s) => s.name || s.grade !== '');
    d.innerHTML = '<form method="dialog" id="cForm"><h2 style="margin-top:0">Grades in this file</h2>' + termList(r.terms, S) +
      (odd ? '<p class="small"><b>' + odd + ' of ' + n + ' grades don’t fit the ' + esc(S.name) + ' scale.</b> If that is the wrong scale, cancel and change Grading scale first.</p>' : '') +
      (r.skipped ? '<p class="muted small">' + r.skipped + ' row' + (r.skipped === 1 ? '' : 's') + ' without a grade or units left out.</p>' : '') +
      (empty ? '' : '<label style="display:flex;gap:8px;align-items:center;margin:8px 0;font-size:14px"><input type="checkbox" id="cReplace"> Replace the semesters I have now</label>') +
      '<div style="display:flex;gap:8px"><button class="btn primary" value="ok">Add</button><button class="btn" value="cancel">Cancel</button></div></form>';
    d.showModal();
    $('#cForm').addEventListener('submit', (e) => {
      if (e.submitter && e.submitter.value === 'cancel') return;
      const keep = empty || $('#cReplace').checked ? [] : st.terms.filter((t) => t.subjects.some((s) => s.name || s.grade !== ''));
      st.terms = keep.concat(r.terms.map((t, i) => ({ name: t.name || termName(keep.length + i), subjects: t.subjects })));
      renderTerms(); toast(n + ' subject' + (n === 1 ? '' : 's') + ' added');
    });
  }
  function saveCsv() {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([window.GWACSV.write(st.terms)], { type: 'text/csv' }));
    a.download = 'grades.csv';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  }

  // ---------- link ----------
  async function copyLink() {
    const url = location.href.split('#')[0] + '#' + await window.GWALINK.write(st);
    try { await navigator.clipboard.writeText(url); toast('Link copied. Anyone who has it can see these grades.'); }
    catch (e) { prompt('Copy this link. Anyone who has it can see these grades.', url); }
  }
  async function openLink() {
    if (!/^#g=/.test(location.hash)) return;
    const hash = location.hash, d = $('#dlg');
    history.replaceState(null, '', location.pathname + location.search); // so that a reload keeps later changes
    if (d.open) d.close();
    let r;
    try { r = await window.GWALINK.read(hash, G.SCALES); } catch (e) {
      d.innerHTML = '<form method="dialog"><h2 style="margin-top:0">This link doesn’t work</h2><p>It may have been cut off. Ask for it again, or copy all of it.</p><button class="btn primary">OK</button></form>';
      return d.showModal();
    }
    const S = G.SCALES[r.scale], all = G.compute([].concat(...r.terms.map((t) => t.subjects)), S);
    const empty = !allSubjects().some((s) => s.name || s.grade !== '');
    d.innerHTML = '<form method="dialog" id="lForm"><h2 style="margin-top:0">Grades from a link</h2>' + termList(r.terms, S) +
      (isFinite(all.gwa) ? '<p><b>Cumulative GWA ' + show(all.gwa) + '</b> · ' + all.units + ' units</p>' : '') +
      '<p class="muted small">Scale: ' + esc(S.name) + '.' + (empty ? '' : ' You already have grades on this device. Opening these replaces them.') + '</p>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap">' + (empty ? '<button class="btn primary" value="ok">Open</button><button class="btn" value="cancel">Cancel</button>'
        : '<button class="btn primary" value="cancel">Keep my grades</button><button class="btn" value="ok">Replace my grades</button>') + '</div></form>';
    d.showModal();
    $('#lForm').addEventListener('submit', (e) => {
      if (!e.submitter || e.submitter.value !== 'ok') return;
      st.scale = r.scale; st.rounding = r.rounding;
      st.terms = r.terms.map((t, i) => ({ name: t.name || termName(i), subjects: t.subjects }));
      $('#scale').value = st.scale; $('#rounding').value = st.rounding;
      $('#target').dataset.built = '';
      renderRules(); renderTerms();
    });
  }

  // ---------- example ----------
  function example() {
    const mk = (rows) => rows.map(([name, units, grade, ex]) => ({ name, units, grade, exclude: !!ex }));
    st.scale = 'ph5'; st.rounding = '';
    st.terms = [
      { name: '1st year, 1st semester', subjects: mk([['GE 1 Understanding the Self', 3, '1.25'], ['GE 2 Readings in Philippine History', 3, '1.50'], ['IT 101 Introduction to Computing', 3, '1.00'], ['IT 102 Computer Programming 1', 3, '1.25'], ['Math 101 College Algebra', 3, '1.75'], ['PE 1 Physical Fitness', 2, '1.25'], ['NSTP 1 CWTS', 3, '1.00', true]]) },
      { name: '1st year, 2nd semester', subjects: mk([['GE 3 The Contemporary World', 3, '1.50'], ['GE 4 Mathematics in the Modern World', 3, '2.00'], ['IT 103 Computer Programming 2', 3, '1.25'], ['IT 104 Discrete Mathematics', 3, '1.50'], ['GE 5 Purposive Communication', 3, '1.25'], ['PE 2 Rhythmic Activities', 2, '1.00'], ['NSTP 2 CWTS', 3, '1.25', true]]) },
    ];
    st.target = { gwa: '1.45', units: '120' };
    $('#scale').value = st.scale; $('#rounding').value = st.rounding;
    $('#target').dataset.built = '';
    renderRules(); renderTerms();
  }

  // ---------- events ----------
  document.addEventListener('input', (e) => {
    const t = e.target, d = t.dataset;
    const tr = t.closest('tr[data-s]'), term = t.closest('[data-t]');
    if (d.f && tr && term) {
      const s = st.terms[Number(term.dataset.t)].subjects[Number(tr.dataset.s)];
      s[d.f] = d.f === 'exclude' ? t.checked : d.f === 'units' ? (t.value === '' ? '' : Number(t.value)) : t.value;
      refresh();
    } else if (d.tname !== undefined) { st.terms[Number(d.tname)].name = t.value; save(); }
    else if (t.id === 'tGwa' || t.id === 'tUnits') { st.target[t.id === 'tGwa' ? 'gwa' : 'units'] = t.value; renderTarget(); save(); }
    else if (d.rule) { const v = Number(t.value); if (t.value !== '' && isFinite(v)) { rules()[d.rule] = v; refresh(); } }
  });
  document.addEventListener('change', (e) => {
    const t = e.target;
    if (t.id === 'csvFile') { const f = t.files[0]; t.value = ''; if (f) openCsv(f); }
    else if (t.id === 'ctu') { rules().ctu = t.checked; renderRules(); refresh(); }
    else if (t.id === 'scale') { st.scale = t.value; renderRules(); renderTerms(); if (allSubjects().some((x) => x.grade !== '')) toast('Grades stay as typed: change them to the new scale'); }
    else if (t.id === 'rounding') { st.rounding = t.value; refresh(); }
  });
  document.addEventListener('keydown', (e) => { // Enter in the last grade box adds a row
    const t = e.target;
    if (e.key !== 'Enter' || !t.matches('table.subj input')) return;
    e.preventDefault();
    const tr = t.closest('tr'), term = t.closest('[data-t]'), ti = Number(term.dataset.t), si = Number(tr.dataset.s);
    if (si === st.terms[ti].subjects.length - 1) { st.terms[ti].subjects.push({ name: '', units: 3, grade: '', exclude: false }); renderTerms(); }
    const next = $('[data-t="' + ti + '"] tr[data-s="' + (si + 1) + '"] input[data-f="' + t.dataset.f + '"]');
    if (next) next.focus();
  });
  document.addEventListener('click', async (e) => {
    const b = e.target.closest('button, a'); if (!b) return;
    const d = b.dataset;
    if (b.id === 'addTerm') { st.terms.push(blankTerm(st.terms.length)); renderTerms(); $$('.term').pop().scrollIntoView({ behavior: 'smooth', block: 'center' }); }
    else if (b.id === 'sample') { if (allSubjects().some((s) => s.grade !== '') && !confirm('Replace your grades with the example?')) return; example(); toast('Example loaded'); }
    else if (b.id === 'clearAll') { if (!confirm('Remove all semesters and grades from this browser?')) return; localStorage.removeItem(KEY); location.reload(); }
    else if (b.id === 'openCsv') $('#csvFile').click();
    else if (b.id === 'saveCsv') saveCsv();
    else if (b.id === 'shareLink') copyLink();
    else if (b.id === 'copySum') { await navigator.clipboard.writeText(summaryText()); toast('Copied'); }
    else if (b.id === 'resetRules') { st.rules[st.scale] = Object.assign({}, G.HONORS[st.scale]); renderRules(); $('#target').dataset.built = ''; refresh(); }
    else if (d.paste !== undefined) pasteDialog(Number(d.paste));
    else if (d.trm !== undefined) { const ti = Number(d.trm); if (st.terms[ti].subjects.some((s) => s.grade !== '') && !confirm('Remove ' + st.terms[ti].name + '?')) return; st.terms.splice(ti, 1); if (!st.terms.length) st.terms.push(blankTerm(0)); renderTerms(); }
    else if (d.sadd !== undefined) { const t = st.terms[Number(d.sadd)]; t.subjects.push({ name: '', units: 3, grade: '', exclude: false }); renderTerms(); $('[data-t="' + d.sadd + '"] tr:last-child input').focus(); }
    else if (d.srm !== undefined) { const ti = Number(b.closest('[data-t]').dataset.t); st.terms[ti].subjects.splice(Number(d.srm), 1); renderTerms(); }
    else if (d.tgt) { st.target.gwa = d.tgt; $('#tGwa').value = d.tgt; renderTarget(); save(); }
  });

  $('#scale').innerHTML = Object.entries(G.SCALES).map(([k, s]) => '<option value="' + k + '">' + esc(s.name) + '</option>').join('');
  $('#scale').value = st.scale; $('#rounding').value = st.rounding;
  // Preserve pre-handbook custom presets on upgrade.
  const saved = st.rules.ph5;
  if (saved && saved.ctu == null && Object.keys(saved).some(k => saved[k] !== G.HONORS.ph5[k])) saved.ctu = false;
  Object.keys(G.HONORS).forEach((k) => { st.rules[k] = Object.assign({}, G.HONORS[k], st.rules[k] || {}); });
  renderSiteDetails(); renderRules(); renderTerms();
  openLink();
  window.addEventListener('hashchange', openLink);
})();

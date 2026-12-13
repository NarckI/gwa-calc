/* GWA panel on the CTU grade portal. Uses GWA (gwa.js) and CTUPortal (portal-read.js).
   Runs as an extension content script, or from the bookmarklet (same code, localStorage instead of
   extension storage). Grades never leave the device. */
(function () {
  'use strict';
  const G = window.GWA, P = window.CTUPortal;
  if (!G || !P || window.__ctuGwaPanel) { if (window.__ctuGwaPanel) window.__ctuGwaPanel.render(); return; }
  const S = G.SCALES.ph5, R = G.HONORS.ph5;
  const KEY = 'gwa-calc-portal-v1';
  const ext = typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local;

  // ---------- storage: { terms: { id: { name, rows, saved } }, count: { code: bool }, hidden } ----------
  let db = { terms: {}, include: Object.assign({}, P.INCLUDE), hidden: false };
  const load = () => new Promise((ok) => {
    if (ext) chrome.storage.local.get(KEY, (v) => ok((v && v[KEY]) || null));
    else { try { ok(JSON.parse(localStorage.getItem(KEY))); } catch (e) { ok(null); } }
  });
  const save = () => {
    if (ext) chrome.storage.local.set({ [KEY]: db });
    else try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) { /* storage off: still works for this page */ }
  };

  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = (x, d) => (isFinite(x) ? x.toFixed(d) : '–');
  const kindOf = (r) => P.kind(r.code, r.desc);
  const counts = (r) => { const k = kindOf(r); return k ? !!db.include[k] : true; };
  const subjects = (rows) => rows.map((r) => ({ name: r.code, units: r.units, grade: r.state === 'graded' ? r.grade : '', exclude: !counts(r) }));
  const LABEL = { pe: 'Count PE', pathfit: 'Count PATHFIT', nstp: 'Count NSTP' };
  const STATE = { locked: '🔒 locked', pending: 'not posted', unknown: '?' };

  // ---------- panel ----------
  const host = document.createElement('div');
  host.id = 'ctu-gwa-panel';
  const root = host.attachShadow({ mode: 'open' });
  const CSS = `
    :host{all:initial}
    .p{font:14px/1.45 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#1d2433;background:#fff;border:1px solid #d6dbe6;border-radius:14px;padding:14px 16px;margin:0 0 16px;box-shadow:0 2px 8px rgba(20,30,60,.06)}
    .top{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
    .t{font-weight:700;font-size:15px}
    .tag{font-size:11.5px;font-weight:600;color:#8a4b00;background:#fff3dc;border:1px solid #f1d58a;border-radius:999px;padding:2px 9px;margin-right:auto}
    .b{font:inherit;font-size:13px;border:1px solid #c9d0de;background:#f6f8fc;color:#1d2433;border-radius:8px;padding:5px 10px;cursor:pointer}
    .b:hover{background:#eaeef6}
    .row{display:flex;gap:18px;flex-wrap:wrap;margin:10px 0 4px}
    .k{font-size:12px;color:#5b6478}
    .big{font-size:28px;font-weight:700;letter-spacing:-.5px}
    .warn{background:#fff6e0;border:1px solid #f1d58a;border-radius:8px;padding:6px 10px;margin:8px 0;font-size:13px}
    .ok{color:#17803d;font-weight:600}.no{color:#8a4b00;font-weight:600}
    table{border-collapse:collapse;width:100%;margin:8px 0;font-size:13px}
    th,td{text-align:left;padding:4px 6px;border-bottom:1px solid #edf0f5}
    th{font-weight:600;color:#5b6478;font-size:12px}th.n{text-align:right}
    td.n{text-align:right;font-variant-numeric:tabular-nums}
    tr.off td{color:#8a93a6}
    .s{font-size:12px;color:#5b6478}
    .sw{display:flex;gap:16px;flex-wrap:wrap;align-items:center;margin:8px 0 2px;font-size:13px}.sw label{display:flex;gap:6px;align-items:center;cursor:pointer}
    details{margin-top:6px}summary{cursor:pointer;font-size:13px;color:#33507a}
    .foot{font-size:11.5px;color:#6b7386;margin-top:10px}
    @media (max-width:560px){.big{font-size:24px}.p{padding:12px}}
  `;

  function honorsLine(res) {
    if (!isFinite(res.gwa)) return '';
    const h = G.honors(res, R, S);
    return h.award ? '<span class="ok">In the ' + h.award + ' range</span>'
      : h.byGwa ? '<span class="no">' + h.byGwa + ' range by GWA, but: ' + esc(h.why.join(' ')) + '</span>'
        : '<span class="no">Not in the Latin honors range yet</span>';
  }

  function render() {
    const data = P.read(document);
    if (!data) { host.remove(); return; }
    const rows = data.rows;
    if (rows.some((r) => r.state === 'graded')) {
      db.terms[data.term.id] = { name: data.term.name, rows, saved: new Date().toISOString().slice(0, 10) };
      save();
    }
    place();
    if (db.hidden) {
      root.innerHTML = '<style>' + CSS + '</style><div class="p"><div class="top"><span class="t">GWA calculator</span><span class="tag">Unofficial · not made by CTU</span><button class="b" data-a="show">Show</button></div></div>';
      return;
    }
    const res = G.compute(subjects(rows), S);
    const dl = G.deansList(res, R, S);
    const locked = rows.filter((r) => r.state === 'locked').length, pending = rows.filter((r) => r.state === 'pending').length;
    const other = rows.filter((r) => r.state === 'unknown').length;

    const ids = Object.keys(db.terms).sort((a, b) => (a.slice(1) + a[0]).localeCompare(b.slice(1) + b[0]));
    const allRows = [].concat(...ids.map((id) => db.terms[id].rows));
    const cum = G.compute(subjects(allRows), S);
    const partialTerms = ids.filter((id) => db.terms[id].rows.some((r) => r.state !== 'graded')).length;

    root.innerHTML = '<style>' + CSS + '</style><div class="p">' +
      '<div class="top"><span class="t">GWA · ' + esc(data.term.name) + '</span><span class="tag" title="This box is added by a student-made browser add-on. It is not part of the CTU grade portal.">Unofficial · not made by CTU</span>' +
      '<button class="b" data-a="copy">Copy for gwa-calc</button><button class="b" data-a="hide">Hide</button></div>' +
      '<div class="row"><div><div class="k">Semester GWA</div><div class="big">' + fmt(res.gwa, 2) + '</div>' +
        '<div class="s">' + (isFinite(res.gwa) ? 'exact ' + fmt(res.gwa, 4) + ' · ' : '') + res.units + ' units counted</div></div>' +
      (isFinite(res.gwa) ? '<div><div class="k">Dean\'s list (example rules)</div><div>' + (dl.ok ? '<span class="ok">Qualifies' + (locked || pending ? ' so far' : '') + '</span>' : '<span class="no">No: ' + esc(dl.why.join(', ')) + '</span>') + '</div></div>' : '') +
      '</div>' +
      (locked || pending || other ? '<div class="warn">Partial GWA: ' + [
        locked ? locked + ' subject' + (locked > 1 ? 's' : '') + ' locked (evaluate the instructor to see the grade)' : '',
        pending ? pending + ' not posted yet' : '', other ? other + ' not readable' : ''].filter(Boolean).join(', ') + '.</div>' : '') +
      '<div class="sw">' + ['pe', 'pathfit', 'nstp'].filter((k) => rows.concat(allRows).some((r) => kindOf(r) === k)).map((k) => '<label><input type="checkbox" data-k="' + k + '"' + (db.include[k] ? ' checked' : '') + '> ' + LABEL[k] + '</label>').join('') +
        '<span class="s">Not sure if your program counts PE or PATHFIT? Check the student handbook.</span></div>' +
      '<table><thead><tr><th>Subject</th><th class="n">Units</th><th class="n">Grade</th><th>Count</th></tr></thead><tbody>' +
      rows.map((r) => '<tr class="' + (counts(r) && r.state === 'graded' ? '' : 'off') + '"><td>' + esc(r.code) + (r.note ? ' <span class="s">(' + esc(r.note) + ')</span>' : '') + '</td>' +
        '<td class="n">' + esc(r.units) + '</td><td class="n">' + esc(r.state === 'graded' ? r.grade : STATE[r.state]) + '</td>' +
        '<td>' + (kindOf(r) ? '<input type="checkbox" data-k="' + kindOf(r) + '"' + (counts(r) ? ' checked' : '') + ' title="' + LABEL[kindOf(r)] + '">' : '<span class="s">always</span>') + '</td></tr>').join('') +
      '</tbody></table>' +
      '<details' + (ids.length > 1 ? ' open' : '') + '><summary>Cumulative GWA: <b>' + fmt(cum.gwa, 2) + '</b> (' + ids.length + ' semester' + (ids.length === 1 ? '' : 's') + ' seen)</summary>' +
        '<div class="s" style="margin:6px 0">' + (isFinite(cum.gwa) ? 'exact ' + fmt(cum.gwa, 4) + ' · ' + cum.units + ' units. ' : '') +
        'Pick each semester in the dropdown above once to add it.' + (partialTerms ? ' ' + partialTerms + ' semester(s) still partial.' : '') + '</div>' +
        '<div>' + honorsLine(cum) + '</div>' +
        '<table><tbody>' + ids.map((id) => { const r = G.compute(subjects(db.terms[id].rows), S); return '<tr><td>' + esc(db.terms[id].name) + '</td><td class="n">' + fmt(r.gwa, 2) + '</td><td class="n">' + r.units + ' u</td></tr>'; }).join('') + '</tbody></table>' +
        '<button class="b" data-a="forget">Forget saved semesters</button></details>' +
      '<div class="foot"><b>Unofficial: not made by, endorsed by or connected to Cebu Technological University.</b> This box is added by a browser add-on, not by the portal; your official grades are the ones in the portal and your registrar records. It reads only the grades shown on this page; nothing is sent anywhere. ' +
        'Dean\'s list and honors use example cutoffs (Dean\'s list ' + R.dean + ', no grade below ' + R.deanMin + '; cum laude ' + R.cum + ', magna ' + R.magna + ', summa ' + R.summa + '): check the CTU student handbook. Change rules or plan target grades in gwa-calc.</div>' +
      '</div>';
  }

  function place() {
    const table = document.getElementById('GridView1');
    const anchor = table && (table.closest('.table-responsive') || table);
    if (anchor && host.nextElementSibling !== anchor) anchor.parentNode.insertBefore(host, anchor);
  }

  function copy(text) {
    const done = () => flash('Copied. Paste it into gwa-calc\'s paste box.');
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, () => fallback(text, done));
    else fallback(text, done);
  }
  function fallback(text, done) {
    const ta = document.createElement('textarea'); ta.value = text; root.appendChild(ta); ta.select();
    try { document.execCommand('copy'); done(); } catch (e) { flash('Copy failed'); } ta.remove();
  }
  function flash(msg) {
    const b = root.querySelector('[data-a="copy"]'); if (!b) return;
    const old = b.textContent; b.textContent = msg; setTimeout(() => { b.textContent = old; }, 2500);
  }

  root.addEventListener('click', (e) => {
    const a = e.target.closest && e.target.closest('[data-a]');
    if (!a) return;
    const act = a.dataset.a;
    if (act === 'copy') { const d = P.read(document); if (d) copy(P.pasteLines(d.rows.filter(counts))); return; }
    if (act === 'hide') db.hidden = true;
    if (act === 'show') db.hidden = false;
    if (act === 'forget') db.terms = {};
    save(); render();
  });
  root.addEventListener('change', (e) => {
    const k = e.target.dataset && e.target.dataset.k;
    if (!k) return;
    db.include[k] = e.target.checked; save(); render();
  });

  // The grid sits in an ASP.NET UpdatePanel: after an evaluation or a semester change it is replaced
  // without a full page load, so watch for that and redraw.
  let timer = null;
  new MutationObserver((list) => {
    const ours = (m) => [...m.addedNodes, ...m.removedNodes].every((n) => n === host);
    if (list.every(ours)) return;
    clearTimeout(timer); timer = setTimeout(render, 150);
  }).observe(document.body, { childList: true, subtree: true });

  window.__ctuGwaPanel = { render };
  load().then((v) => {
    if (v && typeof v === 'object') db = Object.assign({ terms: {}, hidden: false }, v, { include: Object.assign({}, P.INCLUDE, v.include) });
    if (window.__ctuGwaBookmarklet) db.hidden = false;
    render();
  });
})();

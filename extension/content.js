/* GWA panel on the CTU grade portal. Uses GWA (gwa.js) and CTUPortal (portal-read.js).
   Runs as an extension content script, or from the bookmarklet (same code, localStorage instead of
   extension storage). Grades never leave the device. */
(function () {
  'use strict';
  const G = window.GWA, P = window.CTUPortal;
  if (!G || !P || window.__ctuGwaPanel) { if (window.__ctuGwaPanel) window.__ctuGwaPanel.render(); return; }
  const S = G.SCALES.ph5, R = G.HONORS.ph5;
  if (location.origin !== 'https://gradeportal.ctu.edu.ph' || window !== top) return;
  const KEY = 'gwa-calc-portal-v2:', scanKey = KEY + 'scan';
  // Pre-v2 histories have no owner. Leave those records untouched.
  async function historyKey(id) {
    const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(KEY + id));
    return KEY + Array.from(new Uint8Array(hash), n => n.toString(16).padStart(2, '0')).join('');
  }
  function resumeScan() {
    try {
      const scan = JSON.parse(sessionStorage.getItem(scanKey));
      if (scan?.until > Date.now() && Array.isArray(scan.queue)) return scan;
      sessionStorage.removeItem(scanKey);
    } catch { /* Storage may be disabled. */ }
    return null;
  }
  function account() {
    const links = [...document.querySelectorAll('#GridView1 [data-idno]')];
    const ids = new Set(links.map(a => a.dataset.idno?.trim()));
    return ids.size === 1 ? [...ids][0] || null : null;
  }
  // Completed terms can have plain instructor names and no student ID.
  const linkKey = KEY + 'tab-profile', pendingKey = KEY + 'pending';
  function profile() {
    const card = document.querySelector('.student-profile-card');
    const name = P.clean(card?.querySelector('.student-name')?.textContent || '');
    const course = P.clean(card?.querySelector('.student-course')?.textContent || '');
    return name && course ? JSON.stringify([name, course]) : '';
  }
  function clearLink() {
    sessionStorage.removeItem(linkKey);
    sessionStorage.removeItem(pendingKey);
  }
  document.addEventListener('click', e => {
    if (e.target.closest('#btnLogout')) {
      clearLink();
      sessionStorage.removeItem(scanKey);
    }
  }, true);
  function identity() {
    const id = account(), who = profile();
    if (!id && (!who || document.querySelector('#GridView1 [data-idno]'))) return null;
    return JSON.stringify([id, who]);
  }
  async function openHistory(identityKey, target) {
    const [id, who] = JSON.parse(identityKey);
    const owner = id && await historyKey(id);
    const fingerprint = who && await historyKey('profile:' + who);
    if (target !== db) return;
    if (identity() !== identityKey) return render();
    if (target.loadAll && fingerprint) {
      if (target.loadAll.profile && target.loadAll.profile !== fingerprint) {
        target.loadAll = null;
        notice = 'Stopped because the student profile changed.';
      } else target.loadAll.profile = fingerprint;
    }
    let key = owner, pending = null;
    if (fingerprint) {
      let link = JSON.parse(sessionStorage.getItem(linkKey) || 'null');
      if (link?.fingerprint !== fingerprint ||
          (link.owner && (typeof link.owner !== 'string' || !link.owner.startsWith(KEY) ||
           !/^[a-f0-9]{64}$/.test(link.owner.slice(KEY.length)) || (owner && link.owner !== owner)))) {
        clearLink();
        link = {fingerprint};
      }
      if (owner) link.owner = owner;
      sessionStorage.setItem(linkKey, JSON.stringify(link));
      key = link.owner || pendingKey;
      pending = JSON.parse(sessionStorage.getItem(pendingKey) || 'null');
    }
    const record = key === pendingKey ? pending : await load(key);
    if (target !== db) return;
    if (identity() !== identityKey) return render();
    recordKey = key;
    if (record || pending) {
      const {terms, include, hidden, prior} = record || pending;
      Object.assign(db, {terms, include, hidden, prior});
    }
    if (pending && owner) {
      Object.assign(db.terms, pending.terms);
      if (db.loadAll?.owner === pendingKey) db.loadAll.owner = owner;
    }
    if (window.__ctuGwaBookmarklet) db.hidden = false;
    loading = false;
    render();
  }
  const ext = typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local;

  const fresh = () => ({ terms: {}, include: {...P.INCLUDE}, hidden: false, prior: { gwa: '', units: '' } });
  let bound = null, loading = false, forgotten = null, recordKey = null;
  let db = {...fresh(), loadAll: resumeScan()};
  const load = key => new Promise(resolve => {
    if (ext) chrome.storage.local.get(key, v => resolve(v?.[key]));
    else try { resolve(JSON.parse(localStorage.getItem(key))); } catch { resolve(null); }
  });
  function save() {
    const {loadAll, ...record} = db;
    try {
      if (loadAll) sessionStorage.setItem(scanKey, JSON.stringify(loadAll));
      else sessionStorage.removeItem(scanKey);
    } catch { notice = 'This tab cannot save loading progress.'; }
    if (!recordKey || loading || identity() !== bound) return;
    const key = recordKey;
    if (key === pendingKey) {
      try { sessionStorage.setItem(key, JSON.stringify(record)); }
      catch { notice = 'Unable to save grades in this tab.'; }
      return;
    }
    const committed = () => {
      if (key === recordKey && bound === identity() && profile()) sessionStorage.removeItem(pendingKey);
    };
    if (ext) chrome.storage.local.set({[key]: record}, () => {
      if (chrome.runtime.lastError) notice = 'Unable to save history in this browser.';
      else committed();
    });
    else try { localStorage.setItem(key, JSON.stringify(record)); committed(); }
    catch { notice = 'Unable to save history in this browser.'; }
  }

  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = (x, d) => (isFinite(x) ? x.toFixed(d) : '–');
  const kindOf = (r) => P.kind(r.code, r.desc);
  const counts = (r) => { const k = kindOf(r); return k ? !!db.include[k] : true; };
  const subjects = (rows) => rows.map((r) => ({ name: r.code, nstp: kindOf(r) === 'nstp', units: r.units, grade: r.state === 'graded' ? r.grade : '', exclude: !counts(r) }));
  const LABEL = { pe: 'Count PE', pathfit: 'Count PATHFIT', nstp: 'Count NSTP' };
  const SHORT = { pe: 'PE', pathfit: 'PATHFIT', nstp: 'NSTP' };
  const STATE = { locked: '🔒 locked', pending: 'not posted', unknown: '?' };
  // Tips: public GCash QR Ph card (same image as in the public GitHub repos) and Ko-fi. The QR is only
  // loaded when the student opens the Support box.
  const QR_URL = 'https://raw.githubusercontent.com/NarckI/conv/main/.github/gcash-qr.png';
  const KOFI_URL = 'https://ko-fi.com/narck';
  let showSupport = false;
  const supportBtn = () => '<button class="b sup" data-a="support" aria-expanded="' + showSupport + '">☕ Support</button>';
  const supportBox = () => !showSupport ? '' :
    '<div class="support"><img class="qr" src="' + QR_URL + '" alt="GCash QR code" width="240">' +
    '<div class="st"><b>This add-on is free, made by a CTU student.</b> If it helped you, a small tip keeps it going.' +
    '<div class="s">GCash / Maya: scan the QR with your GCash, Maya or bank app (any amount). On your phone? <a class="qrlink" href="' + QR_URL + '" target="_blank" rel="noopener">Open the QR</a>, save it, then use Upload QR in GCash or Maya.</div>' +
    '<a class="kofi" href="' + KOFI_URL + '" target="_blank" rel="noopener">☕ Tip on Ko-fi</a>' +
    '<button class="b" data-a="support">Close</button></div></div>';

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
    .b.sup{background:#fff7ed;border-color:#fdba74;color:#9a3412;font-weight:600}.b.sup:hover{background:#ffedd5}
    .support{display:flex;gap:16px;align-items:center;flex-wrap:wrap;background:#fff7ed;border:1px solid #fed7aa;border-radius:12px;padding:12px 14px;margin:10px 0}
    .support .qr{width:240px;max-width:100%;height:auto;border-radius:10px;border:1px solid #e5e7eb;background:#fff}
    .support .st{flex:1;min-width:200px;font-size:13.5px}.support .st .s{margin:6px 0 2px}
    .kofi{display:inline-block;background:#ff5e5b;color:#fff;text-decoration:none;font-weight:600;border-radius:8px;padding:6px 12px;margin:8px 8px 0 0}.kofi:hover{background:#e94a47}
    .qrlink{font-weight:600;color:#c2410c}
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
    .prior{margin:10px 0;padding:10px;border:1px dashed #c9d0de;border-radius:10px}.pr{display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin:6px 0}
    .pr input{font:inherit;width:70px;padding:4px 6px;border:1px solid #c9d0de;border-radius:6px}
    .la{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin:8px 0}
    .cl{display:flex;gap:12px;align-items:center;flex-wrap:wrap;font-size:13px;flex-basis:100%}.cl label{display:flex;gap:5px;align-items:center;cursor:pointer}
    .cards{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin:12px 0 6px}.cards.one{grid-template-columns:1fr}
    .card{border:1px solid #e3e7ef;border-radius:12px;padding:12px 14px;background:#fafbfd}
    .card.cum{background:#eef5ff;border-color:#b9d0f3}
    .huge{font-size:36px;font-weight:800;letter-spacing:-.5px;line-height:1.15;color:#123a73}.huge.sem{color:#1d2433}
    .line{margin:4px 0 6px;font-size:13.5px}
    .need{font-size:13px;font-weight:600;color:#8a4b00;margin:6px 0}
    .prog{background:#fff6e0;border:1px solid #f1d58a;border-radius:8px;padding:6px 10px;margin:8px 0;font-size:13px}
    .b.pri{background:#1f5fbf;border-color:#1f5fbf;color:#fff;font-weight:700;font-size:14px;padding:8px 16px}.b.pri:hover{background:#174f9f}
    .card .cl{margin-top:10px}
    .ghost{color:#9fb3d1}
    .sems{margin:10px 0 12px}.sh{display:flex;gap:10px;align-items:baseline;flex-wrap:wrap;margin-bottom:6px}.k2{font-weight:800;font-size:15px}
    .tiles{display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:10px}
    @media (max-width:560px){.tiles{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.tile{padding:8px 10px}.tile.cur{padding:7px 9px}.tg{font-size:22px}.tn{font-size:11.5px}.chip{font-size:10.5px;padding:1px 6px}}
    .tn,.chip{white-space:nowrap}.tn{max-width:100%;overflow:hidden;text-overflow:ellipsis}
    .tile{min-width:0;display:flex;flex-direction:column;align-items:flex-start;gap:2px;font:inherit;text-align:left;cursor:pointer;background:#fff;color:#1d2433;
      border:1px solid #dfe4ee;border-radius:12px;padding:10px 12px;transition:border-color .1s,box-shadow .1s}
    .tile:hover{border-color:#1f5fbf;box-shadow:0 2px 8px rgba(31,95,191,.15)}
    .tile.cur{border:2px solid #1f5fbf;background:#f3f8ff;padding:9px 11px}.tile.off .tg{color:#9aa4b8}
    .tn{font-size:12.5px;font-weight:600;color:#4a5468}.here{font-size:10.5px;font-weight:800;color:#1f5fbf;text-transform:uppercase;letter-spacing:.3px}
    .tg{font-size:26px;font-weight:800;letter-spacing:-.4px;line-height:1.15}.tu{font-size:12px;color:#6b7386}
    .chip{font-size:11.5px;font-weight:600;border-radius:999px;padding:1px 8px;margin-top:4px}
    .okc{background:#e3f5e9;color:#17803d}.warnc{background:#fff3dc;color:#8a4b00}.gray{background:#eef0f4;color:#5b6478}
    .more{margin-top:6px}
    ul.miss{margin:6px 0 2px;padding-left:4px;list-style:none;font-size:13px}ul.miss li{margin:3px 0}
    ul.miss.top>li.term{margin:6px 0}ul.miss.top>li.term>ul.miss{padding-left:12px;margin-top:2px}
    .missbox{background:#fff;border:1px solid #f1d58a;border-left:4px solid #e0a100;border-radius:10px;padding:8px 12px;margin:8px 0}
    .missbox .k{color:#8a4b00;font-weight:700}
    .cta{display:flex;align-items:center;gap:16px;width:100%;min-height:84px;margin:10px 0 4px;padding:18px 24px;border:0;border-radius:16px;cursor:pointer;text-align:left;
      font:inherit;color:#fff;background:linear-gradient(135deg,#1f5fbf 0%,#1a8a86 100%);box-shadow:0 4px 14px rgba(31,95,191,.35);
      transition:transform .12s ease,box-shadow .12s ease;animation:glow 2.4s ease-in-out infinite}
    .cta:hover{transform:translateY(-1px);box-shadow:0 6px 18px rgba(31,95,191,.45)}.cta:active{transform:translateY(0)}
    .cta:focus-visible{outline:3px solid #f2c94c;outline-offset:2px}
    .cta .ic{font-size:36px}.cta .tx{display:flex;flex-direction:column;flex:1}.cta b{font-size:22px;font-weight:800;letter-spacing:-.2px}
    .cta small{font-size:14px;opacity:.92;margin-top:3px}.cta .ar{font-size:32px;font-weight:700}
    @media (max-width:560px){.cta{min-height:76px;padding:16px 18px;gap:12px}.cta .ic{font-size:30px}.cta b{font-size:19px}.cta small{font-size:13px}.cta .ar{font-size:26px}}
    @keyframes glow{0%,100%{box-shadow:0 4px 14px rgba(31,95,191,.35)}50%{box-shadow:0 4px 22px rgba(26,138,134,.6)}}
    @media (prefers-reduced-motion:reduce){.cta{animation:none;transition:none}}
    @media (max-width:640px){.cards{grid-template-columns:1fr}.huge{font-size:30px}}
    details{margin-top:6px}summary{cursor:pointer;font-size:13px;color:#33507a}
    .foot{font-size:11.5px;color:#6b7386;margin-top:10px}
    .foot a{color:#c2410c;font-weight:600}
    @media (max-width:560px){.big{font-size:24px}.p{padding:12px}}
  `;

  function honorsLine(res) {
    if (!isFinite(res.gwa)) return '';
    const h = G.honors(res, R, S);
    return h.award ? '<span class="ok">In the ' + h.award + ' range</span>'
      : h.byGwa ? '<span class="no">' + h.byGwa + ' range by GWA, but: ' + esc(h.why.join(' ')) + '</span>'
        : '<span class="no">Not in the Latin honors range yet</span>';
  }

  function gridMatches() {
    return [...document.querySelectorAll('#GridView1 [data-sysemcode]')]
      .every(a => a.dataset.sysemcode.trim() === currentTerm());
  }
  function render() {
    const grid = document.getElementById('GridView1');
    const acct = grid ? identity() : null;
    const scan = db.loadAll;
    if (scan && currentTerm() !== scan.expect) {
      return finishLoadAll('Stopped because the account or semester changed.');
    }
    if (acct !== bound) {
      bound = acct; recordKey = null;
      forgotten = null;
      db = {...fresh(), loadAll: scan};
      root.replaceChildren();
      loading = !!acct;
      if (acct) {
        const target = db;
        openHistory(acct, target).catch(() => {
          if (target !== db) return;
          loading = false;
          notice = 'Unable to open saved history.';
          render();
        });
        return;
      }
    }
    if (loading) return;
    if (scan && recordKey && scan.owner && scan.owner !== recordKey)
      return finishLoadAll('Stopped because the account changed.');
    if (scan && recordKey && !scan.owner) { scan.owner = recordKey; save(); }
    if (grid && (!gridMatches() || (grid === gridNode && gridTerm && gridTerm.id !== currentTerm()))) {
      if (scan && !watchdog) armWatchdog();
      if (scan) {
        root.innerHTML = '<style>' + CSS + '</style><div class="p prog">' + esc(scan.msg) +
          ' <button class="b" data-a="stop">Stop</button></div>';
      }
      return;
    }
    if (grid && !acct) notice = 'Account unavailable. Current grades only. History is disabled.';
    if (recordKey === pendingKey) notice = 'Grades saved in this tab until a semester provides your student ID.';
    else if (notice.startsWith('Grades saved in this tab')) notice = '';
    if (acct && notice.startsWith('Account unavailable')) notice = '';

    const data = P.read(document);
    // Move on to the next semester only once the one we asked for is on screen (after a full reload,
    // or once a partial postback has replaced the grid).
    if (waitGrid && ((grid && grid !== waitGrid) || (!grid && !currentTerm()))) waitGrid = null;
    // The table belongs to the semester that was selected when this table appeared. The portal changes
    // the dropdown a moment before it loads the new table, so the dropdown alone can't be trusted.
    if (grid !== gridNode) { gridNode = grid; gridTerm = data ? data.term : null; }
    if (db.loadAll && !isReady() && !watchdog) armWatchdog();
    if (!data) { renderStart(); if (isReady()) scheduleStep(); return; }
    const rows = data.rows, term = gridTerm || data.term;
    if (!waitGrid && rows.length && grid !== forgotten) {
      db.terms[term.id] = { name: term.name, rows, saved: new Date().toISOString().slice(0, 10) };
      // A blank selector hides account history. Return to the first verified term instead.
      if (scan && !scan.back && acct) scan.back = term.id;
      save();
    }
    place();
    if (isReady() && rows.length && recordKey && grid !== forgotten) scheduleStep();
    else if (scan && !watchdog) armWatchdog();
    if (db.hidden) {
      root.innerHTML = '<style>' + CSS + '</style><div class="p"><div class="top"><span class="t">GWA calculator</span><span class="tag">Unofficial · not made by CTU</span><button class="b" data-a="show">Show</button></div></div>';
      return;
    }
    const res = G.compute(subjects(rows), S);
    const dl = G.ctuDean(subjects(rows), R);
    const locked = rows.filter((r) => r.state === 'locked').length, pending = rows.filter((r) => r.state === 'pending').length;
    const other = rows.filter((r) => r.state === 'unknown').length;

    const ids = Object.keys(db.terms).sort((a, b) => (a.slice(1) + a[0]).localeCompare(b.slice(1) + b[0]));
    const allRows = [].concat(...ids.map((id) => db.terms[id].rows));
    const pr = priorOk() ? [{ name: 'Earlier semesters', units: Number(db.prior.units), grade: String(db.prior.gwa) }] : [];
    const cum = G.compute(subjects(allRows).concat(pr), S);
    const opts = semesterOptions();

    root.innerHTML = '<style>' + CSS + '</style><div class="p">' +
      '<div class="top"><span class="t">GWA · ' + esc(term.name) + '</span><span class="tag" title="This box is added by a student-made browser add-on. It is not part of the CTU grade portal.">Unofficial · not made by CTU</span>' +
      supportBtn() + '<button class="b" data-a="copy">Copy for gwa-calc</button><button class="b" data-a="hide">Hide</button></div>' +
      supportBox() +
      '<div class="cards"><div class="card"><div class="k">Semester GWA · this semester</div><div class="huge sem">' + fmt(res.gwa, 2) + '</div>' +
        '<div class="s">' + (isFinite(res.gwa) ? 'exact ' + fmt(res.gwa, 4) + ' · ' : '') + res.units + ' units counted</div>' +
        (isFinite(res.gwa) ? '<div class="line">Dean’s List estimate · GPA ' + fmt(dl.gwa, 3) + ' · ' +
          (dl.ok ? '<span class="ok">Meets grade and unit checks so far</span>' : '<span class="no">' + esc(dl.why.join(', ')) + '</span>') + '</div>' : '') +
      '</div>' + cumCard(cum, ids, opts, pr) + '</div>' +
      semTiles(ids, opts, term.id) +
      (locked || pending || other ? '<div class="warn"><b>Not counted yet (' + (locked + pending + other) + '):</b> this semester\'s GWA is partial.' + missList(rows) + '</div>' : '') +
      '<div class="sw">' + ['pe', 'pathfit', 'nstp'].filter((k) => rows.concat(allRows).some((r) => kindOf(r) === k)).map((k) => '<label><input type="checkbox" data-k="' + k + '"' + (db.include[k] ? ' checked' : '') + '> ' + LABEL[k] + '</label>').join('') +
        '<span class="s">Switches affect GWA and Latin honors estimates only.</span></div>' +
      '<table><thead><tr><th>Subject</th><th class="n">Units</th><th class="n">Grade</th><th>Count</th></tr></thead><tbody>' +
      rows.map((r) => '<tr class="' + (counts(r) && r.state === 'graded' ? '' : 'off') + '"><td>' + esc(r.code) + (r.note ? ' <span class="s">(' + esc(r.note) + ')</span>' : '') + '</td>' +
        '<td class="n">' + esc(r.units) + '</td><td class="n">' + esc(r.state === 'graded' ? r.grade : STATE[r.state]) + '</td>' +
        '<td>' + (kindOf(r) ? '<input type="checkbox" data-k="' + kindOf(r) + '"' + (counts(r) ? ' checked' : '') + ' title="' + LABEL[kindOf(r)] + '">' : '<span class="s">always</span>') + '</td></tr>').join('') +
      '</tbody></table>' +
      priorBox(opts) +
      '<div class="foot"><b>Unofficial: not made by, endorsed by or connected to Cebu Technological University.</b> This box is added by a browser add-on, not by the portal; your official grades are the ones in the portal and your registrar records. It reads only the grades shown on this page; nothing is sent anywhere. ' +
        '<a href="https://fliphtml5.com/lvtpu/flnw/CTU_Student_Handbook/" target="_blank" rel="noopener noreferrer">CTU Student Handbook 2024</a> · Honors checks use three decimals with ties favoring students. ' +
        'Dean’s List requires a regular load, at least 18 completed academic units and no serious offenses. Only NSTP and its components are omitted from that average. ' +
        'All course grades count toward the grade limit. ' +
        'Latin honors also require graduation, 75% residency credit, INC resolution within one academic year and no academic dishonesty finding. ' +
        'Dean’s List GPA ≤ 1.750. Grades must be 2.50 or better. ' +
        'Free, made by a student: if it helped, ☕ tip via <a href="' + QR_URL + '" target="_blank" rel="noopener">GCash / Maya QR</a> or <a href="' + KOFI_URL + '" target="_blank" rel="noopener">Ko-fi</a>.</div>' +
      '</div>';
  }

  // ---------- earlier semesters (typed in) ----------
  let priorErr = '', notice = '';
  function priorOk() {
    const g = Number(String(db.prior.gwa).replace(',', '.')), u = Number(db.prior.units);
    return db.prior.gwa !== '' && isFinite(g) && g >= S.best && g <= S.worst && u > 0;
  }

  // ---------- load all semesters ----------
  // Picks each semester in the portal's own dropdown, the same as the student doing it by hand, and lets
  // render() save it. State lives in storage because changing the dropdown may reload the whole page.
  // waitGrid: the table that was on screen when we changed the dropdown. Until it is replaced (partial
  // postback) or the page reloads (full postback), nothing is saved and no next step is taken, so a slow
  // portal can't make us save one semester's table under another semester's name.
  let waitGrid = null, stepTimer = null, watchdog = null, gridNode = null, gridTerm = null;
  function isReady() {
    const L = db.loadAll, grid = document.getElementById('GridView1');
    return !!L && !waitGrid && L.expect === currentTerm() && (L.expect === '' || !!grid);
  }
  function scheduleStep() { if (!stepTimer) stepTimer = setTimeout(() => { stepTimer = null; step(false); }, 800); }
  function semesterOptions() {
    const sel = document.getElementById('ddlSemester');
    return sel ? [...sel.options].filter((o) => o.value).map((o) => ({ id: o.value, name: P.clean(o.text) })) : [];
  }
  function currentTerm() {
    const sel = document.getElementById('ddlSemester');
    return sel && sel.selectedIndex >= 0 ? sel.options[sel.selectedIndex].value : '';
  }
  function startLoadAll() {
    const opts = semesterOptions(), cur = currentTerm();
    if (!opts.length || db.loadAll) return;
    forgotten = null;
    const queue = opts.map((o) => o.id).filter((id) => id !== cur);
    db.loadAll = { owner: recordKey, until: Date.now() + 20000, queue, back: cur, expect: cur, total: queue.length, done: 0, msg: 'Starting…' };
    notice = ''; save(); render();
  }
  function finishLoadAll(msg) {
    clearTimeout(stepTimer); stepTimer = null; db.loadAll = null; waitGrid = null; clearTimeout(watchdog); watchdog = null; notice = msg || ''; save(); render();
  }
  function pick(id) {
    const sel = document.getElementById('ddlSemester');
    if (!sel || ![...sel.options].some((o) => o.value === id)) return false;
    db.loadAll.until = Date.now() + 20000;
    save();
    waitGrid = document.getElementById('GridView1') || 'none';
    sel.value = id;
    sel.dispatchEvent(new Event('change', { bubbles: true }));   // runs the portal's own onchange (its postback)
    if (db.loadAll) { armWatchdog(); render(); }
    return true;
  }
  // If a semester doesn't show a grades table within 20 s, skip it and go on.
  function armWatchdog() {
    clearTimeout(watchdog);
    watchdog = setTimeout(() => {
      watchdog = null; const L = db.loadAll; if (!L) return;
      L.skipped = (L.skipped || 0) + 1; save(); step(true);
    }, Math.max(0, db.loadAll.until - Date.now()));
  }
  function step(force) {
    const L = db.loadAll;
    if (!L || (!force && !isReady())) return;
    clearTimeout(stepTimer); stepTimer = null; clearTimeout(watchdog); watchdog = null;
    if (!force && currentTerm() && !recordKey) return finishLoadAll('Stopped. Could not verify the student account.');
    if (L.queue.length) {
      const id = L.queue.shift(), name = (semesterOptions().find((o) => o.id === id) || {}).name || id;
      L.done++; L.expect = id; L.msg = 'Loading ' + L.done + ' of ' + L.total + ': ' + name + '…';
      if (!pick(id)) { L.skipped = (L.skipped || 0) + 1; step(true); }
    } else if (!L.restoring && L.back && currentTerm() !== L.back) {
      L.msg = 'Done. Going back to where you were…'; const back = L.back; L.restoring = true; L.expect = back;
      if (!pick(back)) finishLoadAll('All semesters loaded.');
    } else finishLoadAll(L.skipped ? 'Done, but ' + L.skipped + ' semester(s) didn\'t load. Pick them in the dropdown by hand.' : 'All semesters loaded.');
  }

  // Subjects with no grade yet, and why: locked until the instructor is evaluated, or not posted yet.
  function missList(rows) {
    const items = rows.filter((r) => r.state !== 'graded').map((r) =>
      r.state === 'locked' ? '<li>🔒 <b>' + esc(r.code) + '</b> · evaluate ' + (r.instructor ? '<b>' + esc(r.instructor) + '</b>' : 'your instructor') + ' to see this grade</li>'
        : r.state === 'pending' ? '<li>⏳ <b>' + esc(r.code) + '</b> · ' + (r.evaluated === false ? 'not posted yet, and ' + (r.instructor ? esc(r.instructor) : 'the instructor') + ' is not evaluated yet' : 'grade not posted yet') + '</li>'
          : '<li>❔ <b>' + esc(r.code) + '</b> · ' + esc(r.note || 'grade could not be read') + '</li>');
    return items.length ? '<ul class="miss">' + items.join('') + '</ul>' : '';
  }
  // The same across every loaded semester, for the cumulative card.
  function missAll(ids) {
    let n = 0;
    const parts = ids.map((id) => {
      const t = db.terms[id], left = t.rows.filter((r) => r.state !== 'graded');
      if (!left.length) return '';
      n += left.length;
      if (!t.rows.some((r) => r.state === 'graded') && left.every((r) => r.state === 'pending'))
        return '<li class="term"><b>' + esc(t.name) + '</b>: no grades posted yet (' + left.length + ' subject' + (left.length > 1 ? 's' : '') + ')</li>';
      return '<li class="term"><b>' + esc(t.name) + '</b>' + missList(t.rows) + '</li>';
    }).filter(Boolean);
    return n ? '<div class="missbox"><div class="k">Not counted yet · ' + n + ' subject' + (n > 1 ? 's' : '') + ' without a grade</div><ul class="miss top">' + parts.join('') + '</ul></div>' : '';
  }

  const termKey = (id) => id.slice(1) + id[0];   // "12024" -> "20241": year, then semester
  const shortName = (name) => name.replace(/(\d)(st|nd|rd|th) Semester SY (\d{4})-\d\d(\d\d)/i, '$1$2 Sem · $3-$4').replace(/Summer SY (\d{4})-\d\d(\d\d)/i, 'Summer · $1-$2');

  // GWA per semester: one tile per semester in the dropdown (and any saved one no longer listed).
  function semTiles(ids, opts, current) {
    const all = [...new Set(opts.map((o) => o.id).concat(ids))].sort((a, b) => termKey(a).localeCompare(termKey(b)));
    if (!all.length) return '';
    const tiles = all.map((id) => {
      const t = db.terms[id], name = t ? t.name : (opts.find((o) => o.id === id) || {}).name || id;
      let big, sub, chip, cls = '';
      if (!t) { big = '<span class="ghost">–</span>'; sub = 'not loaded'; chip = '<span class="chip gray">Not loaded</span>'; cls = ' off'; }
      else {
        const r = G.compute(subjects(t.rows), S), graded = t.rows.filter((x) => x.state === 'graded').length, left = t.rows.length - graded;
        big = isFinite(r.gwa) ? fmt(r.gwa, 2) : '<span class="ghost">–</span>';
        sub = r.units + ' units';
        chip = !graded ? '<span class="chip gray">⏳ No grades yet</span>' : left ? '<span class="chip warnc" title="Partial: some subjects have no grade yet">⚠ ' + left + ' missing</span>' : '<span class="chip okc">✓ Complete</span>';
        if (!graded) cls = ' off';
      }
      return '<button class="tile' + cls + (id === current ? ' cur' : '') + '" data-a="go" data-id="' + esc(id) + '" title="Open ' + esc(name) + '">' +
        (id === current ? '<span class="here">● Viewing now</span>' : '') + '<span class="tn">' + esc(shortName(name)) + '</span><span class="tg">' + big + '</span><span class="tu">' + sub + '</span>' + chip + '</button>';
    }).join('');
    return '<div class="sems"><div class="sh"><span class="k2">GWA per semester</span><span class="s">Click a semester to open it</span></div><div class="tiles">' + tiles + '</div></div>';
  }

  function priorBox(opts) {
    return '<details class="more"><summary>Add earlier semesters · forget saved data</summary>' +
        '<div class="prior"><div class="k">Earlier semesters not in the dropdown (optional)</div>' +
          '<div class="pr"><label>GWA <input id="pg" inputmode="decimal" placeholder="1.50" value="' + esc(db.prior.gwa) + '"></label>' +
          '<label>Units <input id="pu" inputmode="decimal" placeholder="45" value="' + esc(db.prior.units) + '"></label>' +
          '<button class="b" data-a="prior">Save</button>' + (db.prior.gwa !== '' || db.prior.units !== '' ? '<button class="b" data-a="clearprior">Clear</button>' : '') + '</div>' +
          '<div class="s">For semesters the portal doesn\'t list (e.g. before ' + esc(opts.length ? opts[0].name : 'the portal') + ' or from another school, if your program counts them). Use the GWA and total units from your records. Don\'t add semesters that are already loaded above.' +
          (priorErr ? ' <b>' + esc(priorErr) + '</b>' : '') + '</div></div>' +
        '<button class="b" data-a="forget">Forget saved semesters and prior totals</button></details>';
  }

  // The cumulative GWA card: big number, how many semesters it covers, and the Load all button.
  function cumCard(cum, ids, opts, pr) {
    const missing = opts.length - ids.length, L = db.loadAll;
    return '<div class="card cum"><div class="k">Cumulative GWA · all semesters</div>' +
      '<div class="huge">' + (isFinite(cum.gwa) ? fmt(cum.gwa, 2) : '<span class="ghost">?.??</span>') + '</div>' +
      '<div class="s">' + (isFinite(cum.gwa) ? 'exact ' + fmt(cum.gwa, 4) + ' · ' + cum.units + ' units · ' : '') +
        ids.length + ' of ' + opts.length + ' semesters loaded' + (pr.length ? ' + earlier' : '') + '</div>' +
      (isFinite(cum.gwa) ? '<div class="line">' + honorsLine(cum) + '</div>' : '') +
      missAll(ids.filter((id) => db.terms[id])) +
      (L ? '<div class="prog">' + esc(L.msg || 'Loading semesters…') + ' <button class="b" data-a="stop">Stop</button></div>'
        : (notice ? '<div class="prog">' + esc(notice) + '</div>' : '') +
          (missing > 0 ? (ids.length ? '<div class="need">Not complete: ' + missing + ' semester' + (missing > 1 ? 's' : '') + ' not loaded yet.</div>' : '') +
            '<button class="cta" data-a="loadall"><span class="ic">📊</span><span class="tx"><b>' + (ids.length ? 'Complete my cumulative GWA' : 'Get my cumulative GWA') + '</b>' +
            '<small>Loads all ' + opts.length + ' semesters for you · about ' + Math.max(10, Math.round(opts.length * 4 / 5) * 5) + ' seconds</small></span><span class="ar">→</span></button>'
            : opts.length ? '<button class="b" data-a="loadall" title="Opens each semester again to pick up newly posted or unlocked grades">↻ Refresh all semesters</button> <span class="s">when new grades are posted</span>' : '')) +
      '<div class="cl">Count in all semesters: ' + ['pe', 'pathfit', 'nstp'].map((k) => '<label><input type="checkbox" data-k="' + k + '"' + (db.include[k] ? ' checked' : '') + '> ' + SHORT[k] + '</label>').join('') + '</div>' +
      '</div>';
  }

  // No semester picked yet (no grades table): a small box under the semester picker with the
  // cumulative GWA so far, the counting ticks and Load all semesters.
  function renderStart() {
    const sel = document.getElementById('ddlSemester');
    const card = sel && (document.querySelector('.content-card') || null);
    if (!sel) { host.remove(); return; }
    if (card) { if (host.nextElementSibling !== card) card.parentNode.insertBefore(host, card); }
    else if (host.previousElementSibling !== sel) sel.insertAdjacentElement('afterend', host);
    const opts = semesterOptions();
    const ids = Object.keys(db.terms).sort((a, b) => (a.slice(1) + a[0]).localeCompare(b.slice(1) + b[0]));
    const pr = priorOk() ? [{ name: 'Earlier semesters', units: Number(db.prior.units), grade: String(db.prior.gwa) }] : [];
    const cum = G.compute(subjects([].concat(...ids.map((id) => db.terms[id].rows))).concat(pr), S);
    root.innerHTML = '<style>' + CSS + '</style><div class="p">' +
      '<div class="top"><span class="t">GWA calculator</span><span class="tag" title="This box is added by a student-made browser add-on. It is not part of the CTU grade portal.">Unofficial · not made by CTU</span>' + supportBtn() + '</div>' +
      supportBox() +
      '<div class="cards one">' + cumCard(cum, ids, opts, pr) + '</div>' +
      semTiles(ids, opts, '') + priorBox(opts) +
      '<div class="s">Select a semester to view your saved history and grades.</div>' +
      '<div class="foot"><b>Unofficial: not made by, endorsed by or connected to Cebu Technological University.</b> Reads only the grades shown on the portal; nothing is sent anywhere.</div></div>';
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
    if (act === 'support') { showSupport = !showSupport; render(); return; }
    if (act === 'copy') { const d = P.read(document); if (d) copy(P.pasteLines(d.rows.filter(counts))); return; }
    if (act === 'hide') db.hidden = true;
    if (act === 'show') db.hidden = false;
    if (act === 'forget') {
      if (db.loadAll) finishLoadAll('Stopped.');
      forgotten = document.getElementById('GridView1');
      db.terms = {}; db.prior = fresh().prior; notice = 'History cleared.';
    }
    if (act === 'loadall') return startLoadAll();
    if (act === 'go') {
      const sel = document.getElementById('ddlSemester'), id = a.dataset.id;
      if (db.loadAll || !sel || sel.value === id || ![...sel.options].some((o) => o.value === id)) return;
      sel.value = id; sel.dispatchEvent(new Event('change', { bubbles: true }));   // same as picking it in the dropdown
      return;
    }
    if (act === 'stop') return finishLoadAll('Stopped. Semesters loaded so far are kept.');
    if (act === 'prior' || act === 'clearprior') {
      const g = act === 'prior' ? root.getElementById('pg').value.trim() : '', u = act === 'prior' ? root.getElementById('pu').value.trim() : '';
      db.prior = { gwa: g, units: u }; priorErr = '';
      if ((g || u) && !priorOk()) priorErr = 'Enter a GWA from ' + S.best + ' to ' + S.worst + ' and the number of units.';
    }
    save(); render();
  });
  // QR image blocked or offline: show a plain link instead.
  root.addEventListener('error', (e) => {
    const img = e.target;
    if (!img.classList || !img.classList.contains('qr')) return;
    const a = document.createElement('a');
    a.className = 'qrlink'; a.href = QR_URL; a.target = '_blank'; a.rel = 'noopener'; a.textContent = 'Open the GCash / Maya QR code';
    img.replaceWith(a);
  }, true);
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
    // Throttle, not debounce: a page that keeps changing must not keep pushing the redraw back.
    if (!timer) timer = setTimeout(() => { timer = null; render(); }, 150);
  }).observe(document.body, { childList: true, subtree: true });

  window.__ctuGwaPanel = { render };
  document.addEventListener('change', e => {
    if (e.target.id === 'ddlSemester' && e.isTrusted && db.loadAll)
      finishLoadAll('Stopped because you changed semesters.');
  }, true);
  render();
})();

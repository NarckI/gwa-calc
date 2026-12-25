/* After the extension updates, shows a small card on the grades page until the student closes it.
   Extension only (not in the bookmarklet or userscript). Compares version numbers saved on this
   device; it never checks for updates online. Runs before content.js so that a fresh install,
   which has nothing saved yet, isn't mistaken for an update. */
(function () {
  'use strict';
  if (window !== top || !document.getElementById('ddlSemester')) return;
  const KEY = 'gwa-calc-seen-version', store = chrome.storage.local;
  const version = chrome.runtime.getManifest().version, news = window.CTUNews;
  const seen = () => store.set({ [KEY]: version });

  store.get(null, (all) => {
    if (chrome.runtime.lastError || !all || all[KEY] === version) return;
    // Versions before this card never saved a number, but they did save grades.
    if (!all[KEY] && !Object.keys(all).some((k) => k.startsWith('gwa-calc-portal-'))) return seen();
    show();
  });

  function show() {
    const host = document.createElement('div');
    host.id = 'ctu-gwa-update';
    const root = host.attachShadow({ mode: 'open' });
    root.innerHTML = `<style>
      :host{all:initial}
      .c{position:fixed;right:16px;bottom:16px;z-index:2147483000;box-sizing:border-box;width:340px;max-width:calc(100vw - 32px);max-height:calc(100vh - 32px);overflow:auto;padding:14px 16px;
        font:14px/1.45 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#1d2433;background:#fff;border:1px solid #d6dbe6;border-radius:14px;box-shadow:0 8px 28px rgba(20,30,60,.28)}
      .t{font-weight:700;font-size:15px}.s{font-size:12px;color:#5b6478}
      ul{margin:8px 0 12px;padding-left:18px;font-size:13px}li{margin:4px 0}
      .r{display:flex;gap:8px;flex-wrap:wrap}
      .b{font:inherit;font-size:13px;font-weight:600;border:1px solid #c9d0de;background:#f6f8fc;color:#1d2433;border-radius:8px;padding:7px 12px;cursor:pointer;text-decoration:none}
      .b:hover{background:#eaeef6}.b.pri{background:#1f5fbf;border-color:#1f5fbf;color:#fff}.b.pri:hover{background:#174f9f}
      .b:focus-visible{outline:3px solid #f2c94c;outline-offset:2px}
    </style>
    <div class="c" role="region" aria-label="GWA calculator update">
      <div class="t">GWA calculator updated to <span id="v"></span></div>
      <div class="s">Unofficial · not made by CTU</div>
      <ul></ul>
      <div class="r"><a class="b pri" target="_blank" rel="noopener noreferrer">View the source code</a><button class="b" type="button">Close</button></div>
    </div>`;
    root.getElementById('v').textContent = version;
    root.querySelector('ul').append(...news.items.map((text) => {
      const li = document.createElement('li');
      li.textContent = text;
      return li;
    }));
    const link = root.querySelector('a');
    link.href = news.repo;
    // The portal reloads the page on every semester change, so the card stays until it is used or closed.
    // Removed a moment later so that the click still opens the link.
    const done = () => { seen(); setTimeout(() => host.remove(), 0); };
    link.addEventListener('click', done);
    root.querySelector('button').addEventListener('click', done);
    document.body.append(host);
  }
})();

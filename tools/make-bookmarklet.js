// Writes portal.html from tools/portal.template.html with the bookmarklet and the Tampermonkey userscript
// built from the extension files, and dist/ctu-gwa.user.js.
// Run: node tools/make-bookmarklet.js (tools/build-extension.sh runs it too). Needs `npm install` (terser).
//
// Mobile limits this works around:
// - The bookmarklet must be ONE line with no comments: phones truncate long pasted URLs at line breaks and a
//   `//` comment would swallow the rest of a one-line script. Terser minifies, and only the characters that
//   need it are %-encoded (encodeURIComponent would almost triple the size). That is still ~32 KB, mostly
//   HTML/CSS text in strings, so the main bookmarklet is a small loader: the minified code deflated and
//   base64'd, unpacked with DecompressionStream and run with indirect eval (~15 KB). The portal's CSP is only
//   frame-ancestors (checked 2026-12-15), so eval is allowed. The plain one-line version stays as a fallback.
// - Firefox for Android refuses bookmark URLs over a few KB, so the same code also ships as a userscript.
//   The userscript is the readable source (lines under ~350 columns), ASCII-only (\u escapes for emoji and
//   symbols), so pasting it on a phone doesn't corrupt characters or cut a giant line.
const fs = require('fs'), path = require('path');
const { minify } = require('terser');
const zlib = require('zlib');
const dir = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(dir, f), 'utf8');

// The panel's CSS is a template literal: squeeze its whitespace before terser sees it.
const minCss = (css) => css.replace(/\s+/g, ' ').replace(/\s*([{};])\s*/g, '$1').replace(/;}/g, '}').trim();
const files = ['gwa.js', 'extension/portal-read.js', 'extension/content.js'];
const bmBody = files.map((f) => f.endsWith('content.js') ? read(f).replace(/const CSS = `([^`]*)`;/, (m, css) => 'const CSS = ' + JSON.stringify(minCss(css)) + ';') : read(f)).join('\n;\n');
// \uXXXX for every non-ASCII UTF-16 unit: valid in strings, template literals, regexes and comments alike.
const asciiOnly = (s) => s.replace(/[^\x00-\x7e]/g, (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
const usBody = files.map((f) => '// ---- ' + f + ' ----\n' + asciiOnly(read(f))).join('\n;\n');

// The real portal opens with "-- Select Semester --" and no #GridView1; the panel then shows its start box
// and its MutationObserver waits for the grid. So only refuse to run when this isn't the grades page at all.
const BM_GUARD = 'if(!document.getElementById("GridView1")&&!document.getElementById("ddlSemester")){' +
  'alert("Open your grades page on the CTU grade portal first, then tap this bookmark.");return;}' +
  'window.__ctuGwaBookmarklet=1;';
// Base64 uses only A-Z a-z 0-9 + / =, none of which a javascript: URL decodes or a bookmark editor mangles.
const loader = (b64) => '(function(){' + BM_GUARD +
  'if(!window.DecompressionStream){alert("This browser is too old for the short CTU GWA bookmark. Use the long version from the GWA page.");return;}' +
  'var b=atob("' + b64 + '"),u=new Uint8Array(b.length),i=0;for(;i<b.length;i++)u[i]=b.charCodeAt(i);' +
  'new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream("deflate"))).text()' +
  '.then(function(s){(0,eval)(s)}).catch(function(e){alert("CTU GWA could not start: "+e.message)})})()';

// Only what a javascript: URL can't hold raw: % (escapes), # (fragment), whitespace and anything non-ASCII
// (terser's ascii_only leaves none). Quotes and <> are fine: the browser decodes the URL before running it,
// and portal.html HTML-escapes them in the href and textarea.
const bmEncode = (code) => code.replace(/[^\x21-\x7e]|[%#]/g, encodeURIComponent);

const USER_HEADER = `// ==UserScript==
// @name         Unofficial GWA Calculator for CTU Students
// @namespace    gwa-calc
// @version      ${JSON.parse(read('extension/manifest.json')).version}
// @description  Unofficial, not made by CTU. Semester and cumulative GWA, Dean's list and Latin honors check on the CTU grade portal. Works offline; sends nothing anywhere.
// @match        https://gradeportal.ctu.edu.ph/*
// @grant        none
// @run-at       document-idle
// ==/UserScript==
// Same code as the browser extension (no @require, nothing loaded from the internet). The panel waits for the grades table (#GridView1) itself,
// so it also works when you pick a semester after the page loads.
`;

(async () => {
  const opts = { compress: { passes: 2 }, mangle: true, format: { ascii_only: true, comments: false } };
  const plain = 'javascript:' + bmEncode((await minify('(function(){' + BM_GUARD + bmBody + '\n}).call(window)', opts)).code);
  const packed = (await minify('(function(){' + bmBody + '\n}).call(window)', opts)).code;
  const url = 'javascript:' + bmEncode(loader(zlib.deflateSync(packed, { level: 9 }).toString('base64')));
  if (/\s/.test(url + plain)) throw new Error('bookmarklet has whitespace');
  if (url.length > 20 * 1024) throw new Error('short bookmarklet is over 20 KB: ' + url.length);
  const user = USER_HEADER + '(function () {\n' + usBody + '\n}).call(window);\n';
  if (/[^\x00-\x7e]/.test(user)) throw new Error('userscript has non-ASCII characters');
  const long = user.split('\n').filter((l) => l.length > 400); if (long.length) console.error(long.map((l) => l.length + ': ' + l.slice(0, 150)).join('\n'));
  if (long.length) throw new Error('userscript has a line over 400 characters');

  const esc = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  const kb = (s) => Math.ceil(Buffer.byteLength(s) / 1024);
  const html = read('tools/portal.template.html')
    .replace(/\{\{BOOKMARKLET\}\}/g, () => esc(url)).replace(/\{\{BOOKMARKLET_PLAIN\}\}/g, () => esc(plain)).replace(/\{\{USERSCRIPT\}\}/g, () => esc(user))
    .replace(/\{\{KB\}\}/g, kb(url)).replace(/\{\{PLAIN_KB\}\}/g, kb(plain)).replace(/\{\{US_KB\}\}/g, kb(user));
  fs.writeFileSync(path.join(dir, 'portal.html'), html);
  fs.mkdirSync(path.join(dir, 'dist'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'dist/ctu-gwa.user.js'), user);
  console.log('portal.html: bookmarklet ' + kb(url) + ' KB (long fallback ' + kb(plain) + ' KB), userscript ' + kb(user) + ' KB (also dist/ctu-gwa.user.js)');
})().catch((e) => { console.error(e); process.exit(1); });

// Writes portal.html from tools/portal.template.html with the bookmarklet built from the extension files.
// Run: node tools/make-bookmarklet.js (tools/build-extension.sh runs it too).
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(dir, f), 'utf8');
const body = ['gwa.js', 'extension/portal-read.js', 'extension/content.js'].map(read).join('\n;\n');
const code = '(function(){if(!document.getElementById("GridView1")){alert("Open your grades page on the CTU grade portal first, then tap this bookmark.");return;}' +
  'window.__ctuGwaBookmarklet=1;\n' + body + '\n})()';
const url = 'javascript:' + encodeURIComponent(code);
const esc = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const html = read('tools/portal.template.html').replace(/\{\{BOOKMARKLET\}\}/g, esc(url)).replace('{{KB}}', Math.ceil(url.length / 1024));
fs.writeFileSync(path.join(dir, 'portal.html'), html);
console.log('portal.html: bookmarklet ' + Math.ceil(url.length / 1024) + ' KB');

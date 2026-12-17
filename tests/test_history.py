"""Offline Chromium regression checks. Run from the repo root after npm run build."""
import html
import re
import tempfile
import urllib.parse
import zipfile
from pathlib import Path

from playwright.sync_api import sync_playwright

URL = 'https://gradeportal.ctu.edu.ph/viewgrade'
PAGE = """<div class="content-card">
<div class="student-profile-card"><span class="student-name">Demo Name</span>
<span class="student-course">Test Course</span></div>
<select id="ddlSemester"><option value="">Choose</option>
<option value="12024">First</option><option value="22024">Second</option></select>
<div id="rows"></div></div>
<script>
const picker = document.querySelector('select');
function show(id) {
  const t = picker.value;
  rows.innerHTML = t ? `<table id="GridView1">
    <tr><th>Instructor</th><th>MisCode</th><th>Subject</th><th>Description</th>
    <th>Unit</th><th>Final</th><th>Completion</th><th>OFA</th></tr>
    <tr><td>Teacher</td><td>M</td><td>TEST</td><td>Example</td><td>3</td>
    <td>${t==='12024'?'1.50':'2.00'}</td><td></td>
    <td>${t==='12024' ? 'Completed' : `<a data-idno="${id}" data-sysemcode="${t}"></a>`}</td></tr></table>` : '';
}
picker.onchange = () => setTimeout(() => show('student-alpha'), 250);
</script>"""


def check(page, name, source=None):
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.set_default_timeout(12000)
    page.route('**/*', lambda r: r.fulfill(content_type='text/html', body=PAGE)
               if r.request.url == URL else r.abort())
    page.goto(URL)
    if source:
        page.evaluate(source)
    button = page.locator('[data-a=loadall]').first
    button.click()
    page.wait_for_function("!sessionStorage['gwa-calc-portal-v2:scan']")
    assert page.input_value('#ddlSemester') == '12024'
    panel = page.locator('#ctu-gwa-panel')
    panel.get_by_text('2 of 2 semesters loaded', exact=False).first.wait_for()
    assert panel.locator('.cum .huge').inner_text() == '1.75', panel.locator('.cum').inner_text()
    assert 'Demo Name' not in page.evaluate('JSON.stringify(sessionStorage)')
    assert 'student-alpha' not in page.evaluate('JSON.stringify(sessionStorage)')
    page.reload()
    if source:
        page.evaluate(source)
    page.select_option('#ddlSemester', '12024')
    panel.get_by_text('2 of 2 semesters loaded', exact=False).first.wait_for()
    assert panel.locator('.cum .huge').inner_text() == '1.75'
    page.evaluate("picker.value='22024'; GridView1.rows[1].cells[5].innerText='4.00'")
    page.wait_for_timeout(450)
    page.evaluate("show('student-beta')")
    panel.get_by_text('1 of 2 semesters loaded', exact=False).first.wait_for()
    page.evaluate("show('student-alpha')")
    panel.get_by_text('2 of 2 semesters loaded', exact=False).first.wait_for()
    assert panel.locator('.cum .huge').inner_text() == '1.75', panel.locator('.cum').inner_text()
    page.locator('summary').first.click()
    page.locator('[data-a=forget]').click()
    panel.get_by_text('0 of 2 semesters loaded', exact=False).first.wait_for()
    if source:
        assert 'student-alpha' not in page.evaluate('JSON.stringify(localStorage)')
    page.evaluate("document.querySelector('.student-name').textContent='New Name';picker.value='12024';show('new')")
    panel.get_by_text('1 of 2 semesters loaded', exact=False).first.wait_for()
    assert panel.locator('.cum .huge').inner_text() == '1.50'
    assert not errors, errors
    print('PASS', name)
    page.close()


with sync_playwright() as pw, tempfile.TemporaryDirectory() as tmp:
    path = Path(tmp) / 'extension'
    with zipfile.ZipFile('dist/ctu-gwa-extension.zip') as z:
        z.extractall(path)
    with pw.chromium.launch_persistent_context(
        str(Path(tmp) / 'profile'), channel='chromium', headless=True,
        args=[f'--disable-extensions-except={path}', f'--load-extension={path}']
    ) as context:
        check(context.new_page(), 'installed ZIP')
    browser = pw.chromium.launch()
    check(browser.new_page(), 'userscript', Path('dist/ctu-gwa.user.js').read_text())
    for name, code in re.findall(r'id="(bmCode|bmPlain)" readonly>([^<]+)', Path('portal.html').read_text()):
        check(browser.new_page(), name, urllib.parse.unquote(html.unescape(code)[11:]))
    browser.close()

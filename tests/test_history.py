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


def check_profile(context, source=None):
    # Only the browser profile persists between visits. No tab storage is reused.
    def visit(term, expected, student=None):
        page = context.new_page()
        body = PAGE.replace('student-alpha', student or 'student-alpha')
        if not student:
            body = body.replace('data-idno="${id}"', '')
        page.route('**/*', lambda r: r.fulfill(content_type='text/html', body=body)
                   if r.request.url == URL else r.abort())
        page.goto(URL)
        if source:
            page.evaluate(source)
        page.select_option('select', term)
        panel = page.locator('#ctu-gwa-panel')
        panel.get_by_text(f'{expected} of 2 semesters loaded', exact=False).first.wait_for(timeout=5000)
        if expected == 2:
            assert panel.locator('.cum .huge').inner_text() == '1.75'
        if source:
            data = page.evaluate('JSON.stringify(localStorage)')
            assert 'Demo Name' not in data and 'student-alpha' not in data
        return page

    visit('12024', 1).close()
    visit('22024', 2).close()
    visit('12024', 2).close()
    visit('22024', 2, 'student-alpha').close()
    open_tab = visit('12024', 2)
    visit('22024', 1, 'student-beta').close()
    open_tab.get_by_text('Multiple students match', exact=False).first.wait_for(timeout=3000)
    open_tab.close()
    page = visit('12024', 1)
    page.get_by_text('Multiple students match', exact=False).first.wait_for(timeout=3000)
    page.close()
    visit('22024', 2, 'student-alpha').close()
    print('PASS fresh tabs, profile migration and conflicting IDs')


with sync_playwright() as pw, tempfile.TemporaryDirectory() as tmp:
    path = Path(tmp) / 'extension'
    with zipfile.ZipFile('dist/ctu-gwa-extension.zip') as z:
        z.extractall(path)
    with pw.chromium.launch_persistent_context(
        str(Path(tmp) / 'profile'), channel='chromium', headless=True,
        args=[f'--disable-extensions-except={path}', f'--load-extension={path}']
    ) as context:
        check_profile(context)
    with pw.chromium.launch_persistent_context(
        str(Path(tmp) / 'existing'), channel='chromium', headless=True,
        args=[f'--disable-extensions-except={path}', f'--load-extension={path}']
    ) as context:
        check(context.new_page(), 'installed ZIP')
    browser = pw.chromium.launch()
    check(browser.new_page(), 'userscript', Path('dist/ctu-gwa.user.js').read_text())
    for name, code in re.findall(r'id="(bmCode|bmPlain)" readonly>([^<]+)', Path('portal.html').read_text()):
        check(browser.new_page(), name, urllib.parse.unquote(html.unescape(code)[11:]))
    check_profile(browser.new_context(), Path('dist/ctu-gwa.user.js').read_text())
    browser.close()

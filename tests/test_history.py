"""Offline Chromium regression checks. Run from the repo root after npm run build."""
import html
import json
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


def opened(panel, term):
    # Saved totals already show on the blank page, so wait for the semester itself.
    panel.get_by_text('GWA · ' + {'12024': 'First', '22024': 'Second'}[term], exact=True).wait_for()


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
    opened(panel, '12024')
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


def check_return(context, source=None):
    """A returning student sees saved totals before picking a semester or clicking anything."""
    def visit(name='Demo Name', student='student-alpha'):
        page = context.new_page()
        page.set_default_timeout(12000)
        body = PAGE.replace('Demo Name', name).replace('student-alpha', student)
        page.route('**/*', lambda r: r.fulfill(content_type='text/html', body=body)
                   if r.request.url == URL else r.abort())
        page.goto(URL)
        if source:
            page.evaluate(source)
        return page, page.locator('#ctu-gwa-panel')

    def shows(panel, count, gwa):
        panel.get_by_text(f'{count} of 2 semesters loaded', exact=False).first.wait_for(timeout=5000)
        assert panel.locator('.cum .huge').inner_text() == gwa, panel.locator('.cum').inner_text()

    page, panel = visit()
    shows(panel, 0, '?.??')
    panel.locator('.cta').click()
    page.wait_for_function("!sessionStorage['gwa-calc-portal-v2:scan']")
    shows(panel, 2, '1.75')
    page.close()

    # New tab, no semester picked: totals are back and the big load button is gone.
    page, panel = visit()
    shows(panel, 2, '1.75')
    assert page.input_value('#ddlSemester') == ''
    assert panel.locator('.cta').count() == 0
    panel.get_by_text('Showing your saved grades', exact=False).wait_for()
    # Refreshing from the blank page still works.
    panel.locator('[data-a=loadall]').click()
    page.wait_for_function("!sessionStorage['gwa-calc-portal-v2:scan']")
    panel.get_by_text('All semesters loaded.', exact=False).first.wait_for()
    shows(panel, 2, '1.75')
    page.close()

    # Another student on the same browser sees nothing of the first one.
    page, panel = visit('Other Name', 'student-beta')
    shows(panel, 0, '?.??')
    page.close()

    # Same name and course but a different ID: totals are no longer shown before the ID is known.
    page, panel = visit(student='student-beta')
    page.select_option('select', '22024')
    opened(panel, '22024')
    shows(panel, 1, '2.00')
    page.close()
    page, panel = visit()
    panel.get_by_text('Multiple students match', exact=False).first.wait_for()
    shows(panel, 0, '?.??')
    # Loading all from here is still allowed: it stops only where no ID can be read.
    panel.locator('.cta').click()
    page.wait_for_function("picker.value !== ''")
    page.close()
    page, panel = visit()
    page.select_option('select', '22024')
    opened(panel, '22024')
    shows(panel, 2, '1.75')

    # Forgetting from the blank page clears the saved record too.
    page.close()
    page, panel = visit('Third Name', 'student-gamma')
    page.select_option('select', '22024')
    opened(panel, '22024')
    shows(panel, 1, '2.00')
    page.close()
    page, panel = visit('Third Name', 'student-gamma')
    shows(panel, 1, '2.00')
    panel.locator('summary').first.click()
    panel.locator('[data-a=forget]').click()
    shows(panel, 0, '?.??')
    page.close()
    page, panel = visit('Third Name', 'student-gamma')
    shows(panel, 0, '?.??')
    page.close()
    print('PASS saved totals on the blank start page')


def check_update(playwright, folder, tmp):
    """The popup always links to the source. The update card shows only after an update, until closed."""
    repo = 'https://github.com/NarckI/gwa-calc'
    manifest = folder / 'manifest.json'
    current = json.loads(manifest.read_text())

    def session(version, visit):
        manifest.write_text(json.dumps({**current, 'version': version}))
        with playwright.chromium.launch_persistent_context(
            str(Path(tmp) / 'updating'), channel='chromium', headless=True,
            args=[f'--disable-extensions-except={folder}', f'--load-extension={folder}']
        ) as context:
            context.route('https://**/*', lambda r: r.fulfill(
                content_type='text/html', body=PAGE if r.request.url == URL else 'other page'))
            page = context.new_page()
            page.goto(URL)
            page.select_option('select', '12024')
            opened(page.locator('#ctu-gwa-panel'), '12024')
            page.wait_for_timeout(300)
            visit(context, page, page.locator('#ctu-gwa-update'))

    def fresh_install(context, page, card):
        assert card.count() == 0
        page.goto('chrome://extensions')
        ext = page.evaluate("chrome.developerPrivate.getExtensionsInfo().then(x => x.find(e => e.name === '" + current['name'] + "').id)")
        page.goto(f'chrome-extension://{ext}/popup.html')
        assert page.locator('#version').inner_text() == '9.0.0'
        assert page.locator('#news li').count() > 0
        with context.expect_page() as opened_page:
            page.locator('#source').click()
        assert opened_page.value.url == repo

    def updated(context, page, card):
        card.get_by_text('updated to 9.0.1', exact=False).wait_for()
        page.reload()
        card.get_by_text('updated to 9.0.1', exact=False).wait_for()
        card.locator('button').click()
        card.wait_for(state='detached')
        page.reload()
        page.wait_for_timeout(500)
        assert card.count() == 0

    def updated_again(context, page, card):
        with context.expect_page() as opened_page:
            card.locator('a').click()
        assert opened_page.value.url == repo
        card.wait_for(state='detached')

    session('9.0.0', fresh_install)
    session('9.0.1', updated)
    session('9.0.2', updated_again)
    session('9.0.2', lambda context, page, card: page.wait_for_timeout(300) or no_card(card))
    manifest.write_text(json.dumps(current))
    print('PASS popup and update card')


def no_card(card):
    assert card.count() == 0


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
        opened(panel, term)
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
        str(Path(tmp) / 'returning'), channel='chromium', headless=True,
        args=[f'--disable-extensions-except={path}', f'--load-extension={path}']
    ) as context:
        check_return(context)
    with pw.chromium.launch_persistent_context(
        str(Path(tmp) / 'existing'), channel='chromium', headless=True,
        args=[f'--disable-extensions-except={path}', f'--load-extension={path}']
    ) as context:
        check(context.new_page(), 'installed ZIP')
    check_update(pw, path, tmp)
    browser = pw.chromium.launch()
    check(browser.new_page(), 'userscript', Path('dist/ctu-gwa.user.js').read_text())
    for name, code in re.findall(r'id="(bmCode|bmPlain)" readonly>([^<]+)', Path('portal.html').read_text()):
        check(browser.new_page(), name, urllib.parse.unquote(html.unescape(code)[11:]))
    check_profile(browser.new_context(), Path('dist/ctu-gwa.user.js').read_text())
    check_return(browser.new_context(), Path('dist/ctu-gwa.user.js').read_text())
    browser.close()

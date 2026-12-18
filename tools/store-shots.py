"""Store screenshots (1280x800) and the small promo tile (440x280) for the portal add-on.

Builds a scrubbed copy of a saved CTU portal grades page in a temp folder: made-up student name,
instructors, subjects and grades for five semesters, no photos, no CTU logo, view state blanked.
No real personal data ends up in the images. Then loads the real extension in Chromium, routes the
portal URL to that copy (the dropdown's postback returns the chosen semester), runs "Load all
semesters" and takes the shots into store/.

Run with a Python that has Playwright (e.g. ~/Applications/web-scraper/.venv/bin/python):
  python tools/store-shots.py "~/Downloads/Grade View.html"
"""
import base64, html, os, re, shutil, sys, tempfile, time, urllib.parse
from playwright.sync_api import sync_playwright

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
EXT = os.path.join(ROOT, 'extension')
OUT = os.path.join(ROOT, 'store')
SRC = os.path.expanduser(sys.argv[1] if len(sys.argv) > 1 else '~/Downloads/Grade View.html')
SRC_FILES = os.path.splitext(SRC)[0] + '_files'
BASE = 'https://gradeportal.ctu.edu.ph/'
URL = BASE + 'viewgrade'

# value -> list of (instructor, miscode, subject, description, units, grade or '' when not posted)
T = ['Maria Santos', 'Jose Reyes', 'Ana Villanueva', 'Mark Bautista', 'Liza Fernandez', 'Ramon Garcia',
     'Grace Mendoza', 'Paolo Lim', 'Carla Navarro', 'Daniel Torres']
SEMS = {
    '12024': [(T[0], 'CS71', 'CC 112L', 'COMPUTER PROGRAMMING 1 (LAB)', '3.00', '1.5'),
              (T[1], 'AS413', 'PE 1', 'PHYSICAL EDUCATION 1', '2.00', '1.2'),
              (T[2], 'AS410', 'GEC-RPH', 'READINGS IN PHILIPPINE HISTORY', '3.00', '1.6'),
              (T[3], 'AS411', 'GEC-MMW', 'MATHEMATICS IN THE MODERN WORLD', '3.00', '1.7'),
              (T[4], 'NS104', 'NSTP 1', 'NATIONAL SERVICE TRAINING PROGRAM 1', '3.00', '1.3'),
              (T[5], 'AS412', 'GEE-TEM', 'THE ENTREPRENEURIAL MIND', '3.00', '1.4'),
              (T[6], 'CS68', 'CC 111', 'INTRODUCTION TO COMPUTING', '3.00', '1.3'),
              (T[0], 'CS69', 'CC 112', 'COMPUTER PROGRAMMING 1 (LEC)', '2.00', '1.5')],
    '22024': [(T[7], 'CS80', 'CC 123', 'COMPUTER PROGRAMMING 2 (LEC)', '2.00', '1.4'),
              (T[7], 'CS81', 'CC 123L', 'COMPUTER PROGRAMMING 2 (LAB)', '3.00', '1.3'),
              (T[1], 'AS420', 'PE 2', 'PHYSICAL EDUCATION 2', '2.00', '1.1'),
              (T[8], 'AS421', 'GEC-PC', 'PURPOSIVE COMMUNICATION', '3.00', '1.5'),
              (T[4], 'NS105', 'NSTP 2', 'NATIONAL SERVICE TRAINING PROGRAM 2', '3.00', '1.2'),
              (T[9], 'IS120', 'IS 121', 'FUNDAMENTALS OF INFORMATION SYSTEMS', '3.00', '1.4'),
              (T[2], 'AS422', 'GEC-STS', 'SCIENCE, TECHNOLOGY AND SOCIETY', '3.00', '1.6')],
    '12025': [(T[6], 'CS90', 'CC 211', 'DATA STRUCTURES AND ALGORITHMS', '3.00', '1.5'),
              (T[1], 'AS430', 'PATHFIT 3', 'PHYSICAL ACTIVITY TOWARDS HEALTH AND FITNESS 3', '2.00', '1.2'),
              (T[3], 'IS210', 'IS 211', 'ORGANIZATION AND MANAGEMENT CONCEPTS', '3.00', '1.3'),
              (T[5], 'IS212', 'IS 212', 'FINANCIAL MANAGEMENT', '3.00', '1.6'),
              (T[8], 'AS431', 'GEC-ETH', 'ETHICS', '3.00', '1.4'),
              (T[9], 'IS213', 'IS 213', 'PROFESSIONAL ISSUES IN INFORMATION SYSTEMS', '3.00', '1.3')],
    '22025': [(T[0], 'CS95', 'CC 224', 'INFORMATION MANAGEMENT', '3.00', '1.4'),
              (T[1], 'AS440', 'PATHFIT 4', 'PHYSICAL ACTIVITY TOWARDS HEALTH AND FITNESS 4', '2.00', '1.1'),
              (T[7], 'IS220', 'IS 221', 'IT INFRASTRUCTURE AND NETWORK TECHNOLOGIES', '3.00', '1.5'),
              (T[3], 'IS222', 'IS 222', 'QUANTITATIVE METHODS', '3.00', '1.7'),
              (T[2], 'AS441', 'GEC-AA', 'ART APPRECIATION', '3.00', '1.3'),
              (T[9], 'IS223', 'IS 223', 'ENTERPRISE ARCHITECTURE', '3.00', '1.4')],
    '12026': [(T[6], 'IS310', 'IS 311', 'SYSTEMS ANALYSIS AND DESIGN', '3.00', '1.3'),
              (T[0], 'IS311', 'IS 312', 'WEB DEVELOPMENT', '3.00', '1.2'),
              (T[5], 'IS312', 'IS 313', 'BUSINESS PROCESS MANAGEMENT', '3.00', '1.5'),
              (T[8], 'AS450', 'GEC-CW', 'THE CONTEMPORARY WORLD', '3.00', '1.4'),
              (T[9], 'IS313', 'IS 314', 'IS PROJECT MANAGEMENT', '3.00', '')],
}


def build(dst):
    page = open(SRC, encoding='utf-8').read()
    files = os.path.join(dst, 'files')
    os.makedirs(files)
    for f in os.listdir(SRC_FILES):  # page assets only; no photos
        p = os.path.join(SRC_FILES, f)
        if os.path.isfile(p) and not f.lower().endswith('.jpg') and f != '100x100' and 'logo' not in f.lower():
            shutil.copy(p, files)
    shutil.copy(os.path.join(SRC_FILES, 'default_user.jpg'), files)
    page = page.replace('./Grade View_files/', '/files/')
    # a panel saved along with the page (declarative shadow DOM, holds real grades): drop it whole
    page = re.sub(r'<div id="ctu-gwa-panel">(?:<template[^>]*>.*?</template>)?</div>', '', page, flags=re.S)
    assert 'ctu-gwa-panel' not in page
    page = re.sub(r'/files/[0-9A-F]{40,}\.jpg', '/files/default_user.jpg', page)
    page = re.sub(r'(name="__(?:VIEWSTATE|EVENTVALIDATION)"[^>]*value=")[^"]*', r'\1', page)
    page = re.sub(r'REAL STUDENT NAME', 'DELA CRUZ, JUAN M.', page)
    page = re.sub(r'(class="student-name">)[^<]*', r'\1DELA CRUZ, JUAN M.', page)  # whoever saved the page
    page = page.replace('</head>', '<style>.fas,.fa,.far{display:none!important}</style></head>', 1)  # icon font not saved
    page = page.replace('<img src="/files/ctu_logo.PNG" alt="Logo">', '<span style="display:inline-block;width:40px"></span>')
    # grid template: header row + first data row
    m = re.search(r'(<table[^>]*id="GridView1".*?<tbody><tr>.*?</tr>)(<tr>.*?</tr>)(.*?</tbody>)', page, re.S)
    head, row = m.group(1), m.group(2)
    out = {}
    for val, subs in SEMS.items():
        rows = ''
        for i, (ins, mis, code, desc, units, grade) in enumerate(subs):
            # instructor: plain name, or a name inside an appraisal link when the page was saved before evaluation
            r = re.sub(r'<span>(?:<a[^>]*>)?[^<]*(?:</a>)?</span>', '<span data-idno="DEMO">' + html.escape(ins) + '</span>', row, count=1)
            r = re.sub(r'<td>CS71\s*</td><td>CC 112L\s*</td><td>[^<]*</td><td>3.00</td>',
                       '<td>%s</td><td>%s</td><td>%s</td><td>%s</td>' % (mis, code, desc, units), r)
            # grade cells: rebuilt as posted (or blank) grades, whether the saved page showed grades or locks
            r = re.sub(r'<span id="GridView1_lblFinal_0"[^>]*>[^<]*</span>',
                       '<span id="GridView1_lblFinal_%d" title="Final Grade">%s</span>' % (i, grade), r)
            r = re.sub(r'<span id="GridView1_lblCompletion_0"[^>]*>[^<]*</span>',
                       '<span id="GridView1_lblCompletion_%d" title="Completion Grade"></span>' % i, r)
            r = r.replace('ctl00_0', 'ctl00_%d' % i)
            r = re.sub(r'(<input id="GridView1_ctl00_%d" type="checkbox"[^>]*?)( disabled="disabled">)' % i, r'\1 checked="checked"\2', r)  # evaluated
            r = re.sub(r'data-(?:id|seccode)="[^"]*"', '', r)
            r = re.sub(r'data-idno="[^"]*"', 'data-idno="DEMO"', r)
            r = re.sub(r'data-sysemcode="[^"]*"', 'data-sysemcode="%s"' % val, r)
            rows += r
        p = page[:m.start()] + head + rows + '</tbody></table>' + page[m.end():].split('</table>', 1)[1]
        p = p.replace('<option selected="selected" value="12024">', '<option value="12024">')
        p = p.replace('<option value="%s">' % val, '<option selected="selected" value="%s">' % val)
        out[val] = p
    for p in out.values():
        for bad in ('REAL STUDENT NAME',):
            assert bad.lower() not in p.lower(), bad
    return out


def main():
    tmp = tempfile.mkdtemp(prefix='gwa-shots-')
    pages = build(tmp)
    os.makedirs(OUT, exist_ok=True)
    state = {'first': '12026'}

    def route(r):
        req = r.request
        u = urllib.parse.urlparse(req.url)
        if u.netloc == 'raw.githubusercontent.com' and u.path.endswith('gcash-qr.png'):
            return r.continue_()  # the public QR shown in the Support box
        if u.netloc != 'gradeportal.ctu.edu.ph':
            return r.abort()
        if u.path.startswith('/files/'):
            f = os.path.join(tmp, 'files', urllib.parse.unquote(u.path[7:]))
            return r.fulfill(path=f) if os.path.isfile(f) else r.fulfill(status=404, body='')
        val = state['first']
        if req.method == 'POST':
            val = urllib.parse.parse_qs(req.post_data or '').get('ddlSemester', [val])[0]
        return r.fulfill(status=200, content_type='text/html; charset=utf-8', body=pages.get(val, pages['12026']))

    with sync_playwright() as pw:
        ctx = pw.chromium.launch_persistent_context(
            os.path.join(tmp, 'profile'), executable_path='/usr/bin/chromium', headless=False,
            args=['--headless=new', '--disable-extensions-except=' + EXT, '--load-extension=' + EXT],
            viewport={'width': 1280, 'height': 800}, device_scale_factor=1)
        ctx.route('**/*', route)
        pg = ctx.pages[0] if ctx.pages else ctx.new_page()
        errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(URL)
        panel = pg.locator('#ctu-gwa-panel')
        panel.wait_for(timeout=15000)
        txt = lambda: pg.evaluate("() => { const h = document.getElementById('ctu-gwa-panel'); return h ? h.shadowRoot.textContent : '' }")

        def shoot(name, top=12):
            pg.wait_for_timeout(600)
            pg.evaluate("t => { const h = document.getElementById('ctu-gwa-panel'); window.scrollTo(0, h.getBoundingClientRect().top + scrollY - t) }", top)
            pg.wait_for_timeout(300)
            pg.screenshot(path=os.path.join(OUT, name))
            print('wrote', name)

        pg.locator('#ctu-gwa-panel [data-a="loadall"]').first.click()
        t0 = time.time()
        while 'Refresh all semesters' not in txt():
            if time.time() - t0 > 120:
                raise SystemExit('Load all did not finish:\n' + txt()[:800])
            pg.wait_for_timeout(500)
        panel.wait_for()
        # 1: current semester, one grade not posted yet, cumulative after Load all
        shoot('screenshot-1-current-semester.png')
        # 2: the whole page from the top: the box sits on the portal, above the grades table
        pg.evaluate("() => window.scrollTo(0, 0)")
        pg.wait_for_timeout(400)
        pg.screenshot(path=os.path.join(OUT, 'screenshot-2-on-the-portal.png'))
        print('wrote screenshot-2-on-the-portal.png')
        # 3: a complete semester with Dean's list check
        pg.select_option('#ddlSemester', '22025')
        pg.wait_for_function("() => document.querySelector('#ddlSemester').value === '22025' && document.getElementById('ctu-gwa-panel')")
        pg.wait_for_timeout(1500)
        shoot('screenshot-3-complete-semester.png')
        ctx.close()
        if errs:
            print('page errors:', errs)

        # small promo tile 440x280
        b = pw.chromium.launch(executable_path='/usr/bin/chromium', args=['--headless=new'])
        p = b.new_page(viewport={'width': 440, 'height': 280})
        icon = 'data:image/png;base64,' + base64.b64encode(open(os.path.join(EXT, 'icons', 'icon128.png'), 'rb').read()).decode()
        p.set_content('''<html><body style="margin:0;width:440px;height:280px;display:flex;align-items:center;gap:22px;
          padding:0 28px;box-sizing:border-box;font-family:system-ui,'DejaVu Sans',sans-serif;
          background:linear-gradient(135deg,#0d9488,#0f766e 60%,#115e59);color:#fff">
          <img src="ICON" width="112" height="112" style="flex:none;filter:drop-shadow(0 4px 10px rgba(0,0,0,.25))">
          <div><div style="font-size:30px;font-weight:800;line-height:1.1">Your GWA,<br>right on the portal</div>
          <div style="font-size:15px;margin-top:10px;opacity:.95">Semester &amp; cumulative GWA · Dean's list · Latin honors</div>
          <div style="display:inline-block;margin-top:12px;font-size:12px;font-weight:700;background:#fff3dc;color:#8a4b00;border-radius:999px;padding:3px 10px">Unofficial · not made by CTU</div></div>
          </body></html>'''.replace("ICON", icon))
        p.wait_for_timeout(300)
        p.screenshot(path=os.path.join(OUT, 'promo-small-440x280.png'))
        print('wrote promo-small-440x280.png')
        b.close()
    shutil.rmtree(tmp, ignore_errors=True)


if __name__ == '__main__':
    main()

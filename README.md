# GWA Calculator

[![CI](https://github.com/NarckI/gwa-calc/actions/workflows/release.yml/badge.svg)](https://github.com/NarckI/gwa-calc/actions/workflows/release.yml) [![Support on Ko-fi](https://img.shields.io/badge/Ko--fi-support-FF5E5B?logo=kofi&logoColor=white)](https://ko-fi.com/narck) [![GCash / Maya](https://img.shields.io/badge/GCash%20%2F%20Maya-QR-007DFE)](.github/gcash-qr.png)

**Pinoy?** Tip via GCash or Maya: scan the [QR code](.github/gcash-qr.png) with your GCash, Maya or bank app.

A free general weighted average (GWA) calculator and Latin honors checker for Filipino college students.

- Enter or paste grades and units per semester (copy lines straight from the school portal)
- Semester GWA with a Dean's list check, and cumulative GWA
- Latin honors check (summa, magna, cum laude) with the lowest-grade rule and INC/DRP/failed grades;
  cutoffs are editable because every school has its own
- "What do I need?": the average needed on the remaining units to reach a target GWA
- Subjects that are not counted (NSTP is marked automatically when pasted)
- Scales: 1.00–5.00, 4.00–0.00 and percentage; exact, rounded or truncated display
- Copy summary, print / save as PDF

Everything stays in the browser (local storage). No build step, no libraries, no server.

## CTU 2024 estimates

The 1.00–5.00 preset and portal tools use the [2024 CTU Student Handbook](https://fliphtml5.com/lvtpu/flnw/CTU_Student_Handbook/) (Academic Honors §§3–4 and Article 7 §2).
Dean’s List requires a semester average of 1.750 or better, a regular load of at least 18 completed academic units and no serious offenses.
The check omits NSTP and its components from the average and units, includes PE and PATHFIT, and checks every course against 2.50. GWA switches affect the displayed averages and Latin honors estimate separately.

Latin honors thresholds are 1.200, 1.450 and 1.750. The calculator accepts 2.50 under §3 and assumes rounding to three decimals with ties favoring the student. It counts numeric passing academic units. Confirm nonnumeric credits, actual load, graduation, 75% residency, INC resolution within one academic year and conduct with the registrar.

## Screenshots

![GWA calculator with an example: semester GWA, Dean's list and Latin honors check](screenshots/calculator.png)

The CTU grade portal add-on (made-up data):

![Add-on panel on the CTU grade portal](store/screenshot-1-current-semester.png)

## CTU grade portal add-on

`extension/` is an unofficial browser extension (Chrome/Edge/Firefox, Manifest V3) that shows the semester and
cumulative GWA, Dean's list and Latin honors check on the CTU grade portal's grades page. It uses a local hash of the portal student ID to separate histories. It reads visible grades (a locked subject stays locked until they evaluate the instructor), saves semesters only
on the device and sends nothing anywhere. `portal.html` explains how to install it and has the same code as a
one-line compressed bookmarklet (~17 KB, plain ~36 KB fallback) for phones (Chrome/Brave Android, iPhone) and as a Tampermonkey userscript for
Firefox on Android (`dist/ctu-gwa.user.js`), which won't save long bookmark URLs.

Completed semesters may omit the student ID. Version 0.3.1 matches those pages by a hash of the displayed name and course within the tab. Grades stay in the tab until a semester supplies the ID. Sign out between students.

After updating from 0.2, select a semester and load all semesters again. Older shared history stays unused. Re-enter any prior totals.

```bash
npm install                  # build tool only (terser); the app and add-on have no dependencies
./tools/build-extension.sh   # copies gwa.js into extension/, builds dist/ (zip + userscript) and portal.html
node tests/test_portal.js
python3 tests/test_history.py  # optional offline checks with Playwright Chromium
```

Store submission: `store/LISTING.md` (listing text, privacy answers, reviewer notes), `store/*.png` (screenshots with
made-up data, promo tile, store icon), `privacy.html`. Icons: `python3 tools/make-icons.py`. Screenshots:
`tools/store-shots.py` (Playwright, runs on a local mock of the portal page with made-up data; the mock is not in the repo).

## Run

Open `index.html`, or `python3 -m http.server 8799` in this folder.

## Support box

Copy `config.example.js` to `config.js` and fill in the GCash/Maya number, an optional QR image (`img/`),
a Ko-fi link and optional links to other tools. `config.js` and `img/` are not committed.

## Tests

```bash
node tests/test_gwa.js
```

CI (`.github/workflows/ci.yml`) runs `npm test`, checks that the committed build outputs match a fresh
`npm run build`, and runs the offline Chromium checks in `tests/test_history.py`. Pushing to master with a new
version in `extension/manifest.json` publishes a GitHub release with the ZIP and the userscript (`release.yml`).

## License

MIT. See [LICENSE](LICENSE).

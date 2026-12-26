# GWA Calculator

[![CI](https://github.com/NarckI/gwa-calc/actions/workflows/release.yml/badge.svg)](https://github.com/NarckI/gwa-calc/actions/workflows/release.yml)
[![Firefox Add-ons](https://img.shields.io/amo/v/unofficial-ctu-gwa-calculator?label=Firefox%20Add-ons)](https://addons.mozilla.org/firefox/addon/unofficial-ctu-gwa-calculator/)

A free general weighted average (GWA) calculator and Latin honors checker for Filipino college students.

- Enter or paste grades and units per semester (copy lines straight from the school portal)
- Open a CSV file with one or more semesters, and save your grades as CSV
- Copy a link that holds your grades (after the `#`, so no server gets them) to open on another device or show someone
- Semester GWA with a Dean's list check, and cumulative GWA
- Latin honors check (summa, magna, cum laude) with the lowest-grade rule and INC/DRP/failed grades;
  cutoffs are editable because every school has its own
- "What do I need?": the average needed on the remaining units to reach a target GWA
- Subjects that are not counted (NSTP is marked automatically when pasted)
- Scales: 1.00–5.00, 4.00–0.00 and percentage; exact, rounded or truncated display
- Copy summary, print / save as PDF

Everything stays in the browser (local storage). No build step, no libraries, no server.

**CTU students:** The grade portal add-on is now live on [Firefox Add-ons](https://addons.mozilla.org/firefox/addon/unofficial-ctu-gwa-calculator/) for computers and Android.
Using another browser? See [all install options](#ctu-grade-portal-add-on).

## CTU 2024 estimates

The 1.00–5.00 preset and portal tools use the [2024 CTU Student Handbook](https://fliphtml5.com/lvtpu/flnw/CTU_Student_Handbook/) (Academic Honors §§3–4 and Article 7 §2).
Dean’s List requires a semester average of 1.750 or better, a regular load of at least 18 completed academic units and no serious offenses.
The check omits NSTP and its components from the average and units, includes PE and PATHFIT, and checks every course against 2.50. GWA switches affect the displayed averages and Latin honors estimate separately.

Latin honors thresholds are 1.200, 1.450 and 1.750. The calculator accepts 2.50 under §3 and assumes rounding to three decimals with ties favoring the student. It counts numeric passing academic units. Confirm nonnumeric credits, actual load, graduation, 75% residency, INC resolution within one academic year and conduct with the registrar.

## Screenshots

![GWA calculator with an example: semester GWA, Dean's list and Latin honors check](screenshots/calculator.png)

## CTU grade portal add-on

This free, student-made tool shows your general weighted average (GWA) above your grades on the CTU portal. It reads the grades you can see, so you don’t have to type them in. CTU does not endorse or maintain it.

Choose your device below. Already installed it? [Go straight to checking your GWA](#check-your-gwa).

### Firefox (computer or Android)

The extension is live on Firefox Add-ons, so there is no ZIP file or developer mode to set up.

1. In Firefox, open the [add-on page](https://addons.mozilla.org/firefox/addon/unofficial-ctu-gwa-calculator/) and choose **Add to Firefox**, then confirm. It updates by itself.
2. You’re ready to [check your GWA](#check-your-gwa).

If you used the Tampermonkey userscript before, turn it off or delete it in Tampermonkey first. The add-on saves semesters separately, so load them again once.

### Chrome, Edge or Brave on a computer

1. [Download the extension ZIP file](https://github.com/NarckI/gwa-calc/releases/latest/download/ctu-gwa-extension.zip). Look for **ctu-gwa-extension.zip** in Downloads.
2. Right-click the file and choose **Extract All** or **Extract Here**. On a Mac, double-click it. Keep the extracted folder somewhere permanent, such as Documents.
3. Open a new tab. Type the address for your browser into the address bar and press Enter.

   | Browser | Address |
   | --- | --- |
   | Chrome | `chrome://extensions` |
   | Edge | `edge://extensions` |
   | Brave | `brave://extensions` |

4. Turn on **Developer mode** and click **Load unpacked**.
5. Select the extracted folder that contains `manifest.json`. You should see **Unofficial GWA Calculator for CTU Students** in the extensions list. You’re ready to [check your GWA](#check-your-gwa).

### Other phone browsers

**Chrome or Brave on Android**

1. Open the [bookmark setup page](https://narcki.github.io/gwa-calc/portal.html#copyBm) and tap **Copy bookmark code**.
2. Open your browser menu and tap the star to bookmark that page.
3. Edit the bookmark. Name it **CTU GWA**, replace the entire address (URL) with the code you copied, and save.
4. On the [CTU Grade Portal](https://gradeportal.ctu.edu.ph/), sign in, open your grades and select a semester.
5. Tap the address bar, type **CTU GWA** and tap the **starred bookmark suggestion**. Opening it from the Bookmarks menu won’t run the calculator. Repeat this step if you reload the page.

**Safari on iPhone**

1. Open the [bookmark setup page](https://narcki.github.io/gwa-calc/portal.html#copyBm) and tap **Copy bookmark code**.
2. Tap **Share → Add Bookmark**, name it **CTU GWA** and save.
3. Open **Bookmarks → Edit**, select **CTU GWA**, replace the address with the copied code and save.
4. Sign in to the [CTU Grade Portal](https://gradeportal.ctu.edu.ph/), open your grades and select a semester. Open **CTU GWA** from Bookmarks while your grades are on screen.

### Check your GWA

1. Sign in to the [CTU Grade Portal](https://gradeportal.ctu.edu.ph/) in the same browser. Open your grades page. If it was already open when you installed the extension, reload it.
2. Choose a semester from the dropdown. If you set up a phone bookmark, run it now.
3. Look above the grades table for **Semester GWA**. This is your average for the selected term, weighted by each subject’s units.
4. For your overall average, click **Get my cumulative GWA** or **Complete my cumulative GWA**. Leave the tab open while the calculator visits each semester and returns to the one you selected.
5. Check the count under **Cumulative GWA**. For example, “2 of 6 semesters loaded” means four terms are missing. Even at 6 of 6, check for subjects marked **Not counted yet**.

![Example with sample grades showing the CTU calculator above the grades table](store/screenshot-1-current-semester.png)

To revisit a term, select it under **GWA per semester**. When new grades appear, click **Refresh all semesters**.

### Common questions

**Why can’t I see the calculator?** Check that the extension is enabled and allowed to run on `gradeportal.ctu.edu.ph`. Reload the grades page and choose a semester. If you see a collapsed calculator, click **Show**.

**Why is my average partial?** Locked or unposted grades are left out. Complete the instructor evaluation on the portal for a locked subject. For an unposted grade, wait until it appears. Then refresh your semesters.

**What if a semester is missing from the dropdown?** Open **Add earlier semesters · forget saved data**. Enter the combined GWA and total units for the missing terms only, then click **Save**. Adding a loaded term again would count it twice.

**Which subjects count?** By default, PE and PATHFIT count toward GWA and NSTP is excluded. The switches affect GWA and the Latin honors estimate. The Dean’s List check uses separate [CTU rules](#ctu-2024-estimates). Confirm honors eligibility with the registrar.

**Do I have to load my semesters every time?** No. Load them once. The next time you open the grades page in the same browser, your saved totals appear right away, even before you choose a semester. Click **↻ Refresh all semesters** when new grades are posted.

**What does the extension icon do?** Click it to see your version, what’s new and a link to this source code. After an update, the same information appears once in a card on your grades page.

**Where are my grades saved?** Grades stay in this browser on this device. Each student number has its own saved copy. On a shared computer, open **Add earlier semesters · forget saved data**, click **Forget saved semesters and prior totals**, then sign out of the portal.

### Extension notes for developers

The Manifest V3 extension lives in `extension/`. The build also produces a compressed bookmarklet with a plain fallback in `portal.html` and a Tampermonkey userscript in `dist/ctu-gwa.user.js`.

When a semester omits your student ID, the calculator uses a local hash of your displayed name and course to save and restore grades across tabs. Opening a semester with an ID links that history to your account. If two IDs match the same profile, the calculator disables lookup by name and course. Use separate browser profiles for students with identical names and courses because the calculator cannot tell them apart before it sees both IDs.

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

To customize the site name, contact details or links, edit `config.js`.

## Tests

```bash
node tests/test_gwa.js
```

CI (`.github/workflows/ci.yml`) runs `npm test`, checks that the committed build outputs match a fresh
`npm run build`, and runs the offline Chromium checks in `tests/test_history.py`. Pushing to master with a new
version in `extension/manifest.json` publishes a GitHub release with the ZIP and the userscript (`release.yml`).

## License

MIT. See [LICENSE](LICENSE).

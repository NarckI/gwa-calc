# Store listing: Unofficial GWA Calculator for CTU Students

Everything needed to submit `dist/ctu-gwa-extension.zip` to the Chrome Web Store, Firefox Add-ons (AMO)
and Edge Add-ons. Copy the text from the sections below into the store forms.

## Files

| What | File | Used by |
|---|---|---|
| Package | `dist/ctu-gwa-extension.zip` (run `./tools/build-extension.sh` first) | all |
| Store icon 128×128 | `store/store-icon-128.png` (96 px artwork, 16 px padding) | Chrome, Edge (Edge accepts 128×128; 300×300 is only recommended) |
| Screenshots 1280×800 | `store/screenshot-1-current-semester.png` … `-3-complete-semester.png` | all (Chrome takes up to 5, AMO any size) |
| Small promo tile 440×280 | `store/promo-small-440x280.png` | Chrome, Edge |
| Privacy policy | https://narcki.github.io/gwa-calc/privacy.html | all |

The screenshots use **made-up data** (student "Dela Cruz, Juan M.", invented instructors and grades, no
photos, no CTU logo). Rebuild them with
`~/Applications/web-scraper/.venv/bin/python tools/store-shots.py` (needs the local mock page `tools/mock-portal.html`, kept out of the repo).

## Privacy policy URL

**https://narcki.github.io/gwa-calc/privacy.html**

Served by GitHub Pages from the `master` branch of the public repo (enabled 2026-12-18). Editing `privacy.html`
and pushing updates the page within a minute or two.

## Name, summary, category

- **Name:** Unofficial GWA Calculator for CTU Students (from the manifest)
- **Summary / short description (≤132 chars, from the manifest):**
  Unofficial, not made by CTU. Shows your semester and cumulative GWA, Dean's list and Latin honors check on the CTU grade portal.
- **Category:** Chrome and Edge: Education. AMO has no education category: use "Other".
- **Language:** English
- **Tags (AMO):** gwa, grades, student, philippines, calculator

## Detailed description

```
Unofficial: this add-on is NOT made by, endorsed by or connected to Cebu Technological University (CTU). It was made by a student.

See your GWA right on the CTU grade portal. Open your grades page and a box appears above the grades table with:

• Semester GWA, with a Dean's list check
• Cumulative GWA across all your semesters, with a Latin honors check (summa, magna, cum laude)
• "Get my cumulative GWA": one click opens each semester in the portal's own dropdown for you, the same as picking them by hand, then comes back
• GWA per semester at a glance, with which semesters are complete
• "Not counted yet": subjects with no grade yet, and which instructor to evaluate for a locked grade
• Count PE, Count PATHFIT and Count NSTP switches (PE/PATHFIT counted, NSTP not, by default)
• Earlier semesters the portal doesn't list can be added as one GWA + units entry
• "Copy for gwa-calc" to plan target grades in the free GWA Calculator

Private by design
• It reads only the grades you can already see on the page. A locked subject stays locked: evaluate your instructor on the portal to see it.
• Your grades are saved only in your browser, for the cumulative GWA. Nothing is sent anywhere: no accounts, no analytics, no ads.
• It runs only on gradeportal.ctu.edu.ph.

Dean’s List and Latin honors estimates use the CTU Student Handbook 2024. Confirm eligibility with the registrar. Your official grades are the ones on the portal and in your registrar records.

Free to use.
```

## Chrome Web Store: Privacy practices tab

- **Single purpose:**
  Shows the student's semester and cumulative GWA, Dean's list and Latin honors check on the CTU grade portal's grades page, computed from the grades shown on that page.
- **Permission justification, `storage`:**
  Uses a local hash of the portal student ID to separate histories and a hash of the displayed name and course to restore grades when the ID is missing. Saves the grades of semesters the student has opened, and their Count PE/PATHFIT/NSTP choices, in chrome.storage.local so the cumulative GWA can be shown across semesters. Also saves the version number last seen, to show what changed once after an update. Stays on the device.
- **Host permission justification (content script on `https://gradeportal.ctu.edu.ph/*`):**
  The add-on only works on the CTU grade portal: it reads the grades table on that page and shows the GWA box above it. It runs on no other site.
- **Remote code:** No, I am not using remote code. (All JavaScript is in the package.)
- **Data usage:** the add-on handles grades on the page but never transmits them; they stay in local storage on the
  device. Chrome counts data as *collected* when it leaves the device, so tick **none** of the data types.
  If a reviewer pushes back, tick "Website content" (the grades table) and keep all three certifications below true.
- **Certifications (tick all three):** not sold to third parties; not used for unrelated purposes; not used for creditworthiness or lending.
- **Privacy policy URL:** https://narcki.github.io/gwa-calc/privacy.html

## Firefox Add-ons (AMO)

- The manifest already has `browser_specific_settings.gecko.id` (`ctu-gwa@gwa-calc`) and
  `data_collection_permissions: { required: ["none"] }`, which AMO requires for new add-ons.
- Source code: not needed (the code isn't minified or bundled).
- In Firefox, MV3 site access can be turned off by the user. If a student says the box doesn't appear: puzzle icon → the add-on → "Always allow on gradeportal.ctu.edu.ph".
- It also installs on **Firefox for Android**, so phone users can use it from AMO.

## Notes to the reviewer (all three stores)

```
This extension only runs on https://gradeportal.ctu.edu.ph/ (a university grade portal that needs a student login, so it can't be tested without an account). On the grades page it reads the visible grades table, computes the grade-weighted average (GWA) and shows it in a box above the table (shadow DOM). The screenshots show it on a copy of the page with made-up data.

Permissions: "storage" keeps the semesters the student has opened in chrome.storage.local for the cumulative GWA. No data leaves the device. No remote code.

The extension is unofficial and says so in its name, in the box ("Unofficial · not made by CTU") and in a footer disclaimer.
```

## Each update

1. Raise `"version"` in `extension/manifest.json` (e.g. 0.1.0 → 0.1.1) and rewrite the items in `extension/news.js` (shown in the popup and the update card).
2. `./tools/build-extension.sh` and `node tests/test_gwa.js && node tests/test_portal.js`.
3. Commit and push to master. `release.yml` makes the GitHub release and submits the version to Firefox Add-ons
   (needs the repo secrets `AMO_JWT_ISSUER` and `AMO_JWT_SECRET`; reviewer notes and compatibility are in `tools/amo-metadata.json`).
4. Upload the new `dist/ctu-gwa-extension.zip` in the Chrome and Edge dashboards.

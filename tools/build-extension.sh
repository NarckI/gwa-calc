#!/bin/sh
# Copies the engine into extension/, zips the extension into dist/ and writes the bookmarklet + userscript (needs npm install).
set -e
cd "$(dirname "$0")/.."
cp gwa.js extension/gwa.js
mkdir -p dist
rm -f dist/ctu-gwa-extension.zip
(cd extension && zip -q -r ../dist/ctu-gwa-extension.zip manifest.json gwa.js portal-read.js news.js update.js content.js popup.html popup.js icons)
node tools/make-bookmarklet.js
echo "Built dist/ctu-gwa-extension.zip, dist/ctu-gwa.user.js and portal.html"

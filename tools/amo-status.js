// Prints "present" if Firefox Add-ons (AMO) already has the version in extension/manifest.json, in any
// state (waiting for review, public or rejected), or "missing" if it can be uploaded. Any other answer
// is an error. release.yml uses it so that a push without a version bump doesn't upload again.
// Needs WEB_EXT_API_KEY and WEB_EXT_API_SECRET (AMO: Tools > Manage API Keys).
"use strict";
const crypto = require("crypto");
const manifest = require("../extension/manifest.json");

const base = process.env.AMO_BASE_URL || "https://addons.mozilla.org/api/v5/";

function authHeader(key, secret) {
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const now = Math.floor(Date.now() / 1000);
  const body = b64({ alg: "HS256", typ: "JWT" }) + "." +
    b64({ iss: key, jti: crypto.randomUUID(), iat: now, exp: now + 60 });
  return "JWT " + body + "." + crypto.createHmac("sha256", secret).update(body).digest("base64url");
}

async function get(path) {
  const { WEB_EXT_API_KEY: key, WEB_EXT_API_SECRET: secret } = process.env;
  if (!key || !secret) throw new Error("WEB_EXT_API_KEY and WEB_EXT_API_SECRET are not set");
  return fetch(new URL(path, base), {
    headers: { Authorization: authHeader(key, secret), Accept: "application/json" },
    signal: AbortSignal.timeout(30000),
  });
}

async function main() {
  const addon = "addons/addon/" + encodeURIComponent(manifest.browser_specific_settings.gecko.id) + "/";
  // Check the add-on first: a 404 for the version only means "missing" if the add-on itself is found.
  const a = await get(addon);
  if (!a.ok) throw new Error("AMO answered " + a.status + " for the add-on: " + (await a.text()).slice(0, 300));
  const v = await get(addon + "versions/v" + manifest.version + "/");
  if (v.ok) return "present";
  if (v.status === 404) return "missing";
  throw new Error("AMO answered " + v.status + " for the version: " + (await v.text()).slice(0, 300));
}

main().then((s) => console.log(s), (e) => { console.error(e.message); process.exitCode = 1; });

/* Grades in a link, after the # (browsers never send that part to a server). No DOM (tested in Node). */
(function (root) {
  'use strict';
  const L = {};
  const MAX = 300000; // characters of grades in a link that is opened

  const pipe = async (bytes, stream, max) => {
    const w = stream.writable.getWriter(), r = stream.readable.getReader(), parts = [];
    const sent = w.write(bytes).then(() => w.close());
    sent.catch(() => {}); // the reading side reports it
    let n = 0;
    for (;;) {
      const { done, value } = await r.read();
      if (done) break;
      n += value.length;
      if (max && n > max) { r.cancel().catch(() => {}); throw new Error('too large'); }
      parts.push(value);
    }
    const out = new Uint8Array(n);
    let at = 0;
    parts.forEach((p) => { out.set(p, at); at += p.length; });
    return out;
  };
  const to64 = (b) => { let s = ''; b.forEach((x) => { s += String.fromCharCode(x); }); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
  const from64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

  // "g=z…" (compressed) or "g=j…" (browsers without CompressionStream)
  L.write = async (st) => {
    const terms = st.terms.map((t) => [t.name, t.subjects.filter((s) => s.name || s.grade !== '').map((s) => [s.name, s.units, s.grade, s.exclude ? 1 : 0])]).filter((t) => t[1].length);
    const bytes = new TextEncoder().encode(JSON.stringify([1, st.scale, st.rounding, terms]));
    if (typeof CompressionStream === 'undefined') return 'g=j' + to64(bytes);
    return 'g=z' + to64(await pipe(bytes, new CompressionStream('deflate')));
  };

  // A link can hold anything: only the expected shape gets through. Throws when it is not one of ours.
  L.read = async (hash, scales) => {
    const m = /^#?g=([zj])([\w-]+)$/.exec(hash);
    if (!m || hash.length > MAX) throw new Error('not a grades link');
    const raw = from64(m[2]);
    const bytes = m[1] === 'z' ? await pipe(raw, new DecompressionStream('deflate'), MAX) : raw;
    const d = JSON.parse(new TextDecoder().decode(bytes));
    if (!Array.isArray(d) || d[0] !== 1 || !Object.prototype.hasOwnProperty.call(scales, d[1]) || !Array.isArray(d[3])) throw new Error('not a grades link');
    const text = (x, n) => (typeof x === 'string' || typeof x === 'number' ? String(x).slice(0, n) : '');
    const terms = d[3].slice(0, 40).filter((t) => Array.isArray(t) && Array.isArray(t[1])).map((t) => ({ name: text(t[0], 80),
      subjects: t[1].slice(0, 100).filter(Array.isArray).map((s) => ({ name: text(s[0], 200), units: s[1] !== '' && s[1] != null && isFinite(s[1]) && s[1] >= 0 ? Number(s[1]) : '', grade: text(s[2], 12), exclude: !!s[3] })) }))
      .filter((t) => t.subjects.length);
    if (!terms.length) throw new Error('no grades');
    return { scale: d[1], rounding: /^\d\|(round|truncate)$/.test(d[2]) ? d[2] : '', terms };
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = L;
  else root.GWALINK = L;
})(typeof window !== 'undefined' ? window : this);

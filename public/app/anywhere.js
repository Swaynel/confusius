/* Confusius Anywhere core (shared by app, extension; ported to Java for the keyboard).
   1. Disguise (CFD): reversible, shape-preserving, NOT secret. Anyone with Confusius can reveal it.
   2. Private envelope (CFS2, ver 2): ECDH P-256 + HKDF-SHA256 + AES-256-GCM, for one contact.
   3. Shared-key envelope (CFS2, ver 3): key from a generated phrase (PBKDF2-SHA256), anyone holding the key can read.
   Every failure throws and returns no plaintext (fail closed). */
(function (root) {
  'use strict';
  const cr = globalThis.crypto, te = new TextEncoder();
  const B62 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
  const err = (code) => Object.assign(new Error(code), { code });
  const toHex = (u) => Array.from(u, (b) => b.toString(16).padStart(2, '0')).join('');
  const fromHex = (h) => Uint8Array.from(h.match(/../g) || [], (x) => parseInt(x, 16));
  const b64 = (u) => { let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode.apply(null, u.subarray(i, i + 8192)); return btoa(s); };
  const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  const cat = (...a) => { const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let p = 0; for (const x of a) { o.set(x, p); p += x.length; } return o; };
  const rnd = (n) => cr.getRandomValues(new Uint8Array(n));
  const sha = async (u) => new Uint8Array(await cr.subtle.digest('SHA-256', u));

  /* ---------------- 1. Disguise ---------------- */
  const OUT = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789$%&+=^'; // 68 chat-safe characters
  const CORE = OUT.slice(0, 62) + '\'"-)(';  // values 0..66; 67 = escape for anything else (4 more symbols = code point)
  const RAW = ' \n\t.,!?';                    // stay readable so the text keeps its shape
  const N = 68, ESC = 67;
  const mulberry = (seed) => { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return (t ^ (t >>> 14)) >>> 0; }; };
  const seedOf = (nonce) => { let v = 0; for (const c of nonce) v = v * N + OUT.indexOf(c); return v >>> 0; };
  const newNonce = () => Array.from(rnd(5), (b) => OUT[b % N]).join('');
  const norm = (t) => t.replace(/\r\n?/g, '\n');
  function checkWord(nonce, text) {
    let h = 0x811c9dc5; for (const b of te.encode(nonce + '\u0000' + text)) { h ^= b; h = Math.imul(h, 16777619) >>> 0; }
    let v = h % (N ** 4), s = ''; for (let d = 3; d >= 0; d--) { s += OUT[Math.floor(v / N ** d) % N]; } return s;
  }
  function disguise(text, nonce) {
    text = norm(String(text)); nonce = nonce || newNonce();
    const rng = mulberry(seedOf(nonce)); let body = '';
    const put = (v) => { body += OUT[(v + (rng() % N)) % N]; };
    for (const ch of text) {
      if (RAW.includes(ch)) { body += ch; continue; }
      const i = CORE.indexOf(ch); if (i >= 0) { put(i); continue; }
      const cp = ch.codePointAt(0); put(ESC); for (let d = 3; d >= 0; d--) put(Math.floor(cp / N ** d) % N);
    }
    return nonce + ' ' + body + ' ' + checkWord(nonce, text);
  }
  /* Returns the original text, or null if this is not a valid Confusius disguise. */
  function reveal(str) {
    if (typeof str !== 'string') return null;
    const s = norm(str).trim(), first = s.search(/\s/), m = /\s(\S+)$/.exec(s);
    if (first !== 5 || !m || m.index <= first || m[1].length !== 4) return null;
    const nonce = s.slice(0, 5), check = m[1], body = s.slice(first + 1, m.index);
    if (![...nonce, ...check].every((c) => OUT.includes(c))) return null;
    const rng = mulberry(seedOf(nonce)); let out = '';
    const get = (c) => { const i = OUT.indexOf(c); if (i < 0) return -1; return (i - (rng() % N) + N) % N; };
    const chars = Array.from(body); // body is ASCII when valid
    for (let p = 0; p < chars.length; p++) {
      const c = chars[p]; if (RAW.includes(c)) { out += c; continue; }
      const v = get(c); if (v < 0) return null;
      if (v < ESC) { out += CORE[v]; continue; }
      let cp = 0; for (let d = 0; d < 4; d++) { const n = chars[++p]; if (n === undefined || RAW.includes(n)) return null; const x = get(n); if (x < 0) return null; cp = cp * N + x; }
      if (cp > 0x10ffff || (cp >= 0xd800 && cp <= 0xdfff)) return null; out += String.fromCodePoint(cp);
    }
    return out && checkWord(nonce, out) === check ? out : null;
  }

  /* ---------------- shared crypto helpers ---------------- */
  function enc62(u) { let n = BigInt('0x01' + toHex(u)), s = ''; while (n > 0n) { s = B62[Number(n % 62n)] + s; n /= 62n; } return s; }
  function dec62(s) {
    let n = 0n; for (const ch of s) { const i = B62.indexOf(ch); if (i < 0) throw err('format'); n = n * 62n + BigInt(i); }
    let h = n.toString(16); if (h.length % 2) h = '0' + h; if (!h.startsWith('01')) throw err('format'); return fromHex(h.slice(2));
  }
  const ECDH = { name: 'ECDH', namedCurve: 'P-256' };
  const kidOf = async (pub) => toHex((await sha(unb64(pub))).slice(0, 4));
  async function newIdentity() {
    const kp = await cr.subtle.generateKey(ECDH, true, ['deriveBits']);
    const pub = b64(new Uint8Array(await cr.subtle.exportKey('raw', kp.publicKey)));
    return { pub, priv: await cr.subtle.exportKey('jwk', kp.privateKey), kid: await kidOf(pub), created: Date.now() };
  }
  const impPub = (p) => cr.subtle.importKey('raw', unb64(p), ECDH, false, []);
  async function hkdf44(ikm, salt, info) {
    const base = await cr.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
    const o = new Uint8Array(await cr.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info: te.encode(info) }, base, 352));
    return cr.subtle.importKey('raw', o.slice(0, 32), 'AES-GCM', false, ['encrypt', 'decrypt']).then((key) => ({ key, iv: o.slice(32, 44) }));
  }
  const pad = (m) => { const o = new Uint8Array(Math.ceil((m.length + 2) / 16) * 16); o[0] = m.length >> 8; o[1] = m.length & 255; o.set(m, 2); return o; };
  const unpad = (pt) => { const len = (pt[0] << 8) | pt[1]; if (len < 1 || len > pt.length - 2) throw err('auth'); try { return new TextDecoder('utf-8', { fatal: true }).decode(pt.slice(2, 2 + len)); } catch (e) { throw err('auth'); } };
  const EPOCH = 1704067200; // 2024-01-01; timestamps are 4 bytes of seconds
  const stamp = (ts) => { const s = Math.floor(ts / 1000) - EPOCH, o = new Uint8Array(4); for (let i = 0; i < 4; i++) o[i] = Math.floor(s / 2 ** (8 * (3 - i))) % 256; return o; };
  const unstamp = (b) => { let s = 0; for (let i = 0; i < 4; i++) s = s * 256 + b[i]; return (s + EPOCH) * 1000; };
  async function encrypt(header, keyIv, text) {
    const m = te.encode(text); if (!m.length || m.length > 4000) throw err('length');
    const ct = new Uint8Array(await cr.subtle.encrypt({ name: 'AES-GCM', iv: keyIv.iv, additionalData: header }, keyIv.key, pad(m)));
    return 'CFS2:' + enc62(cat(header, ct));
  }
  async function decrypt(header, ct, keyIv) {
    try { return unpad(new Uint8Array(await cr.subtle.decrypt({ name: 'AES-GCM', iv: keyIv.iv, additionalData: header }, keyIv.key, ct))); }
    catch (e) { throw err('auth'); }
  }
  async function ecdhBits(me, theirPub) {
    const priv = await cr.subtle.importKey('jwk', me.priv, ECDH, false, ['deriveBits']);
    return new Uint8Array(await cr.subtle.deriveBits({ name: 'ECDH', public: await impPub(theirPub) }, priv, 256));
  }

  /* ---------------- 2. Private (one contact) ---------------- */
  const pairCode = (me, name) => 'CFSK1:' + enc62(cat(unb64(me.pub), te.encode((name || '').slice(0, 40))));
  async function parsePair(text) {
    const m = /CFSK1:([0-9A-Za-z]+)/.exec(text); if (!m) throw err('format');
    const u = dec62(m[1]); if (u.length < 65 || u[0] !== 4) throw err('format');
    const pub = b64(u.slice(0, 65)); await impPub(pub).catch(() => { throw err('format'); });
    return { pub, name: new TextDecoder().decode(u.slice(65)), id: await kidOf(pub) };
  }
  async function safetyNumber(a, b) {
    const x = toHex(unb64(a)), y = toHex(unb64(b)), h = await sha(fromHex([x, y].sort().join('')));
    return (BigInt('0x' + toHex(h.slice(0, 16))) % 10n ** 30n).toString().padStart(30, '0').match(/.{5}/g).join(' ');
  }
  // header: ver(1)=2 | sender kid(2) | recipient kid(2) | seconds(4) | message id(8) = 17 bytes. Key and IV come from HKDF over the header.
  async function seal(me, contact, text) {
    const h = new Uint8Array(17); h[0] = 2; h.set(fromHex(me.kid).slice(0, 2), 1); h.set(fromHex(contact.id).slice(0, 2), 3); h.set(stamp(Date.now()), 5); h.set(rnd(8), 9);
    const info = 'confusius-v2|' + [me.kid, contact.id].sort().join('|');
    return encrypt(h, await hkdf44(await ecdhBits(me, contact.pub), h, info), text);
  }

  /* ---------------- 3. Shared key (anyone holding the key can read) ---------------- */
  const KA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // 32 symbols, no 0/O/1/I
  const newPhrase = () => Array.from(rnd(20), (b) => KA[b % 32]).join('').match(/.{4}/g).join('-'); // 100 bits
  const normPhrase = (p) => String(p).toUpperCase().replace(/[^A-Z0-9]/g, '');
  const masters = new Map();
  async function phraseKey(phrase) {
    const n = normPhrase(phrase); if (n.length < 16) throw err('format');
    if (!masters.has(n)) {
      const base = await cr.subtle.importKey('raw', te.encode(n), 'PBKDF2', false, ['deriveBits']);
      const master = new Uint8Array(await cr.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: te.encode('confusius/phrase/v1'), iterations: 200000 }, base, 256));
      masters.set(n, { master, id: toHex((await sha(cat(te.encode('confusius-kid|'), master))).slice(0, 4)) });
    }
    return masters.get(n);
  }
  // header: ver(1)=3 | key id(2) | seconds(4) | message id(8) = 15 bytes
  async function sealPhrase(phrase, text) {
    const k = await phraseKey(phrase), h = new Uint8Array(15); h[0] = 3; h.set(fromHex(k.id).slice(0, 2), 1); h.set(stamp(Date.now()), 3); h.set(rnd(8), 7);
    return encrypt(h, await hkdf44(k.master, h, 'confusius-v3|' + k.id), text);
  }

  /* ---------------- open any CFS2 envelope ---------------- */
  async function open(me, contacts, phrases, text) {
    const m = /CFS2:([0-9A-Za-z]+)/.exec(text || ''); if (!m) throw err('format');
    const u = dec62(m[1]); if (u.length < 17 + 16) throw err('format');
    if (u[0] === 2) {
      const hd = u.slice(0, 17), sk = toHex(u.slice(1, 3)), rk = toHex(u.slice(3, 5));
      if (!me || rk !== me.kid.slice(0, 4)) throw err('not_for_me');
      const cands = contacts.filter((c) => c.id.slice(0, 4) === sk); if (!cands.length) throw err('unknown_key');
      for (const c of cands) {
        try { const t = await decrypt(hd, u.slice(17), await hkdf44(await ecdhBits(me, c.pub), hd, 'confusius-v2|' + [me.kid, c.id].sort().join('|')));
          return { text: t, ts: unstamp(hd.slice(5, 9)), mid: toHex(hd.slice(9, 17)), kind: 'priv', contact: c }; } catch (e) { /* try next candidate */ }
      }
      throw err('auth');
    }
    if (u[0] === 3) {
      const hd = u.slice(0, 15), kid = toHex(u.slice(1, 3)), found = [];
      for (const p of phrases || []) { const k = await phraseKey(p.phrase).catch(() => null); if (k && k.id.slice(0, 4) === kid) found.push([p, k]); }
      if (!found.length) throw err('unknown_key');
      for (const [p, k] of found) {
        try { const t = await decrypt(hd, u.slice(15), await hkdf44(k.master, hd, 'confusius-v3|' + k.id));
          return { text: t, ts: unstamp(hd.slice(3, 7)), mid: toHex(hd.slice(7, 15)), kind: 'key', phrase: p }; } catch (e) { /* try next */ }
      }
      throw err('auth');
    }
    throw err('version');
  }
  root.Confusius = root.Confusius || {};
  root.Confusius.Anywhere = {
    disguise, reveal, newNonce, newIdentity, pairCode, parsePair, safetyNumber, seal, newPhrase, normPhrase, phraseKey, sealPhrase, open,
    hasEnvelope: (t) => /CFS2:[0-9A-Za-z]+/.test(t || ''), hasPair: (t) => /CFSK1:[0-9A-Za-z]+/.test(t || ''),
  };
})(typeof window !== 'undefined' ? window : globalThis);

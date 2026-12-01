(function () {
'use strict';
const { ObfuscatedText, applyRules } = Confusius;
const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const el = (h) => { const t = document.createElement('template'); t.innerHTML = h.trim(); return t.content.firstElementChild; };
const app = $('#app');
const ZN = ['Public', 'Personal', 'Confidential', 'Highly sensitive'];
const ZD = ['Always readable', 'Everyday private writing', 'Hidden from casual viewers', 'Hidden unless Full access'];
const ZS = ['Public', 'Personal', 'Confid.', 'Sensitive'];
const ZC = ['var(--t0)', 'var(--t1)', 'var(--t2)', 'var(--t3)'];
const sw = (z) => `<i class="sw z${z}"></i>`;
const PN = { default: 'Default', public: 'Public', private: 'Private', full: 'Full access' };
const PD = {
  default: 'Your normal view. Only Public text is readable; intensity applies.',
  public: 'For shared screens. Only Public text is readable.',
  private: 'For you alone. Public and Personal text are readable.',
  full: 'Everything readable. Returns to Default after the auto-conceal time.' };
const P = {
  back: '<path d="M15 18l-6-6 6-6"/>', eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  eyeoff: '<path d="M3 3l18 18"/><path d="M10.6 5.1A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.2 4.2M6.6 6.6A17 17 0 0 0 2 12s3.5 7 10 7a9.7 9.7 0 0 0 4.4-1"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/>',
  peek: '<circle cx="12" cy="12" r="10" stroke-dasharray="3 3"/><circle cx="12" cy="12" r="3"/>',
  zone: '<path d="M12 3l9 5-9 5-9-5 9-5z"/><path d="M3 13l9 5 9-5"/>', more: '<circle cx="5" cy="12" r="1.6" fill="currentColor"/><circle cx="12" cy="12" r="1.6" fill="currentColor"/><circle cx="19" cy="12" r="1.6" fill="currentColor"/>',
  undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>', redo: '<path d="M15 14l5-5-5-5"/><path d="M20 9H10a6 6 0 0 0 0 12h3"/>',
  shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6l8-3z"/>', monitor: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>', unlock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 7.5-2"/>',
  pen: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5z"/>', sliders: '<path d="M4 6h8M18 6h2M4 12h2M12 12h8M4 18h10M20 18h0"/><circle cx="15" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="18" r="2"/>',
  check: '<path d="M5 12l5 5L20 7"/>', help: '<circle cx="12" cy="12" r="10"/><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3M12 17h0"/>',
  msg: '<path d="M21 12a8 8 0 0 1-11.6 7.1L3 20l1-5.2A8 8 0 1 1 21 12z"/>', send: '<path d="M22 2L11 13"/><path d="M22 2l-7 20-4-9-9-4 20-7z"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2 21a7 7 0 0 1 14 0"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14a7 7 0 0 1 4 7"/>', user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  inbox: '<path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.5 5h13L22 12v6a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-6l3.5-7z"/>', alert: '<path d="M12 3l10 18H2L12 3z"/><path d="M12 10v5M12 18h0"/>',
  paste: '<rect x="6" y="5" width="12" height="16" rx="2"/><path d="M9 5V3h6v2"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', search: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/>', trash: '<path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/>',
  copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/>', shuffle: '<path d="M16 3h5v5M4 20L21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/>',
  wand: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3z"/>', timer: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2M9 2h6"/>',
  char: '<path d="M5 20L12 4l7 16M8 14h8"/>', sel: '<path d="M9 4H6v16h3M15 4h3v16h-3"/>', para: '<path d="M13 4v16M17 4v16M13 4H9a4 4 0 0 0 0 8h4"/>',
  sec: '<rect x="4" y="4" width="16" height="6" rx="1"/><rect x="4" y="14" width="16" height="6" rx="1"/>', doc: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4"/>' };
const ic = (n, s = 22) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[n]}</svg>`;
const ib = (id, n, label, cls = '', cap = '') => `<button id="${id}" class="${cls}" aria-label="${label}" title="${label}">${ic(n)}${cap ? `<span class="cap">${cap}</span>` : ''}</button>`;
const PI = { default: 'shield', public: 'monitor', private: 'lock', full: 'unlock' };
const SCOPES = [['char', 'Character', 'char'], ['sel', 'Selection', 'sel'], ['para', 'Paragraph', 'para'], ['sec', 'Section', 'sec'], ['all', 'Document', 'doc']];

const defaults = () => ({ mode: 'hybrid', intensity: 100, autoConceal: 0, concealOnLeave: true, autoLock: true, toured: false,
  profiles: { default: [1, 0, 0, 0], public: [1, 0, 0, 0], private: [1, 1, 0, 0], full: [1, 1, 1, 1] },
  rules: [
    { id: 'email', label: 'Email addresses', on: true, zone: 2 },
    { id: 'money', label: 'Numbers and money', on: true, zone: 2 },
    { id: 'names', label: 'Names (two capitalized words)', on: false, zone: 2 },
    { id: 'heading', label: 'Lines starting with #', on: false, zone: 1 },
    { id: 'words', label: 'My own words', on: false, zone: 3, words: '' }] });

/* ---------- storage + encrypted vault ---------- */
let S = null, key = null, meta = null, cur = null;
const enc = new TextEncoder(), dec = new TextDecoder();
const b64 = (u) => { let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode.apply(null, u.subarray(i, i + 8192)); return btoa(s); };
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const derive = async (pass, salt) => {
  const k = await crypto.subtle.importKey('raw', enc.encode(pass), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: 310000, hash: 'SHA-256' }, k, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
};
const saveMeta = () => localStorage.setItem('cfs:meta', JSON.stringify(meta));
async function flush() {
  if (!S) return;
  try {
    if (key) {
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(S)));
      localStorage.setItem('cfs:vault', JSON.stringify({ iv: b64(iv), ct: b64(new Uint8Array(ct)) }));
    } else localStorage.setItem('cfs:data', JSON.stringify(S));
  } catch (e) { toast('Could not save. Storage may be full.'); }
}
let pt, setStatus = () => {};
const persist = () => { clearTimeout(pt); setStatus(1); pt = setTimeout(async () => { await flush(); setStatus(0); }, 500); };

function toast(m, w) { const t = $('#toast'); t.textContent = m; t.className = 'on' + (w ? ' warn' : ''); clearTimeout(toast.t); toast.t = setTimeout(() => (t.className = ''), w ? 3200 : 1800); }
function sheet(title, html, mount) {
  const s = el(`<div class="scrim"><div class="sheet" role="dialog" aria-modal="true" aria-label="${esc(title)}"><h2>${esc(title)}</h2><div class="sb">${html}</div></div></div>`);
  const close = () => s.remove();
  s.addEventListener('pointerdown', (e) => { if (e.target === s) close(); });
  document.body.append(s); if (mount) mount($('.sb', s), close); return close;
}
const noFocusSteal = (root) => root.querySelectorAll('button').forEach((b) => { b.addEventListener('pointerdown', (e) => e.preventDefault()); b.addEventListener('contextmenu', (e) => e.preventDefault()); });

/* ---------- lock / welcome ---------- */
function showLock() {
  cur = null; S = null; key = null; Confusius.Messaging.reset();
  app.innerHTML = `<div class="lock"><div class="brand"><img src="assets/confusius-monogram.svg" alt=""><h1>Confusius</h1></div><label for="pp" class="sr">Passphrase</label><input id="pp" type="password" placeholder="Passphrase" autocomplete="off"><div class="err" id="er"></div>${ib('go', 'unlock', 'Unlock', 'primary')}</div>`;
  const go = async () => {
    $('#er').textContent = ''; $('#go').disabled = true;
    try {
      const v = JSON.parse(localStorage.getItem('cfs:vault'));
      const k = await derive($('#pp').value, unb64(meta.salt));
      const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(v.iv) }, k, unb64(v.ct));
      S = JSON.parse(dec.decode(pt)); key = k; showLibrary();
    } catch (e) { $('#er').textContent = 'Wrong passphrase'; $('#go').disabled = false; }
  };
  $('#go').onclick = go; $('#pp').onkeydown = (e) => { if (e.key === 'Enter') go(); };
}
function askPassphrase(done) {
  sheet('Vault', `<p class="hint">No recovery if you forget it. Min. 8 characters.</p>
    <input id="p1" type="password" placeholder="Passphrase" autocomplete="off"><input id="p2" type="password" placeholder="Repeat" autocomplete="off">
    <div class="err" id="er"></div>${ib('ok', 'lock', 'Turn on vault', 'primary')}`, (r, close) => {
    $('#ok', r).onclick = async () => {
      const a = $('#p1', r).value;
      if (a.length < 8) return ($('#er', r).textContent = 'Min. 8 characters');
      if (a !== $('#p2', r).value) return ($('#er', r).textContent = 'Passphrases differ');
      $('#ok', r).disabled = true;
      const salt = crypto.getRandomValues(new Uint8Array(16));
      key = await derive(a, salt); meta = { vault: true, salt: b64(salt) }; saveMeta();
      await flush(); localStorage.removeItem('cfs:data'); close(); toast('Vault on'); done ? done() : showLibrary();
    };
  });
}

/* ---------- library ---------- */
const maxZone = (zs) => { let m = -1; for (const c of zs || '') if (+c > m) m = +c; return m; };
function showLibrary() {
  if (cur) { saveNote(); cur = null; }
  setStatus = () => {};
  const badge = meta.vault ? `<button id="lk" class="badge ok" aria-label="Vault on. Tap to lock">${ic('lock', 16)}Encrypted</button>`
    : `<button id="nv" class="badge off" aria-label="Not encrypted. Open settings">${ic('unlock', 16)}Not encrypted</button>`;
  app.innerHTML = `<section class="lib"><div class="bar"><div class="brand"><img src="assets/confusius-monogram.svg" alt=""><h1>Confusius</h1></div><div class="acts">${badge}${ib('msgs', 'msg', 'Messages', 'ghost')}${ib('st', 'sliders', 'Settings', 'ghost')}</div></div>
    <div class="sbox">${ic('search', 18)}<input type="search" id="q" placeholder="Search" aria-label="Search notes"></div><div id="list"></div>
    ${ib('new', 'plus', 'New note', 'primary fab')}</section>`;
  const draw = () => {
    const q = $('#q').value.toLowerCase(), box = $('#list'); box.innerHTML = '';
    const items = S.notes.filter((n) => !q || n.title.toLowerCase().includes(q) || n.text.toLowerCase().includes(q)).sort((a, b) => b.updated - a.updated);
    if (!items.length) box.innerHTML = `<p class="empty">${ic(q ? 'search' : 'pen', 40)}</p>`;
    for (const n of items) {
      const p = new ObfuscatedText({ mode: S.settings.mode, intensity: 100 });
      p.setText(n.text.slice(0, 120), (n.zones || '').slice(0, 120));
      const mz = n.text ? maxZone(n.zones) : -1;
      const b = el(`<button class="card"><div class="top"><b>${esc(n.title || 'Untitled')}</b>${mz >= 0 ? `<span class="zl" aria-label="Most private zone: ${ZN[mz]}">${sw(mz)}${ZS[mz]}</span>` : ''}</div><span>${esc(p.display(S.settings.profiles.default, true, 0)) || '…'}</span></button>`);
      b.onclick = () => showEditor(n.id); box.append(b);
    }
  };
  $('#q').oninput = draw; draw();
  $('#new').onclick = () => { const n = { id: String(Date.now()), title: '', text: '', zones: '', profile: 'default', writeZone: 1, updated: Date.now() }; S.notes.push(n); persist(); showEditor(n.id); };
  $('#st').onclick = openSettings;
  $('#msgs').onclick = () => Confusius.Messaging.show();
  if ($('#nv')) $('#nv').onclick = openSettings;
  if ($('#lk')) $('#lk').onclick = async () => { await flush(); showLock(); };
  checkShared();
}

/* ---------- editor ---------- */
function warnCopy() { toast('Copied as plain text. Clipboard clears in 30s', true); clearTimeout(warnCopy.t); warnCopy.t = setTimeout(() => { try { navigator.clipboard.writeText(''); } catch (e) {} }, 30000); }
function tour() {
  const rows = [['peek', 'Peek', 'Hold to read, release to hide'], ['eye', 'Reveal', 'Show the scope'], ['eyeoff', 'Conceal', 'Hide the scope'], ['zone', 'Zone', 'Mark the scope as Public, Personal…'], ['more', 'More', 'Style, intensity, detect, copy'],
    ['sel', 'Scope', 'What Reveal and Conceal affect (highlighted)'], ['shield', 'View', 'Which zones are readable'], ['pen', 'Writing', 'Zone for new text'], ['eyeoff', 'Hide all', 'Instantly hide everything'], ['undo', 'Undo / Redo', '']];
  sheet('Icons', rows.map(([i, n, d]) => `<div class="tr">${ic(i, 22)}<b>${n}</b><span>${d}</span></div>`).join('') + `<div class="btns">${ib('okt', 'check', 'Got it', 'primary')}</div>`,
    (r, close) => { $('#okt', r).onclick = () => { S.settings.toured = true; persist(); close(); }; });
}
function showEditor(id) {
  const note = S.notes.find((n) => n.id === id); if (!note) return showLibrary();
  const doc = new ObfuscatedText({ mode: S.settings.mode, intensity: S.settings.intensity });
  doc.writeZone = note.writeZone ?? 1; doc.setText(note.text, note.zones);
  cur = { note, doc, scope: 'para', undo: [], redo: [], last: 0, fullUntil: 0, flash: null };
  app.innerHTML = `<section class="ed" data-view="${note.profile}"><button class="banner" id="bn" hidden aria-label="Full access is on. Tap to hide"></button>
    <div class="bar">${ib('bk', 'back', 'Back to notes', 'ghost')}<input class="title" id="tt" placeholder="Title" aria-label="Title"><span class="sv" id="sv" aria-label="Saved">${ic('check', 16)}</span>${ib('ha', 'eyeoff', 'Hide everything now')}</div>
    <div class="chips"><button id="pf"></button><button id="wz"></button><span class="sp"></span>${ib('un', 'undo', 'Undo')}${ib('re', 'redo', 'Redo')}</div>
    <div class="status" id="stt"></div>
    <div class="field"><div class="bd" id="bd" aria-hidden="true"></div><textarea id="ed" autocomplete="off" autocorrect="off" spellcheck="false" placeholder="Write…" aria-label="Note text"></textarea></div>
    <div class="legend" aria-hidden="true">${ZS.map((n, z) => `<span class="lg">${sw(z)}${n}</span>`).join('')}<span class="lg"><i class="sw rv"></i>Revealed</span></div>
    <div class="scope" role="group" aria-label="Scope">${SCOPES.map(([k, l, i]) => `<button data-s="${k}" aria-label="${l}" title="${l}" aria-pressed="${k === 'para'}">${ic(i, 20)}<span class="sn">${l}</span></button>`).join('')}</div>
    <div class="dock">${ib('pk', 'peek', 'Hold to peek', '', 'Peek')}${ib('rv', 'eye', 'Reveal', 'primary', 'Reveal')}${ib('cc', 'eyeoff', 'Conceal', '', 'Conceal')}${ib('zn', 'zone', 'Mark zone', '', 'Zone')}${ib('mr', 'more', 'More', '', 'More')}</div></section>`;
  const ed = $('#ed'), bd = $('#bd'), root = $('.ed'), bn = $('#bn'); $('#tt').value = note.title; cur.ed = ed;
  let shown = '';
  setStatus = (v) => { const s = $('#sv'); if (!s) return; s.className = 'sv' + (v ? ' busy' : ''); s.innerHTML = v ? '' : ic('check', 16); s.setAttribute('aria-label', v ? 'Saving' : 'Saved'); };
  const show = () => S.settings.profiles[note.profile];
  const snap = () => ({ t: doc.text, z: doc.zoneStr() });
  function rng() {
    const s = ed.selectionStart, e = ed.selectionEnd, t = doc.text, sc = cur.scope;
    if (sc === 'all') return [0, t.length];
    if (sc === 'para') return doc.paragraphRange(s);
    if (sc === 'sec') return doc.sectionRange(s);
    if (sc === 'char') return s !== e ? [s, e] : [Math.min(s, t.length - 1), Math.min(s, t.length - 1) + 1];
    return s !== e ? [s, e] : doc.wordRange(s);
  }
  function paint() { // backdrop: zone cues, revealed outline, scope preview, detection flash
    const now = Date.now(), [pa, pb] = rng(), n = shown.length, fl = cur.flash && cur.flash.end > now ? cur.flash.mask : null;
    const f = (i) => (i >= pa && i < pb ? 1 : 0) + (doc.revealed[i] > now ? 2 : 0) + (fl && fl[i] ? 4 : 0);
    let h = '', i = 0;
    while (i < n) { const z = doc.zone[i], k = f(i); let j = i + 1; while (j < n && doc.zone[j] === z && f(j) === k) j++;
      h += `<mark class="z${z}${k & 1 ? ' pv' : ''}${k & 2 ? ' r' : ''}${k & 4 ? ' fl' : ''}">${esc(shown.slice(i, j))}</mark>`; i = j; }
    bd.innerHTML = h + '\n'; bd.scrollTop = ed.scrollTop;
  }
  function status() {
    const now = Date.now(); let h = '', mx = 0;
    for (const v of doc.revealed) if (v > now && v !== Infinity && v > mx) mx = v;
    if (mx) h += `<span class="pill">${ic('timer', 14)}${Math.ceil((mx - now) / 1000)}s</span>`;
    if (note.profile === 'default' && S.settings.intensity < 100) h += `<span class="pill warn">${ic('eye', 14)}${100 - S.settings.intensity}% readable</span>`;
    if ($('#stt').innerHTML !== h) $('#stt').innerHTML = h;
    root.dataset.view = note.profile; const full = note.profile === 'full'; bn.hidden = !full;
    if (full) bn.innerHTML = `${ic('unlock', 18)}Full access${cur.fullUntil ? ' · ' + Math.max(0, Math.ceil((cur.fullUntil - now) / 1000)) + 's' : ''}${ic('eyeoff', 18)}`;
  }
  function render(a, b) {
    doc.intensity = S.settings.intensity;
    shown = doc.display(show(), note.profile === 'default', Date.now()); ed.value = shown;
    if (a != null) ed.setSelectionRange(a, b ?? a);
    paint(); status();
    $('#pf').innerHTML = ic(PI[note.profile], 18) + `<span>View: ${PN[note.profile]}</span>`; $('#pf').dataset.v = note.profile; $('#pf').setAttribute('aria-label', 'View: ' + PN[note.profile]);
    $('#wz').innerHTML = ic('pen', 18) + `<i class="sw z${doc.writeZone}"></i><span>Writing: ${ZS[doc.writeZone]}</span>`; $('#wz').setAttribute('aria-label', 'Writing in: ' + ZN[doc.writeZone]);
    $('#un').disabled = !cur.undo.length; $('#re').disabled = !cur.redo.length;
  }
  const keepSel = () => render(ed.selectionStart, ed.selectionEnd);
  cur.render = render; cur.paint = paint;
  function commit() { note.text = doc.text; note.zones = doc.zoneStr(); note.writeZone = doc.writeZone; note.updated = Date.now(); persist(); }
  saveNote = commit;
  function pushUndo(force) { const n = Date.now(); if (force || n - cur.last > 800) { cur.undo.push(snap()); if (cur.undo.length > 100) cur.undo.shift(); cur.redo = []; } cur.last = n; }
  function restore(s) { doc.setText(s.t, s.z); commit(); render(Math.min(ed.selectionStart, s.t.length)); }

  ed.addEventListener('input', () => { const p = ed.selectionStart; pushUndo(); doc.applyDisplayEdit(shown, ed.value); render(p); commit(); });
  ed.addEventListener('scroll', () => { bd.scrollTop = ed.scrollTop; });
  ed.addEventListener('copy', (e) => { const a = ed.selectionStart, b = ed.selectionEnd; if (a === b) return; e.clipboardData.setData('text/plain', doc.slice(a, b)); e.preventDefault(); warnCopy(); });
  ed.addEventListener('cut', (e) => { const a = ed.selectionStart, b = ed.selectionEnd; if (a === b) return; e.clipboardData.setData('text/plain', doc.slice(a, b)); e.preventDefault(); warnCopy(); pushUndo(true); doc.applyDisplayEdit(shown, shown.slice(0, a) + shown.slice(b)); render(a); commit(); });
  $('#tt').oninput = (e) => { note.title = e.target.value; note.updated = Date.now(); persist(); };
  $('#bk').onclick = showLibrary;
  $('#un').onclick = () => { if (cur.undo.length) { cur.redo.push(snap()); restore(cur.undo.pop()); } };
  $('#re').onclick = () => { if (cur.redo.length) { cur.undo.push(snap()); restore(cur.redo.pop()); } };
  document.querySelectorAll('.scope button').forEach((b) => (b.onclick = () => { cur.scope = b.dataset.s; document.querySelectorAll('.scope button').forEach((x) => x.setAttribute('aria-pressed', x === b)); paint(); }));
  noFocusSteal($('.dock')); noFocusSteal($('.scope')); noFocusSteal($('.chips'));

  const until = () => (S.settings.autoConceal ? Date.now() + S.settings.autoConceal * 1000 : Infinity);
  let armed = 0;
  $('#rv').onclick = () => {
    if (cur.scope === 'all' && doc.text.length && Date.now() >= armed) { // whole-document reveal needs a second tap
      armed = Date.now() + 3000; $('#rv').classList.add('arm'); toast('Tap again to reveal everything', true);
      setTimeout(() => { const r = $('#rv'); if (r) r.classList.remove('arm'); }, 3000); return; }
    armed = 0; $('#rv').classList.remove('arm'); const [a, b] = rng(); doc.setRevealed(a, b, until()); keepSel(); };
  $('#cc').onclick = () => { const [a, b] = rng(); doc.setRevealed(a, b, 0); keepSel(); };
  let peek = null;
  $('#pk').addEventListener('pointerdown', (e) => { e.currentTarget.setPointerCapture(e.pointerId); peek = rng(); doc.setRevealed(peek[0], peek[1], Infinity); root.classList.add('peeking'); $('#pk').classList.add('hold'); keepSel(); });
  const unpeek = () => { if (peek) { doc.setRevealed(peek[0], peek[1], 0); peek = null; root.classList.remove('peeking'); $('#pk').classList.remove('hold'); keepSel(); } };
  $('#pk').addEventListener('pointerup', unpeek); $('#pk').addEventListener('pointercancel', unpeek);
  $('#ha').onclick = () => { doc.clearReveals(); setProfile('default'); toast('Hidden'); };
  function setProfile(p) { note.profile = p; cur.fullUntil = p === 'full' && S.settings.autoConceal ? Date.now() + S.settings.autoConceal * 1000 : 0; persist(); keepSel(); }
  cur.setProfile = setProfile; bn.onclick = () => setProfile('default');

  $('#pf').onclick = () => sheet('View', `<div class="grid">${Object.keys(PN).map((k) => `<button class="tile" data-p="${k}" aria-pressed="${note.profile === k}">${ic(PI[k], 28)}<span>${PN[k]}</span></button>`).join('')}</div>`,
    (r, close) => r.querySelectorAll('.tile').forEach((b) => (b.onclick = () => { setProfile(b.dataset.p); close(); })));
  $('#wz').onclick = () => zoneSheet(false);
  $('#zn').onclick = () => zoneSheet(true);
  function zoneSheet(marking) {
    const [a, b] = rng();
    sheet(marking ? 'Mark as' : 'Write in', ZN.map((n, z) => `<button class="opt" data-z="${z}" aria-pressed="${!marking && doc.writeZone === z}">${sw(z)}${n}</button>`).join(''),
      (r, close) => r.querySelectorAll('.opt').forEach((o) => (o.onclick = () => {
        const z = +o.dataset.z; if (marking) { pushUndo(true); doc.setZone(a, b, z); commit(); } else { doc.writeZone = z; commit(); }
        keepSel(); close(); }))); }
  const MODES = [['symbols', '#@%', 'Symbols'], ['hybrid', 'X#p', 'Hybrid'], ['letters', 'XqP', 'Letters']];
  $('#mr').onclick = () => sheet('More', `
    <div class="grid3">${MODES.map(([k, g, l]) => `<button class="tile mono" data-m="${k}" aria-label="${l}" aria-pressed="${S.settings.mode === k}">${g}</button>`).join('')}</div>
    <div class="row">${ic('eyeoff', 20)}<input id="in" type="range" min="10" max="100" aria-label="Intensity"><b id="iv"></b></div>
    <div class="grid3"><button class="tile" id="sh">${ic('shuffle', 26)}<span>Shuffle</span></button><button class="tile" id="ap">${ic('wand', 26)}<span>Detect</span></button><button class="tile" id="co">${ic('copy', 26)}<span>Copy</span></button>
    <button class="tile" id="se">${ic('sliders', 26)}<span>Settings</span></button><button class="tile" id="gd">${ic('help', 26)}<span>Guide</span></button><button class="tile danger" id="dl">${ic('trash', 26)}<span>Delete</span></button></div>`,
    (r, close) => {
      $('#in', r).value = S.settings.intensity; $('#iv', r).textContent = S.settings.intensity + '%';
      r.querySelectorAll('[data-m]').forEach((b) => (b.onclick = () => { S.settings.mode = b.dataset.m; doc.setMode(b.dataset.m); persist(); keepSel(); r.querySelectorAll('[data-m]').forEach((x) => x.setAttribute('aria-pressed', x === b)); }));
      $('#in', r).oninput = (e) => { S.settings.intensity = +e.target.value; $('#iv', r).textContent = e.target.value + '%'; persist(); keepSel(); };
      $('#sh', r).onclick = () => { doc.randomize(); keepSel(); close(); };
      $('#ap', r).onclick = () => {
        pushUndo(true); const before = doc.zone.slice(), n = applyRules(doc, S.settings.rules);
        cur.flash = { mask: doc.zone.map((z, i) => z !== before[i]), end: Date.now() + 1200 };
        commit(); keepSel(); close(); toast(n ? n + ' found' : 'No matches'); };
      $('#co', r).onclick = async () => { try { await navigator.clipboard.writeText(doc.text); warnCopy(); } catch (e) { toast('Copy failed'); } close(); };
      $('#se', r).onclick = () => { close(); openSettings(); };
      $('#gd', r).onclick = () => { close(); tour(); };
      $('#dl', r).onclick = () => { if (confirm('Delete this note?')) { S.notes = S.notes.filter((n) => n !== note); cur = null; persist(); close(); showLibrary(); } };
    });
  cur.tick = () => {
    const now = Date.now();
    if (cur.fullUntil && now > cur.fullUntil) return setProfile('default');
    if (doc.expire(now)) return keepSel();
    if (cur.flash && cur.flash.end < now) { cur.flash = null; paint(); }
    status();
  };
  render(); ed.focus();
  if (!S.settings.toured) setTimeout(tour, 400);
}
let saveNote = () => {};
document.addEventListener('selectionchange', () => { if (cur && cur.paint && document.activeElement === cur.ed) cur.paint(); });

/* ---------- settings ---------- */
function openSettings() {
  const st = S.settings;
  sheet('Settings', `
  <div class="row"><span class="lab">${ic('timer', 20)}Auto-conceal</span><select id="ac" aria-label="Auto-conceal">${[0, 5, 15, 30, 60].map((v) => `<option value="${v}" ${st.autoConceal === v ? 'selected' : ''}>${v ? v + 's' : 'Off'}</option>`).join('')}</select></div>
  <label class="chk"><input type="checkbox" id="cl" ${st.concealOnLeave ? 'checked' : ''}><span class="lab">${ic('eyeoff', 20)}Hide on leaving app</span></label>
  <div class="row"><span class="lab">${ic('lock', 20)}Vault ${meta.vault ? 'on' : 'off'}</span>${meta.vault ? ib('lk', 'lock', 'Lock now') : ib('ev', 'plus', 'Turn on vault', 'primary')}</div>
  ${meta.vault ? `<label class="chk"><input type="checkbox" id="al" ${st.autoLock ? 'checked' : ''}><span class="lab">${ic('unlock', 20)}Lock on leaving app</span></label>` : '<p class="hint">Off: notes are stored unencrypted.</p>'}
  <table><tr><th></th><th>Public</th><th>Personal</th><th>Confid.</th><th>Sensitive</th></tr>
  ${Object.keys(PN).map((p) => `<tr><th>${ic(PI[p], 20)}<span class="sr">${PN[p]}</span></th>${[0, 1, 2, 3].map((z) => `<td><input type="checkbox" data-p="${p}" data-z="${z}" ${st.profiles[p][z] ? 'checked' : ''} aria-label="${PN[p]} view shows ${ZN[z]}"></td>`).join('')}</tr>`).join('')}</table>
  <h3>${ic('wand', 18)} Detect</h3>
  ${st.rules.map((r, i) => `<div class="row"><label class="chk"><input type="checkbox" data-r="${i}" data-k="on" ${r.on ? 'checked' : ''}>${r.label}</label><select data-r="${i}" data-k="zone" aria-label="Zone for ${r.label}">${ZN.map((n, z) => `<option value="${z}" ${r.zone === z ? 'selected' : ''}>${n}</option>`).join('')}</select></div>${r.id === 'words' ? `<input class="full" type="text" data-r="${i}" data-k="words" placeholder="word, word, …" value="${esc(r.words || '')}">` : ''}`).join('')}`,
  (r, close) => {
    r.addEventListener('change', (e) => {
      const t = e.target, d = t.dataset;
      if (d.p) st.profiles[d.p][+d.z] = t.checked ? 1 : 0;
      else if (d.r) st.rules[+d.r][d.k] = d.k === 'on' ? t.checked : d.k === 'zone' ? +t.value : t.value;
      else if (t.id === 'ac') st.autoConceal = +t.value;
      else if (t.id === 'cl') st.concealOnLeave = t.checked;
      else if (t.id === 'al') st.autoLock = t.checked;
      persist(); if (cur) cur.render($('#ed').selectionStart);
    });
    if ($('#ev', r)) $('#ev', r).onclick = () => { close(); askPassphrase(); };
    if ($('#lk', r)) $('#lk', r).onclick = async () => { close(); await flush(); showLock(); };
  });
}

/* ---------- messaging host ---------- */
async function copyText(t) { try { await navigator.clipboard.writeText(t); warnCopy(); } catch (e) { toast('Copy failed'); } }
const nat = () => { // native share + receive (see android/); null in a plain browser
  if (nat.p === undefined) { const C = window.Capacitor; nat.p = C && C.isNativePlatform && C.isNativePlatform() ? (C.registerPlugin ? C.registerPlugin('ConfusiusNative') : C.Plugins && C.Plugins.ConfusiusNative) : null; }
  return nat.p; };
async function checkShared() { const n = nat(); if (!n || !S) return; try { const r = await n.getPending(); if (r && r.text) Confusius.Messaging.handleShared(r.text); } catch (e) {} }
Confusius.Messaging.init({ S: () => S, meta: () => meta, persist, sheet, toast, ib, ic, el, esc, app, home: showLibrary, askPassphrase, copy: copyText, native: nat, noFocusSteal,
  leave: () => { if (cur) { saveNote(); cur = null; } } });

/* ---------- lifecycle ---------- */
setInterval(() => { if (cur && cur.tick) cur.tick(); }, 500);
document.addEventListener('visibilitychange', async () => {
  if (!document.hidden && S) { Confusius.Messaging.visible(); checkShared(); }
  if (!document.hidden || !S) return;
  Confusius.Messaging.hidden();
  if (S.settings.concealOnLeave && cur) { cur.doc.clearReveals(); cur.setProfile('default'); }
  if (meta.vault && S.settings.autoLock) { await flush(); showLock(); } else flush();
});

(function boot() {
  try { meta = JSON.parse(localStorage.getItem('cfs:meta')); } catch (e) {}
  if (meta && meta.vault) return showLock();
  const first = !meta; meta = meta || { vault: false };
  try { S = JSON.parse(localStorage.getItem('cfs:data')); } catch (e) {}
  if (!S) S = { notes: [], settings: defaults() };
  S.settings = Object.assign(defaults(), S.settings);
  if (first) { saveMeta(); }
  showLibrary();
  if (first) sheet('Welcome', `<img class="welcome-logo" src="assets/confusius-monogram.svg" alt="Confusius monogram"><div class="grid"><button class="tile primary" id="v" aria-label="Encrypt notes with a vault">${ic('lock', 30)}<span>Vault</span></button><button class="tile" id="s" aria-label="Start writing">${ic('pen', 30)}<span>Write</span></button></div>`,
    (r, close) => { $('#s', r).onclick = close; $('#v', r).onclick = () => { close(); askPassphrase(); }; });
})();
})();

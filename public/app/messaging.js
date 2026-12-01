/* Confusius Anywhere UI. Three modes: Disguise (anyone with Confusius can reveal), Private (one contact), Key (shared key).
   Crypto runs natively on Android (keys in the Android Keystore, shared with the keyboard) and in JavaScript elsewhere. */
(function (root) {
  'use strict';
  const A = root.Confusius.Anywhere, O = root.Confusius.ObfuscatedText;
  let H = null, B = null, c = null, v = null, hiddenT = 0;
  const $ = (s, r = document) => r.querySelector(s);
  const WHY = { format: 'Not a Confusius message. Copy the whole message, first and last words included', unknown_key: "From someone, or a key, you haven't added", not_for_me: 'Meant for a different key',
    auth: 'Altered, or the wrong key', version: 'Needs a newer Confusius', length: 'Message too long', novault: 'Turn on the vault first', self: 'That is your own code', kbd: 'Keyboard access is off', none: 'Set up first' };
  const M = () => { const S = H.S(); const m = S.msg = S.msg || {};
    m.contacts = m.contacts || []; m.inbox = m.inbox || []; m.seen = m.seen || []; m.phrases = m.phrases || []; if (m.retention === undefined) m.retention = 7; m.name = m.name || ''; return m; };
  const keepDays = () => (H.meta().vault ? M().retention : 0); // received text is only kept inside the encrypted vault
  const fmt = (t) => new Date(t).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' });
  const stop = () => { if (v && v.timer) clearInterval(v.timer); v = null; c = null; };
  const code = (e) => (e && (e.code || e.message)) || 'format';
  function prune() { const m = M(), d = keepDays(); if (!d) m.inbox = []; else { const cut = Date.now() - d * 864e5; m.inbox = m.inbox.filter((x) => x.recv > cut); } }

  /* ---------- backends ---------- */
  function jsBackend() { // browsers/desktop: keys live in the encrypted vault
    const needV = () => { if (!H.meta().vault) throw Object.assign(new Error('novault'), { code: 'novault' }); };
    const me = () => { const m = M(); if (!m.identity) throw Object.assign(new Error('none'), { code: 'none' }); return m.identity; };
    return {
      native: false,
      async ensure() { const m = M(); if (!m.identity) { needV(); m.identity = await A.newIdentity(); H.persist(); } return { kid: m.identity.kid }; },
      async contacts() { return M().contacts.map((k) => ({ id: k.id, name: k.name, verified: !!k.verified })); },
      async addContact(text, name) { await this.ensure(); const m = M(), p = await A.parsePair(text);
        if (p.id === m.identity.kid) throw Object.assign(new Error('self'), { code: 'self' });
        const nm = name || p.name || 'Contact', old = m.contacts.find((k) => k.id === p.id);
        if (old) old.name = nm; else m.contacts.push({ id: p.id, name: nm, pub: p.pub, verified: false }); H.persist(); return { id: p.id, name: nm }; },
      async setContact(id, patch) { const k = M().contacts.find((x) => x.id === id); if (k) Object.assign(k, patch); H.persist(); },
      async removeContact(id) { const m = M(); m.contacts = m.contacts.filter((x) => x.id !== id); H.persist(); },
      async pairCode(name) { await this.ensure(); M().name = name || ''; H.persist(); return A.pairCode(me(), name); },
      async safety(id) { const k = M().contacts.find((x) => x.id === id); return A.safetyNumber(me().pub, k.pub); },
      async phrases() { return M().phrases.map((p) => ({ id: p.id, name: p.name })); },
      async addPhrase(phrase, name) { needV(); const k = await A.phraseKey(phrase), m = M();
        if (!m.phrases.find((p) => p.id === k.id)) m.phrases.push({ id: k.id, name: name || 'Shared key', phrase }); H.persist(); return { id: k.id, name: name || 'Shared key', phrase }; },
      async newPhrase(name) { needV(); return this.addPhrase(A.newPhrase(), name); },
      async phraseText(id) { return M().phrases.find((p) => p.id === id).phrase; },
      async removePhrase(id) { const m = M(); m.phrases = m.phrases.filter((p) => p.id !== id); H.persist(); },
      async seal(kind, id, text) { const m = M(); return kind === 'priv' ? A.seal(me(), m.contacts.find((k) => k.id === id), text) : A.sealPhrase(m.phrases.find((p) => p.id === id).phrase, text); },
      async open(text) { const m = M(), r = await A.open(m.identity, m.contacts, m.phrases, text), replay = m.seen.includes(r.mid);
        if (!replay) { m.seen.push(r.mid); if (m.seen.length > 1000) m.seen.shift(); H.persist(); }
        return { text: r.text, ts: r.ts, mid: r.mid, kind: r.kind, cid: r.contact && r.contact.id, pid: r.phrase && r.phrase.id, label: (r.contact || r.phrase).name, replay }; },
      async rotate() { needV(); M().identity = await A.newIdentity(); H.persist(); },
      async kbd() { return null; }, async setKbd() {},
    };
  }
  function nativeBackend(N) { // Android: keys in the Keystore, same store the keyboard uses
    const w = (p) => p.catch((e) => { throw Object.assign(new Error(e && e.message), { code: (e && e.code) || (e && e.message) }); });
    return {
      native: true,
      ensure: () => w(N.identity({ create: true })),
      contacts: async () => (await w(N.contacts())).contacts,
      addContact: (text, name) => w(N.addContact({ code: text, name })),
      setContact: (id, patch) => w(N.setContact({ id, ...patch })),
      removeContact: (id) => w(N.removeContact({ id })),
      pairCode: async (name) => (await w(N.pairCode({ name }))).code,
      safety: async (id) => (await w(N.safety({ id }))).number,
      phrases: async () => (await w(N.phrases())).phrases,
      newPhrase: (name) => w(N.newPhrase({ name })),
      addPhrase: (phrase, name) => w(N.addPhrase({ phrase, name })),
      phraseText: async (id) => (await w(N.phraseText({ id }))).phrase,
      removePhrase: (id) => w(N.removePhrase({ id })),
      seal: async (kind, id, text) => (await w(N.seal({ kind, id, text }))).text,
      open: (text) => w(N.open({ text })),
      rotate: () => w(N.rotate()),
      kbd: async () => (await w(N.kbdAccess({}))).on, setKbd: (on) => w(N.kbdAccess({ set: true, on })),
    };
  }
  async function share(text) {
    const n = H.native();
    try { if (n) return await n.share({ text }); if (navigator.share) return await navigator.share({ text }); } catch (e) { return; }
    try { await navigator.clipboard.writeText(text); H.toast('Copied. Paste it into your app'); } catch (e) { H.toast('Could not share', true); }
  }
  function needVault() {
    H.sheet('Vault needed', `<p class="hint">Keys are kept in the encrypted vault on this device. Turn it on first.</p><div class="btns">${H.ib('nv', 'lock', 'Turn on vault', 'primary')}</div>`,
      (r, close) => { $('#nv', r).onclick = () => { close(); H.askPassphrase(() => show()); }; });
  }
  const problem = (e) => (code(e) === 'novault' ? needVault() : H.toast(WHY[code(e)] || 'Something went wrong', true));

  /* ---------- home ---------- */
  function show() {
    H.leave(); stop(); prune();
    const m = M();
    H.app.innerHTML = `<section class="lib"><div class="bar">${H.ib('mb', 'back', 'Back', 'ghost')}<h1>Messages</h1><div class="acts">${H.ib('mc', 'users', 'Contacts', 'ghost')}${H.ib('mk', 'shield', 'Shared keys', 'ghost')}${H.ib('ms', 'sliders', 'Message settings', 'ghost')}</div></div>
      <div class="grid4 pad"><button class="tile" id="m1">${H.ic('eyeoff', 26)}<span>Disguise</span></button><button class="tile" id="m2">${H.ic('lock', 26)}<span>Private</span></button><button class="tile" id="m3">${H.ic('shield', 26)}<span>Key</span></button><button class="tile" id="mx">${H.ic('inbox', 26)}<span>Open</span></button></div><div id="list"></div></section>`;
    const box = $('#list');
    if (!m.inbox.length) box.innerHTML = `<p class="empty">${H.ic('inbox', 40)}</p>`;
    for (const e of [...m.inbox].sort((a, b) => b.recv - a.recv)) {
      const p = new O({ mode: H.S().settings.mode }); p.setText(e.text.slice(0, 120));
      const b = H.el(`<button class="card"><div class="top"><b>${H.esc(e.label || 'Unknown')}</b><span class="zl">${fmt(e.ts)}</span></div><span>${H.esc(p.display([0, 0, 0, 0], false, 0))}</span></button>`);
      b.onclick = () => viewer(e); box.append(b);
    }
    $('#mb').onclick = () => H.home(); $('#m1').onclick = () => compose('dis'); $('#m2').onclick = () => compose('priv'); $('#m3').onclick = () => compose('key');
    $('#mx').onclick = () => openSheet(); $('#mc').onclick = () => contactsSheet(); $('#mk').onclick = () => keysSheet(); $('#ms').onclick = settingsSheet;
  }
  function openSheet(pre = '') {
    H.sheet('Open message', `<textarea id="pt" class="full tall" placeholder="Paste message">${H.esc(pre)}</textarea><div class="btns">${H.ib('pp', 'paste', 'Paste from clipboard')}${H.ib('go', 'unlock', 'Open', 'primary')}</div>`,
      (r, close) => {
        $('#pp', r).onclick = async () => { try { $('#pt', r).value = await navigator.clipboard.readText(); } catch (e) { H.toast('Paste manually'); } };
        $('#go', r).onclick = () => { const t = $('#pt', r).value; close(); handle(t); };
      });
  }
  async function handle(t) {
    if (A.hasEnvelope(t)) return openEnvelope(t);
    if (A.hasPair(t)) { show(); return addSheet(t); }
    const d = A.reveal(t); // disguised text has no marker: it is recognised by its built-in check
    if (d !== null) return viewer({ kind: 'dis', label: 'Disguised', text: d, ts: Date.now(), mid: null });
    fail('format');
  }
  function fail(why) {
    stop();
    H.app.innerHTML = `<section class="lib"><div class="bar">${H.ib('fb', 'back', 'Back', 'ghost')}<h1>Messages</h1></div><div class="failbox">${H.ic('alert', 44)}<p>Can't open this message</p><small>${WHY[why] || WHY.format}</small></div></section>`;
    $('#fb').onclick = show;
  }

  /* ---------- receive ---------- */
  async function openEnvelope(text) {
    let r; try { r = await B.open(text); } catch (e) { return fail(code(e)); }
    const m = M(), e = { mid: r.mid, kind: r.kind, cid: r.cid, pid: r.pid, label: r.label, ts: r.ts, recv: Date.now(), text: r.text };
    if (keepDays() && !m.inbox.find((x) => x.mid === r.mid)) { m.inbox.push(e); H.persist(); }
    viewer(e, { replay: r.replay });
  }
  async function viewer(e, o = {}) {
    stop(); H.leave();
    let verified = false;
    if (e.kind === 'priv') { try { verified = !!((await B.contacts()).find((k) => k.id === e.cid) || {}).verified; } catch (x) { /* badge only */ } }
    const doc = new O({ mode: H.S().settings.mode }); doc.setText(e.text); v = { doc };
    const badge = e.kind === 'priv' ? [verified ? 'check' : 'alert', verified ? 'Verified contact' : 'Not verified'] : e.kind === 'key' ? ['lock', 'Shared key'] : ['alert', 'Disguised. Anyone with Confusius can read this'];
    H.app.innerHTML = `<section class="ed"><div class="bar">${H.ib('vb', 'back', 'Back', 'ghost')}<div class="vt"><b>${H.esc(e.label || 'Unknown')}<span class="vb" aria-label="${badge[1]}">${H.ic(badge[0], 14)}</span></b><small>${fmt(e.ts)}${o.replay ? ' · Seen before' : ''}</small></div>${e.mid ? H.ib('vd', 'trash', 'Delete message') : ''}</div>
      <div class="field"><div id="vtx" class="msgbox"></div></div>
      <div class="dock">${H.ib('pk', 'peek', 'Hold to peek', '', 'Peek')}${H.ib('rv', 'eye', 'Reveal', 'primary', 'Reveal')}${H.ib('cc', 'eyeoff', 'Conceal', '', 'Conceal')}${H.ib('cp', 'copy', 'Copy original', '', 'Copy')}${H.ib('rp', 'send', 'Reply', '', 'Reply')}</div></section>`;
    const render = () => { const b = $('#vtx'); if (!b) { stop(); return; } doc.expire(Date.now()); b.textContent = doc.display([0, 0, 0, 0], false, Date.now()); };
    v.render = render; v.timer = setInterval(render, 500); render();
    const len = e.text.length, ac = H.S().settings.autoConceal;
    $('#vb').onclick = show;
    $('#rv').onclick = () => { doc.setRevealed(0, len, ac ? Date.now() + ac * 1000 : Infinity); render(); };
    $('#cc').onclick = () => { doc.clearReveals(); render(); };
    $('#pk').addEventListener('pointerdown', (ev) => { ev.currentTarget.setPointerCapture(ev.pointerId); doc.setRevealed(0, len, Infinity); render(); });
    const up = () => { doc.clearReveals(); render(); };
    $('#pk').addEventListener('pointerup', up); $('#pk').addEventListener('pointercancel', up);
    $('#pk').addEventListener('contextmenu', (ev) => ev.preventDefault());
    $('#cp').onclick = () => H.copy(e.text);
    $('#rp').onclick = () => compose(e.kind === 'priv' ? 'priv' : e.kind === 'key' ? 'key' : 'dis', e.cid || e.pid);
    if ($('#vd')) $('#vd').onclick = () => { if (confirm('Delete this message?')) { const m = M(); m.inbox = m.inbox.filter((x) => x.mid !== e.mid); H.persist(); show(); } };
  }

  /* ---------- compose ---------- */
  async function compose(mode, tid, pre = '') {
    stop(); H.leave();
    let targets = [];
    if (mode === 'priv') {
      try { await B.ensure(); targets = await B.contacts(); } catch (e) { return problem(e); }
      if (!targets.length) { H.toast('Add a contact first'); return contactsSheet(); }
    }
    if (mode === 'key') {
      try { targets = await B.phrases(); } catch (e) { return problem(e); }
      if (!targets.length) { H.toast('Add a shared key first'); return keysSheet(); }
    }
    c = { mode, tid: tid && targets.find((x) => x.id === tid) ? tid : targets[0] && targets[0].id, out: '', busy: false, seq: 0, nonce: A.newNonce() };
    const seg = [['dis', 'eyeoff', 'Disguise'], ['priv', 'lock', 'Private'], ['key', 'shield', 'Key']];
    H.app.innerHTML = `<section class="ed"><div class="bar">${H.ib('xb', 'back', 'Back', 'ghost')}<h1 class="ttl">Compose</h1>${H.ib('xc', 'trash', 'Clear')}</div>
      <div class="seg seg3" role="group" aria-label="Mode">${seg.map(([k, i, l]) => `<button data-k="${k}" aria-pressed="${k === mode}">${H.ic(i, 18)}${l}</button>`).join('')}</div>
      ${targets.length ? `<div class="chips" id="rc">${targets.map((k) => `<button data-c="${k.id}" aria-pressed="${k.id === c.tid}">${mode === 'priv' ? H.ic(k.verified ? 'check' : 'alert', 14) : ''}${H.esc(k.name)}</button>`).join('')}</div>` : ''}
      <textarea id="orig" class="ta" maxlength="1500" placeholder="Write…" aria-label="Original message" autocomplete="off" autocorrect="off" spellcheck="false"></textarea>
      <div class="pvw"><div class="ptag" id="pt"></div><div class="pvt" id="pv" aria-live="polite"></div></div>
      <div class="dock cdock">${H.ib('c1', 'copy', 'Copy original', '', 'Original')}${H.ib('c2', 'copy', 'Copy result', '', mode === 'dis' ? 'Disguised' : 'Encrypted')}${H.ib('c3', 'shuffle', 'Regenerate', '', 'Shuffle')}${H.ib('c4', 'send', 'Send', 'primary', 'Send')}</div></section>`;
    const ta = $('#orig'); ta.value = pre; H.noFocusSteal($('.cdock'));
    const target = () => targets.find((k) => k.id === c.tid);
    const paint = (s) => {
      $('#pv').textContent = s || ''; $('#pv').className = 'pvt' + (mode === 'dis' ? '' : ' env');
      $('#pt').innerHTML = mode === 'dis' ? `<span class="warn">${H.ic('alert', 14)}Disguised, not secret. Anyone with Confusius can read it</span>`
        : `<span class="ok">${H.ic('lock', 14)}Encrypted ${mode === 'priv' ? 'for ' : 'with '}${H.esc(target() ? target().name : '')}</span>`;
    };
    async function refresh() {
      const t = ta.value, seq = ++c.seq;
      if (!t) { c.out = ''; c.busy = false; return paint(''); }
      if (mode === 'dis') { c.out = A.disguise(t, c.nonce); return paint(c.out); }
      if (!c.tid) return paint('');
      c.busy = true;
      try { const s = await B.seal(mode, c.tid, t); if (seq !== c.seq) return; c.out = s; c.busy = false; paint(s); }
      catch (e) { if (seq !== c.seq) return; c.busy = false; c.out = ''; paint(''); H.toast(WHY[code(e)] || 'Could not encrypt', true); }
    }
    ta.oninput = () => { if (mode === 'dis') return refresh(); c.out = ''; c.busy = true; clearTimeout(c.dt); c.dt = setTimeout(refresh, 300); };
    $('#xb').onclick = show;
    $('#xc').onclick = () => { ta.value = ''; refresh(); };
    document.querySelectorAll('.seg button').forEach((b) => (b.onclick = () => compose(b.dataset.k, c.tid, ta.value)));
    document.querySelectorAll('#rc button').forEach((b) => (b.onclick = () => { c.tid = b.dataset.c; document.querySelectorAll('#rc button').forEach((x) => x.setAttribute('aria-pressed', x === b)); refresh(); }));
    $('#c1').onclick = () => ta.value && H.copy(ta.value);
    $('#c2').onclick = () => (c.out && !c.busy ? H.copy(c.out) : H.toast('Nothing to copy yet'));
    $('#c3').onclick = () => { if (mode === 'dis') c.nonce = A.newNonce(); refresh(); };
    $('#c4').onclick = () => (c.out && !c.busy ? share(c.out) : H.toast('Nothing to send yet')); // you still press send in the chosen app
    refresh(); ta.focus();
  }

  /* ---------- contacts ---------- */
  async function contactsSheet() {
    let cs = []; try { cs = await B.contacts(); } catch (e) { /* none yet */ }
    H.sheet('Contacts', `<div class="grid"><button class="tile" id="k1">${H.ic('user', 26)}<span>My code</span></button><button class="tile" id="k2">${H.ic('plus', 26)}<span>Add</span></button></div>
      ${cs.map((k) => `<button class="opt" data-id="${k.id}">${H.ic(k.verified ? 'check' : 'alert', 18)}&nbsp;${H.esc(k.name)}</button>`).join('')}`,
      (r, close) => {
        $('#k1', r).onclick = () => { close(); myCode(); }; $('#k2', r).onclick = () => { close(); addSheet(); };
        r.querySelectorAll('.opt').forEach((b) => (b.onclick = () => { close(); detail(b.dataset.id); }));
      });
  }
  async function myCode() {
    try { await B.ensure(); } catch (e) { return problem(e); }
    const m = M();
    H.sheet('My code', `<input class="full" id="nm" type="text" placeholder="Your name" maxlength="40" value="${H.esc(m.name)}"><div class="code" id="cd"></div><div class="btns">${H.ib('cs', 'send', 'Share', 'primary')}${H.ib('cx', 'copy', 'Copy')}</div><p class="hint">Send this to your contact, then compare safety numbers in person.</p>`,
      (r) => {
        const set = async () => { try { $('#cd', r).textContent = await B.pairCode(m.name); } catch (e) { problem(e); } }; set();
        $('#nm', r).oninput = (e) => { m.name = e.target.value; H.persist(); set(); };
        $('#cs', r).onclick = () => share($('#cd', r).textContent);
        $('#cx', r).onclick = async () => { try { await navigator.clipboard.writeText($('#cd', r).textContent); H.toast('Copied'); } catch (e) { H.toast('Copy failed'); } };
      });
  }
  async function addSheet(pre = '') {
    try { await B.ensure(); } catch (e) { return problem(e); }
    H.sheet('Add contact', `<textarea id="ac" class="full tall" placeholder="Paste their code">${H.esc(pre)}</textarea><input id="an" class="full" type="text" placeholder="Name" maxlength="40"><div class="err" id="ae"></div><div class="btns">${H.ib('ap', 'paste', 'Paste')}${H.ib('ao', 'check', 'Add', 'primary')}</div>`,
      (r, close) => {
        $('#ap', r).onclick = async () => { try { $('#ac', r).value = await navigator.clipboard.readText(); } catch (e) { H.toast('Paste manually'); } };
        $('#ao', r).onclick = async () => {
          try { const k = await B.addContact($('#ac', r).value, $('#an', r).value.trim()); close(); detail(k.id); }
          catch (e) { $('#ae', r).textContent = code(e) === 'self' ? WHY.self : 'Not a valid code'; }
        };
      });
  }
  async function detail(id) {
    let cs, sn; try { cs = await B.contacts(); sn = await B.safety(id); } catch (e) { return problem(e); }
    const k = cs.find((x) => x.id === id); if (!k) return;
    H.sheet(k.name, `<p class="hint">Safety number. It must match on ${H.esc(k.name)}'s screen.</p><div class="code">${sn}</div>
      <div class="grid3"><button class="tile" id="dv" aria-pressed="${!!k.verified}">${H.ic('check', 26)}<span>Verified</span></button><button class="tile" id="dm">${H.ic('lock', 26)}<span>Message</span></button><button class="tile danger" id="dr">${H.ic('trash', 26)}<span>Remove</span></button></div>`,
      (r, close) => {
        $('#dv', r).onclick = async (e) => { k.verified = !k.verified; await B.setContact(id, { verified: k.verified }); e.currentTarget.setAttribute('aria-pressed', k.verified); };
        $('#dm', r).onclick = () => { close(); compose('priv', id); };
        $('#dr', r).onclick = async () => { if (confirm('Remove this contact?')) { await B.removeContact(id); close(); } };
      });
  }

  /* ---------- shared keys ---------- */
  async function keysSheet() {
    let ps = []; try { ps = await B.phrases(); } catch (e) { /* none yet */ }
    H.sheet('Shared keys', `<p class="hint">Anyone holding a key can read its messages. Share it in person.</p><div class="grid"><button class="tile" id="n1">${H.ic('plus', 26)}<span>New key</span></button><button class="tile" id="n2">${H.ic('paste', 26)}<span>Add key</span></button></div>
      ${ps.map((p) => `<button class="opt" data-id="${p.id}">${H.ic('shield', 18)}&nbsp;${H.esc(p.name)}</button>`).join('')}`,
      (r, close) => {
        $('#n1', r).onclick = async () => { close(); try { keyDetail(await B.newPhrase('Shared key ' + (ps.length + 1))); } catch (e) { problem(e); } };
        $('#n2', r).onclick = () => { close(); addKey(); };
        r.querySelectorAll('.opt').forEach((b) => (b.onclick = async () => { close(); try { keyDetail({ id: b.dataset.id, name: b.textContent.trim(), phrase: await B.phraseText(b.dataset.id) }); } catch (e) { problem(e); } }));
      });
  }
  function addKey() {
    H.sheet('Add shared key', `<input class="full" id="kp" type="text" placeholder="XXXX-XXXX-XXXX-XXXX-XXXX" autocapitalize="characters" autocomplete="off"><input class="full" id="kn" type="text" placeholder="Name" maxlength="40"><div class="err" id="ke"></div>${H.ib('ka', 'check', 'Add', 'primary')}`,
      (r, close) => { $('#ka', r).onclick = async () => {
        try { const p = await B.addPhrase($('#kp', r).value, $('#kn', r).value.trim() || 'Shared key'); close(); keyDetail(p); }
        catch (e) { code(e) === 'novault' ? (close(), needVault()) : ($('#ke', r).textContent = 'Not a valid key'); } }; });
  }
  function keyDetail(p) {
    H.sheet(p.name, `<div class="code" id="kc">${H.esc(p.phrase)}</div><p class="hint">Anyone with this key can read and write messages for it.</p>
      <div class="btns">${H.ib('ks', 'send', 'Share', 'primary')}${H.ib('kc2', 'copy', 'Copy')}${H.ib('km', 'shield', 'Message')}${H.ib('kr', 'trash', 'Remove')}</div>`,
      (r, close) => {
        $('#ks', r).onclick = () => share(p.phrase); $('#kc2', r).onclick = () => H.copy(p.phrase);
        $('#km', r).onclick = () => { close(); compose('key', p.id); };
        $('#kr', r).onclick = async () => { if (confirm('Remove this key? Its messages can no longer be opened.')) { await B.removePhrase(p.id); close(); } };
      });
  }

  /* ---------- settings ---------- */
  async function settingsSheet() {
    const m = M(), vault = H.meta().vault; let kbd = null; try { kbd = await B.kbd(); } catch (e) { /* not native */ }
    H.sheet('Message settings', `<div class="row"><span class="lab">${H.ic('timer', 20)}Keep received</span><select id="rt" aria-label="Keep received messages" ${vault ? '' : 'disabled'}>${[[0, 'Never'], [1, '1 day'], [7, '7 days'], [30, '30 days']].map(([n, l]) => `<option value="${n}" ${(vault ? m.retention : 0) === n ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
      ${vault ? '' : '<p class="hint">Received messages are kept only when the vault is on.</p>'}
      <div class="grid3">${kbd === null ? '' : `<button class="tile" id="kb" aria-pressed="${!!kbd}">${H.ic('lock', 26)}<span>Keyboard keys</span></button>`}<button class="tile" id="rk">${H.ic('shuffle', 26)}<span>New keys</span></button><button class="tile danger" id="ci">${H.ic('trash', 26)}<span>Clear inbox</span></button></div>
      <p class="hint">Keyboard keys: lets the Confusius keyboard encrypt and reveal while your phone is unlocked, without your passphrase. New keys: contacts must add your new code; messages sent to your old key can no longer be opened.</p>`,
      (r, close) => {
        $('#rt', r).onchange = (e) => { m.retention = +e.target.value; prune(); H.persist(); };
        if ($('#kb', r)) $('#kb', r).onclick = async (e) => { kbd = !kbd; await B.setKbd(kbd); e.currentTarget.setAttribute('aria-pressed', kbd); H.toast(kbd ? 'Keyboard can use your keys' : 'Keyboard access off'); };
        $('#rk', r).onclick = async () => { if (confirm('Create new keys?')) { try { await B.rotate(); close(); H.toast('New keys. Share your new code'); } catch (e) { close(); problem(e); } } };
        $('#ci', r).onclick = () => { if (confirm('Clear all received messages?')) { m.inbox = []; H.persist(); close(); show(); } };
      });
  }

  /* ---------- hooks used by app.js ---------- */
  function clearComposer() { const t = $('#orig'); if (c && t) { t.value = ''; c.out = ''; const p = $('#pv'); if (p) p.textContent = ''; } }
  root.Confusius.Messaging = {
    init: (h) => { H = h; B = H.native() ? nativeBackend(H.native()) : jsBackend(); }, show,
    handleShared: (t) => { H.leave(); stop(); handle(String(t)); },
    hidden: () => { if (v) { v.doc.clearReveals(); v.render(); } if (c) { clearTimeout(hiddenT); hiddenT = setTimeout(clearComposer, 120000); } },
    visible: () => clearTimeout(hiddenT),
    reset: () => { stop(); clearTimeout(hiddenT); },
  };
})(typeof window !== 'undefined' ? window : globalThis);

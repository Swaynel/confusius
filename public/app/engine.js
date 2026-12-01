/* Confusius engine: UI-independent. Display length always equals text length (1:1),
   so edits are mapped back to the model by diffing the displayed string. */
(function (root) {
  const SYM = '#@!%&*+=?$~^<>/\\|';
  const LET = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const pick = (s) => s[Math.floor(Math.random() * s.length)];
  const keep = (c) => /[\s.,;:!?'"()\[\]{}\-–—]/.test(c);
  // Zones: 0 Public, 1 Personal, 2 Confidential, 3 Highly sensitive

  class ObfuscatedText {
    constructor(o = {}) {
      this.mode = o.mode || 'hybrid';
      this.intensity = o.intensity ?? 100;
      this.writeZone = 1;
      this.symbols = o.symbols || SYM;                       // disguise symbol set (platform-safe sets supported)
      this.keep = o.keep ? (c) => o.keep.test(c) : keep;     // characters left readable
      this.text = ''; this.disguise = []; this.rank = []; this.zone = [];
      this.revealed = []; // 0 = concealed, Infinity = revealed, or an expiry timestamp (ms)
    }
    _gen() {
      if (this.mode === 'symbols') return pick(this.symbols);
      if (this.mode === 'letters') return pick(LET);
      return Math.random() < 0.4 ? pick(this.symbols) : pick(LET);
    }
    _fill(n, z) {
      return {
        d: Array.from({ length: n }, () => this._gen()),
        r: Array.from({ length: n }, () => Math.random() * 100),
        z: Array.from({ length: n }, () => z),
        v: new Array(n).fill(0),
      };
    }
    setText(t, zones) {
      this.text = t;
      const f = this._fill(t.length, this.writeZone);
      this.disguise = f.d; this.rank = f.r; this.revealed = f.v;
      this.zone = f.z.map((_, i) => (zones && zones[i] !== undefined ? +zones[i] : this.writeZone));
    }
    zoneStr() { return this.zone.join(''); }
    randomize() { this.disguise = this.disguise.map(() => this._gen()); }
    setMode(m) { this.mode = m; this.randomize(); }
    /* show: [bool x4] zones readable in this view; useIntensity: only the Default view lets some text through */
    display(show, useIntensity, now) {
      let out = '';
      for (let i = 0; i < this.text.length; i++) {
        const c = this.text[i];
        const open = this.keep(c) || this.revealed[i] > now || show[this.zone[i]] ||
          (useIntensity && this.rank[i] >= this.intensity);
        out += open ? c : this.disguise[i];
      }
      return out;
    }
    expire(now) { let ch = false;
      for (let i = 0; i < this.revealed.length; i++) { const v = this.revealed[i]; if (v > 0 && v !== Infinity && v <= now) { this.revealed[i] = 0; ch = true; } }
      return ch; }
    clearReveals() { this.revealed.fill(0); }
    applyDisplayEdit(prev, next) {
      let p = 0; const max = Math.min(prev.length, next.length);
      while (p < max && prev[p] === next[p]) p++;
      let s = 0;
      while (s < max - p && prev[prev.length - 1 - s] === next[next.length - 1 - s]) s++;
      const ins = next.slice(p, next.length - s), del = prev.length - s - p;
      const f = this._fill(ins.length, this.writeZone);
      this.text = this.text.slice(0, p) + ins + this.text.slice(p + del);
      this.disguise.splice(p, del, ...f.d); this.rank.splice(p, del, ...f.r);
      this.zone.splice(p, del, ...f.z); this.revealed.splice(p, del, ...f.v);
    }
    setRevealed(a, b, until) { for (let i = Math.max(0, a); i < Math.min(b, this.text.length); i++) this.revealed[i] = until; }
    setZone(a, b, z) { for (let i = Math.max(0, a); i < Math.min(b, this.text.length); i++) this.zone[i] = z; }
    paragraphRange(pos) {
      const a = this.text.lastIndexOf('\n', pos - 1) + 1;
      let b = this.text.indexOf('\n', pos); if (b < 0) b = this.text.length;
      return [a, b];
    }
    sectionRange(pos) {
      const t = this.text;
      let a = t.lastIndexOf('\n\n', pos - 1); a = a < 0 ? 0 : a + 2;
      let b = t.indexOf('\n\n', pos); if (b < 0) b = t.length;
      return [a, b];
    }
    wordRange(pos) {
      const t = this.text; let a = pos, b = pos;
      while (a > 0 && !/\s/.test(t[a - 1])) a--;
      while (b < t.length && !/\s/.test(t[b])) b++;
      return a === b ? [pos, pos + 1] : [a, b];
    }
    slice(a, b) { return this.text.slice(a, b); }
  }

  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const PATTERNS = {
    email: () => /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g,
    money: () => /[$€£]?\d[\d,]*(?:\.\d+)?%?/g,
    names: () => /\b[A-Z][a-z]+(?:\s[A-Z][a-z]+)+\b/g,
    heading: () => /^#.*$/gm,
  };
  /* Context-aware rules: raise matching text to the rule's zone (never lowers a zone). */
  function applyRules(doc, rules) {
    let n = 0;
    for (const r of rules) {
      if (!r.on) continue;
      let re = PATTERNS[r.id] && PATTERNS[r.id]();
      if (r.id === 'words') {
        const w = (r.words || '').split(',').map((x) => x.trim()).filter(Boolean);
        if (!w.length) continue;
        re = new RegExp('(?:' + w.map(esc).join('|') + ')', 'gi');
      }
      if (!re) continue;
      let m;
      while ((m = re.exec(doc.text))) {
        if (!m[0].length) { re.lastIndex++; continue; }
        for (let i = m.index; i < m.index + m[0].length; i++) if (doc.zone[i] < r.zone) doc.zone[i] = r.zone;
        n++;
      }
    }
    return n;
  }
  root.Confusius = { ObfuscatedText, applyRules };
})(typeof window !== 'undefined' ? window : globalThis);

package com.confusius.app;

import android.content.Context;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONObject;

/** Shared by the app (via ConfusiusNative) and the keyboard: keys, contacts and shared keys in the Keystore-backed store, plus seal/open. */
final class Messenger {
    private static Messenger inst;
    static synchronized Messenger get(Context c) { if (inst == null) inst = new Messenger(c.getApplicationContext()); return inst; }

    private final SecureStore store;
    private ConfusiusCrypto.Identity idCache;
    private Messenger(Context c) { store = new SecureStore(c); }

    static final class Result { ConfusiusCrypto.Opened o; String label; boolean replay; }

    /** Drops decrypted data (keyboard calls this whenever it closes). The next call reloads from the Keystore. */
    synchronized void lock() { store.drop(); idCache = null; }

    /* ---------- identity ---------- */
    synchronized ConfusiusCrypto.Identity identity(boolean create) throws Exception {
        if (idCache != null) return idCache;
        JSONObject d = store.load();
        if (d.has("identity")) {
            JSONObject i = d.getJSONObject("identity");
            idCache = ConfusiusCrypto.identityFromPkcs8(ConfusiusCrypto.unhex(i.getString("pub")), ConfusiusCrypto.unhex(i.getString("priv")));
            return idCache;
        }
        if (!create) return null;
        ConfusiusCrypto.Identity id = ConfusiusCrypto.newIdentity();
        JSONObject i = new JSONObject();
        i.put("pub", ConfusiusCrypto.hex(id.pub));
        i.put("priv", ConfusiusCrypto.hex(id.priv.getEncoded()));
        d.put("identity", i);
        store.save();
        idCache = id;
        return id;
    }

    synchronized void rotate() throws Exception { store.load().remove("identity"); idCache = null; identity(true); }

    /* ---------- contacts ---------- */
    synchronized List<ConfusiusCrypto.Contact> contacts() throws Exception {
        List<ConfusiusCrypto.Contact> out = new ArrayList<>();
        JSONArray a = store.load().optJSONArray("contacts");
        for (int i = 0; a != null && i < a.length(); i++) {
            JSONObject o = a.getJSONObject(i);
            out.add(new ConfusiusCrypto.Contact(o.getString("id"), o.getString("name"), ConfusiusCrypto.unhex(o.getString("pub")), o.optBoolean("verified")));
        }
        return out;
    }

    private void putContacts(List<ConfusiusCrypto.Contact> list) throws Exception {
        JSONArray a = new JSONArray();
        for (ConfusiusCrypto.Contact c : list) {
            JSONObject o = new JSONObject();
            o.put("id", c.id); o.put("name", c.name); o.put("pub", ConfusiusCrypto.hex(c.pub)); o.put("verified", c.verified);
            a.put(o);
        }
        store.load().put("contacts", a);
        store.save();
    }

    synchronized ConfusiusCrypto.Contact addContact(String code, String name) throws Exception {
        ConfusiusCrypto.Contact p = ConfusiusCrypto.parsePair(code);
        if (p.id.equals(identity(true).kid)) throw new ConfusiusCrypto.Fail("self");
        List<ConfusiusCrypto.Contact> list = contacts();
        String nm = name != null && !name.isEmpty() ? name : (p.name.isEmpty() ? "Contact" : p.name);
        ConfusiusCrypto.Contact found = null;
        for (ConfusiusCrypto.Contact c : list) if (c.id.equals(p.id)) found = c;
        if (found != null) found.name = nm; else { p.name = nm; list.add(p); found = p; }
        putContacts(list);
        return found;
    }

    synchronized void setContact(String id, Boolean verified, String name) throws Exception {
        List<ConfusiusCrypto.Contact> list = contacts();
        for (ConfusiusCrypto.Contact c : list) if (c.id.equals(id)) { if (verified != null) c.verified = verified; if (name != null && !name.isEmpty()) c.name = name; }
        putContacts(list);
    }

    synchronized void removeContact(String id) throws Exception {
        List<ConfusiusCrypto.Contact> list = contacts(), keep = new ArrayList<>();
        for (ConfusiusCrypto.Contact c : list) if (!c.id.equals(id)) keep.add(c);
        putContacts(keep);
    }

    synchronized String pairCode(String name) throws Exception { return ConfusiusCrypto.pairCode(identity(true), name); }

    synchronized String safety(String id) throws Exception {
        for (ConfusiusCrypto.Contact c : contacts()) if (c.id.equals(id)) return ConfusiusCrypto.safetyNumber(identity(true).pub, c.pub);
        throw new ConfusiusCrypto.Fail("unknown_key");
    }

    /* ---------- shared keys ---------- */
    synchronized List<ConfusiusCrypto.Phrase> phrases() throws Exception {
        List<ConfusiusCrypto.Phrase> out = new ArrayList<>();
        JSONArray a = store.load().optJSONArray("phrases");
        for (int i = 0; a != null && i < a.length(); i++) {
            JSONObject o = a.getJSONObject(i);
            out.add(new ConfusiusCrypto.Phrase(o.getString("id"), o.getString("name"), o.getString("phrase")));
        }
        return out;
    }

    private static String format(String phrase) {
        String n = ConfusiusCrypto.normPhrase(phrase);
        StringBuilder s = new StringBuilder();
        for (int i = 0; i < n.length(); i++) { if (i > 0 && i % 4 == 0) s.append('-'); s.append(n.charAt(i)); }
        return s.toString();
    }

    /** Derives the key first (about 0.3 s of PBKDF2) so other calls are not blocked while it runs. */
    ConfusiusCrypto.Phrase addPhrase(String phrase, String name) throws Exception {
        ConfusiusCrypto.PhraseKey k = ConfusiusCrypto.phraseKey(phrase);
        synchronized (this) {
            List<ConfusiusCrypto.Phrase> list = phrases();
            for (ConfusiusCrypto.Phrase p : list) if (p.id.equals(k.id)) return p;
            ConfusiusCrypto.Phrase np = new ConfusiusCrypto.Phrase(k.id, name == null || name.isEmpty() ? "Shared key" : name, format(phrase));
            list.add(np);
            JSONArray a = new JSONArray();
            for (ConfusiusCrypto.Phrase p : list) { JSONObject o = new JSONObject(); o.put("id", p.id); o.put("name", p.name); o.put("phrase", p.phrase); a.put(o); }
            store.load().put("phrases", a);
            store.save();
            return np;
        }
    }

    ConfusiusCrypto.Phrase newPhrase(String name) throws Exception { return addPhrase(ConfusiusCrypto.newPhrase(), name); }

    synchronized void removePhrase(String id) throws Exception {
        JSONArray a = new JSONArray();
        for (ConfusiusCrypto.Phrase p : phrases()) if (!p.id.equals(id)) { JSONObject o = new JSONObject(); o.put("id", p.id); o.put("name", p.name); o.put("phrase", p.phrase); a.put(o); }
        store.load().put("phrases", a);
        store.save();
    }

    synchronized String phraseText(String id) throws Exception {
        for (ConfusiusCrypto.Phrase p : phrases()) if (p.id.equals(id)) return p.phrase;
        throw new ConfusiusCrypto.Fail("unknown_key");
    }

    /* ---------- messages ---------- */
    String seal(String kind, String id, String text) throws Exception {
        if ("priv".equals(kind)) {
            ConfusiusCrypto.Identity me; ConfusiusCrypto.Contact target = null;
            synchronized (this) {
                me = identity(false);
                for (ConfusiusCrypto.Contact c : contacts()) if (c.id.equals(id)) target = c;
            }
            if (me == null) throw new ConfusiusCrypto.Fail("none");
            if (target == null) throw new ConfusiusCrypto.Fail("unknown_key");
            return ConfusiusCrypto.seal(me, target, text);
        }
        return ConfusiusCrypto.sealPhrase(phraseText(id), text);
    }

    /** Opens a private or shared-key message. A message id seen before is flagged (replay), not blocked: re-reading is legitimate. */
    Result open(String text) throws Exception {
        ConfusiusCrypto.Identity me; List<ConfusiusCrypto.Contact> cs; List<ConfusiusCrypto.Phrase> ps;
        synchronized (this) { me = identity(false); cs = contacts(); ps = phrases(); }
        Result r = new Result();
        r.o = ConfusiusCrypto.open(me, cs, ps, text);
        synchronized (this) {
            JSONObject d = store.load();
            JSONArray seen = d.optJSONArray("seen");
            if (seen == null) seen = new JSONArray();
            for (int i = 0; i < seen.length(); i++) if (r.o.mid.equals(seen.getString(i))) r.replay = true;
            if (!r.replay) {
                seen.put(r.o.mid);
                while (seen.length() > 1000) seen.remove(0);
                d.put("seen", seen);
                store.save();
            }
        }
        r.label = "Unknown";
        for (ConfusiusCrypto.Contact c : cs) if (c.id.equals(r.o.contactId)) r.label = c.name;
        if (r.o.phrase != null) r.label = r.o.phrase.name;
        return r;
    }

    /* ---------- keyboard access (opt-out) ---------- */
    synchronized boolean kbd() throws Exception { return store.load().optBoolean("kbd", true); }
    synchronized void setKbd(boolean on) throws Exception { store.load().put("kbd", on); store.save(); }
}

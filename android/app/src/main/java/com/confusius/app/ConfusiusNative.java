package com.confusius.app;

import android.content.Intent;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.List;

/** Bridge between the web app and the Keystore-backed Messenger, plus share-in/share-out. The keyboard uses Messenger directly. */
@CapacitorPlugin(name = "ConfusiusNative")
public class ConfusiusNative extends Plugin {
    public static volatile String pending = null;

    private Messenger m() { return Messenger.get(getContext()); }

    private static void fail(PluginCall call, Exception e) {
        String code = e instanceof ConfusiusCrypto.Fail ? ((ConfusiusCrypto.Fail) e).code : "error";
        call.reject(code, code);
    }

    private static JSObject contact(ConfusiusCrypto.Contact c) throws Exception {
        JSObject o = new JSObject(); o.put("id", c.id); o.put("name", c.name); o.put("verified", c.verified); return o;
    }

    private static JSObject phrase(ConfusiusCrypto.Phrase p, boolean withText) throws Exception {
        JSObject o = new JSObject(); o.put("id", p.id); o.put("name", p.name); if (withText) o.put("phrase", p.phrase); return o;
    }

    /* share in / out */
    @PluginMethod
    public void getPending(PluginCall call) {
        String t = pending; pending = null;
        JSObject r = new JSObject(); r.put("text", t == null ? "" : t); call.resolve(r);
    }

    @PluginMethod
    public void share(PluginCall call) {
        String t = call.getString("text");
        if (t == null || t.isEmpty()) { call.reject("empty", "empty"); return; }
        Intent i = new Intent(Intent.ACTION_SEND);
        i.setType("text/plain");
        i.putExtra(Intent.EXTRA_TEXT, t);
        getActivity().startActivity(Intent.createChooser(i, null));
        call.resolve();
    }

    /* identity */
    @PluginMethod
    public void identity(PluginCall call) {
        try {
            ConfusiusCrypto.Identity id = m().identity(Boolean.TRUE.equals(call.getBoolean("create", false)));
            JSObject r = new JSObject(); r.put("exists", id != null); r.put("kid", id == null ? "" : id.kid); call.resolve(r);
        } catch (Exception e) { fail(call, e); }
    }

    @PluginMethod
    public void rotate(PluginCall call) { try { m().rotate(); call.resolve(); } catch (Exception e) { fail(call, e); } }

    /* contacts */
    @PluginMethod
    public void contacts(PluginCall call) {
        try {
            JSArray a = new JSArray();
            for (ConfusiusCrypto.Contact c : m().contacts()) a.put(contact(c));
            JSObject r = new JSObject(); r.put("contacts", a); call.resolve(r);
        } catch (Exception e) { fail(call, e); }
    }

    @PluginMethod
    public void addContact(PluginCall call) {
        try { call.resolve(contact(m().addContact(call.getString("code", ""), call.getString("name", "")))); } catch (Exception e) { fail(call, e); }
    }

    @PluginMethod
    public void setContact(PluginCall call) {
        try { m().setContact(call.getString("id"), call.getBoolean("verified"), call.getString("name")); call.resolve(); } catch (Exception e) { fail(call, e); }
    }

    @PluginMethod
    public void removeContact(PluginCall call) { try { m().removeContact(call.getString("id")); call.resolve(); } catch (Exception e) { fail(call, e); } }

    @PluginMethod
    public void pairCode(PluginCall call) {
        try { JSObject r = new JSObject(); r.put("code", m().pairCode(call.getString("name", ""))); call.resolve(r); } catch (Exception e) { fail(call, e); }
    }

    @PluginMethod
    public void safety(PluginCall call) {
        try { JSObject r = new JSObject(); r.put("number", m().safety(call.getString("id"))); call.resolve(r); } catch (Exception e) { fail(call, e); }
    }

    /* shared keys */
    @PluginMethod
    public void phrases(PluginCall call) {
        try {
            JSArray a = new JSArray();
            for (ConfusiusCrypto.Phrase p : m().phrases()) a.put(phrase(p, false));
            JSObject r = new JSObject(); r.put("phrases", a); call.resolve(r);
        } catch (Exception e) { fail(call, e); }
    }

    @PluginMethod
    public void newPhrase(PluginCall call) { try { call.resolve(phrase(m().newPhrase(call.getString("name", "")), true)); } catch (Exception e) { fail(call, e); } }

    @PluginMethod
    public void addPhrase(PluginCall call) {
        try { call.resolve(phrase(m().addPhrase(call.getString("phrase", ""), call.getString("name", "")), true)); } catch (Exception e) { fail(call, e); }
    }

    @PluginMethod
    public void phraseText(PluginCall call) {
        try { JSObject r = new JSObject(); r.put("phrase", m().phraseText(call.getString("id"))); call.resolve(r); } catch (Exception e) { fail(call, e); }
    }

    @PluginMethod
    public void removePhrase(PluginCall call) { try { m().removePhrase(call.getString("id")); call.resolve(); } catch (Exception e) { fail(call, e); } }

    /* messages */
    @PluginMethod
    public void seal(PluginCall call) {
        try { JSObject r = new JSObject(); r.put("text", m().seal(call.getString("kind", "priv"), call.getString("id"), call.getString("text", ""))); call.resolve(r); }
        catch (Exception e) { fail(call, e); }
    }

    @PluginMethod
    public void open(PluginCall call) {
        try {
            Messenger.Result x = m().open(call.getString("text", ""));
            JSObject r = new JSObject();
            r.put("text", x.o.text); r.put("ts", x.o.ts); r.put("mid", x.o.mid); r.put("kind", x.o.kind);
            r.put("cid", x.o.contactId == null ? "" : x.o.contactId); r.put("pid", x.o.phrase == null ? "" : x.o.phrase.id);
            r.put("label", x.label); r.put("replay", x.replay);
            call.resolve(r);
        } catch (Exception e) { fail(call, e); }
    }

    @PluginMethod
    public void kbdAccess(PluginCall call) {
        try {
            if (Boolean.TRUE.equals(call.getBoolean("set", false))) m().setKbd(Boolean.TRUE.equals(call.getBoolean("on", true)));
            JSObject r = new JSObject(); r.put("on", m().kbd()); call.resolve(r);
        } catch (Exception e) { fail(call, e); }
    }
}

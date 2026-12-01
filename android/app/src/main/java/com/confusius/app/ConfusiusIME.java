package com.confusius.app;

import android.content.ClipData;
import android.content.ClipboardManager;
import android.graphics.Color;
import android.graphics.Typeface;
import android.inputmethodservice.InputMethodService;
import android.os.Handler;
import android.os.Looper;
import android.text.InputType;
import android.text.TextUtils;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.inputmethod.EditorInfo;
import android.view.inputmethod.InputConnection;
import android.view.inputmethod.InputMethodManager;
import android.widget.Button;
import android.widget.HorizontalScrollView;
import android.widget.LinearLayout;
import android.widget.TextView;
import java.security.SecureRandom;
import java.util.ArrayList;
import java.util.List;

/**
 * Confusius Anywhere keyboard. Four modes:
 *  Disguise: reversible, shape-preserving, not secret (anyone with Confusius can reveal it)
 *  Private:  encrypted for one contact        Key: encrypted with a shared key        Reveal: read a copied message
 * The strip shows exactly what Insert will put in the field. There is no Enter key, so nothing is ever sent automatically.
 * Text lives in memory only, is cleared when the field changes, and decrypted data is dropped when the keyboard closes.
 */
public class ConfusiusIME extends InputMethodService {
    private static final int BG = 0xFF000000, KEY = 0xFF222222, STRIP = 0xFF111111, ACC = 0xFF666666, MUTED = 0xFFB0B0B0;
    private final SecureRandom rnd = new SecureRandom();
    private final Handler ui = new Handler(Looper.getMainLooper());
    private final StringBuilder orig = new StringBuilder();
    private int mode = 0;                                // 0 Disguise, 1 Private, 2 Key, 3 Reveal
    private boolean shift = false, nums = false, secure = false, kbdOn = true;
    private String nonce = Disguise.newNonce(), lastOut = "", targetId = null, note = null, revealed = null, concealed = null;
    private boolean shown = false, preparing = false;
    private List<ConfusiusCrypto.Contact> contacts = new ArrayList<>();
    private List<ConfusiusCrypto.Phrase> phrases = new ArrayList<>();
    private TextView preview;
    private LinearLayout modes, keys;
    private HorizontalScrollView chipScroll;
    private LinearLayout chips;
    private final Runnable autoHide = new Runnable() { public void run() { shown = false; update(); } };

    private int dp(int v) { return (int) (v * getResources().getDisplayMetrics().density); }

    @Override
    public View onCreateInputView() {
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(BG);
        root.setPadding(dp(4), dp(4), dp(4), dp(8));
        modes = row();
        root.addView(modes);
        chipScroll = new HorizontalScrollView(this);
        chips = new LinearLayout(this);
        chips.setOrientation(LinearLayout.HORIZONTAL);
        chipScroll.addView(chips);
        root.addView(chipScroll);
        preview = new TextView(this);
        preview.setTextColor(0xFFF2F2F2);
        preview.setTypeface(Typeface.MONOSPACE);
        preview.setTextSize(15);
        preview.setMinLines(2);
        preview.setMaxLines(4);
        preview.setEllipsize(TextUtils.TruncateAt.END);
        preview.setPadding(dp(8), dp(6), dp(8), dp(6));
        preview.setBackgroundColor(STRIP);
        root.addView(preview, new LinearLayout.LayoutParams(-1, -2));
        keys = new LinearLayout(this);
        keys.setOrientation(LinearLayout.VERTICAL);
        root.addView(keys, new LinearLayout.LayoutParams(-1, -2));
        setMode(mode);
        return root;
    }

    @Override
    public void onStartInputView(EditorInfo info, boolean restarting) {
        super.onStartInputView(info, restarting);
        secure = info != null && isPassword(info.inputType);
        clear();
        if (preview != null) setMode(mode);
    }

    @Override
    public void onFinishInputView(boolean finishingInput) {
        clear();
        Messenger.get(this).lock(); // drop decrypted keys and contacts from memory
        super.onFinishInputView(finishingInput);
    }

    private static boolean isPassword(int t) {
        int cls = t & InputType.TYPE_MASK_CLASS, var = t & InputType.TYPE_MASK_VARIATION;
        if (cls == InputType.TYPE_CLASS_TEXT)
            return var == InputType.TYPE_TEXT_VARIATION_PASSWORD || var == InputType.TYPE_TEXT_VARIATION_VISIBLE_PASSWORD || var == InputType.TYPE_TEXT_VARIATION_WEB_PASSWORD;
        if (cls == InputType.TYPE_CLASS_NUMBER) return var == InputType.TYPE_NUMBER_VARIATION_PASSWORD;
        return false;
    }

    /* ---------- modes and targets ---------- */
    private void setMode(int m) {
        mode = m; targetId = null; note = null; preparing = false; nonce = Disguise.newNonce();
        revealed = null; concealed = null; shown = false; ui.removeCallbacks(autoHide);
        if (m == 1 || m == 2 || m == 3) {
            try {
                Messenger ms = Messenger.get(this);
                kbdOn = ms.kbd(); contacts = ms.contacts(); phrases = ms.phrases();
            } catch (Exception e) { kbdOn = true; contacts = new ArrayList<>(); phrases = new ArrayList<>(); note = "Open Confusius to set up"; }
        }
        if (m == 1 && !contacts.isEmpty()) targetId = contacts.get(0).id;
        if (m == 2 && !phrases.isEmpty()) { targetId = phrases.get(0).id; warm(); }
        buildModes(); buildChips(); build(); update();
    }

    private void warm() { // shared-key derivation takes a moment: do it off the UI thread
        final ConfusiusCrypto.Phrase p = phraseById(targetId);
        if (p == null || ConfusiusCrypto.phraseReady(p.phrase)) return;
        preparing = true;
        new Thread(new Runnable() {
            public void run() {
                try { ConfusiusCrypto.phraseKey(p.phrase); } catch (Exception e) { /* shown as an error on update */ }
                ui.post(new Runnable() { public void run() { preparing = false; update(); } });
            }
        }).start();
    }

    private ConfusiusCrypto.Phrase phraseById(String id) { for (ConfusiusCrypto.Phrase p : phrases) if (p.id.equals(id)) return p; return null; }

    private String why(String code) {
        switch (code) {
            case "none": return "Open Confusius once to create your keys";
            case "unknown_key": return "From someone, or a key, you haven't added";
            case "not_for_me": return "Meant for a different key";
            case "auth": return "Altered, or the wrong key";
            case "version": return "Needs a newer Confusius";
            default: return "Not a Confusius message. Copy the whole message";
        }
    }

    /* ---------- strip ---------- */
    private static String shorten(String s) { return s.length() > 90 ? s.substring(0, 64) + " … " + s.substring(s.length() - 14) : s; }

    private void update() {
        if (preview == null) return;
        lastOut = "";
        if (secure) { preview.setText("Not available in password fields"); return; }
        if (mode == 0) {
            if (orig.length() == 0) { preview.setText("Disguise: anyone with Confusius can read it. Not secret."); return; }
            lastOut = Disguise.disguise(orig.toString(), nonce);
            preview.setText(lastOut);
        } else if (mode == 1 || mode == 2) {
            if (note != null) { preview.setText(note); return; }
            if (!kbdOn) { preview.setText("Keyboard keys are off in Confusius settings"); return; }
            if (targetId == null) { preview.setText(mode == 1 ? "Add a contact in Confusius" : "Add a shared key in Confusius"); return; }
            if (orig.length() == 0) { preview.setText(mode == 1 ? "Private: encrypted for " + targetName() : "Encrypted with " + targetName()); return; }
            if (preparing) { preview.setText("Preparing key…"); return; }
            try {
                lastOut = Messenger.get(this).seal(mode == 1 ? "priv" : "key", targetId, orig.toString());
                preview.setText(shorten(lastOut) + "  [" + lastOut.length() + "]");
            } catch (ConfusiusCrypto.Fail f) { preview.setText(why(f.code)); }
            catch (Exception e) { preview.setText("Could not encrypt"); }
        } else {
            if (note != null) { preview.setText(note); return; }
            if (revealed == null) { preview.setText("Copy a message, then tap Read"); return; }
            preview.setText(shown ? revealed : concealed);
        }
    }

    private String targetName() {
        if (mode == 1) for (ConfusiusCrypto.Contact c : contacts) if (c.id.equals(targetId)) return c.name;
        if (mode == 2) { ConfusiusCrypto.Phrase p = phraseById(targetId); if (p != null) return p.name; }
        return "";
    }

    private void clear() {
        orig.setLength(0); shift = false; revealed = null; concealed = null; shown = false; note = null; lastOut = "";
        ui.removeCallbacks(autoHide);
        nonce = Disguise.newNonce();
        update();
    }

    /* ---------- editing ---------- */
    private void typeChar(char c) {
        if (secure || mode == 3) return;
        if (shift && Character.isLetter(c)) { c = Character.toUpperCase(c); shift = false; build(); }
        orig.append(c);
        update();
    }

    private void back() {
        if (orig.length() > 0) { orig.deleteCharAt(orig.length() - 1); update(); }
        else { InputConnection ic = getCurrentInputConnection(); if (ic != null) ic.deleteSurroundingText(1, 0); }
    }

    private void insert() {
        InputConnection ic = getCurrentInputConnection();
        if (secure || ic == null || lastOut.isEmpty()) return;
        ic.commitText(lastOut, 1); // exactly what the strip shows; never sends
        orig.setLength(0); nonce = Disguise.newNonce(); update();
    }

    /* ---------- reveal ---------- */
    private static String conceal(String t, SecureRandom r) {
        String L = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ$%&+=^";
        StringBuilder s = new StringBuilder();
        for (int i = 0; i < t.length(); i++) { char c = t.charAt(i); s.append(Disguise.RAW.indexOf(c) >= 0 ? c : L.charAt(r.nextInt(L.length()))); }
        return s.toString();
    }

    private void readClipboard() {
        ClipboardManager cm = (ClipboardManager) getSystemService(CLIPBOARD_SERVICE);
        ClipData d = cm == null ? null : cm.getPrimaryClip();
        final String text = d != null && d.getItemCount() > 0 && d.getItemAt(0).coerceToText(this) != null ? d.getItemAt(0).coerceToText(this).toString() : "";
        note = "Reading…"; update();
        new Thread(new Runnable() {
            public void run() {
                String out = null, err = null, label = null;
                try {
                    if (ConfusiusCrypto.hasEnvelope(text)) {
                        if (!Messenger.get(ConfusiusIME.this).kbd()) err = "Keyboard keys are off in Confusius settings";
                        else { Messenger.Result r = Messenger.get(ConfusiusIME.this).open(text); out = r.o.text; label = r.label + (r.replay ? " (seen before)" : ""); }
                    } else {
                        out = Disguise.reveal(text); label = "Disguised";
                        if (out == null) err = why("format");
                    }
                } catch (ConfusiusCrypto.Fail f) { err = why(f.code); }
                catch (Exception e) { err = "Could not open"; }
                final String fo = out, fe = err, fl = label;
                ui.post(new Runnable() {
                    public void run() {
                        note = fe; revealed = fo; shown = false; concealed = fo == null ? null : conceal(fo, rnd);
                        if (fl != null && fo != null) note = null;
                        update();
                    }
                });
            }
        }).start();
    }

    private void show(boolean on) {
        if (revealed == null) return;
        shown = on; ui.removeCallbacks(autoHide);
        if (on) ui.postDelayed(autoHide, 15000); // hides again by itself
        update();
    }

    /* ---------- views ---------- */
    private LinearLayout row() {
        LinearLayout l = new LinearLayout(this);
        l.setOrientation(LinearLayout.HORIZONTAL);
        l.setGravity(Gravity.CENTER);
        return l;
    }

    private Button btn(String label, float weight, int bg, int height, final Runnable r) {
        Button b = new Button(this);
        b.setText(label); b.setAllCaps(false); b.setTextColor(Color.WHITE); b.setBackgroundColor(bg);
        b.setPadding(dp(4), 0, dp(4), 0); b.setTextSize(15); b.setContentDescription(label);
        LinearLayout.LayoutParams lp = weight > 0 ? new LinearLayout.LayoutParams(0, dp(height), weight) : new LinearLayout.LayoutParams(-2, dp(height));
        lp.setMargins(dp(2), dp(2), dp(2), dp(2));
        b.setLayoutParams(lp);
        if (r != null) b.setOnClickListener(new View.OnClickListener() { public void onClick(View v) { r.run(); } });
        return b;
    }

    private void buildModes() {
        modes.removeAllViews();
        String[] names = {"Disguise", "Private", "Key", "Reveal"};
        for (int i = 0; i < 4; i++) {
            final int m = i;
            modes.addView(btn(names[i], 1f, mode == i ? ACC : KEY, 38, new Runnable() { public void run() { clear(); setMode(m); } }));
        }
    }

    private void buildChips() {
        chips.removeAllViews();
        chipScroll.setVisibility(mode == 1 || mode == 2 ? View.VISIBLE : View.GONE);
        if (mode == 1) for (final ConfusiusCrypto.Contact c : contacts) chips.addView(chip(c.name, c.id));
        if (mode == 2) for (final ConfusiusCrypto.Phrase p : phrases) chips.addView(chip(p.name, p.id));
    }

    private Button chip(String name, final String id) {
        return btn(name, 0, id.equals(targetId) ? ACC : KEY, 34, new Runnable() {
            public void run() { targetId = id; if (mode == 2) warm(); buildChips(); update(); }
        });
    }

    private void chars(LinearLayout l, String s) {
        for (final char c : s.toCharArray()) {
            String label = String.valueOf(c);
            if (shift && Character.isLetter(c)) label = label.toUpperCase();
            l.addView(btn(label, 1f, KEY, 44, new Runnable() { public void run() { typeChar(c); } }));
        }
    }

    private void build() {
        keys.removeAllViews();
        if (mode == 3) { buildRevealKeys(); return; }
        LinearLayout r1 = row(), r2 = row(), r3 = row(), r4 = row();
        if (!nums) {
            chars(r1, "qwertyuiop");
            chars(r2, "asdfghjkl");
            r3.addView(btn(shift ? "SHIFT" : "Aa", 1.5f, shift ? ACC : KEY, 44, new Runnable() { public void run() { shift = !shift; build(); } }));
            chars(r3, "zxcvbnm");
        } else {
            chars(r1, "1234567890");
            chars(r2, ".,?!'-()\"");
            chars(r3, ";:/@#$%&");
        }
        r3.addView(btn("\u232B", 1.5f, KEY, 44, new Runnable() { public void run() { back(); } }));
        r4.addView(btn(nums ? "abc" : "123", 1.3f, KEY, 44, new Runnable() { public void run() { nums = !nums; build(); } }));
        r4.addView(btn("Shuffle", 1.4f, KEY, 44, new Runnable() { public void run() { nonce = Disguise.newNonce(); update(); } }));
        r4.addView(btn("space", 2.8f, KEY, 44, new Runnable() { public void run() { typeChar(' '); } }));
        r4.addView(btn("Insert", 1.6f, ACC, 44, new Runnable() { public void run() { insert(); } }));
        r4.addView(btn("Next", 1.1f, KEY, 44, new Runnable() { public void run() { ((InputMethodManager) getSystemService(INPUT_METHOD_SERVICE)).showInputMethodPicker(); } }));
        keys.addView(r1); keys.addView(r2); keys.addView(r3); keys.addView(r4);
    }

    private void buildRevealKeys() {
        LinearLayout r = row(), r2 = row();
        r.addView(btn("Read copied message", 1f, ACC, 52, new Runnable() { public void run() { readClipboard(); } }));
        Button peek = btn("Hold to peek", 1f, KEY, 52, null);
        peek.setOnTouchListener(new View.OnTouchListener() {
            public boolean onTouch(View v, MotionEvent e) {
                if (e.getAction() == MotionEvent.ACTION_DOWN) { show(true); return true; }
                if (e.getAction() == MotionEvent.ACTION_UP || e.getAction() == MotionEvent.ACTION_CANCEL) { show(false); return true; }
                return true;
            }
        });
        r2.addView(peek);
        r2.addView(btn("Show", 1f, KEY, 52, new Runnable() { public void run() { show(true); } }));
        r2.addView(btn("Hide", 1f, KEY, 52, new Runnable() { public void run() { show(false); } }));
        r2.addView(btn("Clear", 1f, KEY, 52, new Runnable() { public void run() { clear(); } }));
        r2.addView(btn("Next", 0.8f, KEY, 52, new Runnable() { public void run() { ((InputMethodManager) getSystemService(INPUT_METHOD_SERVICE)).showInputMethodPicker(); } }));
        keys.addView(r); keys.addView(r2);
    }
}

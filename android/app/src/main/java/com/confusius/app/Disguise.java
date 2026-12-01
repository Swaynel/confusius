package com.confusius.app;

import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;

/** Confusius disguise codec (CFD). Reversible, shape-preserving, NOT secret: anyone with Confusius can reveal it. Must stay byte-identical to www/anywhere.js. */
public final class Disguise {
    private Disguise() {}
    static final String OUT = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789$%&+=^"; // 68 chat-safe characters
    static final String CORE = OUT.substring(0, 62) + "'\"-)(";
    static final String RAW = " \n\t.,!?";
    static final int N = 68, ESC = 67;
    private static final SecureRandom RND = new SecureRandom();

    private static final class Rng {
        int a;
        Rng(int seed) { a = seed; }
        long next() { // mulberry32
            a += 0x6D2B79F5;
            int t = a;
            t = (t ^ (t >>> 15)) * (t | 1);
            t ^= t + (t ^ (t >>> 7)) * (t | 61);
            return Integer.toUnsignedLong(t ^ (t >>> 14));
        }
    }

    private static int seedOf(String nonce) {
        long v = 0;
        for (int i = 0; i < nonce.length(); i++) v = v * N + OUT.indexOf(nonce.charAt(i));
        return (int) v;
    }

    public static String newNonce() {
        StringBuilder b = new StringBuilder();
        for (int i = 0; i < 5; i++) b.append(OUT.charAt(RND.nextInt(N)));
        return b.toString();
    }

    private static String norm(String t) { return t.replace("\r\n", "\n").replace('\r', '\n'); }

    private static String checkWord(String nonce, String text) {
        int h = 0x811c9dc5;
        for (byte b : (nonce + "\u0000" + text).getBytes(StandardCharsets.UTF_8)) { h ^= (b & 0xff); h *= 16777619; }
        long v = Integer.toUnsignedLong(h) % (long) Math.pow(N, 4), p = (long) Math.pow(N, 3);
        StringBuilder s = new StringBuilder();
        for (int d = 3; d >= 0; d--) { s.append(OUT.charAt((int) ((v / (long) Math.pow(N, d)) % N))); }
        return s.toString();
    }

    public static String disguise(String text) { return disguise(text, newNonce()); }

    public static String disguise(String text, String nonce) {
        text = norm(text);
        Rng rng = new Rng(seedOf(nonce));
        StringBuilder body = new StringBuilder();
        for (int i = 0; i < text.length(); ) {
            int cp = text.codePointAt(i);
            i += Character.charCount(cp);
            if (RAW.indexOf(cp) >= 0) { body.append((char) cp); continue; }
            int idx = CORE.indexOf(cp);
            if (idx >= 0) { body.append(OUT.charAt((int) ((idx + rng.next() % N) % N))); continue; }
            body.append(OUT.charAt((int) ((ESC + rng.next() % N) % N)));
            for (int d = 3; d >= 0; d--) {
                int digit = (int) ((cp / (long) Math.pow(N, d)) % N);
                body.append(OUT.charAt((int) ((digit + rng.next() % N) % N)));
            }
        }
        return nonce + " " + body + " " + checkWord(nonce, text);
    }

    private static boolean ws(char c) { return c <= ' ' || c == '\u00a0'; }

    /** Returns the original text, or null if this is not a valid Confusius disguise. */
    public static String reveal(String str) {
        if (str == null) return null;
        String s = norm(str).trim();
        int first = -1;
        for (int i = 0; i < s.length(); i++) if (ws(s.charAt(i))) { first = i; break; }
        int last = -1;
        for (int i = s.length() - 1; i >= 0; i--) if (ws(s.charAt(i))) { last = i; break; }
        if (first != 5 || last <= first || s.length() - last - 1 != 4) return null;
        String nonce = s.substring(0, 5), check = s.substring(last + 1), body = s.substring(first + 1, last);
        for (String part : new String[]{nonce, check}) for (int i = 0; i < part.length(); i++) if (OUT.indexOf(part.charAt(i)) < 0) return null;
        Rng rng = new Rng(seedOf(nonce));
        StringBuilder out = new StringBuilder();
        for (int p = 0; p < body.length(); p++) {
            char c = body.charAt(p);
            if (RAW.indexOf(c) >= 0) { out.append(c); continue; }
            int v = get(c, rng);
            if (v < 0) return null;
            if (v < ESC) { out.append(CORE.charAt(v)); continue; }
            long cp = 0;
            for (int d = 0; d < 4; d++) {
                if (++p >= body.length()) return null;
                char n = body.charAt(p);
                if (RAW.indexOf(n) >= 0) return null;
                int x = get(n, rng);
                if (x < 0) return null;
                cp = cp * N + x;
            }
            if (cp > 0x10ffff || (cp >= 0xd800 && cp <= 0xdfff)) return null;
            out.appendCodePoint((int) cp);
        }
        String text = out.toString();
        return text.length() > 0 && checkWord(nonce, text).equals(check) ? text : null;
    }

    private static int get(char c, Rng rng) {
        int i = OUT.indexOf(c);
        if (i < 0) return -1;
        return (int) ((i - (rng.next() % N) + N) % N);
    }
}

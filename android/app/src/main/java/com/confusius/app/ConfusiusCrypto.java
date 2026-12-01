package com.confusius.app;

import java.math.BigInteger;
import java.nio.charset.StandardCharsets;
import java.security.AlgorithmParameters;
import java.security.KeyFactory;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.MessageDigest;
import java.security.PrivateKey;
import java.security.PublicKey;
import java.security.SecureRandom;
import java.security.interfaces.ECPublicKey;
import java.security.spec.ECGenParameterSpec;
import java.security.spec.ECParameterSpec;
import java.security.spec.ECPoint;
import java.security.spec.ECPrivateKeySpec;
import java.security.spec.ECPublicKeySpec;
import java.security.spec.PKCS8EncodedKeySpec;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import javax.crypto.Cipher;
import javax.crypto.KeyAgreement;
import javax.crypto.Mac;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;

/**
 * Confusius message crypto. Pure Java (no Android classes) so it can be tested on a desktop JVM against www/anywhere.js.
 * ECDH P-256 + HKDF-SHA256 + AES-256-GCM (private), PBKDF2-SHA256 phrase keys (shared key). Header is authenticated.
 * Any failure throws Fail and returns no plaintext.
 */
public final class ConfusiusCrypto {
    private ConfusiusCrypto() {}
    static final String B62 = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
    static final long EPOCH = 1704067200L;
    private static final SecureRandom RND = new SecureRandom();
    private static final ECParameterSpec P256;
    static {
        try {
            AlgorithmParameters ap = AlgorithmParameters.getInstance("EC");
            ap.init(new ECGenParameterSpec("secp256r1"));
            P256 = ap.getParameterSpec(ECParameterSpec.class);
        } catch (Exception e) { throw new ExceptionInInitializerError(e); }
    }

    public static final class Fail extends Exception {
        public final String code;
        public Fail(String code) { super(code); this.code = code; }
    }
    public static final class Identity {
        public final byte[] pub; public final PrivateKey priv; public final String kid;
        public Identity(byte[] pub, PrivateKey priv) { this.pub = pub; this.priv = priv; this.kid = hex(Arrays.copyOf(sha256(pub), 4)); }
    }
    public static final class Contact {
        public String id, name; public byte[] pub; public boolean verified;
        public Contact(String id, String name, byte[] pub, boolean verified) { this.id = id; this.name = name; this.pub = pub; this.verified = verified; }
    }
    public static final class Phrase {
        public String id, name, phrase;
        public Phrase(String id, String name, String phrase) { this.id = id; this.name = name; this.phrase = phrase; }
    }
    public static final class PhraseKey { public final byte[] master; public final String id; PhraseKey(byte[] m, String i) { master = m; id = i; } }
    public static final class Opened {
        public String text, mid, kind, contactId; public Phrase phrase; public long ts;
    }

    /* ---------- bytes ---------- */
    public static String hex(byte[] b) { StringBuilder s = new StringBuilder(); for (byte x : b) s.append(String.format("%02x", x & 0xff)); return s.toString(); }
    public static byte[] unhex(String h) { byte[] o = new byte[h.length() / 2]; for (int i = 0; i < o.length; i++) o[i] = (byte) Integer.parseInt(h.substring(2 * i, 2 * i + 2), 16); return o; }
    static byte[] cat(byte[]... p) { int n = 0; for (byte[] x : p) n += x.length; byte[] o = new byte[n]; int k = 0; for (byte[] x : p) { System.arraycopy(x, 0, o, k, x.length); k += x.length; } return o; }
    public static byte[] sha256(byte[]... parts) {
        try { MessageDigest d = MessageDigest.getInstance("SHA-256"); for (byte[] p : parts) d.update(p); return d.digest(); }
        catch (Exception e) { throw new IllegalStateException(e); }
    }
    static byte[] rnd(int n) { byte[] b = new byte[n]; RND.nextBytes(b); return b; }

    /* ---------- base62 (leading 0x01 sentinel keeps leading zero bytes) ---------- */
    public static String enc62(byte[] u) {
        BigInteger n = new BigInteger(1, cat(new byte[]{1}, u)), b = BigInteger.valueOf(62);
        StringBuilder s = new StringBuilder();
        while (n.signum() > 0) { BigInteger[] qr = n.divideAndRemainder(b); s.append(B62.charAt(qr[1].intValue())); n = qr[0]; }
        return s.reverse().toString();
    }
    public static byte[] dec62(String s) throws Fail {
        BigInteger n = BigInteger.ZERO, b = BigInteger.valueOf(62);
        for (int i = 0; i < s.length(); i++) { int d = B62.indexOf(s.charAt(i)); if (d < 0) throw new Fail("format"); n = n.multiply(b).add(BigInteger.valueOf(d)); }
        String h = n.toString(16); if (h.length() % 2 == 1) h = "0" + h;
        if (!h.startsWith("01")) throw new Fail("format");
        return unhex(h.substring(2));
    }

    /* ---------- EC ---------- */
    public static Identity newIdentity() throws Exception {
        KeyPairGenerator g = KeyPairGenerator.getInstance("EC"); g.initialize(new ECGenParameterSpec("secp256r1"));
        KeyPair kp = g.generateKeyPair();
        return new Identity(rawFromPub((ECPublicKey) kp.getPublic()), kp.getPrivate());
    }
    public static Identity identityFromPkcs8(byte[] pub, byte[] pkcs8) throws Exception {
        return new Identity(pub, KeyFactory.getInstance("EC").generatePrivate(new PKCS8EncodedKeySpec(pkcs8)));
    }
    public static Identity identityFromD(byte[] pub, byte[] d) throws Exception { // interop tests with WebCrypto JWK
        return new Identity(pub, KeyFactory.getInstance("EC").generatePrivate(new ECPrivateKeySpec(new BigInteger(1, d), P256)));
    }
    static byte[] fixed32(BigInteger v) { byte[] b = v.toByteArray(), o = new byte[32]; int n = Math.min(32, b.length); System.arraycopy(b, b.length - n, o, 32 - n, n); return o; }
    static byte[] rawFromPub(ECPublicKey k) { return cat(new byte[]{4}, fixed32(k.getW().getAffineX()), fixed32(k.getW().getAffineY())); }
    static PublicKey pubFromRaw(byte[] raw) throws Fail {
        try {
            if (raw.length != 65 || raw[0] != 4) throw new Fail("format");
            ECPoint w = new ECPoint(new BigInteger(1, Arrays.copyOfRange(raw, 1, 33)), new BigInteger(1, Arrays.copyOfRange(raw, 33, 65)));
            return KeyFactory.getInstance("EC").generatePublic(new ECPublicKeySpec(w, P256));
        } catch (Fail f) { throw f; } catch (Exception e) { throw new Fail("format"); }
    }
    static byte[] ecdh(PrivateKey priv, byte[] rawPub) throws Exception {
        KeyAgreement ka = KeyAgreement.getInstance("ECDH"); ka.init(priv); ka.doPhase(pubFromRaw(rawPub), true); return ka.generateSecret();
    }
    public static String kidOf(byte[] rawPub) { return hex(Arrays.copyOf(sha256(rawPub), 4)); }

    /* ---------- HKDF / PBKDF2 / AES-GCM ---------- */
    static byte[] hmac(byte[] key, byte[]... data) {
        try { Mac m = Mac.getInstance("HmacSHA256"); m.init(new SecretKeySpec(key, "HmacSHA256")); for (byte[] d : data) m.update(d); return m.doFinal(); }
        catch (Exception e) { throw new IllegalStateException(e); }
    }
    static byte[] hkdf44(byte[] ikm, byte[] salt, String info) {
        byte[] prk = hmac(salt, ikm), inf = info.getBytes(StandardCharsets.UTF_8);
        byte[] t1 = hmac(prk, inf, new byte[]{1}), t2 = hmac(prk, t1, inf, new byte[]{2});
        return Arrays.copyOf(cat(t1, t2), 44);
    }
    static byte[] pbkdf2(byte[] pw, byte[] salt, int iters) {
        try {
            Mac m = Mac.getInstance("HmacSHA256"); m.init(new SecretKeySpec(pw, "HmacSHA256"));
            m.update(salt); m.update(new byte[]{0, 0, 0, 1});
            byte[] u = m.doFinal(), t = u.clone();
            for (int i = 1; i < iters; i++) { u = m.doFinal(u); for (int j = 0; j < t.length; j++) t[j] ^= u[j]; }
            return t;
        } catch (Exception e) { throw new IllegalStateException(e); }
    }
    static byte[] pad(byte[] m) { byte[] o = new byte[((m.length + 2 + 15) / 16) * 16]; o[0] = (byte) (m.length >> 8); o[1] = (byte) m.length; System.arraycopy(m, 0, o, 2, m.length); return o; }
    static String unpad(byte[] pt) throws Fail {
        int len = ((pt[0] & 0xff) << 8) | (pt[1] & 0xff);
        if (len < 1 || len > pt.length - 2) throw new Fail("auth");
        return new String(pt, 2, len, StandardCharsets.UTF_8);
    }
    static String encrypt(byte[] header, byte[] okm, String text) throws Exception {
        byte[] m = text.getBytes(StandardCharsets.UTF_8);
        if (m.length == 0 || m.length > 4000) throw new Fail("length");
        Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
        c.init(Cipher.ENCRYPT_MODE, new SecretKeySpec(okm, 0, 32, "AES"), new GCMParameterSpec(128, Arrays.copyOfRange(okm, 32, 44)));
        c.updateAAD(header);
        return "CFS2:" + enc62(cat(header, c.doFinal(pad(m))));
    }
    static String decrypt(byte[] header, byte[] ct, byte[] okm) throws Fail {
        try {
            Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
            c.init(Cipher.DECRYPT_MODE, new SecretKeySpec(okm, 0, 32, "AES"), new GCMParameterSpec(128, Arrays.copyOfRange(okm, 32, 44)));
            c.updateAAD(header);
            return unpad(c.doFinal(ct));
        } catch (Fail f) { throw f; } catch (Exception e) { throw new Fail("auth"); }
    }
    static byte[] stamp(long ms) { long s = ms / 1000 - EPOCH; byte[] o = new byte[4]; for (int i = 0; i < 4; i++) o[i] = (byte) (s >>> (8 * (3 - i))); return o; }
    static long unstamp(byte[] b, int off) { long s = 0; for (int i = 0; i < 4; i++) s = s * 256 + (b[off + i] & 0xff); return (s + EPOCH) * 1000; }
    static String sortedKids(String a, String b) { return a.compareTo(b) <= 0 ? a + "|" + b : b + "|" + a; }

    /* ---------- pairing ---------- */
    public static String pairCode(Identity me, String name) {
        byte[] n = (name == null ? "" : name).getBytes(StandardCharsets.UTF_8);
        return "CFSK1:" + enc62(cat(me.pub, Arrays.copyOf(n, Math.min(n.length, 40))));
    }
    public static Contact parsePair(String text) throws Fail {
        Matcher m = Pattern.compile("CFSK1:([0-9A-Za-z]+)").matcher(text == null ? "" : text);
        if (!m.find()) throw new Fail("format");
        byte[] u = dec62(m.group(1));
        if (u.length < 65 || u[0] != 4) throw new Fail("format");
        byte[] pub = Arrays.copyOf(u, 65);
        pubFromRaw(pub);
        return new Contact(kidOf(pub), new String(u, 65, u.length - 65, StandardCharsets.UTF_8), pub, false);
    }
    public static String safetyNumber(byte[] a, byte[] b) {
        String x = hex(a), y = hex(b);
        byte[] h = sha256(unhex(x.compareTo(y) <= 0 ? x + y : y + x));
        String n = new BigInteger(1, Arrays.copyOf(h, 16)).mod(BigInteger.TEN.pow(30)).toString();
        while (n.length() < 30) n = "0" + n;
        StringBuilder s = new StringBuilder();
        for (int i = 0; i < 30; i += 5) { if (i > 0) s.append(' '); s.append(n, i, i + 5); }
        return s.toString();
    }

    /* ---------- private (one contact) ---------- */
    public static String seal(Identity me, Contact c, String text) throws Exception {
        byte[] h = new byte[17]; h[0] = 2;
        System.arraycopy(unhex(me.kid), 0, h, 1, 2); System.arraycopy(unhex(c.id), 0, h, 3, 2);
        System.arraycopy(stamp(System.currentTimeMillis()), 0, h, 5, 4); System.arraycopy(rnd(8), 0, h, 9, 8);
        return encrypt(h, hkdf44(ecdh(me.priv, c.pub), h, "confusius-v2|" + sortedKids(me.kid, c.id)), text);
    }

    /* ---------- shared key ---------- */
    static final String KA = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    public static String newPhrase() {
        StringBuilder s = new StringBuilder();
        for (int i = 0; i < 20; i++) { if (i > 0 && i % 4 == 0) s.append('-'); s.append(KA.charAt(RND.nextInt(32))); }
        return s.toString();
    }
    public static String normPhrase(String p) { return p.toUpperCase().replaceAll("[^A-Z0-9]", ""); }
    private static final Map<String, PhraseKey> MASTERS = new ConcurrentHashMap<>();
    public static boolean phraseReady(String phrase) { return MASTERS.containsKey(normPhrase(phrase)); }
    /** 200k PBKDF2 rounds: call off the UI thread; result is cached in memory. */
    public static PhraseKey phraseKey(String phrase) throws Fail {
        String n = normPhrase(phrase);
        if (n.length() < 16) throw new Fail("format");
        PhraseKey k = MASTERS.get(n);
        if (k == null) {
            byte[] master = pbkdf2(n.getBytes(StandardCharsets.UTF_8), "confusius/phrase/v1".getBytes(StandardCharsets.UTF_8), 200000);
            k = new PhraseKey(master, hex(Arrays.copyOf(sha256("confusius-kid|".getBytes(StandardCharsets.UTF_8), master), 4)));
            MASTERS.put(n, k);
        }
        return k;
    }
    public static String sealPhrase(String phrase, String text) throws Exception {
        PhraseKey k = phraseKey(phrase);
        byte[] h = new byte[15]; h[0] = 3;
        System.arraycopy(unhex(k.id), 0, h, 1, 2); System.arraycopy(stamp(System.currentTimeMillis()), 0, h, 3, 4); System.arraycopy(rnd(8), 0, h, 7, 8);
        return encrypt(h, hkdf44(k.master, h, "confusius-v3|" + k.id), text);
    }

    /* ---------- open any CFS2 envelope ---------- */
    public static boolean hasEnvelope(String t) { return t != null && Pattern.compile("CFS2:[0-9A-Za-z]+").matcher(t).find(); }
    public static Opened open(Identity me, List<Contact> contacts, List<Phrase> phrases, String text) throws Fail {
        Matcher m = Pattern.compile("CFS2:([0-9A-Za-z]+)").matcher(text == null ? "" : text);
        if (!m.find()) throw new Fail("format");
        byte[] u = dec62(m.group(1));
        if (u.length < 17 + 16) throw new Fail("format");
        Opened o = new Opened();
        if (u[0] == 2) {
            byte[] hd = Arrays.copyOf(u, 17), ct = Arrays.copyOfRange(u, 17, u.length);
            String sk = hex(Arrays.copyOfRange(u, 1, 3)), rk = hex(Arrays.copyOfRange(u, 3, 5));
            if (me == null || !rk.equals(me.kid.substring(0, 4))) throw new Fail("not_for_me");
            boolean any = false;
            for (Contact c : contacts) {
                if (!c.id.startsWith(sk)) continue;
                any = true;
                try {
                    o.text = decrypt(hd, ct, hkdf44(ecdh(me.priv, c.pub), hd, "confusius-v2|" + sortedKids(me.kid, c.id)));
                    o.kind = "priv"; o.contactId = c.id; o.ts = unstamp(hd, 5); o.mid = hex(Arrays.copyOfRange(hd, 9, 17));
                    return o;
                } catch (Exception e) { /* try the next candidate */ }
            }
            throw new Fail(any ? "auth" : "unknown_key");
        }
        if (u[0] == 3) {
            byte[] hd = Arrays.copyOf(u, 15), ct = Arrays.copyOfRange(u, 15, u.length);
            String kid = hex(Arrays.copyOfRange(u, 1, 3));
            boolean any = false;
            for (Phrase p : phrases) {
                PhraseKey k; try { k = phraseKey(p.phrase); } catch (Fail f) { continue; }
                if (!k.id.startsWith(kid)) continue;
                any = true;
                try {
                    o.text = decrypt(hd, ct, hkdf44(k.master, hd, "confusius-v3|" + k.id));
                    o.kind = "key"; o.phrase = p; o.ts = unstamp(hd, 3); o.mid = hex(Arrays.copyOfRange(hd, 7, 15));
                    return o;
                } catch (Exception e) { /* try the next */ }
            }
            throw new Fail(any ? "auth" : "unknown_key");
        }
        throw new Fail("version");
    }
}

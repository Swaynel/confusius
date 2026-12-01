package com.confusius.app;

import android.content.Context;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.util.Arrays;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;
import org.json.JSONObject;

/** One JSON document, encrypted with an AES-256-GCM key that lives in the Android Keystore (non-exportable). Holds identity, contacts, shared keys. */
final class SecureStore {
    private static final String ALIAS = "confusius_store_v1";
    private final File file;
    private JSONObject cache;

    SecureStore(Context c) { file = new File(c.getFilesDir(), "cfs_store.bin"); }

    private static SecretKey key() throws Exception {
        KeyStore ks = KeyStore.getInstance("AndroidKeyStore");
        ks.load(null);
        if (!ks.containsAlias(ALIAS)) {
            KeyGenerator g = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
            g.init(new KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                    .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                    .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                    .setKeySize(256)
                    .build());
            g.generateKey();
        }
        return (SecretKey) ks.getKey(ALIAS, null);
    }

    synchronized JSONObject load() throws Exception {
        if (cache != null) return cache;
        if (!file.exists()) { cache = new JSONObject(); return cache; }
        byte[] all = new byte[(int) file.length()];
        try (FileInputStream in = new FileInputStream(file)) {
            int n = 0;
            while (n < all.length) { int r = in.read(all, n, all.length - n); if (r < 0) break; n += r; }
        }
        Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
        c.init(Cipher.DECRYPT_MODE, key(), new GCMParameterSpec(128, Arrays.copyOfRange(all, 0, 12)));
        cache = new JSONObject(new String(c.doFinal(Arrays.copyOfRange(all, 12, all.length)), StandardCharsets.UTF_8));
        return cache;
    }

    synchronized void save() throws Exception {
        if (cache == null) return;
        Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
        c.init(Cipher.ENCRYPT_MODE, key());
        byte[] iv = c.getIV(), ct = c.doFinal(cache.toString().getBytes(StandardCharsets.UTF_8));
        File tmp = new File(file.getPath() + ".tmp");
        try (FileOutputStream out = new FileOutputStream(tmp)) { out.write(iv); out.write(ct); out.getFD().sync(); }
        if (!tmp.renameTo(file)) { file.delete(); tmp.renameTo(file); }
    }

    /** Forget the decrypted copy held in memory. */
    synchronized void drop() { cache = null; }
}

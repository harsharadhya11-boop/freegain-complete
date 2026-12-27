package com.harsharadhya.freegain;

import android.content.Context;
import android.content.SharedPreferences;
import android.os.Build;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.text.TextUtils;
import android.util.Base64;

import org.json.JSONObject;

import java.nio.charset.StandardCharsets;
import java.security.KeyStore;

import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/**
 * Hardware-backed Android Keystore AES-256-GCM storage for BYOK AI API keys.
 * Avoids deprecated EncryptedSharedPreferences while keeping secrets encrypted at rest.
 */
public final class SecureApiKeyStore {
    private static final String KEYSTORE_PROVIDER = "AndroidKeyStore";
    private static final String KEY_ALIAS = "freegain_ai_keys_aes_v1";
    private static final String PREFS_NAME = "freegain_secure_keys_v1";
    private static final String PREF_CIPHERTEXT = "keys_ciphertext";
    private static final String PREF_IV = "keys_iv";
    private static final int GCM_TAG_BITS = 128;

    private static final Object LOCK = new Object();

    private SecureApiKeyStore() {
        // Utility class
    }

    private static SecretKey getOrCreateSecretKey() throws Exception {
        KeyStore keyStore = KeyStore.getInstance(KEYSTORE_PROVIDER);
        keyStore.load(null);
        if (keyStore.containsAlias(KEY_ALIAS)) {
            KeyStore.Entry entry = keyStore.getEntry(KEY_ALIAS, null);
            if (entry instanceof KeyStore.SecretKeyEntry) {
                return ((KeyStore.SecretKeyEntry) entry).getSecretKey();
            }
        }

        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) {
            throw new IllegalStateException("Android Keystore AES-GCM requires API 23+");
        }

        KeyGenerator keyGen = KeyGenerator.getInstance(
            KeyProperties.KEY_ALGORITHM_AES,
            KEYSTORE_PROVIDER
        );
        KeyGenParameterSpec spec = new KeyGenParameterSpec.Builder(
            KEY_ALIAS,
            KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT
        )
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(256)
            .build();
        keyGen.init(spec);
        return keyGen.generateKey();
    }

    public static boolean saveKeysJson(Context ctx, String keysJson) {
        if (ctx == null) return false;
        synchronized (LOCK) {
            SharedPreferences prefs = ctx.getApplicationContext()
                .getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            if (TextUtils.isEmpty(keysJson) || "{}".equals(keysJson.trim())) {
                prefs.edit().remove(PREF_CIPHERTEXT).remove(PREF_IV).apply();
                return true;
            }
            try {
                SecretKey key = getOrCreateSecretKey();
                Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
                cipher.init(Cipher.ENCRYPT_MODE, key);
                byte[] iv = cipher.getIV();
                byte[] encrypted = cipher.doFinal(keysJson.getBytes(StandardCharsets.UTF_8));
                prefs.edit()
                    .putString(PREF_IV, Base64.encodeToString(iv, Base64.NO_WRAP))
                    .putString(PREF_CIPHERTEXT, Base64.encodeToString(encrypted, Base64.NO_WRAP))
                    .apply();
                return true;
            } catch (Exception ignored) {
                return false;
            }
        }
    }

    public static JSONObject loadKeysJson(Context ctx) {
        if (ctx == null) return new JSONObject();
        synchronized (LOCK) {
            SharedPreferences prefs = ctx.getApplicationContext()
                .getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            String ivB64 = prefs.getString(PREF_IV, "");
            String ctB64 = prefs.getString(PREF_CIPHERTEXT, "");
            if (TextUtils.isEmpty(ivB64) || TextUtils.isEmpty(ctB64)) {
                return new JSONObject();
            }
            try {
                byte[] iv = Base64.decode(ivB64, Base64.NO_WRAP);
                byte[] ct = Base64.decode(ctB64, Base64.NO_WRAP);
                SecretKey key = getOrCreateSecretKey();
                Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
                cipher.init(Cipher.DECRYPT_MODE, key, new GCMParameterSpec(GCM_TAG_BITS, iv));
                byte[] plain = cipher.doFinal(ct);
                String json = new String(plain, StandardCharsets.UTF_8);
                return new JSONObject(json);
            } catch (Exception ignored) {
                return new JSONObject();
            }
        }
    }
}

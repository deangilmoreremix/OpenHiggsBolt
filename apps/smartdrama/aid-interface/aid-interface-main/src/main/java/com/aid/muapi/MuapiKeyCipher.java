package com.aid.muapi;

import com.aid.common.exception.ServiceException;

import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.Base64;

/** AES-256-GCM for keys at rest. The user id is authenticated, so a row cannot be moved to another user. */
public class MuapiKeyCipher {
    private static final int IV_BYTES = 12;
    private static final int TAG_BITS = 128;
    private static final int MIN_SECRET_LENGTH = 32;
    private final SecureRandom random = new SecureRandom();
    private final String secret;

    public MuapiKeyCipher(String secret) {
        this.secret = secret == null ? "" : secret.trim();
    }

    public String encrypt(long userId, String plain) {
        byte[] iv = new byte[IV_BYTES];
        random.nextBytes(iv);
        byte[] sealed = run(Cipher.ENCRYPT_MODE, userId, iv, plain.getBytes(StandardCharsets.UTF_8));
        byte[] out = new byte[IV_BYTES + sealed.length];
        System.arraycopy(iv, 0, out, 0, IV_BYTES);
        System.arraycopy(sealed, 0, out, IV_BYTES, sealed.length);
        return "v1:" + Base64.getEncoder().encodeToString(out);
    }

    public String decrypt(long userId, String stored) {
        if (stored == null || !stored.startsWith("v1:")) throw unreadable();
        byte[] all;
        try {
            all = Base64.getDecoder().decode(stored.substring(3));
        } catch (IllegalArgumentException invalid) {
            throw unreadable();
        }
        if (all.length <= IV_BYTES) throw unreadable();
        byte[] iv = java.util.Arrays.copyOfRange(all, 0, IV_BYTES);
        byte[] sealed = java.util.Arrays.copyOfRange(all, IV_BYTES, all.length);
        return new String(run(Cipher.DECRYPT_MODE, userId, iv, sealed), StandardCharsets.UTF_8);
    }

    private byte[] run(int mode, long userId, byte[] iv, byte[] input) {
        if (secret.length() < MIN_SECRET_LENGTH) {
            throw new ServiceException("MuAPI key storage is not configured on this server");
        }
        try {
            byte[] key = MessageDigest.getInstance("SHA-256").digest(secret.getBytes(StandardCharsets.UTF_8));
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(mode, new SecretKeySpec(key, "AES"), new GCMParameterSpec(TAG_BITS, iv));
            cipher.updateAAD(("muapi-key:" + userId).getBytes(StandardCharsets.UTF_8));
            return cipher.doFinal(input);
        } catch (GeneralSecurityException failure) {
            throw unreadable();
        }
    }

    private static ServiceException unreadable() {
        return new ServiceException("Your saved MuAPI key can no longer be read. Please save it again");
    }
}

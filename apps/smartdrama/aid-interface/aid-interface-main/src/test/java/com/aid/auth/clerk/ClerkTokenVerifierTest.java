package com.aid.auth.clerk;

import com.aid.common.exception.ServiceException;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

import java.nio.charset.StandardCharsets;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.PrivateKey;
import java.security.Signature;
import java.security.interfaces.RSAPublicKey;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.Base64;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Keys are generated here; no real Clerk instance or secret is used. */
class ClerkTokenVerifierTest {

    private static final long NOW = 1_800_000_000L;
    private static final String ONE = "https://clerk.one.example";
    private static final String TWO = "https://clerk.two.example";
    private static KeyPair key;
    private static KeyPair other;

    private final List<String> fetched = new ArrayList<>();
    private String userJson = "{\"public_metadata\":{}}";

    private static final String INSTANCES = """
            [{"issuer":"https://clerk.one.example","publishableKey":"pk_test_x","secretKey":"sk_test_x",
              "signInUrl":"https://one.example/sign-in","origins":["https://studio.one.example"]},
             {"issuer":"https://clerk.two.example/","publishableKey":"pk_test_y","paidRule":"any-signed-in",
              "signInUrl":"https://two.example/sign-in","origins":["https://studio.two.example/"]}]
            """;

    @BeforeAll
    static void keys() throws Exception {
        KeyPairGenerator generator = KeyPairGenerator.getInstance("RSA");
        generator.initialize(2048);
        key = generator.generateKeyPair();
        other = generator.generateKeyPair();
    }

    private ClerkTokenVerifier verifier() {
        return new ClerkTokenVerifier(new ClerkSettings(true, INSTANCES, 60), (url, bearer) -> {
            fetched.add(url);
            if (url.startsWith(ClerkTokenVerifier.CLERK_API)) {
                if (userJson == null) {
                    throw new IllegalStateException("down");
                }
                return userJson;
            }
            RSAPublicKey pub = (RSAPublicKey) key.getPublic();
            return "{\"keys\":[{\"kty\":\"RSA\",\"kid\":\"k1\",\"n\":\"" + b64(pub.getModulus().toByteArray())
                    + "\",\"e\":\"" + b64(pub.getPublicExponent().toByteArray()) + "\"}]}";
        }, Clock.fixed(Instant.ofEpochSecond(NOW), ZoneOffset.UTC));
    }

    private static String b64(byte[] bytes) {
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    private static String claims(String issuer, long exp, String azp, String extra) {
        return "{\"iss\":\"" + issuer + "\",\"sub\":\"user_1\",\"sid\":\"sess_1\",\"exp\":" + exp
                + ",\"azp\":\"" + azp + "\"" + extra + "}";
    }

    private static String sign(PrivateKey signer, String payload) throws Exception {
        String head = b64("{\"alg\":\"RS256\",\"kid\":\"k1\"}".getBytes(StandardCharsets.UTF_8))
                + "." + b64(payload.getBytes(StandardCharsets.UTF_8));
        Signature signature = Signature.getInstance("SHA256withRSA");
        signature.initSign(signer);
        signature.update(head.getBytes(StandardCharsets.US_ASCII));
        return head + "." + b64(signature.sign());
    }

    private static String valid(String extra) throws Exception {
        return sign(key.getPrivate(), claims(ONE, NOW + 60, "https://studio.one.example", extra));
    }

    private void refused(String token) {
        ServiceException e = assertThrows(ServiceException.class, () -> verifier().verify(token));
        assertEquals(401, e.getCode());
    }

    @Test
    void acceptsValidTokensFromBothIssuers() throws Exception {
        assertEquals("user_1", verifier().verify(valid("")).userId());
        String two = sign(key.getPrivate(), claims(TWO, NOW + 60, "https://studio.two.example", ""));
        assertEquals(TWO, verifier().verify(two).instance().issuer());
    }

    @Test
    void refusesExpired() throws Exception {
        refused(sign(key.getPrivate(), claims(ONE, NOW - 60, "https://studio.one.example", "")));
    }

    @Test
    void refusesWrongIssuerWithoutFetchingIt() throws Exception {
        refused(sign(key.getPrivate(), claims("https://evil.example", NOW + 60, "https://studio.one.example", "")));
        assertTrue(fetched.isEmpty());
    }

    @Test
    void refusesBadSignatureAndAlgorithmNone() throws Exception {
        refused(sign(other.getPrivate(), claims(ONE, NOW + 60, "https://studio.one.example", "")));
        refused(b64("{\"alg\":\"none\"}".getBytes()) + "."
                + b64(claims(ONE, NOW + 60, "https://studio.one.example", "").getBytes()) + ".");
        refused("junk");
    }

    @Test
    void refusesWrongOrMissingAzp() throws Exception {
        refused(sign(key.getPrivate(), claims(ONE, NOW + 60, "https://evil.example", "")));
        // another instance's origin is not accepted either
        refused(sign(key.getPrivate(), claims(ONE, NOW + 60, "https://studio.two.example", "")));
        refused(sign(key.getPrivate(), "{\"iss\":\"" + ONE + "\",\"sub\":\"u\",\"sid\":\"s\",\"exp\":" + (NOW + 60) + "}"));
    }

    @Test
    void refusesPendingSession() throws Exception {
        refused(valid(",\"sts\":\"pending\""));
    }

    @Test
    void paidRuleUsesFeatureClaimWithoutLookup() throws Exception {
        ClerkTokenVerifier verifier = verifier();
        verifier.requireAccess(verifier.verify(valid(",\"fea\":\"u:smartvideo_full_access,o:team\"")));
        assertFalse(fetched.stream().anyMatch(u -> u.startsWith(ClerkTokenVerifier.CLERK_API)));
    }

    @Test
    void paidRuleFallsBackToLegacyAccessAndFailsClosed() throws Exception {
        ClerkTokenVerifier verifier = verifier();
        ClerkTokenVerifier.Identity identity = verifier.verify(valid(""));
        assertEquals(403, assertThrows(ServiceException.class, () -> verifier.requireAccess(identity)).getCode());
        userJson = "{\"public_metadata\":{\"legacy_access\":\"true\"}}";
        assertThrows(ServiceException.class, () -> verifier.requireAccess(identity));
        userJson = "{\"public_metadata\":{\"legacy_access\":true}}";
        verifier.requireAccess(identity);
        userJson = null;
        assertEquals(503, assertThrows(ServiceException.class, () -> verifier.requireAccess(identity)).getCode());
    }

    @Test
    void badSettingsTrustNobody() throws Exception {
        assertTrue(new ClerkSettings(true, "not json", 60).getInstances().isEmpty());
        assertTrue(new ClerkSettings(true, "[{\"issuer\":\"http://clerk.one.example\"}]", 60).getInstances().isEmpty());
        assertTrue(new ClerkSettings(true, "", 60).isEnabled());
    }

    @Test
    void closesLocalAccountEndpointsButNotAdminLogin() {
        assertTrue(ClerkModeInterceptor.isClosed("/auth/login"));
        assertTrue(ClerkModeInterceptor.isClosed("/auth/sendCode"));
        assertTrue(ClerkModeInterceptor.isClosed("/auth/wechat/qrcode"));
        assertTrue(ClerkModeInterceptor.isClosed("/register"));
        assertFalse(ClerkModeInterceptor.isClosed("/login"));
        assertFalse(ClerkModeInterceptor.isClosed("/auth/logout"));
        assertFalse(ClerkModeInterceptor.isClosed("/auth/clerk/login"));
    }
}

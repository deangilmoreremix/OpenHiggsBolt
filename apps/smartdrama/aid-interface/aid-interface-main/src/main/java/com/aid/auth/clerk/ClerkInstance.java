package com.aid.auth.clerk;

import java.util.List;

/**
 * One trusted Clerk instance.
 *
 * @param issuer         Clerk Frontend API origin, the token's {@code iss}
 * @param publishableKey key the web app loads ClerkJS with
 * @param signInUrl      where signed-out visitors are sent
 * @param upgradeUrl     where users without paid access are sent (may be empty)
 * @param origins        AID web origins served by this instance; also the accepted {@code azp} values
 * @param requirePaid    true = paid feature or legacy_access required; false = any signed-in user
 * @param paidFeature    Clerk Billing feature slug
 * @param muapiKeyUrl    where this site returns the signed-in user's own MuAPI key (may be empty)
 * @param secretKey      only used to read {@code public_metadata.legacy_access}; never sent to clients
 */
public record ClerkInstance(String issuer, String publishableKey, String signInUrl, String upgradeUrl,
                            List<String> origins, boolean requirePaid, String paidFeature, String secretKey,
                            String muapiKeyUrl) {

    @Override
    public String toString() {
        return "ClerkInstance[issuer=" + issuer + "]";
    }
}

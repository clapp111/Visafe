package com.visafe.global.jwt;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.mock;

import com.nimbusds.jose.JOSEException;
import com.nimbusds.jose.JWSAlgorithm;
import com.nimbusds.jose.JWSHeader;
import com.nimbusds.jose.crypto.RSASSASigner;
import com.nimbusds.jose.jwk.RSAKey;
import com.nimbusds.jose.jwk.gen.RSAKeyGenerator;
import com.nimbusds.jwt.JWTClaimsSet;
import com.nimbusds.jwt.SignedJWT;
import com.visafe.domain.member.entity.Member;
import com.visafe.domain.member.entity.MemberDetails;
import com.visafe.domain.member.service.MemberDetailsService;
import com.visafe.global.exception.CustomErrorCode;
import com.visafe.global.exception.RestApiException;
import java.time.Duration;
import java.time.Instant;
import java.util.Date;
import java.util.Optional;
import java.util.function.UnaryOperator;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.core.Authentication;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.test.util.ReflectionTestUtils;

class KeycloakTokenVerifierTest {

    private static final String ISSUER = "http://localhost:8180/realms/sso-demo";
    private static final String CLIENT_ID = "visafe-web";
    private static final String EMAIL = "worker1@demo.visafe.test";

    private static RSAKey keycloakKey;
    private static RSAKey otherKey;

    private final MemberDetailsService memberDetailsService = mock(MemberDetailsService.class);
    private KeycloakTokenVerifier verifier;

    @BeforeAll
    static void generateKeys() throws JOSEException {
        keycloakKey = new RSAKeyGenerator(2048).keyID("keycloak").generate();
        otherKey = new RSAKeyGenerator(2048).keyID("other").generate();
    }

    @BeforeEach
    void setUp() throws JOSEException {
        verifier = new KeycloakTokenVerifier(
                new KeycloakProperties(ISSUER, CLIENT_ID),
                NimbusJwtDecoder.withPublicKey(keycloakKey.toRSAPublicKey()).build(),
                memberDetailsService);

        Member worker = Member.worker(EMAIL, "{bcrypt}hash", "Nguyễn Văn An");
        ReflectionTestUtils.setField(worker, "id", 7L);
        given(memberDetailsService.loadByLoginEmail(anyString())).willReturn(Optional.empty());
        given(memberDetailsService.loadByLoginEmail(EMAIL)).willReturn(Optional.of(MemberDetails.from(worker)));
    }

    @Test
    void supportsOnlyTokensIssuedByConfiguredRealm() throws JOSEException {
        assertThat(verifier.supports(token(claims -> claims))).isTrue();
        assertThat(verifier.supports(token(claims -> claims.issuer("http://localhost:8180/realms/other"))))
                .isFalse();
        assertThat(verifier.supports(token(claims -> claims.issuer(null)))).isFalse();
        assertThat(verifier.supports("not-a-jwt")).isFalse();
    }

    @Test
    void doesNotSupportAnyTokenWhenIssuerIsNotConfigured() throws JOSEException {
        KeycloakTokenVerifier disabled =
                new KeycloakTokenVerifier(new KeycloakProperties("", CLIENT_ID), memberDetailsService);

        assertThat(disabled.supports(token(claims -> claims))).isFalse();
    }

    @Test
    void validTokenAuthenticatesMemberFoundByEmail() throws JOSEException {
        Authentication authentication = verifier.getAuthentication(token(claims -> claims));

        assertThat(authentication.isAuthenticated()).isTrue();
        assertThat(((MemberDetails) authentication.getPrincipal()).getMemberId())
                .isEqualTo(7L);
        assertThat(authentication.getAuthorities()).extracting("authority").containsExactly("ROLE_WORKER");
    }

    @Test
    void expiredTokenIsRejectedAsExpired() throws JOSEException {
        Instant issuedAt = Instant.now().minus(Duration.ofMinutes(10));
        String expired = token(claims ->
                claims.issueTime(Date.from(issuedAt)).expirationTime(Date.from(issuedAt.plus(Duration.ofMinutes(5)))));

        assertErrorCode(() -> verifier.getAuthentication(expired), CustomErrorCode.JWT_EXPIRED);
    }

    @Test
    void tokenIssuedForAnotherClientIsRejected() throws JOSEException {
        String forGrading = token(claims -> claims.claim("azp", "grading-web"));

        assertErrorCode(() -> verifier.getAuthentication(forGrading), CustomErrorCode.JWT_INVALID);
    }

    @Test
    void tokenFromAnotherIssuerIsRejected() throws JOSEException {
        String otherRealm = token(claims -> claims.issuer("http://localhost:8180/realms/other"));

        assertErrorCode(() -> verifier.getAuthentication(otherRealm), CustomErrorCode.JWT_INVALID);
    }

    @Test
    void unverifiedEmailIsRejected() throws JOSEException {
        String unverified = token(claims -> claims.claim("email_verified", false));

        assertErrorCode(() -> verifier.getAuthentication(unverified), CustomErrorCode.JWT_INVALID);
    }

    @Test
    void emailNotRegisteredInVisafeIsRejected() throws JOSEException {
        String stranger = token(claims -> claims.claim("email", "stranger@example.com"));

        assertErrorCode(() -> verifier.getAuthentication(stranger), CustomErrorCode.JWT_INVALID);
    }

    @Test
    void tokenSignedWithAnotherKeyIsRejected() throws JOSEException {
        String forged = sign(otherKey, baseClaims().build());

        assertErrorCode(() -> verifier.getAuthentication(forged), CustomErrorCode.JWT_INVALID);
    }

    /** Keycloak 액세스 토큰과 같은 클레임으로 서명한 토큰. customizer로 일부 클레임만 바꾼다. */
    private static String token(UnaryOperator<JWTClaimsSet.Builder> customizer) throws JOSEException {
        return sign(keycloakKey, customizer.apply(baseClaims()).build());
    }

    private static JWTClaimsSet.Builder baseClaims() {
        Instant now = Instant.now();
        return new JWTClaimsSet.Builder()
                .issuer(ISSUER)
                .subject("4f1c2b7e-keycloak-user-id")
                .claim("azp", CLIENT_ID)
                .claim("email", EMAIL)
                .claim("email_verified", true)
                .issueTime(Date.from(now))
                .expirationTime(Date.from(now.plus(Duration.ofMinutes(5))));
    }

    private static String sign(RSAKey key, JWTClaimsSet claims) throws JOSEException {
        SignedJWT jwt = new SignedJWT(
                new JWSHeader.Builder(JWSAlgorithm.RS256).keyID(key.getKeyID()).build(), claims);
        jwt.sign(new RSASSASigner(key));
        return jwt.serialize();
    }

    private static void assertErrorCode(Runnable call, CustomErrorCode expected) {
        assertThatThrownBy(call::run)
                .isInstanceOf(RestApiException.class)
                .extracting(e -> ((RestApiException) e).getErrorCode())
                .isEqualTo(expected);
    }
}

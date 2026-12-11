package com.visafe.global.jwt;

import com.nimbusds.jwt.JWTParser;
import com.visafe.domain.member.entity.MemberDetails;
import com.visafe.domain.member.service.MemberDetailsService;
import com.visafe.global.exception.CustomErrorCode;
import com.visafe.global.exception.RestApiException;
import java.text.ParseException;
import java.time.Duration;
import java.time.Instant;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.oauth2.core.DelegatingOAuth2TokenValidator;
import org.springframework.security.oauth2.core.OAuth2Error;
import org.springframework.security.oauth2.core.OAuth2TokenValidator;
import org.springframework.security.oauth2.core.OAuth2TokenValidatorResult;
import org.springframework.security.oauth2.jwt.BadJwtException;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtClaimValidator;
import org.springframework.security.oauth2.jwt.JwtException;
import org.springframework.security.oauth2.jwt.JwtIssuerValidator;
import org.springframework.security.oauth2.jwt.JwtValidationException;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.stereotype.Component;

/**
 * Keycloak(SSO)이 발급한 액세스 토큰 검증.
 * <ul>
 *   <li>서명은 Keycloak realm의 공개키(JWKS, RS256)로 검증한다. 공개키는 첫 요청 때 받아 오므로 서버 시작은 Keycloak과 무관하다.</li>
 *   <li>발급자(iss), 만료(exp), 이 서비스용 토큰인지(azp), 인증된 이메일인지(email_verified)를 확인한다.</li>
 *   <li>회원 ID가 서비스마다 다르므로 이메일로 회원을 찾는다. Visafe에 없는 이메일은 거부한다. (회원을 새로 만들지 않음)</li>
 * </ul>
 */
@Slf4j
@Component
public class KeycloakTokenVerifier {

    private static final String CLAIM_AZP = "azp";
    private static final String CLAIM_EMAIL = "email";
    private static final String CLAIM_EMAIL_VERIFIED = "email_verified";
    private static final String ERROR_EXPIRED = "jwt_expired";
    private static final Duration CLOCK_SKEW = Duration.ofSeconds(60);

    private final KeycloakProperties properties;
    private final NimbusJwtDecoder jwtDecoder;
    private final MemberDetailsService memberDetailsService;

    @Autowired
    public KeycloakTokenVerifier(KeycloakProperties properties, MemberDetailsService memberDetailsService) {
        this(
                properties,
                properties.enabled()
                        ? NimbusJwtDecoder.withJwkSetUri(properties.jwkSetUri()).build()
                        : null,
                memberDetailsService);
    }

    /** 테스트에서 공개키를 직접 넣은 디코더를 쓰기 위한 생성자. 검증 규칙은 여기서 붙인다. */
    KeycloakTokenVerifier(
            KeycloakProperties properties, NimbusJwtDecoder jwtDecoder, MemberDetailsService memberDetailsService) {
        this.properties = properties;
        this.jwtDecoder = jwtDecoder;
        this.memberDetailsService = memberDetailsService;
        if (jwtDecoder != null) {
            jwtDecoder.setJwtValidator(validator(properties));
        }
    }

    /** Keycloak 설정이 켜져 있고 토큰의 발급자가 이 realm이면 true. 서명은 아직 확인하지 않는다. */
    public boolean supports(String token) {
        if (jwtDecoder == null) {
            return false;
        }
        try {
            return properties
                    .issuerUri()
                    .equals(JWTParser.parse(token).getJWTClaimsSet().getIssuer());
        } catch (ParseException e) {
            return false;
        }
    }

    /** Keycloak 액세스 토큰을 검증하고 회원 인증 정보를 만든다. 유효하지 않으면 {@link RestApiException}. */
    public Authentication getAuthentication(String token) {
        Jwt jwt = decode(token);
        MemberDetails member = memberDetailsService
                .loadByLoginEmail(jwt.getClaimAsString(CLAIM_EMAIL))
                .orElseThrow(() -> new RestApiException(CustomErrorCode.JWT_INVALID));
        return UsernamePasswordAuthenticationToken.authenticated(member, null, member.getAuthorities());
    }

    private Jwt decode(String token) {
        try {
            return jwtDecoder.decode(token);
        } catch (JwtValidationException e) {
            boolean expired = e.getErrors().stream().anyMatch(error -> ERROR_EXPIRED.equals(error.getErrorCode()));
            throw new RestApiException(expired ? CustomErrorCode.JWT_EXPIRED : CustomErrorCode.JWT_INVALID);
        } catch (BadJwtException e) {
            throw new RestApiException(CustomErrorCode.JWT_INVALID);
        } catch (JwtException e) {
            // JWKS를 받지 못한 경우 (Keycloak 중지·주소 오류)
            log.warn("[인증] Keycloak 공개키 조회 실패 - reason={}", e.getMessage());
            throw new RestApiException(CustomErrorCode.JWT_INVALID);
        }
    }

    private static OAuth2TokenValidator<Jwt> validator(KeycloakProperties properties) {
        return new DelegatingOAuth2TokenValidator<>(
                KeycloakTokenVerifier::validateNotExpired,
                new JwtIssuerValidator(properties.issuerUri()),
                new JwtClaimValidator<String>(CLAIM_AZP, properties.clientId()::equals),
                new JwtClaimValidator<Boolean>(CLAIM_EMAIL_VERIFIED, Boolean.TRUE::equals));
    }

    /** 만료는 다른 검증 실패와 구분해야(JWT_EXPIRED → 프론트가 토큰 갱신) 하므로 직접 확인한다. */
    private static OAuth2TokenValidatorResult validateNotExpired(Jwt jwt) {
        Instant expiresAt = jwt.getExpiresAt();
        if (expiresAt == null || Instant.now().minus(CLOCK_SKEW).isAfter(expiresAt)) {
            return OAuth2TokenValidatorResult.failure(new OAuth2Error(ERROR_EXPIRED));
        }
        return OAuth2TokenValidatorResult.success();
    }
}

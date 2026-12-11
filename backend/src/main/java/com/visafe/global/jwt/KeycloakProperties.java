package com.visafe.global.jwt;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.util.StringUtils;

/**
 * Keycloak(SSO) 설정 (application.yml의 visafe.keycloak.*).
 *
 * @param issuerUri realm 주소 (예: http://localhost:8180/realms/sso-demo). 비어 있으면 Keycloak 토큰을 받지 않는다.
 * @param clientId Visafe 프론트의 클라이언트 ID. 토큰의 azp가 이 값일 때만 받는다.
 */
@ConfigurationProperties("visafe.keycloak")
public record KeycloakProperties(String issuerUri, String clientId) {

    public boolean enabled() {
        return StringUtils.hasText(issuerUri);
    }

    public String jwkSetUri() {
        return issuerUri + "/protocol/openid-connect/certs";
    }
}

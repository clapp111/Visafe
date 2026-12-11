export const apiProxyTarget =
  process.env.API_PROXY_TARGET ?? "http://localhost:8080";

/** Keycloak(SSO). 기본값은 backend/compose.yaml의 Keycloak과 realm(sso-demo)이다. */
export const keycloakConfig = {
  url: process.env.NEXT_PUBLIC_KEYCLOAK_URL ?? "http://localhost:8180",
  realm: process.env.NEXT_PUBLIC_KEYCLOAK_REALM ?? "sso-demo",
  clientId: process.env.NEXT_PUBLIC_KEYCLOAK_CLIENT_ID ?? "visafe-web",
};

import Keycloak from "keycloak-js";
import { keycloakConfig } from "@/shared/config";

let keycloak: Keycloak | undefined;
let initialization: Promise<boolean> | undefined;

// 브라우저에서만 만든다. (서버 렌더링 중에는 window가 없음)
function getKeycloak() {
  keycloak ??= new Keycloak(keycloakConfig);
  return keycloak;
}

/**
 * Keycloak SSO 세션을 확인한다. 로그인 화면으로 보내지 않고 숨은 iframe으로 확인하며, 세션이 있으면 true.
 * 다른 서비스에서 이미 로그인했다면 여기서 바로 토큰을 받는다. 한 번만 초기화한다.
 */
export function initKeycloak(onLogout: () => void): Promise<boolean> {
  initialization ??= getKeycloak().init({
    onLoad: "check-sso",
    pkceMethod: "S256",
    silentCheckSsoRedirectUri: `${window.location.origin}/silent-check-sso.html`,
  });
  // 다른 서비스에서 로그아웃해 SSO 세션이 끝나면 불린다. (세션 확인 iframe)
  getKeycloak().onAuthLogout = onLogout;
  return initialization;
}

export function getKeycloakToken(): string | undefined {
  return getKeycloak().token;
}

/** 액세스 토큰을 새로 받는다. (리프레시 토큰은 keycloak-js가 메모리에 들고 있음) */
export async function refreshKeycloakToken(): Promise<string | undefined> {
  await getKeycloak().updateToken(-1);
  return getKeycloak().token;
}

/** Keycloak 로그인 화면으로 이동한다. 로그인하면 redirectUri로 돌아온다. */
export function loginWithKeycloak(redirectUri: string): Promise<void> {
  return getKeycloak().login({ redirectUri });
}

/** Keycloak SSO 세션을 끝내고 redirectUri로 돌아온다. 같은 SSO를 쓰는 다른 서비스도 로그아웃된다. */
export function logoutFromKeycloak(redirectUri: string): Promise<void> {
  return getKeycloak().logout({ redirectUri });
}

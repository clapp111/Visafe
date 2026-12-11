import axios, { isAxiosError, type InternalAxiosRequestConfig } from "axios";
import { routes } from "@/shared/config";
import { getApiErrorCode } from "./error";
import {
  getKeycloakToken,
  initKeycloak,
  logoutFromKeycloak,
  refreshKeycloakToken,
} from "./keycloak";

type SessionRequest = InternalAxiosRequestConfig & {
  sessionVersion?: number;
  retried?: boolean;
};

const options = {
  baseURL: "/api/v1",
  allowAbsoluteUrls: false,
};

export const api = axios.create(options);
export const authApi = axios.create(options);

let accessToken: string | null = null;
let sessionVersion = 0;
let refresh: { version: number; request: Promise<void> } | undefined;
let logout: Promise<void> | undefined;
let onSessionExpired: (() => void) | undefined;

export function setAccessToken(token: string | null) {
  accessToken = token;
  sessionVersion += 1;
}

export function setSessionExpiredHandler(handler: () => void) {
  onSessionExpired = handler;
  return () => {
    if (onSessionExpired === handler) {
      onSessionExpired = undefined;
    }
  };
}

/** Keycloak SSO 세션이 있으면 그 액세스 토큰으로 세션을 복원한다. 세션이 없으면 false. */
export async function restoreAccessToken(): Promise<boolean> {
  const authenticated = await initKeycloak(() => {
    setAccessToken(null);
    onSessionExpired?.();
  });
  const token = authenticated ? getKeycloakToken() : undefined;
  setAccessToken(token ?? null);
  return token !== undefined;
}

export function reissueAccessToken(): Promise<void> {
  const version = sessionVersion;
  if (refresh?.version === version) {
    return refresh.request;
  }

  const request = refreshKeycloakToken()
    .then((token) => {
      if (version !== sessionVersion || !token) {
        throw new Error("Unable to restore the access token");
      }

      accessToken = token;
    })
    .finally(() => {
      if (refresh?.version === version) {
        refresh = undefined;
      }
    });

  refresh = { version, request };
  return request;
}

export function logoutSession(): Promise<void> {
  if (logout) {
    return logout;
  }

  // Let any pending token refresh finish before ending the Keycloak session.
  logout = Promise.resolve(refresh?.request)
    .catch(() => undefined)
    .then(async () => {
      setAccessToken(null);
      await logoutFromKeycloak(`${window.location.origin}${routes.login}`);
    })
    .finally(() => {
      logout = undefined;
    });
  return logout;
}

api.interceptors.request.use(
  (config: SessionRequest) => {
    config.sessionVersion = sessionVersion;
    if (accessToken) {
      config.headers.set("Authorization", `Bearer ${accessToken}`);
    }

    return config;
  },
  undefined,
  { synchronous: true },
);

api.interceptors.response.use(undefined, async (error: unknown) => {
  if (
    !isAxiosError(error) ||
    error.response?.status !== 401 ||
    getApiErrorCode(error) !== "JWT_EXPIRED"
  ) {
    throw error;
  }

  const request: SessionRequest | undefined = error.config;
  const version = sessionVersion;
  if (
    !request ||
    request.retried ||
    request.sessionVersion !== version ||
    !accessToken ||
    logout
  ) {
    throw error;
  }

  request.retried = true;
  try {
    if (request.headers.get("Authorization") === `Bearer ${accessToken}`) {
      await reissueAccessToken();
    }
  } catch (refreshError) {
    if (version === sessionVersion && !logout) {
      setAccessToken(null);
      onSessionExpired?.();
    }
    throw refreshError;
  }

  if (version !== sessionVersion || logout) {
    throw error;
  }

  return api.request(request);
});

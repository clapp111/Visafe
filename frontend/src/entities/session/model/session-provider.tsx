"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useState } from "react";
import type { ReactNode } from "react";
import {
  loginWithKeycloak,
  restoreAccessToken,
  setAccessToken,
  setSessionExpiredHandler,
  type components,
} from "@/shared/api";
import { routes } from "@/shared/config";
import { fetchCurrentMember, useLogoutMutation } from "../api/session";
import { getLoginPath } from "./navigation";
import type { SessionMember } from "./types";

type Session =
  | { status: "restoring" | "guest" | "signed-out"; member?: undefined }
  | { status: "authenticated"; member: SessionMember };

type MemberLanguage = Pick<
  components["schemas"]["MemberResponse"],
  "id" | "uiLanguage"
>;

interface SessionContextValue {
  session: Session;
  /** Keycloak 로그인 화면으로 이동한다. 로그인하면 redirectUri로 돌아온다. */
  login: (redirectUri: string) => Promise<void>;
  logout: () => Promise<void>;
  updateMemberLanguage: (member: MemberLanguage) => void;
  /** Keycloak 세션 확인이나 Visafe 회원 확인에 실패한 이유 */
  loginError: unknown;
}

const SessionContext = createContext<SessionContextValue | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [session, setSession] = useState<Session>({ status: "restoring" });
  const [loginError, setLoginError] = useState<unknown>(null);
  const logoutMutation = useLogoutMutation();

  useEffect(() => {
    let active = true;
    const unregister = setSessionExpiredHandler(() => {
      queryClient.clear();
      setSession({ status: "guest" });
      router.replace(getLoginPath(window.location));
    });

    async function restoreSession() {
      try {
        const restored = await restoreAccessToken();
        if (!active) {
          return;
        }
        if (!restored) {
          setSession({ status: "guest" });
          return;
        }

        const member = await fetchCurrentMember();
        if (active) {
          setSession({ status: "authenticated", member });
        }
      } catch (error) {
        if (active) {
          setAccessToken(null);
          setLoginError(error);
          setSession({ status: "guest" });
        }
      }
    }

    void restoreSession();
    return () => {
      active = false;
      unregister();
    };
  }, [queryClient, router]);

  async function login(redirectUri: string) {
    await loginWithKeycloak(redirectUri);
  }

  async function logout() {
    if (logoutMutation.isPending) {
      return;
    }

    await logoutMutation.mutateAsync();
    queryClient.clear();
    setSession({ status: "signed-out" });
    router.replace(routes.login);
  }

  function updateMemberLanguage({ id, uiLanguage }: MemberLanguage) {
    if (id === undefined || (uiLanguage !== "ko" && uiLanguage !== "vi")) {
      return;
    }

    setSession((current) =>
      current.status === "authenticated" && current.member.id === id
        ? { ...current, member: { ...current.member, uiLanguage } }
        : current,
    );
  }

  return (
    <SessionContext.Provider
      value={{
        session,
        login,
        logout,
        updateMemberLanguage,
        loginError,
      }}
    >
      {children}
    </SessionContext.Provider>
  );
}

export function useSession() {
  const value = useContext(SessionContext);
  if (value === null) {
    throw new Error("SessionProvider is required");
  }

  return value;
}

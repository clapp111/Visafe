"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { getPostLoginPath, useSession } from "@/entities/session";
import { routes } from "@/shared/config";
import { useCurrentLanguage } from "@/shared/i18n";
import { Alert, Button, InfoIcon } from "@/shared/ui";
import { LOGIN_LABELS } from "../model/labels";

export function LoginPage() {
  const labels = LOGIN_LABELS[useCurrentLanguage()];
  const router = useRouter();
  const { session, login, loginError } = useSession();
  const [isRedirecting, setIsRedirecting] = useState(false);
  const isSubmitting = session.status === "restoring" || isRedirecting;

  // Keycloak에서 로그인하고 돌아왔거나, 다른 서비스의 SSO 세션으로 이미 로그인된 경우
  useEffect(() => {
    if (session.status === "authenticated") {
      const returnTo = new URLSearchParams(window.location.search).get("next");
      router.replace(getPostLoginPath(session.member.role, returnTo));
    }
  }, [router, session]);

  function handleLogin() {
    if (isSubmitting) {
      return;
    }

    setIsRedirecting(true);
    // 돌아올 때도 이 화면(next 포함)으로 와서 역할에 맞는 화면으로 이동한다.
    void login(window.location.href).catch(() => setIsRedirecting(false));
  }

  return (
    <div className="mx-auto max-w-[1200px] px-6 pt-6 pb-20">
      <nav aria-label={labels.breadcrumb} className="mb-8 text-sm text-muted">
        <Link href={routes.home} className="text-muted underline">
          {labels.home}
        </Link>
        <span aria-hidden="true" className="mx-2">
          &gt;
        </span>
        <span aria-current="page">{labels.title}</span>
      </nav>

      <div className="mx-auto flex max-w-[520px] flex-col gap-6">
        <div className="flex flex-col gap-3">
          <h1 className="text-5xl font-bold tracking-[-0.5px]">
            {labels.title}
          </h1>
          <p className="text-muted">{labels.description}</p>
        </div>

        {loginError !== null && session.status === "guest" && (
          <Alert tone="danger" accent="left" title={labels.loginUnavailable}>
            {labels.failedHint}
          </Alert>
        )}
        <div className="rounded-lg border border-border bg-surface p-8">
          <Button
            onClick={handleLogin}
            disabled={isSubmitting}
            className="w-full"
          >
            {isSubmitting ? labels.submitting : labels.submit}
          </Button>
        </div>

        <div className="flex items-start gap-3 rounded-md bg-surface-muted px-5 py-4">
          <InfoIcon size={24} className="mt-0.5 shrink-0 text-primary" />
          <p className="text-sm text-muted">
            {labels.guestHint}{" "}
            <Link
              href={routes.home}
              className="font-bold text-primary underline"
            >
              {labels.guestLink}
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}

import { useMutation } from "@tanstack/react-query";
import { api, logoutSession, type components } from "@/shared/api";
import type { SessionMember } from "../model/types";

export async function fetchCurrentMember(): Promise<SessionMember> {
  const { data } =
    await api.get<components["schemas"]["MemberResponse"]>("/members/me");
  const { name, role } = data ?? {};
  if (
    typeof name !== "string" ||
    (role !== "EMPLOYER" && role !== "WORKER" && role !== "ADMIN")
  ) {
    throw new Error("Unable to verify the current member");
  }

  return { ...data, name, role };
}

export function useLogoutMutation() {
  return useMutation({ mutationFn: logoutSession });
}

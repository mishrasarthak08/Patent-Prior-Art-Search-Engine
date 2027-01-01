"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  api,
  ApiError,
  getConfidential,
  getWorkspaceId,
  hasRole,
  ROLE_RANK,
  SESSION_EXPIRED_EVENT,
  setConfidential as storeConfidential,
  setWorkspaceId,
  type User,
  type Workspace,
} from "./api";

type SessionState = {
  user: User;
  workspaces: Workspace[];
  workspace: Workspace;
  role: Workspace["role"];
  can: (min: keyof typeof ROLE_RANK) => boolean;
  confidential: boolean;
  setConfidential: (on: boolean) => void;
  switchWorkspace: (id: string) => void;
  refresh: () => Promise<void>;
  logout: () => Promise<void>;
};

const Ctx = createContext<SessionState | null>(null);

export function useSession(): SessionState {
  const v = useContext(Ctx);
  if (!v) throw new Error("useSession must be used inside <SessionProvider>");
  return v;
}

type Boot =
  | { state: "loading" }
  | { state: "error"; message: string }
  | { state: "ready"; user: User; workspaces: Workspace[]; workspaceId: string };

// Loads the signed-in user and their workspaces. No React state is touched here.
async function fetchBoot(): Promise<Boot | "login"> {
  try {
    const [user, workspaces] = await Promise.all([api.me(), api.workspaces()]);
    if (workspaces.length === 0) return { state: "error", message: "Your account is not a member of any workspace." };
    const stored = getWorkspaceId();
    const ws =
      workspaces.find((w) => w.id === stored) ??
      workspaces.find((w) => w.id === user.default_workspace_id) ??
      workspaces[0];
    setWorkspaceId(ws.id);
    return { state: "ready", user, workspaces, workspaceId: ws.id };
  } catch (e) {
    if (e instanceof ApiError && e.unauthenticated) return "login";
    return { state: "error", message: (e as Error).message };
  }
}

export function SessionProvider({
  children,
  fallback,
  errorView,
}: {
  children: React.ReactNode;
  fallback: React.ReactNode;
  errorView: (message: string, retry: () => void) => React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [boot, setBoot] = useState<Boot>({ state: "loading" });
  const [confidential, setConf] = useState(getConfidential);
  // Bumped on workspace switch so pages remount and refetch with the new X-Workspace-Id.
  const [epoch, setEpoch] = useState(0);

  const toLogin = useCallback(
    (reason?: string) => {
      setWorkspaceId(null);
      const next = encodeURIComponent(window.location.pathname + window.location.search);
      router.replace(`/login?next=${next}${reason ? `&reason=${reason}` : ""}`);
    },
    [router],
  );

  const apply = useCallback(
    (b: Boot | "login") => {
      if (b === "login") toLogin();
      else setBoot(b);
    },
    [toLogin],
  );
  const load = useCallback(async () => apply(await fetchBoot()), [apply]);

  useEffect(() => {
    let live = true;
    fetchBoot().then((b) => live && apply(b));
    const onExpired = () => toLogin("expired");
    const onConf = () => setConf(getConfidential());
    window.addEventListener(SESSION_EXPIRED_EVENT, onExpired);
    window.addEventListener("pase:confidential", onConf);
    return () => {
      live = false;
      window.removeEventListener(SESSION_EXPIRED_EVENT, onExpired);
      window.removeEventListener("pase:confidential", onConf);
    };
  }, [apply, toLogin]);

  const value = useMemo<SessionState | null>(() => {
    if (boot.state !== "ready") return null;
    const workspace = boot.workspaces.find((w) => w.id === boot.workspaceId) ?? boot.workspaces[0];
    return {
      user: boot.user,
      workspaces: boot.workspaces,
      workspace,
      role: workspace.role,
      can: (min) => hasRole(workspace.role, min),
      confidential,
      setConfidential: (on) => {
        storeConfidential(on);
        setConf(on);
      },
      switchWorkspace: (id) => {
        setWorkspaceId(id);
        setBoot({ ...boot, workspaceId: id });
        setEpoch((n) => n + 1);
        if (pathname !== "/app") router.push("/app");
      },
      refresh: load,
      logout: async () => {
        try {
          await api.logout();
        } finally {
          setWorkspaceId(null);
          storeConfidential(false);
          router.replace("/login");
        }
      },
    };
  }, [boot, confidential, load, pathname, router]);

  if (boot.state === "loading") return <>{fallback}</>;
  if (boot.state === "error") return <>{errorView(boot.message, () => void load())}</>;
  return (
    <Ctx.Provider value={value}>
      <React.Fragment key={`${boot.workspaceId}:${epoch}`}>{children}</React.Fragment>
    </Ctx.Provider>
  );
}

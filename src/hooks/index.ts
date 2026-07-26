import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { ipc } from "@/bindings/internal";
import { useSession } from "@/stores";

export function useHealth() {
  return useQuery({
    queryKey: ["health"],
    queryFn: () => ipc.health(),
    refetchInterval: 30_000,
  });
}

export function useModules() {
  return useQuery({
    queryKey: ["modules"],
    queryFn: () => ipc.modulesList(),
  });
}

/** Runtime health per module id (SDK lifecycle parity). Mirrors useModules'
 * fetch pattern; polls so degraded/unhealthy states surface without a reload. */
export function useModuleHealth() {
  return useQuery({
    queryKey: ["module-health"],
    queryFn: () => ipc.moduleHealth(),
    refetchInterval: 30_000,
  });
}

export function useAuth() {
  const setSession = useSession((s) => s.setSession);
  const clear = useSession((s) => s.clear);

  const session = useQuery({
    queryKey: ["auth-session"],
    queryFn: () => ipc.authSession(),
  });

  const login = useMutation({
    mutationFn: (vars: { username: string; password: string }) =>
      ipc.authLogin(vars.username, vars.password),
    onSuccess: (s) => setSession(s),
  });

  const logout = useMutation({
    mutationFn: () => {
      const tok = useSession.getState().session?.token;
      return tok ? ipc.authLogout(tok) : Promise.resolve();
    },
    onSuccess: () => clear(),
  });

  return { session, login, logout };
}

export function useLogs() {
  return useQuery({
    queryKey: ["logs"],
    queryFn: () => ipc.logRecent(200),
    refetchInterval: 2000,
  });
}

export function useLogStats() {
  return useQuery({
    queryKey: ["log-stats"],
    queryFn: () => ipc.logStats(),
    refetchInterval: 5000,
  });
}

export function useConfig() {
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: ["config"],
    queryFn: () => ipc.configGet(),
  });
  const setFlag = useMutation({
    mutationFn: (vars: { key: string; value: boolean }) =>
      ipc.configSetFlag(vars.key, vars.value),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["config"] }),
  });
  return { query, setFlag };
}

export { useLicense, useActivateLicense, useEntitlement } from "@/hooks/useLicense";

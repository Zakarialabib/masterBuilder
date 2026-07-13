import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/hooks";

export function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [username, setUsername] = useState("admin");
  const [password, setPassword] = useState("admin123");
  const [err, setErr] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    try {
      await login.mutateAsync({ username, password });
      navigate("/");
    } catch (e) {
      setErr(String(e));
    }
  };

  return (
    <div className="flex h-full items-center justify-center">
      <form
        onSubmit={submit}
        className="w-80 space-y-4 rounded-xl border border-neutral-800 bg-neutral-900/60 p-6"
      >
        <h1 className="text-xl font-semibold">Sign in</h1>
        <input
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          placeholder="Username"
          className="w-full rounded-md bg-neutral-800 px-3 py-2 outline-none"
        />
        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Password"
          className="w-full rounded-md bg-neutral-800 px-3 py-2 outline-none"
        />
        {err && <p className="text-sm text-red-400">{err}</p>}
        <button
          type="submit"
          disabled={login.isPending}
          className="w-full rounded-md bg-blue-600 py-2 font-medium hover:bg-blue-500 disabled:opacity-50"
        >
          {login.isPending ? "…" : "Login"}
        </button>
        <p className="text-xs text-neutral-500">Default: admin / admin123</p>
      </form>
    </div>
  );
}

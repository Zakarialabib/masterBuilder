import { useState } from "react";
import { Lock, CheckCircle2, X } from "lucide-react";
import { useActivateLicense } from "@/hooks/useLicense";
import { notify } from "@/stores/notifications";

export interface PaywallProps {
  feature: string;
  requiredTier: "pro" | "enterprise";
  onClose: () => void;
}

const COPY: Record<string, { title: string; perks: string[] }> = {
  pro: {
    title: "Master Pro",
    perks: ["AI features & RAG", "Deliverability engine", "Vault / secrets"],
  },
  enterprise: {
    title: "Master Enterprise",
    perks: ["SSO / SAML", "Audit log export", "Priority support"],
  },
};

export function Paywall({ feature, requiredTier, onClose }: PaywallProps) {
  const [key, setKey] = useState("");
  const activate = useActivateLicense();
  const copy = COPY[requiredTier];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={onClose}>
      <div
        className="w-full max-w-md rounded-xl border border-neutral-800 bg-neutral-900 p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-2">
            <Lock className="h-5 w-5 text-violet-400" />
            <h3 className="text-lg font-semibold">{copy.title} required</h3>
          </div>
          <button onClick={onClose} className="text-neutral-500 hover:text-neutral-200">
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-2 text-sm text-neutral-400">
          The feature <code className="rounded bg-neutral-800 px-1">{feature}</code> is gated to{" "}
          {copy.title}. Activate a license to continue.
        </p>

        <ul className="mt-3 space-y-1 text-sm text-neutral-300">
          {copy.perks.map((p) => (
            <li key={p} className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-400" /> {p}
            </li>
          ))}
        </ul>

        <div className="mt-4 flex gap-2">
          <input
            value={key}
            onChange={(e) => setKey(e.target.value)}
            placeholder="PRO-XXXX or ENT-XXXX"
            className="flex-1 rounded border border-neutral-700 bg-neutral-950 px-3 py-2 text-sm"
          />
          <button
            disabled={activate.isPending || !key}
            onClick={() =>
              activate.mutateAsync(key).then(onClose).catch(() => {})
            }
            className="rounded bg-violet-600 px-3 py-2 text-sm font-medium hover:bg-violet-500 disabled:opacity-50"
          >
            {activate.isPending ? "Activating…" : "Activate"}
          </button>
        </div>
        <p className="mt-2 text-[11px] text-neutral-500">
          Demo: enter <code>PRO-ABCD</code> or <code>ENT-ABCD</code> to unlock.
        </p>
      </div>
    </div>
  );
}

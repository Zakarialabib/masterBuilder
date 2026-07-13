import { CheckCircle2, Info, XCircle, X } from "lucide-react";
import { useNotify, type Notification } from "@/stores/notifications";

const kindStyle: Record<Notification["kind"], string> = {
  info: "border-sky-500/40 bg-sky-500/10 text-sky-200",
  success: "border-emerald-500/40 bg-emerald-500/10 text-emerald-200",
  error: "border-rose-500/40 bg-rose-500/10 text-rose-200",
  progress: "border-violet-500/40 bg-violet-500/10 text-violet-100",
};

const kindIcon: Record<Notification["kind"], typeof Info> = {
  info: Info,
  success: CheckCircle2,
  error: XCircle,
  progress: Info,
};

export function Toaster() {
  const items = useNotify((s) => s.items);
  const dismiss = useNotify((s) => s.dismiss);

  return (
    <div className="pointer-events-none fixed bottom-4 right-4 z-50 flex w-80 flex-col gap-2">
      {items.map((n) => {
        const Icon = kindIcon[n.kind];
        return (
          <div
            key={n.id}
            className={`pointer-events-auto rounded-lg border px-3 py-2 text-sm shadow-lg backdrop-blur ${kindStyle[n.kind]}`}
          >
            <div className="flex items-start gap-2">
              <Icon className="mt-0.5 h-4 w-4 shrink-0" />
              <div className="min-w-0 flex-1">
                <div className="font-medium">{n.title}</div>
                {n.message && <div className="mt-0.5 break-words text-xs opacity-80">{n.message}</div>}
                {n.kind === "progress" && (
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded bg-white/15">
                    <div
                      className="h-full bg-violet-400 transition-all"
                      style={{ width: `${Math.max(0, Math.min(100, n.progress ?? 0))}%` }}
                    />
                  </div>
                )}
              </div>
              <button
                onClick={() => dismiss(n.id)}
                className="shrink-0 rounded p-0.5 opacity-60 hover:opacity-100"
                aria-label="dismiss"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { X, ChevronRight, ChevronLeft, Check, Sparkles } from "lucide-react";
import type { ModuleInfo } from "@/bindings/internal";

interface WizardProps {
  modules: ModuleInfo[];
  onClose: () => void;
  onActivate: (moduleId: string) => void;
}

const STEPS = ["Welcome", "Suite", "Modules", "Review"] as const;

/**
 * First-run / "add module" onboarding wizard. Each step cross-fades; a progress
 * rail shows position. The wizard emits (via callbacks) the user's choices —
 * it does NOT import/install remote code (no marketplace yet), it just surfaces
 * the local module catalog and activates selections through the existing IPC.
 */
export function SetupWizard({ modules, onClose, onActivate }: WizardProps) {
  const [step, setStep] = useState(0);
  const [suite, setSuite] = useState<"signage" | "crm" | "blank">("crm");
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const toggle = (id: string) =>
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const next = () => setStep((s) => Math.min(s + 1, STEPS.length - 1));
  const prev = () => setStep((s) => Math.max(s - 1, 0));

  const finish = () => {
    selected.forEach((id) => onActivate(id));
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 16 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96 }}
        transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
        className="relative w-full max-w-2xl overflow-hidden rounded-3xl border border-white/10 bg-neutral-900/90 shadow-2xl shadow-black/50 backdrop-blur-2xl"
      >
        <button
          onClick={onClose}
          className="absolute right-4 top-4 rounded-full p-1.5 text-neutral-400 transition hover:bg-white/10 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>

        {/* progress rail */}
        <div className="flex gap-1.5 px-6 pt-6">
          {STEPS.map((label, i) => (
            <div key={label} className="flex-1">
              <div
                className={`h-1 rounded-full transition-colors duration-300 ${
                  i <= step ? "bg-violet-500" : "bg-neutral-700"
                }`}
              />
              <div className="mt-1.5 text-[10px] uppercase tracking-wide text-neutral-500">
                {label}
              </div>
            </div>
          ))}
        </div>

        <div className="min-h-[280px] px-6 py-6">
          <AnimatePresence mode="wait">
            <motion.div
              key={step}
              initial={{ opacity: 0, x: 24 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -24 }}
              transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
            >
              {step === 0 && (
                <div className="flex flex-col items-center text-center">
                  <div className="mb-4 rounded-2xl bg-violet-500/15 p-4 text-violet-300">
                    <Sparkles className="h-8 w-8" />
                  </div>
                  <h2 className="text-2xl font-semibold text-neutral-50">Welcome to Master</h2>
                  <p className="mt-2 max-w-md text-sm text-neutral-400">
                    A portable app core. In a few steps we'll pick a suite and the modules you
                    want active. You can change all of this later from the Modules page.
                  </p>
                </div>
              )}

              {step === 1 && (
                <div>
                  <h2 className="text-xl font-semibold text-neutral-50">Choose a suite</h2>
                  <p className="mt-1 text-sm text-neutral-400">
                    The suite sets sensible defaults for which module category is front-and-center.
                  </p>
                  <div className="mt-4 grid grid-cols-3 gap-3">
                    {(["crm", "signage", "blank"] as const).map((s) => (
                      <button
                        key={s}
                        onClick={() => setSuite(s)}
                        className={`rounded-xl border p-4 text-left transition ${
                          suite === s
                            ? "border-violet-500 bg-violet-500/10"
                            : "border-white/10 bg-white/[0.03] hover:border-white/20"
                        }`}
                      >
                        <div className="text-sm font-medium capitalize text-neutral-100">{s}</div>
                        <div className="mt-1 text-xs text-neutral-500">
                          {s === "crm" && "Business suite (CRM, invoicing)"}
                          {s === "signage" && "Signage suite (displays, playlists)"}
                          {s === "blank" && "Empty core, pick modules yourself"}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {step === 2 && (
                <div>
                  <h2 className="text-xl font-semibold text-neutral-50">Pick your modules</h2>
                  <p className="mt-1 text-sm text-neutral-400">
                    Select the modules to activate now. Selected modules start automatically.
                  </p>
                  <div className="mt-4 max-h-56 space-y-2 overflow-auto pr-1">
                    {modules.map((m) => {
                      const on = selected.has(m.id);
                      return (
                        <button
                          key={m.id}
                          onClick={() => toggle(m.id)}
                          className={`flex w-full items-center justify-between rounded-xl border p-3 text-left transition ${
                            on
                              ? "border-violet-500 bg-violet-500/10"
                              : "border-white/10 bg-white/[0.03] hover:border-white/20"
                          }`}
                        >
                          <div>
                            <div className="text-sm font-medium text-neutral-100">{m.name}</div>
                            <div className="text-xs text-neutral-500">
                              {m.classification} · {m.signed ? "signed" : "unsigned"}
                            </div>
                          </div>
                          <div
                            className={`flex h-5 w-5 items-center justify-center rounded-full border ${
                              on ? "border-violet-500 bg-violet-500 text-white" : "border-neutral-600"
                            }`}
                          >
                            {on && <Check className="h-3 w-3" />}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {step === 3 && (
                <div>
                  <h2 className="text-xl font-semibold text-neutral-50">Review & activate</h2>
                  <p className="mt-1 text-sm text-neutral-400">
                    Suite <span className="text-violet-300">{suite}</span> ·{" "}
                    {selected.size} module{selected.size === 1 ? "" : "s"} selected.
                  </p>
                  <div className="mt-4 space-y-1.5 text-sm text-neutral-300">
                    {[...selected].map((id) => (
                      <div key={id} className="flex items-center gap-2">
                        <Check className="h-3.5 w-3.5 text-emerald-400" /> {id}
                      </div>
                    ))}
                    {selected.size === 0 && (
                      <div className="text-neutral-500">No modules selected — you can add them later.</div>
                    )}
                  </div>
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        </div>

        <div className="flex items-center justify-between border-t border-white/10 px-6 py-4">
          <button
            onClick={prev}
            disabled={step === 0}
            className="flex items-center gap-1 rounded-md px-3 py-1.5 text-sm text-neutral-300 transition hover:bg-white/10 disabled:opacity-30"
          >
            <ChevronLeft className="h-4 w-4" /> Back
          </button>
          {step === STEPS.length - 1 ? (
            <button
              onClick={finish}
              className="flex items-center gap-1 rounded-md bg-violet-600 px-4 py-1.5 text-sm font-medium text-white transition hover:bg-violet-500"
            >
              <Check className="h-4 w-4" /> Activate
            </button>
          ) : (
            <button
              onClick={next}
              className="flex items-center gap-1 rounded-md bg-violet-600 px-4 py-1.5 text-sm font-medium text-white transition hover:bg-violet-500"
            >
              Next <ChevronRight className="h-4 w-4" />
            </button>
          )}
        </div>
      </motion.div>
    </div>
  );
}

import { useState } from "react";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import {
  X,
  ChevronRight,
  ChevronLeft,
  Check,
  Sparkles,
  Briefcase,
  MonitorPlay,
  Layers,
  Boxes,
  ShieldCheck,
  Cpu,
  Database,
  Zap,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useInRouterContext, useNavigate } from "react-router-dom";
import type { ModuleInfo } from "@/bindings/internal";
import { useUi } from "@/stores";

interface WizardProps {
  modules: ModuleInfo[];
  onClose: () => void;
  onActivate: (moduleId: string) => void;
}

const STEPS = ["Welcome", "Suite", "Modules", "Configure", "Review"] as const;
type SuiteKey = "crm" | "signage" | "blank";

interface SuiteDef {
  id: SuiteKey;
  title: string;
  tagline: string;
  description: string;
  icon: LucideIcon;
  accent: string; // tailwind text color class
  /** Module ids this suite will pre-select (when present in the catalog). */
  presetModuleIds: string[];
  bullets: { icon: LucideIcon; text: string }[];
}

const SUITES: SuiteDef[] = [
  {
    id: "crm",
    title: "CRM",
    tagline: "Customer relationships & sales",
    description:
      "Front-and-center tools for contacts, deals, invoicing and customer comms. Built for sales teams and operators.",
    icon: Briefcase,
    accent: "text-sky-400",
    presetModuleIds: ["crm", "contacts", "invoicing", "calendar", "campaigns"],
    bullets: [
      { icon: Database, text: "Contacts, deals & pipeline" },
      { icon: Zap, text: "Invoicing & payment tracking" },
      { icon: Boxes, text: "Campaigns & email automation" },
    ],
  },
  {
    id: "signage",
    title: "Signage",
    tagline: "Displays, playlists & schedules",
    description:
      "Manage displays, build playlists, schedule content and run a multi-screen network from one workspace.",
    icon: MonitorPlay,
    accent: "text-violet-400",
    presetModuleIds: ["display", "playlist", "scheduler", "media", "composer"],
    bullets: [
      { icon: MonitorPlay, text: "Displays & kiosk control" },
      { icon: Layers, text: "Playlists, schedules & content" },
      { icon: Cpu, text: "Device + hardware orchestration" },
    ],
  },
  {
    id: "blank",
    title: "Blank",
    tagline: "Empty core, you choose",
    description:
      "Skip the pre-selection and pick only the modules you need. The core (DB, logs, auth, automation) stays available.",
    icon: Layers,
    accent: "text-neutral-300",
    presetModuleIds: [],
    bullets: [
      { icon: ShieldCheck, text: "Core systems always on" },
      { icon: Boxes, text: "Pick modules yourself" },
      { icon: Zap, text: "Start minimal, scale later" },
    ],
  },
];

/**
 * First-run / "add module" onboarding wizard. Each step cross-fades; a progress
 * rail shows position. The wizard emits (via callbacks) the user's choices —
 * it does NOT import/install remote code (no marketplace yet), it just surfaces
 * the local module catalog and activates selections through the existing IPC.
 */
export function SetupWizard({ modules, onClose, onActivate }: WizardProps) {
  const [step, setStep] = useState(0);
  const [finishing, setFinishing] = useState(false);
  const [suite, setSuite] = useState<SuiteKey>("crm");
  const [selected, setSelected] = useState<Set<string>>(() => {
    const preset = SUITES.find((s) => s.id === "crm")?.presetModuleIds ?? [];
    return new Set(preset);
  });

  // devMode is the canonical "builder on" state. Ensure it is on so the user
  // lands in the builder; toggleDevMode flips it only if somehow off.
  const devMode = useUi((s) => s.devMode);
  const dismissFirstRun = useUi((s) => s.dismissFirstRun);
  const toggleDevMode = useUi((s) => s.toggleDevMode);

  // useNavigate() throws outside a <Router>. The wizard is always rendered
  // inside AppShell's <BrowserRouter> in the app, but tests mount it directly
  // without a Router — so resolve the navigator only when one is present.
  const navigate = useInRouterContext() ? useNavigate() : null;
  const reduceMotion = useReducedMotion();

  const toggle = (id: string) =>
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const pickSuite = (s: SuiteKey) => {
    setSuite(s);
    const preset = SUITES.find((x) => x.id === s)?.presetModuleIds ?? [];
    // Replace selection with suite preset (filtered to existing modules).
    setSelected(new Set(preset.filter((id) => modules.some((m) => m.id === id))));
  };

  const next = () => setStep((s) => Math.min(s + 1, STEPS.length - 1));
  const prev = () => setStep((s) => Math.max(s - 1, 0));

  const finish = () => {
    // 1) Activate (start) the scaffolded suite modules via the real start flow.
    selected.forEach((id) => onActivate(id));
    // 2) Ensure dev (builder) mode is ON, then dismiss first-run so we land
    //    in the builder with the scaffolded app.
    if (!devMode) toggleDevMode();
    dismissFirstRun();
    setFinishing(true);
    // 3) Land the dev in the builder hub (/modules).
    if (navigate) navigate("/modules");
    else onClose();
  };

  const currentSuite = SUITES.find((s) => s.id === suite)!;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <motion.div
        initial={reduceMotion ? false : { opacity: 0, scale: 0.96, y: 16 }}
        animate={reduceMotion ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 }}
        exit={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96 }}
        transition={{ duration: reduceMotion ? 0 : 0.3, ease: [0.22, 1, 0.36, 1] }}
        className="relative w-full max-w-3xl overflow-hidden rounded-3xl border border-white/10 bg-neutral-900/95 shadow-2xl shadow-black/50 backdrop-blur-2xl"
      >
        <button
          onClick={onClose}
          className="absolute right-4 top-4 z-10 rounded-full p-1.5 text-neutral-400 transition hover:bg-white/10 hover:text-white"
          aria-label="close"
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

        <div className="min-h-[360px] px-6 py-6">
          <AnimatePresence mode="wait">
            <motion.div
              key={step}
              initial={reduceMotion ? { opacity: 0 } : { opacity: 0, x: 24 }}
              animate={{ opacity: 1, x: 0 }}
              exit={reduceMotion ? { opacity: 0 } : { opacity: 0, x: -24 }}
              transition={{ duration: reduceMotion ? 0 : 0.25, ease: [0.22, 1, 0.36, 1] }}
            >
              {step === 0 && <WelcomeStep onNext={next} />}

              {step === 1 && (
                <SuiteStep
                  suites={SUITES}
                  current={suite}
                  onPick={pickSuite}
                />
              )}

              {step === 2 && (
                <ModulesStep
                  suite={currentSuite}
                  modules={modules}
                  selected={selected}
                  onToggle={toggle}
                />
              )}

              {step === 3 && (
                <ConfigureStep
                  suite={currentSuite}
                  modules={modules}
                  selected={selected}
                />
              )}

              {step === 4 && (
                <ReviewStep
                  suite={currentSuite}
                  modules={modules}
                  selected={selected}
                  reduceMotion={reduceMotion}
                />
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
              disabled={finishing}
              className="flex items-center gap-1 rounded-md bg-violet-600 px-4 py-1.5 text-sm font-medium text-white transition hover:bg-violet-500 disabled:opacity-60"
            >
              <Check className="h-4 w-4" /> Activate {selected.size || 0} module
              {selected.size === 1 ? "" : "s"}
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

/* ---------- step components ---------- */

/** Render a ConfigField default value as a short, readable string. */
function formatDefault(value: unknown): string {
  if (typeof value === "boolean") return value ? "true" : "false";
  if (value === null || value === undefined) return "—";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

function WelcomeStep({ onNext }: { onNext: () => void }) {
  const steps = [
    { icon: Layers, label: "Pick a suite", note: "CRM, Signage, or blank" },
    { icon: Boxes, label: "Choose modules", note: "Toggle what you need" },
    { icon: Sparkles, label: "Activate", note: "We start them for you" },
  ];
  return (
    <div className="flex flex-col items-center text-center">
      <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-violet-500/15 text-violet-300">
        <Sparkles className="h-7 w-7" />
      </div>
      <h2 className="text-2xl font-semibold text-neutral-50">Welcome to Master</h2>
      <p className="mt-2 max-w-lg text-sm text-neutral-400">
        A portable app core. In a few steps we'll pick a suite and the modules you
        want active. You can change all of this later from the Modules page.
      </p>

      <div className="mt-6 grid w-full max-w-xl grid-cols-3 gap-3">
        {steps.map((s, i) => (
          <div
            key={s.label}
            className="rounded-xl border border-white/10 bg-white/[0.03] p-3 text-left"
          >
            <div className="mb-2 flex h-8 w-8 items-center justify-center rounded-lg bg-white/5 text-violet-300">
              <s.icon className="h-4 w-4" />
            </div>
            <div className="text-[10px] uppercase tracking-wide text-neutral-500">
              Step {i + 1}
            </div>
            <div className="text-sm font-medium text-neutral-100">{s.label}</div>
            <div className="mt-0.5 text-xs text-neutral-500">{s.note}</div>
          </div>
        ))}
      </div>

      <button
        onClick={onNext}
        className="mt-6 text-xs text-neutral-500 underline-offset-2 hover:text-neutral-300 hover:underline"
      >
        or skip — use defaults
      </button>
    </div>
  );
}

function SuiteStep({
  suites,
  current,
  onPick,
}: {
  suites: typeof SUITES;
  current: SuiteKey;
  onPick: (s: SuiteKey) => void;
}) {
  return (
    <div>
      <div className="mb-4">
        <h2 className="text-xl font-semibold text-neutral-50">Choose a suite</h2>
        <p className="mt-1 text-sm text-neutral-400">
          The suite sets sensible defaults for which module category is front-and-center.
          You can change it anytime.
        </p>
      </div>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        {suites.map((s) => {
          const active = current === s.id;
          return (
            <button
              key={s.id}
              onClick={() => onPick(s.id)}
              className={`group relative overflow-hidden rounded-xl border p-4 text-left transition ${
                active
                  ? "border-violet-500 bg-violet-500/10"
                  : "border-white/10 bg-white/[0.03] hover:border-white/20 hover:bg-white/[0.05]"
              }`}
            >
              {active && (
                <span className="absolute right-3 top-3 inline-flex h-5 w-5 items-center justify-center rounded-full bg-violet-500 text-white">
                  <Check className="h-3 w-3" />
                </span>
              )}
              <div className={`mb-3 inline-flex h-10 w-10 items-center justify-center rounded-lg bg-white/5 ${s.accent}`}>
                <s.icon className="h-5 w-5" />
              </div>
              <div className="flex items-baseline gap-2">
                <div className="text-sm font-semibold text-neutral-100">{s.title}</div>
                <div className="text-[10px] uppercase tracking-wide text-neutral-500">
                  {s.tagline}
                </div>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-neutral-400">
                {s.description}
              </p>
              <ul className="mt-3 space-y-1.5">
                {s.bullets.map((b) => (
                  <li
                    key={b.text}
                    className="flex items-center gap-2 text-xs text-neutral-300"
                  >
                    <b.icon className={`h-3.5 w-3.5 ${s.accent}`} />
                    <span>{b.text}</span>
                  </li>
                ))}
              </ul>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function ModulesStep({
  suite,
  modules,
  selected,
  onToggle,
}: {
  suite: SuiteDef;
  modules: ModuleInfo[];
  selected: Set<string>;
  onToggle: (id: string) => void;
}) {
  return (
    <div>
      <div className="mb-4 flex items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold text-neutral-50">Pick your modules</h2>
          <p className="mt-1 text-sm text-neutral-400">
            Pre-selected for the{" "}
            <span className={suite.accent}>{suite.title}</span> suite. Toggle any
            you don't need.
          </p>
        </div>
        <div className="shrink-0 rounded-md border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs">
          <span className="font-semibold text-neutral-100">{selected.size}</span>{" "}
          <span className="text-neutral-500">selected</span>
        </div>
      </div>

      {modules.length === 0 ? (
        <div className="rounded-xl border border-dashed border-white/10 bg-white/[0.02] p-6 text-center text-sm text-neutral-400">
          No modules discovered yet. Drop JSON files into{" "}
          <code className="rounded bg-neutral-800 px-1">module-manifests/</code> and
          click <em>Rescan</em> on the Modules page.
        </div>
      ) : (
        <div className="max-h-64 space-y-2 overflow-auto pr-1">
          {modules.map((m) => {
            const on = selected.has(m.id);
            const suggested = suite.presetModuleIds.includes(m.id);
            return (
              <button
                key={m.id}
                onClick={() => onToggle(m.id)}
                className={`flex w-full items-center justify-between rounded-xl border p-3 text-left transition ${
                  on
                    ? "border-violet-500 bg-violet-500/10"
                    : "border-white/10 bg-white/[0.03] hover:border-white/20"
                }`}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                      on ? "bg-violet-500/20 text-violet-200" : "bg-white/5 text-neutral-400"
                    }`}
                  >
                    <Boxes className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-sm font-medium text-neutral-100">
                        {m.name}
                      </span>
                      {suggested && (
                        <span className="rounded bg-violet-500/15 px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-violet-300">
                          suggested
                        </span>
                      )}
                    </div>
                    <div className="truncate text-xs text-neutral-500">
                      {m.id} · v{m.version} · {m.classification}
                    </div>
                  </div>
                </div>
                <div
                  className={`ml-3 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                    on
                      ? "border-violet-500 bg-violet-500 text-white"
                      : "border-neutral-600"
                  }`}
                >
                  {on && <Check className="h-3 w-3" />}
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

function ConfigureStep({
  suite,
  modules,
  selected,
}: {
  suite: SuiteDef;
  modules: ModuleInfo[];
  selected: Set<string>;
}) {
  const selectedModules = modules.filter((m) => selected.has(m.id));
  return (
    <div>
      <div className="mb-4">
        <h2 className="text-xl font-semibold text-neutral-50">Configure modules</h2>
        <p className="mt-1 text-sm text-neutral-400">
          Per-module configuration for the{" "}
          <span className={suite.accent}>{suite.title}</span> suite selection.
        </p>
      </div>

      {selectedModules.length === 0 ? (
        <div className="rounded-xl border border-dashed border-white/10 bg-white/[0.02] p-6 text-center text-sm text-neutral-400">
          No modules selected yet. Go back to{" "}
          <span className="font-medium text-neutral-200">Modules</span> to
          choose what to configure.
        </div>
      ) : (
        <div className="max-h-64 space-y-2 overflow-auto pr-1">
          {selectedModules.map((m) => (
            <div
              key={m.id}
              className="rounded-xl border border-white/10 bg-white/[0.03] p-3"
            >
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/5 text-neutral-400">
                  <Boxes className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <div className="truncate text-sm font-medium text-neutral-100">
                    {m.name}
                  </div>
                  <div className="truncate text-xs text-neutral-500">
                    {m.id} · v{m.version} · {m.classification}
                  </div>
                </div>
              </div>
              {m.config_fields?.length === 0 ? (
                <p className="mt-2 text-xs text-neutral-500">
                  No configurable options.
                </p>
              ) : (
                <div className="mt-3 space-y-2">
                  <div className="text-[10px] uppercase tracking-wide text-neutral-500">
                    Config schema (read-only)
                  </div>
                  {m.config_fields?.map((f) => {
                    const def =
                      typeof f.default === "boolean"
                        ? undefined
                        : (f.default as string | number | undefined);
                    return (
                      <div
                        key={f.key}
                        className="rounded-lg border border-white/10 bg-white/[0.02] p-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 text-sm text-neutral-100">
                              <span className="truncate font-medium">
                                {f.label}
                              </span>
                              {f.required && (
                                <span className="text-[10px] uppercase tracking-wide text-rose-400">
                                  required
                                </span>
                              )}
                            </div>
                            <div className="truncate text-xs text-neutral-500">
                              {f.key}
                              {typeof f.default !== "undefined" && (
                                <span className="ml-1 text-neutral-600">
                                  · default: {formatDefault(f.default)}
                                </span>
                              )}
                            </div>
                          </div>
                          <span className="shrink-0 rounded bg-violet-500/15 px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-violet-300">
                            {f.type}
                            {f.secret ? " · secret" : ""}
                          </span>
                        </div>
                        {f.type === "boolean" ? (
                          <input
                            type="checkbox"
                            disabled
                            readOnly
                            checked={Boolean(f.default)}
                            className="mt-2 h-4 w-4 cursor-not-allowed accent-violet-500 opacity-70"
                          />
                        ) : (
                          <input
                            type={
                              f.type === "secret"
                                ? "password"
                                : f.type === "number"
                                  ? "number"
                                  : "text"
                            }
                            disabled
                            readOnly
                            placeholder={f.hint ?? ""}
                            defaultValue={def ?? ""}
                            className="mt-2 w-full cursor-not-allowed rounded-md border border-white/10 bg-neutral-900/60 px-2 py-1.5 text-xs text-neutral-300 opacity-70"
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function ReviewStep({
  suite,
  modules,
  selected,
  reduceMotion,
}: {
  suite: SuiteDef;
  modules: ModuleInfo[];
  selected: Set<string>;
  reduceMotion?: boolean | null;
}) {
  const selectedModules = modules.filter((m) => selected.has(m.id));
  return (
    <div data-reduce-motion={reduceMotion ? "1" : "0"}>
      <div className="mb-4">
        <h2 className="text-xl font-semibold text-neutral-50">Review &amp; activate</h2>
        <p className="mt-1 text-sm text-neutral-400">
          Confirm what you want to start. You can change all of this later.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
          <div className="text-[10px] uppercase tracking-wide text-neutral-500">Suite</div>
          <div className="mt-1 flex items-center gap-2">
            <suite.icon className={`h-4 w-4 ${suite.accent}`} />
            <span className="text-sm font-semibold text-neutral-100">{suite.title}</span>
          </div>
          <p className="mt-1 text-xs text-neutral-500">{suite.tagline}</p>
        </div>
        <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
          <div className="text-[10px] uppercase tracking-wide text-neutral-500">Modules</div>
          <div className="mt-1 text-sm font-semibold text-neutral-100">
            {selected.size} selected
          </div>
          <p className="mt-1 text-xs text-neutral-500">
            Will start automatically
          </p>
        </div>
        <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
          <div className="text-[10px] uppercase tracking-wide text-neutral-500">Core</div>
          <div className="mt-1 flex items-center gap-1.5 text-sm font-semibold text-neutral-100">
            <ShieldCheck className="h-4 w-4 text-emerald-400" /> Always on
          </div>
          <p className="mt-1 text-xs text-neutral-500">DB, auth, logs, automation</p>
        </div>
      </div>

      <div className="mt-4 rounded-xl border border-white/10 bg-white/[0.02] p-3">
        <div className="mb-2 text-[10px] uppercase tracking-wide text-neutral-500">
          Modules to activate
        </div>
        {selectedModules.length === 0 ? (
          <div className="text-sm text-neutral-500">
            No modules selected — you can add them later.
          </div>
        ) : (
          <ul className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
            {selectedModules.map((m) => (
              <li
                key={m.id}
                className="flex items-center gap-2 rounded-md bg-white/[0.03] px-2 py-1.5 text-sm text-neutral-200"
              >
                <Check className="h-3.5 w-3.5 text-emerald-400" />
                <span className="truncate font-medium">{m.name}</span>
                <span className="truncate text-xs text-neutral-500">· {m.id}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

# Spec — Setup Wizard (stepper)

> Phase **V5**. The capstone DX flow that makes the modular story demo-ready: the
> module system and the stepper help each other.

---

## 1. Overview

- **One-line purpose:** a step-by-step onboarding wizard where modules contribute
  their own steps, and the wizard *emits* a manifest + `AppConfig` + flags + theme.
- **Why it exists:** neither smeMaster nor Simple-Signage exposes a setup wizard
  through the builders; Master's modular contract should *generate* onboarding
  (every new module auto-surfaces its fields/events/steps). See
  `docs/MODULAR-COMPARISON-AND-ROADMAP.md` Part 4.
- **Layer:** dx / onboarding (sits on top of the builders + module registry).

## 2. Scope

**In scope**
- First-run wizard + "add module" wizard.
- Steps contributed by modules via manifest `wizard_steps`.
- Emits: `ModuleManifest` + `AppConfig` + feature flags + `Theme`.

**Out of scope** (locked per `PLAN.md §5`)
- No codegen for IPC (hand-maintained `bindings/internal.ts`).
- No UI component library (raw Tailwind).

## 3. Status & checklist

> Status: `done`. Shipped as the first-run Setup Wizard (DECISIONS §31/§32/§36/§38) — Welcome → Suite → Modules → Configure → Review, wired to `module_start`.

- [x] Wizard shell + step state machine (progress + try-catch, reuse `Modules.tsx` contract) — `src/components/modules/SetupWizard.tsx`
- [x] Manifest-driven suite selection (`active_suite` boot switch) — `src/routes/Settings.tsx` + `useConfig`
- [x] Module selection/install (reuse Modules install/import flow) — `SetupWizard.tsx` `ModulesStep`
- [x] Data Model step (Model Builder + `.sql`/`.db`/`.json` import) — wire to `ModelBuilder` + `ImportDropzone`
- [x] CRUD surface step (pagination + multi-filter) — `CrudBuilder.tsx` `pageSize`/`page`
- [x] Pages step (Block Editor) — link to `/blocks`
- [x] Theme step (V3) — `ThemeSwitcher`
- [x] App Config step (V4 — render manifest `config_fields`) — `AppConfigPanel` + `ConfigureStep`
- [ ] Step: Review & Activate → emit manifest + `AppConfig` + flags + theme.

## 4. Architecture & contract

The wizard is a thin orchestrator over existing surfaces. Each step renders an
existing route/component; the wizard collects its output into a draft `AppConfig`
and, at the end, writes a `module-manifests/<id>.json`.

```ts
// conceptual shape emitted by the wizard
interface WizardOutput {
  manifest: ModuleManifest;   // module-manifests/<id>.json
  appConfig: AppConfig;       // suite, locale, theme, flags, defaults, retention
  theme: Theme;               // mode / accent / radius / density (V3)
}
```

Modules declare steps in the manifest:

```jsonc
{
  "id": "crm",
  "wizard_steps": [
    { "id": "crm_data", "title": "CRM data model", "component": "ModelBuilder",
      "defaults": { "tables": ["crm_contacts", "crm_deals"] } }
  ]
}
```

The 8-step flow (from `MODULAR-COMPARISON-AND-ROADMAP.md` Part 4):
`Suite → Modules → Data Model → CRUD → Pages → Theme → App Config → Review & Activate`.

## 5. Todo (next)

- [ ] **W1** — wizard shell + step store; done when a user can advance/retreat
  through steps with a progress bar + try-catch toasts (mirror `Modules.tsx`).
- [ ] **W2** — `wizard_steps` manifest schema + loader; done when a module's
  declared steps appear in the wizard automatically.
- [ ] **W3** — emit `manifest` + `AppConfig` + `theme` on Activate; done when the
  emitted JSON round-trips through `ModuleManifest::from_json`.
- [ ] **W4** — first-run vs "add module" entry points; done when both flows exist.
- [ ] **W5** — wire V1/V2/V3/V4 steps once those phases land; done when each step
  renders its source component.

## 6. Technical sheet

| Kind | Name (convention) | Notes |
|------|-------------------|-------|
| Module id | `snake_case` | `module-manifests/<id>.json` |
| Manifest field | `wizard_steps` | array of `{ id, title, component, defaults }` |
| `config_fields[].key` | `snake_case` | rendered by App Config step |
| `AppConfig` | `suite` / `locale` / `theme` / `flags` / `defaults` / `retention` | emitted object |
| `Theme` | `mode` / `accent` / `radius` / `density` | CSS vars (V3) |
| Events | `domain.event` | declared in manifest `events[]` |
| TS files | `PascalCase.tsx` | wizard + step components; hooks `useX` |

## 7. References

- `docs/PLAN.md` (§4.1 V5, phases V1–V5)
- `docs/MODULAR-COMPARISON-AND-ROADMAP.md` (Part 4 — wizard design + award rows #15–19)
- `docs/NAMING-CONVENTION.md` (modules, config_fields, AppConfig)
- `src/routes/Modules.tsx` (install/import progress + try-catch contract)
- `module-manifests/crm.json` (manifest shape)

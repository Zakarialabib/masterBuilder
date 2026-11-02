export interface CrateParam {
  name: string;
  label: string;
  type: "string" | "number" | "boolean" | "select";
  options?: string[];
  default?: string | number | boolean;
}

export interface CrateCommand {
  id: string;
  label: string;
  category: string;
  idempotent: boolean;
  timeout_ms: number;
  params: CrateParam[];
  returns: {
    type: string;
    description: string;
  };
}

export interface CrateEvent {
  name: string;
  direction: "publishes" | "subscribes";
  description: string;
  sample_payload: Record<string, unknown>;
}

export interface CrateCapability {
  id: string;
  label: string;
  default_confidence: "High" | "Inferred" | "Refused" | "QuirkRestricted" | "Unknown";
}

export interface CrateQuirk {
  model_match: string;
  issue: string;
  workaround: string;
}

export interface CrateManifest {
  id: string;
  name: string;
  version: string;
  description: string;
  facade: string;
  classification: string;
  capabilities: string[];
  crate_capabilities: CrateCapability[];
  commands: CrateCommand[];
  events: CrateEvent[];
  limits: Record<string, number>;
  quirks?: CrateQuirk[];
}

export interface CommandExecutionResult {
  id: string;
  commandId: string;
  crateId: string;
  timestamp: string;
  latencyMs: number;
  success: boolean;
  payload: unknown;
  error?: string;
  confidence?: "High" | "Inferred" | "Refused" | "QuirkRestricted";
}

export interface FuzzRunResult {
  id: string;
  testName: string;
  paramName: string;
  stressValue: number;
  expectedLimit: number;
  passed: boolean;
  status: "OK" | "GracefulDegrade" | "BudgetExhausted" | "PanicDetected";
  latencyMs: number;
}

export interface ScenarioStep {
  id: string;
  crateId: "tv" | "cctv" | "mediamaster";
  actionType: "execute_command" | "inject_event";
  targetId: string;
  params: Record<string, unknown>;
}

export interface Scenario {
  id: string;
  name: string;
  description: string;
  steps: ScenarioStep[];
}

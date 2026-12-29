import type { Issue } from "../evaluation-definition/manifest/issues";

export type CommandName =
  | "usage"
  | "manifest.validate"
  | "manifest.register"
  | "manifest.show"
  | "plan.preview"
  | "run.start"
  | "run.show"
  | "cost.show"
  | "cost.recompute"
  | "evidence.seal"
  | "evidence.verify"
  | "db.migrate";

export type ErrorCode =
  | "USAGE"
  | "INVALID_MANIFEST"
  | "VERSION_CONFLICT"
  | "NOT_FOUND"
  | "FILE_READ_FAILED"
  | "INVALID_SCRIPT"
  | "MISSING_EXECUTION_INPUT"
  | "RUN_IN_PROGRESS"
  | "UNSUPPORTED_ADAPTER"
  | "WORLD_SNAPSHOT_UNAVAILABLE"
  | "WORLD_SNAPSHOT_HASH_MISMATCH"
  | "WORLD_SNAPSHOT_INVALID"
  | "RUN_NOT_TERMINAL"
  | "EVIDENCE_NOT_SEALED"
  | "EVIDENCE_SEAL_FAILED"
  | "EVIDENCE_VERIFICATION_FAILED"
  | "PRICE_SNAPSHOT_MISMATCH"
  | "STORAGE_ERROR";

export interface OkResult<T> {
  readonly ok: true;
  readonly command: CommandName;
  readonly summary: readonly string[];
  readonly data: T;
}

export interface ErrorResult {
  readonly ok: false;
  readonly command: CommandName;
  readonly summary: readonly string[];
  readonly error: {
    readonly code: ErrorCode;
    readonly message: string;
    readonly issues?: readonly Issue[];
    readonly details?: Readonly<Record<string, unknown>>;
  };
}

export type ControlPlaneResult<T = unknown> = OkResult<T> | ErrorResult;

export function ok<T>(command: CommandName, summary: readonly string[], data: T): OkResult<T> {
  return { ok: true, command, summary, data };
}

export function fail(
  command: CommandName,
  summary: readonly string[],
  error: ErrorResult["error"],
): ErrorResult {
  return { ok: false, command, summary, error };
}

export function usage(message: string): ErrorResult {
  return fail("usage", [message, "", USAGE], { code: "USAGE", message });
}

export const USAGE = `praxis — evaluation control plane

Usage:
  praxis manifest validate <manifest.json>                 Validate a manifest without persisting it
  praxis manifest register <manifest.json>                 Validate and idempotently register a manifest
  praxis manifest show <manifest_id> --version <version>   Show a registered manifest
  praxis plan preview <manifest_id> --version <version>    Preview the deterministic run plan of a registered manifest
  praxis run start <manifest_id> --version <version> --run-id <planned_run_id> [--script <fake-script.json>]
                                                          Start one planned fake-adapter run and execute Attempt 1
  praxis run show <run_id>                                Show a run record, attempts, tool calls, sandbox outcomes, deliverables, cost summaries, raw usage events and ordered run events
  praxis cost show <run_id>                               Show raw usage events, price sources, standardized costs and cost integrity status for a run
  praxis cost recompute <run_id>                          Recompute call, attempt and run standardized costs from raw usage events and the frozen price snapshot
  praxis evidence seal <run_id>                           Seal a terminal run's events, trace, deliverables and hashes into immutable content-addressed artifacts
  praxis evidence verify <run_id>                         Verify a sealed run evidence manifest and all referenced artifact and event hashes
  praxis db migrate                                       Apply pending database migrations

Options:
  --format <text|json>    Output rendering (default: text)
  --database-url <url>    PostgreSQL URL (default: PRAXIS_DATABASE_URL)
  --run-id <run_id>       Planned run identifier from "praxis plan preview" (for run start)
  --script <path>         Fake adapter script JSON file (for run start; a deterministic fake script is used when omitted)
  --artifact-store <dir>  Local content-addressed artifact store root (default: PRAXIS_ARTIFACT_STORE_DIR or .praxis/artifacts)
  --help                  Show this help

Every command prints a machine-readable result (ok, summary, data or error) and exits 0 on
success, 1 on rejection and 2 on usage errors.`;

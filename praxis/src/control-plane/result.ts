import type { Issue } from "../evaluation-definition/manifest/issues";

export type CommandName =
  | "usage"
  | "manifest.validate"
  | "manifest.register"
  | "manifest.show"
  | "plan.preview"
  | "db.migrate";

export type ErrorCode =
  | "USAGE"
  | "INVALID_MANIFEST"
  | "VERSION_CONFLICT"
  | "NOT_FOUND"
  | "FILE_READ_FAILED"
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
  praxis db migrate                                       Apply pending database migrations

Options:
  --format <text|json>    Output rendering (default: text)
  --database-url <url>    PostgreSQL URL (default: PRAXIS_DATABASE_URL)
  --help                  Show this help

Every command prints a machine-readable result (ok, summary, data or error) and exits 0 on
success, 1 on rejection and 2 on usage errors.`;

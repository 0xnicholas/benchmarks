export type IssueCode =
  | "INVALID_DOCUMENT"
  | "SCHEMA_INVALID"
  | "UNSUPPORTED_SCHEMA_VERSION"
  | "HASH_MISMATCH"
  | "DUPLICATE_IDENTIFIER"
  | "INVALID_REFERENCE"
  | "DISCLOSURE_CONFLICT"
  | "FORMALITY_CONFLICT"
  | "FORMAL_CONFIG_VIOLATION";

export interface Issue {
  readonly code: IssueCode;
  readonly path: string;
  readonly message: string;
}

export interface Rejection {
  readonly ok: false;
  readonly issues: readonly Issue[];
}

export function rejected(code: IssueCode, path: string, message: string): Rejection {
  return { ok: false, issues: [{ code, path, message }] };
}

export function rejectedBy(issues: readonly Issue[]): Rejection {
  return { ok: false, issues };
}

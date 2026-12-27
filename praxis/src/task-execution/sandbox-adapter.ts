import type { World } from "../evaluation-definition/manifest/types";

export interface SandboxResourceRecord {
  readonly tool_invocations: number;
  readonly files_created: number;
  readonly files_updated: number;
  readonly messages_sent: number;
  readonly records_updated: number;
  readonly duration_ms: number;
}

export interface SandboxDeliverable {
  readonly name: string;
  readonly media_type: string;
  readonly content: string;
  readonly source_path: string;
}

export interface SandboxCollection {
  readonly deliverables: readonly SandboxDeliverable[];
  readonly business_state: Record<string, unknown>;
  readonly resources: SandboxResourceRecord;
}

export interface SandboxArtifact {
  readonly name: string;
  readonly media_type: string;
  readonly content: string;
}

export interface SandboxToolSuccess {
  readonly output: unknown;
  readonly artifacts?: readonly SandboxArtifact[];
}

export class SandboxToolError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = "SandboxToolError";
    this.code = code;
  }
}

export interface SandboxSession {
  readonly sandbox_id: string;
  readonly world_id: string;
  readonly snapshot_hash: string;
  invokeTool(name: string, input: Record<string, unknown>): Promise<SandboxToolSuccess>;
  collect(): Promise<SandboxCollection>;
  dispose(): Promise<void>;
}

export interface SandboxCreateInput {
  readonly run_id: string;
  readonly attempt_id: string;
  readonly world: World;
  readonly snapshot: unknown;
}

export interface SandboxAdapter {
  readonly kind: string;
  createSession(input: SandboxCreateInput): Promise<SandboxSession>;
}

export interface AllowedTool {
  readonly name: string;
  readonly version: string;
}

export interface ToolDefinition {
  readonly name: string;
  readonly version: string;
  readonly description: string;
  readonly input_schema: Record<string, unknown>;
}

export interface SimulatedToolFault {
  readonly code: string;
  readonly message: string;
}

export interface ToolArtifact {
  readonly name: string;
  readonly media_type: string;
  readonly content: string;
  readonly content_sha256: string;
}

export interface ToolCallError {
  readonly code: string;
  readonly message: string;
}

export type ToolCallStatus = "succeeded" | "failed" | "denied";

export interface ToolCallInvocation {
  readonly tool_call_id: string;
  readonly name: string;
  readonly version?: string;
  readonly arguments: Record<string, unknown>;
  readonly turn_number: number;
  readonly model_call_id: string | null;
  readonly fault?: SimulatedToolFault;
}

export interface ToolExecutionRecord {
  readonly tool_call_id: string;
  readonly name: string;
  readonly version: string;
  readonly sequence: number;
  readonly turn_number: number;
  readonly model_call_id: string | null;
  readonly status: ToolCallStatus;
  readonly input: Record<string, unknown>;
  readonly output: unknown;
  readonly artifacts: readonly ToolArtifact[];
  readonly error: ToolCallError | null;
  readonly duration_ms: number;
}

export interface ToolGateway {
  readonly tools: readonly ToolDefinition[];
  execute(invocation: ToolCallInvocation): Promise<ToolExecutionRecord>;
}

import type { SimulatedToolFault } from "./fake-tool-gateway";
import type { ToolDefinition } from "./tool-gateway";

export interface ModelToolCall {
  readonly id: string;
  readonly name: string;
  readonly arguments: Record<string, unknown>;
  readonly version?: string;
}

export interface ModelMessage {
  readonly role: "system" | "user" | "assistant" | "tool";
  readonly content: string;
  readonly tool_calls?: readonly ModelToolCall[];
  readonly tool_call_id?: string;
  readonly name?: string;
}

export interface ModelUsage {
  readonly input_tokens: number;
  readonly output_tokens: number;
  readonly source?: "provider" | "estimated";
}

export interface PresetDeliverable {
  readonly name: string;
  readonly media_type: string;
  readonly content: string;
}

export interface ModelRequest {
  readonly model_id: string;
  readonly messages: readonly ModelMessage[];
  readonly tools?: readonly ToolDefinition[];
}

export interface ModelResponse {
  readonly content: string;
  readonly final: boolean;
  readonly version_fingerprint: string;
  readonly provider_request_id: string;
  readonly usage: ModelUsage | null;
  readonly deliverables: readonly PresetDeliverable[];
  readonly tool_calls?: readonly ModelToolCall[];
}

export type TransportFailureClass =
  | "rate_limit"
  | "server_error"
  | "network_interruption"
  | "model_timeout";

export class ModelTransportError extends Error {
  readonly failure_class: TransportFailureClass;
  readonly provider_request_id: string | null;
  readonly usage: ModelUsage | null;

  constructor(
    failureClass: TransportFailureClass,
    message: string,
    providerRequestId: string | null = null,
    usage: ModelUsage | null = null,
  ) {
    super(message);
    this.name = "ModelTransportError";
    this.failure_class = failureClass;
    this.provider_request_id = providerRequestId;
    this.usage = usage;
  }
}

export interface ModelAdapter {
  complete(request: ModelRequest): Promise<ModelResponse>;
}

export interface FakeToolCallStep {
  readonly id?: string;
  readonly name: string;
  readonly version?: string;
  readonly arguments: Record<string, unknown>;
  readonly fault?: SimulatedToolFault;
}

export interface FakeResponseStep {
  readonly type: "response";
  readonly content: string;
  readonly usage: ModelUsage | null;
  readonly request_id?: string;
  readonly deliverables?: readonly PresetDeliverable[];
  readonly final?: boolean;
  readonly delay_ms?: number;
  readonly tool_calls?: readonly FakeToolCallStep[];
}

export interface FakeTransportErrorStep {
  readonly type: "transport_error";
  readonly failure_class: TransportFailureClass;
  readonly message: string;
  readonly request_id?: string;
  readonly usage?: ModelUsage | null;
}

export type FakeScriptStep = FakeResponseStep | FakeTransportErrorStep;

export interface FakeScript {
  readonly schema_version: 1;
  readonly version_fingerprint?: string;
  readonly steps: readonly FakeScriptStep[];
}

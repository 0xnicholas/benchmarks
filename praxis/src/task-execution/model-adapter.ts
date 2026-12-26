import type { RetryableFailure } from "../evaluation-definition/manifest/types";

export interface ModelMessage {
  readonly role: "system" | "user" | "assistant";
  readonly content: string;
}

export interface ModelUsage {
  readonly input_tokens: number;
  readonly output_tokens: number;
}

export interface PresetDeliverable {
  readonly name: string;
  readonly media_type: string;
  readonly content: string;
}

export interface ModelRequest {
  readonly model_id: string;
  readonly messages: readonly ModelMessage[];
}

export interface ModelResponse {
  readonly content: string;
  readonly final: boolean;
  readonly version_fingerprint: string;
  readonly provider_request_id: string;
  readonly usage: ModelUsage;
  readonly deliverables: readonly PresetDeliverable[];
}

export type TransportFailureClass = RetryableFailure;

export class ModelTransportError extends Error {
  readonly failure_class: TransportFailureClass;
  readonly provider_request_id: string | null;

  constructor(
    failureClass: TransportFailureClass,
    message: string,
    providerRequestId: string | null = null,
  ) {
    super(message);
    this.name = "ModelTransportError";
    this.failure_class = failureClass;
    this.provider_request_id = providerRequestId;
  }
}

export interface ModelAdapter {
  complete(request: ModelRequest): Promise<ModelResponse>;
}

export interface FakeResponseStep {
  readonly type: "response";
  readonly content: string;
  readonly usage: ModelUsage;
  readonly request_id?: string;
  readonly deliverables?: readonly PresetDeliverable[];
  readonly final?: boolean;
}

export interface FakeTransportErrorStep {
  readonly type: "transport_error";
  readonly failure_class: TransportFailureClass;
  readonly message: string;
  readonly request_id?: string;
}

export type FakeScriptStep = FakeResponseStep | FakeTransportErrorStep;

export interface FakeScript {
  readonly schema_version: 1;
  readonly version_fingerprint?: string;
  readonly steps: readonly FakeScriptStep[];
}

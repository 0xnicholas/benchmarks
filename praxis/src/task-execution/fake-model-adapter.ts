import {
  ModelTransportError,
  type FakeScript,
  type FakeScriptStep,
  type ModelAdapter,
  type ModelRequest,
  type ModelResponse,
} from "./model-adapter";

export interface FakeModelAdapterOptions {
  readonly script: FakeScript;
  readonly defaultVersionFingerprint: string;
}

export class FakeModelAdapter implements ModelAdapter {
  readonly #script: FakeScript;
  readonly #defaultVersionFingerprint: string;
  #cursor = 0;

  constructor(options: FakeModelAdapterOptions) {
    this.#script = options.script;
    this.#defaultVersionFingerprint = options.defaultVersionFingerprint;
  }

  async complete(request: ModelRequest): Promise<ModelResponse> {
    const step = this.#script.steps[this.#cursor];
    this.#cursor += 1;
    if (step === undefined) {
      throw new Error(
        `fake script exhausted after ${this.#script.steps.length} step(s) for ${request.model_id}`,
      );
    }
    if (step.type === "response" && step.delay_ms !== undefined && step.delay_ms > 0) {
      await new Promise((resolve) => setTimeout(resolve, step.delay_ms));
    }
    return resolveStep(step, this.#cursor, this.#fingerprint());
  }

  #fingerprint(): string {
    return this.#script.version_fingerprint ?? this.#defaultVersionFingerprint;
  }
}

export function resolveStep(
  step: FakeScriptStep,
  sequence: number,
  versionFingerprint: string,
): ModelResponse {
  if (step.type === "transport_error") {
    throw new ModelTransportError(
      step.failure_class,
      step.message,
      step.request_id ?? `fake_req_${sequence}`,
      step.usage ?? null,
    );
  }
  const toolCalls = (step.tool_calls ?? []).map((call, index) => ({
    id: call.id ?? `fake_tc_${sequence}_${index + 1}`,
    name: call.name,
    ...(call.version !== undefined ? { version: call.version } : {}),
    arguments: structuredClone(call.arguments),
  }));
  return {
    content: step.content,
    final: step.final ?? toolCalls.length === 0,
    version_fingerprint: versionFingerprint,
    provider_request_id: step.request_id ?? `fake_req_${sequence}`,
    usage: step.usage === null ? null : { ...step.usage },
    deliverables: (step.deliverables ?? []).map((item) => ({ ...item })),
    ...(toolCalls.length > 0 ? { tool_calls: toolCalls } : {}),
  };
}

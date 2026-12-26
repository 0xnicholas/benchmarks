import { FakeModelAdapter } from "./fake-model-adapter";
import type {
  FakeScript,
  ModelAdapter,
  ModelMessage,
  ModelRequest,
  ModelResponse,
} from "./model-adapter";

export interface CandidateAdapterConfig {
  readonly kind: "fake";
  readonly candidate_id: string;
  readonly model_id: string;
  readonly adapter_version: string;
  readonly version_fingerprint: string;
}

export class CandidateAdapterConfigError extends Error {}

const ALLOWED_CONFIG_KEYS = new Set([
  "kind",
  "candidate_id",
  "model_id",
  "adapter_version",
  "version_fingerprint",
]);

export class FakeCandidateAdapter implements ModelAdapter {
  readonly #config: CandidateAdapterConfig;
  readonly #model: FakeModelAdapter;
  readonly observedMessages: (readonly ModelMessage[])[] = [];

  constructor(config: CandidateAdapterConfig, script: FakeScript) {
    for (const key of Object.keys(config)) {
      if (!ALLOWED_CONFIG_KEYS.has(key)) {
        throw new CandidateAdapterConfigError(
          `candidate adapter config may not set ${JSON.stringify(key)}; task policy, information surface and budgets belong to the common config`,
        );
      }
    }
    this.#config = config;
    this.#model = new FakeModelAdapter({
      script,
      defaultVersionFingerprint: config.version_fingerprint,
    });
  }

  async complete(request: ModelRequest): Promise<ModelResponse> {
    const wireRequest: ModelRequest = {
      model_id: this.#config.model_id,
      messages: request.messages.map((message) => ({ ...message })),
    };
    this.observedMessages.push(wireRequest.messages);
    const response = await this.#model.complete(wireRequest);
    return {
      content: response.content,
      final: response.final,
      version_fingerprint: response.version_fingerprint,
      provider_request_id: response.provider_request_id,
      usage: {
        input_tokens: response.usage.input_tokens,
        output_tokens: response.usage.output_tokens,
      },
      deliverables: response.deliverables.map((item) => ({ ...item })),
    };
  }
}

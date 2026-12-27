import { describe, expect, test } from "bun:test";
import {
  ModelTransportError,
  type FakeScript,
  type ModelAdapter,
  type ModelMessage,
  type ModelRequest,
} from "./model-adapter";
import { FakeModelAdapter } from "./fake-model-adapter";
import {
  type CandidateAdapterConfig,
  CandidateAdapterConfigError,
  FakeCandidateAdapter,
} from "./candidate-adapter";

const successScript: FakeScript = {
  schema_version: 1,
  version_fingerprint: "reported-fake-fingerprint@2",
  steps: [
    {
      type: "response",
      content: "Preset synthetic answer",
      usage: { input_tokens: 128, output_tokens: 42 },
      request_id: "fake-req-contract-1",
      deliverables: [
        { name: "status-note.md", media_type: "text/markdown", content: "Synthetic deliverable" },
      ],
    },
  ],
};

const errorScript: FakeScript = {
  schema_version: 1,
  version_fingerprint: "reported-fake-fingerprint@2",
  steps: [
    {
      type: "transport_error",
      failure_class: "network_interruption",
      message: "simulated connection reset by fake peer",
      request_id: "fake-req-contract-err",
    },
  ],
};

const request: ModelRequest = Object.freeze({
  model_id: "fake-model-alpha",
  messages: Object.freeze([
    Object.freeze({ role: "user" as const, content: "Manifest task prompt" }),
  ]),
});

interface AdapterHarness {
  readonly adapter: ModelAdapter;
  readonly seenMessages?: readonly (readonly ModelMessage[])[];
}

function runModelAdapterContract(
  name: string,
  makeHarness: (script: FakeScript) => AdapterHarness,
) {
  describe(`ModelAdapter contract: ${name}`, () => {
    test("returns preset content, version fingerprint, normalized usage and deliverables", async () => {
      const harness = makeHarness(successScript);
      const result = await harness.adapter.complete(request);

      expect(result).toEqual({
        content: "Preset synthetic answer",
        final: true,
        version_fingerprint: "reported-fake-fingerprint@2",
        provider_request_id: "fake-req-contract-1",
        usage: { input_tokens: 128, output_tokens: 42 },
        deliverables: [
          { name: "status-note.md", media_type: "text/markdown", content: "Synthetic deliverable" },
        ],
      });
      expect(request.messages).toEqual([{ role: "user", content: "Manifest task prompt" }]);
      if (harness.seenMessages !== undefined) {
        expect(harness.seenMessages).toEqual([[{ role: "user", content: "Manifest task prompt" }]]);
      }
    });

    test("surfaces transport errors with normalized failure class and request id", async () => {
      const harness = makeHarness(errorScript);

      let caught: unknown;
      try {
        await harness.adapter.complete(request);
      } catch (error) {
        caught = error;
      }

      expect(caught).toBeInstanceOf(ModelTransportError);
      expect(caught).toMatchObject({
        failure_class: "network_interruption",
        provider_request_id: "fake-req-contract-err",
        message: "simulated connection reset by fake peer",
      });
    });
  });
}

runModelAdapterContract("FakeModelAdapter", (script) => {
  const model = new FakeModelAdapter({ script, defaultVersionFingerprint: "fallback@1" });
  const seenMessages: (readonly ModelMessage[])[] = [];
  return {
    adapter: {
      complete: (input) => {
        seenMessages.push(input.messages);
        return model.complete(input);
      },
    },
    seenMessages,
  };
});

runModelAdapterContract("FakeCandidateAdapter", (script) => {
  const candidate = new FakeCandidateAdapter(
    {
      kind: "fake",
      candidate_id: "fake-candidate-alpha",
      model_id: "fake-model-alpha",
      adapter_version: "1.0.0",
      version_fingerprint: "fallback@1",
    },
    script,
  );
  return { adapter: candidate };
});

describe("ModelAdapter preset tool calls", () => {
  test("normalizes preset tool calls with stable ids, versions and non-final default", async () => {
    const toolScript: FakeScript = {
      schema_version: 1,
      steps: [
        {
          type: "response",
          content: "Requesting two tools",
          usage: { input_tokens: 30, output_tokens: 12 },
          tool_calls: [
            { id: "tc-custom", name: "read_file", arguments: { path: "a.md" } },
            { name: "list_files", version: "1.0.0", arguments: {} },
          ],
        },
      ],
    };
    const adapter = new FakeCandidateAdapter(
      {
        kind: "fake",
        candidate_id: "fake-candidate-alpha",
        model_id: "fake-model-alpha",
        adapter_version: "1.0.0",
        version_fingerprint: "fp@1",
      },
      toolScript,
    );
    const result = await adapter.complete(request);
    expect(result.final).toBe(false);
    expect(result.tool_calls).toEqual([
      { id: "tc-custom", name: "read_file", arguments: { path: "a.md" } },
      {
        id: "fake_tc_1_2",
        name: "list_files",
        version: "1.0.0",
        arguments: {},
      },
    ]);
  });
});

describe("CandidateAdapter boundary", () => {
  test("rejects candidate-specific budgets, prompts or task policy in adapter configuration", () => {
    const base: CandidateAdapterConfig = {
      kind: "fake",
      candidate_id: "fake-candidate-alpha",
      model_id: "fake-model-alpha",
      adapter_version: "1.0.0",
      version_fingerprint: "fallback@1",
    };
    for (const forbidden of [{ budget: { max_model_turns: 99 } }, { system_prompt: "override" }]) {
      expect(
        () =>
          new FakeCandidateAdapter(
            { ...base, ...forbidden } as CandidateAdapterConfig,
            successScript,
          ),
      ).toThrow(CandidateAdapterConfigError);
    }
  });
});

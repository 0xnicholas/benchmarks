import Ajv2020 from "ajv/dist/2020.js";
import fakeScriptSchema from "../../contracts/adapter/v1/fake-script.schema.json";
import type { Candidate, Task } from "../evaluation-definition/manifest/types";
import type { FakeScript } from "./model-adapter";

const validator = new Ajv2020({ strict: true, allErrors: true, ownProperties: true }).compile(
  fakeScriptSchema,
);

export function validateFakeScript(
  document: unknown,
): { ok: true; script: FakeScript } | { ok: false; errors: readonly string[] } {
  if (validator(document)) {
    return { ok: true, script: document as unknown as FakeScript };
  }
  return {
    ok: false,
    errors: (validator.errors ?? []).map(
      (error) => `${error.instancePath || "/"} ${error.message ?? "is invalid"}`,
    ),
  };
}

export function defaultFakeScript(task: Task, candidate: Candidate): FakeScript {
  return {
    schema_version: 1,
    version_fingerprint: candidate.adapter.version_fingerprint,
    steps: [
      {
        type: "response",
        content: `Synthetic fake completion for ${task.public_code} from ${candidate.model.model_id} (informal development output).`,
        usage: { input_tokens: 100, output_tokens: 40 },
        deliverables: [
          {
            name: `${task.public_code.toLowerCase()}-synthetic-note.md`,
            media_type: "text/markdown",
            content: `Synthetic deliverable for ${task.public_code}: informal fake output, not a formal evaluation deliverable.\n`,
          },
        ],
      },
    ],
  };
}

import { afterEach, describe, expect, test } from "bun:test";
import {
  DEV_FIXTURE_PATH,
  frozen,
  list,
  loadDevFixture,
  mutate,
  priceEntries,
  priceSnapshot,
  removeTemporaryFiles,
  runCli,
  section,
  spawnCli,
  taskSet,
  tasks,
  writeTempFile,
  writeTempManifest,
} from "../testing/index";

afterEach(() => {
  removeTemporaryFiles();
});

async function validateFixture(edit: (copy: Record<string, unknown>) => void) {
  const filePath = writeTempManifest(frozen(mutate(loadDevFixture(), edit)));
  const result = await runCli(["manifest", "validate", filePath, "--format", "json"]);
  return { result, filePath };
}

interface IssueView {
  readonly code: string;
  readonly path: string;
  readonly message: string;
}

function issuesOf(result: { json: unknown }): readonly IssueView[] {
  return (result.json as { error: { issues: readonly IssueView[] } }).error.issues;
}

function expectRejection(result: { exitCode: number; json: unknown }, code: string, path: string) {
  expect(result.exitCode).toBe(1);
  expect(result.json).toMatchObject({
    ok: false,
    command: "manifest.validate",
    error: { code: "INVALID_MANIFEST" },
  });
  expect(issuesOf(result)).toContainEqual(expect.objectContaining({ code, path }));
}

describe("control plane: manifest validate", () => {
  test("accepts the public synthetic dev fixture and reports its identity", async () => {
    const result = await runCli(["manifest", "validate", DEV_FIXTURE_PATH, "--format", "json"]);

    expect(result.exitCode).toBe(0);
    expect(result.json).toMatchObject({
      ok: true,
      command: "manifest.validate",
      data: {
        manifest: {
          manifest_id: "dev-synthetic-evaluation",
          manifest_version: "1.0.0",
          schema_version: 1,
          formality: "informal",
          disclosure_level: "public",
          content_hash: expect.stringMatching(/^sha256:[0-9a-f]{64}$/),
        },
        components: { tasks: 2, worlds: 2, candidates: 2, scorers: 1 },
      },
    });
  });

  test("the CLI process exits 0 and prints the JSON result on stdout", () => {
    const result = spawnCli(["manifest", "validate", DEV_FIXTURE_PATH, "--format", "json"]);

    expect(result.exitCode).toBe(0);
    expect(result.stderr).toBe("");
    expect(result.json).toMatchObject({ ok: true, command: "manifest.validate" });
  });

  test("the content hash does not depend on key order or whitespace in the file", async () => {
    const reordered = Object.fromEntries(Object.entries(loadDevFixture()).reverse());
    const filePath = writeTempManifest(reordered);

    const result = await runCli(["manifest", "validate", filePath, "--format", "json"]);

    const reference = await runCli(["manifest", "validate", DEV_FIXTURE_PATH, "--format", "json"]);
    expect(result.exitCode).toBe(0);
    expect(
      (result.json as { data: { manifest: { content_hash: string } } }).data.manifest.content_hash,
    ).toBe(
      (reference.json as { data: { manifest: { content_hash: string } } }).data.manifest
        .content_hash,
    );
  });

  test("rejects a file that is not a JSON object", async () => {
    const filePath = writeTempFile("[1, 2, 3]", "manifest.json");

    const result = await runCli(["manifest", "validate", filePath, "--format", "json"]);

    expectRejection(result, "INVALID_DOCUMENT", "");
  });

  test("rejects an unreadable or malformed file without a manifest result", async () => {
    const filePath = writeTempFile("{ not json", "manifest.json");

    const result = await runCli(["manifest", "validate", filePath, "--format", "json"]);

    expect(result.exitCode).toBe(1);
    expect(result.json).toMatchObject({ ok: false, error: { code: "FILE_READ_FAILED" } });
  });

  test("rejects an unknown top-level field", async () => {
    const { result } = await validateFixture((copy) => {
      copy.unexpected = true;
    });

    expectRejection(result, "SCHEMA_INVALID", "");
    expect(result.json).toMatchObject({
      error: {
        issues: [{ code: "SCHEMA_INVALID", path: "", message: 'unknown field "unexpected"' }],
      },
    });
  });

  test("rejects a referenced component without a schema version", async () => {
    const { result } = await validateFixture((copy) => {
      delete taskSet(copy).schema_version;
    });

    expectRejection(result, "SCHEMA_INVALID", "/task_set");
    expect(result.json).toMatchObject({
      error: {
        issues: [
          {
            code: "SCHEMA_INVALID",
            path: "/task_set",
            message: 'missing required field "schema_version"',
          },
        ],
      },
    });
  });

  test("rejects a schema version the control plane does not know", async () => {
    const root = await validateFixture((copy) => {
      copy.schema_version = 99;
    });
    const component = await validateFixture((copy) => {
      list(copy, "worlds")[0]!.schema_version = 2;
    });

    expectRejection(root.result, "UNSUPPORTED_SCHEMA_VERSION", "/schema_version");
    expectRejection(component.result, "UNSUPPORTED_SCHEMA_VERSION", "/worlds/0/schema_version");
  });

  test("rejects a component with an unknown field", async () => {
    const { result } = await validateFixture((copy) => {
      section(copy, "common_config").tuning = { candidate: "fake-candidate-alpha" };
    });

    expectRejection(result, "SCHEMA_INVALID", "/common_config");
  });

  test("rejects budgets above the formal configuration for any manifest", async () => {
    const { result } = await validateFixture((copy) => {
      section(section(copy, "common_config"), "budget").max_model_turns = 61;
    });

    expectRejection(result, "SCHEMA_INVALID", "/common_config/budget/max_model_turns");
  });

  test("accepts concurrency limits above the formal defaults, which are defaults rather than caps", async () => {
    const { result } = await validateFixture((copy) => {
      section(section(copy, "common_config"), "concurrency").global = 20;
      section(section(copy, "common_config"), "concurrency").per_candidate = 8;
    });

    expect(result.exitCode).toBe(0);
    expect(result.json).toMatchObject({
      ok: true,
      data: { manifest: { manifest_id: "dev-synthetic-evaluation" } },
    });
  });

  test("rejects identifiers that are not lower-case kebab-case", async () => {
    const { result } = await validateFixture((copy) => {
      copy.manifest_id = "Dev_Synthetic";
    });

    expectRejection(result, "SCHEMA_INVALID", "/manifest_id");
  });

  test("rejects a content hash field that is not a sha256 digest", async () => {
    const filePath = writeTempManifest(
      mutate(loadDevFixture(), (copy) => {
        copy.content_hash = "md5:abc";
      }),
    );
    const result = await runCli(["manifest", "validate", filePath, "--format", "json"]);

    expectRejection(result, "SCHEMA_INVALID", "/content_hash");
  });

  test("rejects a component whose content no longer matches its declared hash", async () => {
    const filePath = writeTempManifest(
      mutate(loadDevFixture(), (copy) => {
        tasks(copy)[0]!.title = "Quietly rewritten task title";
      }),
    );
    const result = await runCli(["manifest", "validate", filePath, "--format", "json"]);

    expectRejection(result, "HASH_MISMATCH", "/task_set");
    expectRejection(result, "HASH_MISMATCH", "");
  });

  test("rejects an array component whose content no longer matches its declared hash", async () => {
    const filePath = writeTempManifest(
      mutate(loadDevFixture(), (copy) => {
        list(copy, "candidates")[1]!.adapter = {
          ...section(list(copy, "candidates")[1]!, "adapter"),
          version_fingerprint: "rewritten",
        };
      }),
    );
    const result = await runCli(["manifest", "validate", filePath, "--format", "json"]);

    expectRejection(result, "HASH_MISMATCH", "/candidates/1");
  });

  test("rejects duplicate identifiers within a component list", async () => {
    const worlds = await validateFixture((copy) => {
      list(copy, "worlds")[1]!.world_id = list(copy, "worlds")[0]!.world_id;
    });
    const tasks = await validateFixture((copy) => {
      const list = taskSet(copy).tasks as Record<string, unknown>[];
      list[1]!.task_id = list[0]!.task_id;
    });
    const candidates = await validateFixture((copy) => {
      list(copy, "candidates")[1]!.candidate_id = list(copy, "candidates")[0]!.candidate_id;
    });
    const publicCodes = await validateFixture((copy) => {
      const list = taskSet(copy).tasks as Record<string, unknown>[];
      list[1]!.public_code = list[0]!.public_code;
    });

    expectRejection(worlds.result, "DUPLICATE_IDENTIFIER", "/worlds/1/world_id");
    expectRejection(tasks.result, "DUPLICATE_IDENTIFIER", "/task_set/tasks/1/task_id");
    expectRejection(candidates.result, "DUPLICATE_IDENTIFIER", "/candidates/1/candidate_id");
    expectRejection(publicCodes.result, "DUPLICATE_IDENTIFIER", "/task_set/tasks/1/public_code");
  });

  test("rejects a task that references an undefined world", async () => {
    const { result } = await validateFixture((copy) => {
      tasks(copy)[0]!.world_ids = ["dev-synthetic-world-missing"];
    });

    expectRejection(result, "INVALID_REFERENCE", "/task_set/tasks/0/world_ids/0");
  });

  test("rejects a task that references an undefined scorer", async () => {
    const { result } = await validateFixture((copy) => {
      tasks(copy)[1]!.scorer_ids = ["dev-synthetic-scorer-missing"];
    });

    expectRejection(result, "INVALID_REFERENCE", "/task_set/tasks/1/scorer_ids/0");
  });

  test("rejects a price entry that references an undefined candidate", async () => {
    const { result } = await validateFixture((copy) => {
      priceEntries(copy)[0]!.candidate_id = "fake-candidate-missing";
    });

    expectRejection(result, "INVALID_REFERENCE", "/price_snapshot/entries/0/candidate_id");
  });

  test("rejects a price entry whose model differs from the candidate's model", async () => {
    const { result } = await validateFixture((copy) => {
      priceEntries(copy)[0]!.model_id = "fake-model-beta";
    });

    expectRejection(result, "INVALID_REFERENCE", "/price_snapshot/entries/0/model_id");
  });

  test("rejects a candidate without any price entry", async () => {
    const { result } = await validateFixture((copy) => {
      priceSnapshot(copy).entries = priceEntries(copy).filter(
        (entry) => entry.candidate_id !== "fake-candidate-beta",
      );
    });

    expectRejection(result, "INVALID_REFERENCE", "/candidates/1");
  });

  test("requires a frozen task prompt and common context policy", async () => {
    const missingPrompt = await validateFixture((copy) => {
      delete tasks(copy)[0]!.prompt;
    });
    const missingContextPolicy = await validateFixture((copy) => {
      delete section(copy, "common_config").context_policy;
    });

    expectRejection(missingPrompt.result, "SCHEMA_INVALID", "/task_set/tasks/0");
    expectRejection(missingContextPolicy.result, "SCHEMA_INVALID", "/common_config");
  });

  test("rejects candidate-specific budget or prompt overrides inside adapter config", async () => {
    const adapterBudget = await validateFixture((copy) => {
      section(list(copy, "candidates")[0]!, "adapter").budget = { max_model_turns: 99 };
    });
    const adapterPrompt = await validateFixture((copy) => {
      section(list(copy, "candidates")[0]!, "adapter").system_prompt = "candidate override";
    });

    expectRejection(adapterBudget.result, "SCHEMA_INVALID", "/candidates/0/adapter");
    expectRejection(adapterPrompt.result, "SCHEMA_INVALID", "/candidates/0/adapter");
  });
});

describe("control plane: material disclosure levels", () => {
  test("rejects a manifest disclosed more widely than one of its components", async () => {
    const world = await validateFixture((copy) => {
      list(copy, "worlds")[0]!.disclosure_level = "internal";
    });
    const taskSetLevel = await validateFixture((copy) => {
      taskSet(copy).disclosure_level = "controlled";
    });
    const evidence = await validateFixture((copy) => {
      section(copy, "evidence_schema").disclosure_level = "internal";
    });

    expectRejection(world.result, "DISCLOSURE_CONFLICT", "/worlds/0/disclosure_level");
    expectRejection(taskSetLevel.result, "DISCLOSURE_CONFLICT", "/task_set/disclosure_level");
    expectRejection(evidence.result, "DISCLOSURE_CONFLICT", "/evidence_schema/disclosure_level");
  });

  test("accepts a manifest disclosed no more widely than any component", async () => {
    const controlled = await validateFixture((copy) => {
      copy.disclosure_level = "controlled";
      section(copy, "price_snapshot").disclosure_level = "controlled";
    });
    const internal = await validateFixture((copy) => {
      copy.disclosure_level = "internal";
      list(copy, "worlds")[0]!.disclosure_level = "controlled";
    });

    expect(controlled.result.exitCode).toBe(0);
    expect(internal.result.exitCode).toBe(0);
  });
});

describe("control plane: formality markers", () => {
  function makeFormal(copy: Record<string, unknown>) {
    copy.formality = "formal";
    copy.manifest_id = "formal-evaluation-example";
    taskSet(copy).formality = "formal";
    list(copy, "candidates").forEach((candidate, index) => {
      candidate.formality = "formal";
      const model = section(candidate, "model");
      model.provider = index === 0 ? "openai" : "anthropic";
      model.model_id = index === 0 ? "gpt-6.3-astra" : "claude-fable-5-2";
      section(candidate, "adapter").kind = index === 0 ? "openai" : "anthropic";
      priceEntries(copy)[index]!.model_id = model.model_id;
    });
    const config = section(copy, "common_config");
    config.budget = {
      max_model_turns: 60,
      max_tool_calls: 200,
      max_billed_tokens: 3000000,
      max_wall_clock_seconds: 3600,
      max_standardized_cost_usd: 250,
    };
    config.timeouts = { model_call_seconds: 600, tool_call_seconds: 600 };
    config.retry_policy = {
      max_attempts: 2,
      retryable_failures: ["rate_limit", "server_error", "network_interruption", "model_timeout"],
      backoff: { base_seconds: 1, multiplier: 2, max_seconds: 60, jitter: "full_jitter" },
    };
  }

  test("accepts a formal manifest that freezes the formal configuration", async () => {
    const { result } = await validateFixture(makeFormal);

    expect(result.exitCode).toBe(0);
    expect(result.json).toMatchObject({ ok: true, data: { manifest: { formality: "formal" } } });
  });

  test("rejects a formal manifest that holds informal components", async () => {
    const taskSetFormality = await validateFixture((copy) => {
      makeFormal(copy);
      taskSet(copy).formality = "informal";
    });
    const candidate = await validateFixture((copy) => {
      makeFormal(copy);
      list(copy, "candidates")[1]!.formality = "informal";
    });

    expectRejection(taskSetFormality.result, "FORMALITY_CONFLICT", "/task_set/formality");
    expectRejection(candidate.result, "FORMALITY_CONFLICT", "/candidates/1/formality");
  });

  test("rejects a formal manifest that holds a fake adapter", async () => {
    const { result } = await validateFixture((copy) => {
      makeFormal(copy);
      section(list(copy, "candidates")[0]!, "adapter").kind = "fake";
    });

    expectRejection(result, "FORMALITY_CONFLICT", "/candidates/0/adapter/kind");
  });

  test("accepts an informal manifest regardless of component formality", async () => {
    const { result } = await validateFixture((copy) => {
      taskSet(copy).formality = "formal";
      list(copy, "candidates")[0]!.formality = "formal";
    });

    expect(result.exitCode).toBe(0);
  });

  test("rejects a formal manifest whose budgets or timeouts differ from the formal configuration", async () => {
    const turns = await validateFixture((copy) => {
      makeFormal(copy);
      section(section(copy, "common_config"), "budget").max_model_turns = 59;
    });
    const cost = await validateFixture((copy) => {
      makeFormal(copy);
      section(section(copy, "common_config"), "budget").max_standardized_cost_usd = 200;
    });
    const timeout = await validateFixture((copy) => {
      makeFormal(copy);
      section(section(copy, "common_config"), "timeouts").tool_call_seconds = 300;
    });

    expectRejection(
      turns.result,
      "FORMAL_CONFIG_VIOLATION",
      "/common_config/budget/max_model_turns",
    );
    expectRejection(
      cost.result,
      "FORMAL_CONFIG_VIOLATION",
      "/common_config/budget/max_standardized_cost_usd",
    );
    expectRejection(
      timeout.result,
      "FORMAL_CONFIG_VIOLATION",
      "/common_config/timeouts/tool_call_seconds",
    );
  });

  test("rejects a formal manifest whose retry policy differs from the formal configuration", async () => {
    const attempts = await validateFixture((copy) => {
      makeFormal(copy);
      section(section(copy, "common_config"), "retry_policy").max_attempts = 1;
    });
    const failures = await validateFixture((copy) => {
      makeFormal(copy);
      const retry = section(section(copy, "common_config"), "retry_policy");
      retry.retryable_failures = ["rate_limit", "server_error", "model_timeout"];
    });

    expectRejection(
      attempts.result,
      "FORMAL_CONFIG_VIOLATION",
      "/common_config/retry_policy/max_attempts",
    );
    expectRejection(
      failures.result,
      "FORMAL_CONFIG_VIOLATION",
      "/common_config/retry_policy/retryable_failures",
    );
  });
});

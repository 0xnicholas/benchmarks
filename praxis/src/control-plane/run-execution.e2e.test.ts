import { afterEach, beforeAll, describe, expect, test } from "bun:test";
import Ajv2020 from "ajv/dist/2020.js";
import runDetailSchema from "../../contracts/run/v1/run-detail.schema.json";
import { migrateDatabase } from "./db-commands";
import { registerManifestFile } from "./manifest-commands";
import {
  DEV_FIXTURE_PATH,
  frozen,
  list,
  loadDevFixture,
  mutate,
  priceEntries,
  removeTemporaryFiles,
  runCli,
  section,
  spawnCli,
  taskSet,
  tasks,
  writeTempFile,
  writeTempManifest,
} from "../testing/index";
import { postgresBinariesAvailable, temporaryPostgres } from "../testing/temporary-postgres";

const postgresAvailable = postgresBinariesAvailable();
if (!postgresAvailable) {
  console.warn("SKIP: run execution E2E requires initdb and pg_ctl on PATH (PostgreSQL binaries).");
}

interface RunDetailView {
  readonly run: {
    readonly run_id: string;
    readonly plan_id: string;
    readonly manifest: {
      readonly manifest_id: string;
      readonly manifest_version: string;
      readonly content_hash: string;
    };
    readonly task_id: string;
    readonly public_code: string;
    readonly world_id: string;
    readonly candidate_id: string;
    readonly blinded_candidate_id: string;
    readonly common_config: {
      readonly common_config_id: string;
      readonly version: string;
      readonly content_hash: string;
    };
    readonly formality: string;
    readonly execution_status: string;
    readonly validity_status: string;
    readonly scoring_status: string;
    readonly cost_status: string;
    readonly stop_reason: string | null;
    readonly failure: Record<string, unknown> | null;
  };
  readonly attempts: readonly {
    readonly attempt_id: string;
    readonly run_id: string;
    readonly attempt_number: number;
    readonly execution_status: string;
    readonly adapter: {
      readonly adapter_version: string;
      readonly expected_version_fingerprint: string;
      readonly reported_version_fingerprint: string | null;
    };
    readonly model_calls: readonly {
      readonly model_call_id: string;
      readonly run_id: string;
      readonly attempt_id: string;
      readonly turn_number: number;
      readonly status: string;
      readonly request_messages: readonly { role: string; content: string }[];
      readonly response_content: string | null;
      readonly usage: { input_tokens: number; output_tokens: number } | null;
      readonly error: Record<string, unknown> | null;
    }[];
    readonly deliverables: readonly {
      readonly deliverable_id: string;
      readonly run_id: string;
      readonly attempt_id: string;
      readonly model_call_id: string;
      readonly deliverable_index: number;
      readonly name: string;
      readonly content: string;
      readonly content_sha256: string;
      readonly formality: string;
      readonly notice: string;
    }[];
  }[];
  readonly events: readonly {
    readonly sequence: number;
    readonly run_id: string;
    readonly attempt_id: string | null;
    readonly event_type: string;
    readonly data: Record<string, unknown>;
  }[];
}

function detailOf(result: { json: unknown }): RunDetailView {
  return (result.json as { data: RunDetailView }).data;
}

function previewRuns(): Promise<{
  json: unknown;
}> {
  return runCli([
    "plan",
    "preview",
    "dev-synthetic-evaluation",
    "--version",
    "1.0.0",
    "--format",
    "json",
  ]);
}

const successScript = {
  schema_version: 1,
  version_fingerprint: "dev-synthetic-fake-script-alpha@1",
  steps: [
    {
      type: "response",
      content:
        "Synthetic Friday status note: printing pilot delayed two days; invoice 1042 unpaid.",
      usage: { input_tokens: 410, output_tokens: 96 },
      request_id: "fake-req-e2e-success",
      deliverables: [
        {
          name: "status-note.md",
          media_type: "text/markdown",
          content:
            "# Status note (synthetic)\nPrinting pilot delayed two days; invoice 1042 unpaid.\n",
        },
      ],
    },
  ],
};

describe.skipIf(!postgresAvailable)("control plane: single fake model run on PostgreSQL", () => {
  temporaryPostgres();

  afterEach(() => {
    removeTemporaryFiles();
  });

  beforeAll(async () => {
    await migrateDatabase(undefined);
    await registerManifestFile(DEV_FIXTURE_PATH, undefined);
  });

  const registerVersion = async (
    version: string,
    edit: (copy: Record<string, unknown>) => void,
  ) => {
    const document = frozen(
      mutate(loadDevFixture(), (copy) => {
        copy.manifest_version = version;
        edit(copy);
      }),
    );
    const registered = await registerManifestFile(writeTempManifest(document), undefined);
    expect(registered.ok).toBe(true);
  };

  const previewPlan = async (version = "1.0.0") => {
    const result = await runCli([
      "plan",
      "preview",
      "dev-synthetic-evaluation",
      "--version",
      version,
      "--format",
      "json",
    ]);
    expect(result.exitCode).toBe(0);
    return JSON.parse(result.stdout).data as {
      plan_id: string;
      runs: readonly {
        run_id: string;
        task_id: string;
        public_code: string;
        world_id: string;
        candidate_id: string;
        repetition: number;
      }[];
    };
  };

  const startRun = (runId: string, scriptPath?: string, version = "1.0.0") =>
    runCli([
      "run",
      "start",
      "dev-synthetic-evaluation",
      "--version",
      version,
      "--run-id",
      runId,
      ...(scriptPath === undefined ? [] : ["--script", scriptPath]),
      "--format",
      "json",
    ]);

  test("preview → start → show returns stable identifiers, bindings, separate statuses and attempt-scoped records", async () => {
    const plan = (await previewRuns()).json as {
      data: {
        plan_id: string;
        manifest: { content_hash: string };
        runs: readonly {
          run_id: string;
          task_id: string;
          public_code: string;
          world_id: string;
          candidate_id: string;
          common_config: { content_hash: string };
        }[];
      };
    };
    const planned = plan.data.runs.find((run) => run.candidate_id === "fake-candidate-alpha")!;
    const scriptPath = writeTempFile(JSON.stringify(successScript), "fake-script.json");

    const started = await runCli([
      "run",
      "start",
      "dev-synthetic-evaluation",
      "--version",
      "1.0.0",
      "--run-id",
      planned.run_id,
      "--script",
      scriptPath,
      "--format",
      "json",
    ]);
    const shown = await runCli(["run", "show", planned.run_id, "--format", "json"]);

    expect(started.exitCode).toBe(0);
    expect(shown.exitCode).toBe(0);
    expect(detailOf(shown)).toEqual(detailOf(started));

    const detail = detailOf(shown);
    expect(detail.run).toMatchObject({
      run_id: planned.run_id,
      plan_id: plan.data.plan_id,
      manifest: {
        manifest_id: "dev-synthetic-evaluation",
        manifest_version: "1.0.0",
        content_hash: plan.data.manifest.content_hash,
      },
      task_id: planned.task_id,
      public_code: planned.public_code,
      world_id: planned.world_id,
      candidate_id: "fake-candidate-alpha",
      common_config: { content_hash: planned.common_config.content_hash },
      formality: "informal",
      execution_status: "succeeded",
      validity_status: "valid",
      scoring_status: "pending",
      cost_status: "pending_aggregation",
      stop_reason: "model_stopped",
      failure: null,
    });
    expect(detail.run.blinded_candidate_id).toMatch(/^blind_[0-9a-f]{24}$/);
    expect(detail.run.blinded_candidate_id).not.toContain("fake-candidate-alpha");

    expect(detail.attempts).toHaveLength(1);
    const attempt = detail.attempts[0]!;
    expect(attempt.attempt_id).toMatch(/^attempt_[0-9a-f]{32}$/);
    expect(attempt).toMatchObject({
      run_id: planned.run_id,
      attempt_number: 1,
      execution_status: "succeeded",
      adapter: {
        adapter_version: "1.0.0",
        expected_version_fingerprint: "dev-synthetic-fake-script-alpha@1",
        reported_version_fingerprint: "dev-synthetic-fake-script-alpha@1",
      },
    });

    expect(attempt.model_calls).toHaveLength(1);
    const call = attempt.model_calls[0]!;
    const successStep = successScript.steps[0]!;
    expect(call).toMatchObject({
      run_id: planned.run_id,
      attempt_id: attempt.attempt_id,
      turn_number: 1,
      status: "succeeded",
      response_content: successStep.content,
      usage: { input_tokens: 410, output_tokens: 96 },
      error: null,
    });
    const fixturePrompt = (tasks(loadDevFixture())[0] as { prompt: string }).prompt;
    expect(call.request_messages[0]).toEqual({ role: "user", content: fixturePrompt });

    expect(attempt.deliverables).toHaveLength(1);
    expect(attempt.deliverables[0]).toMatchObject({
      run_id: planned.run_id,
      attempt_id: attempt.attempt_id,
      name: "status-note.md",
      content: successStep.deliverables![0]!.content,
      content_sha256: expect.stringMatching(/^sha256:[0-9a-f]{64}$/),
      formality: "informal",
      notice: expect.stringMatching(/informal/i),
    });

    expect(detail.events.map((event) => event.sequence)).toEqual(
      detail.events.map((_, index) => index + 1),
    );
    expect(detail.events.every((event) => event.run_id === planned.run_id)).toBe(true);
    const attemptEvents = detail.events.filter((event) => event.attempt_id !== null);
    expect(attemptEvents.length).toBeGreaterThanOrEqual(3);
    expect(attemptEvents.every((event) => event.attempt_id === attempt.attempt_id)).toBe(true);
    expect(detail.events.map((event) => event.event_type)).toContain("run.finished");

    const ajv = new Ajv2020({ strict: true });
    const validate = ajv.compile(runDetailSchema);
    const freshDetail: unknown = JSON.parse(shown.stdout);
    const valid = validate((freshDetail as { data: unknown }).data);
    expect(valid ? [] : validate.errors).toEqual([]);

    const spawned = spawnCli(["run", "show", planned.run_id, "--format", "json"], {
      PRAXIS_DATABASE_URL: process.env.PRAXIS_DATABASE_URL!,
    });
    expect(spawned.exitCode).toBe(0);
    expect(spawned.json).toEqual(freshDetail);
  }, 20_000);

  test("adapter transport error forms a valid failed terminal run with one attempt and retained call records", async () => {
    const plan = (await previewRuns()).json as {
      data: { runs: readonly { run_id: string; candidate_id: string; task_id: string }[] };
    };
    const planned = plan.data.runs.find((run) => run.candidate_id === "fake-candidate-beta")!;
    const errorScript = {
      schema_version: 1,
      steps: [
        {
          type: "response",
          content: "Synthetic partial analysis before the connection dropped",
          usage: { input_tokens: 210, output_tokens: 35 },
          request_id: "fake-req-before-drop",
          deliverables: [
            {
              name: "partial-notes.txt",
              media_type: "text/plain",
              content: "Partial synthetic working notes kept after transport failure.\n",
            },
          ],
          final: false,
        },
        {
          type: "transport_error",
          failure_class: "network_interruption",
          message: "simulated socket reset by fake transport",
          request_id: "fake-req-dropped",
        },
      ],
    };
    const scriptPath = writeTempFile(JSON.stringify(errorScript), "error-script.json");

    const started = await runCli([
      "run",
      "start",
      "dev-synthetic-evaluation",
      "--version",
      "1.0.0",
      "--run-id",
      planned.run_id,
      "--script",
      scriptPath,
      "--format",
      "json",
    ]);
    const shown = await runCli(["run", "show", planned.run_id, "--format", "json"]);

    expect(started.exitCode).toBe(0);
    expect(shown.exitCode).toBe(0);
    const detail = detailOf(shown);
    expect(detail.run).toMatchObject({
      run_id: planned.run_id,
      task_id: planned.task_id,
      candidate_id: "fake-candidate-beta",
      execution_status: "failed",
      validity_status: "valid",
      scoring_status: "pending",
      cost_status: "pending_aggregation",
      stop_reason: "transport_error",
      failure: {
        kind: "transport_error",
        failure_class: "network_interruption",
        message: "simulated socket reset by fake transport",
        provider_request_id: "fake-req-dropped",
      },
    });

    expect(detail.attempts).toHaveLength(1);
    const attempt = detail.attempts[0]!;
    expect(attempt).toMatchObject({
      run_id: planned.run_id,
      attempt_number: 1,
      execution_status: "failed",
      stop_reason: "transport_error",
      adapter: {
        expected_version_fingerprint: "dev-synthetic-fake-script-beta@1",
        reported_version_fingerprint: "dev-synthetic-fake-script-beta@1",
      },
    });

    expect(attempt.model_calls).toHaveLength(2);
    expect(attempt.model_calls[0]).toMatchObject({
      run_id: planned.run_id,
      attempt_id: attempt.attempt_id,
      turn_number: 1,
      status: "succeeded",
      usage: { input_tokens: 210, output_tokens: 35 },
      error: null,
    });
    expect(attempt.model_calls[1]).toMatchObject({
      run_id: planned.run_id,
      attempt_id: attempt.attempt_id,
      turn_number: 2,
      status: "transport_error",
      response_content: null,
      error: {
        failure_class: "network_interruption",
        message: "simulated socket reset by fake transport",
        provider_request_id: "fake-req-dropped",
      },
    });
    expect(attempt.model_calls[1]!.request_messages.at(-1)).toEqual({
      role: "assistant",
      content: "Synthetic partial analysis before the connection dropped",
    });

    expect(attempt.deliverables).toHaveLength(1);
    expect(attempt.deliverables[0]).toMatchObject({
      attempt_id: attempt.attempt_id,
      name: "partial-notes.txt",
      content: "Partial synthetic working notes kept after transport failure.\n",
    });

    const failedCallEvents = detail.events.filter(
      (event) => event.event_type === "model.call.transport_error",
    );
    expect(failedCallEvents).toHaveLength(1);
    expect(failedCallEvents[0]!.attempt_id).toBe(attempt.attempt_id);
    expect(detail.events.at(-1)).toMatchObject({
      event_type: "run.finished",
      data: {
        execution_status: "failed",
        scoring_status: "pending",
        cost_status: "pending_aggregation",
      },
    });

    const ajv = new Ajv2020({ strict: true });
    const validate = ajv.compile(runDetailSchema);
    const fresh: unknown = JSON.parse(shown.stdout);
    expect(validate((fresh as { data: unknown }).data) ? [] : validate.errors).toEqual([]);
  });

  test("repeated start is idempotent and candidate-blinded surrogate ids are stable per candidate and distinct across candidates", async () => {
    const version = "11.0.0";
    await registerVersion(version, () => {});
    const plan = await previewPlan(version);
    const alphaRuns = plan.runs.filter((run) => run.candidate_id === "fake-candidate-alpha");
    const betaRun = plan.runs.find((run) => run.candidate_id === "fake-candidate-beta")!;

    const scriptA = writeTempFile(
      JSON.stringify({
        ...successScript,
        steps: [{ ...successScript.steps[0]!, content: "Alpha observation A", final: true }],
      }),
      "alpha-a.json",
    );
    const scriptB = writeTempFile(
      JSON.stringify({
        ...successScript,
        steps: [{ ...successScript.steps[0]!, content: "Different replay script", final: true }],
      }),
      "alpha-b.json",
    );

    const first = await startRun(alphaRuns[0]!.run_id, scriptA, version);
    const replay = await startRun(alphaRuns[0]!.run_id, scriptB, version);
    expect(first.exitCode).toBe(0);
    expect(replay.exitCode).toBe(0);
    expect(JSON.parse(replay.stdout).data).toEqual(JSON.parse(first.stdout).data);
    expect(detailOf(first).attempts).toHaveLength(1);
    expect(detailOf(first).attempts[0]!.model_calls).toHaveLength(1);

    const alphaSecond = await startRun(alphaRuns[1]!.run_id, undefined, version);
    const beta = await startRun(betaRun.run_id, undefined, version);
    expect(alphaSecond.exitCode).toBe(0);
    expect(beta.exitCode).toBe(0);

    const alphaFirstDetail = detailOf(first);
    const alphaSecondDetail = detailOf(alphaSecond);
    const betaDetail = detailOf(beta);
    expect(alphaSecondDetail.run.blinded_candidate_id).toBe(
      alphaFirstDetail.run.blinded_candidate_id,
    );
    expect(betaDetail.run.blinded_candidate_id).not.toBe(alphaFirstDetail.run.blinded_candidate_id);
    expect(alphaSecondDetail.attempts[0]!.model_calls[0]!.response_content).toContain(
      alphaRuns[1]!.public_code,
    );

    const text = await runCli(["run", "show", alphaFirstDetail.run.run_id]);
    expect(text.exitCode).toBe(0);
    expect(text.stderr).toBe("");
    expect(text.stdout).toContain(
      "execution=succeeded validity=valid scoring=pending cost=pending_aggregation",
    );
    expect(text.stdout).toContain(alphaFirstDetail.run.blinded_candidate_id);
  });

  test("common agent loop reads task prompt, context policy and budget from the frozen manifest", async () => {
    const version = "6.0.0";
    const customPrompt =
      "FROZEN_MANIFEST_TASK_PROMPT: use only manifest instructions to produce the synthetic note.";
    await registerVersion(version, (copy) => {
      tasks(copy)[0]!.prompt = customPrompt;
      const config = section(copy, "common_config");
      section(config, "context_policy").strategy = "keep_recent_turns";
      section(config, "context_policy").max_input_tokens = 120;
      section(config, "budget").max_model_turns = 3;
    });
    const plan = await previewPlan(version);
    const taskOne = tasks(loadDevFixture())[0] as { task_id: string };
    const planned = plan.runs.find(
      (run) =>
        run.task_id === taskOne.task_id &&
        run.candidate_id === "fake-candidate-alpha" &&
        run.repetition === 1,
    )!;

    const turnOneContent = `turn-one-${"x".repeat(300)}`;
    const turnTwoContent = `turn-two-${"y".repeat(300)}`;
    const scriptPath = writeTempFile(
      JSON.stringify({
        schema_version: 1,
        steps: [
          {
            type: "response",
            content: turnOneContent,
            usage: { input_tokens: 40, output_tokens: 60 },
            final: false,
          },
          {
            type: "response",
            content: turnTwoContent,
            usage: { input_tokens: 40, output_tokens: 60 },
            final: false,
          },
          {
            type: "response",
            content: "turn-three-final-before-cap",
            usage: { input_tokens: 40, output_tokens: 20 },
            final: false,
          },
          {
            type: "response",
            content: "UNEXPECTED_FOURTH_CALL",
            usage: { input_tokens: 40, output_tokens: 20 },
            deliverables: [
              { name: "unexpected.txt", media_type: "text/plain", content: "must not be produced" },
            ],
          },
        ],
      }),
      "multi-turn-budget.json",
    );

    const started = await startRun(planned.run_id, scriptPath, version);
    expect(started.exitCode).toBe(0);
    const detail = detailOf(started);
    expect(detail.run).toMatchObject({
      execution_status: "failed",
      validity_status: "valid",
      scoring_status: "pending",
      cost_status: "pending_aggregation",
      stop_reason: "budget_exhausted",
    });
    const calls = detail.attempts[0]!.model_calls;
    expect(calls).toHaveLength(3);
    expect(calls[0]!.request_messages).toEqual([{ role: "user", content: customPrompt }]);
    expect(calls[2]!.request_messages[0]).toEqual({ role: "user", content: customPrompt });
    expect(calls[2]!.request_messages.some((message) => message.content === turnOneContent)).toBe(
      false,
    );
    expect(calls[2]!.request_messages.some((message) => message.content === turnTwoContent)).toBe(
      true,
    );
    expect(calls.some((call) => call.response_content === "UNEXPECTED_FOURTH_CALL")).toBe(false);
    expect(detail.attempts[0]!.deliverables).toHaveLength(0);
  });

  test("rejects unregistered manifests, unknown plan run ids, invalid scripts, missing options and unknown runs without persisting partial runs", async () => {
    const version = "12.0.0";
    await registerVersion(version, () => {});
    const plan = await previewPlan(version);
    const targetRunId = plan.runs.at(-1)!.run_id;

    const unregisteredManifest = await startRun("run_missing_manifest", undefined, "9.9.9");
    const noRunId = await runCli([
      "run",
      "start",
      "dev-synthetic-evaluation",
      "--version",
      version,
      "--run-id",
      "run_00000000000000000000000000000000",
      "--format",
      "json",
    ]);
    const badScriptPath = writeTempFile(
      JSON.stringify({
        schema_version: 1,
        steps: [{ type: "transport_error", failure_class: "teapot", message: "bad" }],
      }),
      "invalid-script.json",
    );
    const badScript = await startRun(targetRunId, badScriptPath, version);
    const targetAfterBadScript = await runCli(["run", "show", targetRunId, "--format", "json"]);
    const unknownShow = await runCli([
      "run",
      "show",
      "run_ffffffffffffffffffffffffffffffff",
      "--format",
      "json",
    ]);
    const noVersionFlag = await runCli([
      "run",
      "start",
      "dev-synthetic-evaluation",
      "--run-id",
      targetRunId,
      "--format",
      "json",
    ]);
    const noRunIdFlag = await runCli([
      "run",
      "start",
      "dev-synthetic-evaluation",
      "--version",
      version,
      "--format",
      "json",
    ]);
    const noShowTarget = await runCli(["run", "show", "--format", "json"]);

    expect(unregisteredManifest.exitCode).toBe(1);
    expect(unregisteredManifest.json).toMatchObject({
      ok: false,
      command: "run.start",
      error: { code: "NOT_FOUND" },
    });
    expect(noRunId.exitCode).toBe(1);
    expect(noRunId.json).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });
    expect(badScript.exitCode).toBe(1);
    expect(badScript.json).toMatchObject({ ok: false, error: { code: "INVALID_SCRIPT" } });
    expect(targetAfterBadScript.exitCode).toBe(1);
    expect(targetAfterBadScript.json).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });
    expect(unknownShow.exitCode).toBe(1);
    expect(unknownShow.json).toMatchObject({
      ok: false,
      command: "run.show",
      error: { code: "NOT_FOUND" },
    });
    for (const result of [noVersionFlag, noRunIdFlag, noShowTarget]) {
      expect(result.exitCode).toBe(2);
      expect(result.json).toMatchObject({ ok: false, error: { code: "USAGE" } });
    }
  });

  test("refuses non-fake candidates without contacting a provider or persisting a run", async () => {
    const version = "13.0.0";
    await registerVersion(version, (copy) => {
      copy.formality = "formal";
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
    });

    const plan = await previewPlan(version);
    const planned = plan.runs[0]!;
    const started = await startRun(planned.run_id, undefined, version);
    const shown = await runCli(["run", "show", planned.run_id, "--format", "json"]);

    expect(started.exitCode).toBe(1);
    expect(started.json).toMatchObject({
      ok: false,
      command: "run.start",
      error: { code: "UNSUPPORTED_ADAPTER" },
    });
    expect(shown.exitCode).toBe(1);
    expect(shown.json).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });
  });

  test("records preset deliverables from multiple turns on one attempt with attempt-wide indices and call lineage", async () => {
    const version = "15.0.0";
    await registerVersion(version, () => {});
    const plan = await previewPlan(version);
    const planned = plan.runs.find((run) => run.candidate_id === "fake-candidate-alpha")!;
    const scriptPath = writeTempFile(
      JSON.stringify({
        schema_version: 1,
        steps: [
          {
            type: "response",
            content: "turn-one draft",
            usage: { input_tokens: 30, output_tokens: 12 },
            deliverables: [
              { name: "draft.md", media_type: "text/markdown", content: "draft body" },
            ],
            final: false,
          },
          {
            type: "response",
            content: "turn-two final",
            usage: { input_tokens: 45, output_tokens: 15 },
            deliverables: [
              { name: "final.md", media_type: "text/markdown", content: "final body" },
            ],
            final: true,
          },
        ],
      }),
      "two-deliverables.json",
    );

    const started = await startRun(planned.run_id, scriptPath, version);
    expect(started.exitCode).toBe(0);
    const detail = detailOf(started);
    expect(detail.run.execution_status).toBe("succeeded");
    expect(detail.attempts).toHaveLength(1);
    const attempt = detail.attempts[0]!;
    expect(attempt.model_calls).toHaveLength(2);
    expect(attempt.deliverables).toHaveLength(2);
    expect(attempt.deliverables.map((item) => item.deliverable_index)).toEqual([0, 1]);
    expect(attempt.deliverables[0]!.model_call_id).toBe(attempt.model_calls[0]!.model_call_id);
    expect(attempt.deliverables[1]!.model_call_id).toBe(attempt.model_calls[1]!.model_call_id);
    expect(attempt.deliverables.map((item) => item.content)).toEqual(["draft body", "final body"]);

    const ajv = new Ajv2020({ strict: true });
    const validate = ajv.compile(runDetailSchema);
    const fresh: unknown = JSON.parse(started.stdout);
    expect(validate((fresh as { data: unknown }).data) ? [] : validate.errors).toEqual([]);
  });

  test("rejects a fake script that cannot terminate within the frozen turn budget before persisting a run", async () => {
    const version = "16.0.0";
    await registerVersion(version, (copy) => {
      section(section(copy, "common_config"), "budget").max_model_turns = 3;
    });
    const plan = await previewPlan(version);
    const planned = plan.runs.find((run) => run.candidate_id === "fake-candidate-alpha")!;
    const scriptPath = writeTempFile(
      JSON.stringify({
        schema_version: 1,
        steps: [
          {
            type: "response",
            content: "keep going 1",
            usage: { input_tokens: 10, output_tokens: 5 },
            final: false,
          },
          {
            type: "response",
            content: "keep going 2",
            usage: { input_tokens: 10, output_tokens: 5 },
            final: false,
          },
        ],
      }),
      "non-terminating.json",
    );

    const started = await startRun(planned.run_id, scriptPath, version);
    const shown = await runCli(["run", "show", planned.run_id, "--format", "json"]);

    expect(started.exitCode).toBe(1);
    expect(started.json).toMatchObject({
      ok: false,
      command: "run.start",
      error: { code: "INVALID_SCRIPT" },
    });
    expect(shown.exitCode).toBe(1);
    expect(shown.json).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });
  });

  test("legacy v1 manifests missing prompt or context_policy still preview but refuse run start with a clear error", async () => {
    await registerVersion("14.0.0", (copy) => {
      delete tasks(copy)[0]!.prompt;
    });
    await registerVersion("14.1.0", (copy) => {
      delete section(copy, "common_config").context_policy;
    });

    for (const version of ["14.0.0", "14.1.0"]) {
      const plan = await previewPlan(version);
      const planned = plan.runs[0]!;
      const started = await startRun(planned.run_id, undefined, version);
      const shown = await runCli(["run", "show", planned.run_id, "--format", "json"]);

      expect(started.exitCode).toBe(1);
      expect(started.json).toMatchObject({
        ok: false,
        command: "run.start",
        error: { code: "MISSING_EXECUTION_INPUT" },
      });
      expect(shown.exitCode).toBe(1);
      expect(shown.json).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });
    }
  });
});

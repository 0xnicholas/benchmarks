import { afterEach, beforeAll, describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import Ajv2020 from "ajv/dist/2020.js";
import runDetailSchema from "../../contracts/run/v1/run-detail.schema.json";
import runEvidenceManifestSchema from "../../contracts/evidence/v1/run-evidence-manifest.schema.json";
import { LocalArtifactStore } from "../evidence-storage/artifact-store";
import {
  DEV_FIXTURE_PATH,
  cliEntryPath,
  frozen,
  loadDevFixture,
  mutate,
  praxisRoot,
  removeTemporaryFiles,
  runCli,
  section,
  writeTempFile,
  writeTempManifest,
} from "../testing/index";
import { openPostgres } from "../platform/postgres/connection";
import { temporaryPostgresUrl } from "../testing/temporary-postgres";
import { postgresBinariesAvailable, temporaryPostgres } from "../testing/temporary-postgres";
import { migrateDatabase } from "./db-commands";
import { registerManifestFile } from "./manifest-commands";

const postgresAvailable = postgresBinariesAvailable();
if (!postgresAvailable) {
  console.warn("SKIP: run cost E2E requires initdb and pg_ctl on PATH (PostgreSQL binaries).");
}

interface PlannedRun {
  readonly run_id: string;
  readonly candidate_id: string;
  readonly repetition: number;
}

interface CostSummaryView {
  readonly status: string;
  readonly currency: string;
  readonly standardized_cost_usd: number | null;
  readonly priced_subtotal_usd: number;
  readonly input_tokens: number;
  readonly output_tokens: number;
  readonly usage_event_count: number;
  readonly model_call_count: number;
  readonly tool_call_count: number;
  readonly measured_count: number;
  readonly estimated_count: number;
  readonly missing_count: number;
}

interface UsageEventView {
  readonly schema_version: 1;
  readonly usage_event_id: string;
  readonly run_id: string;
  readonly attempt_id: string;
  readonly call_kind: "model" | "tool";
  readonly model_call_id: string | null;
  readonly tool_call_id: string | null;
  readonly call_status: string;
  readonly occurred_at: string;
  readonly provider_request_id: string | null;
  readonly price_snapshot: {
    readonly price_snapshot_id: string;
    readonly version: string;
    readonly content_hash: string;
  };
  readonly raw_usage: Record<string, unknown> | null;
  readonly usage_source: string;
  readonly cost_status: string;
  readonly input_tokens: number | null;
  readonly output_tokens: number | null;
  readonly standardized_cost_usd: number | null;
  readonly price_source: {
    readonly price_snapshot_id: string;
    readonly version: string;
    readonly content_hash: string;
    readonly currency: string;
    readonly source: string;
    readonly entry: Record<string, unknown> | null;
  };
  readonly error: string | null;
}

interface RunDetailView {
  readonly run: {
    readonly run_id: string;
    readonly execution_status: string;
    readonly validity_status: string;
    readonly scoring_status: string;
    readonly cost_status: string;
    readonly finished_at: string | null;
    readonly cost: CostSummaryView;
    readonly price_snapshot: {
      readonly price_snapshot_id: string;
      readonly version: string;
      readonly content_hash: string;
    };
  };
  readonly attempts: readonly {
    readonly attempt_id: string;
    readonly cost_status: string;
    readonly cost: CostSummaryView;
    readonly model_calls: readonly {
      readonly model_call_id: string;
      readonly provider_request_id: string | null;
    }[];
    readonly tool_calls: readonly { readonly tool_call_id: string }[];
    readonly usage_events: readonly UsageEventView[];
  }[];
  readonly events: readonly {
    readonly sequence: number;
    readonly event_type: string;
    readonly data: Record<string, unknown>;
  }[];
}

interface CostReportData {
  readonly run_id: string;
  readonly cost_status: string;
  readonly price_snapshot: {
    readonly price_snapshot_id: string;
    readonly version: string;
    readonly content_hash: string;
  };
  readonly cost: CostSummaryView;
  readonly attempts: readonly {
    readonly attempt_id: string;
    readonly cost_status: string;
    readonly cost: CostSummaryView;
  }[];
  readonly usage_events: readonly UsageEventView[];
}

function dataOf<T>(result: { json: unknown }): T {
  return (result.json as { data: T }).data;
}

function expectValidDetailSchema(detail: unknown): void {
  const ajv = new Ajv2020({ strict: true });
  const validate = ajv.compile(runDetailSchema);
  expect(validate(detail) ? [] : validate.errors).toEqual([]);
}

async function withSql<T>(fn: (sql: ReturnType<typeof openPostgres>) => Promise<T>): Promise<T> {
  const sql = openPostgres(temporaryPostgresUrl());
  try {
    return await fn(sql);
  } finally {
    await sql.end();
  }
}

describe.skipIf(!postgresAvailable)("control plane: run cost aggregation and integrity", () => {
  temporaryPostgres();

  const storeDirs: string[] = [];

  afterEach(() => {
    for (const dir of storeDirs.splice(0)) {
      rmSync(dir, { recursive: true, force: true });
    }
    removeTemporaryFiles();
  });

  const makeStoreDir = (): string => {
    const dir = mkdtempSync(path.join(tmpdir(), "praxis-cost-e2e-"));
    storeDirs.push(dir);
    return dir;
  };

  beforeAll(async () => {
    const migrated = await migrateDatabase(undefined);
    if (!migrated.ok) throw new Error(JSON.stringify(migrated));
    const fixture = await registerManifestFile(DEV_FIXTURE_PATH, undefined);
    if (!fixture.ok) throw new Error(JSON.stringify(fixture));
  });

  const previewRun = async (
    version: string,
    predicate: (run: PlannedRun) => boolean = (run) => run.candidate_id === "fake-candidate-alpha",
  ): Promise<PlannedRun> => {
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
    return (result.json as { data: { runs: PlannedRun[] } }).data.runs.find(predicate)!;
  };

  const startWithScript = async (
    planned: PlannedRun,
    version: string,
    script: unknown,
  ): Promise<RunDetailView> => {
    const scriptPath = writeTempFile(JSON.stringify(script, null, 2), "fake-script.json");
    const started = await runCli([
      "run",
      "start",
      "dev-synthetic-evaluation",
      "--version",
      version,
      "--run-id",
      planned.run_id,
      "--script",
      scriptPath,
      "--format",
      "json",
    ]);
    expect(started.exitCode).toBe(0);
    expect(started.json).toMatchObject({ ok: true, command: "run.start" });
    expectValidDetailSchema(dataOf(started));
    return dataOf<RunDetailView>(started);
  };

  test("records raw usage events on every physical model and tool call and aggregates repeatable standardized cost into Run status and sealed evidence", async () => {
    const version = "1.0.1";
    const doc = frozen(
      mutate(loadDevFixture(), (copy) => {
        copy.manifest_version = version;
        section(section(copy, "common_config"), "budget").max_billed_tokens = 3_000_000;
      }),
    );
    const registered = await registerManifestFile(writeTempManifest(doc), undefined);
    expect(registered.ok ? null : registered).toBe(null);
    const planned = await previewRun(version);
    // alpha prices: input $1 / M tokens, output $2 / M tokens; fake tool per_call price is explicit $0.
    // turn 1: 1,000,000 in + 500,000 out -> 1 + 1 = $2.00; turn 2: 1,000,000 in + 1,000,000 out -> 1 + 2 = $3.00.
    const detail = await startWithScript(planned, version, {
      schema_version: 1,
      steps: [
        {
          type: "response",
          content: "Inspecting workspace files first.",
          request_id: "req-cost-turn-1",
          usage: { input_tokens: 1_000_000, output_tokens: 500_000 },
          tool_calls: [
            { id: "tc-cost-list", name: "list_files", arguments: {} },
            {
              id: "tc-cost-write",
              name: "write_file",
              arguments: { path: "notes/working.txt", content: "draft" },
            },
          ],
        },
        {
          type: "response",
          content: "Done.",
          request_id: "req-cost-turn-2",
          usage: { input_tokens: 1_000_000, output_tokens: 1_000_000 },
          final: true,
        },
      ],
    });

    expect(detail.events.filter((event) => event.event_type === "cost.unavailable")).toEqual([]);
    expect(detail.run).toMatchObject({
      execution_status: "succeeded",
      validity_status: "valid",
      scoring_status: "pending",
      cost_status: "measured",
    });
    expect(detail.run.cost).toMatchObject({
      status: "measured",
      currency: "USD",
      standardized_cost_usd: 5,
      priced_subtotal_usd: 5,
      input_tokens: 2_000_000,
      output_tokens: 1_500_000,
      usage_event_count: 4,
      model_call_count: 2,
      tool_call_count: 2,
      measured_count: 4,
      estimated_count: 0,
      missing_count: 0,
    });

    const attempt = detail.attempts[0]!;
    expect(attempt.cost_status).toBe("measured");
    expect(attempt.cost).toEqual(detail.run.cost);

    const modelUsageEvents = attempt.usage_events.filter((event) => event.call_kind === "model");
    const toolUsageEvents = attempt.usage_events.filter((event) => event.call_kind === "tool");
    expect(modelUsageEvents).toHaveLength(2);
    expect(toolUsageEvents).toHaveLength(2);

    const [first, second] = modelUsageEvents as [UsageEventView, UsageEventView];
    expect(first).toMatchObject({
      schema_version: 1,
      run_id: detail.run.run_id,
      attempt_id: attempt.attempt_id,
      call_kind: "model",
      model_call_id: attempt.model_calls[0]!.model_call_id,
      call_status: "succeeded",
      provider_request_id: "req-cost-turn-1",
      price_snapshot: detail.run.price_snapshot,
      raw_usage: { input_tokens: 1_000_000, output_tokens: 500_000 },
      usage_source: "provider",
      cost_status: "measured",
      input_tokens: 1_000_000,
      output_tokens: 500_000,
      standardized_cost_usd: 2,
      error: null,
    });
    expect(first.usage_event_id).toMatch(/^use_[0-9a-f]{32}$/);
    expect(first.occurred_at.length).toBeGreaterThan(0);
    expect(first.price_source).toMatchObject({
      price_snapshot_id: detail.run.price_snapshot.price_snapshot_id,
      version: detail.run.price_snapshot.version,
      content_hash: detail.run.price_snapshot.content_hash,
      currency: "USD",
      entry: {
        candidate_id: "fake-candidate-alpha",
        model_id: "fake-model-alpha",
        input_price: 1,
        output_price: 2,
      },
    });
    expect(first.price_source.source.length).toBeGreaterThan(0);
    expect(second.standardized_cost_usd).toBe(3);
    expect(second.provider_request_id).toBe("req-cost-turn-2");

    for (const [index, toolEvent] of toolUsageEvents.entries()) {
      expect(toolEvent).toMatchObject({
        run_id: detail.run.run_id,
        attempt_id: attempt.attempt_id,
        call_kind: "tool",
        tool_call_id: attempt.tool_calls[index]!.tool_call_id,
        cost_status: "measured",
        standardized_cost_usd: 0,
        price_snapshot: detail.run.price_snapshot,
      });
      expect(toolEvent.raw_usage).toHaveProperty("duration_ms");
      expect(toolEvent.price_source.entry?.price).toBe(0);
    }

    // Run show matches run start output and sealed evidence stays consistent with run cost status.
    const shown = await runCli(["run", "show", detail.run.run_id, "--format", "json"]);
    expect(shown.exitCode).toBe(0);
    expect(dataOf<RunDetailView>(shown)).toEqual(detail);
    expectValidDetailSchema(dataOf(shown));

    const storeDir = makeStoreDir();
    const beforeSealCount = detail.attempts[0]!.usage_events.length;
    const sealed = await runCli([
      "evidence",
      "seal",
      detail.run.run_id,
      "--artifact-store",
      storeDir,
      "--format",
      "json",
    ]);
    expect(sealed.exitCode).toBe(0);
    const sealedManifest = dataOf<{
      manifest: {
        cost: Record<string, unknown>;
      };
    }>(sealed).manifest;
    expect(sealedManifest.cost).toMatchObject({
      status: "measured",
      currency: "USD",
      standardized_cost_usd: 5,
      priced_subtotal_usd: 5,
      price_snapshot: detail.run.price_snapshot,
    });
    const usagePointer = sealedManifest.cost.usage_events as {
      sha256: string;
      size_bytes: number;
      count: number;
    };
    expect(usagePointer.sha256).toMatch(/^sha256:[0-9a-f]{64}$/);
    expect(usagePointer.count).toBe(beforeSealCount);
    const cas = new LocalArtifactStore(storeDir);
    const usageBytes = readFileSync(cas.pathFor(usagePointer.sha256));
    expect(usageBytes.byteLength).toBe(usagePointer.size_bytes);
    const ajv = new Ajv2020({ strict: true });
    const validateEvidence = ajv.compile(runEvidenceManifestSchema);
    expect(validateEvidence(sealedManifest) ? [] : validateEvidence.errors).toEqual([]);

    const verified = await runCli([
      "evidence",
      "verify",
      detail.run.run_id,
      "--artifact-store",
      storeDir,
      "--format",
      "json",
    ]);
    expect(verified.exitCode).toBe(0);
    expect(verified.json).toMatchObject({ ok: true, command: "evidence.verify" });

    // Sealing and evidence production must not add task-execution usage events.
    const afterSeal = dataOf<RunDetailView>(
      await runCli(["run", "show", detail.run.run_id, "--format", "json"]),
    );
    expect(afterSeal.attempts[0]!.usage_events).toHaveLength(beforeSealCount);
    expect(afterSeal.run.cost.standardized_cost_usd).toBe(5);

    // Cost owner commands: cost show and repeated cost recompute use the same frozen price snapshot.
    const costShow = await runCli(["cost", "show", detail.run.run_id, "--format", "json"]);
    expect(costShow.exitCode).toBe(0);
    expect(costShow.json).toMatchObject({ ok: true, command: "cost.show" });
    const report = dataOf<CostReportData>(costShow);
    expect(report.cost_status).toBe("measured");
    expect(report.cost).toEqual(detail.run.cost);
    expect(report.usage_events).toHaveLength(beforeSealCount);
    expect(report.price_snapshot).toEqual(detail.run.price_snapshot);
    expect((costShow.json as { summary: string[] }).summary.join("\n")).toContain("实测用量计价");

    const recompute1 = await runCli(["cost", "recompute", detail.run.run_id, "--format", "json"]);
    const recompute2 = await runCli(["cost", "recompute", detail.run.run_id, "--format", "json"]);
    expect(recompute1.exitCode).toBe(0);
    expect(recompute2.exitCode).toBe(0);
    expect(dataOf<CostReportData>(recompute1)).toEqual(report);
    expect(dataOf<CostReportData>(recompute2)).toEqual(report);

    // Recompute after sealing leaves sealed evidence verifiable and cost events unchanged.
    const verifyAgain = await runCli([
      "evidence",
      "verify",
      detail.run.run_id,
      "--artifact-store",
      storeDir,
      "--format",
      "json",
    ]);
    expect(verifyAgain.exitCode).toBe(0);
  });

  test("reports estimated usage priced from the same price snapshot and propagates estimated status into sealed evidence", async () => {
    const version = "1.1.0";
    const doc = frozen(
      mutate(loadDevFixture(), (copy) => {
        copy.manifest_version = version;
        section(section(copy, "common_config"), "budget").max_billed_tokens = 3_000_000;
      }),
    );
    expect((await registerManifestFile(writeTempManifest(doc), undefined)).ok).toBe(true);
    const planned = await previewRun(version);
    const detail = await startWithScript(planned, version, {
      schema_version: 1,
      steps: [
        {
          type: "response",
          content: "Estimated turn (provider omitted usage headers).",
          request_id: "req-est-turn-1",
          usage: { input_tokens: 1_000_000, output_tokens: 500_000, source: "estimated" },
          final: false,
        },
        {
          type: "response",
          content: "Final measured turn.",
          request_id: "req-est-turn-2",
          usage: { input_tokens: 1_000_000, output_tokens: 1_000_000 },
          final: true,
        },
      ],
    });

    expect(detail.run).toMatchObject({
      execution_status: "succeeded",
      validity_status: "valid",
      scoring_status: "pending",
      cost_status: "estimated",
    });
    expect(detail.run.cost).toMatchObject({
      status: "estimated",
      standardized_cost_usd: 5,
      priced_subtotal_usd: 5,
      estimated_count: 1,
      measured_count: 1,
      missing_count: 0,
      usage_event_count: 2,
    });
    const events = detail.attempts[0]!.usage_events;
    expect(events).toHaveLength(2);
    expect(events[0]).toMatchObject({
      usage_source: "estimated",
      cost_status: "estimated",
      standardized_cost_usd: 2,
      raw_usage: { input_tokens: 1_000_000, output_tokens: 500_000, source: "estimated" },
    });
    expect(events[1]).toMatchObject({
      usage_source: "provider",
      cost_status: "measured",
      standardized_cost_usd: 3,
    });
    expect(
      detail.events.find((event) => event.event_type === "run.finished")?.data.cost_status,
    ).toBe("estimated");

    const storeDir = makeStoreDir();
    const sealed = await runCli([
      "evidence",
      "seal",
      detail.run.run_id,
      "--artifact-store",
      storeDir,
      "--format",
      "json",
    ]);
    expect(sealed.exitCode).toBe(0);
    const sealedManifest = dataOf<{ manifest: Record<string, unknown> }>(sealed).manifest;
    const costBlock = sealedManifest.cost as Record<string, unknown>;
    expect(costBlock.status).toBe("estimated");
    expect(costBlock.standardized_cost_usd).toBe(5);
    const verified = await runCli([
      "evidence",
      "verify",
      detail.run.run_id,
      "--artifact-store",
      storeDir,
      "--format",
      "json",
    ]);
    expect(verified.exitCode).toBe(0);
  });

  test("treats missing usage as missing (never zero), keeps priced partial subtotal and execution state intact, and seals consistent evidence", async () => {
    const version = "1.2.0";
    const doc = frozen(
      mutate(loadDevFixture(), (copy) => {
        copy.manifest_version = version;
        section(section(copy, "common_config"), "budget").max_billed_tokens = 3_000_000;
      }),
    );
    expect((await registerManifestFile(writeTempManifest(doc), undefined)).ok).toBe(true);
    const planned = await previewRun(version);
    const detail = await startWithScript(planned, version, {
      schema_version: 1,
      steps: [
        {
          type: "response",
          content: "Usage omitted on this call.",
          request_id: "req-missing-turn-1",
          usage: null,
          final: false,
          tool_calls: [{ id: "tc-missing-list", name: "list_files", arguments: {} }],
        },
        {
          type: "response",
          content: "Final measured turn.",
          request_id: "req-missing-turn-2",
          usage: { input_tokens: 1_000_000, output_tokens: 500_000 },
          final: true,
        },
      ],
    });

    expect(detail.run).toMatchObject({
      execution_status: "succeeded",
      validity_status: "valid",
      scoring_status: "pending",
      cost_status: "missing",
      stop_reason: "model_stopped",
      failure: null,
    });
    expect(detail.run.cost).toMatchObject({
      status: "missing",
      standardized_cost_usd: null,
      priced_subtotal_usd: 2,
      missing_count: 1,
      measured_count: 2,
      estimated_count: 0,
      usage_event_count: 3,
    });
    const attempt = detail.attempts[0]!;
    expect(attempt.cost_status).toBe("missing");
    expect(attempt.cost.standardized_cost_usd).toBeNull();

    const modelEvents = attempt.usage_events.filter((event) => event.call_kind === "model");
    expect(modelEvents).toHaveLength(2);
    expect(modelEvents[0]).toMatchObject({
      call_status: "succeeded",
      provider_request_id: "req-missing-turn-1",
      raw_usage: null,
      usage_source: "missing",
      cost_status: "missing",
      standardized_cost_usd: null,
      input_tokens: null,
      output_tokens: null,
    });
    expect(typeof modelEvents[0]!.error).toBe("string");
    expect(modelEvents[1]).toMatchObject({ cost_status: "measured", standardized_cost_usd: 2 });
    expect(
      detail.events.find((event) => event.event_type === "run.finished")?.data.cost_status,
    ).toBe("missing");

    const recomputed = await runCli(["cost", "recompute", detail.run.run_id, "--format", "json"]);
    expect(recomputed.exitCode).toBe(0);
    const report = dataOf<CostReportData>(recomputed);
    expect(report.cost_status).toBe("missing");
    expect(report.cost.standardized_cost_usd).toBeNull();
    expect(report.cost.priced_subtotal_usd).toBe(2);

    const storeDir = makeStoreDir();
    const sealed = await runCli([
      "evidence",
      "seal",
      detail.run.run_id,
      "--artifact-store",
      storeDir,
      "--format",
      "json",
    ]);
    expect(sealed.exitCode).toBe(0);
    const sealedManifest = dataOf<{ manifest: { cost: Record<string, unknown> } }>(sealed).manifest;
    expect(sealedManifest.cost.status).toBe("missing");
    expect(sealedManifest.cost.standardized_cost_usd).toBeNull();
    expect(sealedManifest.cost.priced_subtotal_usd).toBe(2);
    const verified = await runCli([
      "evidence",
      "verify",
      detail.run.run_id,
      "--artifact-store",
      storeDir,
      "--format",
      "json",
    ]);
    expect(verified.exitCode).toBe(0);
  });

  test("normalization failure changes only cost status to missing while preserving raw usage and execution, validity and scoring states", async () => {
    const planned = await previewRun("1.0.0");
    const detail = await startWithScript(planned, "1.0.0", {
      schema_version: 1,
      steps: [
        {
          type: "response",
          content: "Provider returned negative token count.",
          request_id: "req-bad-usage",
          usage: { input_tokens: -25, output_tokens: 10 },
          final: true,
        },
      ],
    });

    expect(detail.run).toMatchObject({
      execution_status: "succeeded",
      validity_status: "valid",
      scoring_status: "pending",
      cost_status: "missing",
      stop_reason: "model_stopped",
      failure: null,
    });
    expect(detail.run.cost.standardized_cost_usd).toBeNull();
    expect(detail.run.cost.missing_count).toBe(1);
    const usageEvents = detail.attempts[0]!.usage_events;
    expect(usageEvents).toHaveLength(1);
    expect(usageEvents[0]).toMatchObject({
      cost_status: "missing",
      standardized_cost_usd: null,
      raw_usage: { input_tokens: -25, output_tokens: 10 },
      provider_request_id: "req-bad-usage",
    });
    expect(detail.attempts[0]!.model_calls[0]!.provider_request_id).toBe("req-bad-usage");

    const storeDir = makeStoreDir();
    const sealed = await runCli([
      "evidence",
      "seal",
      detail.run.run_id,
      "--artifact-store",
      storeDir,
      "--format",
      "json",
    ]);
    expect(sealed.exitCode).toBe(0);
    const verified = await runCli([
      "evidence",
      "verify",
      detail.run.run_id,
      "--artifact-store",
      storeDir,
      "--format",
      "json",
    ]);
    expect(verified.exitCode).toBe(0);
  });

  const registerPlainVersion = async (version: string) => {
    const doc = frozen(
      mutate(loadDevFixture(), (copy) => {
        copy.manifest_version = version;
      }),
    );
    const result = await registerManifestFile(writeTempManifest(doc), undefined);
    expect(result.ok).toBe(true);
  };

  test("retains raw usage and available consumption on failed model requests and failed or denied tool calls", async () => {
    await registerPlainVersion("1.3.0");
    const plannedErrWithUsage = await previewRun(
      "1.3.0",
      (run) => run.candidate_id === "fake-candidate-alpha" && run.repetition === 1,
    );

    const errWithUsage = await startWithScript(plannedErrWithUsage, "1.3.0", {
      schema_version: 1,
      steps: [
        {
          type: "transport_error",
          failure_class: "server_error",
          message: "provider 500 after processing input tokens",
          request_id: "req-err-with-usage",
          usage: { input_tokens: 100_000, output_tokens: 0 },
        },
      ],
    });
    expect(errWithUsage.run).toMatchObject({
      execution_status: "failed",
      validity_status: "valid",
      scoring_status: "pending",
      cost_status: "measured",
      stop_reason: "transport_error",
    });
    expect(errWithUsage.run.cost.standardized_cost_usd).toBe(0.1);
    expect(errWithUsage.attempts[0]!.model_calls).toHaveLength(1);
    expect(errWithUsage.attempts[0]!.model_calls[0]).toMatchObject({
      provider_request_id: "req-err-with-usage",
    });
    expect(errWithUsage.attempts[0]!.usage_events).toHaveLength(1);
    expect(errWithUsage.attempts[0]!.usage_events[0]).toMatchObject({
      call_kind: "model",
      call_status: "transport_error",
      provider_request_id: "req-err-with-usage",
      raw_usage: { input_tokens: 100_000, output_tokens: 0 },
      cost_status: "measured",
      standardized_cost_usd: 0.1,
      price_snapshot: errWithUsage.run.price_snapshot,
    });

    const plannedErrMissing = await previewRun(
      "1.3.0",
      (run) => run.candidate_id === "fake-candidate-alpha" && run.repetition === 2,
    );
    const errMissing = await startWithScript(plannedErrMissing, "1.3.0", {
      schema_version: 1,
      steps: [
        {
          type: "transport_error",
          failure_class: "network_interruption",
          message: "socket reset without response usage",
          request_id: "req-err-no-usage",
        },
      ],
    });
    expect(errMissing.run).toMatchObject({
      execution_status: "failed",
      validity_status: "valid",
      scoring_status: "pending",
      cost_status: "missing",
      stop_reason: "transport_error",
    });
    expect(errMissing.run.cost.standardized_cost_usd).toBeNull();
    expect(errMissing.attempts[0]!.usage_events).toHaveLength(1);
    expect(errMissing.attempts[0]!.usage_events[0]).toMatchObject({
      call_kind: "model",
      call_status: "transport_error",
      provider_request_id: "req-err-no-usage",
      raw_usage: null,
      usage_source: "missing",
      cost_status: "missing",
      standardized_cost_usd: null,
    });

    await registerPlainVersion("1.4.0");
    const plannedTools = await previewRun("1.4.0");
    const toolRun = await startWithScript(plannedTools, "1.4.0", {
      schema_version: 1,
      steps: [
        {
          type: "response",
          content: "Requesting denied and failing tools.",
          request_id: "req-tools-mixed",
          usage: { input_tokens: 2_000, output_tokens: 500 },
          tool_calls: [
            { id: "tc-denied-cost", name: "unlisted_tool", arguments: {} },
            {
              id: "tc-failed-cost",
              name: "read_file",
              arguments: { path: "documents/nonexistent.md" },
              fault: { code: "FAKE_TOOL_OUTAGE", message: "simulated tool service outage" },
            },
          ],
        },
        {
          type: "response",
          content: "Finished after tool errors.",
          usage: { input_tokens: 1_000, output_tokens: 500 },
          final: true,
        },
      ],
    });
    const toolAttempt = toolRun.attempts[0]!;
    const toolUsageEvents = toolAttempt.usage_events.filter((event) => event.call_kind === "tool");
    expect(toolUsageEvents.map((event) => event.call_status)).toEqual(["denied", "failed"]);
    expect(toolUsageEvents.map((event) => event.tool_call_id)).toEqual([
      "tc-denied-cost",
      "tc-failed-cost",
    ]);
    for (const event of toolUsageEvents) {
      expect(typeof event.raw_usage?.duration_ms).toBe("number");
      expect(event.cost_status).toBe("measured");
      expect(event.standardized_cost_usd).toBe(0);
      expect(event.price_snapshot).toEqual(toolRun.run.price_snapshot);
    }
    // Model calls (measured) plus failed/denied tool calls are all priced with explicit snapshot prices.
    expect(toolRun.run).toMatchObject({ execution_status: "succeeded", cost_status: "measured" });
    expect(toolRun.run.cost.tool_call_count).toBe(2);
    expect(toolRun.run.cost.usage_event_count).toBe(4);
    expect(toolRun.run.cost.standardized_cost_usd).toBe(0.005);
  }, 30_000);

  test("keeps pre-crash recorded raw usage events and costs after a worker process is killed mid-run, and blocks ledger mutation", async () => {
    await registerPlainVersion("1.5.0");
    const planned = await previewRun("1.5.0");
    const scriptPath = writeTempFile(
      JSON.stringify({
        schema_version: 1,
        steps: [
          {
            type: "response",
            content: "Turn one completed before crash.",
            request_id: "req-crash-turn-1",
            usage: { input_tokens: 40_000, output_tokens: 10_000 },
            final: false,
            tool_calls: [{ id: "tc-crash-list", name: "list_files", arguments: {} }],
          },
          {
            type: "response",
            content: "Turn two would finish after long model latency.",
            usage: { input_tokens: 1_000, output_tokens: 500 },
            delay_ms: 15_000,
            final: true,
          },
        ],
      }),
      "crash-script.json",
    );

    const proc = Bun.spawn(
      [
        process.execPath,
        cliEntryPath(),
        "run",
        "start",
        "dev-synthetic-evaluation",
        "--version",
        "1.5.0",
        "--run-id",
        planned.run_id,
        "--script",
        scriptPath,
        "--format",
        "json",
      ],
      {
        cwd: praxisRoot(),
        env: { ...process.env, PRAXIS_DATABASE_URL: temporaryPostgresUrl() },
        stdout: "pipe",
        stderr: "pipe",
      },
    );

    let preCrashReport: CostReportData | undefined;
    try {
      const deadline = Date.now() + 10_000;
      while (Date.now() < deadline) {
        const shown = await runCli(["cost", "show", planned.run_id, "--format", "json"]);
        if (shown.exitCode === 0) {
          const report = dataOf<CostReportData>(shown);
          const hasTurnOneModel = report.usage_events.some(
            (event) =>
              event.call_kind === "model" && event.provider_request_id === "req-crash-turn-1",
          );
          if (hasTurnOneModel && report.usage_events.length >= 2) {
            preCrashReport = report;
            break;
          }
        }
        await Bun.sleep(30);
      }
    } finally {
      proc.kill("SIGKILL");
    }
    await proc.exited;

    if (preCrashReport === undefined) {
      const stderrText = await new Response(proc.stderr).text();
      const stdoutText = await new Response(proc.stdout).text();
      throw new Error(
        `crash child produced no pre-crash usage: exit=${String(proc.exitCode)} stderr=${stderrText} stdout=${stdoutText.slice(0, 500)}`,
      );
    }
    expect(proc.signalCode).toBe("SIGKILL");
    // turn 1 model: 40k * $1/M ($0.04) + 10k * $2/M ($0.02) = $0.06; tool per_call price is $0.
    expect(preCrashReport!.cost.standardized_cost_usd).toBe(0.06);
    expect(preCrashReport!.cost_status).toBe("measured");

    const afterCrash = await runCli(["run", "show", planned.run_id, "--format", "json"]);
    expect(afterCrash.exitCode).toBe(0);
    const detail = dataOf<RunDetailView>(afterCrash);
    expect(detail.run.execution_status).toBe("running");
    expect(detail.run.finished_at ?? null).toBeNull();
    expect(detail.run.cost_status).toBe("measured");
    expect(detail.run.cost.standardized_cost_usd).toBe(0.06);
    expect(detail.attempts[0]!.usage_events.map((event) => event.usage_event_id).sort()).toEqual(
      preCrashReport!.usage_events.map((event) => event.usage_event_id).sort(),
    );

    const recomputed = await runCli(["cost", "recompute", planned.run_id, "--format", "json"]);
    expect(recomputed.exitCode).toBe(0);
    expect(dataOf<CostReportData>(recomputed).cost.standardized_cost_usd).toBe(0.06);
    expect(dataOf<CostReportData>(recomputed).usage_events).toHaveLength(
      preCrashReport!.usage_events.length,
    );

    // Raw usage events are append-only in PostgreSQL: UPDATE and DELETE are rejected.
    const targetId = preCrashReport!.usage_events[0]!.usage_event_id;
    await expect(
      withSql(
        (sql) =>
          sql`UPDATE cost_usage_events SET cost_status = 'missing' WHERE usage_event_id = ${targetId}`,
      ),
    ).rejects.toThrow(/append-only/);
    await expect(
      withSql((sql) => sql`DELETE FROM cost_usage_events WHERE usage_event_id = ${targetId}`),
    ).rejects.toThrow(/append-only/);
    const finalShow = await runCli(["cost", "show", planned.run_id, "--format", "json"]);
    expect(dataOf<CostReportData>(finalShow).usage_events).toHaveLength(
      preCrashReport!.usage_events.length,
    );
  }, 30_000);

  test("evidence verify detects cost status drift in run state and tampering of the sealed usage-event artifact", async () => {
    await registerPlainVersion("1.6.0");
    const planned = await previewRun("1.6.0");
    const started = await startWithScript(planned, "1.6.0", {
      schema_version: 1,
      steps: [
        {
          type: "response",
          content: "Measured cost run for tamper checks.",
          usage: { input_tokens: 1_000, output_tokens: 500 },
          final: true,
        },
      ],
    });
    expect(started.run.cost.standardized_cost_usd).toBe(0.002);

    const storeDir = makeStoreDir();
    const sealed = await runCli([
      "evidence",
      "seal",
      started.run.run_id,
      "--artifact-store",
      storeDir,
      "--format",
      "json",
    ]);
    expect(sealed.exitCode).toBe(0);
    const manifest = dataOf<{ manifest: { cost: { usage_events: { sha256: string } } } }>(
      sealed,
    ).manifest;
    const verifyOnce = await runCli([
      "evidence",
      "verify",
      started.run.run_id,
      "--artifact-store",
      storeDir,
      "--format",
      "json",
    ]);
    expect(verifyOnce.exitCode).toBe(0);

    const sql = openPostgres(temporaryPostgresUrl());
    try {
      await sql`UPDATE task_runs SET cost_status = 'missing' WHERE run_id = ${started.run.run_id}`;
      const driftVerify = await runCli([
        "evidence",
        "verify",
        started.run.run_id,
        "--artifact-store",
        storeDir,
        "--format",
        "json",
      ]);
      expect(driftVerify.exitCode).toBe(1);
      expect(driftVerify.json).toMatchObject({
        ok: false,
        error: { code: "EVIDENCE_VERIFICATION_FAILED" },
      });
      const issues = (driftVerify.json as { error: { details: { issues: { code: string }[] } } })
        .error.details.issues;
      expect(issues.map((issue) => issue.code)).toContain("COST_MISMATCH");

      await sql`UPDATE task_runs SET cost_status = 'measured' WHERE run_id = ${started.run.run_id}`;
    } finally {
      await sql.end();
    }
    const restoredVerify = await runCli([
      "evidence",
      "verify",
      started.run.run_id,
      "--artifact-store",
      storeDir,
      "--format",
      "json",
    ]);
    expect(restoredVerify.exitCode).toBe(0);

    const cas = new LocalArtifactStore(storeDir);
    writeFileSync(cas.pathFor(manifest.cost.usage_events.sha256), "tampered usage artifact\n");
    const artifactVerify = await runCli([
      "evidence",
      "verify",
      started.run.run_id,
      "--artifact-store",
      storeDir,
      "--format",
      "json",
    ]);
    expect(artifactVerify.exitCode).toBe(1);
    expect(artifactVerify.json).toMatchObject({
      ok: false,
      error: { code: "EVIDENCE_VERIFICATION_FAILED" },
    });
  });

  test("terminal runs with zero physical model calls aggregate to measured zero cost rather than pending_aggregation", async () => {
    const version = "1.7.0";
    const doc = frozen(
      mutate(loadDevFixture(), (copy) => {
        copy.manifest_version = version;
        const contextPolicy = section(
          copy.common_config as Record<string, unknown>,
          "context_policy",
        );
        contextPolicy.strategy = "fail_on_overflow";
        contextPolicy.max_input_tokens = 64;
        const firstTask = (section(copy, "task_set").tasks as Record<string, unknown>[])[0]!;
        firstTask.prompt = `${String(firstTask.prompt)} ${"context filler ".repeat(60)}`;
      }),
    );
    // Recompute hashes after mutating context policy and prompt without changing task prompt hash binding rules.
    const frozenDoc = frozen(doc);
    expect((await registerManifestFile(writeTempManifest(frozenDoc), undefined)).ok).toBe(true);
    const planned = await previewRun(version);
    const detail = await startWithScript(planned, version, {
      schema_version: 1,
      steps: [
        {
          type: "response",
          content: "This script step must never be called because context overflows first.",
          usage: { input_tokens: 1_000, output_tokens: 500 },
          final: true,
        },
      ],
    });

    expect(detail.run).toMatchObject({
      execution_status: "failed",
      validity_status: "valid",
      scoring_status: "pending",
      cost_status: "measured",
      stop_reason: "context_overflow",
    });
    expect(detail.run.cost).toMatchObject({
      status: "measured",
      standardized_cost_usd: 0,
      usage_event_count: 0,
    });
    expect(detail.attempts[0]!.usage_events).toHaveLength(0);
    expect(
      detail.events.find((event) => event.event_type === "run.finished")?.data.cost_status,
    ).toBe("measured");

    const storeDir = makeStoreDir();
    const sealed = await runCli([
      "evidence",
      "seal",
      detail.run.run_id,
      "--artifact-store",
      storeDir,
      "--format",
      "json",
    ]);
    expect(sealed.exitCode).toBe(0);
    const recompute = await runCli(["cost", "recompute", detail.run.run_id, "--format", "json"]);
    expect(recompute.exitCode).toBe(0);
    expect(dataOf<CostReportData>(recompute).cost.standardized_cost_usd).toBe(0);
    const verified = await runCli([
      "evidence",
      "verify",
      detail.run.run_id,
      "--artifact-store",
      storeDir,
      "--format",
      "json",
    ]);
    expect(verified.exitCode).toBe(0);
  });

  test("cost collection faults mark run and attempt missing durably without changing execution, validity or scoring state", async () => {
    await registerPlainVersion("1.8.0");
    const planned = await previewRun("1.8.0");
    const scriptPath = writeTempFile(
      JSON.stringify({
        schema_version: 1,
        steps: [
          {
            type: "response",
            content: "Turn one whose cost ledger insert is fault-injected.",
            request_id: "req-fault-injected",
            usage: { input_tokens: 1_000, output_tokens: 500 },
            final: false,
          },
          {
            type: "response",
            content: "Turn two after the injected fault window.",
            request_id: "req-after-fault",
            usage: { input_tokens: 1_000, output_tokens: 500 },
            delay_ms: 2_500,
            final: true,
          },
        ],
      }),
      "collection-fault-script.json",
    );

    await withSql(async (sql) => {
      await sql.unsafe(`
        CREATE OR REPLACE FUNCTION fault_test_reject_usage_insert() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN
          IF NEW.provider_request_id = 'req-fault-injected' THEN
            RAISE EXCEPTION 'injected cost collection outage';
          END IF;
          RETURN NEW;
        END;
        $$;
        CREATE TRIGGER fault_test_reject_usage_insert
          BEFORE INSERT ON cost_usage_events
          FOR EACH ROW EXECUTE FUNCTION fault_test_reject_usage_insert();
      `);
    });

    const proc = Bun.spawn(
      [
        process.execPath,
        cliEntryPath(),
        "run",
        "start",
        "dev-synthetic-evaluation",
        "--version",
        "1.8.0",
        "--run-id",
        planned.run_id,
        "--script",
        scriptPath,
        "--format",
        "json",
      ],
      {
        cwd: praxisRoot(),
        env: { ...process.env, PRAXIS_DATABASE_URL: temporaryPostgresUrl() },
        stdout: "pipe",
        stderr: "pipe",
      },
    );

    try {
      const deadline = Date.now() + 10_000;
      let observedMissing = false;
      while (Date.now() < deadline && !observedMissing) {
        const shown = await runCli(["cost", "show", planned.run_id, "--format", "json"]);
        if (shown.exitCode === 0) {
          const report = dataOf<CostReportData>(shown);
          if (report.cost_status === "missing" && report.usage_events.length === 0) {
            observedMissing = true;
          }
        }
        if (!observedMissing) await Bun.sleep(25);
      }
      expect(observedMissing).toBe(true);
    } finally {
      await withSql(async (sql) => {
        await sql.unsafe(`
          DROP TRIGGER IF EXISTS fault_test_reject_usage_insert ON cost_usage_events;
          DROP FUNCTION IF EXISTS fault_test_reject_usage_insert();
        `);
      });
    }

    const exitCode = await proc.exited;
    expect(exitCode).toBe(0);
    expect(proc.signalCode).toBeNull();

    const shown = await runCli(["run", "show", planned.run_id, "--format", "json"]);
    const detail = dataOf<RunDetailView>(shown);
    expect(detail.run).toMatchObject({
      execution_status: "succeeded",
      validity_status: "valid",
      scoring_status: "pending",
      cost_status: "missing",
      stop_reason: "model_stopped",
      failure: null,
    });
    expect(detail.run.cost.standardized_cost_usd).toBeNull();
    expect(detail.attempts[0]!.cost_status).toBe("missing");
    expect(detail.attempts[0]!.cost.standardized_cost_usd).toBeNull();
    // Only the post-fault physical call was recorded in the ledger; turn two remained measured.
    expect(detail.attempts[0]!.usage_events).toHaveLength(1);
    expect(detail.attempts[0]!.usage_events[0]!.provider_request_id).toBe("req-after-fault");
    expect(detail.events.some((event) => event.event_type === "cost.unavailable")).toBe(true);

    const storeDir = makeStoreDir();
    const sealed = await runCli([
      "evidence",
      "seal",
      detail.run.run_id,
      "--artifact-store",
      storeDir,
      "--format",
      "json",
    ]);
    expect(sealed.exitCode).toBe(0);
    expect(dataOf<{ manifest: { cost: { status: string } } }>(sealed).manifest.cost.status).toBe(
      "missing",
    );
    const verifySealed = await runCli([
      "evidence",
      "verify",
      detail.run.run_id,
      "--artifact-store",
      storeDir,
      "--format",
      "json",
    ]);
    expect(verifySealed.exitCode).toBe(0);

    // Recomputing a sealed faulted run preserves missing cost at call/attempt/run levels and evidence stays verifiable.
    const recompute = await runCli(["cost", "recompute", detail.run.run_id, "--format", "json"]);
    expect(recompute.exitCode).toBe(0);
    const recomputedReport = dataOf<CostReportData>(recompute);
    expect(recomputedReport.cost_status).toBe("missing");
    expect(recomputedReport.cost.standardized_cost_usd).toBeNull();
    expect(recomputedReport.attempts[0]!.cost_status).toBe("missing");
    expect(recomputedReport.attempts[0]!.cost.standardized_cost_usd).toBeNull();

    const verifyAfterRecompute = await runCli([
      "evidence",
      "verify",
      detail.run.run_id,
      "--artifact-store",
      storeDir,
      "--format",
      "json",
    ]);
    expect(verifyAfterRecompute.exitCode).toBe(0);
  }, 30_000);
});

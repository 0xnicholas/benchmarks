import { afterEach, beforeAll, describe, expect, test } from "bun:test";
import Ajv2020 from "ajv/dist/2020.js";
import runPlanSchema from "../../contracts/plan/v1/run-plan.schema.json";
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
  tasks,
  writeTempManifest,
} from "../testing/index";
import {
  postgresBinariesAvailable,
  temporaryPostgres,
  temporaryPostgresUrl,
} from "../testing/temporary-postgres";

const postgresAvailable = postgresBinariesAvailable();
if (!postgresAvailable) {
  console.warn("SKIP: plan preview E2E requires initdb and pg_ctl on PATH (PostgreSQL binaries).");
}

interface PlannedRunView {
  readonly run_id: string;
  readonly position: number;
  readonly wave: number;
  readonly stratum: number;
  readonly task_id: string;
  readonly world_id: string;
  readonly candidate_id: string;
  readonly repetition: number;
}

interface PlanDataView {
  readonly plan_id: string;
  readonly formality: string;
  readonly manifest: { readonly content_hash: string; readonly manifest_id: string };
  readonly expansion: { readonly repetitions: number; readonly random_seed: string };
  readonly candidate_order: readonly string[];
  readonly coverage: {
    readonly total_runs: number;
    readonly tasks: number;
    readonly worlds: number;
    readonly candidates: number;
    readonly strata: number;
    readonly waves: number;
    readonly repetitions: number;
    readonly by_candidate: readonly { candidate_id: string; runs: number }[];
    readonly by_task: readonly { task_id: string; runs: number; strata: number }[];
    readonly by_world: readonly { world_id: string; runs: number; tasks: number }[];
  };
  readonly waves: readonly {
    readonly wave: number;
    readonly task_id: string;
    readonly world_id: string;
    readonly repetition: number;
    readonly candidate_order: readonly string[];
  }[];
  readonly runs: readonly PlannedRunView[];
}

function planOf(result: { json: unknown }): PlanDataView {
  return (result.json as { data: PlanDataView }).data;
}

describe.skipIf(!postgresAvailable)("control plane: plan preview on PostgreSQL", () => {
  temporaryPostgres();

  afterEach(() => {
    removeTemporaryFiles();
  });

  beforeAll(async () => {
    await migrateDatabase(undefined);
    await registerManifestFile(DEV_FIXTURE_PATH, undefined);
  });

  const preview = (manifestId: string, version: string) =>
    runCli(["plan", "preview", manifestId, "--version", version, "--format", "json"]);

  test("expands a registered manifest into a deterministic plan bound to manifest, task, world, candidate and config", async () => {
    const first = await preview("dev-synthetic-evaluation", "1.0.0");
    const second = await preview("dev-synthetic-evaluation", "1.0.0");
    const spawned = spawnCli(
      ["plan", "preview", "dev-synthetic-evaluation", "--version", "1.0.0", "--format", "json"],
      { PRAXIS_DATABASE_URL: temporaryPostgresUrl() },
    );

    expect(first.exitCode).toBe(0);
    expect(first.json).toMatchObject({
      ok: true,
      command: "plan.preview",
      data: {
        formality: "informal",
        manifest: { manifest_id: "dev-synthetic-evaluation" },
        expansion: { repetitions: 2, random_seed: "dev-synthetic-seed-0001" },
      },
    });
    const plan = planOf(first);
    expect(plan.runs).toHaveLength(8);
    expect(new Set(plan.runs.map((run) => run.run_id)).size).toBe(8);
    expect(second.json).toEqual(first.json);
    expect(spawned.exitCode).toBe(0);
    expect(spawned.json).toEqual(first.json);

    const configHash = (
      (
        await runCli([
          "manifest",
          "show",
          "dev-synthetic-evaluation",
          "--version",
          "1.0.0",
          "--format",
          "json",
        ])
      ).json as { data: { document: { common_config: { content_hash: string } } } }
    ).data.document.common_config.content_hash;
    for (const run of plan.runs) {
      expect(run).toMatchObject({
        manifest_content_hash: plan.manifest.content_hash,
        common_config: { content_hash: configHash },
      });
    }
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

  test("interleaves every candidate of a task+world stratum into each wave across repetitions", async () => {
    const result = await preview("dev-synthetic-evaluation", "1.0.0");
    const plan = planOf(result);

    expect(plan.expansion).toMatchObject({
      repetitions: 2,
      random_seed: "dev-synthetic-seed-0001",
    });
    expect(plan.coverage).toMatchObject({
      total_runs: 8,
      tasks: 2,
      worlds: 2,
      candidates: 2,
      strata: 2,
      waves: 4,
      repetitions: 2,
    });
    expect(plan.coverage.by_candidate).toEqual([
      { candidate_id: "fake-candidate-alpha", runs: 4 },
      { candidate_id: "fake-candidate-beta", runs: 4 },
    ]);
    expect(plan.waves).toHaveLength(4);
    plan.waves.forEach((wave, index) => {
      expect(wave.wave).toBe(index + 1);
      expect([...wave.candidate_order].sort()).toEqual([
        "fake-candidate-alpha",
        "fake-candidate-beta",
      ]);
      const waveRuns = plan.runs.filter((run) => run.wave === wave.wave);
      expect(waveRuns.map((run) => run.candidate_id)).toEqual([...wave.candidate_order]);
      expect(new Set(waveRuns.map((run) => run.task_id)).size).toBe(1);
      expect(new Set(waveRuns.map((run) => run.world_id)).size).toBe(1);
      expect(new Set(waveRuns.map((run) => run.repetition)).size).toBe(1);
    });
    expect(plan.candidate_order).toEqual(plan.waves[0]!.candidate_order);

    const cells = new Map<string, number[]>();
    for (const run of plan.runs) {
      const key = `${run.task_id}|${run.world_id}|${run.candidate_id}`;
      cells.set(key, [...(cells.get(key) ?? []), run.repetition]);
    }
    expect(cells.size).toBe(4);
    for (const repetitions of cells.values()) {
      expect(repetitions.sort()).toEqual([1, 2]);
    }
  });

  test("scales plan size from a larger frozen manifest across multiple tasks, worlds, candidates and repetitions", async () => {
    await registerVersion("3.0.0", (copy) => {
      const taskList = tasks(copy);
      const worldList = list(copy, "worlds");
      const candidateList = list(copy, "candidates");
      const gammaWorld = { ...worldList[1]!, world_id: "dev-synthetic-world-gamma" };
      const gammaCandidate = {
        ...candidateList[1]!,
        candidate_id: "fake-candidate-gamma",
        model: { provider: "fake", model_id: "fake-model-gamma" },
      };
      worldList.push(gammaWorld);
      candidateList.push(gammaCandidate);
      copy.price_snapshot = {
        ...section(copy, "price_snapshot"),
        entries: [
          ...priceEntries(copy),
          {
            candidate_id: "fake-candidate-gamma",
            model_id: "fake-model-gamma",
            region: "synthetic",
            billing_unit: "per_million_tokens",
            input_price: 1,
            output_price: 2,
          },
        ],
      };
      taskList[0]!.world_ids = ["dev-synthetic-world-alpha", "dev-synthetic-world-beta"];
      taskList[1]!.world_ids = ["dev-synthetic-world-beta", "dev-synthetic-world-gamma"];
      copy.plan = { repetitions: 3, random_seed: "multi-stratum-seed-42" };
    });

    const first = await preview("dev-synthetic-evaluation", "3.0.0");
    const replay = await preview("dev-synthetic-evaluation", "3.0.0");
    const plan = planOf(first);

    expect(first.exitCode).toBe(0);
    expect(replay.json).toEqual(first.json);
    expect(plan.expansion).toMatchObject({
      repetitions: 3,
      random_seed: "multi-stratum-seed-42",
    });
    expect(plan.coverage).toMatchObject({
      total_runs: 36,
      tasks: 2,
      worlds: 3,
      candidates: 3,
      strata: 4,
      waves: 12,
      repetitions: 3,
    });
    expect(plan.coverage.by_task.map((entry) => entry.strata)).toEqual([2, 2]);
    expect(plan.coverage.by_world.map((entry) => entry.tasks).sort()).toEqual([1, 1, 2]);
    expect(plan.runs.map((run) => run.position)).toEqual(
      Array.from({ length: 36 }, (_, i) => i + 1),
    );
    expect(new Set(plan.runs.map((run) => run.run_id)).size).toBe(36);

    const allCandidates = ["fake-candidate-alpha", "fake-candidate-beta", "fake-candidate-gamma"];
    expect(plan.waves).toHaveLength(12);
    for (const wave of plan.waves) {
      expect([...wave.candidate_order].sort()).toEqual(allCandidates);
    }
    const canonicalWave = [...allCandidates].sort().join(",");
    const distinctWaveOrders = new Set(plan.waves.map((wave) => wave.candidate_order.join(",")));
    expect(distinctWaveOrders.size).toBeGreaterThan(1);
    expect(plan.waves.some((wave) => wave.candidate_order.join(",") !== canonicalWave)).toBe(true);

    const cellCounts = new Map<string, number>();
    for (const run of plan.runs) {
      const key = `${run.task_id}|${run.world_id}|${run.candidate_id}`;
      cellCounts.set(key, (cellCounts.get(key) ?? 0) + 1);
    }
    expect(cellCounts.size).toBe(12);
    for (const count of cellCounts.values()) {
      expect(count).toBe(3);
    }
  });

  test("changes candidate interleaving order when only the frozen random seed changes", async () => {
    await registerVersion("4.0.0", (copy) => {
      copy.plan = { repetitions: 2, random_seed: "seed-alpha-order" };
    });
    await registerVersion("4.1.0", (copy) => {
      copy.plan = { repetitions: 2, random_seed: "seed-beta-order" };
    });

    const alpha = planOf(await preview("dev-synthetic-evaluation", "4.0.0"));
    const beta = planOf(await preview("dev-synthetic-evaluation", "4.1.0"));

    const alphaOrder = alpha.runs.map(
      (run) => `${run.task_id}:${run.candidate_id}:${run.repetition}`,
    );
    const betaOrder = beta.runs.map(
      (run) => `${run.task_id}:${run.candidate_id}:${run.repetition}`,
    );
    expect(alpha.expansion.random_seed).toBe("seed-alpha-order");
    expect(beta.expansion.random_seed).toBe("seed-beta-order");
    expect(betaOrder).not.toEqual(alphaOrder);
    expect(alpha.plan_id).not.toBe(beta.plan_id);
    expect([...betaOrder].sort()).toEqual([...alphaOrder].sort());
  });
  test("refuses to preview a manifest that is not registered", async () => {
    const result = await runCli([
      "plan",
      "preview",
      "dev-synthetic-unregistered",
      "--version",
      "1.0.0",
      "--format",
      "json",
    ]);
    const wrongVersion = await runCli([
      "plan",
      "preview",
      "dev-synthetic-evaluation",
      "--version",
      "9.9.9",
      "--format",
      "json",
    ]);

    expect(result.exitCode).toBe(1);
    expect(result.json).toMatchObject({
      ok: false,
      command: "plan.preview",
      error: { code: "NOT_FOUND" },
    });
    expect(wrongVersion.exitCode).toBe(1);
    expect(wrongVersion.json).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });
  });

  test("cannot generate a plan from an invalid manifest that registration rejected", async () => {
    const invalidFile = writeTempManifest(
      frozen(
        mutate(loadDevFixture(), (copy) => {
          copy.manifest_id = "dev-synthetic-invalid-plan";
          tasks(copy)[0]!.world_ids = ["dev-synthetic-world-missing"];
        }),
      ),
    );
    const registered = await registerManifestFile(invalidFile, undefined);
    const previewed = await runCli([
      "plan",
      "preview",
      "dev-synthetic-invalid-plan",
      "--version",
      "1.0.0",
      "--format",
      "json",
    ]);

    expect(registered.ok).toBe(false);
    expect(previewed.exitCode).toBe(1);
    expect(previewed.json).toMatchObject({
      ok: false,
      command: "plan.preview",
      error: { code: "NOT_FOUND" },
    });
  });

  test("conforms to the published versioned run-plan JSON schema", async () => {
    const ajv = new Ajv2020({ strict: true });
    const validate = ajv.compile(runPlanSchema);
    const fixturePlan = await preview("dev-synthetic-evaluation", "1.0.0");

    expect(validate(planOf(fixturePlan))).toBe(true);
    expect(validate({ ...planOf(fixturePlan), schema_version: 2 })).toBe(false);
    expect(
      validate({
        ...planOf(fixturePlan),
        runs: [{ ...planOf(fixturePlan).runs[0]!, candidate_id: undefined }],
      }),
    ).toBe(false);
  });

  test("rejects missing manifest id or version with a usage error", async () => {
    const noId = await runCli(["plan", "preview", "--format", "json"]);
    const noVersion = await runCli([
      "plan",
      "preview",
      "dev-synthetic-evaluation",
      "--format",
      "json",
    ]);

    expect(noId.exitCode).toBe(2);
    expect(noId.json).toMatchObject({ ok: false, error: { code: "USAGE" } });
    expect(noVersion.exitCode).toBe(2);
    expect(noVersion.json).toMatchObject({ ok: false, error: { code: "USAGE" } });
  });

  test("prints a human-readable summary of coverage, distribution, candidate order and seed", async () => {
    const result = await runCli([
      "plan",
      "preview",
      "dev-synthetic-evaluation",
      "--version",
      "1.0.0",
    ]);

    expect(result.exitCode).toBe(0);
    expect(result.json).toBeUndefined();
    expect(result.stdout).toContain("plan preview dev-synthetic-evaluation 1.0.0 (informal)");
    expect(result.stdout).toContain(
      "runs 8 = 2 strata (2 tasks, 2 worlds) × 2 candidates × 2 repetitions",
    );
    expect(result.stdout).toContain("waves 4 · random seed dev-synthetic-seed-0001");
    expect(result.stdout).toContain("candidate order (first wave):");
    expect(result.stdout).toContain(
      "task dev-synthetic-task-001 (DEV-SYNTH-001): 4 runs across 1 strata",
    );
    expect(result.stdout).toContain("world dev-synthetic-world-beta: 4 runs across 1 tasks");
    expect(result.stdout).toContain(
      "interleaving dev-synthetic-task-001 @ dev-synthetic-world-alpha:",
    );
    expect(result.stdout).toContain("rep 1 [");
    expect(result.stdout).toContain("rep 2 [");
    expect(result.stderr).toBe("");
  });

  test("counts only worlds that tasks actually schedule in plan coverage", async () => {
    const document = frozen(
      mutate(loadDevFixture(), (copy) => {
        copy.manifest_version = "5.0.0";
        list(copy, "worlds").push({
          ...list(copy, "worlds")[1]!,
          world_id: "dev-synthetic-world-unscheduled",
        });
      }),
    );
    const registered = await registerManifestFile(writeTempManifest(document), undefined);
    expect(registered.ok).toBe(true);

    const result = await preview("dev-synthetic-evaluation", "5.0.0");
    const plan = planOf(result);

    expect(plan.coverage.worlds).toBe(2);
    expect(plan.coverage.by_world.map((world) => world.world_id)).toEqual([
      "dev-synthetic-world-alpha",
      "dev-synthetic-world-beta",
    ]);
  });
});

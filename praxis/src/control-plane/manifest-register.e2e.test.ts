import { afterEach, describe, expect, test } from "bun:test";
import {
  postgresBinariesAvailable,
  temporaryPostgres,
  temporaryPostgresUrl,
} from "../testing/temporary-postgres";
import {
  DEV_FIXTURE_PATH,
  frozen,
  loadDevFixture,
  mutate,
  removeTemporaryFiles,
  runCli,
  tasks,
  writeTempManifest,
} from "../testing/index";

const postgresAvailable = postgresBinariesAvailable();
if (!postgresAvailable) {
  console.warn(
    "SKIP: manifest registration E2E requires initdb and pg_ctl on PATH (PostgreSQL binaries); " +
      "valid registration, idempotent replay and version conflict are NOT exercised in this run.",
  );
}

describe.skipIf(!postgresAvailable)("control plane: manifest registration on PostgreSQL", () => {
  temporaryPostgres();

  afterEach(() => {
    removeTemporaryFiles();
  });

  const show = (manifestId: string, version: string) =>
    runCli(["manifest", "show", manifestId, "--version", version, "--format", "json"]);

  const register = (filePath: string) =>
    runCli(["manifest", "register", filePath, "--format", "json"]);

  const registerRewritten = async (edit: (copy: Record<string, unknown>) => void) =>
    register(writeTempManifest(frozen(mutate(loadDevFixture(), edit))));

  test("db migrate applies pending migrations once and is repeatable", async () => {
    const first = await runCli(["db", "migrate", "--format", "json"]);
    const second = await runCli(["db", "migrate", "--format", "json"]);

    expect(first.exitCode).toBe(0);
    expect(first.json).toMatchObject({
      ok: true,
      command: "db.migrate",
      data: {
        applied: [
          "0001_evaluation_manifests",
          "0002_task_runs",
          "0003_fake_tools_and_sandbox",
          "0004_run_evidence",
          "0005_cost_ledger",
          "0006_attempt_cost_fault",
        ],
      },
    });
    expect(first.stdout).toContain(
      "applied 0001_evaluation_manifests, 0002_task_runs, 0003_fake_tools_and_sandbox, 0004_run_evidence, 0005_cost_ledger, 0006_attempt_cost_fault",
    );
    expect(second.exitCode).toBe(0);
    expect(second.json).toMatchObject({ ok: true, data: { applied: [] } });
    expect(second.stdout).toContain("database schema is up to date");
  });

  test("register validates and persists a manifest; show returns the frozen document", async () => {
    const registered = await register(DEV_FIXTURE_PATH);
    const shown = await show("dev-synthetic-evaluation", "1.0.0");

    expect(registered.exitCode).toBe(0);
    expect(registered.json).toMatchObject({
      ok: true,
      command: "manifest.register",
      data: {
        status: "registered",
        manifest: {
          manifest_id: "dev-synthetic-evaluation",
          manifest_version: "1.0.0",
          content_hash: expect.stringMatching(/^sha256:[0-9a-f]{64}$/),
        },
        components: { tasks: 2, worlds: 2, candidates: 2, scorers: 1 },
      },
    });
    expect(shown.exitCode).toBe(0);
    expect(shown.json).toMatchObject({
      ok: true,
      command: "manifest.show",
      data: {
        manifest: {
          manifest_id: "dev-synthetic-evaluation",
          manifest_version: "1.0.0",
          content_hash: contentHashOf(registered.json),
          registered_at: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/),
        },
        document: {
          manifest_id: "dev-synthetic-evaluation",
          formality: "informal",
          disclosure_level: "public",
          plan: { repetitions: 2, random_seed: "dev-synthetic-seed-0001" },
        },
      },
    });
  });

  test("register replays the identical manifest idempotently", async () => {
    const before = await show("dev-synthetic-evaluation", "1.0.0");
    const replay = await register(DEV_FIXTURE_PATH);
    const after = await show("dev-synthetic-evaluation", "1.0.0");

    expect(replay.exitCode).toBe(0);
    expect(replay.json).toMatchObject({
      ok: true,
      data: {
        status: "already_registered",
        manifest: { content_hash: contentHashOf(before.json) },
      },
    });
    expect(after.json).toEqual(before.json);
  });

  test("register rejects different content under an already registered version", async () => {
    const before = await show("dev-synthetic-evaluation", "1.0.0");

    const conflict = await registerRewritten((copy) => {
      tasks(copy)[0]!.title = "A different task title";
    });
    const after = await show("dev-synthetic-evaluation", "1.0.0");

    expect(conflict.exitCode).toBe(1);
    expect(conflict.json).toMatchObject({
      ok: false,
      command: "manifest.register",
      error: {
        code: "VERSION_CONFLICT",
        message: expect.stringContaining("dev-synthetic-evaluation 1.0.0"),
        details: { manifest_id: "dev-synthetic-evaluation", manifest_version: "1.0.0" },
      },
    });
    const details = (
      conflict.json as {
        error: { details: { registered_content_hash: string; submitted_content_hash: string } };
      }
    ).error.details;
    expect(details.registered_content_hash).toBe(contentHashOf(before.json));
    expect(details.submitted_content_hash).not.toBe(details.registered_content_hash);
    expect(after.json).toEqual(before.json);
  });

  test("the same change is accepted as a new manifest version", async () => {
    const registered = await registerRewritten((copy) => {
      copy.manifest_version = "1.1.0";
      tasks(copy)[0]!.title = "A different task title";
    });
    const shown = await show("dev-synthetic-evaluation", "1.1.0");
    const previous = await show("dev-synthetic-evaluation", "1.0.0");

    expect(registered.exitCode).toBe(0);
    expect(registered.json).toMatchObject({
      ok: true,
      data: { status: "registered", manifest: { manifest_version: "1.1.0" } },
    });
    expect(shown.json).toMatchObject({
      data: {
        manifest: { manifest_version: "1.1.0", content_hash: contentHashOf(registered.json) },
        document: {
          task_set: {
            tasks: [
              { title: "A different task title" },
              { title: "Reconcile the monthly expense sheet against receipts" },
            ],
          },
        },
      },
    });
    expect(previous.json).toMatchObject({
      data: {
        manifest: { content_hash: expect.stringMatching(/^sha256:/) },
        document: {
          task_set: {
            tasks: [
              { title: "Draft the weekly client status note" },
              { title: "Reconcile the monthly expense sheet against receipts" },
            ],
          },
        },
      },
    });
  });

  test("an invalid manifest is rejected before anything is persisted", async () => {
    const result = await registerRewritten((copy) => {
      copy.manifest_id = "dev-synthetic-invalid";
      tasks(copy)[0]!.world_ids = ["dev-synthetic-world-missing"];
    });
    const shown = await show("dev-synthetic-invalid", "1.0.0");

    expect(result.exitCode).toBe(1);
    expect(result.json).toMatchObject({
      ok: false,
      command: "manifest.register",
      error: {
        code: "INVALID_MANIFEST",
        issues: [{ code: "INVALID_REFERENCE", path: "/task_set/tasks/0/world_ids/0" }],
      },
    });
    expect(shown.exitCode).toBe(1);
    expect(shown.json).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });
  });

  test("show of an unknown manifest version is NOT_FOUND", async () => {
    const result = await show("dev-synthetic-evaluation", "9.9.9");

    expect(result.exitCode).toBe(1);
    expect(result.json).toMatchObject({
      ok: false,
      command: "manifest.show",
      error: { code: "NOT_FOUND" },
    });
  });

  test("show without --version is a usage error", async () => {
    const result = await runCli([
      "manifest",
      "show",
      "dev-synthetic-evaluation",
      "--format",
      "json",
    ]);

    expect(result.exitCode).toBe(2);
    expect(result.json).toMatchObject({ ok: false, error: { code: "USAGE" } });
  });

  test("text output summarises a registration for operators", async () => {
    const result = await runCli([
      "manifest",
      "register",
      writeTempManifest(
        frozen(
          mutate(loadDevFixture(), (copy) => {
            copy.manifest_version = "1.2.0";
          }),
        ),
      ),
    ]);

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toContain("registered dev-synthetic-evaluation 1.2.0");
    expect(result.stdout).toContain("tasks 2 · worlds 2 · candidates 2 · scorers 1");
    expect(result.stdout).toContain("sha256:");
    expect(result.stderr).toBe("");
  });

  test("register against a database without migrations reports a storage error with a remedy", async () => {
    const result = await runCli([
      "manifest",
      "register",
      DEV_FIXTURE_PATH,
      "--format",
      "json",
      "--database-url",
      temporaryPostgresUrl().replace(/\/postgres$/, "/template1"),
    ]);

    expect(result.exitCode).toBe(1);
    expect(result.json).toMatchObject({
      ok: false,
      error: { code: "STORAGE_ERROR", message: expect.stringContaining("praxis db migrate") },
    });
  });
});

function contentHashOf(result: unknown): string {
  return (result as { data: { manifest: { content_hash: string } } }).data.manifest.content_hash;
}

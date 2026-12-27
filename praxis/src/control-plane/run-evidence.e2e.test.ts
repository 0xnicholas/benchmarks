import { afterEach, beforeAll, describe, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import Ajv2020 from "ajv/dist/2020.js";
import runEvidenceManifestSchema from "../../contracts/evidence/v1/run-evidence-manifest.schema.json";
import { LocalArtifactStore } from "../evidence-storage/artifact-store";
import {
  DEV_FIXTURE_PATH,
  frozen,
  loadDevFixture,
  mutate,
  removeTemporaryFiles,
  runCli,
  writeTempFile,
  writeTempManifest,
} from "../testing/index";
import { postgresBinariesAvailable, temporaryPostgres } from "../testing/temporary-postgres";
import { migrateDatabase } from "./db-commands";
import { registerManifestFile } from "./manifest-commands";
import { openPostgres } from "../platform/postgres/connection";
import { temporaryPostgresUrl } from "../testing/temporary-postgres";

const postgresAvailable = postgresBinariesAvailable();
if (!postgresAvailable) {
  console.warn("SKIP: run evidence E2E requires initdb and pg_ctl on PATH (PostgreSQL binaries).");
}

const DELIVERABLE_BODY = "# Weekly pilot summary (synthetic)\nInvoice 1042 remains open.\n";

interface PlannedRun {
  readonly run_id: string;
  readonly public_code: string;
  readonly candidate_id: string;
}

function detailOf(result: { json: unknown }): any {
  return (result.json as { data: any }).data;
}

describe.skipIf(!postgresAvailable)("control plane: sealed run evidence", () => {
  temporaryPostgres();

  const storeDirs: string[] = [];

  afterEach(() => {
    for (const dir of storeDirs.splice(0)) {
      rmSync(dir, { recursive: true, force: true });
    }
    removeTemporaryFiles();
  });

  const makeStoreDir = (): string => {
    const dir = mkdtempSync(path.join(tmpdir(), "praxis-evidence-e2e-"));
    storeDirs.push(dir);
    return dir;
  };

  beforeAll(async () => {
    await migrateDatabase(undefined);
    await registerManifestFile(DEV_FIXTURE_PATH, undefined);
  });

  const registerVersion = async (
    version: string,
    edit: (copy: Record<string, unknown>) => void = () => {},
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
    return (result.json as any).data.runs.find(predicate);
  };

  const startRichRun = async (version: string) => {
    const planned = await previewRun(version);
    const deliverableBody = DELIVERABLE_BODY;
    const script = {
      schema_version: 1,
      steps: [
        {
          type: "response",
          content: "Reading source materials and writing deliverable.",
          usage: { input_tokens: 55, output_tokens: 18 },
          tool_calls: [
            {
              id: "tc-ev-read",
              name: "read_file",
              arguments: { path: "documents/printing-pilot-log.docx" },
            },
            {
              id: "tc-ev-deliver",
              name: "submit_deliverable",
              arguments: {
                name: "pilot-summary.md",
                media_type: "text/markdown",
                content: deliverableBody,
              },
            },
          ],
        },
        {
          type: "response",
          content: "Delivered synthetic summary.",
          usage: { input_tokens: 70, output_tokens: 20 },
          final: true,
        },
      ],
    };
    const started = await runCli([
      "run",
      "start",
      "dev-synthetic-evaluation",
      "--version",
      version,
      "--run-id",
      planned.run_id,
      "--script",
      writeTempFile(JSON.stringify(script), `script-${planned.run_id}.json`),
      "--format",
      "json",
    ]);
    expect(started.exitCode).toBe(0);
    return { planned, started: detailOf(started), deliverableBody };
  };

  test("seals a terminal run into immutable SHA-256 artifacts and verifies complete evidence through the control plane", async () => {
    const version = "31.0.0";
    const storeDir = makeStoreDir();
    await registerVersion(version);
    const { planned, started, deliverableBody } = await startRichRun(version);

    const sealed = await runCli([
      "evidence",
      "seal",
      planned.run_id,
      "--artifact-store",
      storeDir,
      "--format",
      "json",
    ]);
    expect(sealed.exitCode).toBe(0);
    expect(sealed.json).toMatchObject({
      ok: true,
      command: "evidence.seal",
    });

    const sealData = detailOf(sealed);
    expect(sealData.status).toBe("sealed");
    expect(sealData.manifest_sha256).toMatch(/^sha256:[0-9a-f]{64}$/);

    const manifest = sealData.manifest;
    const ajv = new Ajv2020({ strict: true });
    const validateManifestSchema = ajv.compile(runEvidenceManifestSchema);
    expect(validateManifestSchema(manifest) ? [] : validateManifestSchema.errors).toEqual([]);

    expect(manifest).toMatchObject({
      schema_version: 1,
      run_id: planned.run_id,
      public_code: planned.public_code,
      blinded_candidate_id: started.run.blinded_candidate_id,
      formality: "informal",
      disclosure_level: "public",
      scoring: { status: "pending" },
      cost: {
        status: started.run.cost_status,
        price_snapshot: started.run.price_snapshot,
      },
    });
    expect(manifest.notice.length).toBeGreaterThan(0);
    expect(manifest.blinded_candidate_id).toMatch(/^blind_[0-9a-f]{24}$/);
    expect(manifest.public_code).not.toBe(started.run.task_id);

    expect(manifest.attempts).toHaveLength(1);
    const sealedAttempt = manifest.attempts[0];
    expect(sealedAttempt.attempt_id).toBe(started.attempts[0].attempt_id);
    expect(sealedAttempt.model_calls).toHaveLength(2);
    expect(sealedAttempt.tool_calls).toHaveLength(2);
    expect(sealedAttempt.resources.sha256).toMatch(/^sha256:[0-9a-f]{64}$/);
    for (const item of [...sealedAttempt.model_calls, ...sealedAttempt.tool_calls]) {
      expect(item.sha256).toMatch(/^sha256:[0-9a-f]{64}$/);
    }

    expect(manifest.events.count).toBeGreaterThan(0);
    expect(manifest.events.entries).toHaveLength(manifest.events.count);
    expect(manifest.trace.count).toBe(manifest.trace.entries.length);
    expect(manifest.deliverables.length).toBe(started.attempts[0].deliverables.length);
    for (const deliverable of manifest.deliverables) {
      expect(deliverable.formality).toBe("informal");
      expect(deliverable.notice.length).toBeGreaterThan(0);
      expect(deliverable.content.sha256).toMatch(/^sha256:[0-9a-f]{64}$/);
    }

    const cas = new LocalArtifactStore(storeDir);
    const deliverableRef = manifest.deliverables.find(
      (item: { name: string }) => item.name === "pilot-summary.md",
    );
    expect(deliverableRef).toBeDefined();
    const rawDeliverableBytes = readFileSync(cas.pathFor(deliverableRef.content.sha256));
    expect(rawDeliverableBytes.toString("utf8")).toBe(deliverableBody);
    expect(deliverableRef.content.sha256).toBe(
      `sha256:${createHash("sha256").update(DELIVERABLE_BODY, "utf8").digest("hex")}`,
    );

    const eventsBytes = readFileSync(cas.pathFor(manifest.events.sha256), "utf8");
    expect(eventsBytes.trim().split("\n")).toHaveLength(manifest.events.count);
    const traceBytes = readFileSync(cas.pathFor(manifest.trace.sha256), "utf8");
    expect(traceBytes.trim().split("\n")).toHaveLength(manifest.trace.count);

    const verified = await runCli([
      "evidence",
      "verify",
      planned.run_id,
      "--artifact-store",
      storeDir,
      "--format",
      "json",
    ]);
    expect(verified.exitCode).toBe(0);
    expect(verified.json).toMatchObject({
      ok: true,
      command: "evidence.verify",
      data: {
        status: "verified",
        run_id: planned.run_id,
        manifest_sha256: sealData.manifest_sha256,
      },
    });
    expect(verified.stdout).toContain("verified");

    const shown = await runCli(["run", "show", planned.run_id, "--format", "json"]);
    expect(shown.exitCode).toBe(0);
    expect(detailOf(shown).run.scoring_status).toBe("pending");
    expect(
      detailOf(shown).events.filter((e: { event_type: string }) => e.event_type === "run.sealed"),
    ).toHaveLength(1);
  }, 20_000);

  const sealRun = async (runId: string, storeDir: string) =>
    runCli(["evidence", "seal", runId, "--artifact-store", storeDir, "--format", "json"]);

  const verifyRun = async (runId: string, storeDir: string) =>
    runCli(["evidence", "verify", runId, "--artifact-store", storeDir, "--format", "json"]);

  const expectVerificationFailure = async (runId: string, storeDir: string) => {
    const verified = await verifyRun(runId, storeDir);
    expect(verified.exitCode).toBe(1);
    expect(verified.json).toMatchObject({
      ok: false,
      command: "evidence.verify",
      error: { code: "EVIDENCE_VERIFICATION_FAILED" },
    });
    const issues = (verified.json as any).error.details.issues as {
      code: string;
      target: string;
      deliverable_id?: string;
      sequence?: number;
    }[];
    expect(issues.length).toBeGreaterThan(0);
    return issues;
  };

  const withSql = async <T>(
    fn: (sql: ReturnType<typeof openPostgres>) => Promise<T>,
  ): Promise<T> => {
    const sql = openPostgres(temporaryPostgresUrl());
    try {
      return await fn(sql);
    } finally {
      await sql.end();
    }
  };

  test("repeated sealing is idempotent, never overwrites sealed artifacts, and DB seal rows are immutable", async () => {
    const version = "31.1.0";
    const storeDir = makeStoreDir();
    await registerVersion(version);
    const { planned } = await startRichRun(version);

    const first = await sealRun(planned.run_id, storeDir);
    expect(first.exitCode).toBe(0);
    const firstData = detailOf(first);
    expect(firstData.status).toBe("sealed");

    const second = await sealRun(planned.run_id, storeDir);
    expect(second.exitCode).toBe(0);
    const secondData = detailOf(second);
    expect(secondData.status).toBe("already_sealed");
    expect(secondData.manifest_sha256).toBe(firstData.manifest_sha256);
    expect(secondData.sealed_at).toBe(firstData.sealed_at);
    expect(secondData.manifest).toEqual(firstData.manifest);

    const shown = await runCli(["run", "show", planned.run_id, "--format", "json"]);
    expect(
      detailOf(shown).events.filter((e: { event_type: string }) => e.event_type === "run.sealed"),
    ).toHaveLength(1);

    await expect(
      withSql(
        (sql) =>
          sql`UPDATE run_evidence_seals SET manifest_sha256 = ${"sha256:" + "f".repeat(64)} WHERE run_id = ${planned.run_id}`,
      ),
    ).rejects.toThrow(/immutable/);
    await expect(
      withSql((sql) => sql`DELETE FROM run_evidence_seals WHERE run_id = ${planned.run_id}`),
    ).rejects.toThrow(/immutable/);

    const cas = new LocalArtifactStore(storeDir);
    const deliverableSha = firstData.manifest.deliverables[0].content.sha256;
    const deliverablePath = cas.pathFor(deliverableSha);
    writeFileSync(deliverablePath, "operator tampered after seal");
    const mtimeAfterTamper = statSync(deliverablePath).mtimeMs;

    const third = await sealRun(planned.run_id, storeDir);
    expect(third.exitCode).toBe(0);
    expect(detailOf(third).status).toBe("already_sealed");
    expect(readFileSync(deliverablePath, "utf8")).toBe("operator tampered after seal");
    expect(statSync(deliverablePath).mtimeMs).toBe(mtimeAfterTamper);

    const issues = await expectVerificationFailure(planned.run_id, storeDir);
    expect(issues.some((issue) => issue.code === "ARTIFACT_HASH_MISMATCH")).toBe(true);
  }, 20_000);

  test("rejects sealing non-terminal runs and verifying unsealed or unknown runs", async () => {
    const version = "31.2.0";
    const storeDir = makeStoreDir();
    await registerVersion(version);
    const { planned } = await startRichRun(version);

    const unsealedVerify = await verifyRun(planned.run_id, storeDir);
    expect(unsealedVerify.exitCode).toBe(1);
    expect(unsealedVerify.json).toMatchObject({
      ok: false,
      command: "evidence.verify",
      error: { code: "EVIDENCE_NOT_SEALED" },
    });

    await withSql(
      (sql) =>
        sql`UPDATE task_runs SET execution_status = 'running', finished_at = NULL WHERE run_id = ${planned.run_id}`,
    );
    const prematureSeal = await sealRun(planned.run_id, storeDir);
    expect(prematureSeal.exitCode).toBe(1);
    expect(prematureSeal.json).toMatchObject({
      ok: false,
      command: "evidence.seal",
      error: { code: "RUN_NOT_TERMINAL" },
    });
    await withSql(
      (sql) =>
        sql`UPDATE task_runs SET execution_status = 'succeeded', finished_at = now() WHERE run_id = ${planned.run_id}`,
    );
    expect((await sealRun(planned.run_id, storeDir)).exitCode).toBe(0);

    const unknownSeal = await sealRun("run_00000000000000000000000000000000", storeDir);
    expect(unknownSeal.exitCode).toBe(1);
    expect(unknownSeal.json).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });
  }, 20_000);

  test("verification fails on deliverable or tool-artifact tampering, deletion, or content swap", async () => {
    const version = "31.3.0";
    const storeDir = makeStoreDir();
    await registerVersion(version);
    const { planned } = await startRichRun(version);
    const sealed = await sealRun(planned.run_id, storeDir);
    expect(sealed.exitCode).toBe(0);
    const manifest = detailOf(sealed).manifest;
    const cas = new LocalArtifactStore(storeDir);

    const deliverableSha: string = manifest.deliverables[0].content.sha256;
    writeFileSync(cas.pathFor(deliverableSha), "tampered deliverable payload");
    let issues = await expectVerificationFailure(planned.run_id, storeDir);
    expect(
      issues.some(
        (issue) => issue.code === "ARTIFACT_HASH_MISMATCH" && issue.target === "deliverable",
      ),
    ).toBe(true);
    writeFileSync(cas.pathFor(deliverableSha), DELIVERABLE_BODY, "utf8");
    expect((await verifyRun(planned.run_id, storeDir)).exitCode).toBe(0);

    rmSync(cas.pathFor(deliverableSha));
    issues = await expectVerificationFailure(planned.run_id, storeDir);
    expect(
      issues.some((issue) => issue.code === "ARTIFACT_MISSING" && issue.target === "deliverable"),
    ).toBe(true);

    const freshVersion = "31.3.1";
    const freshDir = makeStoreDir();
    await registerVersion(freshVersion);
    const secondRun = await startRichRun(freshVersion);
    const secondSeal = await sealRun(secondRun.planned.run_id, freshDir);
    const secondManifest = detailOf(secondSeal).manifest;
    const secondCas = new LocalArtifactStore(freshDir);

    const traceLineWithArtifacts = readFileSync(
      secondCas.pathFor(secondManifest.trace.sha256),
      "utf8",
    )
      .trim()
      .split("\n")
      .map((line: string) => JSON.parse(line))
      .find(
        (entry: any) => entry.record_type === "tool_call" && entry.tool_call.artifacts.length > 0,
      );
    expect(traceLineWithArtifacts).toBeDefined();
    const toolArtifactSha: string = traceLineWithArtifacts.tool_call.artifacts[0].sha256;

    writeFileSync(secondCas.pathFor(toolArtifactSha), "swapped wrong artifact content");
    await withSql(
      (sql) =>
        sql`UPDATE task_runs SET public_code = 'DEV-SYNTH-002' WHERE run_id = ${secondRun.planned.run_id}`,
    );
    const withWrongCode = await expectVerificationFailure(secondRun.planned.run_id, freshDir);
    expect(withWrongCode.some((issue) => issue.code === "RUN_IDENTITY_MISMATCH")).toBe(true);
    await withSql(
      (sql) =>
        sql`UPDATE task_runs SET public_code = ${secondRun.planned.public_code} WHERE run_id = ${secondRun.planned.run_id}`,
    );
    issues = await expectVerificationFailure(secondRun.planned.run_id, freshDir);
    expect(
      issues.some(
        (issue) =>
          issue.code === "ARTIFACT_HASH_MISMATCH" && issue.target.startsWith("tool_artifact"),
      ),
    ).toBe(true);

    rmSync(secondCas.pathFor(toolArtifactSha));
    issues = await expectVerificationFailure(secondRun.planned.run_id, freshDir);
    expect(
      issues.some(
        (issue) => issue.code === "ARTIFACT_MISSING" && issue.target.startsWith("tool_artifact"),
      ),
    ).toBe(true);
  }, 30_000);

  test("verification fails on trace tampering, manifest tampering, and wrong disclosure level", async () => {
    const version = "31.4.0";
    const storeDir = makeStoreDir();
    await registerVersion(version);
    const { planned } = await startRichRun(version);
    const sealed = await sealRun(planned.run_id, storeDir);
    const sealData = detailOf(sealed);
    const manifest = sealData.manifest;
    const cas = new LocalArtifactStore(storeDir);

    const tracePath = cas.pathFor(manifest.trace.sha256);
    writeFileSync(tracePath, `${readFileSync(tracePath, "utf8")}{"record_type":"extra"}\n`);
    let issues = await expectVerificationFailure(planned.run_id, storeDir);
    expect(
      issues.some((issue) => issue.code === "ARTIFACT_HASH_MISMATCH" && issue.target === "trace"),
    ).toBe(true);

    const cleanTraceLines = JSON.stringify([]);
    writeFileSync(tracePath, cleanTraceLines);

    writeFileSync(
      cas.pathFor(sealData.manifest_sha256),
      `${JSON.stringify({ ...manifest, public_code: "FORGED-CODE" })}\n`,
    );
    issues = await expectVerificationFailure(planned.run_id, storeDir);
    expect(
      issues.some(
        (issue) => issue.code === "ARTIFACT_HASH_MISMATCH" && issue.target === "manifest",
      ),
    ).toBe(true);
    writeFileSync(
      cas.pathFor(sealData.manifest_sha256),
      Buffer.from(JSON.stringify(manifest, Object.keys(manifest).sort()), "utf8"),
    );

    const freshVersion = "31.4.1";
    const freshDir = makeStoreDir();
    await registerVersion(freshVersion);
    const secondRun = await startRichRun(freshVersion);
    await sealRun(secondRun.planned.run_id, freshDir);
    await withSql(
      (sql) =>
        sql`UPDATE evaluation_manifests SET disclosure_level = 'internal' WHERE manifest_id = 'dev-synthetic-evaluation' AND manifest_version = ${freshVersion}`,
    );
    issues = await expectVerificationFailure(secondRun.planned.run_id, freshDir);
    expect(issues.some((issue) => issue.code === "DISCLOSURE_LEVEL_MISMATCH")).toBe(true);
  }, 30_000);

  test("verification fails on missing database events, injected events, and deleted or truncated event artifacts", async () => {
    const version = "31.5.0";
    const storeDir = makeStoreDir();
    await registerVersion(version);
    const { planned } = await startRichRun(version);
    await sealRun(planned.run_id, storeDir);

    await withSql(async (sql) => {
      await sql.unsafe("SET session_replication_role = 'replica'");
      await sql`DELETE FROM run_events WHERE run_id = ${planned.run_id} AND sequence = 4`;
      await sql.unsafe("SET session_replication_role = 'origin'");
    });
    let issues = await expectVerificationFailure(planned.run_id, storeDir);
    expect(issues.some((issue) => issue.code === "EVENT_MISSING" && issue.sequence === 4)).toBe(
      true,
    );

    await withSql(async (sql) => {
      const events =
        await sql`SELECT * FROM run_events WHERE run_id = ${planned.run_id} ORDER BY sequence`;
      const missingSeq = 4;
      const prev = events.find((row: any) => row.sequence === missingSeq - 1) as any;
      const next = events.find((row: any) => row.sequence === missingSeq + 1) as any;
      await sql`INSERT INTO run_events (run_id, sequence, attempt_id, event_type, occurred_at, data) VALUES (${planned.run_id}, ${missingSeq}, ${next.attempt_id}, ${next.event_type}, ${prev.occurred_at}, ${sql.json(next.data)})`;
    });
    const stillMismatch = await expectVerificationFailure(planned.run_id, storeDir);
    expect(
      stillMismatch.some(
        (issue) => issue.code === "EVENT_MISMATCH" || issue.code === "EVENT_MISSING",
      ),
    ).toBe(true);

    const freshVersion = "31.5.1";
    const freshDir = makeStoreDir();
    await registerVersion(freshVersion);
    const secondRun = await startRichRun(freshVersion);
    const secondSeal = await sealRun(secondRun.planned.run_id, freshDir);
    const secondManifest = detailOf(secondSeal).manifest;
    const secondCas = new LocalArtifactStore(freshDir);

    const eventsPath = secondCas.pathFor(secondManifest.events.sha256);
    const lines = readFileSync(eventsPath, "utf8").trim().split("\n");
    writeFileSync(eventsPath, `${lines.slice(0, -1).join("\n")}\n`);
    issues = await expectVerificationFailure(secondRun.planned.run_id, freshDir);
    expect(
      issues.some((issue) => issue.code === "ARTIFACT_HASH_MISMATCH" && issue.target === "events"),
    ).toBe(true);

    rmSync(eventsPath);
    issues = await expectVerificationFailure(secondRun.planned.run_id, freshDir);
    expect(
      issues.some((issue) => issue.code === "ARTIFACT_MISSING" && issue.target === "events"),
    ).toBe(true);
  }, 30_000);

  test("verification fails on forged post-seal DB deliverables, call sets, attempt states, and seal row pointer drift", async () => {
    const version = "31.6.0";
    const storeDir = makeStoreDir();
    await registerVersion(version);

    const runA = await startRichRun(version);
    await sealRun(runA.planned.run_id, storeDir);
    await withSql(async (sql) => {
      const attempt =
        await sql`SELECT attempt_id FROM attempts WHERE run_id = ${runA.planned.run_id}`;
      const attemptId = (attempt[0] as any).attempt_id as string;
      await sql`
        INSERT INTO attempt_deliverables (
          deliverable_id, run_id, attempt_id, model_call_id, deliverable_index, name, media_type,
          content, content_sha256, formality, notice, created_at
        ) VALUES (
          'del_ffffffffffffffffffffffffffffffff', ${runA.planned.run_id}, ${attemptId}, ${null}, 99,
          'forged.md', 'text/markdown', 'forged direct DB write', ${"sha256:" + "1".repeat(64)},
          'informal', 'forged', now()
        )`;
    });
    let issues = await expectVerificationFailure(runA.planned.run_id, storeDir);
    expect(issues.some((issue) => issue.code === "DELIVERABLE_SET_MISMATCH")).toBe(true);

    const runB = await startRichRun(version);
    await sealRun(runB.planned.run_id, storeDir);
    await withSql(
      (sql) =>
        sql`UPDATE attempts SET stop_reason = 'forged_stop' WHERE run_id = ${runB.planned.run_id}`,
    );
    issues = await expectVerificationFailure(runB.planned.run_id, storeDir);
    expect(issues.some((issue) => issue.code === "ATTEMPT_STATE_MISMATCH")).toBe(true);

    const runC = await startRichRun(version);
    await sealRun(runC.planned.run_id, storeDir);
    await withSql(async (sql) => {
      await sql.unsafe("SET session_replication_role = 'replica'");
      await sql`UPDATE run_evidence_seals SET events_sha256 = ${"sha256:" + "2".repeat(64)} WHERE run_id = ${runC.planned.run_id}`;
      await sql.unsafe("SET session_replication_role = 'origin'");
    });
    issues = await expectVerificationFailure(runC.planned.run_id, storeDir);
    expect(issues.some((issue) => issue.code === "SEAL_POINTER_MISMATCH")).toBe(true);
  }, 30_000);
});

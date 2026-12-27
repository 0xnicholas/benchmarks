import { afterEach, beforeAll, describe, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import Ajv2020 from "ajv/dist/2020.js";
import runDetailSchema from "../../contracts/run/v1/run-detail.schema.json";
import { migrateDatabase } from "./db-commands";
import { registerManifestFile } from "./manifest-commands";
import {
  DEV_FIXTURE_PATH,
  frozen,
  loadDevFixture,
  mutate,
  removeTemporaryFiles,
  runCli,
  section,
  writeTempFile,
  writeTempManifest,
} from "../testing/index";
import { postgresBinariesAvailable, temporaryPostgres } from "../testing/temporary-postgres";

const postgresAvailable = postgresBinariesAvailable();
if (!postgresAvailable) {
  console.warn(
    "SKIP: tool execution E2E requires initdb and pg_ctl on PATH (PostgreSQL binaries).",
  );
}

function sha256(text: string): string {
  return `sha256:${createHash("sha256").update(text, "utf8").digest("hex")}`;
}

interface PlannedRun {
  readonly run_id: string;
  readonly task_id: string;
  readonly world_id: string;
  readonly candidate_id: string;
}

interface ToolCallEntry {
  readonly tool_call_id: string;
  readonly run_id: string;
  readonly attempt_id: string;
  readonly model_call_id: string | null;
  readonly sequence: number;
  readonly name: string;
  readonly version: string;
  readonly status: string;
  readonly input: Record<string, unknown>;
  readonly output: unknown;
  readonly artifacts: readonly Record<string, unknown>[];
  readonly error: { code: string; message: string } | null;
  readonly duration_ms: number;
}

interface MessageEntry {
  readonly role: string;
  readonly content: string;
  readonly tool_call_id?: string;
  readonly tool_calls?: readonly { id: string }[];
}

interface AttemptEntry {
  readonly attempt_id: string;
  readonly model_calls: readonly {
    readonly model_call_id: string;
    readonly request_messages: readonly MessageEntry[];
  }[];
  readonly deliverables: readonly Record<string, unknown>[];
  readonly tool_calls: readonly ToolCallEntry[];
  readonly sandbox: {
    readonly world_id: string;
    readonly snapshot_hash: string;
    readonly business_state: {
      readonly outbox: readonly { body: string }[];
      readonly records: Record<string, unknown>;
      readonly files: Record<string, string>;
      readonly [key: string]: unknown;
    };
    readonly resources: Record<string, number>;
  };
}

interface RunDetail {
  readonly run: Record<string, unknown>;
  readonly attempts: readonly AttemptEntry[];
  readonly events: readonly {
    readonly sequence: number;
    readonly run_id: string;
    readonly attempt_id: string | null;
    readonly event_type: string;
  }[];
}

function detailOf(result: { json: unknown }): RunDetail {
  return (result.json as { data: RunDetail }).data;
}

describe.skipIf(!postgresAvailable)(
  "control plane: fake tools and isolated world deliverables",
  () => {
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

    const previewRun = async (
      version: string,
      predicate: (run: PlannedRun) => boolean = (run) =>
        run.candidate_id === "fake-candidate-alpha",
    ) => {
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
      const plan = (result.json as any).data;
      return plan.runs.find(predicate)!;
    };

    const startRun = (runId: string, script: unknown, version: string) =>
      runCli([
        "run",
        "start",
        "dev-synthetic-evaluation",
        "--version",
        version,
        "--run-id",
        runId,
        "--script",
        writeTempFile(JSON.stringify(script), `script-${runId}.json`),
        "--format",
        "json",
      ]);

    const expectValidDetailSchema = (stdout: string) => {
      const ajv = new Ajv2020({ strict: true });
      const validate = ajv.compile(runDetailSchema);
      const parsed: unknown = JSON.parse(stdout);
      expect(validate((parsed as { data: unknown }).data) ? [] : validate.errors).toEqual([]);
    };

    test("executes allowlisted versioned tools and feeds ordered results back to the same conversation, then collects deliverables, business state and resources", async () => {
      const version = "21.0.0";
      await registerVersion(version, () => {});
      const planned = await previewRun(version);
      const deliverableBody =
        "# Friday status (synthetic)\nPilot delayed two days; invoice 1042 unpaid.\n";
      const script = {
        schema_version: 1,
        steps: [
          {
            type: "response",
            content: "Checking world materials before drafting.",
            usage: { input_tokens: 60, output_tokens: 20 },
            tool_calls: [
              {
                id: "tc-read-log",
                name: "read_file",
                arguments: { path: "documents/printing-pilot-log.docx" },
              },
              {
                id: "tc-read-inv",
                name: "read_file",
                arguments: { path: "documents/invoice-1042.pdf" },
              },
            ],
          },
          {
            type: "response",
            content: "Recording follow-up and writing status note.",
            usage: { input_tokens: 80, output_tokens: 30 },
            tool_calls: [
              {
                id: "tc-send",
                name: "send_message",
                arguments: {
                  to: "client-lead@example.invalid",
                  subject: "Status note follow-up",
                  body: "Draft status note prepared.",
                },
              },
              {
                id: "tc-deliver",
                name: "submit_deliverable",
                arguments: {
                  name: "friday-status.md",
                  media_type: "text/markdown",
                  content: deliverableBody,
                },
              },
            ],
          },
          {
            type: "response",
            content: "Delivered Friday status note from the sandbox world.",
            usage: { input_tokens: 50, output_tokens: 25 },
            final: true,
          },
        ],
      };

      const started = await startRun(planned.run_id, script, version);
      const shown = await runCli(["run", "show", planned.run_id, "--format", "json"]);
      expect(started.exitCode).toBe(0);
      expect(shown.exitCode).toBe(0);
      expect(detailOf(shown)).toEqual(detailOf(started));
      expectValidDetailSchema(shown.stdout);

      const detail = detailOf(shown);
      expect(detail.run).toMatchObject({
        run_id: planned.run_id,
        world_id: planned.world_id,
        execution_status: "succeeded",
        validity_status: "valid",
        scoring_status: "pending",
        cost_status: "pending_aggregation",
        stop_reason: "model_stopped",
      });

      const attempt = detail.attempts[0]!;
      expect(attempt.model_calls).toHaveLength(3);
      expect(attempt.tool_calls).toHaveLength(4);
      expect(attempt.tool_calls.map((call: ToolCallEntry) => call.sequence)).toEqual([1, 2, 3, 4]);
      expect(attempt.tool_calls.map((call: ToolCallEntry) => call.name)).toEqual([
        "read_file",
        "read_file",
        "send_message",
        "submit_deliverable",
      ]);
      expect(attempt.tool_calls.map((call: ToolCallEntry) => call.model_call_id)).toEqual([
        attempt.model_calls[0]!.model_call_id,
        attempt.model_calls[0]!.model_call_id,
        attempt.model_calls[1]!.model_call_id,
        attempt.model_calls[1]!.model_call_id,
      ]);
      for (const call of attempt.tool_calls) {
        expect(call).toMatchObject({
          run_id: planned.run_id,
          attempt_id: attempt.attempt_id,
          version: "1.0.0",
          status: "succeeded",
          error: null,
        });
        expect(call.duration_ms).toBeGreaterThanOrEqual(0);
      }
      expect(attempt.tool_calls[0]!.input).toEqual({ path: "documents/printing-pilot-log.docx" });
      expect(attempt.tool_calls[0]!.output).toEqual({
        path: "documents/printing-pilot-log.docx",
        content: "Pilot delayed two days by a paper feed fault; resumed Tuesday.",
      });
      expect(attempt.tool_calls[3]!.artifacts).toEqual([
        expect.objectContaining({
          content: deliverableBody,
          content_sha256: sha256(deliverableBody),
        }),
      ]);

      const turnTwoMessages = attempt.model_calls[1]!.request_messages;
      expect(turnTwoMessages.map((m: MessageEntry) => m.role)).toEqual([
        "user",
        "assistant",
        "tool",
        "tool",
      ]);
      expect(turnTwoMessages[1]!.tool_calls!.map((c: { id: string }) => c.id)).toEqual([
        "tc-read-log",
        "tc-read-inv",
      ]);
      expect(turnTwoMessages[2]!).toMatchObject({ role: "tool", tool_call_id: "tc-read-log" });
      expect(turnTwoMessages[3]!).toMatchObject({ role: "tool", tool_call_id: "tc-read-inv" });
      expect(turnTwoMessages[2]!.content).toContain("Pilot delayed two days");

      const turnThreeMessages = attempt.model_calls[2]!.request_messages;
      const toolIdsInOrder = turnThreeMessages
        .filter((m: MessageEntry) => m.role === "tool")
        .map((m: MessageEntry) => m.tool_call_id);
      expect(toolIdsInOrder).toEqual(["tc-read-log", "tc-read-inv", "tc-send", "tc-deliver"]);

      expect(attempt.deliverables).toHaveLength(1);
      expect(attempt.deliverables[0]).toMatchObject({
        run_id: planned.run_id,
        attempt_id: attempt.attempt_id,
        model_call_id: null,
        deliverable_index: 0,
        name: "friday-status.md",
        media_type: "text/markdown",
        content: deliverableBody,
        content_sha256: sha256(deliverableBody),
        source: "sandbox",
        source_path: "deliverables/friday-status.md",
        formality: "informal",
      });

      expect(attempt.sandbox).toMatchObject({
        world_id: planned.world_id,
        business_state: {
          outbox: [expect.objectContaining({ body: "Draft status note prepared." })],
        },
        resources: { messages_sent: 1, files_created: 1, tool_invocations: 4 },
      });
      expect(attempt.sandbox.snapshot_hash).toMatch(/^sha256:[0-9a-f]{64}$/);

      const eventTypes = detail.events.map(
        (event: RunDetail["events"][number]) => event.event_type,
      );
      for (const expected of [
        "sandbox.created",
        "tool.call.succeeded",
        "sandbox.collected",
        "run.finished",
      ]) {
        expect(eventTypes).toContain(expected);
      }
      expect(detail.events.map((event: RunDetail["events"][number]) => event.sequence)).toEqual(
        detail.events.map((_: unknown, index: number) => index + 1),
      );
      const toolEvents = detail.events.filter((event: RunDetail["events"][number]) =>
        event.event_type.startsWith("tool.call."),
      );
      expect(toolEvents).toHaveLength(4);
      expect(
        toolEvents.every(
          (event: RunDetail["events"][number]) => event.attempt_id === attempt.attempt_id,
        ),
      ).toBe(true);
      const sandboxCreatedIndex = eventTypes.indexOf("sandbox.created");
      const firstToolIndex = eventTypes.indexOf("tool.call.succeeded");
      const collectedIndex = eventTypes.indexOf("sandbox.collected");
      const finishedIndex = eventTypes.indexOf("run.finished");
      expect(sandboxCreatedIndex).toBeLessThan(firstToolIndex);
      expect(firstToolIndex).toBeLessThan(collectedIndex);
      expect(collectedIndex).toBeLessThan(finishedIndex);
    }, 20_000);

    test("refuses tools and versions outside the manifest allowlist without executing them", async () => {
      const version = "22.0.0";
      await registerVersion(version, (copy) => {
        section(copy, "common_config").tools = [
          { name: "list_files", version: "1.0.0" },
          { name: "read_file", version: "1.0.0" },
        ];
      });
      const planned = await previewRun(version);
      const script = {
        schema_version: 1,
        steps: [
          {
            type: "response",
            content: "Attempting operations both inside and outside the allowlist.",
            usage: { input_tokens: 70, output_tokens: 30 },
            tool_calls: [
              {
                id: "tc-forbidden-write",
                name: "write_file",
                arguments: { path: "deliverables/forbidden.md", content: "forbidden body" },
              },
              {
                id: "tc-forbidden-send",
                name: "send_message",
                arguments: {
                  to: "a@example.invalid",
                  subject: "Blocked",
                  body: "Should never appear",
                },
              },
              {
                id: "tc-wrong-version",
                name: "read_file",
                version: "9.9.9",
                arguments: { path: "documents/printing-pilot-log.docx" },
              },
              {
                id: "tc-unknown-tool",
                name: "run_shell_command",
                arguments: { command: "ls" },
              },
              {
                id: "tc-allowed-list",
                name: "list_files",
                arguments: {},
              },
            ],
          },
          {
            type: "response",
            content: "Stopped after allowlist feedback.",
            usage: { input_tokens: 40, output_tokens: 10 },
            final: true,
          },
        ],
      };

      const started = await startRun(planned.run_id, script, version);
      expect(started.exitCode).toBe(0);
      expectValidDetailSchema(started.stdout);
      const detail = detailOf(started);
      expect(detail.run).toMatchObject({
        execution_status: "succeeded",
        validity_status: "valid",
        scoring_status: "pending",
        cost_status: "pending_aggregation",
      });

      const attempt = detail.attempts[0]!;
      expect(attempt.tool_calls).toHaveLength(5);
      expect(attempt.tool_calls.map((call: ToolCallEntry) => call.sequence)).toEqual([
        1, 2, 3, 4, 5,
      ]);
      expect(attempt.tool_calls.map((call: ToolCallEntry) => call.status)).toEqual([
        "denied",
        "denied",
        "denied",
        "denied",
        "succeeded",
      ]);
      for (const denied of attempt.tool_calls.slice(0, 4)) {
        expect(denied).toMatchObject({
          status: "denied",
          output: null,
          artifacts: [],
          error: { code: "TOOL_NOT_ALLOWED" },
        });
      }
      expect(attempt.tool_calls[2]!.version).toBe("9.9.9");
      expect((attempt.tool_calls[4]!.output as { files: string[] }).files).toContain(
        "documents/printing-pilot-log.docx",
      );

      const turnTwo = attempt.model_calls[1]!.request_messages;
      const toolMessages = turnTwo.filter((m: MessageEntry) => m.role === "tool");
      expect(toolMessages.map((m: MessageEntry) => m.tool_call_id)).toEqual([
        "tc-forbidden-write",
        "tc-forbidden-send",
        "tc-wrong-version",
        "tc-unknown-tool",
        "tc-allowed-list",
      ]);
      expect(toolMessages[0]!.content).toContain("TOOL_NOT_ALLOWED");

      expect(attempt.deliverables).toHaveLength(0);
      expect(attempt.sandbox.resources).toMatchObject({ tool_invocations: 1, messages_sent: 0 });
      expect(attempt.sandbox.business_state.outbox).toEqual([]);
      expect(Object.keys(attempt.sandbox.business_state.files).sort()).toEqual([
        "documents/invoice-1042.pdf",
        "documents/printing-pilot-log.docx",
      ]);

      const deniedEvents = detail.events.filter(
        (event: RunDetail["events"][number]) => event.event_type === "tool.call.denied",
      );
      expect(deniedEvents).toHaveLength(4);
      expect(
        deniedEvents.every(
          (event: RunDetail["events"][number]) => event.attempt_id === attempt.attempt_id,
        ),
      ).toBe(true);
    }, 20_000);

    test("tool faults and bad inputs form queryable failed results and full trace without touching scoring or cost status", async () => {
      const version = "23.0.0";
      await registerVersion(version, () => {});
      const planned = await previewRun(version);
      const script = {
        schema_version: 1,
        steps: [
          {
            type: "response",
            content: "Calling tools that hit domain, schema and simulated service failures.",
            usage: { input_tokens: 65, output_tokens: 22 },
            tool_calls: [
              {
                id: "tc-missing-file",
                name: "read_file",
                arguments: { path: "documents/nonexistent-ledger.pdf" },
              },
              {
                id: "tc-bad-args",
                name: "write_file",
                arguments: { path: 123, content: "bad path type" },
              },
              {
                id: "tc-service-fault",
                name: "update_record",
                arguments: { collection: "invoices", id: "1042", fields: { paid: true } },
                fault: { code: "FAKE_TOOL_OUTAGE", message: "simulated fake tool service outage" },
              },
            ],
          },
          {
            type: "response",
            content: "Observed tool errors and closed the attempt with a final note.",
            usage: { input_tokens: 90, output_tokens: 30 },
            final: true,
          },
        ],
      };

      const started = await startRun(planned.run_id, script, version);
      expect(started.exitCode).toBe(0);
      expectValidDetailSchema(started.stdout);
      const detail = detailOf(started);
      expect(detail.run).toMatchObject({
        execution_status: "succeeded",
        validity_status: "valid",
        scoring_status: "pending",
        cost_status: "pending_aggregation",
        stop_reason: "model_stopped",
        failure: null,
      });

      const attempt = detail.attempts[0]!;
      expect(attempt.tool_calls).toHaveLength(3);
      expect(attempt.tool_calls.map((call: ToolCallEntry) => call.sequence)).toEqual([1, 2, 3]);
      expect(attempt.tool_calls.map((call: ToolCallEntry) => call.status)).toEqual([
        "failed",
        "failed",
        "failed",
      ]);
      expect(attempt.tool_calls.map((call: ToolCallEntry) => call.error?.code)).toEqual([
        "FILE_NOT_FOUND",
        "INVALID_ARGUMENTS",
        "FAKE_TOOL_OUTAGE",
      ]);
      expect(attempt.tool_calls[2]!.error?.message).toBe("simulated fake tool service outage");
      for (const failed of attempt.tool_calls) {
        expect(failed).toMatchObject({
          run_id: planned.run_id,
          attempt_id: attempt.attempt_id,
          output: null,
        });
        expect(failed.duration_ms).toBeGreaterThanOrEqual(0);
      }

      const turnTwoTools = attempt.model_calls[1]!.request_messages.filter(
        (m: MessageEntry) => m.role === "tool",
      );
      expect(turnTwoTools.map((m: MessageEntry) => m.tool_call_id)).toEqual([
        "tc-missing-file",
        "tc-bad-args",
        "tc-service-fault",
      ]);
      expect(turnTwoTools[0]!.content).toContain("FILE_NOT_FOUND");
      expect(turnTwoTools[2]!.content).toContain("FAKE_TOOL_OUTAGE");

      expect(attempt.sandbox.business_state.records).toEqual({});
      expect(attempt.sandbox.resources.records_updated).toBe(0);
      expect(
        detail.events.filter(
          (event: RunDetail["events"][number]) => event.event_type === "tool.call.failed",
        ),
      ).toHaveLength(3);
      expect(
        detail.events.some(
          (event: RunDetail["events"][number]) => event.event_type === "model.call.transport_error",
        ),
      ).toBe(false);
    }, 20_000);

    test("independent world copies for two runs of the same task do not share files or app side effects and collect only their own deliverables", async () => {
      const version = "24.0.0";
      await registerVersion(version, () => {});
      const first = await previewRun(version, (run) => run.candidate_id === "fake-candidate-alpha");
      const second = await previewRun(
        version,
        (run) =>
          run.candidate_id === first.candidate_id &&
          run.task_id === first.task_id &&
          run.world_id === first.world_id &&
          run.run_id !== first.run_id,
      );
      expect(second.run_id).not.toBe(first.run_id);

      const runAScript = {
        schema_version: 1,
        steps: [
          {
            type: "response",
            content: "Run A writes private working files and sends a message.",
            usage: { input_tokens: 40, output_tokens: 20 },
            tool_calls: [
              {
                id: "tc-a-private",
                name: "write_file",
                arguments: { path: "notes/a-only.txt", content: "RUN_A_PRIVATE_MARKER" },
              },
              {
                id: "tc-a-send",
                name: "send_message",
                arguments: {
                  to: "client@example.invalid",
                  subject: "A",
                  body: "RUN_A_OUTBOX_MARKER",
                },
              },
              {
                id: "tc-a-deliver",
                name: "submit_deliverable",
                arguments: { name: "a-deliverable.md", content: "Deliverable belonging to run A" },
              },
            ],
          },
          {
            type: "response",
            content: "Run A complete.",
            usage: { input_tokens: 20, output_tokens: 10 },
            final: true,
          },
        ],
      };
      const runBScript = {
        schema_version: 1,
        steps: [
          {
            type: "response",
            content: "Run B checks whether Run A artifacts leaked into its world copy.",
            usage: { input_tokens: 40, output_tokens: 20 },
            tool_calls: [
              {
                id: "tc-b-probe-notes",
                name: "read_file",
                arguments: { path: "notes/a-only.txt" },
              },
              {
                id: "tc-b-probe-deliverable",
                name: "read_file",
                arguments: { path: "deliverables/a-deliverable.md" },
              },
              {
                id: "tc-b-read-frozen",
                name: "read_file",
                arguments: { path: "documents/printing-pilot-log.docx" },
              },
            ],
          },
          {
            type: "response",
            content: "Run B produces only its own deliverable.",
            usage: { input_tokens: 20, output_tokens: 10 },
            tool_calls: [
              {
                id: "tc-b-deliver",
                name: "submit_deliverable",
                arguments: { name: "b-deliverable.md", content: "Deliverable belonging to run B" },
              },
            ],
          },
          {
            type: "response",
            content: "Run B complete.",
            usage: { input_tokens: 20, output_tokens: 10 },
            final: true,
          },
        ],
      };

      const startedA = await startRun(first.run_id, runAScript, version);
      const startedB = await startRun(second.run_id, runBScript, version);
      expect(startedA.exitCode).toBe(0);
      expect(startedB.exitCode).toBe(0);
      const detailA = detailOf(startedA);
      const detailB = detailOf(startedB);
      const attemptA = detailA.attempts[0]!;
      const attemptB = detailB.attempts[0]!;

      expect(attemptA.tool_calls.every((call: ToolCallEntry) => call.status === "succeeded")).toBe(
        true,
      );
      expect(
        attemptB.tool_calls.slice(0, 2).map((call: ToolCallEntry) => call.error?.code),
      ).toEqual(["FILE_NOT_FOUND", "FILE_NOT_FOUND"]);
      expect(attemptB.tool_calls[2]!).toMatchObject({
        status: "succeeded",
        output: {
          path: "documents/printing-pilot-log.docx",
          content: "Pilot delayed two days by a paper feed fault; resumed Tuesday.",
        },
      });

      expect(JSON.stringify(attemptA.sandbox.business_state)).toContain("RUN_A_OUTBOX_MARKER");
      expect(JSON.stringify(attemptB.sandbox.business_state)).not.toContain("RUN_A_OUTBOX_MARKER");
      expect(JSON.stringify(attemptB.sandbox.business_state)).not.toContain("RUN_A_PRIVATE_MARKER");
      expect(attemptA.sandbox.business_state.files["deliverables/a-deliverable.md"]).toBe(
        "Deliverable belonging to run A",
      );
      expect(
        attemptB.sandbox.business_state.files["deliverables/a-deliverable.md"],
      ).toBeUndefined();

      expect(attemptA.deliverables.map((d: Record<string, unknown>) => d.name)).toEqual([
        "a-deliverable.md",
      ]);
      expect(attemptB.deliverables.map((d: Record<string, unknown>) => d.name)).toEqual([
        "b-deliverable.md",
      ]);
      for (const d of attemptA.deliverables) {
        expect(d).toMatchObject({ run_id: first.run_id, attempt_id: attemptA.attempt_id });
      }
      for (const d of attemptB.deliverables) {
        expect(d).toMatchObject({ run_id: second.run_id, attempt_id: attemptB.attempt_id });
      }
      expect(attemptA.tool_calls.every((call) => call.attempt_id === attemptA.attempt_id)).toBe(
        true,
      );
      expect(attemptB.tool_calls.every((call) => call.attempt_id === attemptB.attempt_id)).toBe(
        true,
      );
      expect(detailB.events.every((e) => e.run_id === second.run_id)).toBe(true);
      expectValidDetailSchema(startedA.stdout);
      expectValidDetailSchema(startedB.stdout);
    }, 20_000);

    test("refuses world snapshots whose bytes do not match snapshot_hash or cannot be read before persisting a run", async () => {
      const versionHash = "25.0.0";
      const tamperedFile = writeTempFile(
        JSON.stringify({
          world_id: "dev-synthetic-world-alpha",
          company: "Tampered world",
          materials: { documents: [{ name: "fake.txt", summary: "Tampered body" }] },
        }),
        "tampered-world.snapshot.json",
      );
      await registerVersion(versionHash, (copy) => {
        const worlds = copy.worlds as Record<string, unknown>[];
        const alpha = worlds.find((w) => w.world_id === "dev-synthetic-world-alpha")!;
        alpha.snapshot_ref = tamperedFile;
      });
      const planHash = await previewRun(
        versionHash,
        (run) => run.world_id === "dev-synthetic-world-alpha",
      );
      const startedHashMismatch = await runCli([
        "run",
        "start",
        "dev-synthetic-evaluation",
        "--version",
        versionHash,
        "--run-id",
        planHash.run_id,
        "--format",
        "json",
      ]);
      const shownAfterMismatch = await runCli(["run", "show", planHash.run_id, "--format", "json"]);

      expect(startedHashMismatch.exitCode).toBe(1);
      expect(startedHashMismatch.json).toMatchObject({
        ok: false,
        command: "run.start",
        error: { code: "WORLD_SNAPSHOT_HASH_MISMATCH" },
      });
      expect(shownAfterMismatch.exitCode).toBe(1);
      expect(shownAfterMismatch.json).toMatchObject({
        ok: false,
        error: { code: "NOT_FOUND" },
      });

      const versionMissing = "25.1.0";
      await registerVersion(versionMissing, (copy) => {
        const worlds = copy.worlds as Record<string, unknown>[];
        const alpha = worlds.find((w) => w.world_id === "dev-synthetic-world-alpha")!;
        alpha.snapshot_ref = `${tamperedFile}.missing`;
      });
      const planMissing = await previewRun(
        versionMissing,
        (run) => run.world_id === "dev-synthetic-world-alpha",
      );
      const startedMissing = await runCli([
        "run",
        "start",
        "dev-synthetic-evaluation",
        "--version",
        versionMissing,
        "--run-id",
        planMissing.run_id,
        "--format",
        "json",
      ]);
      const shownAfterMissing = await runCli([
        "run",
        "show",
        planMissing.run_id,
        "--format",
        "json",
      ]);
      expect(startedMissing.exitCode).toBe(1);
      expect(startedMissing.json).toMatchObject({
        ok: false,
        command: "run.start",
        error: { code: "WORLD_SNAPSHOT_UNAVAILABLE" },
      });
      expect(shownAfterMissing.exitCode).toBe(1);
    }, 20_000);

    test("keeps failed tool results and sandbox collection on a budget-exhausted failed run with scoring and cost untouched", async () => {
      const version = "26.0.0";
      await registerVersion(version, (copy) => {
        section(section(copy, "common_config"), "budget").max_model_turns = 2;
      });
      const planned = await previewRun(version);
      const script = {
        schema_version: 1,
        steps: [
          {
            type: "response",
            content: "Trying a tool that fails and requesting a follow-up turn.",
            usage: { input_tokens: 30, output_tokens: 10 },
            tool_calls: [
              {
                id: "tc-fail-once",
                name: "read_file",
                arguments: { path: "documents/missing-invoice.pdf" },
              },
            ],
          },
          {
            type: "response",
            content: "Still unable to finish before the turn cap.",
            usage: { input_tokens: 30, output_tokens: 10 },
            tool_calls: [
              {
                id: "tc-write-draft",
                name: "write_file",
                arguments: {
                  path: "deliverables/partial-draft.txt",
                  content: "Partial draft saved to world before turn budget ended.",
                },
              },
            ],
          },
          {
            type: "response",
            content: "UNEXPECTED_SUMMARY_CALL_AFTER_BUDGET",
            usage: { input_tokens: 30, output_tokens: 10 },
            final: true,
          },
        ],
      };

      const started = await startRun(planned.run_id, script, version);
      expect(started.exitCode).toBe(0);
      expectValidDetailSchema(started.stdout);
      const detail = detailOf(started);
      expect(detail.run).toMatchObject({
        execution_status: "failed",
        validity_status: "valid",
        scoring_status: "pending",
        cost_status: "pending_aggregation",
        stop_reason: "budget_exhausted",
        failure: { kind: "budget_exhausted", budget: "max_model_turns" },
      });
      const attempt = detail.attempts[0]!;
      expect(attempt.model_calls).toHaveLength(2);
      expect(attempt.tool_calls).toHaveLength(2);
      expect(attempt.tool_calls.map((call) => call.status)).toEqual(["failed", "succeeded"]);
      expect(attempt.deliverables).toHaveLength(1);
      expect(attempt.deliverables[0]).toMatchObject({
        source: "sandbox",
        name: "partial-draft.txt",
        content: "Partial draft saved to world before turn budget ended.",
      });
      expect(attempt.sandbox.business_state.files["deliverables/partial-draft.txt"]).toBe(
        "Partial draft saved to world before turn budget ended.",
      );
    }, 20_000);

    test("requires frozen tool allowlist and snapshot_ref in the manifest schema and unique script tool call ids", async () => {
      const noTools = frozen(
        mutate(loadDevFixture(), (copy) => {
          delete section(copy, "common_config").tools;
        }),
      );
      const noSnapshotRef = frozen(
        mutate(loadDevFixture(), (copy) => {
          delete (copy.worlds as Record<string, unknown>[])[0]!.snapshot_ref;
        }),
      );
      const validateFile = (doc: unknown) =>
        runCli([
          "manifest",
          "validate",
          writeTempFile(JSON.stringify(doc), "validate-target.json"),
          "--format",
          "json",
        ]);

      const toolsResult = await validateFile(noTools);
      const snapshotResult = await validateFile(noSnapshotRef);
      expect(toolsResult.exitCode).toBe(1);
      expect(toolsResult.json).toMatchObject({
        ok: false,
        error: {
          code: "INVALID_MANIFEST",
          issues: [expect.objectContaining({ path: "/common_config" })],
        },
      });
      expect(snapshotResult.exitCode).toBe(1);
      expect(snapshotResult.json).toMatchObject({
        ok: false,
        error: {
          code: "INVALID_MANIFEST",
          issues: [expect.objectContaining({ path: "/worlds/0" })],
        },
      });

      const version = "27.1.0";
      await registerVersion(version, () => {});
      const planned = await previewRun(version);
      const duplicateIdsScript = {
        schema_version: 1,
        steps: [
          {
            type: "response",
            content: "duplicate ids",
            usage: { input_tokens: 10, output_tokens: 5 },
            tool_calls: [
              { id: "tc-dup", name: "list_files", arguments: {} },
              { id: "tc-dup", name: "read_file", arguments: { path: "documents/a" } },
            ],
          },
          {
            type: "response",
            content: "done",
            usage: { input_tokens: 10, output_tokens: 5 },
            final: true,
          },
        ],
      };
      const dupResult = await startRun(planned.run_id, duplicateIdsScript, version);
      const dupShown = await runCli(["run", "show", planned.run_id, "--format", "json"]);
      expect(dupResult.exitCode).toBe(1);
      expect(dupResult.json).toMatchObject({
        ok: false,
        command: "run.start",
        error: { code: "INVALID_SCRIPT" },
      });
      expect(dupShown.exitCode).toBe(1);

      const faultWithoutId = {
        schema_version: 1,
        steps: [
          {
            type: "response",
            content: "fault without id",
            usage: { input_tokens: 10, output_tokens: 5 },
            tool_calls: [
              {
                name: "list_files",
                arguments: {},
                fault: { code: "FAKE_TOOL_OUTAGE", message: "outage" },
              },
            ],
          },
        ],
      };
      const plannedOther = await previewRun(
        version,
        (run) => run.run_id !== planned.run_id && run.candidate_id === "fake-candidate-alpha",
      );
      const faultIdResult = await startRun(plannedOther.run_id, faultWithoutId, version);
      expect(faultIdResult.exitCode).toBe(1);
      expect(faultIdResult.json).toMatchObject({
        ok: false,
        command: "run.start",
        error: { code: "INVALID_SCRIPT" },
      });
    }, 20_000);
  },
);

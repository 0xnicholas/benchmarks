import { describe, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import type { World } from "../evaluation-definition/manifest/types";
import type { SandboxSession } from "./sandbox-adapter";
import { FakeSandboxAdapter } from "./fake-sandbox-adapter";
import type { AllowedTool, ToolCallInvocation, ToolGateway } from "./tool-gateway";
import { FakeToolGateway, type SimulatedToolFault } from "./fake-tool-gateway";

const world: World = {
  schema_version: 1,
  world_id: "tool-contract-world",
  version: "1.0.0",
  disclosure_level: "public",
  content_hash: `sha256:${"3".repeat(64)}`,
  snapshot_hash: `sha256:${"4".repeat(64)}`,
  snapshot_ref: "worlds/tool-contract-world.snapshot.json",
};

const snapshot = {
  world_id: "tool-contract-world",
  version: "1.0.0",
  company: "Tool Contract Co (synthetic)",
  materials: {
    inbox: [],
    documents: [{ name: "readme.md", summary: "Readme content in frozen snapshot." }],
  },
};

interface GatewayHarness {
  readonly gateway: ToolGateway;
  readonly session: SandboxSession;
}

export function runToolGatewayContract(
  name: string,
  makeHarness: (
    allowed: readonly AllowedTool[],
    faults?: ReadonlyMap<string, SimulatedToolFault>,
  ) => Promise<GatewayHarness>,
) {
  const allV1: readonly AllowedTool[] = [
    { name: "list_files", version: "1.0.0" },
    { name: "read_file", version: "1.0.0" },
    { name: "write_file", version: "1.0.0" },
    { name: "read_inbox", version: "1.0.0" },
    { name: "send_message", version: "1.0.0" },
    { name: "update_record", version: "1.0.0" },
    { name: "submit_deliverable", version: "1.0.0" },
  ];

  const invoke = (
    tool_call_id: string,
    toolName: string,
    args: Record<string, unknown>,
    extra: Partial<ToolCallInvocation> = {},
  ): ToolCallInvocation => ({
    tool_call_id,
    name: toolName,
    arguments: args,
    turn_number: 1,
    model_call_id: "call-contract",
    ...extra,
  });

  describe(`ToolGateway contract: ${name}`, () => {
    test("executes allowed versioned tools and records input, output, artifacts, order and duration", async () => {
      const { gateway, session } = await makeHarness(allV1);
      expect(gateway.tools.map((tool) => `${tool.name}@${tool.version}`)).toEqual(
        allV1.map((tool) => `${tool.name}@${tool.version}`),
      );

      const first = await gateway.execute(
        invoke("tc-1", "read_file", { path: "documents/readme.md" }),
      );
      const second = await gateway.execute(
        invoke(
          "tc-2",
          "write_file",
          {
            path: "deliverables/note.md",
            content: "Deliverable body",
            media_type: "text/markdown",
          },
          { turn_number: 2 },
        ),
      );

      expect(first).toMatchObject({
        tool_call_id: "tc-1",
        name: "read_file",
        version: "1.0.0",
        sequence: 1,
        turn_number: 1,
        model_call_id: "call-contract",
        status: "succeeded",
        input: { path: "documents/readme.md" },
        output: { path: "documents/readme.md", content: "Readme content in frozen snapshot." },
        artifacts: [],
        error: null,
      });
      expect(first.duration_ms).toBeGreaterThanOrEqual(0);

      expect(second).toMatchObject({
        tool_call_id: "tc-2",
        name: "write_file",
        version: "1.0.0",
        sequence: 2,
        turn_number: 2,
        status: "succeeded",
        error: null,
      });
      expect(second.artifacts).toHaveLength(1);
      expect(second.artifacts[0]).toMatchObject({
        name: "deliverables/note.md",
        media_type: "text/markdown",
        content: "Deliverable body",
        content_sha256: `sha256:${createHash("sha256").update("Deliverable body").digest("hex")}`,
      });
      await session.dispose();
    });

    test("denies unallowlisted tools, versions and unknown tools without side effects", async () => {
      const allowed: readonly AllowedTool[] = [{ name: "read_file", version: "1.0.0" }];
      const { gateway, session } = await makeHarness(allowed);

      const writeDenied = await gateway.execute(
        invoke("tc-1", "write_file", { path: "should-not-exist.txt", content: "nope" }),
      );
      const versionDenied = await gateway.execute(
        invoke("tc-2", "read_file", { path: "documents/readme.md" }, { version: "2.0.0" }),
      );
      const unknownDenied = await gateway.execute(
        invoke("tc-3", "run_shell_command", { command: "echo hi" }),
      );

      for (const [index, record] of [writeDenied, versionDenied, unknownDenied].entries()) {
        expect(record).toMatchObject({
          sequence: index + 1,
          status: "denied",
          output: null,
          artifacts: [],
          error: { code: "TOOL_NOT_ALLOWED" },
        });
        expect(record.duration_ms).toBeGreaterThanOrEqual(0);
      }
      expect(gateway.tools.map((tool) => tool.name)).toEqual(["read_file"]);

      const listed = await session.invokeTool("list_files", {});
      expect(JSON.stringify(listed.output)).not.toContain("should-not-exist.txt");
      await session.dispose();
    });

    test("records schema validation failures, domain tool errors and simulated faults in order", async () => {
      const { gateway, session } = await makeHarness(
        allV1,
        new Map([["tc-3", { code: "FAKE_TOOL_OUTAGE", message: "simulated fake tool outage" }]]),
      );

      const badArgs = await gateway.execute(
        invoke("tc-1", "read_file", { path: 42 }, { turn_number: 1 }),
      );
      const missingFile = await gateway.execute(
        invoke("tc-2", "read_file", { path: "documents/missing.pdf" }, { turn_number: 2 }),
      );
      const faultedWrite = await gateway.execute(
        invoke(
          "tc-3",
          "write_file",
          { path: "deliverables/faulted.md", content: "must not persist" },
          { turn_number: 3 },
        ),
      );

      expect(badArgs).toMatchObject({
        sequence: 1,
        status: "failed",
        output: null,
        error: { code: "INVALID_ARGUMENTS" },
      });
      expect(badArgs.error!.message).not.toBe("");
      expect(missingFile).toMatchObject({
        sequence: 2,
        status: "failed",
        output: null,
        error: { code: "FILE_NOT_FOUND" },
      });
      expect(faultedWrite).toMatchObject({
        sequence: 3,
        status: "failed",
        output: null,
        artifacts: [],
        error: { code: "FAKE_TOOL_OUTAGE", message: "simulated fake tool outage" },
      });

      const listed = await session.invokeTool("list_files", {});
      expect(JSON.stringify(listed.output)).not.toContain("faulted.md");
      await session.dispose();
    });
  });
}

runToolGatewayContract("FakeToolGateway", async (allowed, faults) => {
  const session = await new FakeSandboxAdapter().createSession({
    run_id: "run_tool_contract",
    attempt_id: "attempt_tool_contract",
    world,
    snapshot,
  });
  return {
    gateway: new FakeToolGateway({ sandbox: session, allowedTools: allowed, faults }),
    session,
  };
});

import { describe, expect, test } from "bun:test";
import type { World } from "../evaluation-definition/manifest/types";
import { SandboxToolError, type SandboxAdapter, type SandboxSession } from "./sandbox-adapter";
import { FakeSandboxAdapter } from "./fake-sandbox-adapter";

const world: World = {
  schema_version: 1,
  world_id: "contract-world",
  version: "1.0.0",
  disclosure_level: "public",
  content_hash: `sha256:${"1".repeat(64)}`,
  snapshot_hash: `sha256:${"2".repeat(64)}`,
  snapshot_ref: "worlds/contract-world.snapshot.json",
};

function makeSnapshot() {
  return {
    notice: "SYNTHETIC CONTRACT FIXTURE",
    world_id: "contract-world",
    version: "1.0.0",
    company: "Contract Paper Co (synthetic)",
    materials: {
      inbox: [{ from: "buyer@example.invalid", subject: "Quote", body: "Please quote 10 reams." }],
      documents: [
        { name: "catalog.docx", summary: "Ream price is 4.5 USD." },
        { name: "terms.pdf", summary: "Payment terms are net 30." },
      ],
    },
  };
}

export function runSandboxAdapterContract(name: string, makeAdapter: () => SandboxAdapter) {
  describe(`SandboxAdapter contract: ${name}`, () => {
    test("creates independent world copies that do not share file or business side effects", async () => {
      const adapter = makeAdapter();
      const snapshot = makeSnapshot();
      const copyA = await adapter.createSession({
        run_id: "run_a",
        attempt_id: "attempt_a",
        world,
        snapshot,
      });
      const copyB = await adapter.createSession({
        run_id: "run_b",
        attempt_id: "attempt_b",
        world,
        snapshot,
      });

      await copyA.invokeTool("write_file", { path: "notes/a-only.txt", content: "alpha note" });
      await copyA.invokeTool("write_file", {
        path: "deliverables/status.md",
        content: "# Alpha status",
        media_type: "text/markdown",
      });
      await copyA.invokeTool("send_message", {
        to: "buyer@example.invalid",
        subject: "Re: Quote",
        body: "Quote sent by copy A",
      });
      await copyA.invokeTool("update_record", {
        collection: "quotes",
        id: "Q-1",
        fields: { amount: 45, currency: "USD" },
      });

      await expect(
        copyB.invokeTool("read_file", { path: "notes/a-only.txt" }),
      ).rejects.toMatchObject({
        name: "SandboxToolError",
        code: "FILE_NOT_FOUND",
      });
      const listedInB = await copyB.invokeTool("list_files", {});
      expect(JSON.stringify(listedInB.output)).not.toContain("notes/a-only.txt");
      expect(JSON.stringify(listedInB.output)).not.toContain("deliverables/status.md");

      const collectedB = await copyB.collect();
      expect(collectedB.deliverables).toEqual([]);
      expect(JSON.stringify(collectedB.business_state)).not.toContain("Quote sent by copy A");
      expect(JSON.stringify(collectedB.business_state)).not.toContain("Q-1");

      const collectedA = await copyA.collect();
      expect(collectedA.deliverables).toEqual([
        {
          name: "status.md",
          media_type: "text/markdown",
          content: "# Alpha status",
          source_path: "deliverables/status.md",
        },
      ]);
      const businessA = collectedA.business_state as {
        outbox: readonly { body: string }[];
        records: { quotes: { "Q-1": { amount: number } } };
        files: Record<string, string>;
      };
      expect(businessA.outbox.map((message) => message.body)).toEqual(["Quote sent by copy A"]);
      expect(businessA.records.quotes["Q-1"]).toMatchObject({ amount: 45, currency: "USD" });
      expect(businessA.files["documents/catalog.docx"]).toContain("4.5");
      expect(collectedA.resources).toMatchObject({
        files_created: 2,
        messages_sent: 1,
        records_updated: 1,
      });
      expect(collectedA.resources.duration_ms).toBeGreaterThanOrEqual(0);

      await copyA.dispose();
      await copyB.dispose();
    });

    test("collects preset deliverables and business state from frozen materials and cleans up on dispose", async () => {
      const adapter = makeAdapter();
      const snapshot = makeSnapshot();
      const before = structuredClone(snapshot);
      const session: SandboxSession = await adapter.createSession({
        run_id: "run_c",
        attempt_id: "attempt_c",
        world,
        snapshot,
      });
      expect(session.world_id).toBe("contract-world");
      expect(session.snapshot_hash).toBe(world.snapshot_hash);

      const read = await session.invokeTool("read_file", { path: "documents/terms.pdf" });
      expect(read.output).toEqual({
        path: "documents/terms.pdf",
        content: "Payment terms are net 30.",
      });

      await session.invokeTool("submit_deliverable", {
        name: "summary.md",
        media_type: "text/markdown",
        content: "Summary of synthetic materials\n",
      });
      const collection = await session.collect();
      expect(collection.deliverables).toEqual([
        {
          name: "summary.md",
          media_type: "text/markdown",
          content: "Summary of synthetic materials\n",
          source_path: "deliverables/summary.md",
        },
      ]);
      expect(snapshot).toEqual(before);

      await session.dispose();
      await session.dispose();
      let disposedError: unknown;
      try {
        await session.invokeTool("read_file", { path: "documents/terms.pdf" });
      } catch (error) {
        disposedError = error;
      }
      expect(disposedError).toBeInstanceOf(SandboxToolError);
      expect((disposedError as SandboxToolError).code).toBe("SANDBOX_DISPOSED");
    });

    test("rejects path traversal outside the sandbox world root", async () => {
      const adapter = makeAdapter();
      const session = await adapter.createSession({
        run_id: "run_d",
        attempt_id: "attempt_d",
        world,
        snapshot: makeSnapshot(),
      });
      for (const badPath of ["../outside.txt", "deliverables/../../escape.md", ""]) {
        let caught: unknown;
        try {
          await session.invokeTool("write_file", { path: badPath, content: "escape" });
        } catch (error) {
          caught = error;
        }
        expect(caught).toBeInstanceOf(SandboxToolError);
        expect((caught as SandboxToolError).code).toBe("INVALID_PATH");
      }
      const collected = await session.collect();
      expect(collected.deliverables).toEqual([]);
      await session.dispose();
    });
  });
}

runSandboxAdapterContract("FakeSandboxAdapter", () => new FakeSandboxAdapter());

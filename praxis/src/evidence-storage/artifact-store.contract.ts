import { afterEach, describe, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import type { ArtifactStore } from "./artifact-store";

export function artifactStoreContract(
  label: string,
  setup: () => Promise<ArtifactStore> | ArtifactStore,
  cleanup?: () => Promise<void> | void,
): void {
  describe(`ArtifactStore contract: ${label}`, () => {
    afterEach(async () => {
      await cleanup?.();
    });

    test("stores raw bytes under their SHA-256 digest and round-trips exact bytes", async () => {
      const store = await setup();
      const bytes = Uint8Array.from([0, 1, 2, 127, 128, 254, 255, 10, 13, 0]);
      const expectedHex = createHash("sha256").update(bytes).digest("hex");

      const stored = await store.put(bytes);
      expect(stored.sha256).toBe(`sha256:${expectedHex}`);
      expect(stored.size_bytes).toBe(bytes.byteLength);
      expect(await store.has(stored.sha256)).toBe(true);

      const loaded = await store.get(stored.sha256);
      expect(loaded).toBeDefined();
      expect(Buffer.compare(Buffer.from(loaded!), Buffer.from(bytes))).toBe(0);

      loaded![0] = 99;
      const reloaded = await store.get(stored.sha256);
      expect(reloaded![0]).toBe(0);
    });

    test("is content-addressed and idempotent without overwriting distinct objects", async () => {
      const store = await setup();
      const first = new TextEncoder().encode("first payload");
      const second = new TextEncoder().encode("second payload");

      const a1 = await store.put(first);
      const a2 = await store.put(first);
      const b1 = await store.put(second);

      expect(a1).toEqual(a2);
      expect(b1.sha256).not.toBe(a1.sha256);
      expect(new TextDecoder().decode((await store.get(a1.sha256))!)).toBe("first payload");
      expect(new TextDecoder().decode((await store.get(b1.sha256))!)).toBe("second payload");
    });

    test("reports absent objects as missing and rejects malformed hashes", async () => {
      const store = await setup();
      const absent = `sha256:${"0".repeat(64)}`;
      expect(await store.has(absent)).toBe(false);
      expect(await store.get(absent)).toBeUndefined();

      await expect(store.get("../../etc/passwd")).rejects.toThrow();
      await expect(store.has("not-a-sha256")).rejects.toThrow();
      await expect(store.get(`sha256:${"A".repeat(64)}`)).rejects.toThrow();
    });
  });
}

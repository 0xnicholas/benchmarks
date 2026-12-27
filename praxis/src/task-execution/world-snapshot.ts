import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import type { World } from "../evaluation-definition/manifest/types";

const PRAXIS_ROOT = path.resolve(import.meta.dir, "..", "..");

export type LoadedWorldSnapshot =
  | { readonly ok: true; readonly snapshot: unknown }
  | {
      readonly ok: false;
      readonly code: "WORLD_SNAPSHOT_UNAVAILABLE" | "WORLD_SNAPSHOT_HASH_MISMATCH";
      readonly message: string;
    };

export function loadWorldSnapshot(world: World): LoadedWorldSnapshot {
  const ref =
    world.snapshot_ref ?? `fixtures/dev-synthetic-v1/worlds/${world.world_id}.snapshot.json`;
  const resolved = path.isAbsolute(ref) ? ref : path.resolve(PRAXIS_ROOT, ref);

  let raw: Buffer;
  try {
    raw = readFileSync(resolved);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return {
      ok: false,
      code: "WORLD_SNAPSHOT_UNAVAILABLE",
      message: `cannot read world snapshot for ${world.world_id} at ${resolved}: ${message}`,
    };
  }

  const actualHash = `sha256:${createHash("sha256").update(raw).digest("hex")}`;
  if (actualHash !== world.snapshot_hash) {
    return {
      ok: false,
      code: "WORLD_SNAPSHOT_HASH_MISMATCH",
      message: `world ${world.world_id} snapshot at ${resolved} hashes to ${actualHash}, expected frozen snapshot_hash ${world.snapshot_hash}`,
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw.toString("utf8"));
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return {
      ok: false,
      code: "WORLD_SNAPSHOT_UNAVAILABLE",
      message: `world snapshot for ${world.world_id} is not valid JSON: ${message}`,
    };
  }

  if (parsed !== null && typeof parsed === "object" && !Array.isArray(parsed)) {
    const declaredId = (parsed as { world_id?: unknown }).world_id;
    if (declaredId !== undefined && declaredId !== world.world_id) {
      return {
        ok: false,
        code: "WORLD_SNAPSHOT_HASH_MISMATCH",
        message: `world snapshot at ${resolved} declares world_id ${JSON.stringify(declaredId)} but manifest world is ${world.world_id}`,
      };
    }
  }

  return { ok: true, snapshot: parsed };
}

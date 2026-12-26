import { createHash } from "node:crypto";

export const CONTENT_HASH_PATTERN = /^sha256:[0-9a-f]{64}$/;
const CONTENT_HASH_FIELD = "content_hash";

export function canonicalJson(value: unknown): string {
  return JSON.stringify(sortKeys(value));
}

export function computeContentHash(value: unknown): string {
  return `sha256:${createHash("sha256").update(canonicalJson(value), "utf8").digest("hex")}`;
}

export function omitContentHash(document: object): Record<string, unknown> {
  const copy: Record<string, unknown> = { ...document };
  delete copy[CONTENT_HASH_FIELD];
  return copy;
}

function sortKeys(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(sortKeys);
  }
  if (value !== null && typeof value === "object") {
    const record = value as Record<string, unknown>;
    return Object.fromEntries(
      Object.keys(record)
        .sort()
        .map((key) => [key, sortKeys(record[key])]),
    );
  }
  return value;
}

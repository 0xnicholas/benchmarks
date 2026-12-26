import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { withContentHashes } from "../evaluation-definition/manifest/freeze";
import type { EvaluationManifest } from "../evaluation-definition/manifest/types";
import { praxisRoot } from "./cli";

export type JsonRecord = Record<string, unknown>;

export const DEV_FIXTURE_PATH = path.join(
  praxisRoot(),
  "fixtures",
  "dev-synthetic-v1",
  "manifest.json",
);

export function loadDevFixture(): JsonRecord {
  return JSON.parse(readFileSync(DEV_FIXTURE_PATH, "utf8")) as JsonRecord;
}

export function readJson(filePath: string): JsonRecord {
  return JSON.parse(readFileSync(filePath, "utf8")) as JsonRecord;
}

export function mutate(document: JsonRecord, edit: (copy: JsonRecord) => void): JsonRecord {
  const copy = structuredClone(document);
  edit(copy);
  return copy;
}

export function frozen(document: JsonRecord): JsonRecord {
  return withContentHashes(document as unknown as EvaluationManifest) as unknown as JsonRecord;
}

const temporaryDirectories: string[] = [];

export function writeTempManifest(document: unknown, fileName = "manifest.json"): string {
  const directory = mkdtempSync(path.join(tmpdir(), "praxis-manifest-"));
  temporaryDirectories.push(directory);
  const filePath = path.join(directory, fileName);
  writeFileSync(filePath, `${JSON.stringify(document, null, 2)}\n`);
  return filePath;
}

export function writeTempFile(contents: string, fileName: string): string {
  const directory = mkdtempSync(path.join(tmpdir(), "praxis-file-"));
  temporaryDirectories.push(directory);
  const filePath = path.join(directory, fileName);
  writeFileSync(filePath, contents);
  return filePath;
}

export function removeTemporaryFiles(): void {
  for (const directory of temporaryDirectories.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
}

export const section = (manifest: JsonRecord, key: string): JsonRecord =>
  manifest[key] as JsonRecord;
export const list = (manifest: JsonRecord, key: string): JsonRecord[] =>
  manifest[key] as JsonRecord[];
export const taskSet = (manifest: JsonRecord): JsonRecord => section(manifest, "task_set");
export const tasks = (manifest: JsonRecord): JsonRecord[] =>
  taskSet(manifest).tasks as JsonRecord[];
export const priceSnapshot = (manifest: JsonRecord): JsonRecord =>
  section(manifest, "price_snapshot");
export const priceEntries = (manifest: JsonRecord): JsonRecord[] =>
  priceSnapshot(manifest).entries as JsonRecord[];

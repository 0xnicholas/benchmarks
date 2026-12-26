import { computeContentHash, omitContentHash } from "./content-hash";
import { hashedComponents } from "./components";
import { type Issue, rejected, rejectedBy, type Rejection } from "./issues";
import { checkIdentifiers, checkReferences } from "./references";
import { checkDisclosureLevels, checkFormalConfiguration, checkFormality } from "./policies";
import { conformsToManifestSchema, schemaIssues } from "./schema";
import type { EvaluationManifest } from "./types";

export type ManifestValidation =
  | { readonly ok: true; readonly manifest: EvaluationManifest }
  | Rejection;

export function validateManifest(document: unknown): ManifestValidation {
  if (!isRecord(document)) {
    return rejected("INVALID_DOCUMENT", "", "manifest must be a JSON object");
  }
  if (!conformsToManifestSchema(document)) {
    return rejectedBy(schemaIssues());
  }
  const hashIssues = checkContentHashes(document);
  if (hashIssues.length > 0) {
    return rejectedBy(hashIssues);
  }
  const semanticIssues = [
    ...checkIdentifiers(document),
    ...checkReferences(document),
    ...checkDisclosureLevels(document),
    ...checkFormality(document),
    ...checkFormalConfiguration(document),
  ];
  if (semanticIssues.length > 0) {
    return rejectedBy(semanticIssues);
  }
  return { ok: true, manifest: document };
}

export function checkContentHashes(manifest: EvaluationManifest): readonly Issue[] {
  const issues: Issue[] = [];
  for (const { path, component } of hashedComponents(manifest)) {
    issues.push(...compareContentHash(path, component));
  }
  issues.push(...compareContentHash("", manifest));
  return issues;
}

function compareContentHash(
  path: string,
  document: { readonly content_hash: string },
): readonly Issue[] {
  const actual = computeContentHash(omitContentHash(document));
  return actual === document.content_hash
    ? []
    : [
        {
          code: "HASH_MISMATCH",
          path,
          message: `declared ${document.content_hash} but content hashes to ${actual}`,
        },
      ];
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

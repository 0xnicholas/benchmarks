import type { EvaluationManifest, HashedComponent, ManifestIdentity } from "./types";

export interface HashedComponentEntry {
  readonly path: string;
  readonly component: HashedComponent;
}

export function hashedComponents(manifest: EvaluationManifest): readonly HashedComponentEntry[] {
  return [
    { path: "/task_set", component: manifest.task_set },
    ...manifest.worlds.map((component, index) => ({ path: `/worlds/${index}`, component })),
    { path: "/common_config", component: manifest.common_config },
    ...manifest.candidates.map((component, index) => ({ path: `/candidates/${index}`, component })),
    ...manifest.scorers.map((component, index) => ({ path: `/scorers/${index}`, component })),
    { path: "/statistical_plan", component: manifest.statistical_plan },
    { path: "/price_snapshot", component: manifest.price_snapshot },
    { path: "/evidence_schema", component: manifest.evidence_schema },
  ];
}

export function manifestIdentity(manifest: EvaluationManifest): ManifestIdentity {
  return {
    manifest_id: manifest.manifest_id,
    manifest_version: manifest.manifest_version,
    schema_version: manifest.schema_version,
    formality: manifest.formality,
    disclosure_level: manifest.disclosure_level,
    content_hash: manifest.content_hash,
  };
}

export function componentCounts(manifest: EvaluationManifest): {
  readonly tasks: number;
  readonly worlds: number;
  readonly candidates: number;
  readonly scorers: number;
} {
  return {
    tasks: manifest.task_set.tasks.length,
    worlds: manifest.worlds.length,
    candidates: manifest.candidates.length,
    scorers: manifest.scorers.length,
  };
}
